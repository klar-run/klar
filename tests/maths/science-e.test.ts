/**
 * Classifier curves, confusion statistics, 2-D KDE + marching squares and UpSet intersections.
 *
 * References:
 * - scikit-learn 1.5 docs: `roc_curve` / `roc_auc_score` / `average_precision_score` /
 *   `precision_recall_curve` examples (y = [0, 0, 1, 1], s = [0.1, 0.4, 0.35, 0.8]) and
 *   `confusion_matrix` example (y_true = [2, 0, 2, 2, 0, 1], y_pred = [0, 0, 2, 2, 0, 2]).
 * - Cohen's κ textbook example (Wikipedia, "Cohen's kappa": 50 grant proposals, κ = 0.4).
 * - Scott (1992), Multivariate Density Estimation: h = σ · n^(−1/(d+4)), the SciPy gaussian_kde default.
 * - UpSet (Lex et al., 2014): exclusive intersections, each element counted once.
 * Other values are worked by hand in the comments.
 */
import { describe, expect, it } from 'vitest'
import { auc, averagePrecision, evaluateClassifier, prCurve, rocAuc, rocCurve } from '@/components/charts/science/RocPrCurve'
import { cohenKappa, confusionFromPairs, confusionMatrixToRows, confusionStats, normalizeConfusion } from '@/components/charts/science/ConfusionMatrix'
import { contourRings, gridAt, hdrThresholds, kde2d, ringArea, scottBandwidth2d } from '@/components/charts/science/ContourDensity'
import { membershipToSets, upSetPlotToRows, upsetIntersections } from '@/components/charts/science/UpSetPlot'
import { seeded } from '@/lib/format'

const close = (a: number[], b: number[], d = 10) => b.forEach((v, i) => expect(a[i]).toBeCloseTo(v, d))

describe('ROC curve', () => {
  const y = [0, 0, 1, 1]
  const s = [0.1, 0.4, 0.35, 0.8]

  it('matches scikit-learn roc_curve on its documented example', () => {
    const c = rocCurve(s, y)
    close(c.map((p) => p.fpr), [0, 0, 0.5, 0.5, 1])
    close(c.map((p) => p.tpr), [0, 0.5, 0.5, 1, 1])
    expect(c.map((p) => p.threshold)).toEqual([Infinity, 0.8, 0.4, 0.35, 0.1])
  })

  it('AUC by the trapezoid rule: 0.75 (roc_auc_score)', () => {
    expect(rocAuc(s, y)).toBeCloseTo(0.75, 12)
    expect(auc([0, 0.5, 1], [0, 0.5, 1])).toBeCloseTo(0.5, 12)
    // decreasing x gives the same area
    expect(auc([1, 0.5, 0], [1, 0.5, 0])).toBeCloseTo(0.5, 12)
  })

  it('handles tied scores with one diagonal step, AUC counting ties as ½', () => {
    // pos {0.9, 0.5, 0.2}, neg {0.5, 0.2}: vertices (0,0) (0,⅓) (½,⅔) (1,1)
    const yt = [0, 1, 0, 1, 1]
    const st = [0.5, 0.5, 0.2, 0.9, 0.2]
    const c = rocCurve(st, yt)
    close(c.map((p) => p.fpr), [0, 0, 0.5, 1])
    close(c.map((p) => p.tpr), [0, 1 / 3, 2 / 3, 1])
    // Mann–Whitney: (2 + 1 + ½ + 0 + ½) / 6 = 4/6
    expect(rocAuc(st, yt)).toBeCloseTo(2 / 3, 12)
  })

  it('AUC equals the Mann–Whitney U statistic / (P·N) on random scores with ties', () => {
    const r = seeded(11)
    const lab = Array.from({ length: 400 }, () => (r() < 0.3 ? 1 : 0))
    const sc = lab.map((l) => Math.round((r() + l * 0.4) * 20) / 20) // rounded: many ties
    let u = 0
    let P = 0
    let N = 0
    for (let i = 0; i < sc.length; i++) {
      if (lab[i]) P++
      else N++
      if (!lab[i]) continue
      for (let j = 0; j < sc.length; j++) if (!lab[j]) u += sc[i] > sc[j] ? 1 : sc[i] === sc[j] ? 0.5 : 0
    }
    expect(rocAuc(sc, lab)).toBeCloseTo(u / (P * N), 12)
  })

  it('degenerate inputs give finite curves', () => {
    expect(rocCurve([], [])).toEqual([{ threshold: Infinity, fpr: 0, tpr: 0, tp: 0, fp: 0 }])
    const allNeg = rocCurve([0.2, 0.7], [0, 0])
    expect(allNeg.every((p) => Number.isFinite(p.tpr) && Number.isFinite(p.fpr))).toBe(true)
    expect(rocAuc([0.2, 0.7], [0, 0])).toBe(0)
  })
})

describe('precision–recall and average precision', () => {
  const y = [0, 0, 1, 1]
  const s = [0.1, 0.4, 0.35, 0.8]

  it('matches precision_recall_curve (reversed, without the appended end point)', () => {
    const pr = prCurve(s, y)
    // sklearn: precision [0.5, 0.667, 0.5, 1, 1], recall [1, 1, 0.5, 0.5, 0], thresholds [0.1, 0.35, 0.4, 0.8]
    close(pr.map((p) => p.precision), [1, 0.5, 2 / 3, 0.5])
    close(pr.map((p) => p.recall), [0.5, 0.5, 1, 1])
    expect(pr.map((p) => p.threshold)).toEqual([0.8, 0.4, 0.35, 0.1])
  })

  it('AP is step-wise: 0.8333 (average_precision_score)', () => {
    expect(averagePrecision(prCurve(s, y))).toBeCloseTo(5 / 6, 12)
  })

  it('AP with ties: ⅓·1 + ⅓·⅔ + ⅓·⅗ = 34/45', () => {
    expect(averagePrecision(prCurve([0.5, 0.5, 0.2, 0.9, 0.2], [0, 1, 0, 1, 1]))).toBeCloseTo(34 / 45, 12)
  })

  it('operating point and best F1', () => {
    const e = evaluateClassifier(s, y)
    expect(e.auc).toBeCloseTo(0.75, 12)
    expect(e.ap).toBeCloseTo(5 / 6, 12)
    const o = e.at(0.4) // flags 0.8 (pos) and 0.4 (neg)
    expect([o.tp, o.fp, o.fn, o.tn]).toEqual([1, 1, 1, 1])
    expect(o.precision).toBeCloseTo(0.5, 12)
    expect(o.f1).toBeCloseTo(0.5, 12)
    expect(o.flagged).toBeCloseTo(0.5, 12)
    // between distinct scores: same as the next score up
    expect(e.at(0.37)).toMatchObject({ tp: 1, fp: 1 })
    expect(e.at(0.35)).toMatchObject({ tp: 2, fp: 1 })
    // nothing flagged: precision undefined, recall 0
    const none = e.at(0.9)
    expect(Number.isNaN(none.precision)).toBe(true)
    expect(none.recall).toBe(0)
    // F1: 0.8 → ⅔, 0.4 → ½, 0.35 → 0.8 (P ⅔, R 1), 0.1 → ⅔
    expect(e.bestF1?.threshold).toBe(0.35)
    expect(e.bestF1?.f1).toBeCloseTo(0.8, 12)
  })
})

describe('confusion matrix statistics', () => {
  const yTrue = ['2', '0', '2', '2', '0', '1']
  const yPred = ['0', '0', '2', '2', '0', '2']
  const { classes, matrix } = confusionFromPairs(
    yTrue.map((a, i) => [a, yPred[i]] as [string, string]),
    ['0', '1', '2'],
  )

  it('builds the matrix from pairs (scikit-learn confusion_matrix example)', () => {
    expect(classes).toEqual(['0', '1', '2'])
    expect(matrix).toEqual([
      [2, 0, 0],
      [0, 0, 1],
      [1, 0, 2],
    ])
    // unknown labels are appended
    expect(confusionFromPairs([['a', 'b']], ['a']).classes).toEqual(['a', 'b'])
  })

  it('per-class precision / recall / F1, macro and weighted F1 (classification_report)', () => {
    const s = confusionStats(matrix)
    expect(s.n).toBe(6)
    expect(s.accuracy).toBeCloseTo(4 / 6, 12)
    close(s.perClass.map((c) => c.precision), [2 / 3, 0, 2 / 3])
    close(s.perClass.map((c) => c.recall), [1, 0, 2 / 3])
    close(s.perClass.map((c) => c.f1), [0.8, 0, 2 / 3])
    expect(s.macroF1).toBeCloseTo((0.8 + 2 / 3) / 3, 12) // 0.48889
    expect(s.weightedF1).toBeCloseTo(0.6, 12) // (0.8·2 + 0 + ⅔·3) / 6
  })

  it("Cohen's κ: 9/21 here (cohen_kappa_score) and 0.4 for the textbook 2×2", () => {
    // pₒ = 4/6, pₑ = (2·3 + 1·0 + 3·3) / 36 = 15/36 → κ = (24 − 15)/(36 − 15)
    expect(cohenKappa(matrix)).toBeCloseTo(9 / 21, 12)
    expect(cohenKappa([[20, 5], [10, 15]])).toBeCloseTo(0.4, 12)
    expect(cohenKappa([[5, 0], [0, 5]])).toBe(1)
    expect(cohenKappa([[3]])).toBe(1)
    expect(cohenKappa([])).toBe(0)
  })

  it('normalises by row (recall) and column (precision); empty columns stay 0', () => {
    const r = normalizeConfusion(matrix, 'row')
    close(r.flat(), [1, 0, 0, 0, 0, 1, 1 / 3, 0, 2 / 3])
    const c = normalizeConfusion(matrix, 'column')
    close(c.flat(), [2 / 3, 0, 0, 0, 0, 1 / 3, 1 / 3, 0, 2 / 3])
    const rows = confusionMatrixToRows(classes, matrix)
    expect(rows).toHaveLength(9)
    expect(rows[5]).toMatchObject({ actual: '1', predicted: '2', count: 1, ofActual: 1 })
  })
})

describe('2-D kernel density (Scott bandwidth, Gaussian product kernel)', () => {
  it("Scott's rule: σ · n^(−1/6) per axis", () => {
    const pts: [number, number][] = [1, 2, 3, 4, 5].map((v) => [v, 2 * v])
    const [hx, hy] = scottBandwidth2d(pts)
    // sd(1..5) = 1.5811, 5^(−1/6) = 0.76472
    expect(hx).toBeCloseTo(1.20914, 4)
    expect(hy).toBeCloseTo(2.41829, 4)
    expect(scottBandwidth2d([[1, 1]])).toEqual([1, 1])
  })

  it('a single point gives the bivariate normal density', () => {
    const g = kde2d([[0, 0]], { x: [-2, 2], y: [-2, 2], nx: 5, ny: 5, bandwidth: [1, 1] })
    expect(g.values[2 * 5 + 2]).toBeCloseTo(1 / (2 * Math.PI), 10)
    expect(g.values[2 * 5 + 3]).toBeCloseTo(Math.exp(-0.5) / (2 * Math.PI), 10)
    expect(g.values[3 * 5 + 3]).toBeCloseTo(Math.exp(-1) / (2 * Math.PI), 10)
    expect(g.max).toBeCloseTo(1 / (2 * Math.PI), 10)
    expect(gridAt(g, 0.5, 0)).toBeCloseTo((1 / (2 * Math.PI) + Math.exp(-0.5) / (2 * Math.PI)) / 2, 10)
    expect(gridAt(g, 5, 0)).toBe(0)
  })

  it('integrates to 1 on a wide grid', () => {
    const g = kde2d(
      [
        [0, 0],
        [1, 1.5],
        [-0.5, 0.4],
      ],
      { x: [-6, 7], y: [-6, 7.5], nx: 131, ny: 136, bandwidth: [0.8, 0.6] },
    )
    const dx = 13 / 130
    const dy = 13.5 / 135
    let s = 0
    for (const v of g.values) s += v
    expect(s * dx * dy).toBeCloseTo(1, 3)
  })

  it('HDR thresholds hold the requested mass', () => {
    expect(hdrThresholds([1, 4, 2, 3], [0.5, 0.9, 1])).toEqual([3, 2, 1])
    expect(hdrThresholds([0, 0], [0.5])).toEqual([0])
  })
})

describe('marching squares', () => {
  const N = 41
  const field = (f: (x: number, y: number) => number) => {
    const v = new Float64Array(N * N)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) v[j * N + i] = f(i, j)
    return v
  }
  const cone = field((x, y) => 15 - Math.hypot(x - 20, y - 20))

  it('contours a cone in a circle of the right radius', () => {
    const rings = contourRings(cone, N, N, 5)
    expect(rings).toHaveLength(1)
    for (const [x, y] of rings[0]) expect(Math.abs(Math.hypot(x - 20, y - 20) - 10)).toBeLessThan(0.03)
    expect(Math.abs(ringArea(rings[0]))).toBeCloseTo(Math.PI * 100, -0.5)
    expect(Math.abs(Math.abs(ringArea(rings[0])) - Math.PI * 100) / (Math.PI * 100)).toBeLessThan(0.01)
  })

  it('nothing above the peak; the whole grid below the floor (border ring)', () => {
    expect(contourRings(cone, N, N, 16)).toEqual([])
    const all = contourRings(cone, N, N, -100)
    expect(all).toHaveLength(1)
    expect(Math.abs(ringArea(all[0]))).toBeCloseTo(40 * 40, 8)
  })

  it('an annulus gives an outer ring and a hole', () => {
    const ring = field((x, y) => -Math.abs(Math.hypot(x - 20, y - 20) - 10))
    const rs = contourRings(ring, N, N, -2)
    expect(rs).toHaveLength(2)
    const radii = rs.map((r) => Math.sqrt(Math.abs(ringArea(r)) / Math.PI)).sort((a, b) => a - b)
    expect(radii[0]).toBeCloseTo(8, 1)
    expect(radii[1]).toBeCloseTo(12, 1)
  })

  it('resolves saddles by the cell mean', () => {
    // TL = BR = 1, TR = BL = 0: mean 0.5
    const v = [1, 0, 0, 1]
    expect(contourRings(v, 2, 2, 0.5)).toHaveLength(1) // centre inside: corners joined
    expect(contourRings(v, 2, 2, 0.6)).toHaveLength(2) // centre outside: two islands
  })
})

describe('UpSet intersections', () => {
  const sets = [
    { name: 'A', members: ['1', '2', '3', '4', '5', '1'] },
    { name: 'B', members: ['4', '5', '6'] },
    { name: 'C', members: ['5', '6', '7', '8'] },
  ]

  it('counts each element once, in its exact combination', () => {
    const r = upsetIntersections(sets)
    expect(r.total).toBe(8)
    expect(r.sets.map((s) => s.size)).toEqual([5, 3, 4])
    expect(r.intersections.map((g) => [g.sets.join(''), g.size])).toEqual([
      ['0', 3],
      ['2', 2],
      ['01', 1],
      ['12', 1],
      ['012', 1],
    ])
    expect(r.intersections.reduce((s, g) => s + g.size, 0)).toBe(r.total)
    expect(r.intersections[4].elements).toEqual(['5'])
  })

  it('sorts by degree, filters by size and keeps the top N', () => {
    expect(upsetIntersections(sets, { sortBy: 'degree' }).intersections.map((g) => g.sets.join(''))).toEqual(['0', '2', '01', '12', '012'])
    const f = upsetIntersections(sets, { minSize: 2 })
    expect(f.intersections.map((g) => g.sets.join(''))).toEqual(['0', '2'])
    expect(f.hidden).toEqual({ intersections: 3, elements: 3 })
    const t = upsetIntersections(sets, { top: 1 })
    expect(t.intersections).toHaveLength(1)
    expect(t.hidden).toEqual({ intersections: 4, elements: 5 })
  })

  it('builds sets from a membership matrix; rows for export', () => {
    const s = membershipToSets({ x: ['A', 'B'], y: ['B'], z: [] })
    expect(s).toEqual([
      { name: 'A', members: ['x'] },
      { name: 'B', members: ['x', 'y'] },
    ])
    const rows = upSetPlotToRows(sets)
    expect(rows[0]).toEqual({ intersection: 'A', degree: 1, size: 3, share: 3 / 8 })
    expect(rows[4].intersection).toBe('A ∩ B ∩ C')
    expect(upsetIntersections([]).intersections).toEqual([])
  })
})
