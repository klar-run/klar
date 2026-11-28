/**
 * PCA (Jacobi eigen-decomposition) and ternary geometry against published references.
 *
 * PCA references: R 4.x, `prcomp(iris[, 1:4], scale. = TRUE)` and `prcomp(USArrests, scale. = TRUE)`
 * (James, Witten, Hastie & Tibshirani, "An Introduction to Statistical Learning", lab 10.4 / 12.5,
 * reports the USArrests rotation and sdev). Iris is Fisher (1936) / Anderson (1935), as shipped in R
 * `datasets::iris`; USArrests is `datasets::USArrests` (McNeil 1977).
 *
 * Ternary references: USDA Soil Survey Manual (Handbook 18, 2017), ch. 3, texture class definitions.
 */
import { describe, expect, it } from 'vitest'
import { covarianceEllipse, jacobiEigen, pca } from '@/components/charts/science/PCABiplot'
import { classifyTernary, pointInPolygon, ternaryToXY, USDA_SOIL_CLASSES, xyToTernary } from '@/components/charts/science/TernaryPlot'

// prettier-ignore
const IRIS = [
  5.1,3.5,1.4,0.2, 4.9,3.0,1.4,0.2, 4.7,3.2,1.3,0.2, 4.6,3.1,1.5,0.2, 5.0,3.6,1.4,0.2, 5.4,3.9,1.7,0.4, 4.6,3.4,1.4,0.3, 5.0,3.4,1.5,0.2, 4.4,2.9,1.4,0.2, 4.9,3.1,1.5,0.1,
  5.4,3.7,1.5,0.2, 4.8,3.4,1.6,0.2, 4.8,3.0,1.4,0.1, 4.3,3.0,1.1,0.1, 5.8,4.0,1.2,0.2, 5.7,4.4,1.5,0.4, 5.4,3.9,1.3,0.4, 5.1,3.5,1.4,0.3, 5.7,3.8,1.7,0.3, 5.1,3.8,1.5,0.3,
  5.4,3.4,1.7,0.2, 5.1,3.7,1.5,0.4, 4.6,3.6,1.0,0.2, 5.1,3.3,1.7,0.5, 4.8,3.4,1.9,0.2, 5.0,3.0,1.6,0.2, 5.0,3.4,1.6,0.4, 5.2,3.5,1.5,0.2, 5.2,3.4,1.4,0.2, 4.7,3.2,1.6,0.2,
  4.8,3.1,1.6,0.2, 5.4,3.4,1.5,0.4, 5.2,4.1,1.5,0.1, 5.5,4.2,1.4,0.2, 4.9,3.1,1.5,0.2, 5.0,3.2,1.2,0.2, 5.5,3.5,1.3,0.2, 4.9,3.6,1.4,0.1, 4.4,3.0,1.3,0.2, 5.1,3.4,1.5,0.2,
  5.0,3.5,1.3,0.3, 4.5,2.3,1.3,0.3, 4.4,3.2,1.3,0.2, 5.0,3.5,1.6,0.6, 5.1,3.8,1.9,0.4, 4.8,3.0,1.4,0.3, 5.1,3.8,1.6,0.2, 4.6,3.2,1.4,0.2, 5.3,3.7,1.5,0.2, 5.0,3.3,1.4,0.2,
  7.0,3.2,4.7,1.4, 6.4,3.2,4.5,1.5, 6.9,3.1,4.9,1.5, 5.5,2.3,4.0,1.3, 6.5,2.8,4.6,1.5, 5.7,2.8,4.5,1.3, 6.3,3.3,4.7,1.6, 4.9,2.4,3.3,1.0, 6.6,2.9,4.6,1.3, 5.2,2.7,3.9,1.4,
  5.0,2.0,3.5,1.0, 5.9,3.0,4.2,1.5, 6.0,2.2,4.0,1.0, 6.1,2.9,4.7,1.4, 5.6,2.9,3.6,1.3, 6.7,3.1,4.4,1.4, 5.6,3.0,4.5,1.5, 5.8,2.7,4.1,1.0, 6.2,2.2,4.5,1.5, 5.6,2.5,3.9,1.1,
  5.9,3.2,4.8,1.8, 6.1,2.8,4.0,1.3, 6.3,2.5,4.9,1.5, 6.1,2.8,4.7,1.2, 6.4,2.9,4.3,1.3, 6.6,3.0,4.4,1.4, 6.8,2.8,4.8,1.4, 6.7,3.0,5.0,1.7, 6.0,2.9,4.5,1.5, 5.7,2.6,3.5,1.0,
  5.5,2.4,3.8,1.1, 5.5,2.4,3.7,1.0, 5.8,2.7,3.9,1.2, 6.0,2.7,5.1,1.6, 5.4,3.0,4.5,1.5, 6.0,3.4,4.5,1.6, 6.7,3.1,4.7,1.5, 6.3,2.3,4.4,1.3, 5.6,3.0,4.1,1.3, 5.5,2.5,4.0,1.3,
  5.5,2.6,4.4,1.2, 6.1,3.0,4.6,1.4, 5.8,2.6,4.0,1.2, 5.0,2.3,3.3,1.0, 5.6,2.7,4.2,1.3, 5.7,3.0,4.2,1.2, 5.7,2.9,4.2,1.3, 6.2,2.9,4.3,1.3, 5.1,2.5,3.0,1.1, 5.7,2.8,4.1,1.3,
  6.3,3.3,6.0,2.5, 5.8,2.7,5.1,1.9, 7.1,3.0,5.9,2.1, 6.3,2.9,5.6,1.8, 6.5,3.0,5.8,2.2, 7.6,3.0,6.6,2.1, 4.9,2.5,4.5,1.7, 7.3,2.9,6.3,1.8, 6.7,2.5,5.8,1.8, 7.2,3.6,6.1,2.5,
  6.5,3.2,5.1,2.0, 6.4,2.7,5.3,1.9, 6.8,3.0,5.5,2.1, 5.7,2.5,5.0,2.0, 5.8,2.8,5.1,2.4, 6.4,3.2,5.3,2.3, 6.5,3.0,5.5,1.8, 7.7,3.8,6.7,2.2, 7.7,2.6,6.9,2.3, 6.0,2.2,5.0,1.5,
  6.9,3.2,5.7,2.3, 5.6,2.8,4.9,2.0, 7.7,2.8,6.7,2.0, 6.3,2.7,4.9,1.8, 6.7,3.3,5.7,2.1, 7.2,3.2,6.0,1.8, 6.2,2.8,4.8,1.8, 6.1,3.0,4.9,1.8, 6.4,2.8,5.6,2.1, 7.2,3.0,5.8,1.6,
  7.4,2.8,6.1,1.9, 7.9,3.8,6.4,2.0, 6.4,2.8,5.6,2.2, 6.3,2.8,5.1,1.5, 6.1,2.6,5.6,1.4, 7.7,3.0,6.1,2.3, 6.3,3.4,5.6,2.4, 6.4,3.1,5.5,1.8, 6.0,3.0,4.8,1.8, 6.9,3.1,5.4,2.1,
  6.7,3.1,5.6,2.4, 6.9,3.1,5.1,2.3, 5.8,2.7,5.1,1.9, 6.8,3.2,5.9,2.3, 6.7,3.3,5.7,2.5, 6.7,3.0,5.2,2.3, 6.3,2.5,5.0,1.9, 6.5,3.0,5.2,2.0, 6.2,3.4,5.4,2.3, 5.9,3.0,5.1,1.8,
]
const iris = Array.from({ length: 150 }, (_, i) => IRIS.slice(i * 4, i * 4 + 4))

// Murder, Assault, UrbanPop, Rape for the 50 states, alphabetical (Alabama … Wyoming)
// prettier-ignore
const ARRESTS = [
  13.2,236,58,21.2, 10.0,263,48,44.5, 8.1,294,80,31.0, 8.8,190,50,19.5, 9.0,276,91,40.6, 7.9,204,78,38.7, 3.3,110,77,11.1, 5.9,238,72,15.8, 15.4,335,80,31.9, 17.4,211,60,25.8,
  5.3,46,83,20.2, 2.6,120,54,14.2, 10.4,249,83,24.0, 7.2,113,65,21.0, 2.2,56,57,11.3, 6.0,115,66,18.0, 9.7,109,52,16.3, 15.4,249,66,22.2, 2.1,83,51,7.8, 11.3,300,67,27.8,
  4.4,149,85,16.3, 12.1,255,74,35.1, 2.7,72,66,14.9, 16.1,259,44,17.1, 9.0,178,70,28.2, 6.0,109,53,16.4, 4.3,102,62,16.5, 12.2,252,81,46.0, 2.1,57,56,9.5, 7.4,159,89,18.8,
  11.4,285,70,32.1, 11.1,254,86,26.1, 13.0,337,45,16.1, 0.8,45,44,7.3, 7.3,120,75,21.4, 6.6,151,68,20.0, 4.9,159,67,29.3, 6.3,106,72,14.9, 3.4,174,87,8.3, 14.4,279,48,22.5,
  3.8,86,45,12.8, 13.2,188,59,26.9, 12.7,201,80,25.5, 3.2,120,80,22.9, 2.2,48,32,11.2, 8.5,156,63,20.7, 4.0,145,73,26.2, 5.7,81,39,9.3, 2.6,53,66,10.8, 6.8,161,60,15.6,
]
const arrests = Array.from({ length: 50 }, (_, i) => ARRESTS.slice(i * 4, i * 4 + 4))

describe('Jacobi eigen-decomposition', () => {
  it('diagonalises a symmetric matrix: A v = λ v, V orthonormal', () => {
    const A = [
      [4, 1, -2, 2],
      [1, 2, 0, 1],
      [-2, 0, 3, -2],
      [2, 1, -2, -1],
    ]
    const { values, vectors } = jacobiEigen(A)
    // Golub & Van Loan / numpy.linalg.eigh: 6.8446, 2.2685, 1.0844, −2.1975
    expect(values.map((v) => +v.toFixed(4))).toEqual([6.8446, 2.2685, 1.0844, -2.1975])
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 4; i++) {
        const Av = A[i].reduce((s, a, j) => s + a * vectors[j][k], 0)
        expect(Av).toBeCloseTo(values[k] * vectors[i][k], 10)
      }
      for (let l = 0; l < 4; l++) expect(vectors.reduce((s, r) => s + r[k] * r[l], 0)).toBeCloseTo(k === l ? 1 : 0, 10)
    }
  })
})

describe('PCA against R prcomp()', () => {
  it('iris, scale. = TRUE: sdev 1.7084 0.9560 0.3831 0.1439', () => {
    const r = pca(iris, { scale: true })
    expect(r.n).toBe(150)
    // colMeans(iris[,1:4])
    expect(r.center[0]).toBeCloseTo(5.843333, 5)
    expect(r.center[2]).toBeCloseTo(3.758, 5)
    const want = [1.7083611, 0.9560494, 0.3830886, 0.1439265]
    r.sdev.forEach((s, i) => expect(s).toBeCloseTo(want[i], 5))
    expect(r.explained[0]).toBeCloseTo(0.7296, 4)
    expect(r.cumulative[1]).toBeCloseTo(0.9581, 4)
    // rotation PC1: 0.5211 −0.2693 0.5804 0.5649 (R's sign); ours: largest weight positive → same
    const pc1 = r.rotation.map((row) => row[0])
    ;[0.5210659, -0.2693474, 0.5804131, 0.5648565].forEach((w, i) => expect(pc1[i]).toBeCloseTo(w, 5))
    // PC2 is up to sign: R gives −0.3774 −0.9233 −0.0245 −0.0669
    const pc2 = r.rotation.map((row) => Math.abs(row[1]))
    ;[0.37741762, 0.92329566, 0.02449161, 0.06694199].forEach((w, i) => expect(pc2[i]).toBeCloseTo(w, 5))
    // first sample's scores (R: prcomp(...)$x[1, 1:2] = −2.257141, −0.4784238), sign-adjusted per component
    const s0 = r.scores[0]
    expect(Math.abs(s0[0])).toBeCloseTo(2.257141, 5)
    expect(Math.abs(s0[1])).toBeCloseTo(0.4784238, 5)
  })

  it('iris, unscaled: sdev 2.0563 0.4926 0.2797 0.1544', () => {
    const r = pca(iris, { scale: false })
    ;[2.0562689, 0.4926162, 0.2796596, 0.1543862].forEach((w, i) => expect(r.sdev[i]).toBeCloseTo(w, 5))
  })

  it('USArrests, scale. = TRUE: sdev 1.5749 0.9949 0.5971 0.4164 and ISLR rotation', () => {
    const r = pca(arrests, { scale: true })
    ;[7.788, 170.76, 65.54, 21.232].forEach((v, i) => expect(r.center[i]).toBeCloseTo(v, 8))
    ;[1.5748783, 0.9948694, 0.5971291, 0.4164494].forEach((w, i) => expect(r.sdev[i]).toBeCloseTo(w, 5))
    // ISLR: PC1 −0.5359 −0.5832 −0.2782 −0.5434 (all one sign), PC2 0.4182 0.1880 −0.8728 −0.1673
    ;[0.5358995, 0.5831836, 0.2781909, 0.5434321].forEach((w, i) => expect(Math.abs(r.rotation[i][0])).toBeCloseTo(w, 5))
    ;[0.4181809, 0.1879856, 0.8728062, 0.1673186].forEach((w, i) => expect(Math.abs(r.rotation[i][1])).toBeCloseTo(w, 5))
    // sign convention: largest-|weight| positive
    expect(r.rotation[1][0]).toBeGreaterThan(0)
    expect(r.rotation[2][1]).toBeGreaterThan(0)
    // proportion of variance (ISLR: 62.0%, 24.7%, 8.9%, 4.3%)
    ;[0.62006, 0.24744, 0.0891408, 0.0433568].forEach((w, i) => expect(r.explained[i]).toBeCloseTo(w, 4))
    // loadings of a scaled PCA are correlations: each variable's squared loadings sum to 1
    r.loadings.forEach((row) => expect(row.reduce((s, l) => s + l * l, 0)).toBeCloseTo(1, 10))
  })

  it('USArrests, unscaled: sdev 83.7324 14.2124 6.4894 2.4828', () => {
    const r = pca(arrests, { scale: false })
    ;[83.7324, 14.212402, 6.489426, 2.48279].forEach((w, i) => expect(r.sdev[i]).toBeCloseTo(w, 4))
  })

  it('scores are uncorrelated with variance λ; rows with gaps are dropped', () => {
    const r = pca([...iris, [NaN, 1, 2, 3]], { scale: true })
    expect(r.n).toBe(150)
    const m = r.scores.length
    const cov01 = r.scores.reduce((s, x) => s + x[0] * x[1], 0) / (m - 1)
    const var0 = r.scores.reduce((s, x) => s + x[0] * x[0], 0) / (m - 1)
    expect(cov01).toBeCloseTo(0, 10)
    expect(var0).toBeCloseTo(r.eigenvalues[0], 10)
  })
})

describe('coverage ellipse', () => {
  it('uses the χ²(2) quantile −2 ln 0.05 = 5.9915 on the principal axes', () => {
    const xs = [-2, -1, 0, 1, 2, -2, -1, 0, 1, 2]
    const ys = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1]
    const e = covarianceEllipse(xs, ys, 0.95)
    // var(x) = 20/9, var(y) = 2.5/9, cov = 0
    expect(e.cx).toBeCloseTo(0, 12)
    expect(e.cy).toBeCloseTo(0.5, 12)
    expect(e.rx).toBeCloseTo(Math.sqrt(5.991465 * (20 / 9)), 5)
    expect(e.ry).toBeCloseTo(Math.sqrt(5.991465 * (2.5 / 9)), 5)
  })
})

describe('ternary geometry', () => {
  it('maps vertices and the centroid of the unit triangle', () => {
    expect(ternaryToXY(1, 0, 0)).toEqual([0, 0])
    expect(ternaryToXY(0, 1, 0)).toEqual([1, 0])
    const [cx, cy] = ternaryToXY(0, 0, 1)
    expect(cx).toBeCloseTo(0.5, 12)
    expect(cy).toBeCloseTo(Math.sqrt(3) / 2, 12)
    const [gx, gy] = ternaryToXY(1, 1, 1)
    expect(gx).toBeCloseTo(0.5, 12)
    expect(gy).toBeCloseTo(Math.sqrt(3) / 6, 12)
  })

  it('round-trips compositions (any closure, here percentages)', () => {
    for (const [a, b, c] of [
      [40, 40, 20],
      [5, 70, 25],
      [90, 5, 5],
      [33.3, 33.3, 33.4],
      [0, 0, 100],
    ]) {
      const [x, y] = ternaryToXY(a, b, c)
      const t = xyToTernary(x, y)
      expect(t[0]).toBeCloseTo(a / 100, 12)
      expect(t[1]).toBeCloseTo(b / 100, 12)
      expect(t[2]).toBeCloseTo(c / 100, 12)
    }
  })

  it('point-in-polygon (even–odd ray casting)', () => {
    const sq: [number, number][] = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]
    expect(pointInPolygon([1, 1], sq)).toBe(true)
    expect(pointInPolygon([2.5, 1], sq)).toBe(false)
    const notch: [number, number][] = [
      [0, 0],
      [4, 0],
      [4, 4],
      [2, 1],
      [0, 4],
    ]
    expect(pointInPolygon([2, 3], notch)).toBe(false)
    expect(pointInPolygon([3, 2], notch)).toBe(true)
  })

  it('classifies USDA textures (sand, silt, clay %)', () => {
    const cases: [number, number, number, string][] = [
      [40, 40, 20, 'Loam'],
      [92, 4, 4, 'Sand'],
      [82, 12, 6, 'Loamy sand'],
      [65, 25, 10, 'Sandy loam'],
      [20, 65, 15, 'Silt loam'],
      [6, 88, 6, 'Silt'],
      [60, 13, 27, 'Sandy clay loam'],
      [32, 34, 34, 'Clay loam'],
      [10, 56, 34, 'Silty clay loam'],
      [52, 6, 42, 'Sandy clay'],
      [6, 48, 46, 'Silty clay'],
      [20, 20, 60, 'Clay'],
    ]
    for (const [sa, si, cl, want] of cases) expect(classifyTernary(sa, si, cl, USDA_SOIL_CLASSES)?.name, `${sa}/${si}/${cl}`).toBe(want)
  })

  it('the twelve USDA classes tile the triangle (areas sum to the whole)', () => {
    const area = (poly: [number, number][]) => Math.abs(poly.reduce((s, [x, y], i) => s + x * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * y, 0)) / 2
    const total = USDA_SOIL_CLASSES.reduce((s, r) => s + area(r.points.map(([a, b, c]) => ternaryToXY(a, b, c))), 0)
    expect(USDA_SOIL_CLASSES).toHaveLength(12)
    expect(total).toBeCloseTo(Math.sqrt(3) / 4, 10)
  })
})
