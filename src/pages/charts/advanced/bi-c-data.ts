/* Demo datasets for the bi-c charts (variance, tornado, quadrant, decomposition tree).
   Deterministic: closed forms and seeded() only. Companies and products are fictional. */
import { seeded } from '@/lib/format'
import type { VariancePeriod } from '@/components/charts/bi/VarianceChart'
import { tornadoFromModel } from '@/components/charts/bi/TornadoChart'
import type { DecompDimension, DecompRow, DecompStep } from '@/components/charts/bi/DecompositionTree'
import type { QuadrantCategory, QuadrantItem } from '@/components/charts/bi/QuadrantMatrix'

const r2 = (v: number) => Math.round(v * 100) / 100

/* ------------------------------------------------------------------ */
/*  Variance: FY2026 net sales, €M                                    */
/* ------------------------------------------------------------------ */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const PLAN = [3.82, 3.74, 4.12, 4.05, 4.21, 4.36, 3.96, 3.71, 4.28, 4.44, 4.62, 5.08]
const PY_F = [0.944, 0.958, 0.951, 0.936, 0.962, 0.97, 0.948, 0.931, 0.955, 0.949, 0.957, 0.942]
const AC_F = [1.031, 0.962, 1.018, 1.047, 0.991, 0.944, 1.012, 1.058, 1.024]
const FC_F = [1.006, 0.982, 1.015]

/** Jan–Sep actuals, Oct–Dec forecast, against plan and FY2025. */
export const netSalesByMonth: VariancePeriod[] = MONTHS.map((label, i) => ({
  label,
  actual: i < 9 ? r2(PLAN[i] * AC_F[i]) : undefined,
  forecast: i >= 9 ? r2(PLAN[i] * FC_F[i - 9]) : undefined,
  plan: PLAN[i],
  prior: r2(PLAN[i] * PY_F[i]),
}))

/** Year to date (Jan–Sep) net sales by business unit. */
export const netSalesByUnit: VariancePeriod[] = [
  { label: 'Consumer', actual: 9.84, plan: 9.4, prior: 8.92 },
  { label: 'Professional', actual: 8.21, plan: 8.6, prior: 7.95 },
  { label: 'Industrial', actual: 6.42, plan: 6.1, prior: 6.38 },
  { label: 'Services', actual: 4.95, plan: 5.2, prior: 4.41 },
  { label: 'Digital', actual: 3.18, plan: 2.7, prior: 2.05 },
  { label: 'Licensing', actual: 1.92, plan: 2.1, prior: 2.04 },
]

/** Year to date operating expenses: cost lines, so lower is better. */
export const opexByLine: VariancePeriod[] = [
  { label: 'Personnel', actual: 12.4, plan: 12.1, prior: 11.6 },
  { label: 'Marketing', actual: 3.9, plan: 4.4, prior: 4.1 },
  { label: 'Cloud & hosting', actual: 2.6, plan: 2.3, prior: 1.9 },
  { label: 'Facilities', actual: 1.45, plan: 1.5, prior: 1.48 },
  { label: 'Professional fees', actual: 1.12, plan: 0.9, prior: 1.05 },
  { label: 'Travel', actual: 0.82, plan: 0.95, prior: 0.71 },
].map((d) => ({ ...d, goodWhenLower: true }))


/* ------------------------------------------------------------------ */
/*  Tornado: 5-year NPV of a SaaS expansion into the Nordics, €       */
/* ------------------------------------------------------------------ */
export type ExpansionInput = 'arpa' | 'logos' | 'churn' | 'cac' | 'ramp' | 'cogs' | 'opex' | 'rate' | 'launch'

/**
 * Monthly cohort model over 60 months: new logos ramp linearly to full sales velocity,
 * customers churn monthly, gross profit less acquisition spend and fixed opex is
 * discounted at the annual rate; the launch investment is paid up front.
 */
export function expansionNpv(p: Record<ExpansionInput, number>) {
  let customers = 0
  let npv = -p.launch
  for (let m = 1; m <= 60; m++) {
    const added = p.logos * Math.min(1, m / p.ramp)
    customers = customers * (1 - p.churn) + added
    const cash = customers * p.arpa * (1 - p.cogs) - added * p.cac - p.opex
    npv += cash / Math.pow(1 + p.rate, m / 12)
  }
  return npv
}

export const expansionBase: Record<ExpansionInput, number> = {
  arpa: 1510, logos: 42, churn: 0.012, cac: 9600, ramp: 9, cogs: 0.22, opex: 240e3, rate: 0.1, launch: 3.5e6,
}

const eur = (v: number) => '€' + Math.round(v).toLocaleString('en-US')
const pctIn = (d: number) => (v: number) => `${(v * 100).toFixed(d)}%`
const eurK = (v: number) => `€${Math.round(v / 1e3)}k`

export const expansionSensitivity = tornadoFromModel(expansionNpv, expansionBase, [
  { key: 'arpa', label: 'Price (ARPA / month)', low: 1350, high: 1650, inputFormat: eur },
  { key: 'logos', label: 'New logos / month', low: 34, high: 48, inputFormat: (v) => v.toFixed(0) },
  { key: 'churn', label: 'Monthly churn', low: 0.008, high: 0.018, inputFormat: pctIn(1) },
  { key: 'cac', label: 'CAC per logo', low: 8000, high: 12000, inputFormat: eur },
  { key: 'ramp', label: 'Ramp to full velocity', low: 6, high: 15, inputFormat: (v) => `${+v.toFixed(1)} mo` },
  { key: 'cogs', label: 'COGS', low: 0.19, high: 0.27, inputFormat: pctIn(0) },
  { key: 'opex', label: 'Fixed opex / month', low: 210e3, high: 290e3, inputFormat: eurK },
  { key: 'rate', label: 'Discount rate', low: 0.08, high: 0.13, inputFormat: pctIn(0) },
  { key: 'launch', label: 'Launch investment', low: 3.0e6, high: 4.4e6, inputFormat: (v) => `€${(v / 1e6).toFixed(1)}M` },
])

/* ------------------------------------------------------------------ */
/*  Quadrant: Norrsken Home product portfolio (BCG growth-share)      */
/* ------------------------------------------------------------------ */
export const portfolioUnits: QuadrantCategory[] = [
  { key: 'kitchen', label: 'Kitchen', color: 'var(--accent)' },
  { key: 'climate', label: 'Climate', color: 'var(--blue)' },
  { key: 'lighting', label: 'Lighting', color: 'var(--teal)' },
  { key: 'audio', label: 'Audio', color: 'var(--violet)' },
]

// [label, unit, relative share, market growth %, revenue €M, prior share, prior growth %]
const PORTFOLIO: [string, string, number, number, number, number, number][] = [
  ['Espresso machines', 'kitchen', 2.4, 6.5, 52, 2.1, 9],
  ['Air purifiers', 'climate', 1.8, 14, 38, 1.4, 11],
  ['Blenders', 'kitchen', 1.5, 2, 31, 1.6, 3.5],
  ['Air fryers', 'kitchen', 0.9, 22, 27, 0.5, 28],
  ['LED panels', 'lighting', 2.8, 4, 24, 2.6, 5],
  ['Heat pumps', 'climate', 0.6, 19, 22, 0.4, 16],
  ['Soundbars', 'audio', 0.5, 8.5, 19, 0.45, 7],
  ['Smart bulbs', 'lighting', 0.7, 12, 16, 0.8, 15],
  ['Fans', 'climate', 1.2, 1.5, 14, 1.3, 2.5],
  ['Wireless earbuds', 'audio', 0.25, 15, 11, 0.2, 19],
  ['Smart thermostats', 'climate', 0.35, 17, 9, 0.3, 21],
  ['Kettles', 'kitchen', 0.45, -1.5, 8, 0.55, 0.5],
  ['Turntables', 'audio', 1.1, 11, 7, 0.8, 6],
  ['Desk lamps', 'lighting', 0.3, 2.5, 5, 0.35, 3],
]
export const portfolio: QuadrantItem[] = PORTFOLIO.map(([label, category, x, y, size, px, py]) => ({
  id: label.toLowerCase().replace(/\W+/g, '-'),
  label,
  category,
  x,
  y,
  size,
  prior: { x: px, y: py },
}))

/* Effort–impact: product initiatives for H1 2027 */
export const initiativeTeams: QuadrantCategory[] = [
  { key: 'growth', label: 'Growth', color: 'var(--accent)' },
  { key: 'platform', label: 'Platform', color: 'var(--blue)' },
  { key: 'finops', label: 'Finance ops', color: 'var(--teal)' },
  { key: 'support', label: 'Support', color: 'var(--pink)' },
]
// [label, team, effort person-weeks, impact €k / year, accounts reached (k)]
const INITIATIVES: [string, string, number, number, number][] = [
  ['Self-serve checkout fix', 'growth', 3, 640, 18],
  ['Usage-based pricing', 'growth', 26, 1150, 42],
  ['Referral programme', 'growth', 8, 310, 9],
  ['SSO on all tiers', 'platform', 14, 520, 30],
  ['EU data residency', 'platform', 34, 880, 12],
  ['Query cache rewrite', 'platform', 22, 240, 40],
  ['Dunning emails', 'finops', 2, 380, 25],
  ['Auto invoicing', 'finops', 11, 190, 14],
  ['Revenue recognition tool', 'finops', 30, 140, 6],
  ['In-app help centre', 'support', 6, 270, 35],
  ['AI chat routing', 'support', 18, 460, 28],
  ['Legacy admin redesign', 'support', 28, 90, 8],
]
export const initiatives: QuadrantItem[] = INITIATIVES.map(([label, category, x, y, size]) => ({
  id: label.toLowerCase().replace(/\W+/g, '-'),
  label,
  category,
  x,
  y,
  size,
}))

/* ------------------------------------------------------------------ */
/*  Decomposition tree: FY2026 revenue, €48.6M                        */
/* ------------------------------------------------------------------ */
export const revenueDims: DecompDimension[] = [
  { key: 'region', label: 'Region' },
  { key: 'channel', label: 'Channel' },
  { key: 'product', label: 'Product line' },
  { key: 'segment', label: 'Segment' },
]

const REGIONS: [string, number][] = [['DACH', 0.3], ['Nordics', 0.24], ['UK & Ireland', 0.17], ['Benelux', 0.12], ['France', 0.1], ['Southern Europe', 0.07]]
const CHANNELS: [string, number][] = [['Direct sales', 0.44], ['Partners', 0.3], ['Online self-serve', 0.18], ['Marketplaces', 0.08]]
const PRODUCTS: [string, number][] = [['Analytics Cloud', 0.38], ['Governance suite', 0.22], ['Data pipelines', 0.19], ['Support plans', 0.13], ['Marketplace apps', 0.08]]
const SEGMENTS: [string, number][] = [['Enterprise', 0.52], ['Mid-market', 0.31], ['SMB', 0.17]]
/* A few regional habits so splits differ by branch. */
const TILT: Record<string, Record<string, number>> = {
  DACH: { Partners: 1.55, 'Online self-serve': 0.6, Enterprise: 1.2 },
  Nordics: { 'Online self-serve': 1.6, 'Data pipelines': 1.35, SMB: 1.3 },
  'UK & Ireland': { Marketplaces: 1.9, 'Governance suite': 1.3 },
  France: { 'Direct sales': 1.3, 'Mid-market': 1.25 },
  'Southern Europe': { Partners: 1.7, 'Support plans': 1.4 },
}

export const revenueFacts: DecompRow[] = (() => {
  const rnd = seeded(4860)
  const out: DecompRow[] = []
  for (const [region, wr] of REGIONS)
    for (const [channel, wc] of CHANNELS)
      for (const [product, wp] of PRODUCTS)
        for (const [segment, ws] of SEGMENTS) {
          const t = TILT[region] ?? {}
          const w = wr * wc * wp * ws * (t[channel] ?? 1) * (t[product] ?? 1) * (t[segment] ?? 1) * (0.75 + rnd() * 0.5)
          out.push({ region, channel, product, segment, revenue: w })
        }
  const sum = out.reduce((s, r) => s + (r.revenue as number), 0)
  for (const r of out) r.revenue = Math.round(((r.revenue as number) / sum) * 48.6e6)
  return out
})()

export const revenuePath: DecompStep[] = [{ dim: 'region', value: 'DACH' }, { dim: 'channel' }]
