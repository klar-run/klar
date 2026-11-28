/**
 * Generates the chart manifest (`charts.json`) from the live atlas catalog.
 *
 *   npx vitest run --config vitest.manifest.config.ts     (done for you by `npm run build:packages`)
 *
 * One entry per chart: what it is (id, name, description, tags, kind), where it lives
 * (collection, product, file, export), whether it works on its own, the exact files it needs
 * (transitive closure of local imports) and the npm packages those files import. The MCP server,
 * the skill and the installer all read this file, so the atlas catalog stays the single source
 * of truth.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { expect, test } from 'vitest'
import { catalog, collections, isCollection, kinds, type ChartEntry } from '../tests/catalog-source'
import { bySlug } from '@/dashboards/registry'
// @ts-expect-error plain ESM helper without types
import { createGraph } from './lib/closure.mjs'

const SRC = 'src'
const OUT = process.env.FOLIO_MANIFEST_OUT ?? 'node_modules/.cache/klar/charts.json'
/** Copied with every chart: the scope wrapper and the tokens it needs. */
const ALWAYS = ['klar.css', 'components/ThemeScope.tsx']

const graph = createGraph(SRC)
const kindLabel = Object.fromEntries(kinds.map((k) => [k.id, k.label]))

const walk = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)])) : []

/* ------------------------------------------------------------- tags -- */

const STOP = new Set(['a', 'an', 'the', 'of', 'to', 'and', 'or', 'by', 'in', 'on', 'for', 'with', 'vs', 'per', 'chart', 'charts', 'graph', 'plot'])
const KIND_TAGS: Record<string, string[]> = {
  flow: ['flow', 'funnel'],
  time: ['time series', 'trend'],
  distribution: ['distribution'],
  schedule: ['schedule', 'calendar'],
  comparison: ['comparison', 'ranking'],
  markets: ['markets', 'finance', 'trading'],
  stats: ['statistics', 'uncertainty'],
  relationship: ['relationship', 'correlation'],
  hierarchy: ['hierarchy', 'tree'],
  part: ['part-to-whole', 'composition'],
  progress: ['progress', 'target'],
  space: ['map', 'network'],
  micro: ['micro', 'kpi', 'sparkline'],
}
const clean = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').replace(/[–—]/g, '-').trim()
const words = (s: string) => clean(s).split(/[^a-z0-9%]+/).filter((w) => w.length > 1 && !STOP.has(w))
const splitCamel = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2')

/** Tags when an entry has none (or few): name words, export words, kind synonyms, source. */
function fallbackTags(e: ChartEntry, sourceName: string) {
  return [...words(e.name), ...words(splitCamel(e.exportName)), ...(KIND_TAGS[e.kind] ?? []), clean(kindLabel[e.kind] ?? e.kind), ...words(sourceName), ...e.id.split('-')]
}
function tagsOf(e: ChartEntry, sourceName: string) {
  // Tags written on the entry are kept as they are; derived ones only top up a short list.
  const given = (e.tags ?? []).map((t) => t.toLowerCase().trim()).filter(Boolean)
  const extra = given.length >= 3 ? [] : fallbackTags(e, sourceName).filter((t) => !STOP.has(t)).slice(0, 10)
  return [...new Set([...given, ...extra])]
}

/* ------------------------------------------------------------ usage -- */

/** The JSX element `<Name … />` or `<Name …>` starting at `start`, brace- and quote-aware. */
function jsxAt(src: string, start: number) {
  let depth = 0
  let quote = ''
  for (let i = start; i < src.length; i++) {
    const c = src[i]
    if (quote) {
      if (c === quote && src[i - 1] !== '\\') quote = ''
      continue
    }
    if (c === '"' || c === "'" || c === '`') quote = c
    else if (c === '{') depth++
    else if (c === '}') depth--
    else if (depth === 0 && c === '>' && src[i - 1] !== '=') return src.slice(start, i + 1)
    if (i - start > 1600) break
  }
  return null
}
function dedent(s: string) {
  const lines = s.split('\n')
  const pad = Math.min(...lines.slice(1).filter((l) => l.trim()).map((l) => l.match(/^\s*/)![0].length))
  return lines.map((l, i) => (i && isFinite(pad) ? l.slice(pad) : l)).join('\n')
}
const sourceCache = new Map<string, string>()
const read = (p: string) => sourceCache.get(p) ?? (sourceCache.set(p, readFileSync(p, 'utf8')), sourceCache.get(p)!)

/** How the atlas (or the chart's own dashboard) renders the component, as a starting point. */
function usageOf(e: ChartEntry, searchFiles: string[]) {
  const re = new RegExp(`<${e.exportName}(?=[\\s/>])`, 'g')
  let best: string | null = null
  for (const f of searchFiles) {
    const src = read(f)
    for (const m of src.matchAll(re)) {
      const jsx = jsxAt(src, m.index)
      if (!jsx) continue
      const snippet = dedent(jsx.endsWith('/>') ? jsx : `${jsx}…</${e.exportName}>`)
      // Prefer a usage that passes props; among those, the shortest readable one.
      const score = (s: string) => (/[a-zA-Z]=/.test(s) ? 0 : 1000) + s.length
      if (!best || score(snippet) < score(best)) best = snippet
    }
    if (best && /[a-zA-Z]=/.test(best)) break
  }
  return best && best.length <= 900 ? best : best ? best.slice(0, 900) + ' …' : null
}

/* -------------------------------------------------------------- run -- */

test('write the chart manifest', () => {
  const atlasFiles = walk(join(SRC, 'pages/charts')).filter((f) => /\.tsx$/.test(f)).sort()
  const always = graph.closure(ALWAYS)
  const problems: string[] = []
  const seen = new Set<string>()
  const barrels = new Set<string>()

  const charts = catalog.map((e) => {
    if (seen.has(e.id)) problems.push(`duplicate chart id "${e.id}"`)
    seen.add(e.id)
    const file = e.file.replace(/^src\//, '')
    const bespoke = e.source !== 'kit' && !isCollection(e.source)
    const product = bespoke ? bySlug[e.source as keyof typeof bySlug] : undefined
    const collection = bespoke ? 'dashboard' : e.source
    const look = bespoke ? product : isCollection(e.source) ? collections[e.source] : e.data ? bySlug[e.data as keyof typeof bySlug] : undefined
    const sourceName = bespoke ? `${product?.product ?? e.source} ${e.source}` : isCollection(e.source) ? collections[e.source].label : 'kit'

    let files: string[] = []
    let packages: string[] = []
    if (!existsSync(join(SRC, file))) problems.push(`${e.id}: file not found: ${e.file}`)
    else {
      if (!graph.resolveName(file, e.exportName)) problems.push(`${e.id}: ${e.file} does not export "${e.exportName}"`)
      const c = graph.closure([file, ...ALWAYS])
      files = c.files
      packages = c.packages
      for (const m of c.missing) problems.push(`${e.id}: unresolved import ${m}`)
      for (const f of files) if (graph.isBarrel(f)) barrels.add(f)
    }
    const dataFile = bespoke ? files.find((f) => f.startsWith(`dashboards/${e.source}/`) && /\/data\.tsx?$/.test(f)) : undefined
    const usage = usageOf(e, bespoke ? [...atlasFiles, ...walk(join(SRC, 'dashboards', e.source)).filter((f) => /\.tsx$/.test(f))] : atlasFiles)

    return {
      id: e.id,
      name: e.name,
      description: e.description,
      tags: tagsOf(e, sourceName),
      kind: e.kind,
      kindLabel: kindLabel[e.kind] ?? e.kind,
      collection,
      ...(product ? { product: { slug: product.slug, name: product.product } } : {}),
      file,
      exportName: e.exportName,
      standalone: !bespoke,
      ...(dataFile ? { dataFile } : {}),
      ...(usage ? { usage } : {}),
      ...(look ? { theme: look.theme, accent: look.accent } : {}),
      size: { span: e.span, height: e.h, ...(e.minW ? { minWidth: e.minW } : {}) },
      packages,
      files,
    }
  })

  const manifest = {
    name: 'Klar charts',
    source: 'Generated from the atlas catalog by scripts/chart-manifest.ts. Do not edit; run `npm run build:packages`.',
    count: charts.length,
    kinds: kinds.map((k) => ({ id: k.id, label: k.label, note: k.note })),
    collections: {
      kit: 'Kit: the charts the dashboards share (bars, lines, radial, matrix)',
      ...Object.fromEntries(Object.entries(collections).map(([id, c]) => [id, c.label])),
      dashboard: 'Bespoke charts drawn for one dashboard',
    },
    /** Copied with every chart. */
    always: always.files,
    /** Re-export files; the installer prunes them to the modules present in the project. */
    barrels: [...barrels].sort(),
    charts,
  }

  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(manifest, null, 1))
  const standalone = charts.filter((c) => c.standalone).length
  console.log(`chart manifest: ${charts.length} charts (${standalone} standalone, ${charts.length - standalone} bespoke) → ${relative('.', OUT)}`)
  if (problems.length) console.warn('chart manifest problems:\n  ' + problems.join('\n  '))
  if (process.env.FOLIO_MANIFEST_STRICT) expect(problems).toEqual([])
  expect(charts.length).toBeGreaterThan(0)
})
