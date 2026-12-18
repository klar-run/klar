/**
 * Efficient frontier (Merton's closed form worked by hand, the long-only quadratic programme
 * against a brute-force grid) and the volume profile (volume at price, point of control and
 * the CBOT value area worked row by row).
 */
import { describe, expect, it } from 'vitest'
import {
  covarianceFromCorrelation,
  efficientFrontierToRows,
  frontierConstants,
  frontierCurve,
  frontierWeights,
  minVariancePortfolio,
  portfolioStats,
  randomPortfolios,
  solveLinear,
  tangencyPortfolio,
  type FrontierAsset,
} from '@/components/charts/finance/EfficientFrontier'
import { buyShare, pointOfControl, profileGrid, valueAreaRange, volumeAtPrice, volumeProfile, volumeProfileToRows, type ProfileBar } from '@/components/charts/finance/VolumeProfile'
import { cmaAssets, cmaCorrelation, cmaRiskFree, nrskBars } from '@/pages/charts/advanced/finance-c-data'

/* Two uncorrelated assets: μ = 5% and 10%, σ = 10% and 20%, so Σ = diag(0.01, 0.04). */
const mu2 = [0.05, 0.1]
const cov2 = [
  [0.01, 0],
  [0, 0.04],
]

describe('linear algebra', () => {
  it('covariance from volatilities and correlations', () => {
    const c = covarianceFromCorrelation([0.1, 0.2], [
      [1, 0.5],
      [0.5, 1],
    ])
    expect(c[0][0]).toBeCloseTo(0.01, 15)
    expect(c[0][1]).toBeCloseTo(0.01, 15)
    expect(c[1][0]).toBeCloseTo(0.01, 15)
    expect(c[1][1]).toBeCloseTo(0.04, 15)
  })

  it('solves a system with pivoting and refuses a singular one', () => {
    // 0·x + 2y = 4, 3x + y = 5 → y = 2, x = 1 (needs a row swap)
    const x = solveLinear(
      [
        [0, 2],
        [3, 1],
      ],
      [4, 5],
    )!
    expect(x[0]).toBeCloseTo(1, 12)
    expect(x[1]).toBeCloseTo(2, 12)
    expect(
      solveLinear(
        [
          [1, 2],
          [2, 4],
        ],
        [1, 2],
      ),
    ).toBeNull()
  })
})

describe('Markowitz, closed form', () => {
  it('frontier constants A, B, C, D', () => {
    // Σ⁻¹1 = (100, 25), Σ⁻¹μ = (5, 2.5): A = 125, B = 7.5, C = 0.25 + 0.25 = 0.5, D = 62.5 − 56.25
    const k = frontierConstants(mu2, cov2)!
    expect(k.A).toBeCloseTo(125, 9)
    expect(k.B).toBeCloseTo(7.5, 9)
    expect(k.C).toBeCloseTo(0.5, 9)
    expect(k.D).toBeCloseTo(6.25, 9)
  })

  it('the minimum-variance portfolio is Σ⁻¹1 / A', () => {
    // (100, 25) / 125 = (0.8, 0.2); return 0.06; variance 1/A = 0.008
    const g = minVariancePortfolio(mu2, cov2)!
    expect(g.weights[0]).toBeCloseTo(0.8, 12)
    expect(g.weights[1]).toBeCloseTo(0.2, 12)
    expect(g.ret).toBeCloseTo(0.06, 12)
    expect(g.vol).toBeCloseTo(Math.sqrt(0.008), 12)
  })

  it('frontier weights hit the target and the variance formula (A m² − 2Bm + C)/D', () => {
    // m = 10%: (1.25 − 1.5 + 0.5) / 6.25 = 0.04, all in the second asset
    const w = frontierWeights(mu2, cov2, 0.1)!
    expect(w[0]).toBeCloseTo(0, 12)
    expect(w[1]).toBeCloseTo(1, 12)
    // m = 12% needs a short in the first asset
    const w12 = frontierWeights(mu2, cov2, 0.12)!
    expect(w12[0]).toBeCloseTo(-0.4, 12)
    const p = portfolioStats(w12, mu2, cov2)
    expect(p.ret).toBeCloseTo(0.12, 12)
    expect(p.vol ** 2).toBeCloseTo((125 * 0.0144 - 2 * 7.5 * 0.12 + 0.5) / 6.25, 12)
  })

  it('the tangency portfolio is Σ⁻¹(μ − r) normalised', () => {
    // r = 2%: Σ⁻¹(0.03, 0.08) = (3, 2) → (0.6, 0.4); return 7%, σ² = 0.0036 + 0.0064 = 0.01, Sharpe 0.5
    const t = tangencyPortfolio(mu2, cov2, 0.02)!
    expect(t.weights[0]).toBeCloseTo(0.6, 12)
    expect(t.weights[1]).toBeCloseTo(0.4, 12)
    expect(t.ret).toBeCloseTo(0.07, 12)
    expect(t.vol).toBeCloseTo(0.1, 12)
    expect(t.sharpe).toBeCloseTo(0.5, 12)
  })

  it('no tangency on the efficient branch when the rate is above the minimum-variance return', () => {
    expect(tangencyPortfolio(mu2, cov2, 0.07)).toBeNull()
  })
})

describe('Markowitz, long-only', () => {
  it('matches the closed form when it holds no shorts', () => {
    const g = minVariancePortfolio(mu2, cov2, { longOnly: true })!
    expect(g.weights[0]).toBeCloseTo(0.8, 10)
    const t = tangencyPortfolio(mu2, cov2, 0.02, { longOnly: true })!
    expect(t.weights[0]).toBeCloseTo(0.6, 10)
    expect(t.sharpe).toBeCloseTo(0.5, 10)
  })

  it('cuts a short to zero: two highly correlated assets', () => {
    // σ = 20% and 30%, ρ = 0.9: the closed form is (1.636, −0.636); long-only puts it all in the first
    const cov = covarianceFromCorrelation([0.2, 0.3], [
      [1, 0.9],
      [0.9, 1],
    ])
    const free = minVariancePortfolio([0.05, 0.06], cov)!
    expect(free.weights[0]).toBeCloseTo(0.036 / 0.022, 9)
    const lo = minVariancePortfolio([0.05, 0.06], cov, { longOnly: true })!
    expect(lo.weights[0]).toBeCloseTo(1, 10)
    expect(lo.weights[1]).toBeCloseTo(0, 10)
    expect(lo.vol).toBeCloseTo(0.2, 10)
  })

  it('targets outside the assets’ returns are infeasible', () => {
    expect(frontierWeights(mu2, cov2, 0.11, { longOnly: true })).toBeNull()
    expect(frontierWeights(mu2, cov2, 0.04, { longOnly: true })).toBeNull()
  })

  it('beats a brute-force grid over the feasible weights (three assets, one dominated)', () => {
    // asset 3 has the second asset's return with more risk and high correlation: the free solution shorts it
    const mu = [0.04, 0.08, 0.08]
    const cov = covarianceFromCorrelation([0.08, 0.18, 0.24], [
      [1, 0.2, 0.3],
      [0.2, 1, 0.85],
      [0.3, 0.85, 1],
    ])
    for (const m of [0.05, 0.06, 0.07]) {
      const free = frontierWeights(mu, cov, m)!
      expect(Math.min(...free)).toBeLessThan(0)
      const w = frontierWeights(mu, cov, m, { longOnly: true })!
      expect(w.every((v) => v >= -1e-12)).toBe(true)
      expect(w.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10)
      expect(w[0] * mu[0] + w[1] * mu[1] + w[2] * mu[2]).toBeCloseTo(m, 10)
      const v = portfolioStats(w, mu, cov).vol
      // the return fixes w1 = (0.08 − m) / 0.04; scan the split of the rest between assets 2 and 3
      const w1 = (0.08 - m) / 0.04
      let best = Infinity
      for (let k = 0; k <= 4000; k++) {
        const a = ((1 - w1) * k) / 4000
        best = Math.min(best, portfolioStats([w1, a, 1 - w1 - a], mu, cov).vol)
      }
      expect(v).toBeLessThanOrEqual(best + 1e-9)
      expect(v).toBeGreaterThan(best - 1e-4)
    }
  })

  it('the long-only frontier lies on or inside the long-short one', () => {
    const cov = covarianceFromCorrelation(
      cmaAssets.map((a) => a.sigma),
      cmaCorrelation,
    )
    const mu = cmaAssets.map((a) => a.mu)
    const lo = minVariancePortfolio(mu, cov, { longOnly: true })!
    const ls = minVariancePortfolio(mu, cov)!
    expect(lo.vol).toBeGreaterThanOrEqual(ls.vol - 1e-12)
    for (const p of frontierCurve(mu, cov, { longOnly: true, points: 30 })) {
      const w = frontierWeights(mu, cov, p.ret)!
      expect(p.vol).toBeGreaterThanOrEqual(portfolioStats(w, mu, cov).vol - 1e-10)
    }
    const t = tangencyPortfolio(mu, cov, cmaRiskFree, { longOnly: true })!
    const tl = tangencyPortfolio(mu, cov, cmaRiskFree)!
    expect(t.sharpe).toBeLessThanOrEqual(tl.sharpe + 1e-12)
    // and no long-only frontier portfolio has a better Sharpe than the long-only tangency
    for (const p of frontierCurve(mu, cov, { longOnly: true, points: 60, riskFree: cmaRiskFree })) expect(p.sharpe).toBeLessThanOrEqual(t.sharpe + 1e-9)
  })
})

describe('frontier helpers', () => {
  it('random portfolios are long-only, sum to 1 and repeat for a seed', () => {
    const a = randomPortfolios(50, 4, 3)
    expect(a).toHaveLength(50)
    for (const w of a) {
      expect(w.every((v) => v >= 0)).toBe(true)
      expect(w.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 12)
    }
    expect(randomPortfolios(50, 4, 3)).toEqual(a)
  })

  it('the curve is flagged efficient from the minimum-variance return up', () => {
    const c = frontierCurve(mu2, cov2, { points: 20 })
    const g = minVariancePortfolio(mu2, cov2)!
    for (const p of c) expect(p.efficient).toBe(p.ret >= g.ret - 1e-12)
    expect(c.some((p) => !p.efficient)).toBe(true)
  })

  it('rows carry return, volatility, Sharpe and one weight column per asset', () => {
    const assets: FrontierAsset[] = [
      { id: 'a', name: 'Bonds', mu: 0.05, sigma: 0.1 },
      { id: 'b', name: 'Stocks', mu: 0.1, sigma: 0.2 },
    ]
    const rows = efficientFrontierToRows(assets, { riskFree: 0.02, constraint: 'long-short', points: 10 })
    expect(Object.keys(rows[0])).toEqual(['return', 'volatility', 'sharpe', 'Bonds', 'Stocks'])
    expect(rows[0].return).toBeCloseTo(0.06, 4)
    expect(rows[0].Bonds).toBeCloseTo(0.8, 4)
    for (const r of rows) expect((r.Bonds as number) + (r.Stocks as number)).toBeCloseTo(1, 3)
  })
})

/* ------------------------------------------------------------------ */
/*  Volume profile                                                    */
/* ------------------------------------------------------------------ */

const bar = (l: number, h: number, v: number, c = h, o = l, buy?: number): ProfileBar => ({ t: '2026-12-07T09:00', o, h, l, c, v, buy })

describe('volume at price', () => {
  it('buy share: given, from the close location, or even on a flat bar', () => {
    expect(buyShare(bar(10, 12, 100, 11, 10, 70))).toBeCloseTo(0.7, 12)
    expect(buyShare(bar(10, 12, 100, 11.5))).toBeCloseTo(0.75, 12)
    expect(buyShare(bar(10, 10, 100, 10))).toBe(0.5)
  })

  it('spreads a bar’s volume evenly over its range', () => {
    const grid = { step: 1, origin: 10, count: 3 }
    const bins = volumeAtPrice([bar(10, 12, 100, 11)], grid)
    expect(bins.map((b) => b.volume)).toEqual([50, 50, 0])
    // close in the middle: half bought
    expect(bins[0].buy).toBeCloseTo(25, 12)
    const two = volumeAtPrice([bar(10.5, 11, 40), bar(11, 11, 10, 11, 11)], grid)
    expect(two.map((b) => b.volume)).toEqual([40, 10, 0])
    // a range of 10.5–12.5 over rows of 1: a quarter, a half, a quarter
    expect(volumeAtPrice([bar(10.5, 12.5, 80)], grid).map((b) => b.volume)).toEqual([20, 40, 20])
  })

  it('the grid starts on a multiple of the step and covers the highs', () => {
    const g = profileGrid([bar(141.03, 143.18, 1), bar(142, 147.18, 1)], 0.1)
    expect(g.origin).toBeCloseTo(141, 9)
    expect(g.count).toBe(62)
  })
})

describe('point of control and value area', () => {
  it('the POC is the biggest row; ties go to the middle of the traded rows, then lower', () => {
    expect(pointOfControl([1, 5, 2, 5, 1])).toBe(1)
    expect(pointOfControl([0, 3, 9, 9, 0, 0])).toBe(2)
    expect(pointOfControl([0, 0])).toBe(-1)
  })

  it('builds the value area two rows at a time (CBOT)', () => {
    // total 245, 70% = 171.5. POC row 4 (100).
    // up 30 + 25 = 55 vs down 40 + 20 = 60 → down to row 2 (160)
    // up 55 vs down 10 + 5 = 15 → up to row 6 (215) ≥ 171.5
    const vols = [5, 10, 20, 40, 100, 30, 25, 10, 5]
    expect(valueAreaRange(vols, 4)).toEqual({ lo: 2, hi: 6, volume: 215 })
    // at the top row it can only grow down: 60 + 30 + 20 = 110 ≥ 84
    expect(valueAreaRange([10, 20, 30, 60], 3)).toEqual({ lo: 1, hi: 3, volume: 110 })
    // a tie takes the pair above
    expect(valueAreaRange([5, 5, 50, 5, 5], 2, 0.8)).toEqual({ lo: 2, hi: 4, volume: 60 })
  })

  it('value area prices are the outer edges of its rows', () => {
    const grid = { step: 1, origin: 100, count: 5 }
    const p = volumeProfile([bar(100, 105, 50), bar(102, 103, 100)], grid)
    // rows: 10, 10, 110, 10, 10 → POC row 2; 70% of 150 = 105 → POC alone is 110
    expect(p.poc).toBe(2)
    expect(p.val).toBe(102)
    expect(p.vah).toBe(103)
    expect(p.total).toBeCloseTo(150, 9)
  })

  it('the demo week: volume is conserved and about 70% sits in the value area', () => {
    const grid = profileGrid(nrskBars, 0.1)
    const p = volumeProfile(nrskBars, grid)
    const total = nrskBars.reduce((s, b) => s + b.v, 0)
    expect(p.total).toBeCloseTo(total, 3)
    expect(p.vaVolume / p.total).toBeGreaterThanOrEqual(0.7)
    expect(p.vaVolume / p.total).toBeLessThan(0.76)
    const rows = volumeProfileToRows(nrskBars, { step: 0.1 })
    expect(rows[0].priceLow).toBeGreaterThan(rows[rows.length - 1].priceLow)
    expect(rows.filter((r) => r.poc)).toHaveLength(1)
  })
})
