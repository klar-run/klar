/*
 * The atlas's information architecture, built from metadata alone.
 *
 * Three groups, shown the same way everywhere:
 *   Essentials            the kit primitives and the basics collection, together
 *   Collections           Finance, Science, BI, Tech
 *   From the dashboards   the bespoke charts, by product
 * and, across all of them, kinds: the question a chart answers.
 */
import { useSyncExternalStore } from 'react'
import { dashboards, type DashboardMeta } from '@/dashboards/registry'
import { chartMeta, collections, kinds, type ChartMeta, type Collection, type Kind, type Source } from './meta'
import { lateMeta, subscribeLoads } from './loaders'

export type GroupId = 'essentials' | 'collections' | 'dashboards'

export interface AtlasSet {
  id: string
  path: string
  group: GroupId
  label: string
  accent: string
  blurb: string
  sources: Source[]
  charts: ChartMeta[]
  /** Dashboards only. */
  product?: DashboardMeta
  /** Where its components are imported from, when it is one place. */
  importPath?: string
  /** A slice of another set (kit and basics inside Essentials); not listed in navigation. */
  parent?: string
}

export interface AtlasGroup {
  id: GroupId
  label: string
  blurb: string
  /** Overview anchor, or the page itself for a one-set group. */
  path: string
  sets: AtlasSet[]
  count: number
}

export type AtlasKind = (typeof kinds)[number] & { charts: ChartMeta[]; path: string }

export interface Model {
  charts: ChartMeta[]
  byId: Map<string, ChartMeta>
  /** Plate number, 1-based, in catalog order. */
  no: Map<string, number>
  sets: AtlasSet[]
  setById: Map<string, AtlasSet>
  groups: AtlasGroup[]
  kinds: AtlasKind[]
  setOf: (c: ChartMeta) => AtlasSet
  /** Every chart in the order the atlas presents it, for previous / next. */
  order: ChartMeta[]
}

export const ROOT = '/charts'
export const chartPath = (id: string) => `${ROOT}/c/${id}`
export const kindPath = (k: string) => `${ROOT}/kind/${k}`
export const searchPath = (q: string) => `${ROOT}/search${q ? `?q=${encodeURIComponent(q)}` : ''}`

export const kindOrder = new Map<string, number>(kinds.map((k, i) => [k.id, i]))
export const kindById = new Map<string, (typeof kinds)[number]>(kinds.map((k) => [k.id, k]))

export const ESSENTIALS_ACCENT = '#3366ff'

const groupMeta: Record<GroupId, { label: string; blurb: string }> = {
  essentials: {
    label: 'Essentials',
    blurb: 'The charts every product needs. Small, typed components with plain props: start here.',
  },
  collections: {
    label: 'Collections',
    blurb: 'Specialist charts for one field, built to the standard its practitioners expect.',
  },
  dashboards: {
    label: 'From the dashboards',
    blurb: 'Charts drawn for a single product and its data. Take them as they are, or as a starting point.',
  },
}

function build(charts: ChartMeta[]): Model {
  const from = (...s: Source[]) => charts.filter((c) => s.includes(c.source))
  const byKind = (list: ChartMeta[]) => [...list].sort((a, b) => kindOrder.get(a.kind)! - kindOrder.get(b.kind)!)

  const essentials: AtlasSet = {
    id: 'essentials',
    path: `${ROOT}/essentials`,
    group: 'essentials',
    label: 'Essentials',
    accent: ESSENTIALS_ACCENT,
    blurb: groupMeta.essentials.blurb,
    sources: ['kit', 'basic'],
    charts: byKind(from('kit', 'basic')),
    importPath: '@/components/charts',
  }
  const slices: AtlasSet[] = [
    {
      id: 'kit',
      path: `${ROOT}/kit`,
      group: 'essentials',
      label: 'Kit primitives',
      accent: ESSENTIALS_ACCENT,
      blurb: 'The primitives the twelve dashboards are built from: meters, rings, strips and sparklines.',
      sources: ['kit'],
      charts: byKind(from('kit')),
      importPath: '@/components/charts',
      parent: 'essentials',
    },
    {
      id: 'basic',
      path: `${ROOT}/basic`,
      group: 'essentials',
      label: collections.basic.label,
      accent: collections.basic.accent,
      blurb: collections.basic.blurb,
      sources: ['basic'],
      charts: from('basic'),
      importPath: '@/components/charts',
      parent: 'essentials',
    },
  ]
  const colls: AtlasSet[] = (['finance', 'science', 'bi', 'tech'] as Collection[]).map((c) => ({
    id: c,
    path: `${ROOT}/${c}`,
    group: 'collections',
    label: collections[c].label,
    accent: collections[c].accent,
    blurb: collections[c].blurb,
    sources: [c],
    charts: from(c),
    importPath: '@/components/charts',
  }))
  const products: AtlasSet[] = dashboards.map((d) => ({
    id: d.slug,
    path: `${ROOT}/${d.slug}`,
    group: 'dashboards',
    label: d.product,
    accent: d.accent,
    blurb: d.summary,
    sources: [d.slug as Source],
    charts: from(d.slug as Source),
    product: d,
  }))

  const sets = [essentials, ...colls, ...products]
  const setById = new Map([...sets, ...slices].map((s) => [s.id, s]))
  const group = (id: GroupId, list: AtlasSet[], path: string): AtlasGroup => ({
    id,
    ...groupMeta[id],
    path,
    sets: list,
    count: list.reduce((n, s) => n + s.charts.length, 0),
  })

  return {
    charts,
    byId: new Map(charts.map((c) => [c.id, c])),
    no: new Map(charts.map((c, i) => [c.id, i + 1])),
    sets,
    setById,
    groups: [
      group('essentials', [essentials], essentials.path),
      group('collections', colls, `${ROOT}#collections`),
      group('dashboards', products, `${ROOT}#dashboards`),
    ],
    kinds: kinds.map((k) => ({ ...k, path: kindPath(k.id), charts: charts.filter((c) => c.kind === k.id) })),
    setOf: (c) => (c.source === 'kit' || c.source === 'basic' ? essentials : setById.get(c.source)!),
    order: sets.flatMap((s) => s.charts),
  }
}

/* The model is rebuilt only if late metadata arrives (see loaders.ts); normally it is built once. */
let cache: { late: ChartMeta[]; model: Model } | null = null
export function getModel(): Model {
  const late = lateMeta()
  if (!cache || cache.late !== late) {
    /* Late entries slot in where the basics sit in the catalog: after the base charts. */
    const firstCollection = chartMeta.findIndex((c) => c.source !== 'kit' && c.source in collections)
    const at = firstCollection < 0 ? chartMeta.length : firstCollection
    cache = { late, model: build([...chartMeta.slice(0, at), ...late, ...chartMeta.slice(at)]) }
  }
  return cache.model
}

export const useModel = () => useSyncExternalStore(subscribeLoads, getModel)

/* ------------------------------------------------------------------ */
/*  What a page needs before it can show its first charts.            */
/* ------------------------------------------------------------------ */

/** The sources of the first few charts: enough to fill the first screen. */
export const criticalSources = (list: ChartMeta[], n = 4) => [...new Set(list.slice(0, n).map((c) => c.source))]

/** The sources worth warming for a link target. */
export function sourcesForPath(model: Model, path: string): Source[] {
  const p = path.split(/[?#]/)[0].replace(/\/$/, '')
  if (!p.startsWith(ROOT + '/')) return []
  const [a, b] = p.slice(ROOT.length + 1).split('/')
  if (a === 'c') {
    const c = model.byId.get(b)
    return c ? [c.source] : []
  }
  if (a === 'kind') return criticalSources(groupByGroup(model, model.kinds.find((k) => k.id === b)?.charts ?? []).flatMap((g) => g.charts))
  const set = model.setById.get(a)
  return set ? criticalSources(set.charts) : []
}

/** Split a list into the three groups, in group order. */
export function groupByGroup(model: Model, list: ChartMeta[]) {
  return model.groups
    .map((g) => ({ group: g, charts: list.filter((c) => model.setOf(c).group === g.id) }))
    .filter((g) => g.charts.length > 0)
}

/* ------------------------------------------------------------------ */
/*  Search                                                            */
/* ------------------------------------------------------------------ */

const norm = (s: string) => s.toLowerCase().replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Charts matching every word of the query, best first. */
export function searchCharts(model: Model, query: string): ChartMeta[] {
  const words = norm(query).split(' ').filter(Boolean)
  if (words.length === 0) return []
  const scored: { c: ChartMeta; s: number; i: number }[] = []
  model.charts.forEach((c, i) => {
    const set = model.setOf(c)
    const name = norm(c.name)
    const exp = c.exportName.toLowerCase()
    const tags = (c.tags ?? []).map(norm)
    const kind = norm(kindById.get(c.kind)!.label)
    const where = norm(`${set.label} ${c.source} ${groupMeta[set.group].label}`)
    const desc = norm(c.description)
    let total = 0
    for (const w of words) {
      let s = 0
      if (name === w || exp === w) s = 120
      else if (name.startsWith(w) || exp.startsWith(w)) s = 90
      else if (name.split(' ').some((p) => p.startsWith(w))) s = 75
      else if (name.includes(w) || exp.includes(w)) s = 60
      else if (tags.includes(w)) s = 55
      else if (tags.some((t) => t.split(' ').some((p) => p.startsWith(w)))) s = 40
      else if (kind.includes(w)) s = 30
      else if (where.split(' ').some((p) => p.startsWith(w))) s = 26
      else if (desc.split(' ').some((p) => p.startsWith(w))) s = 12
      else if (desc.includes(w) || c.id.includes(w)) s = 6
      if (s === 0) return
      total += s
    }
    scored.push({ c, s: total, i })
  })
  return scored.sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.c)
}

/** Sets and kinds whose name matches, for “jump to” rows. */
export function searchPlaces(model: Model, query: string) {
  const q = norm(query)
  if (!q) return []
  const hit = (label: string) => norm(label).split(' ').some((p) => p.startsWith(q)) || norm(label).startsWith(q)
  return [
    ...model.sets.filter((s) => hit(s.label)).map((s) => ({ key: s.id, label: s.label, hint: groupMeta[s.group].label, path: s.path, accent: s.accent, count: s.charts.length })),
    ...model.kinds.filter((k) => hit(k.label)).map((k) => ({ key: `kind-${k.id}`, label: k.label, hint: 'Kind', path: k.path, accent: undefined as string | undefined, count: k.charts.length })),
  ]
}

/** The most used tags, for suggestions. */
export function topTags(model: Model, n = 14) {
  const count = new Map<string, number>()
  model.charts.forEach((c) => c.tags?.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1)))
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([t]) => t)
}

/** Charts that answer a similar question: shared tags first, then the same kind. */
export function related(model: Model, c: ChartMeta, n = 4): ChartMeta[] {
  const tags = new Set(c.tags ?? [])
  return model.charts
    .filter((o) => o.id !== c.id)
    .map((o, i) => ({
      o,
      i,
      s: (o.tags ?? []).filter((t) => tags.has(t)).length * 3 + (o.kind === c.kind ? 2 : 0) - (o.source === c.source ? 0.5 : 0),
    }))
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, n)
    .map((x) => x.o)
}

export function neighbours(model: Model, c: ChartMeta) {
  const i = model.order.findIndex((o) => o.id === c.id)
  return { prev: i > 0 ? model.order[i - 1] : undefined, next: i >= 0 ? model.order[i + 1] : undefined }
}

export const isKind = (k: string | undefined): k is Kind => !!k && kindOrder.has(k)
