/**
 * Usage log on disk: one JSON line per finished model call.
 *
 * Each line is `{ t, k, s, m, i, cr, cw, o }` — time, session id, event seq,
 * model, and the four token buckets. Amounts are never written: they are
 * recomputed from the active price table, so a price change also changes the
 * history it applies to.
 *
 * A day index (byte range plus token totals per day, split by model and
 * time frame) is built once when the file is loaded, so the two-level log
 * browser reads one day's byte range instead of rescanning the file.
 */

import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

const TRIM_TARGET_RATIO = 0.9
const DAY_ENTRY_LIMIT = 500

/** Local calendar day of a timestamp, as `YYYY-MM-DD`. */
export function dayKey(time) {
  const date = new Date(time)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

/** Local midnight of a timestamp. */
export function startOfDay(time) {
  const date = new Date(time)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function parseRecord(line) {
  try {
    const record = JSON.parse(line)
    if (!record || typeof record !== 'object') return null
    if (!Number.isFinite(record.t)) return null
    const normalized = {
      t: record.t,
      k: typeof record.k === 'string' ? record.k : '',
      s: Number.isFinite(record.s) ? record.s : 0,
      m: typeof record.m === 'string' ? record.m : '',
      i: Number(record.i) || 0,
      cr: Number(record.cr) || 0,
      cw: Number(record.cw) || 0,
      o: Number(record.o) || 0,
    }
    return normalized
  } catch {
    return null
  }
}

function keyOf(record) {
  return `${record.k}:${record.s}`
}

function emptyAggregate() {
  return { count: 0, i: 0, cr: 0, cw: 0, o: 0, by: {} }
}

function addToAggregate(aggregate, record, timeframe) {
  const i = record.i
  const cr = record.cr
  const cw = record.cw
  const o = record.o
  aggregate.count += 1
  aggregate.i += i
  aggregate.cr += cr
  aggregate.cw += cw
  aggregate.o += o
  const model = record.m
  const slot = aggregate.by[model] ?? { idle: { i: 0, cr: 0, cw: 0, o: 0 }, peak: { i: 0, cr: 0, cw: 0, o: 0 } }
  const buckets = slot[timeframe]
  buckets.i += i
  buckets.cr += cr
  buckets.cw += cw
  buckets.o += o
  aggregate.by[model] = slot
}

/**
 * Create the usage store.
 *
 * Options: `dir` (state directory), `capBytes`, `timeframeOf(time)` and the
 * two amount estimators from the pricing module, plus an optional logger.
 */
export function createUsageStore(options) {
  const dir = options.dir
  const capBytes = options.capBytes
  const timeframeOf = options.timeframeOf
  const amountOfRecord = options.amountOfRecord
  const amountOfAggregate = options.amountOfAggregate
  const warn = typeof options.warn === 'function' ? options.warn : () => {}

  const filePath = path.join(dir, 'usage.jsonl')
  const metaPath = path.join(dir, 'meta.json')

  /** day -> { start, end, count, aggregate } */
  const index = new Map()
  const knownKeys = new Set()
  let size = 0
  let records = 0
  let clearedAt = 0
  let initPromise = null
  let writeChain = Promise.resolve()

  function aggregateOf(day) {
    return index.get(day)?.aggregate ?? emptyAggregate()
  }

  function readMeta() {
    return readFile(metaPath, 'utf8')
      .then(text => JSON.parse(text))
      .catch(() => ({}))
  }

  function saveMeta() {
    return writeFile(metaPath, `${JSON.stringify({ clearedAt })}\n`, 'utf8').catch(error => {
      warn(`保存日志元数据失败：${error?.message ?? error}`)
    })
  }

  function scan(buffer) {
    index.clear()
    knownKeys.clear()
    records = 0
    size = buffer.length
    const today = dayKey(Date.now())
    let start = 0
    while (start < buffer.length) {
      let end = buffer.indexOf(0x0a, start)
      if (end === -1) end = buffer.length
      const line = buffer.toString('utf8', start, end).trim()
      if (line.length > 0) {
        const record = parseRecord(line)
        if (record) {
          const day = dayKey(record.t)
          let entry = index.get(day)
          if (!entry) {
            entry = { start, end: start, count: 0, aggregate: emptyAggregate() }
            index.set(day, entry)
          }
          entry.end = Math.min(buffer.length, end + 1)
          addToAggregate(entry.aggregate, record, timeframeOf(record.t))
          records += 1
          if (day === today) knownKeys.add(keyOf(record))
        }
      }
      start = end + 1
    }
  }

  async function trim(buffer) {
    const target = Math.floor(capBytes * TRIM_TARGET_RATIO)
    let cut = buffer.length - target
    if (cut <= 0) return
    // Cut at a line boundary so no record is split.
    const nextLine = buffer.indexOf(0x0a, cut)
    cut = nextLine === -1 ? buffer.length : nextLine + 1
    const kept = buffer.subarray(cut)
    const temporary = `${filePath}.trim`
    await writeFile(temporary, kept)
    await rename(temporary, filePath)
    scan(kept)
  }

  function summarize(aggregate) {
    return {
      count: aggregate.count,
      tokens: { input: aggregate.i, cacheRead: aggregate.cr, cacheWrite: aggregate.cw, output: aggregate.o },
      total: aggregate.i + aggregate.cr + aggregate.cw + aggregate.o,
      amount: amountOfAggregate(aggregate),
    }
  }

  const store = {
    filePath,
    dir,

    init() {
      if (initPromise) return initPromise
      initPromise = (async () => {
        await mkdir(dir, { recursive: true })
        const meta = await readMeta()
        clearedAt = Number(meta?.clearedAt) || 0
        let buffer
        try {
          buffer = await readFile(filePath)
        } catch (error) {
          if (error?.code !== 'ENOENT') warn(`读取用量日志失败：${error?.message ?? error}`)
          buffer = Buffer.alloc(0)
        }
        scan(buffer)
      })()
      return initPromise
    },

    get clearedAt() {
      return clearedAt
    },

    /** True when this exact session event is already on disk. */
    has(sessionId, seq) {
      return knownKeys.has(`${sessionId}:${seq}`)
    },

    /** Append one record; returns false when it is a duplicate. */
    async append(record) {
      await store.init()
      let appended = false
      writeChain = writeChain.then(async () => {
        const key = keyOf(record)
        if (knownKeys.has(key)) return
        const line = `${JSON.stringify({ t: record.t, k: record.k, s: record.s, m: record.m, i: record.i, cr: record.cr, cw: record.cw, o: record.o })}\n`
        const bytes = Buffer.byteLength(line)
        const day = dayKey(record.t)
        const handle = await open(filePath, 'a')
        try {
          await handle.write(line)
        } finally {
          await handle.close()
        }
        let entry = index.get(day)
        if (!entry) {
          entry = { start: size, end: size, count: 0, aggregate: emptyAggregate() }
          index.set(day, entry)
        }
        entry.end = size + bytes
        addToAggregate(entry.aggregate, record, timeframeOf(record.t))
        records += 1
        size += bytes
        knownKeys.add(key)
        appended = true
        if (size > capBytes) {
          const buffer = await readFile(filePath)
          await trim(buffer)
        }
      })
      writeChain = writeChain.catch(error => {
        warn(`写入用量日志失败：${error?.message ?? error}`)
      })
      await writeChain
      return appended
    },

    /** Totals for one local day. */
    summaryOf(day) {
      const summary = summarize(aggregateOf(day))
      return { day, ...summary }
    },

    today() {
      return store.summaryOf(dayKey(Date.now()))
    },

    /** Day rows, newest first, with amounts at the current prices. */
    days() {
      return [...index.keys()]
        .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
        .map(day => store.summaryOf(day))
    },

    /** One day's records, newest first and capped for the detail list. */
    async day(day) {
      await store.init()
      const entry = index.get(day)
      const header = { day, ...summarize(entry?.aggregate ?? emptyAggregate()) }
      if (!entry) return { ...header, entries: [], returned: 0, truncated: false }
      let buffer
      const handle = await open(filePath, 'r')
      try {
        const length = entry.end - entry.start
        buffer = Buffer.alloc(length)
        if (length > 0) await handle.read(buffer, 0, length, entry.start)
      } finally {
        await handle.close()
      }
      const recordsOfDay = []
      let start = 0
      while (start < buffer.length) {
        let end = buffer.indexOf(0x0a, start)
        if (end === -1) end = buffer.length
        const record = parseRecord(buffer.toString('utf8', start, end).trim())
        if (record) {
          recordsOfDay.push({
            t: record.t,
            m: record.m,
            i: record.i,
            cr: record.cr,
            cw: record.cw,
            o: record.o,
            total: record.i + record.cr + record.cw + record.o,
            amount: amountOfRecord(record),
          })
        }
        start = end + 1
      }
      recordsOfDay.reverse()
      const entries = recordsOfDay.slice(0, DAY_ENTRY_LIMIT)
      return { ...header, entries, returned: entries.length, truncated: recordsOfDay.length > entries.length }
    },

    /** File size, record counts, and the configured cap. */
    stats() {
      return {
        bytes: size,
        records,
        days: index.size,
        capBytes,
      }
    },

    /** Drop every record but remember when, so backfill does not restore it. */
    async clear() {
      await store.init()
      writeChain = writeChain.then(async () => {
        await writeFile(filePath, '')
        index.clear()
        knownKeys.clear()
        size = 0
        records = 0
        clearedAt = Date.now()
      })
      writeChain = writeChain.catch(error => {
        warn(`清空用量日志失败：${error?.message ?? error}`)
      })
      await writeChain
      await saveMeta()
      return clearedAt
    },

    /** Wait for pending writes; used by tests and shutdown. */
    async flush() {
      await writeChain.catch(() => {})
    },
  }

  return store
}
