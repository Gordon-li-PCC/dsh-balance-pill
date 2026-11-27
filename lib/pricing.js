/**
 * Price table, peak-hour detection, and token-cost estimation.
 *
 * Amounts are estimates: the Harness reports token counts, not billing.
 */

/** Default peak definition: Beijing time, weekdays 9-12 and 14-18. */
export const DEFAULT_PEAK = {
  hours: [[9, 12], [14, 18]],
  days: [1, 2, 3, 4, 5],
  offsetMinutes: 480,
  holidays: [],
}

/** Default prices in CNY per million tokens. */
export const DEFAULT_MODELS = {
  'deepseek-flash': {
    idle: { cacheHit: 0.02, cacheMiss: 1, output: 4 },
    peak: { cacheHit: 0.04, cacheMiss: 2, output: 8 },
  },
  'deepseek-v4-pro': {
    idle: { cacheHit: 0.15, cacheMiss: 4.5, output: 13.5 },
    peak: { cacheHit: 0.3, cacheMiss: 9, output: 27 },
  },
  'deepseek-pro': {
    idle: { cacheHit: 0.15, cacheMiss: 4.5, output: 13.5 },
    peak: { cacheHit: 0.3, cacheMiss: 9, output: 27 },
  },
}

const TIMEFRAMES = ['idle', 'peak']
const KINDS = ['cacheHit', 'cacheMiss', 'output']

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function normalizePeak(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const hours = Array.isArray(source.hours)
    ? source.hours.filter(entry => Array.isArray(entry) && entry.length === 2 && entry.every(isFiniteNumber))
    : DEFAULT_PEAK.hours
  const days = Array.isArray(source.days)
    ? source.days.filter(day => Number.isInteger(day) && day >= 0 && day <= 6)
    : DEFAULT_PEAK.days
  return {
    hours: hours.length > 0 ? hours : DEFAULT_PEAK.hours,
    days,
    offsetMinutes: isFiniteNumber(source.offsetMinutes) ? source.offsetMinutes : DEFAULT_PEAK.offsetMinutes,
    holidays: Array.isArray(source.holidays) ? source.holidays.filter(item => typeof item === 'string') : [],
  }
}

/** Merge a partial price table over the defaults, keeping untouched fields. */
export function mergeModels(overrides) {
  const merged = {}
  for (const [model, table] of Object.entries(DEFAULT_MODELS)) {
    merged[model] = {
      idle: { ...table.idle },
      peak: { ...table.peak },
    }
  }
  if (overrides && typeof overrides === 'object') {
    for (const [model, patch] of Object.entries(overrides)) {
      if (!patch || typeof patch !== 'object') continue
      const base = merged[model] ?? { idle: { ...DEFAULT_MODELS['deepseek-flash'].idle }, peak: { ...DEFAULT_MODELS['deepseek-flash'].peak } }
      const next = { idle: { ...base.idle }, peak: { ...base.peak } }
      for (const timeframe of TIMEFRAMES) {
        const patchTimeframe = patch[timeframe]
        if (!patchTimeframe || typeof patchTimeframe !== 'object') continue
        for (const kind of KINDS) {
          if (isFiniteNumber(patchTimeframe[kind])) next[timeframe][kind] = patchTimeframe[kind]
        }
      }
      merged[model] = next
    }
  }
  return merged
}

/** Validate one parsed model table; returns a reason string when unusable. */
export function validateModels(models) {
  if (!models || typeof models !== 'object') return '价目为空'
  const names = Object.keys(models)
  if (names.length === 0) return '价目为空'
  for (const name of names) {
    const table = models[name]
    for (const timeframe of TIMEFRAMES) {
      for (const kind of KINDS) {
        if (!isFiniteNumber(table?.[timeframe]?.[kind])) return `${name} 缺少 ${timeframe}.${kind}`
        if (table[timeframe][kind] <= 0) return `${name} 的 ${timeframe}.${kind} 必须大于 0`
      }
    }
  }
  return null
}

/** Wall-clock weekday and hour in the peak definition's offset. */
export function peakClock(time, offsetMinutes) {
  const shifted = new Date(time + offsetMinutes * 60_000)
  return {
    weekday: shifted.getUTCDay(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
    day: [
      shifted.getUTCFullYear(),
      String(shifted.getUTCMonth() + 1).padStart(2, '0'),
      String(shifted.getUTCDate()).padStart(2, '0'),
    ].join('-'),
  }
}

/** Whether `time` falls in a peak window. */
export function isPeak(time, peakConfig) {
  const peak = normalizePeak(peakConfig)
  const clock = peakClock(time, peak.offsetMinutes)
  if (!peak.days.includes(clock.weekday)) return false
  if (peak.holidays.includes(clock.day)) return false
  const point = clock.hours + clock.minutes / 60
  return peak.hours.some(([start, end]) => point >= start && point < end)
}

function emptyBuckets() {
  return { i: 0, cr: 0, cw: 0, o: 0 }
}

/**
 * Build the estimator used by the store and the routes.
 *
 * `models` is the active price table, `peak` the peak definition, and
 * `fallbackModel` prices unknown models at a known model's rate.
 */
export function createPricing({ models, peak, fallbackModel = 'deepseek-flash' }) {
  const table = models && Object.keys(models).length > 0 ? models : mergeModels()
  let activePeak = normalizePeak(peak)

  function priceFor(model) {
    const key = typeof model === 'string' && model in table ? model : fallbackModel
    return table[key] ?? table[fallbackModel] ?? table[Object.keys(table)[0]]
  }

  /** Tokens in one price class for a record, at its own timestamp. */
  function timeframeOf(time) {
    return isPeak(time, activePeak) ? 'peak' : 'idle'
  }

  /** Cost in CNY of one usage record `{ t, m, i, cr, cw, o }`. */
  function amountOfRecord(record) {
    const price = priceFor(record?.m)
    if (!price) return 0
    const row = price[timeframeOf(record?.t ?? Date.now())]
    if (!row) return 0
    const missInput = (Number(record.i) || 0) + (Number(record.cw) || 0)
    const hitInput = Number(record.cr) || 0
    const output = Number(record.o) || 0
    return (missInput * row.cacheMiss + hitInput * row.cacheHit + output * row.output) / 1_000_000
  }

  /**
   * Cost of an aggregate whose tokens are already split by model and timeframe.
   * Shape: `{ by: { [model]: { idle: buckets, peak: buckets } } }`.
   */
  function amountOfAggregate(aggregate) {
    const by = aggregate?.by
    if (!by) return 0
    let total = 0
    for (const [model, split] of Object.entries(by)) {
      const price = priceFor(model)
      if (!price) continue
      for (const timeframe of TIMEFRAMES) {
        const buckets = split?.[timeframe]
        if (!buckets) continue
        const row = price[timeframe]
        const missInput = (Number(buckets.i) || 0) + (Number(buckets.cw) || 0)
        total += (missInput * row.cacheMiss + (Number(buckets.cr) || 0) * row.cacheHit + (Number(buckets.o) || 0) * row.output) / 1_000_000
      }
    }
    return total
  }

  /** One empty aggregate, used by the log index. */
  function createAggregate() {
    return { count: 0, i: 0, cr: 0, cw: 0, o: 0, by: {} }
  }

  /** Add one record's tokens into an aggregate. */
  function accumulate(aggregate, record) {
    const target = aggregate ?? createAggregate()
    const i = Number(record.i) || 0
    const cr = Number(record.cr) || 0
    const cw = Number(record.cw) || 0
    const o = Number(record.o) || 0
    target.count += 1
    target.i += i
    target.cr += cr
    target.cw += cw
    target.o += o
    const model = typeof record.m === 'string' && record.m.length > 0 ? record.m : fallbackModel
    const timeframe = timeframeOf(record.t)
    const slot = target.by[model] ?? { idle: emptyBuckets(), peak: emptyBuckets() }
    const buckets = slot[timeframe]
    buckets.i += i
    buckets.cr += cr
    buckets.cw += cw
    buckets.o += o
    target.by[model] = slot
    return target
  }

  return {
    models: () => table,
    peak: () => activePeak,
    setModels(next) {
      if (!next || Object.keys(next).length === 0) return
      for (const key of Object.keys(table)) delete table[key]
      Object.assign(table, next)
    },
    setPeak(next) {
      activePeak = normalizePeak(next)
    },
    timeframeOf,
    amountOfRecord,
    amountOfAggregate,
    createAggregate,
    accumulate,
  }
}
