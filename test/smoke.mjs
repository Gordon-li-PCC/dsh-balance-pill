/**
 * Host-half smoke test: routes, accumulation, dedupe, the day index, trimming,
 * clearing, the price table, peak detection, and the official-price parser.
 *
 * Run with: node test/smoke.mjs
 */

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { apply } from '../index.js'
import { createPricing, isPeak, mergeModels, validateModels, DEFAULT_MODELS } from '../lib/pricing.js'
import { parsePricingMarkdown } from '../lib/official-pricing.js'
import { createUsageStore, dayKey } from '../lib/store.js'

const results = []
function check(name, fn) {
  try {
    fn()
    results.push(`ok   ${name}`)
  } catch (error) {
    results.push(`FAIL ${name}: ${error.message}`)
    throw error
  }
}

async function waitFor(predicate, timeoutMs = 4000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const value = await predicate()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw new Error('timed out waiting for condition')
}

function isPeakAt(year, month, day, hour, minute = 0) {
  // month is 1-based; the timestamp is the Beijing wall clock shifted back.
  return isPeak(Date.UTC(year, month - 1, day, hour - 8, minute), {
    hours: [[9, 12], [14, 18]],
    days: [1, 2, 3, 4, 5],
    offsetMinutes: 480,
    holidays: [],
  })
}

function callRoute(handler, { method = 'GET', url = '/dsh-balance/api/summary' } = {}) {
  return new Promise((resolve, reject) => {
    const response = {
      headersSent: false,
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
        this.headersSent = true
      },
      end(body) {
        try {
          resolve({ status: this.status, headers: this.headers, body: JSON.parse(body) })
        } catch (error) {
          reject(error)
        }
      },
    }
    Promise.resolve(handler({ method, url }, response)).catch(reject)
  })
}

function fakeCtx() {
  const routes = new Map()
  const listeners = new Map()
  const disposers = []
  const account = {
    async getState() {
      return {
        status: 'credential-stored',
        links: { topUpUrl: 'https://example.test/top_up', usageUrl: 'https://example.test/usage' },
        attempt: null,
      }
    },
    async getProfile() {
      return { status: 'ready', value: { id: 'user-1', name: '测试账号', contact: null } }
    },
    async getBalance() {
      return {
        status: 'ready',
        value: [{ currency: 'CNY', balance: '5.00' }],
        bonusWallets: [{ currency: 'CNY', balance: '3.38' }],
      }
    },
  }
  const sessionQuery = {
    async filterSessions() {
      return []
    },
    async readSession() {
      throw new Error('no persisted session in the smoke test')
    },
  }
  return {
    ctx: {
      get(name) {
        if (name === 'deepseekAccount') return account
        if (name === 'sessionQuery') return sessionQuery
        return undefined
      },
      on(name, listener) {
        const list = listeners.get(name) ?? []
        list.push(listener)
        listeners.set(name, list)
        return () => {}
      },
      effect(callback) {
        const disposer = callback()
        disposers.push(disposer)
        return () => {}
      },
      webServer: {
        register(route) {
          routes.set(route.path, route)
          return () => routes.delete(route.path)
        },
      },
    },
    emit(name, ...args) {
      for (const listener of listeners.get(name) ?? []) listener(...args)
    },
    route() {
      return routes.get('/dsh-balance/api').handler
    },
    disposeAll() {
      for (const disposer of disposers) {
        if (typeof disposer === 'function') disposer()
      }
    },
  }
}

async function main() {
  const home = await mkdtemp(path.join(os.tmpdir(), 'dsh-balance-pill-'))
  process.env.DSH_HOME = home
  try {
    // --- price table -------------------------------------------------------
    check('mergeModels keeps defaults for untouched fields', () => {
      const models = mergeModels({ 'deepseek-flash': { peak: { output: 99 } } })
      assert.equal(models['deepseek-flash'].peak.output, 99)
      assert.equal(models['deepseek-flash'].peak.cacheMiss, DEFAULT_MODELS['deepseek-flash'].peak.cacheMiss)
      assert.equal(models['deepseek-v4-pro'].idle.output, 13.5)
      assert.equal(validateModels(models), null)
    })

    check('validateModels rejects an incomplete table', () => {
      assert.notEqual(validateModels({ 'deepseek-flash': { idle: {}, peak: {} } }), null)
    })

    check('peak detection follows Beijing weekday windows', () => {
      // 2026-11-10 is a Tuesday.
      assert.equal(isPeakAt(2026, 11, 10, 10), true)
      assert.equal(isPeakAt(2026, 11, 10, 12), false)
      assert.equal(isPeakAt(2026, 11, 10, 15), true)
      assert.equal(isPeakAt(2026, 11, 10, 18), false)
      assert.equal(isPeakAt(2026, 11, 10, 23), false)
      // 2026-11-08 is a Sunday.
      assert.equal(isPeakAt(2026, 11, 8, 10), false)
    })

    check('cost uses four buckets and the matching time frame', () => {
      const pricing = createPricing({ models: mergeModels(), peak: undefined })
      const peakTime = Date.UTC(2026, 10, 10, 2, 0) // 10:00 Beijing on a Tuesday
      const idleTime = Date.UTC(2026, 10, 10, 23, 0) // 07:00 Beijing
      const record = { t: peakTime, m: 'deepseek-flash', i: 1_000_000, cr: 0, cw: 0, o: 0 }
      assert.equal(pricing.amountOfRecord(record), 2)
      assert.equal(pricing.amountOfRecord({ ...record, t: idleTime }), 1)
      // Cache writes are billed at the cache-miss price.
      assert.equal(pricing.amountOfRecord({ ...record, i: 0, cw: 1_000_000 }), 2)
      assert.equal(pricing.amountOfRecord({ ...record, i: 0, cr: 1_000_000 }), 0.04)
      assert.equal(pricing.amountOfRecord({ ...record, i: 0, o: 1_000_000 }), 8)
      // Unknown models fall back instead of throwing.
      assert.equal(pricing.amountOfRecord({ ...record, m: 'unknown-model' }), 2)
    })

    // --- official price page ----------------------------------------------
    const sample = [
      '| 模型 | 模型 | 模型 | deepseek-flash(1) | deepseek-v4-pro |',
      '| --- | --- | --- | --- | --- |',
      '| 价格(2) | 百万tokens输入 / （缓存命中） | 空闲时段 | 0.02元 | 0.15元 |',
      '| 价格(2) | 百万tokens输入 / （缓存命中） | 高峰时段 | 0.04元 | 0.30元 |',
      '| 价格(2) | 百万tokens输入 / （缓存未命中） | 空闲时段 | 1元 | 4.5元 |',
      '| 价格(2) | 百万tokens输入 / （缓存未命中） | 高峰时段 | 2元 | 9.0元 |',
      '| 价格(2) | 百万tokens输出 | 空闲时段 | 4元 | 13.5元 |',
      '| 价格(2) | 百万tokens输出 | 高峰时段 | 8元 | 27.0元 |',
      '| 并发限制(3) | 并发限制(3) | 并发限制(3) | 2500 | 500 |',
    ].join('\n')

    check('the official price page is parsed by label', () => {
      const { models } = parsePricingMarkdown(sample)
      assert.deepEqual(Object.keys(models).sort(), ['deepseek-flash', 'deepseek-v4-pro'])
      assert.deepEqual(models['deepseek-flash'], {
        idle: { cacheHit: 0.02, cacheMiss: 1, output: 4 },
        peak: { cacheHit: 0.04, cacheMiss: 2, output: 8 },
      })
      assert.deepEqual(models['deepseek-v4-pro'].peak, { cacheHit: 0.3, cacheMiss: 9, output: 27 })
      assert.equal(validateModels(models), null)
    })

    check('an unparseable page fails loudly', () => {
      assert.throws(() => parsePricingMarkdown('# 没有表格'), /找不到模型列/)
      assert.throws(() => parsePricingMarkdown('| 模型 | deepseek-flash |\n| --- | --- |'), /缺少/)
    })

    // --- store -------------------------------------------------------------
    const store = createUsageStore({
      dir: path.join(home, 'store-check'),
      capBytes: 64 * 1024,
      timeframeOf: () => 'idle',
      amountOfRecord: () => 0.5,
      amountOfAggregate: () => 0,
    })
    await store.init()
    const now = Date.now()
    assert.equal(await store.append({ t: now, k: 'session-a', s: 1, m: 'deepseek-flash', i: 10, cr: 20, cw: 0, o: 5 }), true)
    assert.equal(await store.append({ t: now, k: 'session-a', s: 1, m: 'deepseek-flash', i: 10, cr: 20, cw: 0, o: 5 }), false)
    assert.equal(await store.append({ t: now, k: 'session-a', s: 2, m: 'deepseek-v4-pro', i: 1, cr: 0, cw: 0, o: 1 }), true)
    const todaySummary = store.today()
    assert.equal(todaySummary.count, 2)
    assert.equal(todaySummary.tokens.input, 11)
    assert.equal(todaySummary.tokens.cacheRead, 20)
    assert.equal(todaySummary.tokens.output, 6)
    assert.equal(todaySummary.day, dayKey(now))
    assert.equal(store.stats().records, 2)
    const day = await store.day(dayKey(now))
    assert.equal(day.entries.length, 2)
    assert.equal(day.entries[0].m, 'deepseek-v4-pro')
    assert.equal(day.entries[0].amount, 0.5)

    const clearedAt = await store.clear()
    assert.ok(clearedAt > 0)
    assert.equal(store.stats().records, 0)
    assert.equal(store.today().count, 0)
    assert.equal((await store.day(dayKey(now))).entries.length, 0)
    assert.equal(await store.append({ t: now, k: 'session-b', s: 3, m: 'deepseek-flash', i: 1, cr: 0, cw: 0, o: 1 }), true)
    assert.equal(store.today().count, 1)

    const trimStore = createUsageStore({
      dir: path.join(home, 'trim-check'),
      capBytes: 600,
      timeframeOf: () => 'idle',
      amountOfRecord: () => 0,
      amountOfAggregate: () => 0,
    })
    await trimStore.init()
    for (let index = 0; index < 20; index += 1) {
      await trimStore.append({ t: now + index, k: 'trim-session', s: index, m: 'deepseek-flash', i: 1000, cr: 0, cw: 0, o: 100 })
    }
    const trimStats = trimStore.stats()
    assert.ok(trimStats.bytes <= 600, `still ${trimStats.bytes} bytes`)
    assert.ok(trimStats.records < 20 && trimStats.records > 0, `records ${trimStats.records}`)
    await trimStore.flush()

    // --- plugin routes -----------------------------------------------------
    const fake = fakeCtx()
    apply(fake.ctx, { syncPrices: false })
    const route = fake.route()
    await waitFor(async () => {
      const response = await callRoute(route)
      return response.body?.ok === true
    })

    const usageEvent = (seq, inputTokens, outputTokens) => ({
      type: 'assistant/message',
      seq,
      time: Date.now(),
      data: {
        turn: 1,
        step: 1,
        message: { role: 'assistant', source: { kind: 'model', provider: 'deepseek-account', model: 'deepseek-flash' } },
        stream: [],
        usage: { inputTokens, outputTokens, cacheReadTokens: 600, cacheWriteTokens: 100 },
      },
    })

    fake.emit('session/event', { id: 'live-session' }, usageEvent(1, 1000, 200))
    await waitFor(async () => {
      const response = await callRoute(route)
      return response.body?.today?.count === 1
    })

    const summaryResponse = await callRoute(route)
    assert.equal(summaryResponse.status, 200)
    const summary = summaryResponse.body
    assert.equal(summary.account.status, 'ready')
    assert.equal(summary.account.amount, 5)
    assert.equal(summary.account.bonus, 3.38)
    assert.equal(summary.account.name, '测试账号')
    assert.equal(summary.account.id, 'user-1')
    assert.equal(summary.account.currency, 'CNY')
    assert.equal(summary.today.count, 1)
    assert.equal(summary.today.tokens.input, 300)
    assert.equal(summary.today.tokens.cacheRead, 600)
    assert.equal(summary.today.tokens.cacheWrite, 100)
    assert.equal(summary.today.tokens.output, 200)
    assert.equal(summary.today.total, 1200)
    assert.ok(summary.today.amount > 0)
    assert.equal(summary.log.records, 1)
    assert.ok(summary.pricing.models['deepseek-flash'].idle.cacheMiss === 1)
    assert.equal(summary.pricing.error, null)

    // The same session event seen twice must not be counted twice.
    fake.emit('session/event', { id: 'live-session' }, usageEvent(1, 1000, 200))
    await new Promise(resolve => setTimeout(resolve, 60))
    const afterDuplicate = await callRoute(route)
    assert.equal(afterDuplicate.body.today.count, 1)
    assert.equal(afterDuplicate.body.log.records, 1)

    const logList = await callRoute(route, { url: '/dsh-balance/api/log' })
    assert.equal(logList.status, 200)
    assert.equal(logList.body.days.length, 1)
    assert.equal(logList.body.days[0].day, dayKey(Date.now()))
    assert.equal(logList.body.days[0].count, 1)
    assert.equal(logList.body.stats.days, 1)

    const logDay = await callRoute(route, { url: `/dsh-balance/api/log?day=${dayKey(Date.now())}` })
    assert.equal(logDay.status, 200)
    assert.equal(logDay.body.entries.length, 1)
    assert.equal(logDay.body.entries[0].total, 1200)
    assert.ok(logDay.body.entries[0].amount > 0)

    const cleared = await callRoute(route, { url: '/dsh-balance/api/log/clear', method: 'POST' })
    assert.equal(cleared.status, 200)
    assert.equal(cleared.body.stats.records, 0)
    const afterClear = await callRoute(route)
    assert.equal(afterClear.body.today.count, 0)

    // Records older than the clear marker are refused.
    const stale = { ...usageEvent(2, 500, 50), time: Date.now() - 1000 }
    fake.emit('session/event', { id: 'live-session' }, stale)
    await new Promise(resolve => setTimeout(resolve, 60))
    assert.equal((await callRoute(route)).body.today.count, 0)

    const unknown = await callRoute(route, { url: '/dsh-balance/api/nope' })
    assert.equal(unknown.status, 404)
    const wrongMethod = await callRoute(route, { url: '/dsh-balance/api/summary', method: 'POST' })
    assert.equal(wrongMethod.status, 404)

    fake.disposeAll()

    results.push('ok   all host-half checks passed')
    console.log(results.join('\n'))
  } finally {
    await rm(home, { recursive: true, force: true }).catch(() => {})
  }
}

main().catch(error => {
  console.error(results.join('\n'))
  console.error(error)
  process.exitCode = 1
})
