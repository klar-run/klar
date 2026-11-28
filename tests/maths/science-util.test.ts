/**
 * Science collection maths against reference values.
 *
 * Sources are stated per test. "R" values are the ones base R prints for the same call
 * (quantile type 7, qt/pt, qchisq/pchisq, qnorm/pnorm, lm, bw.nrd0); they were also
 * recomputed independently (plain Python, closed-form sums) before being written down.
 */
import { describe, expect, it } from 'vitest'
import {
  betaInc,
  chi2Sf,
  erf,
  fmtP,
  gammaP,
  kde,
  linspace,
  lnGamma,
  logTicks,
  mean,
  niceDomain,
  normCdf,
  normInv,
  normPdf,
  ols,
  quantile,
  rng,
  scaleLinear,
  scaleLog,
  sd,
  silverman,
  sum,
  summarize,
  tCdf,
  tInv,
  tTwoSided,
  tickStep,
  ticks,
  variance,
} from '@/components/charts/science/util'

describe('descriptive statistics', () => {
  // Textbook set with mean 5 and population sd 2 (Wikipedia, "Standard deviation").
  const data = [2, 4, 4, 4, 5, 5, 7, 9]

  it('sum, mean, sample variance and sd', () => {
    expect(sum(data)).toBe(40)
    expect(mean(data)).toBe(5)
    expect(variance(data)).toBeCloseTo(32 / 7, 12) // R: var(x) = 4.571429
    expect(sd(data)).toBeCloseTo(2.13809, 5) // R: sd(x)
    expect(mean([])).toBeNaN()
    expect(variance([3])).toBe(0)
  })

  it('quantile matches R type 7', () => {
    const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    // R: quantile(1:10, c(.1, .25, .5, .75, .9)) → 1.9 3.25 5.5 7.75 9.1
    expect(quantile(x, 0.1)).toBeCloseTo(1.9, 12)
    expect(quantile(x, 0.25)).toBeCloseTo(3.25, 12)
    expect(quantile(x, 0.5)).toBeCloseTo(5.5, 12)
    expect(quantile(x, 0.75)).toBeCloseTo(7.75, 12)
    expect(quantile(x, 0.9)).toBeCloseTo(9.1, 12)
    expect(quantile(x, 0)).toBe(1)
    expect(quantile(x, 1)).toBe(10)
    expect(quantile([], 0.5)).toBeNaN()
  })

  it('summarize: five-number summary, Tukey whiskers, moments, t interval', () => {
    const s = summarize([9, 4, 2, 5, 4, 7, 4, 5]) // same set, shuffled
    expect(s.sorted).toEqual(data)
    expect(s.n).toBe(8)
    expect(s.min).toBe(2)
    expect(s.max).toBe(9)
    expect(s.median).toBe(4.5)
    expect(s.q1).toBeCloseTo(4, 12) // R: quantile(x, .25) = 4
    expect(s.q3).toBeCloseTo(5.5, 12) // R: quantile(x, .75) = 5.5
    expect(s.iqr).toBeCloseTo(1.5, 12)
    // Fences 4 − 2.25 = 1.75 and 5.5 + 2.25 = 7.75: 9 is an outlier, so the whisker stops at 7.
    expect(s.whiskerLo).toBe(2)
    expect(s.whiskerHi).toBe(7)
    expect(s.se).toBeCloseTo(2.13809 / Math.sqrt(8), 5)
    // 95% CI of the mean: 5 ± qt(.975, 7) · se = 5 ± 2.364624 · 0.755929 (R: t.test(x)$conf.int)
    expect(s.ciLo).toBeCloseTo(3.212512, 4)
    expect(s.ciHi).toBeCloseTo(6.787488, 4)
    // Population moments: m2 = 4, m3 = 42/8, m4 = 356/8 → g1 = 0.65625, g2 = −0.21875
    // (e1071::skewness / kurtosis, type 1).
    expect(s.skew).toBeCloseTo(0.65625, 10)
    expect(s.kurtosis).toBeCloseTo(-0.21875, 10)
  })
})

describe('kernel density', () => {
  it('Silverman bandwidth matches R bw.nrd0', () => {
    // R: bw.nrd0(1:10) = 0.9 · min(sd 3.02765, IQR 4.5 / 1.34) · 10^(−1/5) = 1.719286
    expect(silverman([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBeCloseTo(1.719286, 5)
  })

  it('Gaussian KDE integrates to 1 and is non-negative', () => {
    const r = rng(11)
    const values = Array.from({ length: 300 }, () => (r.uniform() < 0.6 ? r.normal(0, 1) : r.normal(5, 0.6)))
    const lo = Math.min(...values) - 8
    const hi = Math.max(...values) + 8
    const xs = linspace(lo, hi, 4001)
    const d = kde(values, xs)
    const dx = xs[1] - xs[0]
    let area = 0
    for (let i = 1; i < d.length; i++) area += ((d[i] + d[i - 1]) / 2) * dx
    expect(area).toBeCloseTo(1, 4)
    expect(Math.min(...d)).toBeGreaterThanOrEqual(0)
  })

  it('a single observation gives the kernel itself', () => {
    // KDE of {0} with h = 1 is the standard normal pdf: 1/√(2π) = 0.3989423 at 0, 0.2419707 at 1.
    const d = kde([0], [0, 1, -1], 1)
    expect(d[0]).toBeCloseTo(0.3989423, 7)
    expect(d[1]).toBeCloseTo(0.2419707, 7)
    expect(d[2]).toBeCloseTo(d[1], 12)
  })
})

describe('ticks and scales', () => {
  it('tickStep picks 1-2-5 steps', () => {
    expect(tickStep(0, 100, 5)).toBe(20)
    expect(tickStep(0, 1, 5)).toBeCloseTo(0.2, 12)
    expect(tickStep(0, 10, 10)).toBe(1)
    expect(tickStep(0, 7, 5)).toBe(1)
    expect(tickStep(0, 2500, 5)).toBe(500)
  })

  it('ticks lie inside the range on round values, with no float noise', () => {
    expect(ticks(0, 100)).toEqual([0, 20, 40, 60, 80, 100])
    expect(ticks(0, 1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(ticks(-0.3, 0.3, 6)).toEqual([-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3])
    expect(ticks(3, 47)).toEqual([10, 20, 30, 40])
  })

  it('niceDomain widens to round values that contain the data', () => {
    expect(niceDomain(3, 47)).toEqual([0, 50])
    expect(niceDomain(0.12, 0.87)).toEqual([0, 1])
    const [a, b] = niceDomain(-13.7, 912.4)
    expect(a).toBeLessThanOrEqual(-13.7)
    expect(b).toBeGreaterThanOrEqual(912.4)
  })

  it('logTicks are 1-2-5 per decade', () => {
    expect(logTicks(1, 100)).toEqual([1, 2, 5, 10, 20, 50, 100])
    expect(logTicks(0.1, 2)).toEqual([0.1, 0.2, 0.5, 1, 2])
  })

  it('scaleLinear and scaleLog invert round-trip', () => {
    const lin = scaleLinear([10, 60], [300, 0])
    expect(lin(10)).toBe(300)
    expect(lin(60)).toBe(0)
    expect(lin(35)).toBe(150)
    for (const v of [10, 17.3, 42, 60, 75]) expect(lin.invert(lin(v))).toBeCloseTo(v, 10)
    const log = scaleLog([0.1, 1000], [0, 400])
    expect(log(0.1)).toBeCloseTo(0, 10)
    expect(log(1000)).toBeCloseTo(400, 10)
    expect(log(10)).toBeCloseTo(200, 10) // two of four decades
    for (const v of [0.1, 0.7, 12, 999]) expect(log.invert(log(v))).toBeCloseTo(v, 8)
  })
})

describe('distributions', () => {
  it('erf and the normal CDF (Abramowitz & Stegun table 7.1 / R pnorm)', () => {
    expect(erf(0)).toBeCloseTo(0, 7)
    expect(erf(0.5)).toBeCloseTo(0.5204999, 6)
    expect(erf(1)).toBeCloseTo(0.8427008, 6)
    expect(erf(-1)).toBeCloseTo(-0.8427008, 6)
    expect(erf(2)).toBeCloseTo(0.9953223, 6)
    expect(normCdf(0)).toBeCloseTo(0.5, 7)
    expect(normCdf(1)).toBeCloseTo(0.8413447, 6)
    expect(normCdf(1.959964)).toBeCloseTo(0.975, 6)
    expect(normCdf(-1.644854)).toBeCloseTo(0.05, 6)
    expect(normCdf(3)).toBeCloseTo(0.9986501, 6)
  })

  it('normal pdf', () => {
    expect(normPdf(0)).toBeCloseTo(0.3989423, 7)
    expect(normPdf(1)).toBeCloseTo(0.2419707, 7)
    expect(normPdf(12, 10, 2)).toBeCloseTo(0.1209854, 7) // dnorm(12, 10, 2)
  })

  it('inverse normal CDF (R qnorm)', () => {
    expect(normInv(0.5)).toBeCloseTo(0, 8)
    expect(normInv(0.975)).toBeCloseTo(1.959964, 5)
    expect(normInv(0.95)).toBeCloseTo(1.644854, 5)
    expect(normInv(0.01)).toBeCloseTo(-2.326348, 5)
    expect(normInv(0.999)).toBeCloseTo(3.090232, 5)
    for (const p of [0.001, 0.02, 0.3, 0.77, 0.99]) expect(normCdf(normInv(p))).toBeCloseTo(p, 6)
  })

  it('log-gamma', () => {
    expect(lnGamma(1)).toBeCloseTo(0, 9)
    expect(lnGamma(5)).toBeCloseTo(Math.log(24), 9) // Γ(5) = 4!
    expect(lnGamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 9) // Γ(½) = √π
    expect(lnGamma(10.5)).toBeCloseTo(13.94062521940, 8) // R: lgamma(10.5)
  })

  it('regularised incomplete beta', () => {
    expect(betaInc(0.5, 1, 1)).toBeCloseTo(0.5, 10) // uniform
    expect(betaInc(0.3, 2, 2)).toBeCloseTo(3 * 0.09 - 2 * 0.027, 10) // I_x(2,2) = 3x² − 2x³
    expect(betaInc(0.25, 2, 3)).toBeCloseTo(0.26171875, 9) // R: pbeta(.25, 2, 3)
    expect(betaInc(0, 2, 3)).toBe(0)
    expect(betaInc(1, 2, 3)).toBe(1)
  })

  it('Student t CDF and quantiles (R pt / qt; standard t table)', () => {
    expect(tCdf(0, 7)).toBeCloseTo(0.5, 10)
    expect(tCdf(2.228139, 10)).toBeCloseTo(0.975, 6)
    expect(tCdf(-2.228139, 10)).toBeCloseTo(0.025, 6)
    expect(tCdf(1, 1)).toBeCloseTo(0.75, 8) // Cauchy: ½ + atan(1)/π
    expect(tCdf(12.7062, 1)).toBeCloseTo(0.975, 6)
    expect(tInv(0.975, 1)).toBeCloseTo(12.7062, 3)
    expect(tInv(0.975, 2)).toBeCloseTo(4.302653, 5)
    expect(tInv(0.975, 9)).toBeCloseTo(2.262157, 5)
    expect(tInv(0.975, 10)).toBeCloseTo(2.228139, 5)
    expect(tInv(0.95, 5)).toBeCloseTo(2.015048, 5)
    expect(tInv(0.975, 120)).toBeCloseTo(1.97993, 4)
    expect(tTwoSided(2.228139, 10)).toBeCloseTo(0.05, 6)
    expect(tTwoSided(-2.228139, 10)).toBeCloseTo(0.05, 6)
  })

  it('incomplete gamma and the χ² upper tail (R pgamma / pchisq)', () => {
    expect(gammaP(1, 1)).toBeCloseTo(1 - Math.exp(-1), 10) // exponential CDF
    expect(gammaP(0.5, 0.5)).toBeCloseTo(erf(Math.sqrt(0.5)), 6) // P(½, x) = erf(√x)
    expect(gammaP(3, 0)).toBe(0)
    expect(chi2Sf(3.841459, 1)).toBeCloseTo(0.05, 6)
    expect(chi2Sf(5.991465, 2)).toBeCloseTo(0.05, 6)
    expect(chi2Sf(11.0705, 5)).toBeCloseTo(0.05, 5)
    expect(chi2Sf(18.30704, 10)).toBeCloseTo(0.05, 6)
    expect(chi2Sf(2, 2)).toBeCloseTo(Math.exp(-1), 10) // df = 2 is exponential
    expect(chi2Sf(16.79294, 1)).toBeCloseTo(4.169e-5, 7) // pchisq(16.79, 1, lower = FALSE)
    expect(chi2Sf(152.233, 12)).toBeLessThan(1e-20)
  })
})

describe('ordinary least squares', () => {
  // Anscombe's quartet, set I (Anscombe 1973). R: summary(lm(y1 ~ x1, anscombe)) prints
  // intercept 3.0001, slope 0.5001 (SE 0.1179, t 4.241, p 0.00217), residual SE 1.237 on 9 df,
  // R² 0.6665.
  const x = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5]
  const y = [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]
  const fit = ols(x, y)

  it('coefficients and fit', () => {
    expect(fit.n).toBe(11)
    expect(fit.slope).toBeCloseTo(0.5000909, 6)
    expect(fit.intercept).toBeCloseTo(3.0000909, 6)
    expect(fit.r2).toBeCloseTo(0.6665425, 6)
    expect(fit.r).toBeCloseTo(0.8164205, 6) // cor(x1, y1)
    expect(fit.s).toBeCloseTo(1.236603, 5)
    expect(fit.seSlope).toBeCloseTo(0.1179055, 6)
    expect(fit.t).toBeCloseTo(4.241455, 5)
    expect(fit.p).toBeCloseTo(0.00216963, 6)
    expect(fit.tcrit).toBeCloseTo(2.262157, 5) // qt(.975, 9)
    expect(fit.xbar).toBe(9)
    expect(fit.sxx).toBeCloseTo(110, 10)
    expect(fit.predict(9)).toBeCloseTo(7.500909, 6) // passes through (x̄, ȳ)
  })

  it('confidence and prediction bands (R predict(..., interval =))', () => {
    // At x̄ = 9: ±t·s·√(1/n) = 0.843445; prediction ±t·s·√(1 + 1/n) = 2.921780.
    expect(fit.ci(9)).toBeCloseTo(0.843445, 5)
    expect(fit.pi(9)).toBeCloseTo(2.92178, 5)
    // At x = 14: ±t·s·√(1/11 + 25/110) = 1.577941.
    expect(fit.ci(14)).toBeCloseTo(1.577941, 5)
    expect(fit.ci(4)).toBeCloseTo(fit.ci(14), 10) // symmetric about x̄
    expect(fit.pi(14)).toBeGreaterThan(fit.ci(14))
  })

  it('recovers an exact line', () => {
    const f = ols([0, 1, 2, 3, 4], [1, 3, 5, 7, 9])
    expect(f.slope).toBeCloseTo(2, 12)
    expect(f.intercept).toBeCloseTo(1, 12)
    expect(f.r2).toBeCloseTo(1, 12)
    expect(f.s).toBeCloseTo(0, 10)
  })
})

describe('formatting and demo variates', () => {
  it('APA p-values', () => {
    expect(fmtP(0.0004)).toBe('< 0.001')
    expect(fmtP(0.004)).toBe('= 0.004')
    expect(fmtP(0.032)).toBe('= 0.032')
    expect(fmtP(0.41)).toBe('= 0.41')
  })

  it('rng is deterministic per seed and roughly standard normal', () => {
    const a = rng(42)
    const b = rng(42)
    const xs = Array.from({ length: 4000 }, () => a.normal())
    expect(Array.from({ length: 4000 }, () => b.normal())).toEqual(xs)
    expect(Math.abs(mean(xs))).toBeLessThan(0.06)
    expect(sd(xs)).toBeGreaterThan(0.94)
    expect(sd(xs)).toBeLessThan(1.06)
    const c = rng(43)
    expect(c.normal()).not.toBe(xs[0])
  })
})
