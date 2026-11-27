/**
 * dsh-balance-pill — browser half.
 *
 * Two slots: a pill in the conversation header corner, and the panel plus log
 * dialog in the frame-wide overlay (so they are never clipped by a column).
 * All data comes from the Host half through same-origin endpoints.
 */
window.__ModuleLoader__.load({
  id: 'dsh-balance-pill',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'balance-pill'
    const API = '/dsh-balance/api'
    const PRICING_PAGE = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing.md'
    const PILL_SLOT = 'conversation.session.header.corner'
    const OVERLAY_SLOT = 'shell.overlay'

    const EN = {
      'pill.title': 'Balance and usage',
      'pill.signIn': 'Sign in',
      'pill.empty': 'Balance',
      'panel.title': 'My usage and balance',
      'panel.subtitle': 'Stats for {date}',
      'panel.refresh': 'Refresh',
      'panel.close': 'Close',
      'card.account': 'Account',
      'card.account.link': 'Top up',
      'card.account.missing': 'Not signed in',
      'card.account.failed': 'Read failed',
      'card.account.hint': 'Sign in from Settings and Account, then reopen this panel.',
      'card.balance': 'Balance',
      'card.bonus': 'Bonus {amount}',
      'card.todaySpent': 'Spent today',
      'card.calls': '{count} model calls',
      'card.todayTokens': 'Tokens today',
      'card.tokensBreakdown': 'Input {input} · Cached {cached} · Output {output}',
      'log.title': 'Usage log',
      'log.meta': 'File {size} · {count} records · {days} days · cap {cap}',
      'log.view': 'View log',
      'log.clear': 'Clear',
      'log.clearConfirm': 'Clear every local usage record? This cannot be undone.',
      'log.empty': 'No records yet today',
      'log.daysSummary': '{days} days in total',
      'log.colDay': 'Date',
      'log.colCalls': 'Calls',
      'log.colAmount': 'Cost',
      'log.colTokens': 'Tokens',
      'log.callsUnit': '{count} calls',
      'log.today': 'today',
      'log.detailTitle': 'Usage log · {date}',
      'log.detailMeta': '{count} calls · {tokens} tokens · {amount}',
      'log.limitNote': ' (latest 500 only)',
      'log.clearFailed': 'Clear failed: {error}',
      'log.openDay': 'Open {date}',
      'log.back': 'Back',
      'log.colTime': 'Time',
      'log.colModel': 'Model / tokens (input · cached · output)',
      'log.emptyDay': 'No records for this day',
      'pricing.title': 'Prices (official, CNY per million tokens)',
      'pricing.sync': 'Sync prices',
      'pricing.syncing': 'Syncing…',
      'pricing.row': 'Cache hit {hit} · Cache miss {miss} · Output {out}',
      'pricing.peakNote': 'Each row is idle / peak; peak is Beijing time Monday to Friday 9:00-12:00 and 14:00-18:00, excluding public holidays.',
      'pricing.peakLabel': 'Peak: ',
      'pricing.peakDetail': '{days} {hours} ({zone}, excluding public holidays); every other time is idle.',
      'pricing.builtin': 'Built-in prices (not synced yet)',
      'pricing.sourceLabel': 'Source: ',
      'pricing.updatedAt': ' · updated {time}',
      'pricing.note': 'Amounts are estimated from token counts. The DeepSeek platform bill is authoritative.',
      'pricing.failed': 'Sync failed: {error}',
      'state.loading': 'Loading…',
      'state.failed': 'Failed: {error}',
    }

    const ZH = {
      'pill.title': '余额与用量',
      'pill.signIn': '登录',
      'pill.empty': '余额',
      'panel.title': '我的使用和余量',
      'panel.subtitle': '统计日 {date}',
      'panel.refresh': '刷新',
      'panel.close': '关闭',
      'card.account': '绑定账号',
      'card.account.link': '官方充值',
      'card.account.missing': '未登录',
      'card.account.failed': '读取失败',
      'card.account.hint': '在「设置 → 账号」登录后重新打开此面板即可读取余额。',
      'card.balance': '余额',
      'card.bonus': '赠金 {amount}',
      'card.todaySpent': '今日使用余额',
      'card.calls': '{count} 次模型调用',
      'card.todayTokens': '今日 Token',
      'card.tokensBreakdown': '输入 {input} · 缓存 {cached} · 输出 {output}',
      'log.title': '消耗日志',
      'log.meta': '文件 {size} · {count} 条记录 · {days} 天 · 上限 {cap}',
      'log.view': '查看日志',
      'log.clear': '清除日志',
      'log.clearConfirm': '确定清除本机全部消耗日志？该操作不可撤销。',
      'log.empty': '今天还没有记录',
      'log.daysSummary': '共 {days} 天',
      'log.colDay': '日期',
      'log.colCalls': '调用次数',
      'log.colAmount': '消耗余额',
      'log.colTokens': 'Token',
      'log.callsUnit': '{count} 次调用',
      'log.today': '今天',
      'log.detailTitle': '消耗日志 · {date}',
      'log.detailMeta': '{count} 次调用 · {tokens} token · {amount}',
      'log.limitNote': '（仅列最近 500 条）',
      'log.clearFailed': '清除失败：{error}',
      'log.openDay': '打开 {date}',
      'log.back': '返回',
      'log.colTime': '时间',
      'log.colModel': '模型 / Token（输入·缓存·输出）',
      'log.emptyDay': '这一天没有记录',
      'pricing.title': '收费标准（官方价，元/百万 token）',
      'pricing.sync': '同步官网价格',
      'pricing.syncing': '同步中…',
      'pricing.row': '缓存命中 {hit} · 缓存未命中 {miss} · 输出 {out}',
      'pricing.peakNote': '每行按「闲时/高峰」两档；高峰为北京时间周一至周五 9:00-12:00、14:00-18:00（不含法定节假日）。',
      'pricing.peakLabel': '高峰时段：',
      'pricing.peakDetail': '{days} {hours}（{zone}，不含法定节假日）；其余时间为闲时。',
      'pricing.builtin': '内置价目（尚未同步）',
      'pricing.sourceLabel': '价目来源：',
      'pricing.updatedAt': ' · 更新于 {time}',
      'pricing.note': '金额按 token 估算，实际扣费以 DeepSeek 开放平台账单为准。',
      'pricing.failed': '同步失败：{error}',
      'state.loading': '读取中…',
      'state.failed': '读取失败：{error}',
    }

    const DICTS = { zh: ZH, en: EN }

    let clientCtx = null
    let currentLocale = 'zh-CN'

    function isChinese(locale) {
      return /^zh/i.test(String(locale ?? ''))
    }

    function dictFor(locale) {
      return isChinese(locale) ? ZH : EN
    }

    function T(key) {
      const dict = dictFor(currentLocale)
      const value = dict[key]
      return typeof value === 'string' ? value : key
    }

    function fill(text, vars) {
      return String(text).replace(/\{(\w+)\}/g, (match, name) =>
        vars && Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
      )
    }

    function money(currency, value) {
      if (value === null || value === undefined || value === '') return '--'
      const number = Number(value)
      if (!Number.isFinite(number)) return '--'
      return `${currency === 'USD' ? '$' : '¥'}${number.toFixed(2)}`
    }

    function estimate(currency, value) {
      if (value === null || value === undefined || value === '') return '--'
      const number = Number(value)
      if (!Number.isFinite(number)) return '--'
      const symbol = currency === 'USD' ? '$' : '¥'
      if (number > 0 && number < 0.01) return `${symbol}<0.01`
      return `${symbol}${number.toFixed(2)}`
    }

    function tokens(value) {
      const number = Number(value) || 0
      const round = input => Math.round(input * 10) / 10
      const trim = input => String(round(input)).replace(/\.0$/, '')
      if (number >= 1_000_000) return `${trim(number / 1_000_000)}M`
      if (number >= 1_000) return `${trim(number / 1_000)}K`
      return String(number)
    }

    function bytes(value) {
      const number = Number(value) || 0
      if (number >= 1024 * 1024 * 1024) return `${(number / (1024 * 1024 * 1024)).toFixed(1)} GB`
      if (number >= 1024 * 1024) return `${(number / (1024 * 1024)).toFixed(1)} MB`
      if (number >= 1024) return `${(number / 1024).toFixed(1)} KB`
      return `${number} B`
    }

    function clock(time) {
      const date = new Date(Number(time) || Date.now())
      const pad = value => String(value).padStart(2, '0')
      return `${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function stamp(time) {
      const number = Number(time)
      if (!Number.isFinite(number) || number <= 0) return '--'
      const date = new Date(number)
      const pad = value => String(value).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function dayLabel(day) {
      return String(day ?? '').replace(/-/g, '/')
    }

    /** Peak windows as configured: the label is rendered separately. */
    function peakText(peak) {
      if (!peak || !Array.isArray(peak.hours) || peak.hours.length === 0) return ''
      const offset = Number(peak.offsetMinutes) || 0
      const sign = offset >= 0 ? '+' : '-'
      const hours = peak.hours
        .filter(entry => Array.isArray(entry) && entry.length === 2)
        .map(([start, end]) => `${String(start).padStart(2, '0')}:00-${String(end).padStart(2, '0')}:00`)
        .join('、')
      const names = isChinese(currentLocale)
        ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
        : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      const days = (Array.isArray(peak.days) ? peak.days : [])
        .map(day => names[day] ?? '')
        .filter(Boolean)
        .join('、')
      return fill(T('pricing.peakDetail'), {
        days: days || '—',
        hours: hours || '—',
        zone: `UTC${sign}${Math.abs(offset) / 60}`,
      })
    }

    function createStore(initial) {
      let state = initial
      const listeners = new Set()
      return {
        get() {
          return state
        },
        set(patch) {
          const next = typeof patch === 'function' ? patch(state) : { ...state, ...patch }
          if (next === state) return
          state = next
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch {
              /* a broken subscriber must not stop the others */
            }
          }
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      }
    }

    const store = createStore({
      open: false,
      anchor: null,
      data: null,
      loading: false,
      error: null,
      view: 'panel',
      logDays: null,
      logStats: null,
      logDay: null,
      logLoading: false,
      logError: null,
      actionError: null,
      busy: null,
    })

    function useStoreValue() {
      const [, setTick] = React.useState(0)
      React.useEffect(() => store.subscribe(() => setTick(value => value + 1)), [])
      return store.get()
    }

    function useLocale() {
      const [, setTick] = React.useState(0)
      React.useEffect(() => {
        if (!clientCtx) return
        return clientCtx.locale.subscribe(() => setTick(value => value + 1))
      }, [])
      return currentLocale
    }

    async function request(path, options) {
      const response = await fetch(path, {
        credentials: 'same-origin',
        cache: 'no-store',
        ...options,
      })
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok) throw new Error(payload?.error || `HTTP ${response.status}`)
      if (payload && payload.ok === false) throw new Error(payload.error || 'request failed')
      return payload
    }

    let summaryInflight = null
    async function loadSummary(force) {
      if (summaryInflight) return summaryInflight
      store.set({ loading: true, error: null })
      summaryInflight = (async () => {
        try {
          const data = await request(`${API}/summary${force ? '?refresh=1' : ''}`)
          store.set({ data, loading: false, error: null })
          return data
        } catch (error) {
          store.set({ loading: false, error: error?.message ?? String(error) })
          return null
        } finally {
          summaryInflight = null
        }
      })()
      return summaryInflight
    }

    async function loadDays() {
      store.set({ logLoading: true, logError: null })
      try {
        const payload = await request(`${API}/log`)
        store.set({
          logLoading: false,
          logDays: Array.isArray(payload.days) ? payload.days : [],
          logStats: payload.stats ?? null,
        })
      } catch (error) {
        store.set({ logLoading: false, logError: error?.message ?? String(error) })
      }
    }

    async function loadDay(day) {
      store.set({ logLoading: true, logError: null, logDay: null })
      try {
        const payload = await request(`${API}/log?day=${encodeURIComponent(day)}`)
        store.set({ logLoading: false, logDay: payload })
      } catch (error) {
        store.set({ logLoading: false, logError: error?.message ?? String(error) })
      }
    }

    function openPanel(element) {
      store.set({ open: true, view: 'panel', logDay: null, anchor: element ?? null })
      void loadSummary(true)
    }

    function closePanel() {
      const anchor = store.get().anchor
      store.set({ open: false, view: 'panel', logDay: null, actionError: null })
      if (anchor && typeof anchor.focus === 'function') {
        try {
          anchor.focus()
        } catch {
          /* focus restoration is best effort */
        }
      }
    }

    function openLog() {
      store.set({ view: 'log', logDay: null })
      void loadDays()
    }

    function backToDays() {
      store.set({ logDay: null })
      void loadDays()
    }

    async function clearLog() {
      if (store.get().busy) return
      if (typeof window.confirm === 'function' && !window.confirm(T('log.clearConfirm'))) return
      store.set({ busy: 'clear', actionError: null })
      try {
        await request(`${API}/log/clear`, { method: 'POST' })
      } catch (error) {
        // Kept apart from logError: reloading the day list clears that one.
        store.set({ actionError: fill(T('log.clearFailed'), { error: error?.message ?? String(error) }) })
      } finally {
        store.set({ busy: null })
      }
      await loadDays()
      await loadSummary(false)
      const state = store.get()
      if (state.logDay) void loadDay(state.logDay.day)
    }

    async function syncPrices() {
      if (store.get().busy) return
      store.set({ busy: 'sync' })
      try {
        await request(`${API}/pricing/sync`, { method: 'POST' })
      } catch (error) {
        store.set({ actionError: fill(T('state.failed'), { error: error?.message ?? String(error) }) })
      } finally {
        store.set({ busy: null })
      }
      await loadSummary(true)
    }

    const CSS = [
      '.dshbp-pill{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 14px;border-radius:999px !important;pointer-events:auto;',
      'border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;font-weight:600;line-height:1;cursor:pointer;',
      'transition:background .15s ease,border-color .15s ease}',
      '.dshbp-pill:hover{background:var(--dsw-alias-bg-overlay);border-color:var(--dsw-alias-brand-primary)}',
      '.dshbp-pill:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dshbp-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-idle-primary);flex:none}',
      '.dshbp-dot[data-state="ok"]{background:var(--dsw-alias-state-success-primary)}',
      '.dshbp-dot[data-state="error"]{background:var(--dsw-alias-state-error-primary)}',
      '.dshbp-dot[data-state="busy"]{background:var(--dsw-alias-state-warn-primary)}',
      '.dshbp-label{white-space:nowrap;letter-spacing:.01em}',
      '.dshbp-scrim{position:fixed;inset:0;z-index:2147482000;background:transparent;pointer-events:auto}',
      '.dshbp-scrim--dialog{background:rgba(15,18,22,.32);z-index:2147482010}',
      '.dshbp-panel{position:fixed;z-index:2147482001;pointer-events:auto;display:flex;flex-direction:column;gap:10px;',
      'padding:16px;border-radius:14px;border:1px solid var(--dsw-alias-border-l1);',
      'background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);',
      'box-shadow:0 24px 64px rgba(16,20,28,.22);overflow:auto;box-sizing:border-box;',
      '--dshbp-ink:#000000}',
      'body[data-ds-dark-theme] .dshbp-panel{--dshbp-ink:#ffffff}',
      '.dshbp-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}',
      '.dshbp-head-line{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}',
      '.dshbp-title{font-size:22.5px;font-weight:600;line-height:1.25}',
      '.dshbp-sub{margin-top:2px;font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dshbp-sub.dshbp-sub--inline{margin-top:0;font-size:16.5px;line-height:1.3}',
      '.dshbp-head-actions{display:flex;align-items:center;gap:4px}',
      '.dshbp-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;',
      'padding:0 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);',
      'background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);',
      'font:inherit;font-size:12.5px;font-weight:500;line-height:1;cursor:pointer;white-space:nowrap;box-sizing:border-box;',
      'transition:background .15s ease,border-color .15s ease}',
      '.dshbp-btn:hover{background:var(--dsw-alias-bg-overlay);border-color:var(--dsw-alias-border-l2)}',
      '.dshbp-btn[disabled]{opacity:.45;cursor:default}',
      '.dshbp-btn--primary{font-weight:600}',
      '.dshbp-btn--danger{color:var(--dsw-alias-state-error-primary);font-weight:600}',
      '.dshbp-btn--framed{border-width:1px;border-color:var(--dsw-alias-bg-overlay)}',
      '.dshbp-btn--framed:hover{border-color:var(--dsw-alias-border-l2)}',
      '.dshbp-btn--lg{height:34px;padding:0 16px;border-radius:9px;font-size:13.5px;font-weight:600}',
      '.dshbp-icon-btn{width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;',
      'border-radius:8px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);',
      'font-size:17px;line-height:1;cursor:pointer}',
      '.dshbp-icon-btn:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary)}',
      '.dshbp-icon-btn--lg{width:34px;height:34px;border-radius:9px;font-size:18px}',
      '.dshbp-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
      '.dshbp-card{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:10px;',
      'border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);min-width:0}',
      '.dshbp-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;',
      'font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dshbp-card-title{font-size:11px}',
      '.dshbp-link{display:inline-flex;align-items:center;gap:2px;height:21px;padding:0 7px;border-radius:6px;',
      'border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-label-secondary);text-decoration:none;font-size:11px;white-space:nowrap}',
      '.dshbp-link:hover{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}',
      '.dshbp-card-main{font-size:20px;font-weight:600;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshbp-card-main--text{font-size:15px}',
      '.dshbp-card-foot{font-size:11px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshbp-block{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:10px;',
      'border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}',
      '.dshbp-block--row{flex-direction:row;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px}',
      '.dshbp-block-main{display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 auto}',
      '.dshbp-block--row .dshbp-block-meta{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;min-width:0;flex:0 1 auto}',
      '.dshbp-block--row .dshbp-actions{flex:none}',
      '.dshbp-block-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.dshbp-block-title{font-size:12.5px;font-weight:600;white-space:nowrap}',
      '.dshbp-block-meta{font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dshbp-actions{display:flex;align-items:center;gap:6px}',
      '.dshbp-price-row{display:grid;grid-template-columns:136px 1fr;gap:8px;font-size:12px;line-height:1.5}',
      '.dshbp-price-model{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;font-weight:600;color:var(--dshbp-ink, #000)}',
      '.dshbp-price-value{color:var(--dshbp-ink, #000)}',
      '.dshbp-note{font-size:11px;line-height:1.55;color:var(--dsw-alias-label-secondary);margin:0}',
      '.dshbp-note--ink{color:var(--dshbp-ink, #000)}',
      '.dshbp-strong{font-weight:600;color:var(--dshbp-ink, #000)}',
      '.dshbp-srclink{color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:2px}',
      '.dshbp-srclink:hover{color:var(--dsw-alias-brand-primary);text-decoration-thickness:2px}',
      '.dshbp-banner{font-size:11.5px;line-height:1.5;padding:8px 10px;border-radius:8px;',
      'border:1px solid var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
      '.dshbp-dialog{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147482011;pointer-events:auto;',
      'display:flex;flex-direction:column;width:min(760px,calc(100vw - 32px));max-height:min(640px,calc(100vh - 64px));',
      'border-radius:14px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-overlay);',
      'color:var(--dsw-alias-label-primary);box-shadow:0 28px 72px rgba(16,20,28,.28);overflow:hidden}',
      '.dshbp-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 16px 10px}',
      '.dshbp-dialog-title{font-size:15px;font-weight:600}',
      '.dshbp-dialog-sub{margin-top:2px;font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dshbp-dialog-body{flex:1;min-height:0;overflow:auto;padding:0 8px 12px}',
      '.dshbp-table{width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed}',
      '.dshbp-table th,.dshbp-table td{padding:8px 8px;text-align:left;',
      'border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:middle}',
      '.dshbp-table th{font-size:11px;font-weight:500;color:var(--dsw-alias-label-secondary);',
      'position:sticky;top:0;background:var(--dsw-alias-bg-overlay)}',
      '.dshbp-table td.dshbp-num,.dshbp-table th.dshbp-num{text-align:right}',
      '.dshbp-table tr.dshbp-click{cursor:pointer}',
      '.dshbp-table tr.dshbp-click:hover td{background:var(--dsw-alias-bg-layer-2)}',
      '.dshbp-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px}',
      '.dshbp-dialog:focus{outline:none}',
      '.dshbp-dialog-body:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
      '.dshbp-rowbtn{background:none;border:none;padding:0;font:inherit;color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;border-radius:4px}',
      '.dshbp-rowbtn:hover{text-decoration:underline}',
      '.dshbp-rowbtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dshbp-empty{padding:28px 12px;text-align:center;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '@media (max-width:720px){.dshbp-grid{grid-template-columns:1fr}}',
    ].join('')

    function Style() {
      return h('style', { key: 'dshbp-style' }, CSS)
    }

    function Banner({ text }) {
      if (!text) return null
      return h('div', { className: 'dshbp-banner' }, text)
    }

    function Pill() {
      useLocale()
      const state = useStoreValue()
      React.useEffect(() => {
        void loadSummary(false)
        const timer = setInterval(() => {
          if (!document.hidden) void loadSummary(false)
        }, 60_000)
        const onVisible = () => {
          if (!document.hidden) void loadSummary(false)
        }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [])

      const account = state.data?.account
      const amount = account?.amount
      const hasAmount = amount !== null && amount !== undefined && Number.isFinite(Number(amount))
      const status = state.error ? 'error' : (account?.status ?? 'loading')
      const dotState = state.error || status === 'error' ? 'error' : status === 'ready' ? 'ok' : status === 'signed-out' ? 'idle' : 'busy'
      let label = T('pill.empty')
      if (hasAmount) label = money(account.currency, amount)
      else if (status === 'signed-out') label = T('pill.signIn')
      else if (!state.data && !state.error) label = '···'

      return h(
        React.Fragment,
        null,
        h(Style),
        h(
          'button',
          {
            type: 'button',
            className: 'dshbp-pill',
            // Inline radius wins over any host button rule; the class keeps the
            // rest of the shape for browsers that ignore the inline value.
            style: { borderRadius: '999px' },
            'data-state': status,
            title: T('pill.title'),
            'aria-label': T('pill.title'),
            'aria-haspopup': 'dialog',
            'aria-expanded': state.open ? 'true' : 'false',
            onClick: event => {
              event.stopPropagation()
              if (store.get().open) closePanel()
              else openPanel(event.currentTarget)
            },
          },
          h('span', { className: 'dshbp-dot', 'data-state': dotState, 'aria-hidden': true }),
          h('span', { className: 'dshbp-label' }, label),
        ),
      )
    }

    function Panel({ state }) {
      const [tick, setTick] = React.useState(0)
      React.useEffect(() => {
        const onResize = () => setTick(value => value + 1)
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
      }, [])

      const anchor = state.anchor
      const rect = anchor && typeof anchor.getBoundingClientRect === 'function' ? anchor.getBoundingClientRect() : null
      const viewportWidth = window.innerWidth
      const width = Math.min(680, Math.max(240, viewportWidth - 16))
      const right = rect
        ? Math.max(8, Math.min(viewportWidth - rect.right, viewportWidth - width - 8))
        : 16
      const top = rect ? rect.bottom + 8 : 64
      const maxHeight = Math.max(160, window.innerHeight - top - 12)

      const data = state.data ?? {}
      const account = data.account ?? { status: 'loading', links: {} }
      const today = data.today ?? { day: data.day ?? '', count: 0, total: 0, amount: 0, tokens: {} }
      const log = data.log ?? { bytes: 0, records: 0, days: 0, capBytes: 0 }
      const pricing = data.pricing ?? { models: {}, currency: 'CNY', updatedAt: 0, source: '', error: null, syncing: false }
      const currency = account.currency ?? pricing.currency ?? 'CNY'
      // Estimates are always computed from the CNY price table, whatever wallet currency is shown.
      const estimateCurrency = pricing.currency ?? 'CNY'
      const links = account.links ?? {}
      const models = pricing.models ?? {}
      const busy = state.busy
      const logMetaText = fill(T('log.meta'), {
        size: bytes(log.bytes),
        count: log.records ?? 0,
        days: log.days ?? 0,
        cap: bytes(log.capBytes),
      })

      const banner = state.error
        ? fill(T('state.failed'), { error: state.error })
        : state.actionError
          ? state.actionError
          : account.error
            ? account.error
            : pricing.error
              ? fill(T('pricing.failed'), { error: pricing.error })
              : null

      const accountFoot = account.status === 'ready'        ? account.id
          ? `ID ${account.id}`
          : ''
        : account.status === 'signed-out'
          ? T('card.account.hint')
          : ''

      const accountName = account.status === 'ready'
        ? account.name || T('card.account.missing')
        : account.status === 'signed-out'
          ? T('card.account.missing')
          : account.status === 'error'
            ? T('card.account.failed')
            : T('state.loading')

      return h(
        'section',
        {
          className: 'dshbp-panel',
          style: { top: `${top}px`, right: `${right}px`, width: `${width}px`, maxHeight: `${maxHeight}px` },
          role: 'dialog',
          'aria-label': T('panel.title'),
        },
        h(
          'div',
          { className: 'dshbp-head' },
          h(
            'div',
            { className: 'dshbp-head-text' },
            h(
              'div',
              { className: 'dshbp-head-line' },
              h('span', { className: 'dshbp-title' }, T('panel.title')),
              h(
                'span',
                { className: 'dshbp-sub dshbp-sub--inline' },
                fill(T('panel.subtitle'), { date: dayLabel(today.day || data.day || '') }),
              ),
              state.loading ? h('span', { className: 'dshbp-sub dshbp-sub--inline' }, T('state.loading')) : null,
            ),
          ),
          h(
            'div',
            { className: 'dshbp-head-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'dshbp-btn dshbp-btn--lg',
                disabled: state.loading,
                onClick: () => void loadSummary(true),
              },
              T('panel.refresh'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dshbp-icon-btn dshbp-icon-btn--lg',
                title: T('panel.close'),
                'aria-label': T('panel.close'),
                onClick: closePanel,
              },
              '×',
            ),
          ),
        ),
        h(Banner, { text: banner }),
        h(
          'div',
          { className: 'dshbp-grid' },
          h(
            'div',
            { className: 'dshbp-card' },
            h(
              'div',
              { className: 'dshbp-card-head' },
              h('span', { className: 'dshbp-card-title' }, T('card.account')),
              h(
                'a',
                {
                  className: 'dshbp-link',
                  href: links.topUpUrl || 'https://platform.deepseek.com/top_up',
                  target: '_blank',
                  rel: 'noreferrer',
                },
                `${T('card.account.link')} ↗`,
              ),
            ),
            h('div', { className: 'dshbp-card-main dshbp-card-main--text' }, accountName),
            h('div', { className: 'dshbp-card-foot', title: accountFoot }, accountFoot),
          ),
          h(
            'div',
            { className: 'dshbp-card' },
            h('div', { className: 'dshbp-card-head' }, h('span', { className: 'dshbp-card-title' }, T('card.balance'))),
            h('div', { className: 'dshbp-card-main' }, money(currency, account.amount)),
            h(
              'div',
              { className: 'dshbp-card-foot' },
              account.bonus === null || account.bonus === undefined
                ? ''
                : fill(T('card.bonus'), { amount: money(currency, account.bonus) }),
            ),
          ),
          h(
            'div',
            { className: 'dshbp-card' },
            h('div', { className: 'dshbp-card-head' }, h('span', { className: 'dshbp-card-title' }, T('card.todaySpent'))),
            h('div', { className: 'dshbp-card-main' }, estimate(estimateCurrency, today.amount)),
            h('div', { className: 'dshbp-card-foot' }, fill(T('card.calls'), { count: today.count ?? 0 })),
          ),
          h(
            'div',
            { className: 'dshbp-card' },
            h('div', { className: 'dshbp-card-head' }, h('span', { className: 'dshbp-card-title' }, T('card.todayTokens'))),
            h('div', { className: 'dshbp-card-main' }, tokens(today.total)),
            h(
              'div',
              { className: 'dshbp-card-foot' },
              fill(T('card.tokensBreakdown'), {
                input: tokens(today.tokens?.input),
                cached: tokens((today.tokens?.cacheRead ?? 0) + (today.tokens?.cacheWrite ?? 0)),
                output: tokens(today.tokens?.output),
              }),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dshbp-block dshbp-block--row' },
          h(
            'div',
            { className: 'dshbp-block-main' },
            h('span', { className: 'dshbp-block-title' }, T('log.title')),
            h(
              'span',
              { className: 'dshbp-block-meta', title: logMetaText },
              logMetaText,
            ),
          ),
          h(
            'div',
            { className: 'dshbp-actions' },
            h('button', { type: 'button', className: 'dshbp-btn dshbp-btn--primary dshbp-btn--framed', onClick: openLog }, T('log.view')),
            h(
              'button',
              {
                type: 'button',
                className: 'dshbp-btn dshbp-btn--danger dshbp-btn--framed',
                disabled: Boolean(busy) || (log.records ?? 0) === 0,
                onClick: () => void clearLog(),
              },
              T('log.clear'),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dshbp-block' },
          h(
            'div',
            { className: 'dshbp-block-head' },
            h('span', { className: 'dshbp-block-title' }, T('pricing.title')),
            h(
              'button',
              {
                type: 'button',
                className: 'dshbp-btn dshbp-btn--primary dshbp-btn--framed',
                disabled: Boolean(busy) || pricing.syncing,
                onClick: () => void syncPrices(),
              },
              busy === 'sync' || pricing.syncing ? T('pricing.syncing') : T('pricing.sync'),
            ),
          ),
          ...Object.entries(models).map(([model, table]) =>
            h(
              'div',
              { className: 'dshbp-price-row', key: model },
              h('div', { className: 'dshbp-price-model' }, model),
              h(
                'div',
                { className: 'dshbp-price-value' },
                fill(T('pricing.row'), {
                  hit: `${table.idle.cacheHit}/${table.peak.cacheHit}`,
                  miss: `${table.idle.cacheMiss}/${table.peak.cacheMiss}`,
                  out: `${table.idle.output}/${table.peak.output}`,
                }),
              ),
            ),
          ),
          h(
            'p',
            { className: 'dshbp-note dshbp-note--ink' },
            h('span', { className: 'dshbp-strong' }, T('pricing.peakLabel')),
            h('span', null, peakText(pricing.peak) || T('pricing.peakNote')),
          ),
          h(
            'p',
            { className: 'dshbp-note dshbp-note--ink' },
            h('span', { className: 'dshbp-strong' }, T('pricing.sourceLabel')),
            pricing.updatedAt > 0
              ? h(
                  React.Fragment,
                  null,
                  h(
                    'a',
                    {
                      className: 'dshbp-srclink',
                      href: pricing.source || PRICING_PAGE,
                      target: '_blank',
                      rel: 'noreferrer',
                    },
                    pricing.source || PRICING_PAGE,
                  ),
                  h('span', null, fill(T('pricing.updatedAt'), { time: stamp(pricing.updatedAt) })),
                )
              : h('span', null, T('pricing.builtin')),
          ),
          h('p', { className: 'dshbp-note' }, T('pricing.note')),
        ),
      )
    }

    function LogDialog({ state }) {
      const day = state.logDay
      const stats = state.logStats ?? state.data?.log ?? { bytes: 0, records: 0, days: 0, capBytes: 0 }
      const days = state.logDays ?? []
      const currency = state.data?.pricing?.currency ?? 'CNY'
      const dialogRef = React.useRef(null)
      React.useEffect(() => {
        if (dialogRef.current) dialogRef.current.focus()
      }, [])

      const title = day ? fill(T('log.detailTitle'), { date: dayLabel(day.day) }) : T('log.title')
      const subtitle = day
        ? `${fill(T('log.detailMeta'), {
            count: day.count ?? 0,
            tokens: tokens(day.total),
            amount: estimate(currency, day.amount),
          })}${day.truncated ? T('log.limitNote') : ''}`
        : fill(T('log.meta'), {
            size: bytes(stats.bytes),
            count: stats.records ?? 0,
            days: stats.days ?? 0,
            cap: bytes(stats.capBytes),
          })

      const head = h(
        'div',
        { className: 'dshbp-dialog-head' },
        h(
          'div',
          null,
          h('div', { className: 'dshbp-dialog-title' }, title),
          h('div', { className: 'dshbp-dialog-sub' }, subtitle),
        ),
        h(
          'div',
          { className: 'dshbp-actions' },
          day ? h('button', { type: 'button', className: 'dshbp-btn', onClick: backToDays }, `‹ ${T('log.back')}`) : null,
          h(
            'button',
            {
              type: 'button',
              className: 'dshbp-btn dshbp-btn--danger',
              disabled: Boolean(state.busy) || (stats.records ?? 0) === 0,
              onClick: () => void clearLog(),
            },
            T('log.clear'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dshbp-icon-btn',
              title: T('panel.close'),
              'aria-label': T('panel.close'),
              onClick: () => store.set({ view: 'panel', logDay: null }),
            },
            '×',
          ),
        ),
      )

      let body
      if (state.logLoading) {
        body = h('div', { className: 'dshbp-empty' }, T('state.loading'))
      } else if (state.logError) {
        body = h('div', { className: 'dshbp-empty' }, fill(T('state.failed'), { error: state.logError }))
      } else if (day) {
        const entries = day.entries ?? []
        body = entries.length === 0
          ? h('div', { className: 'dshbp-empty' }, T('log.emptyDay'))
          : h(
              'table',
              { className: 'dshbp-table' },
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', { style: { width: '84px' } }, T('log.colTime')),
                  h('th', null, T('log.colModel')),
                  h('th', { className: 'dshbp-num', style: { width: '84px' } }, T('log.colAmount')),
                  h('th', { className: 'dshbp-num', style: { width: '72px' } }, T('log.colTokens')),
                ),
              ),
              h(
                'tbody',
                null,
                ...entries.map((entry, index) =>
                  h(
                    'tr',
                    { key: `${entry.t}-${index}` },
                    h('td', { className: 'dshbp-mono' }, `${String(day.day ?? '').slice(5)} ${clock(entry.t)}`),
                    h(
                      'td',
                      { className: 'dshbp-mono' },
                      `${entry.m} · ${tokens(entry.i)} · ${tokens(entry.cr + entry.cw)} · ${tokens(entry.o)}`,
                    ),
                    h('td', { className: 'dshbp-num' }, estimate(currency, entry.amount)),
                    h('td', { className: 'dshbp-num' }, tokens(entry.total)),
                  ),
                ),
              ),
            )
      } else if (days.length === 0) {
        body = h('div', { className: 'dshbp-empty' }, T('log.empty'))
      } else {
        body = h(
          'table',
          { className: 'dshbp-table' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', null, T('log.colDay')),
              h('th', null, T('log.colCalls')),
              h('th', { className: 'dshbp-num' }, T('log.colAmount')),
              h('th', { className: 'dshbp-num' }, T('log.colTokens')),
            ),
          ),
          h(
            'tbody',
            null,
            ...days.map(entry =>
              h(
                'tr',
                {
                  key: entry.day,
                  className: 'dshbp-click',
                  onClick: () => void loadDay(entry.day),
                },
                h(
                  'td',
                  null,
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dshbp-rowbtn',
                      'aria-label': fill(T('log.openDay'), { date: entry.day }),
                      onClick: event => {
                        event.stopPropagation()
                        void loadDay(entry.day)
                      },
                    },
                    h('span', { className: 'dshbp-mono' }, entry.day),
                  ),
                  entry.day === (state.data?.day ?? '') ? h('span', { className: 'dshbp-card-foot' }, `  ·  ${T('log.today')}`) : null,
                ),
                h('td', null, fill(T('log.callsUnit'), { count: entry.count ?? 0 })),
                h('td', { className: 'dshbp-num' }, estimate(currency, entry.amount)),
                h('td', { className: 'dshbp-num' }, `${tokens(entry.total)} ›`),
              ),
            ),
          ),
        )
      }

      return h(
        'div',
        {
          className: 'dshbp-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': T('log.title'),
          tabIndex: -1,
          ref: dialogRef,
        },
        head,
        state.actionError ? h('div', { className: 'dshbp-banner', style: { margin: '0 16px 8px' } }, state.actionError) : null,
        h('div', { className: 'dshbp-dialog-body', tabIndex: 0, role: 'region', 'aria-label': title }, body),
      )
    }

    function Overlay() {
      useLocale()
      const state = useStoreValue()
      React.useEffect(() => {
        if (!state.open) return
        const onKey = event => {
          if (event.key !== 'Escape') return
          const current = store.get()
          if (current.logDay) backToDays()
          else if (current.view !== 'panel') store.set({ view: 'panel' })
          else closePanel()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [state.open])

      if (!state.open) return null

      return h(
        React.Fragment,
        null,
        h(Style),
        state.view === 'panel'
          ? h('div', { className: 'dshbp-scrim', onClick: closePanel, 'aria-hidden': true })
          : h('div', {
              className: 'dshbp-scrim dshbp-scrim--dialog',
              'aria-hidden': true,
              onClick: () => {
                if (store.get().logDay) backToDays()
                else store.set({ view: 'panel', logDay: null })
              },
            }),
        h(Panel, { state }),
        state.view === 'panel' ? null : h(LogDialog, { state }),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        clientCtx = ctx
        currentLocale = ctx.locale.getLocale().active
        const disposers = []
        const guard = (label, run) => {
          try {
            disposers.push(run())
          } catch (error) {
            // One failed seat must not take the other seat with it.
            console.error(`[dsh-balance-pill] ${label} registration failed`, error)
          }
        }
        const locales = ['en', 'zh', 'zh-CN']
        for (const locale of locales) {
          try {
            disposers.push(ctx.locale.register(NS, locale, dictFor(locale)))
          } catch (error) {
            // A hot reload can meet its own previous dictionaries; T() still renders.
            if (!/already has locale/.test(String(error?.message ?? ''))) {
              console.error(`[dsh-balance-pill] locale ${locale} registration failed`, error)
            }
          }
        }
        disposers.push(
          ctx.locale.subscribe(() => {
            const next = ctx.locale.getLocale().active
            if (next !== currentLocale) currentLocale = next
          }),
        )
        guard('pill slot', () =>
          ctx.slots.inject(PILL_SLOT, () =>
            // The corner is a single cell already held by the shipped header at
            // priority 0; the lowest priority renders, so this control shadows it.
            ctx.slots.register({ name: PILL_SLOT, priority: -1 }, Pill),
          ),
        )
        guard('overlay slot', () =>
          ctx.slots.inject(OVERLAY_SLOT, () =>
            ctx.slots.register({ name: OVERLAY_SLOT, id: 'balance-pill-panel', order: 100 }, Overlay),
          ),
        )
        ctx.effect(() => () => {
          for (const dispose of disposers) {
            try {
              dispose()
            } catch {
              /* disposal is best effort */
            }
          }
        })
      },
    }
  },
})
