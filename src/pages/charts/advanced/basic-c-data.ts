import { seeded } from '@/lib/format'
import { intervalFromSamples, type BeeswarmCategory, type BeeswarmDatum, type IntervalPoint, type IntervalSeries, type PolarAreaDatum, type PolarAreaSegment, type SmallMultiplesSeries } from '@/components/charts/basic/set-c'

/** Roughly normal noise (Irwin–Hall, 4 uniforms), mean 0 and sd 1. */
const gauss = (rnd: () => number) => (rnd() + rnd() + rnd() + rnd() - 2) * Math.sqrt(3)

/* ------------------------------------------------------------------ */
/*  Interval plot, band: weekly checkout conversion with 95% CI       */
/* ------------------------------------------------------------------ */

/** 16 ISO weeks from Monday 3 August 2026. */
export const convWeeks: Date[] = Array.from({ length: 16 }, (_, i) => new Date(2026, 7, 3 + i * 7))

/** Wald interval for a proportion: p ± z·√(p(1 − p) / n). */
const propCI = (conv: number, n: number, z = 1.959964): IntervalPoint => {
  const p = conv / n
  const h = z * Math.sqrt((p * (1 - p)) / n)
  return { estimate: p, low: Math.max(0, p - h), high: Math.min(1, p + h) }
}

function conversion(seed: number, base: number, lift: number, start: number): { n: number; conv: number }[] {
  const rnd = seeded(seed)
  return convWeeks.map((_, i) => {
    const n = Math.round(5200 + 900 * Math.sin(i / 2.3) + rnd() * 700)
    const p = base + (i >= start ? lift * Math.min(1, (i - start + 1) / 4) : 0) + gauss(rnd) * 0.0011
    return { n, conv: Math.round(n * p) }
  })
}

const control = conversion(11, 0.031, 0, 99)
const onePage = conversion(23, 0.0305, 0.0058, 6)

export const conversionSeries: IntervalSeries[] = [
  { id: 'onepage', label: 'One-page checkout', values: onePage.map((w) => propCI(w.conv, w.n)) },
  { id: 'control', label: 'Current checkout', values: control.map((w) => propCI(w.conv, w.n)) },
]

/* ------------------------------------------------------------------ */
/*  Interval plot, error bars: satisfaction score by region           */
/* ------------------------------------------------------------------ */

export const SCORE_TARGET = 7.5
export const surveyRegions = ['Stockholm', 'Oslo', 'Copenhagen', 'Helsinki', 'Gothenburg', 'Bergen', 'Aarhus', 'Reykjavík']
const segMeans: Record<string, [number, number, number, number]> = {
  // [SMB mean, SMB n, Enterprise mean, Enterprise n]
  Stockholm: [7.6, 118, 8.1, 64],
  Oslo: [7.4, 96, 7.9, 52],
  Copenhagen: [7.8, 88, 7.5, 47],
  Helsinki: [7.1, 74, 7.7, 39],
  Gothenburg: [7.3, 61, 8.0, 28],
  Bergen: [6.9, 44, 7.4, 21],
  Aarhus: [7.5, 39, 6.9, 17],
  Reykjavík: [7.2, 26, 7.8, 11],
}

/** Whole-number scores 0–10 around a mean. */
function scores(seed: number, mean: number, n: number): number[] {
  const rnd = seeded(seed)
  return Array.from({ length: n }, () => Math.max(0, Math.min(10, Math.round(mean + gauss(rnd) * 1.45))))
}

/** Raw answers per region and segment, so the intervals are computed, not typed in. */
export const surveyAnswers = surveyRegions.map((r, i) => {
  const [ms, ns, me, ne] = segMeans[r]
  return { region: r, smb: scores(100 + i, ms, ns), enterprise: scores(200 + i, me, ne) }
})

const ci = (xs: number[]): IntervalPoint | null => intervalFromSamples(xs)

export const surveySeries: IntervalSeries[] = [
  { id: 'smb', label: 'SMB', values: surveyAnswers.map((a) => ci(a.smb)) },
  { id: 'ent', label: 'Enterprise', values: surveyAnswers.map((a) => ci(a.enterprise)) },
]

export const surveyAll: IntervalSeries[] = [{ id: 'all', label: 'All customers', values: surveyAnswers.map((a) => ci([...a.smb, ...a.enterprise])) }]

export const surveyN = surveyAnswers.reduce((s, a) => s + a.smb.length + a.enterprise.length, 0)

/* ------------------------------------------------------------------ */
/*  Beeswarm: won deal sizes by region                                */
/* ------------------------------------------------------------------ */

export const dealChannels: BeeswarmCategory[] = [
  { id: 'inbound', label: 'Inbound', color: 'var(--blue)' },
  { id: 'outbound', label: 'Outbound', color: 'var(--orange)' },
  { id: 'partner', label: 'Partner', color: 'var(--teal)' },
]
export const dealRegions = ['Nordics', 'DACH', 'UK & Ireland', 'Benelux']

const first = ['Norr', 'Fjord', 'Lind', 'Berg', 'Sol', 'Vik', 'Ask', 'Hav', 'Ljus', 'Frost', 'Skog', 'Dal', 'Ek', 'Strand', 'Mål', 'Sjö', 'Rune', 'Varg', 'Tall', 'Ål']
const second = ['sken', 'vik', 'gård', 'dal', 'holm', 'näs', 'lund', 'berg', 'ström', 'fors', 'by', 'kvist']
const kind = ['AB', 'AS', 'Oy', 'ApS', 'Labs', 'Studio', 'Group', 'Systems']

/** 236 fictional accounts, deal size in €k (log-normal around each region's median). */
export const deals: BeeswarmDatum[] = (() => {
  const rnd = seeded(4242)
  const spec: [string, number, number, [number, number]][] = [
    // region, count, median €k, channel mix [inbound, outbound] (rest partner)
    ['Nordics', 74, 26, [0.5, 0.3]],
    ['DACH', 62, 34, [0.3, 0.45]],
    ['UK & Ireland', 56, 22, [0.45, 0.35]],
    ['Benelux', 44, 18, [0.4, 0.2]],
  ]
  const used = new Set<string>()
  const out: BeeswarmDatum[] = []
  let k = 0
  for (const [region, count, median, [pin, pout]] of spec) {
    for (let i = 0; i < count; i++) {
      const u = rnd()
      const channel = u < pin ? 'inbound' : u < pin + pout ? 'outbound' : 'partner'
      const boost = channel === 'outbound' ? 1.25 : channel === 'partner' ? 0.85 : 1
      const value = Math.round(median * boost * Math.exp(0.5 * gauss(rnd)) * 10) / 10
      let name = ''
      for (let t = 0; t < 50 && (!name || used.has(name)); t++, k++) name = `${first[(k * 7) % first.length]}${second[(k * 5 + t) % second.length]} ${kind[(k * 3) % kind.length]}`
      used.add(name)
      out.push({ label: name, value: Math.max(2.5, value), group: region, category: channel })
    }
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Small multiples: monthly active users in 12 Nordic cities         */
/* ------------------------------------------------------------------ */

export const mauMonths: Date[] = Array.from({ length: 24 }, (_, i) => new Date(2025, i, 1))
const season = [0, 0.01, 0.02, 0.015, 0.01, -0.02, -0.085, -0.045, 0.02, 0.025, 0.015, -0.05]

const cities: [string, number, number][] = [
  // city, MAU in Jan 2025, monthly growth
  ['Stockholm', 412_000, 0.012],
  ['Oslo', 318_000, 0.014],
  ['Copenhagen', 296_000, 0.009],
  ['Helsinki', 241_000, 0.016],
  ['Gothenburg', 158_000, 0.011],
  ['Malmö', 112_000, 0.019],
  ['Bergen', 96_000, 0.008],
  ['Aarhus', 88_000, 0.021],
  ['Tampere', 74_000, 0.013],
  ['Trondheim', 69_000, 0.004],
  ['Uppsala', 61_000, 0.017],
  ['Reykjavík', 38_000, -0.004],
]

export const mauByCity: SmallMultiplesSeries[] = cities.map(([city, base, g], c) => {
  const rnd = seeded(700 + c)
  return {
    id: city.toLowerCase().replace(/[^a-z]/g, ''),
    label: city,
    values: mauMonths.map((d, i) => Math.round((base * Math.pow(1 + g, i) * (1 + season[d.getMonth()]) * (1 + gauss(rnd) * 0.012)) / 100) * 100),
  }
})

/* ------------------------------------------------------------------ */
/*  Polar area: production incidents by cause, per month of 2026      */
/* ------------------------------------------------------------------ */

export const incidentCauses: PolarAreaSegment[] = [
  { id: 'infra', label: 'Infrastructure', color: 'var(--blue)' },
  { id: 'change', label: 'Deploys & config', color: 'var(--violet)' },
  { id: 'vendor', label: 'Third-party', color: 'var(--orange)' },
]

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const incidentCounts: [number, number, number][] = [
  [9, 14, 4],
  [7, 12, 3],
  [11, 17, 6],
  [6, 21, 5],
  [5, 13, 2],
  [4, 9, 7],
  [3, 6, 11],
  [4, 7, 5],
  [8, 18, 4],
  [12, 24, 6],
  [14, 16, 9],
  [10, 8, 3],
]

export const incidentsByMonth: PolarAreaDatum[] = monthNames.map((label, i) => ({ label, values: incidentCounts[i] }))
export const incidentTotals: PolarAreaDatum[] = monthNames.map((label, i) => ({ label, value: incidentCounts[i].reduce((a, b) => a + b, 0) }))
export const incidentsTotal = incidentCounts.flat().reduce((a, b) => a + b, 0)
