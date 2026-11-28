// Klar catalog queries: charts and dashboards, search, name resolution and per-chart docs.
// Shared by the MCP server, the installer and the skill. No dependencies beyond Node ≥ 18.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

/** Where the bundled kit lives (next to this file, or one level up). */
export function findKitDir() {
  for (const p of [join(here, 'kit'), join(here, '..', 'kit')]) if (existsSync(join(p, 'catalog.json'))) return p
  throw new Error('Klar kit not found next to install.mjs')
}

const cache = new Map()
function json(kitDir, name, fallback) {
  const p = join(kitDir, name)
  if (!cache.has(p)) cache.set(p, existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback)
  return cache.get(p)
}

/** Dashboards and kit modules (`catalog.json`). */
export const loadCatalog = (kitDir = findKitDir()) => json(kitDir, 'catalog.json')

/** The chart manifest (`charts.json`): one entry per chart with its tags and file closure. */
export const loadCharts = (kitDir = findKitDir()) =>
  json(kitDir, 'charts.json', { count: 0, kinds: [], collections: {}, always: [], barrels: [], charts: [] })

/* ---------------------------------------------------------------- text -- */

/** Lowercase, strip accents and punctuation: "Kaplan–Meier" → "kaplan meier". */
export const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim()

const splitCamel = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2')
const STOP = new Set(['a', 'an', 'the', 'of', 'to', 'and', 'or', 'for', 'with', 'in', 'on', 'by', 'chart', 'charts', 'graph', 'plot', 'klar', 'show', 'me', 'dashboard', 'dashboards'])

function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (cur[j] < best) best = cur[j]
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/** How well one query token matches one word: 1 exact, lower for prefix, substring or a typo. */
function wordMatch(token, word) {
  if (token === word) return 1
  if (word.length >= 3 && token.length >= 3) {
    if (word.startsWith(token)) return 0.8
    if (token.startsWith(word) && word.length >= 4) return 0.7
    if (token.length >= 4 && word.includes(token)) return 0.55
    // plurals: funnels ↔ funnel
    if (token.replace(/s$/, '') === word.replace(/s$/, '')) return 0.9
  }
  const max = token.length >= 8 ? 2 : token.length >= 5 ? 1 : 0
  if (max && editDistance(token, word, max) <= max) return 0.6
  return 0
}

/**
 * Fuzzy search. `fields(item)` returns [text, weight] pairs. Every query token should match
 * something; items matching more tokens, in heavier fields, rank higher.
 */
export function fuzzySearch(items, query, fields) {
  const q = norm(query)
  let tokens = q.split(' ').filter(Boolean)
  const kept = tokens.filter((t) => !STOP.has(t))
  if (kept.length) tokens = kept
  if (!tokens.length) return items.map((item) => ({ item, score: 0, matched: 0, tokens: 0 }))
  const out = []
  for (const item of items) {
    const fs = fields(item).map(([text, weight]) => {
      const n = norm(text)
      return { n, words: n.split(' ').filter(Boolean), weight }
    })
    let score = 0
    let matched = 0
    for (const t of tokens) {
      let best = 0
      for (const f of fs) for (const w of f.words) {
        const m = wordMatch(t, w) * f.weight
        if (m > best) best = m
      }
      if (best > 0) matched++
      score += best
    }
    // Whole-phrase bonus: "order book" inside the name beats two scattered words.
    if (tokens.length > 1) for (const f of fs) if (f.n.includes(tokens.join(' '))) score += f.weight * 0.6
    if (matched >= Math.max(1, Math.ceil(tokens.length * 0.6))) out.push({ item, score: score * (matched / tokens.length), matched, tokens: tokens.length })
  }
  return out.sort((a, b) => b.score - a.score)
}

/* -------------------------------------------------------------- charts -- */

const chartFields = (c) => [
  [c.id, 10],
  [c.name, 10],
  [splitCamel(c.exportName), 9],
  [(c.tags ?? []).join(' '), 8],
  [`${c.collection} ${c.product?.name ?? ''} ${c.product?.slug ?? ''} ${c.kindLabel ?? ''} ${c.kind}`, 5],
  [c.description, 3],
]

/** "kit", "finance"… or "dashboard:halo" for a bespoke chart. */
export const chartHome = (c) => (c.product ? `${c.product.name} dashboard` : c.collection)

/**
 * Filter and rank charts.
 * `collection` also accepts a dashboard slug or product name (charts of that dashboard).
 */
export function searchCharts(manifest, { collection, kind, tag, query, standaloneOnly, limit } = {}) {
  let list = manifest.charts
  if (collection) {
    const c = norm(collection)
    list = list.filter((x) => norm(x.collection) === c || norm(x.product?.slug) === c || norm(x.product?.name) === c || (c === 'bespoke' && !x.standalone))
  }
  if (kind) {
    const k = norm(kind)
    list = list.filter((x) => norm(x.kind) === k || norm(x.kindLabel) === k)
  }
  if (tag) {
    const t = norm(tag)
    list = list.filter((x) => (x.tags ?? []).some((y) => norm(y) === t || norm(y).replace(/s$/, '') === t.replace(/s$/, '')))
  }
  if (standaloneOnly) list = list.filter((x) => x.standalone)
  if (query && norm(query)) list = fuzzySearch(list, query, chartFields).map((r) => r.item)
  return limit ? list.slice(0, limit) : list
}

/** One line per chart: `id · name · home · kind · tags`. */
export function chartLine(c, maxTags = 6) {
  return `${c.id} · ${c.name} · ${c.product ? `${c.product.slug} (bespoke)` : c.collection} · ${c.kind} · ${(c.tags ?? []).slice(0, maxTags).join(', ')}`
}

/** All given charts as compact lines that fit in `budget` characters (tags are trimmed first). */
export function chartLines(charts, budget = 18000) {
  for (let n = 8; n >= 0; n--) {
    const lines = charts.map((c) => chartLine(c, n))
    if (lines.join('\n').length <= budget || n === 0) return lines
  }
  return []
}

const PREFIX = /^(fin|sci|bi|tech|kit|basic)-/

/**
 * Find a chart by id, short id ("candlestick" → "fin-candlestick"), export name or name.
 * Returns { chart } or { chart: null, candidates } with close matches to offer.
 */
export function resolveChart(manifest, ref) {
  const raw = String(ref ?? '').trim()
  const byId = manifest.charts.find((c) => c.id === raw)
  if (byId) return { chart: byId, candidates: [] }
  const n = norm(raw)
  const slug = n.replace(/ /g, '-')
  const exact = manifest.charts.filter(
    (c) => c.id === slug || c.id.replace(PREFIX, '') === slug.replace(PREFIX, '') || norm(c.name) === n || c.exportName.toLowerCase() === raw.toLowerCase() || norm(splitCamel(c.exportName)) === n,
  )
  if (exact.length === 1) return { chart: exact[0], candidates: [] }
  if (exact.length > 1) {
    // Several charts share an export name or short id: prefer the reusable (standalone) one.
    const solo = exact.filter((c) => c.standalone)
    if (solo.length === 1) return { chart: solo[0], candidates: exact }
    return { chart: null, candidates: exact }
  }
  return { chart: null, candidates: fuzzySearch(manifest.charts, raw, chartFields).slice(0, 6).map((r) => r.item) }
}

export function tagCounts(manifest) {
  const count = (key) => {
    const m = new Map()
    for (const c of manifest.charts) for (const v of [].concat(key(c))) m.set(v, (m.get(v) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
  }
  return {
    tags: count((c) => c.tags ?? []),
    kinds: count((c) => c.kind),
    collections: count((c) => c.collection),
    dashboards: count((c) => (c.product ? [c.product.slug] : [])),
  }
}

/* ---------------------------------------------------------- dashboards -- */

const dashFields = (d) => [
  [d.slug, 10],
  [d.product, 10],
  [d.title, 8],
  [d.category, 6],
  [(d.highlights ?? []).join(' '), 6],
  [d.summary, 3],
]

export function searchDashboards(catalog, { query, category } = {}) {
  let list = catalog.dashboards
  if (category) {
    const c = norm(category)
    list = list.filter((d) => norm(d.category) === c || norm(d.category).includes(c))
  }
  if (query && norm(query)) list = fuzzySearch(list, query, dashFields).map((r) => r.item)
  return list
}

/**
 * Find a dashboard by slug, product name or a description ("freight control tower").
 * Returns { dashboard } or { dashboard: null, candidates }.
 */
export function resolveDashboard(catalog, ref) {
  const raw = String(ref ?? '').trim()
  const n = norm(raw)
  const list = catalog.dashboards
  const exact = list.filter((d) => d.slug === raw.toLowerCase() || norm(d.product) === n || norm(`${d.product} ${d.title}`) === n || norm(d.title) === n)
  if (exact.length === 1) return { dashboard: exact[0], candidates: [] }
  const starts = list.filter((d) => n.length >= 3 && (norm(d.product).startsWith(n) || d.slug.startsWith(n) || n.split(' ').includes(d.slug)))
  if (starts.length === 1) return { dashboard: starts[0], candidates: [] }
  const ranked = fuzzySearch(list, raw, dashFields)
  if (ranked.length && ranked[0].matched === ranked[0].tokens && (ranked.length === 1 || ranked[0].score >= ranked[1].score * 1.35)) {
    return { dashboard: ranked[0].item, candidates: ranked.slice(1, 4).map((r) => r.item) }
  }
  return { dashboard: null, candidates: (ranked.length ? ranked.map((r) => r.item) : starts).slice(0, 5) }
}

/** Charts and dashboards together, ranked on one scale. */
export function searchAll(catalog, manifest, query, limit = 12) {
  const charts = fuzzySearch(manifest.charts, query, chartFields).map((r) => ({ type: 'chart', score: r.score, item: r.item }))
  const dashboards = fuzzySearch(catalog.dashboards, query, dashFields).map((r) => ({ type: 'dashboard', score: r.score, item: r.item }))
  return [...charts, ...dashboards].sort((a, b) => b.score - a.score).slice(0, limit)
}

/* ------------------------------------------------- per-chart documentation -- */

/** Text of the balanced `{…}` / `(…)` group that opens at `open`. */
function balanced(src, open) {
  const pairs = { '{': '}', '(': ')', '[': ']', '<': '>' }
  const close = pairs[src[open]]
  let depth = 0
  let quote = ''
  for (let i = open; i < src.length; i++) {
    const c = src[i]
    if (quote) {
      if (c === quote && src[i - 1] !== '\\') quote = ''
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      i = src.indexOf('*/', i + 2) + 1
      if (i <= 0) return null
      continue
    }
    if (c === '/' && src[i + 1] === '/') {
      i = src.indexOf('\n', i)
      if (i < 0) return null
      continue
    }
    if (c === '"' || c === "'" || c === '`') quote = c
    else if (c === src[open]) depth++
    else if (c === close && !(c === '>' && src[i - 1] === '=')) {
      depth--
      if (depth === 0) return src.slice(open, i + 1)
    }
  }
  return null
}

const cleanDoc = (block) =>
  block
    .replace(/^\/\*\*?|\*\/$/g, '')
    .split('\n')
    .map((l) => l.replace(/^\s*\*? ?/, ''))
    .join('\n')
    .trim()

/** The JSDoc block that ends right before `index`, if any. */
function docBefore(src, index) {
  const head = src.slice(0, index)
  const m = head.match(/\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*$/)
  return m ? cleanDoc(m[0].trim()) : ''
}

function dedent(text) {
  const lines = text.split('\n')
  const pads = lines.slice(1).filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length)
  const pad = pads.length ? Math.min(...pads) : 0
  return lines.map((l, i) => (i ? l.slice(Math.min(pad, l.match(/^\s*/)[0].length)) : l)).join('\n')
}

/** Declaration text of an exported (or local) interface / type alias by name. */
function declaration(src, name) {
  const m = new RegExp(`^[ \\t]*(?:export\\s+)?(interface|type)\\s+${name}\\b[^\\n{=]*[{=]`, 'm').exec(src)
  if (!m) return null
  const start = m.index
  if (m[1] === 'interface' || src[m.index + m[0].length - 1] === '{') {
    const body = balanced(src, m.index + m[0].length - 1)
    return body ? { start, text: src.slice(start, m.index + m[0].length - 1) + body } : null
  }
  // type X = …   up to the first blank line or next top-level statement
  const rest = src.slice(m.index + m[0].length)
  const brace = rest.match(/^\s*\{/)
  if (brace) {
    const body = balanced(src, m.index + m[0].length + brace[0].length - 1)
    return body ? { start, text: src.slice(start, m.index + m[0].length) + brace[0].slice(0, -1) + body } : null
  }
  const end = rest.search(/\n(?=\S)|\n\s*\n/)
  return { start, text: src.slice(start, m.index + m[0].length + (end < 0 ? rest.length : end)) }
}

/**
 * Reads a chart's component source and extracts what an assistant needs to use it:
 * the component's JSDoc, its props (interface or inline type, with comments), the exported
 * data types and any exported helper functions.
 */
export function describeChart(chart, kitDir = findKitDir()) {
  const path = join(kitDir, chart.file)
  const out = { doc: '', props: '', propsName: '', types: [], helpers: [], source: existsSync(path) }
  if (!out.source) return out
  const src = readFileSync(path, 'utf8')
  const name = chart.exportName

  const fn = new RegExp(`^[ \\t]*export\\s+(?:default\\s+)?(?:async\\s+)?function\\s+${name}\\s*(?:<[^(]*>)?\\(`, 'm').exec(src)
  const arrow = fn ? null : new RegExp(`^[ \\t]*export\\s+const\\s+${name}\\b[^=]*=\\s*(?:memo\\(|forwardRef\\()?\\s*(?:function\\s*\\w*\\s*)?\\(`, 'm').exec(src)
  const hit = fn ?? arrow
  if (hit) {
    out.doc = docBefore(src, hit.index)
    const params = balanced(src, hit.index + hit[0].length - 1)
    if (params) {
      // The props type is whatever follows the destructuring pattern (or the parameter name).
      const inner = params.slice(1, -1).trim()
      let typeText = ''
      if (inner.startsWith('{')) {
        const pattern = balanced(inner, 0)
        typeText = pattern ? inner.slice(pattern.length).replace(/^\s*:\s*/, '') : ''
      } else typeText = inner.includes(':') ? inner.slice(inner.indexOf(':') + 1) : ''
      typeText = typeText.replace(/,\s*$/, '').trim()
      if (typeText.startsWith('{')) out.props = dedent(balanced(typeText, 0) ?? typeText)
      else {
        const id = typeText.match(/^[A-Za-z0-9_$]+/)?.[0]
        if (id) {
          out.propsName = id
          const d = declaration(src, id)
          if (d) out.props = (docBefore(src, d.start) ? `/** ${docBefore(src, d.start)} */\n` : '') + dedent(d.text)
        }
      }
    }
  }

  for (const m of src.matchAll(/^[ \t]*export\s+(interface|type)\s+([A-Za-z0-9_$]+)/gm)) {
    if (m[2] === out.propsName) continue
    const d = declaration(src, m[2])
    if (d) out.types.push({ name: m[2], text: dedent(d.text.replace(/^[ \t]*export\s+/, '')), doc: docBefore(src, d.start) })
  }
  for (const m of src.matchAll(/^[ \t]*export\s+(?:async\s+)?(?:function|const)\s+([A-Za-z0-9_$]+)/gm)) {
    if (m[1] === name) continue
    const sig = src.slice(m.index, src.indexOf('\n', m.index)).replace(/^[ \t]*export\s+/, '').replace(/\s*\{\s*$/, '').trim()
    out.helpers.push({ name: m[1], signature: sig.length > 200 ? sig.slice(0, 200) + '…' : sig, doc: docBefore(src, m.index).split('\n')[0] })
  }
  return out
}

/** `import { X } from '<base>/components/charts/…'` for a chart file. */
export function chartImport(chart, base = './klar', as) {
  const mod = `${base.replace(/\/$/, '')}/${chart.file.replace(/\.(tsx?|jsx?)$/, '')}`
  const name = chart.exportName === 'default' ? as ?? 'Chart' : as && as !== chart.exportName ? `${chart.exportName} as ${as}` : chart.exportName
  return chart.exportName === 'default' ? `import ${name} from '${mod}'` : `import { ${name} } from '${mod}'`
}

/** A minimal render snippet: the atlas usage when known, otherwise the bare component. */
export function chartUsage(chart, { theme, accent, as } = {}) {
  theme ??= 'light'
  accent ??= '#3366ff'
  const tag = as ?? chart.exportName
  let jsx = chart.usage ?? `<${tag} />`
  if (as && as !== chart.exportName) jsx = jsx.replace(new RegExp(`(</?)${chart.exportName}\\b`, 'g'), `$1${as}`)
  const body = jsx.split('\n').map((l) => '  ' + l).join('\n')
  return `<ThemeScope theme="${theme}" accent="${accent}">\n${body}\n</ThemeScope>`
}
