/**
 * Q–Q / normality tests, Bland–Altman agreement and the four-parameter logistic fit against
 * published results. Reference values were recomputed with SciPy 1.18 / statsmodels 0.15 (whose
 * `shapiro` is the same AS R94 code as R's `shapiro.test`, and whose `lilliefors(pvalmethod="approx")`
 * is the Dallal–Wilkinson formula of R `nortest::lillie.test`) before being written down.
 */
import { describe, expect, it } from 'vitest'
import { lilliefors, qqFit, shapiroWilk } from '@/components/charts/science/QQPlot'
import { blandAltman, type BlandAltmanPair } from '@/components/charts/science/BlandAltman'
import { fitFourPL, fourPL, type DosePoint } from '@/components/charts/science/DoseResponse'
import { betaInv, nctCdf, nctInv, ppoints } from '@/components/charts/science/science-b-util'

/* Shapiro & Wilk (1965), §7 example: weights (lb) of 11 men. R: shapiro.test(x) → W = 0.78881, p = 0.006704. */
const WEIGHTS = [148, 154, 158, 160, 161, 162, 166, 170, 182, 195, 236]

describe('Shapiro–Wilk (Royston AS R94)', () => {
  it('matches R shapiro.test on the Shapiro & Wilk (1965) weights', () => {
    const r = shapiroWilk(WEIGHTS)
    expect(r.w).toBeCloseTo(0.788815, 5)
    expect(r.p).toBeCloseTo(0.0067038, 5)
  })

  it('small-sample branches (n = 3, 4, 5, 7) match R / SciPy', () => {
    // shapiro.test(x[1:n]) for the same weights
    const want: Record<number, [number, number]> = { 3: [0.986842, 0.780441], 4: [0.94563, 0.688936], 5: [0.90228, 0.422618], 7: [0.952178, 0.749475] }
    for (const [n, [w, p]] of Object.entries(want)) {
      const r = shapiroWilk(WEIGHTS.slice(0, +n))
      expect(r.w).toBeCloseTo(w, 4)
      expect(r.p).toBeCloseTo(p, 3)
    }
  })

  it('n > 11 branch: a near-normal sample of 20', () => {
    const x = [2.1, 3.4, 1.9, 5.6, 4.4, 3.0, 2.8, 6.1, 3.9, 4.7, 5.0, 2.2, 3.3, 4.1, 3.8, 2.9, 5.2, 4.6, 3.1, 3.6]
    const r = shapiroWilk(x)
    expect(r.w).toBeCloseTo(0.977795, 5)
    expect(r.p).toBeCloseTo(0.902555, 3)
  })
})

describe('Lilliefors (nortest::lillie.test)', () => {
  it('D and the Dallal–Wilkinson p-value on the weights', () => {
    const r = lilliefors(WEIGHTS)
    expect(r.d).toBeCloseTo(0.259215, 5)
    expect(r.p).toBeCloseTo(0.0374076, 4)
    // the curves' heights at the reported location differ by exactly D
    expect(Math.abs(r.ecdf - r.fitted)).toBeCloseTo(r.d, 10)
  })
  it('D on a near-normal sample; large p clipped to [0, 1]', () => {
    const x = [2.1, 3.4, 1.9, 5.6, 4.4, 3.0, 2.8, 6.1, 3.9, 4.7, 5.0, 2.2, 3.3, 4.1, 3.8, 2.9, 5.2, 4.6, 3.1, 3.6]
    const r = lilliefors(x)
    expect(r.d).toBeCloseTo(0.078289, 5)
    expect(r.p).toBeGreaterThan(0.5)
    expect(r.p).toBeLessThanOrEqual(1)
  })
})

describe('Q–Q construction', () => {
  it('ppoints follows R (a = 3/8 for n ≤ 10, else 1/2)', () => {
    expect(ppoints(5)[0]).toBeCloseTo((1 - 0.375) / 5.25, 12)
    expect(ppoints(11)[0]).toBeCloseTo(0.5 / 11, 12)
  })
  it('qqline through the type-7 quartiles; Beta order-statistic envelope', () => {
    const f = qqFit(WEIGHTS)
    // R: quantile(x, c(.25,.75)) = 159, 176; qqline slope = 17 / (2·qnorm(.75)) = 12.6022
    expect(f.slope).toBeCloseTo(17 / (2 * 0.6744897502), 4)
    expect(f.intercept).toBeCloseTo(167.5, 6)
    // scipy.stats.beta.ppf(0.025, 3, 9) = 0.0602177, ppf(0.975, 3, 9) = 0.5177559
    expect(betaInv(0.025, 3, 9)).toBeCloseTo(0.0602177, 6)
    expect(betaInv(0.975, 3, 9)).toBeCloseTo(0.5177559, 6)
    expect(f.lo[0]).toBeLessThan(f.sorted[0])
    // 236 lb is far above the upper-tail envelope
    expect(f.upperOut).toContain(10)
    expect(f.note).toMatch(/right-skewed/i)
  })
})

/*
 * Bland & Altman (1986), Lancet i:307–310, table 1: peak expiratory flow (l/min), first reading on the
 * Wright and the mini Wright meter, 17 subjects. Published: mean difference −2.1, SD 38.8,
 * limits −78.1 to 73.9 with 1.96 SD.
 */
const WRIGHT = [494, 395, 516, 434, 476, 557, 413, 442, 650, 433, 417, 656, 267, 478, 178, 423, 427]
const MINI = [512, 430, 520, 428, 500, 600, 364, 380, 658, 445, 432, 626, 260, 477, 259, 350, 451]
const PEFR: BlandAltmanPair[] = WRIGHT.map((a, i) => ({ a, b: MINI[i] }))

describe('Bland–Altman (PEFR, Wright vs mini Wright)', () => {
  it('bias, SD and limits of agreement', () => {
    const r = blandAltman(PEFR, { ciMethod: 'approx' })
    expect(r.n).toBe(17)
    expect(r.bias).toBeCloseTo(-2.1, 1)
    expect(r.sdDiff).toBeCloseTo(38.8, 1)
    expect(r.lower).toBeCloseTo(-78.1, 1)
    expect(r.upper).toBeCloseTo(73.9, 1)
  })
  it('approximate CIs (Bland & Altman 1999, SE = s·√(1/n + 1.96²/(2(n−1))), t₁₆)', () => {
    const r = blandAltman(PEFR, { ciMethod: 'approx' })
    expect(r.biasCI[0]).toBeCloseTo(-22.0488, 3)
    expect(r.biasCI[1]).toBeCloseTo(17.8135, 3)
    expect(r.lowerCI[0]).toBeCloseTo(-112.853, 2)
    expect(r.lowerCI[1]).toBeCloseTo(-43.341, 2)
    expect(r.upperCI[0]).toBeCloseTo(39.106, 2)
    expect(r.upperCI[1]).toBeCloseTo(108.618, 2)
  })
  it('exact CIs (Carkeet 2015, non-central t; SciPy nct.ppf)', () => {
    const r = blandAltman(PEFR, { ciMethod: 'exact' })
    expect(r.upperCI[0]).toBeCloseTo(48.861, 1)
    expect(r.upperCI[1]).toBeCloseTo(119.928, 1)
    expect(r.lowerCI[0]).toBeCloseTo(-124.163, 1)
    expect(r.lowerCI[1]).toBeCloseTo(-53.096, 1)
    // non-central t itself: nct.cdf(9.5, 16, 1.96√17) = 0.739605, nct.ppf(0.9, 3, 1.5) = 4.23321
    expect(nctCdf(9.5, 16, 1.96 * Math.sqrt(17))).toBeCloseTo(0.739605, 5)
    expect(nctInv(0.9, 3, 1.5)).toBeCloseTo(4.23321, 3)
  })
  it('proportional bias regression (scipy.stats.linregress of difference on mean)', () => {
    const r = blandAltman(PEFR)
    expect(r.fit.slope).toBeCloseTo(0.0286874, 6)
    expect(r.fit.intercept).toBeCloseTo(-15.0675, 3)
    expect(r.fit.p).toBeCloseTo(0.7495, 3)
  })
  it('ratio scale analyses logs and back-transforms', () => {
    const r = blandAltman([{ a: 2, b: 1 }, { a: 1, b: 1 }, { a: 4, b: 2 }, { a: 1, b: 2 }], { scale: 'ratio' })
    // log ratios ln2, 0, ln2, −ln2 → geometric mean ratio exp(ln2 / 4)
    expect(r.bias).toBeCloseTo(Math.exp(Math.log(2) / 4), 10)
    expect(r.lower * r.upper).toBeCloseTo(r.bias * r.bias, 10)
  })
})

/*
 * Ryegrass root length vs ferulic acid (mM): Inderjit et al. (2002), R package drc `ryegrass`.
 * drm(rootl ~ conc, data = ryegrass, fct = LL.4()) → b = 2.98222, c = 0.48141, d = 7.79296, e = 3.05795
 * (Ritz, Baty, Streibig & Gerhard 2015, PLoS ONE 10:e0146021). drc's b = −hill here.
 * Standard errors from the Gauss–Newton covariance s²(JᵀJ)⁻¹ (scipy.optimize.curve_fit):
 * b 0.45842, c 0.20951, d 0.18973, e 0.18583 (drc's summary uses the numerical Hessian: 0.465, 0.212, 0.189, 0.186).
 */
const RYE_CONC = [0, 0, 0, 0, 0, 0, 0.94, 0.94, 0.94, 1.88, 1.88, 1.88, 3.75, 3.75, 3.75, 7.5, 7.5, 7.5, 15, 15, 15, 30, 30, 30]
const RYE_ROOT = [7.58, 8, 8.328571429, 7.25, 7.375, 7.9625, 8.355555556, 6.914285714, 7.75, 6.871428571, 6.45, 5.922222222, 1.925, 2.885714286, 4.233333333, 1.1875, 0.857142857, 1.057142857, 0.6875, 0.525, 0.825, 0.25, 0.22, 0.44]
const RYE: DosePoint[] = RYE_CONC.map((conc, i) => ({ conc, response: RYE_ROOT[i] }))

describe('Four-parameter logistic (drc ryegrass, LL.4)', () => {
  const f = fitFourPL(RYE)
  it('converges to the drc estimates', () => {
    expect(f.converged).toBe(true)
    expect(-f.hill).toBeCloseTo(2.98222, 4)
    expect(f.bottom).toBeCloseTo(0.48141, 4)
    expect(f.top).toBeCloseTo(7.79296, 4)
    expect(f.ec50).toBeCloseTo(3.05795, 4)
  })
  it('standard errors and fit statistics', () => {
    expect(f.se.hill!).toBeCloseTo(0.458417, 4)
    expect(f.se.bottom!).toBeCloseTo(0.20951, 4)
    expect(f.se.top!).toBeCloseTo(0.189734, 4)
    // delta method: SE(e) = e·ln10·SE(log10 e)
    expect(f.ec50 * Math.LN10 * f.se.logEC50).toBeCloseTo(0.185834, 4)
    expect(f.sse).toBeCloseTo(5.400215, 5)
    expect(f.s).toBeCloseTo(0.519626, 5)
    expect(f.r2).toBeCloseTo(0.978252, 5)
    expect(f.df).toBe(20)
  })
  it('EC50 CI is asymmetric on the linear scale and contains the estimate', () => {
    const [lo, hi] = f.ci.ec50
    expect(lo).toBeLessThan(f.ec50)
    expect(hi).toBeGreaterThan(f.ec50)
    expect(Math.log10(f.ec50) - Math.log10(lo)).toBeCloseTo(Math.log10(hi) - Math.log10(f.ec50), 10)
  })
  it('model helper, x = 0 and the confidence band', () => {
    expect(fourPL(f.ec50, f)).toBeCloseTo((f.top + f.bottom) / 2, 10)
    expect(f.predict(0)).toBeCloseTo(f.top, 10)
    expect(f.band(f.ec50)).toBeGreaterThan(0)
    expect(f.band(f.ec50)).toBeLessThan(1)
  })
  it('recovers a synthetic rising curve with fixed bottom and top', () => {
    const p = { bottom: 0, top: 100, ec50: 42, hill: 1.3 }
    const pts = [1, 3, 10, 30, 100, 300, 1000].flatMap((c) => [-1, 1].map((e) => ({ conc: c, response: fourPL(c, p) + e * 0.5 })))
    const g = fitFourPL(pts, { bottom: 0, top: 100 })
    expect(g.ec50).toBeCloseTo(42, 0)
    expect(g.hill).toBeCloseTo(1.3, 1)
    expect(g.se.top).toBeNull()
  })
})
