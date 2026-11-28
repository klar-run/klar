/**
 * Forecasting, statistical process control and horizon folding against published references.
 *
 * Holt–Winters: R `stats::HoltWinters` on the Box & Jenkins airline series (`AirPassengers`,
 * R datasets; Box, Jenkins & Reinsel, "Time Series Analysis", series G). The coefficients
 * printed by R 4.x for `HoltWinters(AirPassengers, seasonal = "mult")` are
 *   alpha 0.2755925, beta 0.03269295, gamma 0.8707292,
 *   a 469.3232206, b 3.0215391, s1 0.9464611 … s12 0.9209877, SSE 16570.78;
 * and for the additive fit `HoltWinters(AirPassengers)`:
 *   alpha 0.2479595, beta 0.0345373, gamma 1, a 477.827781, b 3.127627, SSE 21860.18.
 *
 * SPC: control-chart constants from Montgomery, "Introduction to Statistical Quality Control"
 * (7th ed.), Appendix VI; the individuals example from the NIST/SEMATECH e-Handbook of
 * Statistical Methods §6.3.2.2; the p chart from Montgomery Example 7.1 (orange-juice cans).
 */
import { describe, expect, it } from 'vitest'
import { etsAAAVarianceFactor, forecastBacktest, holtWinters } from '@/components/charts/bi/ForecastBand'
import { CONTROL_CONSTANTS, controlLimits, nelsonRules } from '@/components/charts/bi/ControlChart'
import { horizonBands } from '@/components/charts/bi/HorizonChart'

// prettier-ignore
const AIR = [
  112, 118, 132, 129, 121, 135, 148, 148, 136, 119, 104, 118, 115, 126, 141, 135, 125, 149, 170, 170, 158, 133, 114, 140,
  145, 150, 178, 163, 172, 178, 199, 199, 184, 162, 146, 166, 171, 180, 193, 181, 183, 218, 230, 242, 209, 191, 172, 194,
  196, 196, 236, 235, 229, 243, 264, 272, 237, 211, 180, 201, 204, 188, 235, 227, 234, 264, 302, 293, 259, 229, 203, 229,
  242, 233, 267, 269, 270, 315, 364, 347, 312, 274, 237, 278, 284, 277, 317, 313, 318, 374, 413, 405, 355, 306, 271, 306,
  315, 301, 356, 348, 355, 422, 465, 467, 404, 347, 305, 336, 340, 318, 362, 348, 363, 435, 491, 505, 404, 359, 310, 337,
  360, 342, 406, 396, 420, 472, 548, 559, 463, 407, 362, 405, 417, 391, 419, 461, 472, 535, 622, 606, 508, 461, 390, 432,
]

describe('Holt–Winters (R stats::HoltWinters, AirPassengers)', () => {
  it('multiplicative, fixed R parameters → R coefficients and SSE', () => {
    const fit = holtWinters(AIR, { period: 12, horizon: 12, seasonal: 'multiplicative', alpha: 0.2755925, beta: 0.03269295, gamma: 0.8707292 })
    expect(fit.level).toBeCloseTo(469.3232206, 2)
    expect(fit.trend).toBeCloseTo(3.0215391, 4)
    expect(fit.season[0]).toBeCloseTo(0.9464611, 5)
    expect(fit.season[6]).toBeCloseTo(1.3590778, 5)
    expect(fit.season[11]).toBeCloseTo(0.9209877, 5)
    expect(fit.sse).toBeCloseTo(16570.78, 0)
    // predict(fit, 1) = (a + b) * s1
    expect(fit.forecast[0].mean).toBeCloseTo((469.3232206 + 3.0215391) * 0.9464611, 1)
  })

  it('additive, fixed R parameters → R coefficients and SSE', () => {
    const fit = holtWinters(AIR, { period: 12, horizon: 1, alpha: 0.2479595, beta: 0.0345373, gamma: 1 })
    expect(fit.level).toBeCloseTo(477.827781, 0)
    expect(fit.trend).toBeCloseTo(3.127627, 2)
    expect(fit.sse).toBeCloseTo(21860.18, -1)
  })

  it('SSE optimisation reaches R’s optimum (L-BFGS-B) or better', () => {
    const fit = holtWinters(AIR, { period: 12, horizon: 12, seasonal: 'multiplicative' })
    expect(fit.sse).toBeLessThanOrEqual(16570.78 * 1.0005)
    expect(fit.alpha).toBeCloseTo(0.2756, 1)
    expect(fit.gamma).toBeCloseTo(0.8707, 1)
    const add = holtWinters(AIR, { period: 12, horizon: 12 })
    expect(add.sse).toBeLessThanOrEqual(21860.18 * 1.0005)
  })

  it('ETS(A,A,A) variance equals the ψ-weight sum used by R predict.HoltWinters', () => {
    // ψ_j = α(1 + jβ) + [j mod m = 0]·γ(1 − α);  Var_h / σ² = 1 + Σ_{j<h} ψ_j²
    const [a, b, g, m] = [0.42, 0.13, 0.37, 12]
    for (const h of [1, 2, 5, 12, 13, 25, 40]) {
      let s = 1
      for (let j = 1; j < h; j++) s += (a * (1 + j * b) + (j % m === 0 ? g * (1 - a) : 0)) ** 2
      expect(etsAAAVarianceFactor(h, a, b, g, m)).toBeCloseTo(s, 10)
    }
  })

  it('prediction intervals nest and widen; backtest MAPE is small on a regular series', () => {
    const fit = holtWinters(AIR, { period: 12, horizon: 24, seasonal: 'multiplicative' })
    for (const s of fit.forecast) {
      expect(s.lo95).toBeLessThan(s.lo80)
      expect(s.lo80).toBeLessThan(s.mean)
      expect(s.hi95).toBeGreaterThan(s.hi80)
    }
    expect(fit.forecast[23].sd / fit.forecast[23].mean).toBeGreaterThan(fit.forecast[0].sd / fit.forecast[0].mean)
    const bt = forecastBacktest(AIR, { period: 12, seasonal: 'multiplicative' }, 12)!
    expect(bt.start).toBe(132)
    expect(bt.mape).toBeGreaterThan(0)
    expect(bt.mape).toBeLessThan(0.08)
  })
})

describe('Control charts', () => {
  it('constants match Montgomery Appendix VI', () => {
    expect(CONTROL_CONSTANTS[2]).toMatchObject({ d2: 1.128, A2: 1.88, D3: 0, D4: 3.267 })
    expect(CONTROL_CONSTANTS[5]).toMatchObject({ d2: 2.326, A2: 0.577, D3: 0, D4: 2.114 })
    expect(CONTROL_CONSTANTS[7]).toMatchObject({ d2: 2.704, A2: 0.419, D3: 0.076, D4: 1.924 })
    expect(CONTROL_CONSTANTS[10]).toMatchObject({ d2: 3.078, A2: 0.308, D3: 0.223, D4: 1.777 })
  })

  it('individuals / moving range: NIST e-Handbook §6.3.2.2', () => {
    const x = [49.6, 47.6, 49.9, 51.3, 47.8, 51.2, 52.6, 52.4, 53.6, 52.1]
    const [p] = controlLimits({ mode: 'xmr', values: x })
    expect(p.center).toBeCloseTo(50.81, 2)
    expect(p.rangeCenter).toBeCloseTo(1.8778, 4)
    expect(p.sigma).toBeCloseTo(1.8778 / 1.128, 4)
    expect(p.ucl[0]).toBeCloseTo(55.80, 2)
    expect(p.lcl[0]).toBeCloseTo(45.82, 2)
    expect(p.rangeUcl).toBeCloseTo(6.13, 2)
    expect(p.rangeLcl).toBe(0)
  })

  it('x̄–R limits use A2, D3, D4', () => {
    const groups = [
      [10, 12, 11, 13, 9],
      [11, 11, 12, 10, 12],
      [12, 14, 10, 11, 13],
      [9, 10, 12, 11, 10],
    ]
    const [p] = controlLimits({ mode: 'xbar-r', subgroups: groups })
    const means = groups.map((g) => g.reduce((a, b) => a + b, 0) / 5)
    const ranges = groups.map((g) => Math.max(...g) - Math.min(...g))
    const xbb = means.reduce((a, b) => a + b, 0) / 4
    const rbar = ranges.reduce((a, b) => a + b, 0) / 4
    expect(p.center).toBeCloseTo(xbb, 10)
    expect(p.rangeCenter).toBeCloseTo(rbar, 10)
    expect(p.ucl[0]).toBeCloseTo(xbb + 0.577 * rbar, 10)
    expect(p.lcl[0]).toBeCloseTo(xbb - 0.577 * rbar, 10)
    expect(p.rangeUcl).toBeCloseTo(2.114 * rbar, 10)
    expect(p.sigma).toBeCloseTo(rbar / 2.326 / Math.sqrt(5), 10)
  })

  it('p chart: Montgomery Example 7.1 (30 samples of 50 cans)', () => {
    const d = [12, 15, 8, 10, 4, 7, 16, 9, 14, 10, 5, 6, 17, 12, 22, 8, 10, 5, 13, 11, 20, 18, 24, 15, 9, 12, 7, 13, 9, 6]
    const [p] = controlLimits({ mode: 'p', counts: d, sizes: d.map(() => 50) })
    expect(p.center).toBeCloseTo(0.2313, 4)
    expect(p.ucl[0]).toBeCloseTo(0.4102, 4)
    expect(p.lcl[0]).toBeCloseTo(0.0524, 4)
    // samples 15 and 23 plot above the UCL
    const r = nelsonRules(p.values, p.center, p.sigmas, { ruleset: 'western-electric' })
    expect(r.byRule[1].trigger).toEqual([14, 22])
  })

  it('p chart limits vary with subgroup size', () => {
    const [p] = controlLimits({ mode: 'p', counts: [5, 10, 20], sizes: [100, 200, 400] })
    expect(p.center).toBeCloseTo(35 / 700, 10)
    const s = (n: number) => 3 * Math.sqrt((0.05 * 0.95) / n)
    expect(p.ucl[0]).toBeCloseTo(0.05 + s(100), 10)
    expect(p.ucl[2]).toBeCloseTo(0.05 + s(400), 10)
    expect(p.lcl[0]).toBe(0)
  })

  it('phases recompute limits', () => {
    const v = [10, 11, 10, 12, 11, 10, 5, 6, 5, 6, 5]
    const ph = ['a', 'a', 'a', 'a', 'a', 'a', 'b', 'b', 'b', 'b', 'b']
    const out = controlLimits({ mode: 'xmr', values: v, phases: ph })
    expect(out).toHaveLength(2)
    expect(out[0].start).toBe(0)
    expect(out[0].end).toBe(6)
    expect(out[1].center).toBeCloseTo(5.4, 10)
    // the moving range across the phase boundary (|5 − 10|) is not used
    expect(out[1].rangeCenter).toBeCloseTo(1, 10)
    expect(out[1].ranges[0]).toBeNull()
  })
})

describe('Western Electric / Nelson rules', () => {
  const at = (v: number[], opts: Parameters<typeof nelsonRules>[3] = {}) => nelsonRules(v, 0, 1, opts)

  it('rule 1: beyond 3σ', () => {
    expect(at([0, 0.5, 3.2, -1, -3.01]).byRule[1].trigger).toEqual([2, 4])
  })
  it('rule 2 (WE): two of three beyond 2σ, same side', () => {
    const r = at([0, 2.3, 0.1, 2.5, 0, -2.2, 1, -2.1], { ruleset: 'western-electric' })
    expect(r.byRule[2].trigger).toEqual([3, 7])
    expect(r.byRule[2].points).toEqual([1, 3, 5, 7])
  })
  it('rule 3 (WE): four of five beyond 1σ, same side', () => {
    expect(at([1.2, 1.5, 0.2, 1.1, 1.8, -0.5], { ruleset: 'western-electric' }).byRule[3].trigger).toEqual([4])
  })
  it('rule 4 (WE): eight in a row on one side', () => {
    const v = [-0.1, 0.2, 0.3, 0.1, 0.5, 0.4, 0.2, 0.6, 0.1, 0.9, -0.3]
    const r = at(v, { ruleset: 'western-electric' })
    expect(r.byRule[4].trigger).toEqual([8, 9])
    expect(r.byRule[4].points).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
  })
  it('Nelson 2: nine in a row; 3: six trending; 4: fourteen alternating', () => {
    const run = Array.from({ length: 10 }, () => 0.4)
    expect(at(run).byRule[2].trigger).toEqual([8, 9])
    expect(at([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.4]).byRule[3].trigger).toEqual([5])
    expect(at([0.5, 0.4, 0.3, 0.2, 0.1, 0]).byRule[3].trigger).toEqual([5])
    expect(at([0, 0.1, 0.1, 0.2, 0.3, 0.4, 0.5]).byRule[3].trigger).toEqual([])
    const alt = Array.from({ length: 14 }, (_, i) => (i % 2 ? 0.5 : -0.5))
    expect(at(alt).byRule[4].trigger).toEqual([13])
    expect(at(alt.slice(0, 13)).byRule[4].trigger).toEqual([])
  })
  it('Nelson 5–8', () => {
    expect(at([0, 2.1, 0, 2.2]).byRule[5].trigger).toEqual([3])
    expect(at([1.1, 1.2, 0, 1.3, 1.4]).byRule[6].trigger).toEqual([4])
    const hug = Array.from({ length: 15 }, (_, i) => (i % 2 ? 0.3 : -0.4))
    expect(at(hug).byRule[7].trigger).toEqual([14])
    const mix = [1.5, -1.2, 1.3, -1.4, 1.1, -1.6, 1.2, -1.3]
    expect(at(mix).byRule[8].trigger).toEqual([7])
  })
  it('per-point arrays of centre and sigma (varying limits)', () => {
    const r = nelsonRules([0.5, 0.9], [0.5, 0.5], [0.1, 0.1], { ruleset: 'western-electric' })
    expect(r.byPoint[1]).toEqual([1])
    expect(r.byPoint[0]).toEqual([])
  })
})

describe('Horizon folding', () => {
  it('splits a value into stacked bands of equal size', () => {
    const near = (a: number[], b: number[]) => {
      expect(a).toHaveLength(b.length)
      a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 12))
    }
    near(horizonBands(0.25, 0.1, 3), [0.1, 0.1, 0.05])
    near(horizonBands(-0.15, 0.1, 3), [-0.1, -0.05, 0])
    near(horizonBands(0.5, 0.1, 2), [0.1, 0.1])
    expect(horizonBands(0, 0.1, 4)).toEqual([0, 0, 0, 0])
    expect(Object.is(horizonBands(-0.05, 0.1, 2)[1], 0)).toBe(true)
  })
})
