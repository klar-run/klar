/*
 * Demo datasets for the science-f charts. Deterministic (seeded) and fictional, shaped like the real
 * thing: annual mean temperatures at three Nordic stations since the 1860s, two meta-analyses (one
 * with small-study effects, one without) and two vector fields, the 10 m wind around a North Sea low
 * on a model grid and the mountain hare–lynx predator–prey system.
 */
import type { StripeDatum } from '@/components/charts/science/ClimateStripes'
import type { FunnelStudy } from '@/components/charts/science/FunnelPlot'
import type { FieldFn, GridField } from '@/components/charts/science/VectorField'
import { rng } from '@/components/charts/science/util'

/* ------------------------------------------------------------------ */
/*  Climate stripes: three stations, 1866–2025                         */
/* ------------------------------------------------------------------ */

/** The long-run signal shared by the stations: cool 19th century, an early-20th-century rise, a mid-century pause, then fast warming. */
function signal(year: number) {
  if (year < 1900) return -0.42 + (year - 1866) * 0.001
  if (year < 1940) return -0.38 + ((year - 1900) / 40) * 0.5
  if (year < 1965) return 0.12 - ((year - 1940) / 25) * 0.2
  if (year < 1985) return -0.08 + ((year - 1965) / 20) * 0.06
  return -0.02 + (year - 1985) * 0.04
}

function station(seed: number, base: number, amp: number, noise: number): StripeDatum[] {
  const r = rng(seed)
  const out: StripeDatum[] = []
  let ar = 0
  for (let y = 1866; y <= 2025; y++) {
    ar = 0.12 * ar + r.normal(0, noise)
    // volcanic summers that never came: 1884 (Krakatoa), 1913, 1992 (Pinatubo)
    const volcanic = y === 1884 || y === 1885 ? -0.55 : y === 1992 || y === 1993 ? -0.4 : 0
    // recent records
    const record = y === 2014 ? 0.6 : y === 2020 ? 0.7 : y === 2024 ? 0.35 : y === 1987 ? -0.9 : y === 1942 ? -1.1 : y === 1867 ? -0.6 : 0
    out.push({ year: y, value: +(base + amp * signal(y) + ar + volcanic + record).toFixed(2) })
  }
  return out
}

/** Fjordvik coastal station: annual mean air temperature, °C. */
export const fjordvikTemps = station(1871, 7.1, 1.1, 0.5)
/** Skarvøy lighthouse, an Atlantic outpost: smaller swings. */
export const skarvoyTemps = station(2025, 6.4, 1.0, 0.38)
/** Ljungdal, inland valley: cold winters, large year-to-year swings. */
export const ljungdalTemps = station(1961, 1.9, 1.55, 0.78)

export const stripeStations = [
  { id: 'fjordvik', label: 'Fjordvik', note: 'coast', data: fjordvikTemps },
  { id: 'skarvoy', label: 'Skarvøy', note: 'lighthouse', data: skarvoyTemps },
  { id: 'ljungdal', label: 'Ljungdal', note: 'inland', data: ljungdalTemps },
]

/* ------------------------------------------------------------------ */
/*  Funnel plots                                                       */
/* ------------------------------------------------------------------ */

const AUTHORS = [
  'Lindqvist', 'Haugen', 'Nieminen', 'Sigurðsson', 'Berg', 'Johansson', 'Dahl', 'Virtanen', 'Eriksen', 'Holm',
  'Magnusson', 'Korhonen', 'Lund', 'Strand', 'Nyberg', 'Aaltonen', 'Bakke', 'Sandvik', 'Hedlund', 'Jónsdóttir',
  'Mikkelsen', 'Larsen', 'Halvorsen', 'Söderberg', 'Rasmussen', 'Kallio', 'Solberg', 'Engström', 'Thorsen', 'Ødegaard',
  'Vik', 'Hämäläinen', 'Åberg', 'Nilsen', 'Gunnarsson', 'Lehtonen', 'Brekke', 'Sundqvist', 'Kristiansen', 'Mäkelä',
]
const CITIES = ['Bergen', 'Uppsala', 'Tampere', 'Reykjavík', 'Aarhus', 'Umeå', 'Trondheim', 'Oulu', 'Odense', 'Lund', 'Tromsø', 'Turku', 'Malmö', 'Stavanger', 'Aalborg', 'Linköping']

/**
 * School-based mindfulness programmes and anxiety at follow-up (standardised mean difference,
 * positive = less anxiety). True effect ≈ 0.18 with modest heterogeneity; small trials with null or
 * negative results mostly went unpublished, so the small-study side of the funnel is thin.
 */
export const mindfulnessTrials: FunnelStudy[] = (() => {
  const r = rng(4417)
  const out: FunnelStudy[] = []
  // trial sizes spread from small pilots to large cluster trials; each slot keeps the first result that got published
  for (let a = 0; a < 30; a++) {
    const n = Math.round(Math.exp(Math.log(12) + (a / 29) * (Math.log(240) - Math.log(12)) + r.normal(0, 0.12)))
    for (let tries = 0; tries < 60; tries++) {
      const theta = 0.16 + r.normal(0, 0.06)
      const se = Math.sqrt(2 / n + (theta * theta) / (4 * n))
      const d = theta + r.normal(0, se)
      const published = d / se > 1.96 || (n > 120 && r.uniform() < 0.85) || r.uniform() < 0.06
      if (!published) continue
      const year = 2009 + Math.floor(r.uniform(0, 16))
      out.push({ label: `${AUTHORS[a % AUTHORS.length]} ${year}`, detail: `${year} · ${CITIES[(a * 7) % CITIES.length]}`, n: 2 * n, estimate: +d.toFixed(3), se: +se.toFixed(4) })
      break
    }
  }
  return out.sort((p, q) => (p.se ?? 0) - (q.se ?? 0))
})()

/**
 * Vitamin D supplementation and acute respiratory infection (odds ratio, < 1 favours vitamin D).
 * Published regardless of outcome: the funnel is symmetric.
 */
export const vitaminDTrials: FunnelStudy[] = (() => {
  const r = rng(7020)
  const out: FunnelStudy[] = []
  for (let k = 0; k < 30; k++) {
    const events = Math.round(Math.exp(r.uniform(Math.log(10), Math.log(900))))
    const lt = Math.log(0.88) + r.normal(0, 0.05)
    const se = Math.sqrt(4 / events)
    const y = lt + r.normal(0, se)
    const year = 2006 + Math.floor(r.uniform(0, 19))
    out.push({
      label: `${AUTHORS[(k * 3 + 5) % AUTHORS.length]} ${year}`,
      detail: `${year} · ${CITIES[(k * 5 + 2) % CITIES.length]} · ${events} events`,
      n: Math.round(events * r.uniform(2.6, 5.2)),
      estimate: +Math.exp(y).toFixed(3),
      lo: +Math.exp(y - 1.959964 * se).toFixed(3),
      hi: +Math.exp(y + 1.959964 * se).toFixed(3),
    })
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Vector fields                                                      */
/* ------------------------------------------------------------------ */

/**
 * 10 m wind around a deepening low over the Skagerrak on a 25 km model grid (m/s), x and y in km
 * from the Fjordvik buoy. A Rankine-like vortex turning anticlockwise with 22° inflow, a westerly
 * background flow and a weaker high to the south-east; the grid has no data over the high ground in
 * the north-east corner.
 */
export const skagerrakWind: GridField = (() => {
  const xs: number[] = []
  const ys: number[] = []
  for (let x = -400; x <= 400; x += 25) xs.push(x)
  for (let y = -250; y <= 250; y += 25) ys.push(y)
  const lowX = 40
  const lowY = 30
  const R = 120
  const vmax = 21
  const inflow = Math.tan((22 * Math.PI) / 180)
  const r = rng(52)
  const u: (number | null)[][] = []
  const v: (number | null)[][] = []
  for (const y of ys) {
    const ur: (number | null)[] = []
    const vr: (number | null)[] = []
    for (const x of xs) {
      if (x > 300 && y > 170) {
        ur.push(null)
        vr.push(null)
        continue
      }
      const dx = x - lowX
      const dy = y - lowY
      const d = Math.hypot(dx, dy) || 1
      const vt = d < R ? (vmax * d) / R : vmax * Math.pow(R / d, 0.62)
      // anticlockwise tangent (-dy, dx), inward radial (-dx, -dy)
      let uu = vt * ((-dy / d) - inflow * (dx / d))
      let vv = vt * ((dx / d) - inflow * (dy / d))
      // high to the south-east: clockwise, outflow
      const hx = x - 300
      const hy = y + 220
      const hd = Math.hypot(hx, hy) || 1
      const ht = 7 * Math.exp(-((hd - 110) ** 2) / (2 * 110 * 110))
      uu += ht * (hy / hd + 0.2 * (hx / hd))
      vv += ht * (-hx / hd + 0.2 * (hy / hd))
      // westerly background, a little stronger to the south
      uu += 5.5 - y * 0.004
      vv += 1.2
      ur.push(+(uu + r.normal(0, 0.35)).toFixed(2))
      vr.push(+(vv + r.normal(0, 0.35)).toFixed(2))
    }
    u.push(ur)
    v.push(vr)
  }
  return { x: xs, y: ys, u, v }
})()

/**
 * Lotka–Volterra predator–prey model for mountain hare (x, thousands) and lynx (y, hundreds):
 * dx/dt = αx − βxy, dy/dt = δxy − γy with α = 0.55, β = 0.028, γ = 0.84, δ = 0.026 per year.
 * Fixed points: extinction (0, 0), a saddle, and coexistence (γ/δ, α/β) ≈ (32.3, 19.6), a centre.
 */
export const LV = { alpha: 0.55, beta: 0.028, gamma: 0.84, delta: 0.026 }
export const hareLynx: FieldFn = (x, y) => [LV.alpha * x - LV.beta * x * y, LV.delta * x * y - LV.gamma * y]
