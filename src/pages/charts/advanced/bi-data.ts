/* Demo datasets for the BI collection. Deterministic: seeded() and closed forms only. */
import { seeded } from '@/lib/format'
import type {
  BulletKpi,
  BumpSeries,
  CalendarDay,
  DumbbellDatum,
  MekkoColumn,
  MekkoSeries,
  ParetoDatum,
  SlopeDatum,
} from '@/components/charts/bi'

const usdM = (v: number) => `$${v.toFixed(1)}M`
const pct1 = (v: number) => `${v.toFixed(1)}%`

/* ------------------------------------------------------------------ */
/*  Bullet: Q3 FY26 executive scorecard                               */
/* ------------------------------------------------------------------ */
export const scorecard: BulletKpi[] = [
  { label: 'Revenue', sublabel: '$M, quarter to date', value: 48.6, target: 52, prior: 44.1, bands: [40, 48, 60], min: 30, format: usdM },
  { label: 'New ARR', sublabel: '$M, booked', value: 9.4, target: 9, prior: 8.1, bands: [6, 8, 12], format: usdM },
  { label: 'Gross margin', sublabel: '% of revenue', value: 74.2, target: 72, prior: 71.8, bands: [66, 70, 80], min: 60, format: pct1 },
  { label: 'Net revenue retention', sublabel: '% trailing 12 months', value: 112, target: 115, prior: 109, bands: [100, 110, 125], min: 90, format: (v) => `${v.toFixed(0)}%` },
  { label: 'CAC payback', sublabel: 'months, lower is better', value: 17.5, target: 18, prior: 20.2, bands: [12, 18, 30], lowerIsBetter: true, format: (v) => `${v.toFixed(1)} mo` },
  { label: 'Logo churn', sublabel: '% monthly, lower is better', value: 1.1, target: 1, prior: 1.3, bands: [0.8, 1.2, 2], lowerIsBetter: true, format: (v) => `${v.toFixed(1)}%` },
]

/* ------------------------------------------------------------------ */
/*  Marimekko: cloud analytics market by region × vendor, 2026        */
/* ------------------------------------------------------------------ */
export const vendors: MekkoSeries[] = [
  { key: 'northwind', label: 'Northwind', color: 'var(--accent)' },
  { key: 'quarry', label: 'Quarry Cloud', color: 'var(--blue)' },
  { key: 'helix', label: 'Helix Data', color: 'var(--teal)' },
  { key: 'sable', label: 'Sable', color: 'var(--violet)' },
  { key: 'other', label: 'All others', color: 'var(--fg-4)' },
]

const regionShares: [string, number, number[]][] = [
  ['North America', 18.4, [22, 31, 18, 11, 18]],
  ['EMEA', 11.2, [17, 26, 24, 9, 24]],
  ['APAC', 8.6, [12, 22, 15, 21, 30]],
  ['LATAM', 2.4, [26, 20, 12, 8, 34]],
  ['MEA', 1.4, [9, 28, 19, 6, 38]],
]

export const marketByRegion: MekkoColumn[] = regionShares.map(([label, size, sh]) => ({
  label,
  values: Object.fromEntries(vendors.map((v, i) => [v.key, (size * 1e9 * sh[i]) / 100])),
}))

/* ------------------------------------------------------------------ */
/*  Slope: gross margin by product line, FY2025 → FY2026              */
/* ------------------------------------------------------------------ */
export const marginByLine: SlopeDatum[] = [
  { label: 'Marketplace apps', before: 76.3, after: 73.9 },
  { label: 'Analytics Cloud', before: 71.2, after: 74.8 },
  { label: 'Governance suite', before: 69.8, after: 70.1 },
  { label: 'Support plans', before: 66.1, after: 69.4 },
  { label: 'Embedded BI', before: 64.5, after: 68.9 },
  { label: 'Notebook Studio', before: 61.4, after: 63.0 },
  { label: 'Data pipelines', before: 58.3, after: 55.1 },
  { label: 'Mobile insights', before: 52.6, after: 49.2 },
  { label: 'Reverse ETL', before: 47.9, after: 54.3 },
  { label: 'Pro services', before: 28.4, after: 31.7 },
]

/* ------------------------------------------------------------------ */
/*  Bump: top 10 productivity apps by weekly actives, 8 quarters      */
/* ------------------------------------------------------------------ */
export const quarters = ["Q1 '25", "Q2 '25", "Q3 '25", "Q4 '25", "Q1 '26", "Q2 '26", "Q3 '26", "Q4 '26"]

const apps: [string, string, number, number][] = [
  ['notewell', 'Notewell', 980, 0.018],
  ['ledgerly', 'Ledgerly', 950, -0.045],
  ['brightdesk', 'Brightdesk', 790, -0.004],
  ['quillon', 'Quillon', 720, 0.028],
  ['mosaic', 'Mosaic Docs', 660, -0.018],
  ['relay', 'Relay Mail', 610, 0.05],
  ['cadence', 'Cadence Cal', 575, -0.028],
  ['tasklane', 'Tasklane', 480, 0.125],
  ['pinboard', 'Pinboard', 455, 0.065],
  ['fathom', 'Fathom', 430, 0.012],
]

const wau: number[][] = (() => {
  const rnd = seeded(2604)
  return apps.map(([, , base, g]) => quarters.map((_, q) => Math.round(base * Math.pow(1 + g, q) * (1 + (rnd() - 0.5) * 0.09) * 1000)))
})()

export const appRanks: BumpSeries[] = apps.map(([id, label], i) => ({
  id,
  label,
  values: wau[i],
  ranks: quarters.map((_, q) => 1 + wau.filter((row) => row[q] > wau[i][q]).length),
}))

/* ------------------------------------------------------------------ */
/*  Calendar: orders shipped per day, Jan 2025 → today                */
/* ------------------------------------------------------------------ */
export const TODAY = '2026-11-28'

export const dailyOrders: CalendarDay[] = (() => {
  const rnd = seeded(77)
  const out: CalendarDay[] = []
  const start = Date.UTC(2025, 0, 1)
  const end = Date.UTC(2026, 10, 28)
  const weekday = [0.56, 1.08, 1.13, 1.1, 1.05, 0.97, 0.63]
  const month = [0.84, 0.88, 0.97, 1, 1.02, 0.98, 0.93, 0.9, 1, 1.04, 1.14, 1.2]
  const thanksgiving = (y: number) => {
    const d = new Date(Date.UTC(y, 10, 1)).getUTCDay()
    return 1 + ((4 - d + 7) % 7) + 21
  }
  for (let t = start, i = 0; t <= end; t += 86_400_000, i++) {
    const d = new Date(t)
    const y = d.getUTCFullYear()
    const m = d.getUTCMonth()
    const day = d.getUTCDate()
    const key = `${m + 1}-${day}`
    let v = (820 + i * 0.62) * weekday[d.getUTCDay()] * month[m] * (1 + (rnd() - 0.5) * 0.22)
    const tg = thanksgiving(y)
    if (m === 10 && day === tg) v *= 0.38
    if (m === 10 && day === tg + 1) v *= 3.1 // Black Friday
    if (m === 10 && day === tg + 2) v *= 2.2
    if ((m === 10 && day === tg + 4) || (m === 11 && day === tg + 4 - 30)) v *= 2.6 // Cyber Monday
    if (m === 10 && day > tg - 6 && day < tg) v *= 1.25
    if (key === '1-1') v *= 0.12
    if (key === '7-4') v *= 0.32
    if (key === '12-24') v *= 0.48
    if (key === '12-25') v *= 0.06
    if (key === '12-31') v *= 0.62
    if (m === 11 && day >= 26) v *= 0.8
    if (y === 2026 && key === '3-17') v *= 0.22 // warehouse system outage
    if (y === 2025 && m === 7 && day >= 11 && day <= 15) v *= 0.7 // carrier strike
    out.push({ date: d.toISOString().slice(0, 10), value: Math.round(v) })
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Pareto: checkout failures by root cause, Oct 2026                 */
/* ------------------------------------------------------------------ */
export const checkoutFailures: ParetoDatum[] = [
  { label: 'Card declined', value: 1412 },
  { label: '3-D Secure timeout', value: 968 },
  { label: 'Address mismatch', value: 744 },
  { label: 'Inventory hold expired', value: 512 },
  { label: 'Promo code invalid', value: 341 },
  { label: 'Gateway 5xx', value: 262 },
  { label: 'Session expired', value: 188 },
  { label: 'Tax calc error', value: 129 },
  { label: 'No shipping rate', value: 97 },
  { label: 'Fraud false positive', value: 74 },
  { label: 'Currency mismatch', value: 51 },
  { label: 'Other', value: 34 },
]

/* ------------------------------------------------------------------ */
/*  Dumbbell: net revenue retention by segment × region, 2025 → 2026  */
/* ------------------------------------------------------------------ */
const nrr: [string, string, number, number][] = [
  ['Enterprise', 'North America', 118, 124],
  ['Enterprise', 'EMEA', 112, 116],
  ['Enterprise', 'APAC', 109, 105],
  ['Enterprise', 'LATAM', 104, 111],
  ['Mid-market', 'North America', 108, 111],
  ['Mid-market', 'EMEA', 103, 101],
  ['Mid-market', 'APAC', 99, 104],
  ['Mid-market', 'LATAM', 97, 96],
  ['SMB', 'North America', 94, 97],
  ['SMB', 'EMEA', 91, 88],
  ['SMB', 'APAC', 89, 92],
  ['SMB', 'LATAM', 86, 83],
]
export const nrrBySegment: DumbbellDatum[] = nrr.map(([group, label, a, b]) => ({ group, label, a, b }))
