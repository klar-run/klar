/**
 * Survival analysis, meta-analysis and the STFT against published results.
 * Each reference was also recomputed independently from the closed-form definitions.
 */
import { describe, expect, it } from 'vitest'
import { kaplanMeier, logRank, type SurvivalSubject } from '@/components/charts/science/KaplanMeier'
import { metaAnalysis, type ForestStudy } from '@/components/charts/science/ForestPlot'
import { computeSpectrogram } from '@/components/charts/science/Spectrogram'

/*
 * Freireich et al. (1963), 6-mercaptopurine vs placebo in acute leukaemia: weeks in remission,
 * 21 patients per arm. The standard teaching dataset (Cox & Oakes 1984, table 1.1; Kleinbaum &
 * Klein, "Survival Analysis", ch. 1–2; R: survival::gehan / MASS::gehan).
 */
const s = (time: number, event = true): SurvivalSubject => ({ time, event })
const SIX_MP = [s(6), s(6), s(6), s(6, false), s(7), s(9, false), s(10), s(10, false), s(11, false), s(13), s(16), s(17, false), s(19, false), s(20, false), s(22), s(23), s(25, false), s(32, false), s(32, false), s(34, false), s(35, false)]
const PLACEBO = [1, 1, 2, 2, 3, 4, 4, 5, 5, 8, 8, 8, 8, 11, 11, 12, 12, 15, 17, 22, 23].map((t) => s(t))

describe('Kaplan–Meier (Freireich 6-MP trial)', () => {
  const km = kaplanMeier(SIX_MP)

  it('survival steps match Kleinbaum & Klein table 2.2', () => {
    // t: 6 → 0.8571, 7 → 0.8067, 10 → 0.7529, 13 → 0.6902, 16 → 0.6275, 22 → 0.5378, 23 → 0.4482
    const want: [number, number][] = [[0, 1], [6, 0.8571], [7, 0.8067], [10, 0.7529], [13, 0.6902], [16, 0.6275], [22, 0.5378], [23, 0.4482]]
    expect(km.steps.map((p) => p.t)).toEqual(want.map((w) => w[0]))
    km.steps.forEach((p, i) => expect(p.s).toBeCloseTo(want[i][1], 4))
  })

  it('log(−log) 95% limits match SAS PROC LIFETEST / R survfit(conf.type = "log-log")', () => {
    // Greenwood variance with the complementary log-log transform.
    const want: Record<number, [number, number]> = { 6: [0.6197, 0.9516], 7: [0.5631, 0.9228], 10: [0.5032, 0.8894], 13: [0.4316, 0.8491], 16: [0.3675, 0.8049], 22: [0.2678, 0.7468], 23: [0.1881, 0.6801] }
    for (const p of km.steps.slice(1)) {
      expect(p.lo).toBeCloseTo(want[p.t][0], 3)
      expect(p.hi).toBeCloseTo(want[p.t][1], 3)
    }
  })

  it('counts, median and censoring marks', () => {
    expect(km.n).toBe(21)
    expect(km.events).toBe(9)
    expect(km.median).toBe(23) // first time S(t) ≤ 0.5
    expect(km.censored.map((c) => c.t)).toEqual([6, 9, 10, 11, 17, 19, 20, 25, 32, 34, 35])
    expect(km.censored.find((c) => c.t === 9)!.s).toBeCloseTo(0.8067, 4)
    // Numbers at risk just before each time: 21, 17 (after 3 events + 1 censored at 6), 12 at 13, 7 at 22.
    expect(km.atRisk(0)).toBe(21)
    expect(km.atRisk(7)).toBe(17)
    expect(km.atRisk(13)).toBe(12)
    expect(km.atRisk(22)).toBe(7)
    expect(km.atRisk(36)).toBe(0)
    expect(km.eventsBy(10)).toBe(5)
    expect(km.at(12).s).toBeCloseTo(0.7529, 4)
    expect(km.at(3).s).toBe(1)
  })

  it('placebo arm: every remission ends, median 8 weeks', () => {
    const p = kaplanMeier(PLACEBO)
    expect(p.events).toBe(21)
    expect(p.median).toBe(8) // S(8) = 8/21 = 0.381 after S(5) = 12/21 = 0.571
    expect(p.at(5).s).toBeCloseTo(12 / 21, 10)
    expect(p.at(8).s).toBeCloseTo(8 / 21, 10)
    expect(p.steps.at(-1)!.s).toBeCloseTo(0, 12)
    expect(p.censored).toEqual([])
    // With no censoring KM is the empirical survival function.
    for (const t of [1, 2, 3, 4, 11, 12, 15, 17, 22]) expect(p.at(t).s).toBeCloseTo(PLACEBO.filter((x) => x.time > t).length / 21, 10)
  })

  it('survival is monotone non-increasing and inside its limits', () => {
    for (let i = 1; i < km.steps.length; i++) {
      expect(km.steps[i].s).toBeLessThanOrEqual(km.steps[i - 1].s)
      expect(km.steps[i].lo).toBeLessThanOrEqual(km.steps[i].s)
      expect(km.steps[i].hi).toBeGreaterThanOrEqual(km.steps[i].s)
    }
  })
})

describe('log-rank test', () => {
  it('6-MP vs placebo: χ² = 16.79 on 1 df (Kleinbaum & Klein; R survdiff)', () => {
    // R: survdiff(Surv(time, cens) ~ treat, gehan) → Observed 9 / 21, Expected 19.3 / 10.7,
    // Chisq = 16.8 on 1 degrees of freedom, p = 4e-05.
    const r = logRank([SIX_MP, PLACEBO])
    expect(r.df).toBe(1)
    expect(r.O).toEqual([9, 21])
    expect(r.E[0]).toBeCloseTo(19.2505, 3)
    expect(r.E[1]).toBeCloseTo(10.7495, 3)
    expect(r.V[0]).toBeCloseTo(6.25696, 4) // hypergeometric variance of O₁ − E₁
    expect(r.chi2).toBeCloseTo(16.7929, 3)
    expect(r.p).toBeCloseTo(4.17e-5, 6)
  })

  it('is symmetric in the arm order and null for identical arms', () => {
    const a = logRank([SIX_MP, PLACEBO])
    const b = logRank([PLACEBO, SIX_MP])
    expect(b.chi2).toBeCloseTo(a.chi2, 9)
    const same = logRank([PLACEBO, PLACEBO])
    expect(same.chi2).toBeCloseTo(0, 10)
    expect(same.p).toBeCloseTo(1, 10)
  })

  it('three arms: 2 df, observed and expected events both sum to the total', () => {
    const third = [3, 5, 9, 9, 14, 20, 21, 30].map((t, i) => s(t, i % 3 !== 2))
    const r = logRank([SIX_MP, PLACEBO, third])
    expect(r.df).toBe(2)
    const total = 9 + 21 + third.filter((x) => x.event).length
    expect(r.O.reduce((a: number, b: number) => a + b, 0)).toBe(total)
    expect(r.E.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(total, 9)
    expect(r.chi2).toBeGreaterThan(0)
    expect(r.p).toBeGreaterThan(0)
    expect(r.p).toBeLessThan(1)
  })
})

/*
 * BCG vaccine against tuberculosis, 13 trials (Colditz et al. 1994; R: metafor::dat.bcg).
 * Log risk ratios and their standard errors as given by metafor::escalc(measure = "RR").
 * metafor::rma(yi, vi, method = "DL") reports: estimate −0.7141 (SE 0.1787, 95% CI −1.0644 to
 * −0.3638), τ² = 0.3088, Q(12) = 152.2330, I² = 92.12%; method = "FE": −0.4303 (SE 0.0405).
 */
const BCG: [number, number][] = [
  [-0.889311, 0.5706], [-1.585389, 0.441114], [-1.348073, 0.64449], [-1.441551, 0.141457], [-0.217547, 0.226297],
  [-0.786116, 0.0831], [-1.620898, 0.472247], [0.011952, 0.062941], [-0.469418, 0.237559], [-1.371345, 0.270231],
  [-0.339359, 0.11141], [0.445913, 0.72973], [-0.017314, 0.267217],
]
const Z = 1.959964
const bcgStudies: ForestStudy[] = BCG.map(([y, se], i) => ({ label: `Trial ${i + 1}`, estimate: Math.exp(y), lo: Math.exp(y - Z * se), hi: Math.exp(y + Z * se) }))

describe('meta-analysis (BCG vaccine trials)', () => {
  it('DerSimonian–Laird random effects match metafor', () => {
    const m = metaAnalysis(bcgStudies, true, 'random')
    expect(Math.log(m.estimate)).toBeCloseTo(-0.7141, 4)
    expect(Math.log(m.lo)).toBeCloseTo(-1.0644, 3)
    expect(Math.log(m.hi)).toBeCloseTo(-0.3638, 3)
    expect(m.estimate).toBeCloseTo(0.4896, 3) // pooled RR
    expect(m.tau2).toBeCloseTo(0.3088, 4)
    expect(m.Q).toBeCloseTo(152.233, 2)
    expect(m.df).toBe(12)
    expect(m.I2).toBeCloseTo(0.9212, 4)
    expect(m.z).toBeCloseTo(-3.9952, 3)
    expect(m.p).toBeCloseTo(6.5e-5, 5)
    expect(m.pQ).toBeLessThan(1e-20)
    m.se.forEach((v, i) => expect(v).toBeCloseTo(BCG[i][1], 6)) // SE recovered from the CI
  })

  it('random-effects weights sum to 1 and match metafor weights()', () => {
    const m = metaAnalysis(bcgStudies, true, 'random')
    expect(m.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
    const pct = [5.04, 6.35, 4.41, 9.72, 8.88, 10.12, 6.01, 10.22, 8.75, 8.37, 9.95, 3.8, 8.4]
    m.weights.forEach((w, i) => expect(w * 100).toBeCloseTo(pct[i], 1))
  })

  it('fixed effect (inverse variance) matches metafor', () => {
    const m = metaAnalysis(bcgStudies, true, 'fixed')
    expect(Math.log(m.estimate)).toBeCloseTo(-0.4303, 4)
    expect((Math.log(m.hi) - Math.log(m.lo)) / (2 * Z)).toBeCloseTo(0.0405, 4)
    expect(m.tau2).toBe(0)
    expect(m.Q).toBeCloseTo(152.233, 2) // Q does not depend on the model
  })

  it('homogeneous studies: τ² = 0, I² = 0 and both models agree', () => {
    const studies: ForestStudy[] = [0.5, 0.5, 0.5].map((e, i) => ({ label: `S${i}`, estimate: e, lo: e - 0.2, hi: e + 0.2 }))
    const r = metaAnalysis(studies, false, 'random')
    const f = metaAnalysis(studies, false, 'fixed')
    expect(r.tau2).toBe(0)
    expect(r.I2).toBe(0)
    expect(r.Q).toBeCloseTo(0, 12)
    expect(r.estimate).toBeCloseTo(0.5, 12)
    expect(r.estimate).toBeCloseTo(f.estimate, 12)
    // Three equal studies shrink the SE by √3: half-width 0.2 / √3.
    expect(r.hi - r.estimate).toBeCloseTo(0.2 / Math.sqrt(3), 6)
  })
})

describe('short-time Fourier transform', () => {
  const fs = 8000
  const size = 1024
  const tone = (f: number, amp = 1, n = fs) => Float64Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / fs))
  const argmax = (a: Float32Array) => a.reduce((b, v, i) => (v > a[b] ? i : b), 0)

  it('a pure sine peaks in the bin of its frequency, in every frame', () => {
    const k = 96 // bin centre: 96 · 8000 / 1024 = 750 Hz
    const sp = computeSpectrogram(tone((k * fs) / size), fs, { size, hop: 256 })
    expect(sp.df).toBeCloseTo(fs / size, 12)
    expect(sp.dt).toBeCloseTo(256 / fs, 12)
    expect(sp.t0).toBeCloseTo(size / 2 / fs, 12)
    expect(sp.power.length).toBe(Math.floor((fs - size) / 256) + 1) // frames that fit
    expect(sp.power[0].length).toBe(size / 2)
    for (const frame of sp.power) expect(argmax(frame)).toBe(k)
  })

  it('an off-bin tone lands in the nearest bin', () => {
    const sp = computeSpectrogram(tone(1000), fs, { size, hop: 512 })
    for (const frame of sp.power) expect(argmax(frame)).toBe(Math.round(1000 / sp.df)) // 128
  })

  it('power spectral density integrates to the signal power A²/2 (Parseval)', () => {
    for (const amp of [1, 0.25]) {
      const sp = computeSpectrogram(tone((96 * fs) / size, amp), fs, { size, hop: 256 })
      const frame = sp.power[3]
      let total = 0
      for (const db of frame) total += 10 ** (db / 10) * sp.df
      expect(total).toBeCloseTo((amp * amp) / 2, 3)
    }
  })

  it('a Hann window puts the first sidelobe 31 dB down and leaks only into adjacent bins', () => {
    const k = 96
    const frame = computeSpectrogram(tone((k * fs) / size), fs, { size, hop: 256 }).power[2]
    expect(frame[k] - frame[k + 1]).toBeCloseTo(6.02, 1) // Hann main lobe: neighbours at −6 dB
    expect(frame[k] - frame[k - 1]).toBeCloseTo(6.02, 1)
    expect(frame[k] - frame[k + 3]).toBeGreaterThan(31) // beyond the main lobe (Harris 1978)
    expect(frame[k] - frame[k + 40]).toBeGreaterThan(90)
  })

  it('two tones give two peaks at the right bins', () => {
    const a = tone((64 * fs) / size)
    const b = tone((200 * fs) / size, 0.5)
    const frame = computeSpectrogram(a.map((v, i) => v + b[i]), fs, { size, hop: 256 }).power[1]
    expect(argmax(frame)).toBe(64)
    expect(argmax(frame.subarray(150, 260)) + 150).toBe(200)
    expect(frame[64] - frame[200]).toBeCloseTo(6.02, 1) // half the amplitude is −6 dB
  })

  it('averaging frames leaves a stationary tone unchanged', () => {
    const sig = tone((96 * fs) / size)
    const one = computeSpectrogram(sig, fs, { size, hop: 256 }).power[4]
    const avg = computeSpectrogram(sig, fs, { size, hop: 256, average: 5 }).power[4]
    expect(avg[96]).toBeCloseTo(one[96], 3)
  })
})
