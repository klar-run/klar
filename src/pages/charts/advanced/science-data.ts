/*
 * Demo datasets for the science collection. All deterministic (seeded) and shaped
 * to look like the real thing: PVT reaction times, adult blood pressure, leaf
 * economics, a three-arm survival trial, a pneumonia meta-analysis, a Gaia-like
 * colour–magnitude diagram, a rotor run-up recording and stainless steel heats.
 */
import type { ForestStudy, ParallelRow, RaincloudGroup, RegressionPoint, SpectrogramData, SurvivalArm } from '@/components/charts/science'
import { computeSpectrogram } from '@/components/charts/science'
import { rng } from '@/components/charts/science/util'

const r1 = (v: number) => Math.round(v * 10) / 10

/* ------------------------------------------------------------------ */
/*  Raincloud: psychomotor vigilance, mean RT per participant          */
/* ------------------------------------------------------------------ */

export const pvtGroups: RaincloudGroup[] = (() => {
  const conds = [
    { label: '9 h in bed', note: 'control', median: 258, s: 0.075, lapse: 0.02, n: 42 },
    { label: '7 h in bed', note: 'mild', median: 273, s: 0.09, lapse: 0.05, n: 44 },
    { label: '5 h in bed', note: 'moderate', median: 301, s: 0.115, lapse: 0.12, n: 41 },
    { label: '3 h in bed', note: 'severe', median: 342, s: 0.15, lapse: 0.22, n: 43 },
  ]
  return conds.map((c, i) => {
    const R = rng(1201 + i * 17)
    const values = Array.from({ length: c.n }, () => {
      let v = R.lognormal(Math.log(c.median), c.s)
      if (R.uniform() < c.lapse) v += R.exponential(1 / 70)
      return r1(Math.min(640, v))
    })
    return { label: c.label, note: c.note, values }
  })
})()

/* ------------------------------------------------------------------ */
/*  Histogram: systolic blood pressure, mean of three readings         */
/* ------------------------------------------------------------------ */

export const systolic: number[] = (() => {
  const R = rng(4242)
  return Array.from({ length: 3200 }, () => {
    const hyper = R.uniform() < 0.19
    const v = hyper ? R.normal(147, 14) : R.normal(119.5, 11.5)
    return r1(Math.max(84, Math.min(208, v)))
  })
})()

/* ------------------------------------------------------------------ */
/*  Regression: leaf nitrogen vs light-saturated photosynthesis        */
/* ------------------------------------------------------------------ */

export const leafGroups = [
  { id: 'trop', label: 'Tropical', color: 'var(--accent)' },
  { id: 'temp', label: 'Temperate', color: 'var(--teal)' },
  { id: 'bor', label: 'Boreal', color: 'var(--orange)' },
]

export const leafPoints: RegressionPoint[] = (() => {
  const R = rng(880)
  const spec = [
    { id: 'trop', code: 'TR', n: 46, mu: 2.45, s: 0.48, off: 0.9 },
    { id: 'temp', code: 'TE', n: 52, mu: 1.98, s: 0.42, off: 0 },
    { id: 'bor', code: 'BO', n: 34, mu: 1.38, s: 0.3, off: -0.7 },
  ]
  return spec.flatMap((g) =>
    Array.from({ length: g.n }, (_, i) => {
      const x = Math.max(0.6, R.normal(g.mu, g.s))
      const y = Math.max(2.2, 1.6 + 5.3 * x + g.off + R.normal(0, 2.4))
      return { x: Math.round(x * 100) / 100, y: r1(y), group: g.id, label: `${g.code}-${String(100 + i * 7).padStart(3, '0')}` }
    }),
  )
})()

/* ------------------------------------------------------------------ */
/*  Kaplan–Meier: phase III, overall survival, three arms              */
/* ------------------------------------------------------------------ */

export const survivalArms: SurvivalArm[] = (() => {
  const arms = [
    { id: 'soc', label: 'Standard care', short: 'SoC', median: 13.4, color: 'var(--fg-3)' },
    { id: 'low', label: 'Velatinib 10 mg', short: '10 mg', median: 17.6, color: 'var(--teal)' },
    { id: 'high', label: 'Velatinib 20 mg', short: '20 mg', median: 23.8, color: 'var(--accent)' },
  ]
  const k = 1.25
  return arms.map((a, i) => {
    const R = rng(3100 + i * 101)
    const lambda = a.median / Math.pow(Math.LN2, 1 / k)
    const subjects = Array.from({ length: 168 }, () => {
      const t = R.weibull(k, lambda)
      const entry = R.uniform(0, 20) // accrual months
      const admin = 50 - entry // data cut-off at month 50
      const drop = R.exponential(0.011)
      const c = Math.min(admin, drop)
      return t <= c ? { time: r1(Math.max(0.2, t)), event: true } : { time: r1(Math.max(0.2, c)), event: false }
    })
    return { id: a.id, label: a.label, short: a.short, color: a.color, subjects }
  })
})()

/* ------------------------------------------------------------------ */
/*  Forest plot: corticosteroids in severe CAP, 30-day mortality (RR)  */
/* ------------------------------------------------------------------ */

const trials: [string, number, number, number, number, number][] = [
  // name, year, events T, n T, events C, n C
  ['Halvorsen', 2011, 12, 151, 17, 153],
  ['Okafor', 2013, 8, 97, 17, 99],
  ['PRISM-CAP', 2015, 47, 392, 61, 393],
  ['Lindqvist', 2016, 3, 40, 10, 41],
  ['Morales', 2017, 23, 203, 21, 199],
  ['Tanaka', 2018, 13, 120, 28, 118],
  ['Dubois', 2020, 71, 400, 69, 395],
  ['Nair', 2021, 8, 58, 5, 60],
  ['SOLACE', 2023, 22, 400, 49, 395],
]

export const capTrials: ForestStudy[] = trials.map(([name, year, a, n1, c, n2]) => {
  const rr = a / n1 / (c / n2)
  const se = Math.sqrt(1 / a - 1 / n1 + 1 / c - 1 / n2)
  return {
    label: `${name} ${year}`,
    detail: `${a}/${n1} vs ${c}/${n2}`,
    n: n1 + n2,
    estimate: rr,
    lo: Math.exp(Math.log(rr) - 1.959964 * se),
    hi: Math.exp(Math.log(rr) + 1.959964 * se),
  }
})

/* ------------------------------------------------------------------ */
/*  Hexbin: colour–magnitude diagram of ~8,000 nearby stars            */
/* ------------------------------------------------------------------ */

const msTrack: [number, number][] = [
  [-0.1, 0.6], [0.15, 2.0], [0.35, 3.0], [0.6, 4.2], [0.82, 5.0], [1.05, 5.9], [1.3, 7.0], [1.7, 8.6], [2.1, 10.0], [2.6, 11.8], [3.1, 13.4], [3.5, 14.6],
]
const interp = (tr: [number, number][], c: number) => {
  for (let i = 1; i < tr.length; i++)
    if (c <= tr[i][0]) {
      const [x0, y0] = tr[i - 1]
      const [x1, y1] = tr[i]
      return y0 + ((c - x0) / (x1 - x0)) * (y1 - y0)
    }
  return tr[tr.length - 1][1]
}

export const cmdStars: [number, number][] = (() => {
  const R = rng(77)
  const out: [number, number][] = []
  for (let i = 0; i < 8200; i++) {
    const u = R.uniform()
    if (u < 0.8) {
      // main sequence, more cool dwarfs than hot stars
      const c = -0.05 + 3.45 * Math.pow(R.uniform(), 0.72)
      const binary = R.uniform() < 0.16 ? -0.6 : 0
      out.push([c + R.normal(0, 0.045), interp(msTrack, c) + binary + R.normal(0, 0.3)])
    } else if (u < 0.86) {
      // red clump
      out.push([R.normal(1.22, 0.07), R.normal(0.45, 0.22)])
    } else if (u < 0.93) {
      // subgiants → red giant branch
      const s = R.uniform()
      const c = 0.95 + s * 0.85
      const m = 3.6 - s * 5.2 + (s < 0.18 ? s * 6 : 0)
      out.push([c + R.normal(0, 0.05), m + R.normal(0, 0.35)])
    } else if (u < 0.985) {
      // white dwarfs
      const c = -0.35 + R.uniform() * 1.3
      out.push([c + R.normal(0, 0.04), 11.6 + 3.1 * c + R.normal(0, 0.28)])
    } else {
      // field scatter
      out.push([R.uniform(-0.2, 3.4), R.uniform(-1.5, 15.5)])
    }
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Spectrogram: rotor run-up recorded by an accelerometer             */
/* ------------------------------------------------------------------ */

export const ROTOR_FS = 16000
let rotorCache: SpectrogramData | null = null

/** 6 s at 16 kHz: idle, exponential run-up, steady state; 6 harmonics, mains hum,
 *  a housing resonance near 3.2 kHz, two impacts and pink-ish background noise. */
export function rotorSpectrogram(): SpectrogramData {
  if (rotorCache) return rotorCache
  const fs = ROTOR_FS
  const N = fs * 6
  const R = rng(5150)
  const sig = new Float32Array(N)
  let phase = 0
  let y1 = 0
  let y2 = 0
  let pink = 0
  const w = (2 * Math.PI * 3200) / fs
  const rr = 0.9965
  for (let n = 0; n < N; n++) {
    const t = n / fs
    const f0 = t < 0.6 ? 140 : t < 4.2 ? 140 * Math.pow(1150 / 140, (t - 0.6) / 3.6) : 1150 + 6 * Math.sin(2 * Math.PI * 0.9 * t)
    phase += (2 * Math.PI * f0) / fs
    const amp = 0.55 + 0.45 * Math.min(1, t / 4.2)
    let s = 0
    for (let h = 1; h <= 6; h++) s += (amp / Math.pow(h, 1.15)) * Math.sin(h * phase + h * 0.7)
    s += 0.12 * Math.sin(2 * Math.PI * 50 * t) + 0.05 * Math.sin(2 * Math.PI * 150 * t)
    // housing resonance: resonator driven by noise, louder at high speed
    const x = R.normal(0, 0.018 + 0.03 * Math.min(1, t / 4.2))
    const y = 2 * rr * Math.cos(w) * y1 - rr * rr * y2 + x
    y2 = y1
    y1 = y
    s += y * 0.12
    // impacts
    for (const ti of [2.35, 5.1]) {
      const dt = t - ti
      if (dt >= 0 && dt < 0.03) s += R.normal(0, 1.1) * Math.exp(-dt / 0.006)
    }
    pink = 0.97 * pink + R.normal(0, 0.01)
    sig[n] = s + pink * 0.3 + R.normal(0, 0.0025)
  }
  rotorCache = computeSpectrogram(sig, fs, { size: 1024, hop: 192, average: 3 })
  return rotorCache
}

/* ------------------------------------------------------------------ */
/*  Parallel coordinates: stainless steel heats                         */
/* ------------------------------------------------------------------ */

export const alloyClasses = [
  { id: 'aus', label: 'Austenitic', color: 'var(--accent)' },
  { id: 'fer', label: 'Ferritic', color: 'var(--orange)' },
  { id: 'dup', label: 'Duplex', color: 'var(--teal)' },
]

export const alloyRows: ParallelRow[] = (() => {
  const R = rng(9090)
  const spec = [
    { id: 'aus', n: 72, cr: [18.2, 0.8], ni: [10.4, 1.6], mo: [1.4, 1.0], nn: [0.06, 0.025], ys: [265, 28], hv: [172, 14], el: [52, 5] },
    { id: 'fer', n: 40, cr: [15.2, 1.6], ni: [0.45, 0.2], mo: [0.5, 0.35], nn: [0.025, 0.01], ys: [310, 30], hv: [178, 15], el: [25, 3] },
    { id: 'dup', n: 40, cr: [23.4, 1.1], ni: [5.6, 0.8], mo: [3.1, 0.4], nn: [0.2, 0.05], ys: [520, 38], hv: [268, 16], el: [30, 3] },
  ] as const
  let heat = 1040
  return spec.flatMap((g) =>
    Array.from({ length: g.n }, () => {
      const cr = R.normal(...g.cr)
      const mo = Math.max(0, R.normal(...g.mo))
      const nn = Math.max(0.01, R.normal(...g.nn))
      const ys = R.normal(...g.ys) + (cr - g.cr[0]) * 6
      const el = R.normal(...g.el) - (ys - g.ys[0]) * 0.03
      return {
        heat: `Heat H-${heat++}`,
        cls: g.id,
        cr: Math.round(cr * 100) / 100,
        ni: Math.round(Math.max(0.1, R.normal(...g.ni)) * 100) / 100,
        mo: Math.round(mo * 100) / 100,
        pren: r1(cr + 3.3 * mo + 16 * nn),
        ys: Math.round(ys),
        hv: Math.round(R.normal(...g.hv) + (ys - g.ys[0]) * 0.15),
        el: r1(el),
      }
    }),
  )
})()
