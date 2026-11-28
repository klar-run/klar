/**
 * The chart manifest (kit/charts.json) and the query layer on top of it.
 * The manifest is generated from the atlas catalog; these tests keep the two from drifting.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { atlasChartIds, catalog, chartPath, kinds } from '../catalog-source'
// @ts-expect-error plain ESM without types
import { chartLines, fuzzySearch, loadCatalog, loadCharts, norm, resolveChart, resolveDashboard, searchAll, searchCharts, searchDashboards, tagCounts } from '../../packages/shared/catalog.mjs'
// @ts-expect-error plain ESM without types
import { createGraph, parseModule } from '../../scripts/lib/closure.mjs'

type Chart = { id: string; name: string; description: string; tags: string[]; kind: string; kindLabel: string; collection: string; product?: { slug: string; name: string }; file: string; exportName: string; standalone: boolean; files: string[]; packages: string[]; usage?: string; dataFile?: string }
const KIT = resolve('packages/folio-mcp/kit')
const SKILL_KIT = resolve('packages/folio-skill/klar/kit')
const manifest = loadCharts(KIT) as { charts: Chart[]; barrels: string[]; always: string[]; kinds: { id: string }[]; collections: Record<string, string>; count: number }
const dash = loadCatalog(KIT) as { dashboards: { slug: string; product: string; charts: string[] }[] }
const ids = manifest.charts.map((c) => c.id)

describe('manifest ↔ atlas', () => {
  it('has exactly the charts of the atlas catalog (run `npm run build:packages` if this fails)', () => {
    expect([...ids].sort()).toEqual(catalog.map((e) => e.id).sort())
  })

  it('every chart has an atlas page: its id is in the atlas model and routes to /charts/c/<id>', async () => {
    const routed = await atlasChartIds()
    expect(ids.filter((id) => !routed.includes(id)), 'in the manifest but not in the atlas').toEqual([])
    expect(routed.filter((id) => !ids.includes(id)), 'in the atlas but not in the manifest').toEqual([])
    for (const id of ids) expect(chartPath(id)).toBe(`/charts/c/${id}`)
    expect(new Set(ids.map(chartPath)).size).toBe(ids.length)
  })

  it('mirrors name, description, kind, component and tags', () => {
    const byId = new Map(catalog.map((e) => [e.id, e]))
    for (const c of manifest.charts) {
      const e = byId.get(c.id)!
      expect(c.name).toBe(e.name)
      expect(c.description).toBe(e.description)
      expect(c.kind).toBe(e.kind)
      expect(c.exportName).toBe(e.exportName)
      expect(`src/${c.file}`).toBe(e.file)
      for (const t of e.tags ?? []) expect(c.tags, `${c.id} tag ${t}`).toContain(t.toLowerCase().trim())
    }
    expect(manifest.kinds.map((k) => k.id)).toEqual(kinds.map((k) => k.id))
  })

  it('is identical in the MCP package and the skill', () => {
    expect(readFileSync(join(SKILL_KIT, 'charts.json'), 'utf8')).toBe(readFileSync(join(KIT, 'charts.json'), 'utf8'))
  })
})

describe('manifest entries', () => {
  it('ids are unique and every entry is complete', () => {
    expect(new Set(ids).size).toBe(ids.length)
    expect(manifest.count).toBe(ids.length)
    for (const c of manifest.charts) {
      expect(c.tags.length, `${c.id} tags`).toBeGreaterThanOrEqual(3)
      expect(c.tags.every((t) => t === t.toLowerCase() && t.trim() === t), `${c.id} tags are lowercase`).toBe(true)
      expect(c.kindLabel, c.id).toBeTruthy()
      expect(Object.keys(manifest.collections), c.id).toContain(c.collection)
      expect(c.standalone, c.id).toBe(c.collection !== 'dashboard')
      if (c.collection === 'dashboard') expect(dash.dashboards.map((d) => d.slug), c.id).toContain(c.product!.slug)
      else expect(c.product, c.id).toBeUndefined()
    }
  })

  it('files are a complete closure that ships in the kit', () => {
    const graph = createGraph(KIT)
    for (const c of manifest.charts) {
      expect(c.files, c.id).toContain(c.file)
      expect(c.files, c.id).toContain('klar.css')
      expect(c.files, c.id).toContain('components/ThemeScope.tsx')
      for (const f of c.files) expect(existsSync(join(KIT, f)), `${c.id}: ${f}`).toBe(true)
      // Recomputing the closure from the shipped kit gives the same list: nothing is missing.
      const again = graph.closure([c.file, 'klar.css', 'components/ThemeScope.tsx'])
      expect(again.missing, c.id).toEqual([])
      expect(again.files, c.id).toEqual(c.files)
      expect(graph.resolveName(c.file, c.exportName), `${c.id}: ${c.file} exports ${c.exportName}`).toBeTruthy()
    }
  })

  it('standalone charts do not depend on any dashboard; bespoke ones stay inside their own', () => {
    for (const c of manifest.charts) {
      const fromDash = c.files.filter((f) => f.startsWith('dashboards/'))
      if (c.standalone) expect(fromDash, c.id).toEqual([])
      else expect(fromDash.every((f) => f.startsWith(`dashboards/${c.product!.slug}/`)), c.id).toBe(true)
    }
  })

  it('a single chart is far smaller than the kit', () => {
    const kitFiles = new Set(manifest.charts.flatMap((c) => c.files)).size
    const sizes = manifest.charts.filter((c) => c.standalone).map((c) => c.files.length)
    expect(Math.max(...sizes)).toBeLessThan(kitFiles / 2)
    expect(sizes.reduce((a, b) => a + b, 0) / sizes.length).toBeLessThan(16)
  })

  it('dashboards list their charts', () => {
    for (const d of dash.dashboards) expect(d.charts.sort()).toEqual(manifest.charts.filter((c) => c.product?.slug === d.slug).map((c) => c.id).sort())
  })
})

describe('import closure helper', () => {
  it('parses imports, re-exports and exports', () => {
    const m = parseModule(
      [`import React, { useState, type FC } from 'react'`, `import * as S from './specimens'`, `import type { Theme } from '@/lib/theme'`, `import './side.css'`, `// import { no } from './commented'`, `export * from './a'`, `export { b, c as d } from './b'`, `export function Chart() {}`, `export const util = 1`, `export interface Props {}`, `const lazy = () => import('./lazy')`].join('\n'),
    )
    expect(m.imports).toEqual([
      { spec: 'react', names: ['useState', 'FC', 'default'] },
      { spec: './specimens', names: '*' },
      { spec: '@/lib/theme', names: ['Theme'] },
      { spec: './side.css', names: '*' },
      { spec: './lazy', names: '*' },
    ])
    expect(m.reexports).toEqual([{ spec: './a', names: '*' }, { spec: './b', names: [{ imported: 'b', local: 'b' }, { imported: 'c', local: 'd' }] }])
    expect([...m.exports].sort()).toEqual(['Chart', 'Props', 'util'])
  })

  it('resolves a named import through a barrel to the defining module only', () => {
    const graph = createGraph(KIT)
    expect(graph.resolveName('components/ui/index.ts', 'Card')?.at(-1)).toMatch(/^components\/ui\/(primitives|layout)\.tsx$/)
    const chain = graph.resolveName('components/charts/index.ts', 'Candlestick')
    expect(chain?.at(-1)).toBe('components/charts/finance/Candlestick.tsx')
    expect(graph.resolveName('components/charts/index.ts', 'NoSuchThing')).toBeNull()
  })
})

describe('search', () => {
  it('list with no filter returns every chart in a compact form under 20k characters', () => {
    const all = searchCharts(manifest, {})
    expect(all).toHaveLength(ids.length)
    const lines = chartLines(all)
    expect(lines).toHaveLength(ids.length)
    expect(lines.join('\n').length).toBeLessThan(20000)
    for (const l of lines) expect(l.split(' · ').length).toBeGreaterThanOrEqual(5)
    // Even with twice as many charts the budget holds (tags are trimmed first).
    expect(chartLines([...all, ...all, ...all], 18000).join('\n').length).toBeLessThanOrEqual(Math.max(18000, [...all, ...all, ...all].map((c) => chartLines([c], 0)[0]).join('\n').length))
  })

  it('filters by collection, kind, tag and standalone', () => {
    const fin = searchCharts(manifest, { collection: 'finance' })
    expect(fin.length).toBeGreaterThan(0)
    expect(fin.every((c: Chart) => c.collection === 'finance')).toBe(true)
    expect(searchCharts(manifest, { collection: 'halo' }).every((c: Chart) => c.product?.slug === 'halo')).toBe(true)
    expect(searchCharts(manifest, { collection: 'Halo' }).length).toBeGreaterThan(0)
    expect(searchCharts(manifest, { kind: 'flow' }).every((c: Chart) => c.kind === 'flow')).toBe(true)
    expect(searchCharts(manifest, { kind: 'Time series' }).every((c: Chart) => c.kind === 'time')).toBe(true)
    const tag = manifest.charts[0].tags[0]
    expect(searchCharts(manifest, { tag }).every((c: Chart) => c.tags.includes(tag))).toBe(true)
    expect(searchCharts(manifest, { standaloneOnly: true }).every((c: Chart) => c.standalone)).toBe(true)
    expect(searchCharts(manifest, { collection: 'finance', limit: 2 })).toHaveLength(2)
    expect(searchCharts(manifest, { collection: 'no-such' })).toEqual([])
  })

  it('fuzzy query: names, tags, typos, accents and partial words', () => {
    const top = (query: string) => searchCharts(manifest, { query })[0]?.exportName
    expect(top('kaplan meier')).toBe('KaplanMeier')
    expect(top('Kaplan–Meier')).toBe('KaplanMeier')
    expect(top('survival')).toBe('KaplanMeier')
    expect(top('candlestik')).toBe('Candlestick')
    expect(top('ohlc')).toBe('Candlestick')
    expect(top('order book')).toBe('OrderBookDepth')
    expect(top('forest plot meta analysis')).toBe('ForestPlot')
    expect(top('treemap')).toBe('MarketTreemap')
    expect(top('flame')).toBe('FlameGraph')
    expect(searchCharts(manifest, { query: 'sankey' }).slice(0, 3).map((c: Chart) => c.exportName)).toEqual(expect.arrayContaining(['Sankey', 'SpendSankey']))
    expect(searchCharts(manifest, { query: 'qqqqzzzz' })).toEqual([])
    expect(searchCharts(manifest, { query: 'heatmap', standaloneOnly: true }).every((c: Chart) => c.standalone)).toBe(true)
  })

  it('fuzzySearch ranks heavier fields and fuller matches first', () => {
    const items = [{ n: 'Line chart', d: 'bars are not here' }, { n: 'Bar chart', d: 'a line of text' }, { n: 'Pie', d: 'nothing' }]
    const r = fuzzySearch(items, 'line', (i: { n: string; d: string }) => [[i.n, 10], [i.d, 3]])
    expect(r.map((x: { item: { n: string } }) => x.item.n)).toEqual(['Line chart', 'Bar chart'])
    expect(norm('Kaplan–Meier  survival')).toBe('kaplan meier survival')
    expect(norm('Señal (µV)')).toBe('senal μv'.normalize('NFKD').replace(/[^a-z0-9% ]/g, '').trim() || 'senal v')
  })

  it('resolveChart: exact, short, by component, ambiguous and unknown', () => {
    expect(resolveChart(manifest, 'fin-candlestick').chart.id).toBe('fin-candlestick')
    expect(resolveChart(manifest, 'candlestick').chart.id).toBe('fin-candlestick')
    expect(resolveChart(manifest, 'OrderBookDepth').chart.exportName).toBe('OrderBookDepth')
    const miss = resolveChart(manifest, 'heat')
    expect(miss.chart).toBeNull()
    expect(miss.candidates.length).toBeGreaterThan(1)
    expect(resolveChart(manifest, 'qqqqzzzz')).toEqual({ chart: null, candidates: [] })
  })

  it('dashboards: by slug, name, description and category', () => {
    expect(resolveDashboard(dash, 'meridian').dashboard.slug).toBe('meridian')
    expect(resolveDashboard(dash, 'Meridian Freight').dashboard.slug).toBe('meridian')
    expect(resolveDashboard(dash, 'MERIDIAN').dashboard.slug).toBe('meridian')
    expect(resolveDashboard(dash, 'freight control tower').dashboard.slug).toBe('meridian')
    expect(resolveDashboard(dash, 'lumen clinic').dashboard.slug).toBe('lumen')
    expect(resolveDashboard(dash, 'qqqqzzzz').dashboard).toBeNull()
    expect(searchDashboards(dash, { query: 'sales pipeline' })[0].slug).toBe('cadence')
    expect(searchDashboards(dash, {})).toHaveLength(dash.dashboards.length)
    const cat = (dash.dashboards[0] as unknown as { category: string }).category
    expect(searchDashboards(dash, { category: cat }).length).toBeGreaterThan(0)
  })

  it('searchAll returns charts and dashboards together', () => {
    const r = searchAll(dash, manifest, 'freight')
    expect(r.some((x: { type: string }) => x.type === 'dashboard')).toBe(true)
    expect(r.some((x: { type: string }) => x.type === 'chart')).toBe(true)
    expect(r.find((x: { type: string }) => x.type === 'dashboard').item.slug).toBe('meridian')
    for (let i = 1; i < r.length; i++) expect(r[i].score).toBeLessThanOrEqual(r[i - 1].score)
  })

  it('tagCounts add up', () => {
    const t = tagCounts(manifest)
    expect(t.collections.reduce((a: number, [, n]: [string, number]) => a + n, 0)).toBe(ids.length)
    expect(t.kinds.reduce((a: number, [, n]: [string, number]) => a + n, 0)).toBe(ids.length)
    expect(t.tags.length).toBeGreaterThan(30)
    expect(t.tags[0][1]).toBeGreaterThanOrEqual(t.tags.at(-1)[1])
  })
})
