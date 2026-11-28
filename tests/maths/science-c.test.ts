/**
 * Genomics charts: Benjamini–Hochberg q-values, the genomic inflation factor λ, distance
 * clumping of GWAS loci and hierarchical clustering.
 *
 * Reference values: R `p.adjust(p, "BH")`, `median(qchisq(p, 1, lower.tail = FALSE)) / qchisq(0.5, 1)`
 * and `hclust(dist(x), method)` (ward = "ward.D2"). They were reproduced with statsmodels
 * `multipletests(method = "fdr_bh")`, scipy `chi2.isf` and scipy `linkage` (which implement the
 * same definitions as R) and the small examples were also worked by hand.
 */
import { describe, expect, it } from 'vitest'
import { bhAdjust, volcanoPlotToRows } from '@/components/charts/science/VolcanoPlot'
import { genomicLambda, manhattanPeaks, type ManhattanPoint } from '@/components/charts/science/ManhattanPlot'
import { hclust, zScoreRows } from '@/components/charts/science/ClusteredHeatmap'
import { gridIndex, placeLabels, sciP } from '@/components/charts/science/science-c-util'
import { sciFormat } from '@/components/charts/science/parts'
import { chi2Sf, rng } from '@/components/charts/science/util'

describe('Benjamini–Hochberg (R p.adjust "BH")', () => {
  it('matches R on a mixed vector (ties, unsorted input)', () => {
    const p = [0.01, 0.02, 0.03, 0.04, 0.05, 0.5, 0.001, 0.0001, 0.2, 0.8, 0.04, 0.049]
    // R> p.adjust(p, "BH")
    const want = [0.04, 0.06, 0.0666666667, 0.0666666667, 0.0666666667, 0.5454545455, 0.006, 0.0012, 0.24, 0.8, 0.0666666667, 0.0666666667]
    bhAdjust(p).forEach((q, i) => expect(q).toBeCloseTo(want[i], 9))
  })

  it('is monotone in p, never below p, capped at 1, and ignores NaN in n', () => {
    const R = rng(7)
    const p = Array.from({ length: 2000 }, () => R.uniform() ** 3)
    const q = bhAdjust(p)
    const idx = p.map((_, i) => i).sort((a, b) => p[a] - p[b])
    for (let k = 1; k < idx.length; k++) expect(q[idx[k]]).toBeGreaterThanOrEqual(q[idx[k - 1]] - 1e-15)
    q.forEach((v, i) => {
      expect(v).toBeGreaterThanOrEqual(p[i])
      expect(v).toBeLessThanOrEqual(1)
    })
    // R> p.adjust(c(0.01, NA, 0.04), "BH")  → 0.02 NA 0.04
    const withNa = bhAdjust([0.01, NaN, 0.04])
    expect(withNa[0]).toBeCloseTo(0.02, 12)
    expect(withNa[1]).toBeNaN()
    expect(withNa[2]).toBeCloseTo(0.04, 12)
  })

  it('volcano rows call genes from q and |log2FC|', () => {
    const rows = volcanoPlotToRows(
      [
        { gene: 'A', log2fc: 2, p: 1e-6 },
        { gene: 'B', log2fc: -1.5, p: 1e-5 },
        { gene: 'C', log2fc: 0.4, p: 1e-7 },
        { gene: 'D', log2fc: 3, p: 0.3 },
      ],
      { fcThreshold: 1, fdr: 0.05 },
    )
    expect(rows.map((r) => r.call)).toEqual(['up', 'down', 'ns', 'ns'])
    expect(rows[0].q).toBeCloseTo((1e-6 * 4) / 2, 15)
  })
})

describe('genomic inflation λ (Devlin & Roeder 1999)', () => {
  it('matches R median(qchisq(p, 1, lower.tail = FALSE)) / qchisq(0.5, 1)', () => {
    expect(genomicLambda([0.05, 0.5, 0.9])).toBeCloseTo(1, 6)
    // even n: R averages the two middle χ² values (3.841459 and 0.454936)
    expect(genomicLambda([0.05, 0.5])).toBeCloseTo(4.721973253, 5)
    expect(genomicLambda([1e-8, 0.2, 0.3, 0.6])).toBeCloseTo(2.985657389, 5)
  })

  it('is ≈ 1 under the null and > 1 under inflation', () => {
    const n = 20001
    const unif = Array.from({ length: n }, (_, i) => (i + 0.5) / n)
    expect(genomicLambda(unif)).toBeCloseTo(1, 3)
    // z ~ N(0, 1.1): χ² = z² is inflated by 1.1, so λ ≈ 1.1
    const R = rng(3)
    const p = Array.from({ length: 20000 }, () => chi2Sf(R.normal(0, Math.sqrt(1.1)) ** 2, 1))
    expect(genomicLambda(p)).toBeGreaterThan(1.05)
    expect(genomicLambda(p)).toBeLessThan(1.15)
  })
})

describe('GWAS clumping', () => {
  it('groups significant variants within the window around the strongest lead', () => {
    const pts: ManhattanPoint[] = [
      { chr: '1', pos: 1_000_000, p: 1e-12, id: 'rsA', gene: 'GENE1' },
      { chr: '1', pos: 1_200_000, p: 1e-9, id: 'rsB' },
      { chr: '1', pos: 1_450_000, p: 2e-8, id: 'rsC' },
      { chr: '1', pos: 3_000_000, p: 3e-8, id: 'rsD', gene: 'GENE2' },
      { chr: '2', pos: 1_100_000, p: 1e-10, id: 'rsE' },
      { chr: '2', pos: 1_150_000, p: 1e-3, id: 'rsF' },
    ]
    const peaks = manhattanPeaks(pts, { threshold: 5e-8, window: 500_000 })
    expect(peaks.map((k) => pts[k.lead].id)).toEqual(['rsA', 'rsE', 'rsD'])
    expect(peaks[0].members.sort()).toEqual([0, 1, 2])
    expect(peaks[0].gene).toBe('GENE1')
    expect(peaks[1].members).toEqual([4])
    expect(peaks[0].start).toBe(1_000_000)
    expect(peaks[0].end).toBe(1_450_000)
  })
})

/* USArrests, first ten states (Alabama … Georgia): Murder, Assault, UrbanPop, Rape. R datasets::USArrests. */
const ARRESTS = [
  [13.2, 236, 58, 21.2],
  [10.0, 263, 48, 44.5],
  [8.1, 294, 80, 31.0],
  [8.8, 190, 50, 19.5],
  [9.0, 276, 91, 40.6],
  [7.9, 204, 78, 38.7],
  [3.3, 110, 77, 11.1],
  [5.9, 238, 72, 15.8],
  [15.4, 335, 80, 31.9],
  [17.4, 211, 60, 25.8],
]

describe('hclust (R hclust on USArrests[1:10, ])', () => {
  const heights = {
    // R> hclust(dist(USArrests[1:10, ]), m)$height
    single: [16.806249, 23.19418, 25.093027, 25.586129, 25.841827, 37.177009, 41.654532, 45.102217, 85.028289],
    complete: [16.806249, 23.19418, 25.093027, 36.734861, 45.182961, 60.980735, 77.197409, 148.735739, 226.303005],
    average: [16.806249, 23.19418, 25.093027, 31.160495, 40.406005, 45.847353, 60.869921, 82.327, 142.677703],
    ward: [16.806249, 23.19418, 25.093027, 33.558605, 46.778948, 58.792091, 76.496732, 152.128512, 198.525927],
  } as const
  for (const m of ['single', 'complete', 'average', 'ward'] as const)
    it(`${m} linkage merge heights`, () => {
      const h = hclust(ARRESTS, { linkage: m })
      expect(h.height).toHaveLength(9)
      h.height.forEach((v, i) => expect(v).toBeCloseTo(heights[m][i], 4))
    })

  it('average linkage merges the same clusters in the same order', () => {
    const h = hclust(ARRESTS, { linkage: 'average' })
    const want = [[0, 7], [2, 4], [5, 9], [3, 5, 9], [0, 3, 5, 7, 9], [1, 2, 4], [1, 2, 4, 8], [0, 1, 2, 3, 4, 5, 7, 8, 9], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]
    expect(h.members.map((m) => [...m].sort((a, b) => a - b))).toEqual(want)
    // R merge convention: Alabama (−1) with Delaware (−8) first, then Arizona (−3) with California (−5)
    expect(h.merge[0]).toEqual([-1, -8])
    expect(h.merge[1]).toEqual([-3, -5])
    expect(h.merge[3]).toEqual([-4, 3])
  })

  it('correlation distance (1 − r), average linkage', () => {
    // R> hclust(as.dist(1 - cor(t(USArrests[1:10, ]))), "average")$height
    const want = [0.00010052, 0.00011407, 0.00028285, 0.00091847, 0.00157565, 0.00296277, 0.00711613, 0.01346621, 0.11388394]
    hclust(ARRESTS, { linkage: 'average', metric: 'correlation' }).height.forEach((v, i) => expect(v).toBeCloseTo(want[i], 7))
  })

  it('hand-computed 1-D example: points 0, 1, 3, 7, 15', () => {
    const x = [[0], [1], [3], [7], [15]]
    expect(hclust(x, { linkage: 'single' }).height).toEqual([1, 2, 4, 8])
    expect(hclust(x, { linkage: 'complete' }).height).toEqual([1, 3, 7, 15])
    const avg = hclust(x, { linkage: 'average' }).height
    ;[1, 2.5, 17 / 3, 12.25].forEach((v, i) => expect(avg[i]).toBeCloseTo(v, 12))
    // tree order follows R: the leaves read left to right along the chain
    expect(hclust(x, { linkage: 'single', leafOrder: 'tree' }).order).toEqual([4, 3, 2, 0, 1])
  })

  it('every leaf appears once in the order, for both orderings', () => {
    for (const leafOrder of ['tight', 'tree'] as const) {
      const o = hclust(ARRESTS, { linkage: 'complete', leafOrder }).order
      expect([...o].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    }
  })

  it('row z-scores use the n − 1 sd (R scale())', () => {
    const z = zScoreRows([[1, 2, 3, 4], [5, 5, 5, 5]])
    // R> as.vector(scale(1:4)) → −1.1619 −0.3873 0.3873 1.1619
    ;[-1.161895, -0.387298, 0.387298, 1.161895].forEach((v, i) => expect(z[0][i]).toBeCloseTo(v, 5))
    expect(z[1]).toEqual([0, 0, 0, 0])
  })
})

describe('layout helpers', () => {
  it('grid index finds the true nearest point', () => {
    const R = rng(11)
    const xs = Array.from({ length: 3000 }, () => R.uniform(0, 600))
    const ys = Array.from({ length: 3000 }, () => R.uniform(0, 400))
    const g = gridIndex(xs, ys, 600, 400, 12)
    for (let t = 0; t < 50; t++) {
      const x = R.uniform(0, 600)
      const y = R.uniform(0, 400)
      let best = -1
      let bd = 15 * 15
      xs.forEach((_, i) => {
        const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2
        if (d <= bd) {
          bd = d
          best = i
        }
      })
      const got = g.nearest(x, y, 15)
      if (best < 0) expect(got).toBe(-1)
      else expect((xs[got] - x) ** 2 + (ys[got] - y) ** 2).toBeCloseTo(bd, 9)
    }
  })

  it('placed labels never overlap', () => {
    const reqs = Array.from({ length: 12 }, (_, i) => ({ x: 200 + (i % 4) * 6, y: 100 + Math.floor(i / 4) * 5, w: 40, h: 14 }))
    const out = placeLabels(reqs, { x0: 0, y0: 0, x1: 500, y1: 300 })
    for (let a = 0; a < out.length; a++)
      for (let b = a + 1; b < out.length; b++) {
        const A = out[a]
        const B = out[b]
        expect(A.x < B.x + B.w && A.x + A.w > B.x && A.y < B.y + B.h && A.y + A.h > B.y).toBe(false)
      }
    expect(out.length).toBeGreaterThan(8)
  })

  it('formats p-values in scientific notation', () => {
    const nf = sciFormat()
    expect(sciP(0.032, nf)).toBe('0.032')
    expect(sciP(5e-8, nf)).toBe('5.0 × 10⁻⁸')
    expect(sciP(9.96e-5, nf)).toBe('1.0 × 10⁻⁴')
    expect(sciP(0, nf)).toBe('< 10⁻³⁰⁰')
  })
})
