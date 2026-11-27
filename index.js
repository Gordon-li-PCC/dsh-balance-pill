/**
 * dsh-balance-pill — Host half.
 *
 * Reads the signed-in account through `ctx.deepseekAccount`, folds token usage
 * from committed `assistant/message` session events into a local log, keeps a
 * price table in step with the official price page, and answers the same-origin
 * endpoints the browser half reads:
 *
 *   GET  /dsh-balance/api/summary
 *   GET  /dsh-balance/api/log[?day=YYYY-MM-DD]
 *   POST /dsh-balance/api/log/clear
 *   POST /dsh-balance/api/pricing/sync
 */

import os from 'node:os'
import path from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'

import { createPricing, mergeModels, validateModels } from './lib/pricing.js'
import { createUsageStore, dayKey, startOfDay } from './lib/store.js'
import { PRICING_URL, fetchOfficialPricing } from './lib/official-pricing.js'

const ROUTE_PREFIX = '/dsh-balance/api'
const TOP_UP_URL = 'https://platform.deepseek.com/top_up'
const USAGE_URL = 'https://platform.deepseek.com/usage'
const DEFAULT_CAP_BYTES = 200 * 1024 * 1024
const ACCOUNT_CACHE_MS = 30_000
const PRICING_MAX_AGE_MS = 12 * 60 * 60 * 1000
const PRICING_CHECK_MS = 6 * 60 * 60 * 1000
const BACKFILL_WINDOW_MS = 24 * 60 * 60 * 1000

/** Host services this plugin needs at activation. */
export const inject = ['deepseekAccount', 'webServer']

function warn(message) {
  console.warn(`[dsh-balance-pill] ${message}`)
}

function errorText(error) {
  if (!error) return '未知错误'
  if (typeof error === 'string') return error
  return error.message ?? String(error)
}

function resolveConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const capBytes = Number(source.capBytes)
  return {
    currency: source.currency === 'USD' ? 'USD' : 'CNY',
    capBytes: Number.isFinite(capBytes) && capBytes > 0 ? capBytes : DEFAULT_CAP_BYTES,
    defaultModel: typeof source.defaultModel === 'string' && source.defaultModel.length > 0 ? source.defaultModel : 'deepseek-flash',
    locale: typeof source.locale === 'string' && source.locale.length > 0 ? source.locale : 'zh-CN',
    syncPrices: source.syncPrices !== false,
    peak: source.peak,
    prices: source.prices && typeof source.prices === 'object' ? source.prices : {},
  }
}

function sendJson(response, status, payload) {
  if (response.headersSent) return
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  response.end(body)
}

/** Reads `{ t }` records from assistant messages into the log. */
function recordOf(sessionId, event, fallbackModel) {
  const usage = event?.data?.usage
  if (!usage) return null
  const cachedRead = Number(usage.cacheReadTokens) || 0
  const cachedWrite = Number(usage.cacheWriteTokens) || 0
  const input = Number(usage.inputTokens) || 0
  const output = Number(usage.outputTokens) || 0
  const model = event?.data?.message?.source?.model
  return {
    t: event.time,
    k: sessionId,
    s: event.seq,
    m: typeof model === 'string' && model.length > 0 ? model : fallbackModel,
    i: Math.max(0, input - cachedRead - cachedWrite),
    cr: cachedRead,
    cw: cachedWrite,
    o: output,
  }
}

/**
 * Activate the Host half.
 *
 * Configuration is read from the loader row; every field is optional and the
 * module supplies the documented defaults.
 */
export function apply(ctx, config) {
  const settings = resolveConfig(config)
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const dir = path.join(home, 'balance-pill')
  const pricingFile = path.join(dir, 'pricing.json')
  const pricing = createPricing({
    models: mergeModels(settings.prices),
    peak: settings.peak,
    fallbackModel: settings.defaultModel,
  })
  const store = createUsageStore({
    dir,
    capBytes: settings.capBytes,
    timeframeOf: pricing.timeframeOf,
    amountOfRecord: pricing.amountOfRecord,
    amountOfAggregate: pricing.amountOfAggregate,
    warn,
  })

  const clientMeta = {
    version: '1.0.0',
    locale: settings.locale,
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
  }

  const pricingMeta = {
    updatedAt: 0,
    source: '内置价目',
    error: null,
    syncing: false,
  }

  let accountCache = { at: 0, value: null }

  function defaultLinks() {
    return { topUpUrl: TOP_UP_URL, usageUrl: USAGE_URL }
  }

  function cacheAccount(value) {
    accountCache = { at: Date.now(), value }
    return value
  }

  async function readAccount(force = false) {
    if (!force && accountCache.value && Date.now() - accountCache.at < ACCOUNT_CACHE_MS) {
      return accountCache.value
    }
    const account = ctx.get('deepseekAccount')
    if (!account) {
      return {
        status: 'error',
        error: '账号服务不可用',
        links: defaultLinks(),
        currency: settings.currency,
        amount: null,
        bonus: null,
        name: null,
        id: null,
        fetchedAt: Date.now(),
      }
    }
    let state
    try {
      state = await account.getState()
    } catch (error) {
      return cacheAccount({
        status: 'error',
        error: `读取登录状态失败：${errorText(error)}`,
        links: defaultLinks(),
        currency: settings.currency,
        amount: null,
        bonus: null,
        name: null,
        id: null,
        fetchedAt: Date.now(),
      })
    }
    const links = {
      topUpUrl: typeof state?.links?.topUpUrl === 'string' ? state.links.topUpUrl : TOP_UP_URL,
      usageUrl: typeof state?.links?.usageUrl === 'string' ? state.links.usageUrl : USAGE_URL,
    }
    if (state?.status !== 'credential-stored') {
      return cacheAccount({
        status: 'signed-out',
        error: null,
        links,
        currency: settings.currency,
        amount: null,
        bonus: null,
        name: null,
        id: null,
        fetchedAt: Date.now(),
      })
    }
    try {
      const [profile, balance] = await Promise.all([
        account.getProfile(clientMeta),
        account.getBalance(clientMeta),
      ])
      const profileValue = profile && profile.status === 'ready' ? profile.value : null
      let amount = null
      let bonus = null
      let currency = settings.currency
      if (balance && balance.status === 'ready') {
        const wallets = Array.isArray(balance.value) ? balance.value : []
        const wallet = wallets.find(entry => entry?.currency === settings.currency) ?? wallets[0]
        if (wallet) {
          currency = wallet.currency === 'USD' ? 'USD' : settings.currency
          const parsed = Number(wallet.balance)
          amount = Number.isFinite(parsed) ? parsed : null
        }
        const bonusWallets = Array.isArray(balance.bonusWallets) ? balance.bonusWallets : []
        bonus = bonusWallets
          .filter(entry => (entry?.currency ?? currency) === currency)
          .reduce((sum, entry) => sum + (Number(entry?.balance) || 0), 0)
      }
      return cacheAccount({
        status: 'ready',
        error: null,
        links,
        currency,
        amount,
        bonus,
        name: profileValue?.name ?? null,
        id: profileValue?.id ?? null,
        fetchedAt: Date.now(),
      })
    } catch (error) {
      return cacheAccount({
        status: 'error',
        error: `读取余额失败：${errorText(error)}`,
        links,
        currency: settings.currency,
        amount: null,
        bonus: null,
        name: null,
        id: null,
        fetchedAt: Date.now(),
      })
    }
  }

  async function loadPricingCache() {
    let cached
    try {
      cached = JSON.parse(await readFile(pricingFile, 'utf8'))
    } catch (error) {
      if (error?.code !== 'ENOENT') warn(`读取价目缓存失败：${errorText(error)}`)
      return
    }
    const reason = validateModels(cached?.models)
    if (reason) {
      warn(`价目缓存不可用：${reason}`)
      return
    }
    pricing.setModels(cached.models)
    pricingMeta.updatedAt = Number(cached.updatedAt) || 0
    pricingMeta.source = typeof cached.source === 'string' ? cached.source : PRICING_URL
  }

  async function syncPrices() {
    if (pricingMeta.syncing) return { ...pricingMeta, models: pricing.models() }
    pricingMeta.syncing = true
    pricingMeta.error = null
    try {
      const result = await fetchOfficialPricing()
      pricing.setModels(result.models)
      pricingMeta.updatedAt = result.fetchedAt
      pricingMeta.source = result.source
      await writeFile(
        pricingFile,
        `${JSON.stringify({ models: result.models, updatedAt: result.fetchedAt, source: result.source }, null, 2)}\n`,
        'utf8',
      )
    } catch (error) {
      pricingMeta.error = errorText(error)
      warn(`同步官网价格失败：${pricingMeta.error}`)
    } finally {
      pricingMeta.syncing = false
    }
    return { ...pricingMeta, models: pricing.models() }
  }

  async function ingest(sessionId, event) {
    if (!sessionId) return false
    if (event?.type !== 'assistant/message') return false
    if (!Number.isFinite(event.time)) return false
    if (event.time < startOfDay(Date.now())) return false
    if (event.time <= store.clearedAt) return false
    const record = recordOf(String(sessionId), event, settings.defaultModel)
    if (!record) return false
    return store.append(record)
  }

  async function backfillToday() {
    const sessionQuery = ctx.get('sessionQuery')
    if (!sessionQuery) return
    const from = startOfDay(Date.now())
    let sessions
    try {
      sessions = await sessionQuery.filterSessions([{ kind: 'created-at', from: from - BACKFILL_WINDOW_MS }])
    } catch (error) {
      warn(`回填会话列表失败：${errorText(error)}`)
      return
    }
    for (const session of sessions ?? []) {
      const id = session?.header?.id
      if (!id) continue
      let snapshot
      try {
        snapshot = await sessionQuery.readSession(id)
      } catch {
        continue
      }
      for (const event of snapshot?.events ?? []) {
        if (event?.type !== 'assistant/message') continue
        if (!Number.isFinite(event.time) || event.time < from) continue
        await ingest(id, event).catch(() => {})
      }
    }
  }

  const ready = (async () => {
    await store.init().catch(error => warn(`初始化用量日志失败：${errorText(error)}`))
    await loadPricingCache()
    await backfillToday()
    if (settings.syncPrices && Date.now() - pricingMeta.updatedAt > PRICING_MAX_AGE_MS) {
      void syncPrices()
    }
  })().catch(error => warn(`初始化失败：${errorText(error)}`))

  async function buildSummary(forceAccount) {
    await ready
    const account = await readAccount(forceAccount)
    return {
      ok: true,
      now: Date.now(),
      day: dayKey(Date.now()),
      account,
      today: store.today(),
      log: store.stats(),
      pricing: {
        models: pricing.models(),
        updatedAt: pricingMeta.updatedAt,
        source: pricingMeta.source,
        error: pricingMeta.error,
        syncing: pricingMeta.syncing,
        peak: pricing.peak(),
        currency: settings.currency,
      },
    }
  }

  async function handleRequest(request, response) {
    const method = (request.method ?? 'GET').toUpperCase()
    let url
    try {
      url = new URL(request.url ?? '/', 'http://dsh.local')
    } catch {
      sendJson(response, 400, { ok: false, error: 'invalid url' })
      return
    }
    if (!url.pathname.startsWith(ROUTE_PREFIX)) {
      sendJson(response, 404, { ok: false, error: 'not found' })
      return
    }
    const route = url.pathname.slice(ROUTE_PREFIX.length).replace(/\/+$/, '') || '/'
    try {
      if (route === '/summary' && method === 'GET') {
        sendJson(response, 200, await buildSummary(url.searchParams.get('refresh') === '1'))
        return
      }
      if (route === '/log' && method === 'GET') {
        const day = url.searchParams.get('day')
        if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
          sendJson(response, 200, { ok: true, ...(await store.day(day)) })
          return
        }
        sendJson(response, 200, {
          ok: true,
          days: store.days(),
          stats: store.stats(),
          clearedAt: store.clearedAt,
          capBytes: settings.capBytes,
        })
        return
      }
      if (route === '/log/clear' && method === 'POST') {
        const clearedAt = await store.clear()
        sendJson(response, 200, { ok: true, clearedAt, stats: store.stats() })
        return
      }
      if (route === '/pricing/sync' && method === 'POST') {
        const result = await syncPrices()
        sendJson(response, 200, { ok: true, pricing: { ...result, peak: pricing.peak() } })
        return
      }
      sendJson(response, 404, { ok: false, error: 'not found' })
    } catch (error) {
      warn(`接口 ${route} 失败：${errorText(error)}`)
      sendJson(response, 500, { ok: false, error: errorText(error) })
    }
  }

  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: ROUTE_PREFIX, handler: handleRequest }))

  ctx.effect(() =>
    ctx.on('session/event', (session, event) => {
      if (event?.type !== 'assistant/message') return
      void ingest(session?.id, event).catch(error => warn(`记录用量失败：${errorText(error)}`))
    }),
  )

  if (settings.syncPrices) {
    ctx.effect(() => {
      const timer = setInterval(() => {
        if (Date.now() - pricingMeta.updatedAt <= PRICING_MAX_AGE_MS) return
        void syncPrices()
      }, PRICING_CHECK_MS)
      return () => clearInterval(timer)
    })
  }
}
