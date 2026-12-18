/* Demo datasets for the bi-f charts (cycle plot, spiral, Voronoi treemap).
   Deterministic: hand-set tables, closed forms and seeded() only. Companies and places are fictional. */
import { seeded } from '@/lib/format'
import type { CycleDatum } from '@/components/charts/bi/CyclePlot'
import type { SpiralDatum } from '@/components/charts/bi/SpiralPlot'
import type { VoronoiDatum } from '@/components/charts/bi/VoronoiTreemap'

const DAY = 86_400_000
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
/** Every ISO date from `from` to `to`, inclusive. */
const days = (from: string, to: string) => {
  const out: string[] = []
  for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += DAY) out.push(iso(t))
  return out
}
/** Standard normal from two uniforms (Box–Muller). */
const gauss = (rnd: () => number) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())

/* ------------------------------------------------------------------ */
/*  Cycle plot: Fjordvik Bysykkel trips per day                       */
/* ------------------------------------------------------------------ */

/** Average trips per day by year (the scheme grew every year except the 2020 dip). */
const BIKE_BASE: Record<number, number> = { 2019: 3150, 2020: 2650, 2021: 3080, 2022: 3560, 2023: 3890, 2024: 4180, 2025: 4420, 2026: 4760 }
/** Mid-month seasonal factors, interpolated by day. July sags: the commuters are on holiday. */
const BIKE_MONTH = [0.34, 0.37, 0.56, 0.86, 1.22, 1.46, 1.18, 1.41, 1.33, 0.96, 0.6, 0.4]
/** Mon … Sun on a working week. */
const BIKE_DOW = [1.09, 1.13, 1.13, 1.11, 1.0, 0.76, 0.68]

function seasonFactor(t: number) {
  const d = new Date(t)
  // position in months, 0 = mid-January
  const m = d.getUTCMonth() + (d.getUTCDate() - 15.5) / 30.4
  const i = Math.floor(m)
  const f = m - i
  const a = BIKE_MONTH[(i + 12) % 12]
  const b = BIKE_MONTH[(i + 13) % 12]
  return a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * f))
}

/** Trips per day on Fjordvik Bysykkel, 1 Jan 2019 – 29 Nov 2026. */
export const bikeTrips: CycleDatum[] = (() => {
  const rnd = seeded(4127)
  let rainy = false
  return days('2019-01-01', '2026-11-29').map((date) => {
    const t = Date.parse(date + 'T00:00:00Z')
    const y = +date.slice(0, 4)
    const dow = (new Date(t).getUTCDay() + 6) % 7
    const s = seasonFactor(t)
    // summer weekends are leisure days: the weekend dip fades as the season peaks
    const summer = Math.max(0, Math.min(1, (s - 0.8) / 0.6))
    const w = dow >= 5 ? BIKE_DOW[dow] + summer * 0.3 : BIKE_DOW[dow]
    // the 2020 lockdown spring
    const covid = y === 2020 && date >= '2020-03-12' && date <= '2020-05-31' ? 0.55 : 1
    // wet spells come in runs
    rainy = rnd() < (rainy ? 0.55 : 0.2)
    const rain = rainy ? 0.66 + rnd() * 0.12 : 1
    // slow growth inside the year
    const g = 1 + ((t - Date.UTC(y, 0, 1)) / (365 * DAY)) * 0.03
    return { date, value: Math.round(BIKE_BASE[y] * s * w * covid * rain * g * (1 + gauss(rnd) * 0.05)) }
  })
})()

/* ------------------------------------------------------------------ */
/*  Spiral: Fjällby daily mean temperature                            */
/* ------------------------------------------------------------------ */

/** Daily mean air temperature, °C, at the Fjällby station (inland, 310 m), 1 Jan 2015 – 17 Dec 2026. */
export const fjallbyTemperature: SpiralDatum[] = (() => {
  const rnd = seeded(9091)
  let anom = 0
  return days('2015-01-01', '2026-12-17').map((date) => {
    const t = Date.parse(date + 'T00:00:00Z')
    const y = +date.slice(0, 4)
    const doy = (t - Date.UTC(y, 0, 1)) / DAY
    // annual cycle: coldest about 20 Jan, warmest about 22 Jul; slight warming trend
    const clim = 3.1 + (y - 2015) * 0.05 - 11.4 * Math.cos(((doy - 20) / 365.25) * 2 * Math.PI)
    // weather: persistent anomalies, much larger in winter (cold highs, mild Atlantic spells)
    const winter = 0.5 + 0.5 * Math.cos(((doy - 20) / 365.25) * 2 * Math.PI)
    anom = anom * 0.82 + gauss(rnd) * (1.1 + winter * 2.3)
    return { date, value: Math.round((clim + anom) * 10) / 10 }
  })
})()

/** Visitors per day at Fjordvik Akvarium, 1 Jan 2021 – 17 Dec 2026 (closed 24–25 Dec and 1 Jan). */
export const aquariumVisitors: SpiralDatum[] = (() => {
  const rnd = seeded(5521)
  const base: Record<number, number> = { 2021: 610, 2022: 905, 2023: 980, 2024: 1040, 2025: 1105, 2026: 1160 }
  return days('2021-01-01', '2026-12-17')
    .filter((d) => !d.endsWith('-12-24') && !d.endsWith('-12-25') && !d.endsWith('-01-01'))
    .map((date) => {
      const t = Date.parse(date + 'T00:00:00Z')
      const y = +date.slice(0, 4)
      const doy = (t - Date.UTC(y, 0, 1)) / DAY
      const dow = (new Date(t).getUTCDay() + 6) % 7
      // summer peak with the cruise season, a winter-break bump (week 8) and the Christmas holidays
      let s = 0.55 + 0.95 * Math.exp(-(((doy - 200) / 38) ** 2))
      if (doy >= 49 && doy <= 56) s += 0.55
      if (doy >= 358 || doy <= 2) s += 0.45
      // Easter week (approximate, per year)
      const easter: Record<number, number> = { 2021: 94, 2022: 106, 2023: 99, 2024: 90, 2025: 109, 2026: 95 }
      if (Math.abs(doy - easter[y]) <= 3) s += 0.5
      // the 2021 reopening ramp
      const ramp = y === 2021 ? Math.min(1, 0.35 + doy / 200) : 1
      const w = dow >= 5 ? 1.55 : dow === 0 ? 0.78 : 0.9
      return { date, value: Math.max(0, Math.round(base[y] * s * w * ramp * (1 + gauss(rnd) * 0.09))) }
    })
})()

/* ------------------------------------------------------------------ */
/*  Voronoi treemap                                                   */
/* ------------------------------------------------------------------ */

const branch = (name: string, items: [string, number][]): VoronoiDatum => ({ name, children: items.map(([n, value]) => ({ name: n, value })) })

/** Where a Fjordvik household's money goes: average spending per household, 2026, NOK k a year. */
export const householdSpending: VoronoiDatum = {
  name: 'Household spending',
  children: [
    branch('Housing', [
      ['Rent & mortgage interest', 98],
      ['Electricity & heating', 19],
      ['Maintenance', 11],
      ['Furniture', 12],
      ['Municipal fees', 8],
      ['Appliances & goods', 9],
    ]),
    branch('Transport', [
      ['Car purchase', 38],
      ['Fuel & charging', 15],
      ['Car running costs', 14],
      ['Flights', 10],
      ['Public transport', 6],
      ['Tolls & ferries', 5],
    ]),
    branch('Food & drink', [
      ['Groceries', 64],
      ['Soft drinks & coffee', 8],
      ['Alcohol', 9],
    ]),
    branch('Recreation', [
      ['Package holidays', 15],
      ['Cabin & outdoors', 11],
      ['Sport & fitness', 8],
      ['Pets', 6],
      ['Streaming & media', 5],
      ['Concerts & books', 5],
    ]),
    branch('Eating out', [
      ['Restaurants & cafés', 22],
      ['Hotels', 7],
    ]),
    branch('Clothing', [
      ['Clothing', 18],
      ['Footwear', 6],
    ]),
    branch('Health', [
      ['Dental', 7],
      ['Medicines', 5],
      ['Health services', 4],
    ]),
    branch('Other', [
      ['Insurance', 15],
      ['Personal care', 9],
      ['Mobile & broadband', 9],
      ['Kindergarten & school', 8],
    ]),
  ],
}

/** Fjordvik Sjømat export revenue FY2026, NOK M, by species and product form. */
export const seafoodExports: VoronoiDatum = {
  name: 'Fjordvik Sjømat exports',
  children: [
    branch('Salmon', [
      ['Fresh whole', 2840],
      ['Fresh fillets', 910],
      ['Frozen fillets', 380],
      ['Frozen whole', 240],
      ['Smoked', 170],
    ]),
    branch('Whitefish', [
      ['Klippfisk', 410],
      ['Fresh cod', 350],
      ['Frozen cod', 300],
      ['Stockfish', 140],
      ['Saithe', 120],
      ['Haddock', 110],
    ]),
    branch('Pelagic', [
      ['Mackerel, frozen', 520],
      ['Herring, frozen', 260],
      ['Herring fillets', 190],
      ['Mackerel fillets', 90],
    ]),
    branch('Trout', [
      ['Fresh trout', 210],
      ['Frozen trout', 95],
    ]),
    branch('Shellfish', [
      ['King crab', 150],
      ['Snow crab', 105],
      ['Shrimp', 80],
    ]),
  ],
}
