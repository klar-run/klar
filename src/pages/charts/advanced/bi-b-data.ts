/* Demo data for the bi-b specimens (forecast band, control chart, horizon chart).
   Deterministic: every series comes from a seeded generator, so previews never jitter. */
import type { ControlPoint } from '@/components/charts/bi/ControlChart'
import type { ForecastPoint } from '@/components/charts/bi/ForecastBand'
import type { HorizonSeries } from '@/components/charts/bi/HorizonChart'
import { rng } from '@/components/charts/science/util'

const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d)

/* ------------------------------------------------------------------ */
/*  Weekly orders: 3 years of history, 26-week forecast                */
/* ------------------------------------------------------------------ */

/** Monday of the current week (the atlas "today" is Sat 28 Nov 2026). */
const LAST_WEEK = utc(2026, 11, 23)
const WEEKS = 156

/** Smooth retail seasonality by day of year (multiplicative, mean ≈ 1). */
function season(ms: number) {
  const d = new Date(ms)
  const doy = (ms - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY
  const a = (2 * Math.PI * doy) / 365.25
  // winter peak, summer trough, a second harmonic for the spring bump
  let s = 1 + 0.07 * Math.cos(a - 0.15) + 0.035 * Math.cos(2 * a - 2.4)
  // Q4 ramp into Black Friday and Christmas
  const m = d.getUTCMonth()
  const day = d.getUTCDate()
  if (m === 10 && day >= 22) s *= 1.2 // Black Friday / Cyber week
  else if (m === 11 && day <= 14) s *= 1.1
  else if (m === 11 && day >= 22) s *= 0.86 // Christmas week
  else if (m === 0 && day <= 7) s *= 0.93
  return s
}

const ordersAt = (k: number) => 4200 * Math.pow(1.17, k / 52)

export const weeklyOrders: ForecastPoint[] = (() => {
  const r = rng(4107)
  const out: ForecastPoint[] = []
  const start = LAST_WEEK - (WEEKS - 1) * 7 * DAY
  for (let k = 0; k < WEEKS; k++) {
    const t = start + k * 7 * DAY
    let v = ordersAt(k) * season(t + 3 * DAY) * (1 + r.normal(0, 0.028))
    const date = iso(t)
    if (date === '2026-06-08') v *= 0.8 // carrier strike
    if (date === '2026-09-14') v *= 1.24 // influencer campaign went viral
    out.push({ date, value: Math.round(v) })
  }
  return out
})()

/** Weekly budget: plan growth of 21% a year on the same seasonal shape, for the last 52 weeks and the next 26. */
export const weeklyBudget: ForecastPoint[] = (() => {
  const out: ForecastPoint[] = []
  const start = LAST_WEEK - (WEEKS - 1) * 7 * DAY
  for (let k = WEEKS - 52; k < WEEKS + 26; k++) {
    const t = start + k * 7 * DAY
    const plan = 4200 * Math.pow(1.17, 104 / 52) * Math.pow(1.21, (k - 104) / 52) * season(t + 3 * DAY)
    out.push({ date: iso(t), value: Math.round(plan / 10) * 10 })
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Order fulfilment: 60 days, process change on day 38               */
/* ------------------------------------------------------------------ */

const FULFIL_START = utc(2026, 9, 29)
export const PROCESS_CHANGE_DAY = 38

/** Hours from order to dispatch (daily median), plus late-shipment counts out of orders shipped. */
export const fulfilment: { xmr: ControlPoint[]; p: ControlPoint[] } = (() => {
  const r = rng(3801)
  const xmr: ControlPoint[] = []
  const p: ControlPoint[] = []
  for (let d = 0; d < 60; d++) {
    const t = FULFIL_START + d * DAY
    const date = iso(t)
    const dow = new Date(t).getUTCDay()
    const after = d + 1 >= PROCESS_CHANGE_DAY
    const phase = after ? 'New pick-path routing' : 'Baseline'
    let h = after ? 19.6 + r.normal(0, 1.3) : 26.2 + r.normal(0, 1.4)
    if (dow === 1) h += after ? 0.8 : 1.4 // Monday backlog
    if (!after && d >= 16 && d <= 25) h += 2.9 // sorter belt degraded (run above CL)
    if (d === 10) h += 8.2 // regional carrier missed a collection
    if (after && (d === 50 || d === 52)) h += 3.6 // two weekend surges
    xmr.push({ label: date, value: +h.toFixed(1), phase })

    const shipped = Math.round((dow === 0 ? 240 : dow === 6 ? 290 : 430) * (1 + r.normal(0, 0.08)))
    let rate = after ? 0.046 : 0.079
    if (!after && d >= 17 && d <= 25) rate += 0.012
    if (d === 10) rate = 0.152
    if (after && d === 50) rate = 0.081
    const late = Math.max(0, Math.round(shipped * rate + r.normal(0, Math.sqrt(shipped * rate * (1 - rate)))))
    p.push({ label: date, count: late, size: shipped, phase })
  }
  return { xmr, p }
})()

/* ------------------------------------------------------------------ */
/*  24 stores, daily revenue vs plan (% deviation), one year          */
/* ------------------------------------------------------------------ */

const STORES = [
  'Stockholm', 'Göteborg', 'Malmö', 'Uppsala', 'Oslo', 'Bergen', 'Trondheim', 'København',
  'Aarhus', 'Odense', 'Helsinki', 'Tampere', 'Turku', 'Reykjavík', 'Tallinn', 'Riga',
  'Vilnius', 'Hamburg', 'Berlin', 'Amsterdam', 'Rotterdam', 'Antwerpen', 'Gdańsk', 'Kraków',
]

const H_END = utc(2026, 11, 27)
const H_DAYS = 365

export const storeDates: string[] = Array.from({ length: H_DAYS }, (_, k) => iso(H_END - (H_DAYS - 1 - k) * DAY))

export const storeVsPlan: HorizonSeries[] = STORES.map((name, si) => {
  const r = rng(9100 + si * 37)
  const bias = r.normal(0, 1.6) // store runs ahead of / behind plan on average
  const drift = r.normal(0, 3.5) // change in that gap over the year
  const vol = 1.7 + r.uniform(0, 1.8)
  let ar = 0
  const values = storeDates.map((date, k) => {
    const t = H_END - (H_DAYS - 1 - k) * DAY
    const dt = new Date(t)
    const m = dt.getUTCMonth()
    const day = dt.getUTCDate()
    const dow = dt.getUTCDay()
    ar = 0.72 * ar + r.normal(0, vol)
    let v = bias + (drift * k) / H_DAYS + ar + (dow === 6 ? 1.2 : dow === 0 ? -0.8 : 0)
    // Black Friday 2025 beat plan everywhere; the big cities most
    if (date >= '2025-11-28' && date <= '2025-11-30') v += 7 + (si < 8 ? 5 : 2)
    // Christmas weeks: Nordic stores ahead, continental slightly behind plan
    if (m === 11 && day >= 8 && day <= 23) v += si < 17 ? 3.5 : -2
    // a mild late-winter slump
    if (m === 1) v -= 2.5
    // Midsummer heatwave helped the coastal stores
    if (m === 6 && day >= 4 && day <= 20 && [2, 7, 8, 19, 22].includes(si)) v += 8
    // Bergen: three-week refurbishment at reduced trading
    if (si === 5 && date >= '2026-03-02' && date <= '2026-03-22') v -= 22
    // Rotterdam: a competitor opened next door in May
    if (si === 20 && date >= '2026-05-14') v -= 7 + Math.min(4, (k - 168) / 30)
    // Tallinn: new loyalty scheme from September
    if (si === 14 && date >= '2026-09-01') v += 6
    return +v.toFixed(2)
  })
  return { id: name.toLowerCase(), name, values }
})
