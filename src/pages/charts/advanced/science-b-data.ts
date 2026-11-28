/*
 * Demo datasets for the Q–Q plot, Bland–Altman and dose–response specimens. All deterministic
 * (seeded) and shaped like the real thing: ex-Gaussian choice reaction times, a point-of-care HbA1c
 * analyser against laboratory HPLC, and a kinase inhibitor panel in a 10-point 1:3 dilution series.
 */
import type { BlandAltmanPair } from '@/components/charts/science/BlandAltman'
import type { DoseCompound } from '@/components/charts/science/DoseResponse'
import type { QQGroup } from '@/components/charts/science/QQPlot'
import { rng } from '@/components/charts/science/util'

const r1 = (v: number) => Math.round(v * 10) / 10

/* ------------------------------------------------------------------ */
/*  Q–Q: choice reaction time per trial (ex-Gaussian, right-skewed)    */
/* ------------------------------------------------------------------ */

export const rtGroups: QQGroup[] = [
  { id: 'rested', label: 'Rested', mu: 318, sigma: 30, tau: 48, n: 84, seed: 7101 },
  { id: 'caffeine', label: 'Caffeine 200 mg', mu: 336, sigma: 33, tau: 62, n: 84, seed: 7202 },
  { id: 'restricted', label: '4 h sleep', mu: 372, sigma: 38, tau: 118, n: 84, seed: 7303 },
].map((g) => {
  const R = rng(g.seed)
  return { id: g.id, label: g.label, values: Array.from({ length: g.n }, () => r1(Math.max(180, R.normal(g.mu, g.sigma) + R.exponential(1 / g.tau)))) }
})

/* ------------------------------------------------------------------ */
/*  Bland–Altman: POC HbA1c vs laboratory HPLC (IFCC, mmol/mol)        */
/* ------------------------------------------------------------------ */

export const hba1cPairs: BlandAltmanPair[] = (() => {
  const R = rng(5150)
  const out: BlandAltmanPair[] = []
  for (let i = 0; i < 120; i++) {
    const lab = Math.min(118, Math.max(30, R.lognormal(Math.log(54), 0.27)))
    let poc = 0.4 + 1.028 * lab + R.normal(0, 1.1 + 0.022 * lab)
    // three handling errors: an under-filled cartridge, a haemolysed sample, a transcription slip
    if (i === 17) poc = lab - 8.6
    if (i === 64) poc = lab + 9.8
    if (i === 103) poc = lab + 8.1
    out.push({ id: `PT-${String(i + 1).padStart(3, '0')}`, a: r1(poc), b: r1(lab) })
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Dose–response: kinase inhibitor panel, % activity vs DMSO          */
/* ------------------------------------------------------------------ */

const DILUTION = Array.from({ length: 10 }, (_, i) => +(10000 / 3 ** i).toPrecision(4))

const panel = [
  { id: 'kl2041', label: 'KL-2041', ic50: 14, hill: -1.18, top: 100, bottom: 3, seed: 31 },
  { id: 'kl2187', label: 'KL-2187', ic50: 165, hill: -0.86, top: 99, bottom: 19, seed: 32 },
  { id: 'kl2203', label: 'KL-2203', ic50: 1850, hill: -1.65, top: 101, bottom: 6, seed: 33 },
  { id: 'stauro', label: 'Staurosporine (ref.)', ic50: 2.9, hill: -1.04, top: 100, bottom: 1, seed: 34 },
]

export const kinasePanel: DoseCompound[] = panel.map((c) => {
  const R = rng(9000 + c.seed)
  const y = (x: number) => (x <= 0 ? c.top : c.bottom + (c.top - c.bottom) / (1 + (x / c.ic50) ** -c.hill))
  const points = [0, ...DILUTION].flatMap((conc) =>
    [0, 1, 2].map(() => {
      const m = y(conc)
      return { conc, response: r1(m + R.normal(0, 2.6 + 0.035 * m)) }
    }),
  )
  return { id: c.id, label: c.label, points }
})
