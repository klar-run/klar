import { seeded } from '@/lib/format'
import type { BarRaceGroup, BarRaceItem, CircularBarDatum, CircularBarGroup, ConnectedSeries, VennOverlap, VennSet } from '@/components/charts/basic/set-d'

/* ------------------------------------------------------------------ */
/*  Connected scatter: growth against margin, quarter by quarter      */
/* ------------------------------------------------------------------ */

const quarters: string[] = []
for (let y = 21; y <= 26; y++) for (let q = 1; q <= 4; q++) quarters.push(`Q${q} ’${y}`)

/** Smooth path between waypoints (one per year, Q1) with a little quarterly noise. */
function path(seed: number, growth: number[], margin: number[], noise = 0.6) {
  const rnd = seeded(seed)
  return quarters.map((label, i) => {
    const u = i / 4
    const k = Math.min(growth.length - 2, Math.floor(u))
    const t = u - k
    const e = t * t * (3 - 2 * t)
    const g = growth[k] + (growth[k + 1] - growth[k]) * e
    const m = margin[k] + (margin[k + 1] - margin[k]) * e
    return { label, x: +(g + (rnd() - 0.5) * noise * 2).toFixed(1), y: +(m + (rnd() - 0.5) * noise).toFixed(1) }
  })
}

export const growthMargin: ConnectedSeries[] = [
  {
    id: 'marketplace',
    label: 'Marketplace',
    //            ’21  ’22  ’23  ’24  ’25  ’26  (Q4 ’26)
    points: path(7, [58, 46, 24, 12, 17, 25, 29], [-12, -8, 0, 7, 12, 15, 17]),
  },
  {
    id: 'payments',
    label: 'Payments',
    points: path(19, [96, 78, 50, 36, 40, 46, 51], [-40, -31, -18, -8, -2, 3, 7], 0.9),
  },
]

/* ------------------------------------------------------------------ */
/*  Bar chart race: venture funding raised by Nordic & Baltic hubs    */
/* ------------------------------------------------------------------ */

export const raceYears = Array.from({ length: 12 }, (_, i) => String(2015 + i))

export const raceCountries: BarRaceGroup[] = [
  { id: 'se', label: 'Sweden' },
  { id: 'fi', label: 'Finland' },
  { id: 'dk', label: 'Denmark' },
  { id: 'no', label: 'Norway' },
  { id: 'ee', label: 'Estonia' },
  { id: 'is', label: 'Iceland' },
]

/* city, country, € m raised in 2015, yearly growth, the year it took off, and the size of the 2021 boom */
const hubs: [string, string, number, number, number, number][] = [
  ['Stockholm', 'se', 560, 0.05, 2015, 1.35],
  ['Helsinki', 'fi', 180, 0.19, 2017, 1.9],
  ['Copenhagen', 'dk', 250, 0.15, 2018, 1.6],
  ['Oslo', 'no', 110, 0.22, 2019, 2.2],
  ['Tallinn', 'ee', 90, 0.24, 2016, 2.3],
  ['Gothenburg', 'se', 120, 0.11, 2018, 1.4],
  ['Espoo', 'fi', 80, 0.15, 2020, 1.6],
  ['Malmö', 'se', 70, 0.13, 2017, 1.5],
  ['Aarhus', 'dk', 55, 0.17, 2019, 1.6],
  ['Bergen', 'no', 40, 0.18, 2021, 1.8],
  ['Tartu', 'ee', 20, 0.3, 2018, 2.1],
  ['Reykjavík', 'is', 45, 0.12, 2016, 1.4],
  ['Trondheim', 'no', 35, 0.19, 2020, 1.7],
  ['Lund', 'se', 50, 0.1, 2016, 1.3],
  ['Tampere', 'fi', 30, 0.2, 2019, 1.7],
  ['Uppsala', 'se', 38, 0.12, 2018, 1.4],
]

export const raceHubs: BarRaceItem[] = hubs.map(([label, group, base, growth, takeoff, boom], h) => {
  const rnd = seeded(101 + h * 7)
  let cum = 0
  const values = raceYears.map((y) => {
    const yr = +y
    const age = yr - 2015
    const lift = yr >= takeoff ? 1 + 0.35 * Math.min(3, yr - takeoff + 1) : 1
    const cycle = yr === 2021 ? boom : yr === 2022 ? 1 + (boom - 1) * 0.45 : yr === 2023 ? 0.72 : yr === 2024 ? 0.84 : 1
    const year = base * (1 + growth) ** age * lift * cycle * (0.85 + rnd() * 0.3)
    cum += year
    return Math.round(cum)
  })
  return { id: label.toLowerCase(), label, group, values }
})

/* ------------------------------------------------------------------ */
/*  Venn: how Fjordvik customers reach us                             */
/* ------------------------------------------------------------------ */

export const channelSets: VennSet[] = [
  { id: 'app', label: 'App users', size: 61_500 },
  { id: 'news', label: 'Newsletter', size: 48_200 },
  { id: 'club', label: 'Loyalty club', size: 29_800 },
]

export const channelOverlaps: VennOverlap[] = [
  { sets: ['app', 'news'], size: 18_400 },
  { sets: ['news', 'club'], size: 12_100 },
  { sets: ['app', 'club'], size: 15_600 },
  { sets: ['app', 'news', 'club'], size: 7_900 },
]

/* ------------------------------------------------------------------ */
/*  Circular bar: support tickets resolved per agent, Q4 2026         */
/* ------------------------------------------------------------------ */

export const supportTeams: CircularBarGroup[] = [
  { id: 'osl', label: 'Oslo' },
  { id: 'sto', label: 'Stockholm' },
  { id: 'hel', label: 'Helsinki' },
  { id: 'cph', label: 'Copenhagen' },
]

const agents: Record<string, string[]> = {
  osl: ['Ingrid H.', 'Magnus B.', 'Sigrid L.', 'Henrik D.', 'Kari N.', 'Eirik S.', 'Solveig A.', 'Torstein M.', 'Marit F.', 'Anders V.'],
  sto: ['Elsa B.', 'Oskar L.', 'Freja N.', 'Linnea S.', 'Axel J.', 'Maja K.', 'Viktor E.', 'Ebba H.', 'Nils W.'],
  hel: ['Aino K.', 'Eero V.', 'Helmi L.', 'Juho M.', 'Saara P.', 'Onni R.', 'Venla H.', 'Lauri T.'],
  cph: ['Ida M.', 'Mads J.', 'Clara S.', 'Rasmus P.', 'Nanna K.', 'Emil T.', 'Astrid L.', 'Frederik B.', 'Signe H.'],
}
const teamLevel: Record<string, number> = { osl: 410, sto: 450, hel: 380, cph: 430 }

export const ticketsByAgent: CircularBarDatum[] = Object.entries(agents).flatMap(([team, names], t) => {
  const rnd = seeded(300 + t * 13)
  return names.map((label, i) => {
    /* a couple of seniors well ahead, a new starter or two well behind */
    const tenure = i === 0 ? 1.42 : i === 1 ? 1.25 : i === names.length - 1 ? 0.52 : 1
    return { label, group: team, value: Math.round(teamLevel[team] * tenure * (0.78 + rnd() * 0.44)) }
  })
})
