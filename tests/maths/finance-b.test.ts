/**
 * Monthly returns (compounding, CAGR, volatility, drawdown) and the option payoff
 * maths (Black–Scholes against Hull's worked examples, exact breakevens, extremes).
 */
import { describe, expect, it } from 'vitest'
import { annualReturns, compound, maxDrawdownOf, monthlyFromPrices, monthlyReturnsToRows, monthlyStats } from '@/components/charts/finance/MonthlyReturns'
import { breakevens, bsGreeks, bsPrice, netPremium, normCdf, optionPayoffToRows, payoffAtExpiry, payoffExtremes, strategyGreeks, valueToday, type OptionLeg } from '@/components/charts/finance/OptionPayoff'

describe('compounding monthly returns', () => {
  it('compounds rather than sums', () => {
    // 1.1 × 0.9 = 0.99 → −1%, while the sum is 0
    expect(compound([0.1, -0.1])).toBeCloseTo(-0.01, 12)
    expect(compound([0.01, 0.01, 0.01])).toBeCloseTo(1.01 ** 3 - 1, 12)
    expect(compound([])).toBe(0)
  })

  it('annual returns per calendar year, partial years kept with their month count', () => {
    const a = annualReturns([
      { year: 2025, month: 0, value: 0.1, benchmark: 0.05 },
      { year: 2025, month: 1, value: -0.1, benchmark: 0.05 },
      { year: 2026, month: 0, value: 0.02, benchmark: 0.01 },
    ])
    expect(a).toHaveLength(2)
    expect(a[0].value).toBeCloseTo(-0.01, 12)
    // 1.05² − 1 = 0.1025
    expect(a[0].benchmark).toBeCloseTo(0.1025, 12)
    expect(a[0].excess).toBeCloseTo(-0.1125, 12)
    expect(a[1]).toMatchObject({ year: 2026, months: 1 })
    expect(a[1].value).toBeCloseTo(0.02, 12)
  })

  it('monthly returns from a daily price series use month-end closes', () => {
    const r = monthlyFromPrices([
      { t: '2025-12-31', value: 100 }, // base: alone in its month, the prior month-end
      { t: '2026-01-15', value: 104 },
      { t: '2026-01-30', value: 110 },
      { t: '2026-02-10', value: 90 },
      { t: '2026-02-27', value: 99 },
      { t: '2026-03-31', value: 99 },
    ])
    expect(r.map((x) => [x.year, x.month])).toEqual([
      [2026, 0],
      [2026, 1],
      [2026, 2],
    ])
    expect(r[0].value).toBeCloseTo(0.1, 12) // 110 / 100
    expect(r[1].value).toBeCloseTo(-0.1, 12) // 99 / 110
    expect(r[2].value).toBe(0)
    expect(r[0].benchmark).toBeUndefined()
  })

  it('a first month with several points is measured from the first observation, and benchmarks carry', () => {
    const r = monthlyFromPrices([
      { t: '2026-01-02', value: 50, benchmark: 200 },
      { t: '2026-01-30', value: 55, benchmark: 210 },
      { t: '2026-02-27', value: 44, benchmark: 189 },
    ])
    expect(r).toHaveLength(2)
    expect(r[0].value).toBeCloseTo(0.1, 12)
    expect(r[0].benchmark).toBeCloseTo(0.05, 12)
    expect(r[1].value).toBeCloseTo(-0.2, 12)
    expect(r[1].benchmark).toBeCloseTo(-0.1, 12)
    expect(monthlyFromPrices([{ t: '2026-01-02', value: 1 }])).toEqual([])
  })
})

describe('monthlyStats', () => {
  it('twelve months of +1%: CAGR 12.68%, no volatility, no drawdown', () => {
    const s = monthlyStats(Array(12).fill(0.01))
    expect(s.cagr).toBeCloseTo(0.12682503, 8)
    expect(s.vol).toBeCloseTo(0, 12)
    expect(s.maxDrawdown).toBe(0)
    expect(s.positive).toBe(1)
  })

  it('+10%, −10%: CAGR annualises the −1% over two months, vol is the sample sd × √12', () => {
    const s = monthlyStats([0.1, -0.1])
    // 0.99^(12/2) − 1
    expect(s.cagr).toBeCloseTo(-0.05851985, 8)
    // sd = √((0.01 + 0.01) / 1) = 0.1414214; × √12 = 0.4898979
    expect(s.vol).toBeCloseTo(0.48989795, 8)
    expect(s).toMatchObject({ best: 0.1, bestAt: 0, worst: -0.1, worstAt: 1, positive: 0.5 })
    expect(s.maxDrawdown).toBeCloseTo(-0.1, 12)
  })

  it('max drawdown runs from the running peak of the compounded series', () => {
    // equity 1.1, 0.88, 0.924, 1.0164, 1.2197: peak 1.1 → trough 0.88 = −20%
    expect(maxDrawdownOf([0.1, -0.2, 0.05, 0.1, 0.2])).toBeCloseTo(-0.2, 12)
    // two consecutive falls compound: 0.9 × 0.8 = 0.72 → −28%
    expect(maxDrawdownOf([-0.1, -0.2, 0.5])).toBeCloseTo(-0.28, 12)
    expect(maxDrawdownOf([])).toBe(0)
  })

  it('empty input is all zeros, no NaN', () => {
    const s = monthlyStats([])
    for (const v of Object.values(s)) expect(Number.isNaN(v)).toBe(false)
  })

  it('rows carry the year to date, reset each January', () => {
    const rows = monthlyReturnsToRows([
      { year: 2025, month: 11, value: 0.1, benchmark: 0 },
      { year: 2026, month: 0, value: 0.1, benchmark: 0.02 },
      { year: 2026, month: 1, value: 0.1, benchmark: 0.02 },
    ])
    expect(rows.map((r) => r.month)).toEqual(['Dec', 'Jan', 'Feb'])
    expect(rows[2].ytd).toBeCloseTo(0.21, 12)
    expect(rows[1].ytd).toBeCloseTo(0.1, 12)
    expect(rows[1].excess).toBeCloseTo(0.08, 12)
  })
})

describe('Black–Scholes', () => {
  it('normal CDF', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 9)
    expect(normCdf(1.96)).toBeCloseTo(0.9750021, 6)
    expect(normCdf(-1)).toBeCloseTo(0.1586553, 6)
  })

  it('Hull, Example 15.6: S 42, K 40, r 10%, σ 20%, T 0.5 → call 4.76, put 0.81', () => {
    const p = { S: 42, K: 40, r: 0.1, sigma: 0.2, T: 0.5 }
    expect(bsPrice({ type: 'call', ...p })).toBeCloseTo(4.7594, 3)
    expect(bsPrice({ type: 'put', ...p })).toBeCloseTo(0.8086, 3)
  })

  it('put–call parity: c − p = S − K e^(−rT)', () => {
    const p = { S: 120, K: 110, r: 0.04, sigma: 0.35, T: 0.75 }
    const c = bsPrice({ type: 'call', ...p })
    const q = bsPrice({ type: 'put', ...p })
    expect(c - q).toBeCloseTo(120 - 110 * Math.exp(-0.04 * 0.75), 6)
  })

  it('Hull, Examples 19.1–19.6: S 49, K 50, r 5%, σ 20%, 20 weeks', () => {
    const p = { type: 'call' as const, S: 49, K: 50, r: 0.05, sigma: 0.2, T: 0.3846 }
    expect(bsPrice(p)).toBeCloseTo(2.4, 2)
    const g = bsGreeks(p)
    expect(g.delta).toBeCloseTo(0.522, 3)
    expect(g.gamma).toBeCloseTo(0.066, 3)
    expect(g.vega).toBeCloseTo(12.1, 1)
    expect(g.theta).toBeCloseTo(-4.31, 2)
    expect(g.rho).toBeCloseTo(8.91, 2)
  })

  it('put delta = call delta − 1, and the greeks agree with finite differences', () => {
    const base = { S: 100, K: 105, r: 0.03, sigma: 0.25, T: 0.4 }
    const c = bsGreeks({ type: 'call', ...base })
    const p = bsGreeks({ type: 'put', ...base })
    expect(p.delta).toBeCloseTo(c.delta - 1, 10)
    expect(p.gamma).toBeCloseTo(c.gamma, 10)
    const h = 1e-3
    const f = (S: number) => bsPrice({ type: 'put', ...base, S })
    expect(p.delta).toBeCloseTo((f(100 + h) - f(100 - h)) / (2 * h), 5)
    expect(p.gamma).toBeCloseTo((f(100 + h) - 2 * f(100) + f(100 - h)) / (h * h), 3)
  })

  it('expired or zero-vol options are worth their (discounted) intrinsic value', () => {
    expect(bsPrice({ type: 'call', S: 110, K: 100, r: 0.05, sigma: 0.2, T: 0 })).toBe(10)
    expect(bsPrice({ type: 'put', S: 110, K: 100, r: 0.05, sigma: 0.2, T: 0 })).toBe(0)
    expect(bsPrice({ type: 'call', S: 100, K: 100, r: 0.05, sigma: 0, T: 1 })).toBeCloseTo(100 - 100 * Math.exp(-0.05), 10)
  })
})

describe('strategy payoff', () => {
  const straddle: OptionLeg[] = [
    { kind: 'call', strike: 100, premium: 5 },
    { kind: 'put', strike: 100, premium: 4 },
  ]
  const condor: OptionLeg[] = [
    { kind: 'put', side: 'long', strike: 90, premium: 0.8 },
    { kind: 'put', side: 'short', strike: 95, premium: 2 },
    { kind: 'call', side: 'short', strike: 105, premium: 2.1 },
    { kind: 'call', side: 'long', strike: 110, premium: 0.9 },
  ]
  const bull: OptionLeg[] = [
    { kind: 'call', strike: 100, premium: 5 },
    { kind: 'call', side: 'short', strike: 110, premium: 2 },
  ]
  const covered: OptionLeg[] = [
    { kind: 'stock', premium: 100 },
    { kind: 'call', side: 'short', strike: 105, premium: 2 },
  ]

  it('long straddle: breakevens K ± total premium, loss capped, profit unbounded', () => {
    expect(payoffAtExpiry(straddle, 100)).toBe(-9)
    expect(payoffAtExpiry(straddle, 120)).toBe(11)
    expect(breakevens(straddle)).toEqual([91, 109])
    expect(payoffExtremes(straddle)).toMatchObject({ maxProfit: Infinity, maxLoss: -9, maxLossAt: 100 })
    expect(netPremium(straddle)).toBe(-9)
  })

  it('iron condor: credit 2.4, breakevens 92.6 and 107.4, max loss is the wing less the credit', () => {
    expect(netPremium(condor)).toBeCloseTo(2.4, 12)
    const be = breakevens(condor)
    expect(be).toHaveLength(2)
    expect(be[0]).toBeCloseTo(92.6, 10)
    expect(be[1]).toBeCloseTo(107.4, 10)
    const x = payoffExtremes(condor)
    expect(x.maxProfit).toBeCloseTo(2.4, 12)
    expect(x.maxLoss).toBeCloseTo(-2.6, 12)
  })

  it('bull call spread: debit 3, breakeven 103, max profit 7', () => {
    expect(breakevens(bull)).toEqual([103])
    const x = payoffExtremes(bull)
    expect(x.maxProfit).toBe(7)
    expect(x.maxLoss).toBe(-3)
  })

  it('covered call: breakeven at entry less premium, loss bounded by the stock going to zero', () => {
    expect(breakevens(covered)).toEqual([98])
    expect(payoffExtremes(covered)).toMatchObject({ maxProfit: 7, maxLoss: -98, maxLossAt: 0 })
  })

  it('naked short call: loss unbounded; a payoff touching zero at a strike counts once', () => {
    const naked: OptionLeg[] = [{ kind: 'call', side: 'short', strike: 100, premium: 3 }]
    expect(breakevens(naked)).toEqual([103])
    expect(payoffExtremes(naked).maxLoss).toBe(-Infinity)
    // 95/100/105 call butterfly bought for nothing: 7 + 1 − 2 × 4 = 0 net premium
    const fly: OptionLeg[] = [
      { kind: 'call', strike: 95, premium: 7 },
      { kind: 'call', side: 'short', qty: 2, strike: 100, premium: 4 },
      { kind: 'call', strike: 105, premium: 1 },
    ]
    expect(payoffAtExpiry(fly, 100)).toBe(5)
    // flat zero below 95: every node there is a breakeven only once, and the right wing returns to 0 at 105
    expect(breakevens(fly)).toEqual([0, 95, 105])
    expect(breakevens([])).toEqual([])
  })

  it('today value tends to the expiry payoff as time runs out, and stock delta is 1', () => {
    expect(valueToday(straddle, 112, { T: 1e-9, r: 0.03, sigma: 0.3 })).toBeCloseTo(payoffAtExpiry(straddle, 112), 6)
    expect(strategyGreeks(covered, 100, { T: 0.1, r: 0.03, sigma: 0.3 }).delta).toBeCloseTo(1 - bsGreeks({ type: 'call', S: 100, K: 105, T: 0.1, r: 0.03, sigma: 0.3 }).delta, 12)
  })

  it('rows scale by the multiplier over the range', () => {
    const rows = optionPayoffToRows(bull, { spot: 100, range: [90, 120], steps: 3, multiplier: 100 })
    expect(rows.map((r) => r.price)).toEqual([90, 100, 110, 120])
    expect(rows.map((r) => r.expiry)).toEqual([-300, -300, 700, 700])
  })
})
