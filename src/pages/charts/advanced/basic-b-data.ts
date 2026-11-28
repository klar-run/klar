import { seeded, series } from '@/lib/format'
import type {
  BoxPlotGroup,
  DivergingCategory,
  DivergingRow,
  FunnelStage,
  LollipopDatum,
  RangeBarRow,
  TimelineEvent,
  WaterfallStep,
} from '@/components/charts/basic/set-b'

/** Fixed "today" so the specimens never drift. */
export const TODAY = '2026-11-28'

/* ------------------------------------------------------------------ */
/*  Lollipop: support resolution time by queue                        */
/* ------------------------------------------------------------------ */

export const SLA_HOURS = 8
export const resolutionByQueue: LollipopDatum[] = [
  { label: 'Billing disputes', value: 14.2 },
  { label: 'Data migration', value: 12.6 },
  { label: 'SSO & provisioning', value: 10.9 },
  { label: 'API & webhooks', value: 9.4 },
  { label: 'Integrations', value: 8.7 },
  { label: 'Invoicing', value: 7.9 },
  { label: 'Mobile app', value: 6.8 },
  { label: 'Account access', value: 5.6 },
  { label: 'Onboarding', value: 4.9 },
  { label: 'Reporting', value: 4.3 },
  { label: 'Notifications', value: 3.1 },
  { label: 'Password resets', value: 1.4 },
]

/* ------------------------------------------------------------------ */
/*  Diverging bar: engagement survey (5-point Likert, n = 1,284)      */
/* ------------------------------------------------------------------ */

export const SURVEY_N = 1284
export const likert: DivergingCategory[] = [
  { id: 'sd', label: 'Strongly disagree' },
  { id: 'd', label: 'Disagree' },
  { id: 'n', label: 'Neutral' },
  { id: 'a', label: 'Agree' },
  { id: 'sa', label: 'Strongly agree' },
]

const surveyShares: [string, number[]][] = [
  ['Understands company goals', [3, 7, 12, 46, 32]],
  ['Would recommend us', [4, 9, 18, 40, 29]],
  ['Useful manager feedback', [5, 10, 16, 41, 28]],
  ['Right tools for the job', [6, 13, 17, 42, 22]],
  ['Career growth path', [11, 19, 24, 31, 15]],
  ['Sustainable workload', [16, 25, 20, 27, 12]],
  ['Decisions explained clearly', [13, 23, 25, 28, 11]],
  ['Leadership acts on feedback', [14, 22, 29, 25, 10]],
]

/** Counts per answer; each row sums to SURVEY_N. */
export const survey: DivergingRow[] = surveyShares.map(([label, p]) => {
  const counts = p.map((s) => Math.round((s / 100) * SURVEY_N))
  counts[2] += SURVEY_N - counts.reduce((a, b) => a + b, 0)
  return { label, values: counts }
})

/** Net agreement in points: (agree + strongly agree) − (disagree + strongly disagree). */
export const surveyNet: DivergingRow[] = surveyShares.map(([label, p]) => ({ label, values: [p[3] + p[4] - p[0] - p[1]] }))

/* ------------------------------------------------------------------ */
/*  Box plot: checkout API latency by region                          */
/* ------------------------------------------------------------------ */

function lognormal(seed: number, n: number, median: number, sigma: number, tail = 0.012) {
  const rnd = seeded(seed)
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const u = Math.max(1e-9, rnd())
    const v = rnd()
    const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
    let x = median * Math.exp(sigma * z)
    // occasional slow request (cold start, retry)
    if (rnd() < tail) x *= 1.5 + rnd() * 0.6
    out.push(Math.round(x))
  }
  return out
}

export const SLO_MS = 500
export const latencyByRegion: BoxPlotGroup[] = [
  { label: 'us-east', values: lognormal(11, 420, 182, 0.24) },
  { label: 'us-west', values: lognormal(23, 360, 204, 0.26) },
  { label: 'eu-west', values: lognormal(37, 388, 226, 0.22) },
  { label: 'eu-central', values: lognormal(41, 301, 243, 0.25) },
  { label: 'ap-southeast', values: lognormal(59, 264, 311, 0.26, 0.02) },
  { label: 'sa-east', values: lognormal(67, 148, 372, 0.26, 0.02) },
]

/* ------------------------------------------------------------------ */
/*  Funnel: trial-to-paid, October vs September                       */
/* ------------------------------------------------------------------ */

export const trialFunnel: FunnelStage[] = [
  { label: 'Visited pricing', value: 48200, previous: 44900 },
  { label: 'Signed up', value: 12530, previous: 10960 },
  { label: 'Activated', value: 7268, previous: 5930 },
  { label: 'Started trial', value: 3925, previous: 3410 },
  { label: 'Paid', value: 1413, previous: 1128 },
]

/* ------------------------------------------------------------------ */
/*  Waterfall: operating profit, budget to actual                     */
/* ------------------------------------------------------------------ */

export const profitBridge: WaterfallStep[] = [
  { label: 'Budget', type: 'start', value: 4_200_000 },
  { label: 'Volume', value: 620_000 },
  { label: 'Price', value: 380_000 },
  { label: 'Product mix', value: -210_000 },
  { label: 'After revenue', type: 'subtotal' },
  { label: 'Input costs', value: -440_000 },
  { label: 'Opex savings', value: 270_000 },
  { label: 'FX', value: -160_000 },
  { label: 'Actual', type: 'total' },
]

/* ------------------------------------------------------------------ */
/*  Range bar: engineering salary bands                               */
/* ------------------------------------------------------------------ */

export const salaryBands: RangeBarRow[] = [
  { label: 'IC1 · Associate', min: 78_000, max: 104_000, mid: 91_000, marker: 88_000, benchmark: [82_000, 101_000] },
  { label: 'IC2 · Engineer', min: 98_000, max: 132_000, mid: 115_000, marker: 118_000, benchmark: [104_000, 128_000] },
  { label: 'IC3 · Senior', min: 128_000, max: 172_000, mid: 150_000, marker: 157_000, benchmark: [136_000, 170_000] },
  { label: 'M1 · Manager', min: 148_000, max: 200_000, mid: 174_000, marker: 169_000, benchmark: [156_000, 204_000] },
  { label: 'IC4 · Staff', min: 162_000, max: 220_000, mid: 191_000, marker: 186_000, benchmark: [172_000, 224_000] },
  { label: 'M2 · Director', min: 196_000, max: 266_000, mid: 231_000, marker: 238_000, benchmark: [205_000, 270_000] },
  { label: 'IC5 · Senior Staff', min: 198_000, max: 268_000, mid: 233_000, marker: 279_000, benchmark: [212_000, 276_000] },
  { label: 'IC6 · Principal', min: 238_000, max: 322_000, mid: 280_000, marker: 291_000, benchmark: [252_000, 330_000] },
]

/* ------------------------------------------------------------------ */
/*  KPI cards                                                         */
/* ------------------------------------------------------------------ */

const day = (i: number) => new Date(Date.UTC(2026, 9, 30 + i)).toISOString().slice(0, 10)

/** Daily net revenue for the 30 days to 28 Nov; sums to about $1.28M. */
export const revenueDaily = series(30, { seed: 7, base: 38_500, spread: 9_000, trend: 310, smooth: 0.45 }).map((v) => Math.round(v / 10) * 10)
export const revenueDays = Array.from({ length: 30 }, (_, i) => day(i))

/** New subscribers per week, 12 weeks. */
export const subscribersWeekly = [1_180, 1_320, 1_250, 1_410, 1_290, 1_520, 1_480, 1_610, 1_570, 1_720, 1_690, 1_840]
export const weekLabels = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, 8, 13 + i * 7)).toISOString().slice(0, 10))

/** Monthly logo churn, %, 12 months to November. */
export const churnMonthly = [3.4, 3.3, 3.5, 3.2, 3.0, 3.1, 2.9, 2.8, 2.9, 2.6, 2.7, 2.4]
export const monthLabels = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2025, 11 + i, 1)).toISOString().slice(0, 10))

/** Median first-response time in minutes, 12 weeks. */
export const responseWeekly = [58, 61, 55, 57, 52, 49, 53, 47, 46, 48, 44, 42]

/* ------------------------------------------------------------------ */
/*  Data table: regional sales                                        */
/* ------------------------------------------------------------------ */

export interface RegionRow {
  region: string
  lead: string
  status: 'On track' | 'At risk' | 'Behind'
  revenue: number
  vsPlan: number
  trend: number[]
  winRate: number
  quota: number
  deals: number
}

const regionSeed: [string, string, number, number, number, number, number][] = [
  ['North America East', 'Priya Raman', 2_840_000, 0.084, 0.31, 1.06, 212],
  ['North America West', 'Daniel Okafor', 2_410_000, 0.032, 0.28, 0.97, 187],
  ['United Kingdom & Ireland', 'Hannah Whitlock', 1_620_000, 0.118, 0.34, 1.12, 141],
  ['DACH', 'Lukas Brandt', 1_380_000, -0.041, 0.24, 0.86, 98],
  ['Nordics', 'Ingrid Solberg', 760_000, 0.067, 0.33, 1.02, 64],
  ['France & Benelux', 'Camille Laurent', 940_000, -0.087, 0.21, 0.78, 71],
  ['Southern Europe', 'Marco Ferri', 580_000, -0.152, 0.18, 0.64, 52],
  ['Japan', 'Aiko Tanabe', 1_120_000, 0.021, 0.27, 0.93, 77],
  ['Australia & NZ', 'Tom Hadley', 690_000, 0.143, 0.36, 1.18, 69],
  ['Latin America', 'Sofía Mendes', 430_000, -0.018, 0.23, 0.88, 58],
]

export const regions: RegionRow[] = regionSeed.map(([region, lead, revenue, vsPlan, winRate, quota, deals], i) => ({
  region,
  lead,
  revenue,
  vsPlan,
  winRate,
  quota,
  deals,
  status: quota >= 0.95 ? 'On track' : quota >= 0.8 ? 'At risk' : 'Behind',
  trend: series(12, { seed: 31 + i * 7, base: revenue / 12, spread: revenue / 90, trend: (vsPlan * revenue) / 110, smooth: 0.5 }).map(Math.round),
}))

/** 2,400 synthetic account rows to show windowing. */
export const manyRegions: RegionRow[] = Array.from({ length: 2400 }, (_, i) => {
  const b = regions[i % regions.length]
  const rnd = seeded(i + 3)
  const k = 0.04 + rnd() * 0.22
  const quota = Math.round((b.quota * (0.7 + rnd() * 0.6)) * 100) / 100
  return {
    ...b,
    region: `${b.region} · account ${String(i + 1).padStart(4, '0')}`,
    revenue: Math.round((b.revenue * k) / 100) * 100,
    vsPlan: Math.round((b.vsPlan + (rnd() - 0.5) * 0.2) * 1000) / 1000,
    winRate: Math.round((b.winRate + (rnd() - 0.5) * 0.16) * 100) / 100,
    quota,
    status: quota >= 0.95 ? 'On track' : quota >= 0.8 ? 'At risk' : 'Behind',
    deals: Math.max(1, Math.round(b.deals * k)),
    trend: series(12, { seed: i + 11, base: 50, spread: 14, trend: (rnd() - 0.4) * 3, smooth: 0.5 }).map(Math.round),
  }
})

/* ------------------------------------------------------------------ */
/*  Timeline: Atlas 3.0 launch programme                              */
/* ------------------------------------------------------------------ */

export const launchEvents: TimelineEvent[] = [
  { date: '2026-07-06', label: 'Programme kickoff', category: 'milestone', description: 'Scope, owners and the launch date agreed with product, engineering and marketing.' },
  { date: '2026-07-13', end: '2026-08-21', label: 'Design sprints', category: 'phase' },
  { date: '2026-07-28', label: 'Scope locked', category: 'milestone', description: '41 of 58 proposed items made the cut.' },
  { date: '2026-08-17', label: 'v3.0 alpha', category: 'release', description: 'Internal dogfood build for 220 employees.' },
  { date: '2026-08-24', end: '2026-10-09', label: 'Private beta', category: 'phase', description: '312 customer workspaces enrolled.' },
  { date: '2026-09-03', label: 'Sync outage', category: 'incident', description: '47 minutes of failed background sync for beta workspaces. Root cause: queue misconfiguration.' },
  { date: '2026-09-15', label: 'Beta 2', category: 'release' },
  { date: '2026-09-29', label: 'Pricing approved', category: 'milestone' },
  { date: '2026-10-12', label: 'Release candidate', category: 'release' },
  { date: '2026-10-19', end: '2026-10-30', label: 'Code freeze', category: 'phase' },
  { date: '2026-10-22', label: 'Login regression', category: 'incident', description: 'SAML sign-in failed for 3% of sessions for 2 h 10 min; fixed in RC2.' },
  { date: '2026-11-03', label: 'General availability', category: 'release', description: 'Atlas 3.0 shipped to all 18,400 workspaces.' },
  { date: '2026-11-03', end: '2026-12-11', label: 'Launch campaign', category: 'marketing' },
  { date: '2026-11-10', label: 'What’s new webinar', category: 'marketing', description: '2,140 live attendees.' },
  { date: '2026-11-19', label: 'v3.0.1 patch', category: 'release' },
  { date: '2026-12-02', label: 'Customer summit', category: 'marketing' },
  { date: '2026-12-09', label: 'v3.1', category: 'release', description: 'Planned: offline mode and the new permissions model.' },
  { date: '2026-12-16', label: 'Launch retro', category: 'milestone' },
  { date: '2026-12-21', end: '2027-01-02', label: 'Holiday freeze', category: 'phase' },
]
