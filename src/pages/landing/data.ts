import { useEffect, useSyncExternalStore } from 'react'
import { dashboards } from '@/dashboards/registry'
import { catalogSnapshot } from './catalog-snapshot'
import { shots } from './shots'

/** The few fields the landing needs from each chart. */
export interface ChartMeta {
  id: string
  name: string
  kind: string
  source: string
}

export interface CatalogSnapshot {
  charts: ChartMeta[]
  kinds: { id: string; label: string }[]
  accents: Record<string, string>
}

/* ------------------------------------------------------------------ */
/*  Routes into the atlas, in one place                               */
/* ------------------------------------------------------------------ */

export type GroupId = 'essentials' | 'finance' | 'science' | 'bi' | 'tech'

export const to = {
  atlas: '/charts',
  collection: (id: GroupId) => `/charts/${id}`,
  kind: (kind: string) => `/charts/kind/${kind}`,
  chart: (id: string) => `/charts/c/${id}`,
  dashboards: '/dashboards',
  dashboard: (slug: string) => `/d/${slug}`,
  guide: '/mcp',
}

/* ------------------------------------------------------------------ */
/*  Catalog, counted                                                  */
/* ------------------------------------------------------------------ */

const dashboardSlugs = new Set(dashboards.map((d) => d.slug))
const accent = (c: string, fallback: string) => catalogSnapshot.accents[c] ?? fallback

export interface Group {
  id: GroupId
  label: string
  /** Catalog sources that make up the group. */
  sources: string[]
  accent: string
  theme: 'light' | 'dark'
  blurb: string
  /** Captured plates shown for the group, best first. */
  plates: string[]
}

export const groups: Group[] = [
  {
    id: 'essentials',
    label: 'Essentials',
    sources: ['basic', 'kit'],
    accent: '#3366ff',
    theme: 'light',
    blurb:
      'The everyday set, done properly: lines, bars, areas, donuts, beeswarms, small multiples and error bars, with axes, legends, tooltips and locale-aware numbers built in.',
    plates: ['basic-funnel', 'kit-hatch-columns', 'basic-waterfall', 'basic-box-plot'],
  },
  {
    id: 'finance',
    label: 'Finance',
    sources: ['finance'],
    accent: accent('finance', '#16a34a'),
    theme: 'dark',
    blurb:
      'The vocabulary of a trading desk: candlesticks with volume and Bollinger bands, order-book depth, yield curves, a volatility surface, monthly returns and option payoffs.',
    plates: ['fin-candlestick', 'fin-vol-surface', 'fin-order-book', 'fin-treemap'],
  },
  {
    id: 'science',
    label: 'Science',
    sources: ['science'],
    accent: accent('science', '#8b5cf6'),
    theme: 'light',
    blurb:
      'Figures that hold up in review: Kaplan–Meier curves with at-risk tables, volcano and Manhattan plots, clustered heatmaps, PCA biplots, dose–response fits, ROC curves and confusion matrices for model evals.',
    plates: ['sci-volcano', 'sci-kaplan-meier', 'sci-roc-pr', 'sci-pca-biplot'],
  },
  {
    id: 'bi',
    label: 'BI',
    sources: ['bi'],
    accent: accent('bi', '#f59e0b'),
    theme: 'light',
    blurb:
      'For the Monday review: IBCS variance against plan, forecast bands, control charts, tornado sensitivity, choropleth and symbol maps, a decomposition tree and a Pareto.',
    plates: ['bi-variance', 'bi-choropleth', 'bi-forecast-band', 'bi-control-chart'],
  },
  {
    id: 'tech',
    label: 'Tech',
    sources: ['tech'],
    accent: accent('tech', '#06b6d4'),
    theme: 'dark',
    blurb:
      'For people who read profiles and traces: flame graphs, chord and network diagrams, a dependency Gantt, burndowns, cumulative flow and latency CDFs.',
    plates: ['tech-flame-graph', 'tech-chord', 'tech-sankey', 'tech-dendrogram'],
  },
]

export interface Catalog {
  charts: ChartMeta[]
  kinds: { id: string; label: string }[]
  /** Charts drawn inside one dashboard, for its data alone. */
  bespoke: ChartMeta[]
  counts: { charts: number; collections: number; kinds: number; bespoke: number; dashboards: number }
  chartsIn: (g: Group) => ChartMeta[]
  chartsFor: (slug: string) => ChartMeta[]
}

function build(charts: ChartMeta[], kinds: { id: string; label: string }[]): Catalog {
  const bespoke = charts.filter((c) => dashboardSlugs.has(c.source))
  return {
    charts,
    kinds,
    bespoke,
    counts: { charts: charts.length, collections: groups.length, kinds: kinds.length, bespoke: bespoke.length, dashboards: dashboards.length },
    chartsIn: (g) =>
      charts.filter((c) => g.sources.includes(c.source)).sort((a, b) => g.sources.indexOf(a.source) - g.sources.indexOf(b.source)),
    chartsFor: (slug) => charts.filter((c) => c.source === slug),
  }
}

/*
 * The page paints from a small generated snapshot (a few KB), then, once the
 * browser is idle, swaps in the atlas's own metadata module, which is also the
 * first thing the atlas needs. Counts and names are never stale for long, and
 * the entry chunk never carries the full metadata.
 */
let current = build(catalogSnapshot.charts, catalogSnapshot.kinds)
const listeners = new Set<() => void>()
let started = false

function refresh() {
  if (started) return
  started = true
  const go = () =>
    import('@/pages/charts/meta')
      .then((m) => {
        const charts = m.chartMeta.map(({ id, name, kind, source }) => ({ id, name, kind, source }))
        const kinds = m.kinds.map(({ id, label }) => ({ id, label }))
        const same =
          charts.length === current.charts.length &&
          kinds.length === current.kinds.length &&
          charts.every((c, i) => c.id === current.charts[i].id && c.name === current.charts[i].name && c.source === current.charts[i].source)
        if (same) return
        current = build(charts, kinds)
        listeners.forEach((l) => l())
      })
      .catch(() => {
        /* The snapshot stays; nothing on the page depends on the upgrade. */
      })
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 4000 })
  else setTimeout(go, 2000)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useCatalog(): Catalog {
  useEffect(refresh, [])
  return useSyncExternalStore(subscribe, () => current, () => current)
}

/* ------------------------------------------------------------------ */
/*  Captured plates (scripts/chart-previews.mjs)                      */
/* ------------------------------------------------------------------ */

export type Size = '' | '-sm' | '-2x'

export const plate = (id: string, theme: 'light' | 'dark', size: Size = '') => `/previews/charts/${id}-${theme}${size}.jpg`

/** Width / height of a captured plate, so its box is reserved before the image arrives. */
export const ratio = (id: string) => {
  const s = shots[id]
  return s ? s[0] / s[1] : 16 / 9
}

export const hasPlate = (id: string) => id in shots

/** Spelled-out numbers for headlines ("Ninety charts"), up to 999; digits beyond. */
export function spell(n: number): string {
  const ones = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
  if (n < 0 || n > 999 || !Number.isInteger(n)) return String(n)
  if (n < 20) return ones[n]
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '')
  return ones[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + spell(n % 100) : '')
}

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
