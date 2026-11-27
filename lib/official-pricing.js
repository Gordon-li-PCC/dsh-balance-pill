/**
 * Fetch and structure the official DeepSeek price page.
 *
 * The page is a Markdown table: model names live in the header row and the
 * price rows are labelled 缓存命中 / 缓存未命中 / 百万tokens输出 with an
 * 空闲时段 / 高峰时段 column. Parsing by label, not by column position,
 * keeps the parser working when the page adds models or a column.
 */

export const PRICING_URL = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing.md'

const FETCH_TIMEOUT_MS = 15_000
const MODEL_PATTERN = /deepseek-[a-z0-9][a-z0-9.-]*/i

function tableCells(line) {
  const trimmed = line.trim()
  if (!trimmed.startsWith('|')) return null
  const body = trimmed.replace(/\|$/, '')
  return body.split('|').map(cell => cell.trim())
}

function stripDecorations(text) {
  return text
    .replace(/\\/g, '')
    .replace(/[*`]/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .trim()
}

function modelNames(cells) {
  const names = []
  for (const cell of cells) {
    const match = MODEL_PATTERN.exec(stripDecorations(cell))
    if (match) names.push(match[0].toLowerCase())
  }
  return names
}

function numeric(cell) {
  if (!cell) return null
  const match = /(\d+(?:\.\d+)?)/.exec(stripDecorations(cell))
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) ? value : null
}

/**
 * Parse the price section of the official page.
 *
 * Returns `{ models }` where models is `{ name: { idle: {cacheHit,
 * cacheMiss, output}, peak: {…} } }`, or throws with a readable reason.
 */
export function parsePricingMarkdown(markdown) {
  if (typeof markdown !== 'string' || markdown.length === 0) throw new Error('价格页内容为空')
  const lines = markdown.split(/\r?\n/)

  let columns = null
  let names = []
  for (const line of lines) {
    const cells = tableCells(line)
    if (!cells) continue
    const found = modelNames(cells)
    if (found.length >= 1 && columns === null) {
      names = found
      columns = cells.map((cell, index) => (MODEL_PATTERN.test(stripDecorations(cell)) ? index : -1)).filter(index => index >= 0)
      break
    }
  }
  if (columns === null || columns.length === 0) throw new Error('价格页里找不到模型列')

  const models = Object.fromEntries(names.map(name => [name, { idle: {}, peak: {} }]))

  for (const line of lines) {
    const cells = tableCells(line)
    if (!cells) continue
    const joined = stripDecorations(cells.join(' '))
    if (!/百万\s*tokens/i.test(joined)) continue
    if (!/价格/.test(joined)) continue

    let kind = null
    if (/缓存未命中/.test(joined)) kind = 'cacheMiss'
    else if (/缓存命中/.test(joined)) kind = 'cacheHit'
    else if (/输出/.test(joined)) kind = 'output'
    if (kind === null) continue

    let timeframe = null
    if (/高峰/.test(joined)) timeframe = 'peak'
    else if (/空闲/.test(joined)) timeframe = 'idle'
    if (timeframe === null) continue

    names.forEach((name, index) => {
      const cell = cells[columns[index]]
      const value = numeric(cell)
      if (value !== null && value > 0) models[name][timeframe][kind] = value
    })
  }

  for (const [name, table] of Object.entries(models)) {
    for (const timeframe of ['idle', 'peak']) {
      for (const kind of ['cacheHit', 'cacheMiss', 'output']) {
        const value = table[timeframe][kind]
        if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
          throw new Error(`价格页缺少 ${name} 的 ${timeframe}.${kind}`)
        }
      }
    }
  }
  return { models }
}

/**
 * Fetch the official page and parse it.
 *
 * `fetchImpl` exists for tests; production uses the global fetch.
 */
export async function fetchOfficialPricing(fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw new Error('当前运行环境没有 fetch')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  let response
  try {
    response = await fetchImpl(PRICING_URL, {
      headers: { accept: 'text/markdown,text/plain;q=0.9,*/*;q=0.8' },
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
  if (!response || !response.ok) throw new Error(`价格页请求失败：HTTP ${response?.status ?? '无响应'}`)
  const markdown = await response.text()
  const parsed = parsePricingMarkdown(markdown)
  return { ...parsed, source: PRICING_URL, fetchedAt: Date.now() }
}
