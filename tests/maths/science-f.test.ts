/**
 * Climate-stripe anomalies and colour bins, meta-analysis pooling, Egger's test and trim and fill,
 * and the vector-field maths (bilinear interpolation, RK4, derivatives, fixed points, streamlines).
 *
 * References:
 * - Hawkins, "Warming stripes" (2018): anomalies against a reference period on a symmetric
 *   16-colour scale (ColorBrewer RdBu).
 * - Egger et al. (1997), BMJ 315:629: regress y/SE on 1/SE; the intercept measures asymmetry.
 * - Duval & Tweedie (2000), Biometrics 56:455: L0 = (4·Sr − n(n+1)) / (2n − 1), iterated.
 * - DerSimonian & Laird (1986): τ² = max(0, (Q − df) / (Σw − Σw²/Σw)).
 * - Jobard & Lefer (1997), "Creating evenly-spaced streamlines of arbitrary density".
 * Reference numbers for the meta-analysis example were computed independently in plain Python
 * (least squares by the normal equations, ranks with ties averaged), shown in the comments.
 */
import { describe, expect, it } from 'vitest'
import { climateStripesToRows, decadalTrend, decadeMeans, runningMean, stripeAnomalies, stripeBin, warmRank, CLASSIC_STRIPES } from '@/components/charts/science/ClimateStripes'
import { eggerTest, funnelPlotToRows, funnelPoints, l0Estimator, pooledEffect, trimAndFill } from '@/components/charts/science/FunnelPlot'
import { metaAnalysis } from '@/components/charts/science/ForestPlot'
import { bilinearField, classifyFixedPoint, evenStreamlines, fieldDerivatives, findFixedPoints, rk4Step, vectorFieldToRows, type FieldFn } from '@/components/charts/science/VectorField'
import { hareLynx, LV, mindfulnessTrials, skagerrakWind } from '@/pages/charts/advanced/science-f-data'

/* ------------------------------------------------------------------ */
/*  Climate stripes                                                    */
/* ------------------------------------------------------------------ */

describe('climate stripes', () => {
  const data = [
    { year: 2003, value: 9 },
    { year: 2000, value: 6 },
    { year: 2001, value: 8 },
    { year: 2002, value: 7 },
    { year: 2004, value: 10 },
  ]

  it('sorts by year and takes anomalies against the reference-period mean', () => {
    // 2000–2002 mean = (6 + 8 + 7) / 3 = 7
    const { rows, mean } = stripeAnomalies(data, [2000, 2002])
    expect(mean).toBe(7)
    expect(rows.map((r) => r.year)).toEqual([2000, 2001, 2002, 2003, 2004])
    expect(rows.map((r) => r.anomaly)).toEqual([-1, 1, 0, 2, 3])
    // without a baseline the values are the anomalies
    expect(stripeAnomalies(data).rows.map((r) => r.anomaly)).toEqual([6, 8, 7, 9, 10])
    expect(climateStripesToRows(data, [2000, 2002])[3]).toEqual({ year: 2003, value: 9, anomaly: 2 })
  })

  it('bins anomalies into 16 equal steps across ±limit, saturating outside', () => {
    expect(CLASSIC_STRIPES).toHaveLength(16)
    // (a / L + 1) / 2 · 16: −L → 0, 0 → 8, just below 0 → 7, +L → clamps to 15
    expect(stripeBin(-1, 1)).toBe(0)
    expect(stripeBin(-0.001, 1)).toBe(7)
    expect(stripeBin(0, 1)).toBe(8)
    expect(stripeBin(0.5, 1)).toBe(12)
    expect(stripeBin(1, 1)).toBe(15)
    expect(stripeBin(-3, 1)).toBe(0)
    expect(stripeBin(9, 1)).toBe(15)
  })

  it('decade means, ranks and running means', () => {
    const { rows } = stripeAnomalies([
      { year: 1998, value: 1 },
      { year: 1999, value: 3 },
      { year: 2000, value: 2 },
      { year: 2001, value: 6 },
    ])
    expect(decadeMeans(rows)).toEqual([
      { decade: 1990, mean: 2, n: 2 },
      { decade: 2000, mean: 4, n: 2 },
    ])
    expect(rows.map((_, i) => warmRank(rows, i))).toEqual([4, 2, 3, 1])
    // window 3, centred, shrinking at the ends: [ (1+3)/2, (1+3+2)/3, (3+2+6)/3, (2+6)/2 ]
    const m = runningMean([1, 3, 2, 6], 3)
    expect(m[0]).toBeCloseTo(2, 12)
    expect(m[1]).toBeCloseTo(2, 12)
    expect(m[2]).toBeCloseTo(11 / 3, 12)
    expect(m[3]).toBeCloseTo(4, 12)
  })

  it('trend per decade is ten times the least-squares slope', () => {
    // anomaly = 0.03 · (year − 2000): slope 0.03 / yr → 0.3 / decade, exact fit
    const rows = Array.from({ length: 21 }, (_, i) => ({ year: 2000 + i, value: 0.03 * i, anomaly: 0.03 * i }))
    const t = decadalTrend(rows, 2005)!
    expect(t.perDecade).toBeCloseTo(0.3, 10)
    expect(t.n).toBe(16)
    expect(t.from).toBe(2005)
    expect(t.ci).toBeCloseTo(0, 8)
  })
})

/* ------------------------------------------------------------------ */
/*  Funnel plot                                                        */
/* ------------------------------------------------------------------ */

const Y = [0.1, 0.3, 0.35, 0.65, 0.45, 0.15, 0.9, 0.6]
const SE = [0.1, 0.12, 0.15, 0.3, 0.2, 0.08, 0.4, 0.25]

describe('pooling', () => {
  it('fixed effect and DerSimonian–Laird random effects', () => {
    // Python: FE 0.2415953585 (SE 0.0483086150), Q 11.7786899508, τ² 0.0144858134, RE 0.2971587230 (SE 0.0712433545)
    const fe = pooledEffect(Y, SE, 'fixed')
    expect(fe.estimate).toBeCloseTo(0.2415953585, 9)
    expect(fe.se).toBeCloseTo(0.048308615, 9)
    expect(fe.Q).toBeCloseTo(11.7786899508, 8)
    expect(fe.tau2).toBe(0)
    const re = pooledEffect(Y, SE, 'random')
    expect(re.tau2).toBeCloseTo(0.0144858134, 9)
    expect(re.estimate).toBeCloseTo(0.297158723, 9)
    expect(re.se).toBeCloseTo(0.0712433545, 9)
    expect(re.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
  })

  it('agrees with the forest plot’s pooling when SEs come from 95% limits', () => {
    const studies = Y.map((y, i) => ({ label: `S${i}`, estimate: y, lo: y - 1.959964 * SE[i], hi: y + 1.959964 * SE[i] }))
    const pts = funnelPoints(studies)
    pts.forEach((p, i) => expect(p.se).toBeCloseTo(SE[i], 10))
    const fp = metaAnalysis(studies, false, 'random')
    const ours = pooledEffect(
      pts.map((p) => p.y),
      pts.map((p) => p.se),
      'random',
    )
    expect(ours.estimate).toBeCloseTo(fp.estimate, 10)
    expect(ours.tau2).toBeCloseTo(fp.tau2, 10)
    expect(ours.I2).toBeCloseTo(fp.I2, 10)
  })

  it('ratio measures are pooled on the log scale', () => {
    const pts = funnelPoints([{ label: 'a', estimate: Math.E, lo: Math.exp(1 - 1.959964 * 0.2), hi: Math.exp(1 + 1.959964 * 0.2) }], true)
    expect(pts[0].y).toBeCloseTo(1, 12)
    expect(pts[0].se).toBeCloseTo(0.2, 10)
    const rows = funnelPlotToRows([{ label: 'a', estimate: 2, se: 0.1 }], { log: true })
    expect(rows[0].lower95).toBeCloseTo(2 * Math.exp(-0.1959964), 5)
    expect(rows[0].weight).toBe(1)
  })
})

describe("Egger's test", () => {
  it('matches least squares of y/SE on 1/SE', () => {
    // Python: intercept 2.5686227094, slope −0.0721142995, SE 0.3476514350, t 7.3885002350 (df 6)
    const e = eggerTest(Y, SE)!
    expect(e.intercept).toBeCloseTo(2.5686227094, 9)
    expect(e.slope).toBeCloseTo(-0.0721142995, 9)
    expect(e.se).toBeCloseTo(0.347651435, 9)
    expect(e.t).toBeCloseTo(7.388500235, 8)
    expect(e.df).toBe(6)
    expect(e.p).toBeLessThan(0.001)
    // t(0.975, 6) = 2.446912
    expect((e.hi - e.intercept) / e.se).toBeCloseTo(2.446912, 5)
  })

  it('a symmetric funnel has intercept 0', () => {
    // pairs mirrored about 0.2 at each SE: z = y/se = 0.2/se ± d/se, symmetric about the line through the origin
    const ys = [0.2, 0.3, 0.1, 0.45, -0.05, 0.6, -0.2]
    const ses = [0.05, 0.1, 0.1, 0.2, 0.2, 0.3, 0.3]
    const e = eggerTest(ys, ses)!
    expect(e.intercept).toBeCloseTo(0, 10)
    expect(e.slope).toBeCloseTo(0.2, 10)
    expect(eggerTest([1, 2], [0.1, 0.2])).toBeNull()
  })
})

describe('trim and fill', () => {
  it('L0 is (4·Sr − n(n+1)) / (2n − 1) with tied ranks averaged', () => {
    // |d| = .5 .5 1.5 1.5 2.5 2.5 → ranks 1.5 1.5 3.5 3.5 5.5 5.5; positives .5 1.5 2.5 → Sr = 10.5 → L0 = 0
    expect(l0Estimator([-2.5, -1.5, -0.5, 0.5, 1.5, 2.5])).toBeCloseTo(0, 12)
    // all positive: Sr = n(n+1)/2 = 15, n = 5 → (60 − 30) / 9
    expect(l0Estimator([1, 2, 3, 4, 5])).toBeCloseTo(30 / 9, 12)
  })

  it('iterates to k0 = 4 on the asymmetric example and mirrors the trimmed studies', () => {
    // Python: θ 0.2416 → L0 3.20 (k0 3) → θ 0.2052, L0 3.73 (k0 4) → θ 0.1886491557, L0 4.00 (k0 4) stop.
    // Weighted slope of y on SE is +2.57, so the missing studies are on the left.
    const t = trimAndFill(Y, SE, { model: 'fixed' })
    expect(t.side).toBe('left')
    expect(t.k0).toBe(4)
    expect(t.iterations).toBe(3)
    expect(t.filled.map((f) => f.y)).toEqual(
      [-0.0727016886, -0.2227016886, -0.2727016886, -0.5227016886].map((v) => expect.closeTo(v, 9)),
    )
    expect(t.filled.map((f) => f.se)).toEqual([0.2, 0.25, 0.3, 0.4])
    // fixed effect: the filled set is symmetric about θ, so the adjusted estimate is θ
    expect(t.adjusted.estimate).toBeCloseTo(0.1886491557, 9)
  })

  it('works on the right by symmetry, and imputes nothing when symmetric', () => {
    const t = trimAndFill(
      Y.map((v) => -v),
      SE,
      { model: 'fixed' },
    )
    expect(t.side).toBe('right')
    expect(t.k0).toBe(4)
    expect(t.adjusted.estimate).toBeCloseTo(-0.1886491557, 9)
    const s = trimAndFill([-0.3, -0.1, 0.1, 0.3, 0], [0.2, 0.1, 0.1, 0.2, 0.05], { side: 'left' })
    expect(s.k0).toBe(0)
    expect(s.filled).toEqual([])
  })

  it('the demo mindfulness trials are visibly asymmetric', () => {
    const pts = funnelPoints(mindfulnessTrials)
    const e = eggerTest(
      pts.map((p) => p.y),
      pts.map((p) => p.se),
    )!
    expect(e.intercept).toBeGreaterThan(0.5)
    expect(
      trimAndFill(
        pts.map((p) => p.y),
        pts.map((p) => p.se),
      ).k0,
    ).toBeGreaterThan(0)
  })
})

/* ------------------------------------------------------------------ */
/*  Vector field                                                       */
/* ------------------------------------------------------------------ */

describe('vector field maths', () => {
  it('bilinear interpolation is exact on nodes and linear fields; null outside or at gaps', () => {
    // u = 2x + y, v = x − 3y on x ∈ {0, 1, 3}, y ∈ {0, 2}: bilinear reproduces linear fields exactly
    const x = [0, 1, 3]
    const y = [0, 2]
    const f = bilinearField({ x, y, u: y.map((b) => x.map((a) => 2 * a + b)), v: y.map((b) => x.map((a) => a - 3 * b)) })
    expect(f(1, 2)).toEqual([4, -5])
    const q = f(2.2, 0.7)!
    expect(q[0]).toBeCloseTo(5.1, 12)
    expect(q[1]).toBeCloseTo(0.1, 12)
    expect(f(-0.1, 1)).toBeNull()
    expect(f(1, 2.01)).toBeNull()
    // bilinear (not linear) in a cell: u = xy at the corners of [0,1]² → u(½, ½) = ¼
    const g = bilinearField({ x: [0, 1], y: [0, 1], u: [[0, 0], [0, 1]], v: [[0, 0], [0, 0]] })
    expect(g(0.5, 0.5)![0]).toBeCloseTo(0.25, 12)
    const gap = bilinearField({ x: [0, 1], y: [0, 1], u: [[0, null], [0, 1]], v: [[0, 0], [0, 0]] })
    expect(gap(0.5, 0.5)).toBeNull()
  })

  it('RK4 step matches the Taylor series of eˣ to fifth order', () => {
    // dx/dt = x from 1 with h = 0.1: RK4 gives 1 + h + h²/2 + h³/6 + h⁴/24
    const p = rk4Step((a, b) => [a, b], [1, 0], 0.1)!
    expect(p[0]).toBeCloseTo(1 + 0.1 + 0.005 + 0.1 ** 3 / 6 + 0.1 ** 4 / 24, 14)
  })

  it('RK4 keeps a rotation on its circle', () => {
    const rot: FieldFn = (x, y) => [-y, x]
    let p: [number, number] = [1, 0]
    const n = 628
    for (let k = 0; k < n; k++) p = rk4Step(rot, p, (2 * Math.PI) / n)!
    expect(Math.hypot(p[0], p[1])).toBeCloseTo(1, 9)
    expect(p[0]).toBeCloseTo(1, 7)
    expect(p[1]).toBeCloseTo(0, 7)
  })

  it('divergence and curl of a linear field are a + d and c − b', () => {
    // u = 2x + 5y, v = −3x + 4y → div 6, curl −8
    const d = fieldDerivatives((x, y) => [2 * x + 5 * y, -3 * x + 4 * y], 0.3, -1.2, 1e-3)!
    expect(d.divergence).toBeCloseTo(6, 8)
    expect(d.curl).toBeCloseTo(-8, 8)
  })

  it('classifies fixed points on the trace–determinant plane', () => {
    expect(classifyFixedPoint([[1, 0], [0, -1]])).toBe('saddle')
    expect(classifyFixedPoint([[0, -1], [1, 0]])).toBe('centre')
    expect(classifyFixedPoint([[-1, 0], [0, -2]])).toBe('stable node')
    expect(classifyFixedPoint([[2, 0], [0, 1]])).toBe('unstable node')
    expect(classifyFixedPoint([[-0.2, -1], [1, -0.2]])).toBe('stable spiral')
    expect(classifyFixedPoint([[0.2, -1], [1, 0.2]])).toBe('unstable spiral')
  })

  it('finds both Lotka–Volterra fixed points: extinction (saddle) and coexistence (centre)', () => {
    const fp = findFixedPoints(hareLynx, [0, 90], [0, 52])
    expect(fp).toHaveLength(2)
    const o = fp.find((p) => p.x < 1)!
    const c = fp.find((p) => p.x > 1)!
    expect(o.kind).toBe('saddle')
    expect(o.x).toBeCloseTo(0, 6)
    expect(o.y).toBeCloseTo(0, 6)
    expect(c.kind).toBe('centre')
    expect(c.x).toBeCloseTo(LV.gamma / LV.delta, 6)
    expect(c.y).toBeCloseTo(LV.alpha / LV.beta, 6)
  })

  it('evenly spaced streamlines of a uniform flow are parallel and one separation apart', () => {
    const lines = evenStreamlines(() => [1, 0], 200, 100, { dsep: 10 })
    const ys = lines.map((l) => l.points[0][1]).sort((a, b) => a - b)
    for (const l of lines) {
      const y0 = l.points[0][1]
      for (const p of l.points) expect(p[1]).toBeCloseTo(y0, 9)
      // each spans the box from edge to edge
      expect(l.points[0][0]).toBeLessThan(2)
      expect(l.points[l.points.length - 1][0]).toBeGreaterThan(198)
    }
    // lines at 50 ± 10k inside [0, 100]: 0, 10, …, 100 → 11
    expect(ys.length).toBe(11)
    for (let k = 1; k < ys.length; k++) expect(ys[k] - ys[k - 1]).toBeCloseTo(10, 9)
  })

  it('streamlines of a rotation are closed circles that never cross', () => {
    const lines = evenStreamlines((x, y) => [-(y - 60), x - 60], 120, 120, { dsep: 12 })
    expect(lines.length).toBeGreaterThan(3)
    for (const l of lines) {
      const r = l.points.map((p) => Math.hypot(p[0] - 60, p[1] - 60))
      const r0 = r[0]
      // circles that fit inside the box keep their radius
      if (r0 < 55) r.forEach((v) => expect(Math.abs(v - r0)).toBeLessThan(0.05))
    }
    const radii = lines.map((l) => Math.hypot(l.points[0][0] - 60, l.points[0][1] - 60)).filter((r) => r < 55).sort((a, b) => a - b)
    for (let k = 1; k < radii.length; k++) expect(radii[k] - radii[k - 1]).toBeGreaterThan(12 * 0.5 - 1e-9)
  })

  it('rows: grid nodes for gridded data, a sample grid for functions', () => {
    const rows = vectorFieldToRows(skagerrakWind)
    expect(rows.length).toBeGreaterThan(500)
    expect(rows.every((r) => Number.isFinite(r.speed))).toBe(true)
    const fr = vectorFieldToRows((x, y) => [x, y], [0, 1], [0, 2], 3, 3)
    expect(fr).toHaveLength(9)
    expect(fr[8]).toEqual({ x: 1, y: 2, u: 1, v: 2, speed: +Math.hypot(1, 2).toFixed(6) })
  })
})
