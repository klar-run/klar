/**
 * Variance rows (IBCS), one-at-a-time sensitivity, quadrant thresholds and the
 * decomposition tree's aggregation, against values worked out by hand.
 */
import { describe, expect, it } from 'vitest'
import { varianceRows } from '@/components/charts/bi/VarianceChart'
import { tornadoFromModel, tornadoChartToRows } from '@/components/charts/bi/TornadoChart'
import { quadrantOf, quadrantThreshold, quadrantMatrixToRows, effortImpact } from '@/components/charts/bi/QuadrantMatrix'
import { aiSplit, decompose, decompositionTreeToRows, type DecompRow } from '@/components/charts/bi/DecompositionTree'

describe('varianceRows', () => {
  const rows = varianceRows([
    { label: 'Jan', actual: 110, plan: 100, prior: 88 },
    { label: 'Feb', actual: 90, plan: 100, prior: 100 },
    { label: 'Mar', forecast: 105, plan: 100, prior: 84 },
    { label: 'Apr', plan: 120, prior: 100 },
  ])

  it('per-period absolute and relative variances', () => {
    expect(rows[0]).toMatchObject({ scenario: 'AC', value: 110, deltaPlan: 10, deltaPrior: 22 })
    expect(rows[0].deltaPlanPct).toBeCloseTo(0.1, 12)
    expect(rows[0].deltaPriorPct).toBeCloseTo(0.25, 12)
    expect(rows[1].deltaPlan).toBe(-10)
    expect(rows[1].deltaPriorPct).toBeCloseTo(-0.1, 12)
    expect(rows[2]).toMatchObject({ scenario: 'FC', value: 105, deltaPlan: 5, deltaPrior: 21 })
    expect(rows[3]).toMatchObject({ scenario: 'none', value: null, deltaPlan: null, deltaPlanPct: null })
  })

  it('total compares like with like (plan only where there is a value)', () => {
    const t = rows[4]
    expect(t).toMatchObject({ total: true, scenario: 'AC+FC', value: 305, plan: 420, prior: 372, deltaPlan: 5, deltaPrior: 33 })
    // 5 / (100 + 100 + 100), 33 / (88 + 100 + 84)
    expect(t.deltaPlanPct).toBeCloseTo(5 / 300, 12)
    expect(t.deltaPriorPct).toBeCloseTo(33 / 272, 12)
  })

  it('relative variance uses |base| so a smaller loss reads as an improvement', () => {
    const [r] = varianceRows([{ label: 'EBIT', actual: -50, plan: -100 }], { totals: false })
    expect(r.deltaPlan).toBe(50)
    expect(r.deltaPlanPct).toBeCloseTo(0.5, 12)
  })

  it('cost lines carry the lower-is-better flag; the total keeps it only when every line does', () => {
    const r = varianceRows([{ label: 'Rent', actual: 9, plan: 10, goodWhenLower: true }, { label: 'Sales', actual: 5, plan: 4 }])
    expect(r.map((x) => x.goodWhenLower)).toEqual([true, false, false])
    expect(varianceRows([{ label: 'a', actual: 1, plan: 1 }], { goodWhenLower: true })[1].goodWhenLower).toBe(true)
  })
})

describe('tornadoFromModel on a 3-year NPV', () => {
  /*
   * NPV = −1000 + Σ_{t=1..3} price·units / (1 + rate)^t.
   * Annuity factors (3 years): 10% → 2.4868520, 5% → 2.7232480, 15% → 2.2832251.
   * Base (price 10, units 50, 10%): 500 × 2.4868520 − 1000 = 243.4260.
   * price 8 → 400 × 2.4868520 − 1000 = −5.2592;  price 12 → 600 × … − 1000 = 492.1112.
   * units 45 → 450 × … − 1000 = 119.0834;       units 55 → 550 × … − 1000 = 367.7686.
   * rate 5% → 500 × 2.7232480 − 1000 = 361.6240; rate 15% → 500 × 2.2832251 − 1000 = 141.6126.
   */
  type K = 'price' | 'units' | 'rate'
  const npv = (p: Record<K, number>) => {
    let v = -1000
    for (let t = 1; t <= 3; t++) v += (p.price * p.units) / Math.pow(1 + p.rate, t)
    return v
  }
  const res = tornadoFromModel(npv, { price: 10, units: 50, rate: 0.1 }, [
    { key: 'rate', label: 'Rate', low: 0.05, high: 0.15 },
    { key: 'units', label: 'Units', low: 45, high: 55 },
    { key: 'price', label: 'Price', low: 8, high: 12 },
  ])

  it('base and one-at-a-time results', () => {
    expect(res.base).toBeCloseTo(243.426, 3)
    const by = Object.fromEntries(res.rows.map((r) => [r.key, r]))
    expect(by.price.low.result).toBeCloseTo(-5.2592, 3)
    expect(by.price.high.result).toBeCloseTo(492.1112, 3)
    expect(by.units.low.result).toBeCloseTo(119.0834, 3)
    expect(by.units.high.result).toBeCloseTo(367.7686, 3)
    expect(by.rate.low.result).toBeCloseTo(361.624, 3)
    expect(by.rate.high.result).toBeCloseTo(141.6126, 3)
  })

  it('sorted by swing: price 497.37, units 248.69, rate 220.01', () => {
    expect(res.rows.map((r) => r.key)).toEqual(['price', 'units', 'rate'])
    const csv = tornadoChartToRows(res.rows, res.base)
    expect(csv[0].swing).toBeCloseTo(497.3704, 3)
    expect(csv[1].swing).toBeCloseTo(248.6852, 3)
    expect(csv[2].swing).toBeCloseTo(220.0114, 3)
    expect(csv.reduce((s, r) => s + r.varianceShare, 0)).toBeCloseTo(1, 12)
  })

  it('spider sweep runs low → base → high with % change of the input', () => {
    const price = res.rows[0].sweep!
    expect(price).toHaveLength(9)
    expect(price[0]).toMatchObject({ input: 8 })
    expect(price[0].pct).toBeCloseTo(-0.2, 12)
    expect(price[4]).toMatchObject({ input: 10, pct: 0 })
    expect(price[4].result).toBeCloseTo(243.426, 3)
    expect(price[8].pct).toBeCloseTo(0.2, 12)
    // linear in price: midpoint of the low half is the mean of the end results
    expect(price[2].result).toBeCloseTo((price[0].result + price[4].result) / 2, 9)
  })
})

describe('quadrant thresholds', () => {
  it('median, mean and geometric mean on a log axis', () => {
    expect(quadrantThreshold([1, 9, 3, 7], 'median')).toBe(5)
    expect(quadrantThreshold([1, 9, 3, 7, 4], 'median')).toBe(4)
    expect(quadrantThreshold([1, 9, 3, 7], 'mean')).toBe(5)
    expect(quadrantThreshold([0.5, 2, 1, 4], 'mean', true)).toBeCloseTo(Math.pow(0.5 * 2 * 1 * 4, 1 / 4), 12)
    expect(quadrantThreshold([1, 2], 1.5)).toBe(1.5)
  })
  it('zones, with ties counting as high', () => {
    expect(quadrantOf(2, 2, 1, 1)).toBe('hiHi')
    expect(quadrantOf(1, 0, 1, 1)).toBe('hiLo')
    expect(quadrantOf(0, 1, 1, 1)).toBe('loHi')
    const rows = quadrantMatrixToRows(
      [
        { id: 'a', label: 'A', x: 2, y: 900, size: 30 },
        { id: 'b', label: 'B', x: 30, y: 100, size: 10 },
      ],
      { xThreshold: 10, yThreshold: 500, zones: effortImpact },
    )
    expect(rows.map((r) => r.zone)).toEqual(['Quick wins', 'Thankless tasks'])
    expect(rows[0].sizeShare).toBeCloseTo(0.75, 12)
  })
})

describe('decompose', () => {
  const facts: DecompRow[] = [
    { region: 'North', channel: 'Direct', product: 'A', revenue: 40 },
    { region: 'North', channel: 'Partner', product: 'B', revenue: 20 },
    { region: 'North', channel: 'Direct', product: 'B', revenue: 10 },
    { region: 'South', channel: 'Direct', product: 'A', revenue: 25 },
    { region: 'South', channel: 'Partner', product: 'A', revenue: 5 },
  ]

  it('root total and the first split, sorted with shares', () => {
    const d = decompose(facts, 'revenue', [{ dim: 'region' }])
    expect(d.total).toBe(100)
    expect(d.count).toBe(5)
    expect(d.levels).toHaveLength(1)
    expect(d.levels[0].nodes.map((n) => [n.value, n.total, n.share, n.count])).toEqual([
      ['North', 70, 0.7, 3],
      ['South', 30, 0.3, 2],
    ])
    expect(d.levels[0].selected).toBeNull()
  })

  it('a path narrows each level to the selected member', () => {
    const d = decompose(facts, 'revenue', [{ dim: 'region', value: 'North' }, { dim: 'channel', value: 'Direct' }, { dim: 'product' }])
    expect(d.levels.map((l) => l.parent)).toEqual([null, 'North', 'Direct'])
    expect(d.levels[1].nodes.map((n) => [n.value, n.total])).toEqual([
      ['Direct', 50],
      ['Partner', 20],
    ])
    expect(d.levels[1].nodes[0].share).toBeCloseTo(50 / 70, 12)
    expect(d.levels[2].nodes.map((n) => [n.value, n.total, n.shareOfTotal])).toEqual([
      ['A', 40, 0.4],
      ['B', 10, 0.1],
    ])
    expect(d.levels[2].parentTotal).toBe(50)
  })

  it('an unknown member ends the walk', () => {
    const d = decompose(facts, 'revenue', [{ dim: 'region', value: 'West' }, { dim: 'channel' }])
    expect(d.levels).toHaveLength(1)
    expect(d.levels[0].selected).toBeNull()
  })

  it('members at each level sum to their parent', () => {
    const d = decompose(facts, 'revenue', [{ dim: 'product', value: 'A' }, { dim: 'region', value: 'South' }, { dim: 'channel' }])
    for (const l of d.levels) expect(l.nodes.reduce((s, n) => s + n.total, 0)).toBe(l.parentTotal)
  })

  it('AI split picks the dimension with the largest (or smallest) member', () => {
    // within North: channel → Direct 50 / Partner 20; product → A 40 / B 30
    expect(aiSplit(facts, 'revenue', [{ dim: 'region', value: 'North' }], ['region', 'channel', 'product'], 'high')).toBe('channel')
    expect(aiSplit(facts, 'revenue', [{ dim: 'region', value: 'North' }], ['region', 'channel', 'product'], 'low')).toBe('channel')
    // whole table: region 70/30, channel 75/25, product 70/30
    expect(aiSplit(facts, 'revenue', [], ['region', 'channel', 'product'], 'high')).toBe('channel')
    expect(aiSplit(facts, 'revenue', [], ['region', 'channel', 'product'], 'low')).toBe('channel')
  })

  it('CSV rows list every visible member', () => {
    const r = decompositionTreeToRows(facts, 'revenue', [{ dim: 'region', value: 'South' }, { dim: 'product' }])
    expect(r.map((x) => `${x.level}:${x.member}:${x.value}`)).toEqual(['0:Total:100', '1:North:70', '1:South:30', '2:A:30'])
  })
})
