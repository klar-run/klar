/**
 * Student t quantiles and t-based intervals (against R's qt / t.test), the
 * beeswarm's collision-free layout, the small-multiples grid and change, and the
 * polar area chart's area-true radii.
 */
import { describe, expect, it } from 'vitest'
import { seeded } from '@/lib/format'
import { intervalFromSamples, intervalPlotToRows, studentTQuantile } from '@/components/charts/basic/IntervalPlot'
import { beeswarmToRows, fitSwarm, swarmLayout } from '@/components/charts/basic/Beeswarm'
import { seriesChange, smallMultiplesGrid, smallMultiplesToRows } from '@/components/charts/basic/SmallMultiples'
import { polarAreaLayout, polarAreaRadius, polarAreaToRows } from '@/components/charts/basic/PolarArea'

describe('studentTQuantile', () => {
  it('matches R qt() to 6 decimals', () => {
    const cases: [number, number, number][] = [
      [0.975, 1, 12.706205],
      [0.975, 2, 4.302653],
      [0.975, 5, 2.570582],
      [0.975, 10, 2.228139],
      [0.975, 30, 2.042272],
      [0.995, 9, 3.249836],
      [0.995, 1, 63.656741],
      [0.95, 20, 1.724718],
      [0.9, 3, 1.637744],
    ]
    for (const [p, df, q] of cases) expect(studentTQuantile(p, df)).toBeCloseTo(q, 5)
  })

  it('is symmetric, zero at the median and tends to the normal quantile', () => {
    expect(studentTQuantile(0.025, 5)).toBeCloseTo(-2.570582, 5)
    expect(studentTQuantile(0.5, 7)).toBe(0)
    // qt(0.975, 2000) = 1.961151, qnorm(0.975) = 1.959964
    expect(studentTQuantile(0.975, 2000)).toBeCloseTo(1.961151, 5)
    expect(studentTQuantile(0.975, 1e7)).toBeCloseTo(1.959964, 5)
  })

  it('returns NaN outside its domain', () => {
    expect(studentTQuantile(0, 5)).toBeNaN()
    expect(studentTQuantile(1, 5)).toBeNaN()
    expect(studentTQuantile(0.9, 0)).toBeNaN()
  })
})

describe('intervalFromSamples', () => {
  it('reproduces t.test(1:5)$conf.int', () => {
    const r = intervalFromSamples([1, 2, 3, 4, 5])!
    expect(r.n).toBe(5)
    expect(r.mean).toBe(3)
    expect(r.sd).toBeCloseTo(Math.sqrt(2.5), 12)
    expect(r.se).toBeCloseTo(Math.sqrt(0.5), 12)
    expect(r.df).toBe(4)
    expect(r.t).toBeCloseTo(2.776445, 5)
    expect(r.low).toBeCloseTo(1.036757, 5)
    expect(r.high).toBeCloseTo(4.963243, 5)
    expect(r.estimate).toBe(r.mean)
  })

  it('takes the coverage level: 90% CI of c(10, 12, 9, 11, 13, 8)', () => {
    // mean 10.5, s² = 17.5 / 5 = 3.5, se = √(3.5 / 6), qt(0.95, 5) = 2.015048
    const r = intervalFromSamples([10, 12, 9, 11, 13, 8], 0.9)!
    expect(r.mean).toBeCloseTo(10.5, 12)
    expect(r.low).toBeCloseTo(8.960981, 5)
    expect(r.high).toBeCloseTo(12.039019, 5)
  })

  it('ignores non-finite values and needs two observations', () => {
    expect(intervalFromSamples([1, 2, 3, 4, 5, NaN, Infinity])!.n).toBe(5)
    expect(intervalFromSamples([4])).toBeNull()
    expect(intervalFromSamples([])).toBeNull()
    expect(intervalFromSamples([1, 2, 3], 1)).toBeNull()
  })

  it('rows carry estimate, limits and width, with nulls for gaps', () => {
    const rows = intervalPlotToRows(['A', 'B'], [{ label: 'S', values: [{ estimate: 5, low: 4, high: 7 }, null] }])
    expect(rows).toEqual([
      { x: 'A', series: 'S', estimate: 5, low: 4, high: 7, width: 3 },
      { x: 'B', series: 'S', estimate: null, low: null, high: null, width: null },
    ])
  })
})

describe('swarmLayout', () => {
  const minGap = (pos: number[], off: number[]) => {
    let m = Infinity
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) m = Math.min(m, Math.hypot(pos[i] - pos[j], off[i] - off[j]))
    return m
  }

  it('no two of 400 dots overlap, and every dot keeps its exact value position', () => {
    const rnd = seeded(7)
    const pos = Array.from({ length: 400 }, () => 100 + 600 * Math.pow(rnd(), 1.8))
    const copy = [...pos]
    const r = 3.5
    const gap = 1
    const off = swarmLayout(pos, r, gap)
    expect(off).toHaveLength(pos.length)
    expect(pos).toEqual(copy)
    expect(off.every(Number.isFinite)).toBe(true)
    expect(minGap(pos, off)).toBeGreaterThanOrEqual(2 * r + gap - 1e-6)
  })

  it('stacks equal values beside each other, nearest the axis first', () => {
    // D = 2: first on the axis, then the two tangent spots, then the next ring
    expect(swarmLayout([0, 0, 0, 0, 0], 1)).toEqual([0, -2, 2, -4, 4])
  })

  it('leaves well-separated dots on the axis and is deterministic', () => {
    expect(swarmLayout([0, 10, 20, 30], 2, 1)).toEqual([0, 0, 0, 0])
    const pos = [5, 6, 7, 5.5, 6.5, 8, 5]
    expect(swarmLayout(pos, 2, 0.5)).toEqual(swarmLayout(pos, 2, 0.5))
  })

  it('the second of two close dots sits on the tangent: dx² + dy² = D²', () => {
    const [a, b] = swarmLayout([0, 3], 2.5)
    expect(a).toBe(0)
    expect(Math.abs(b)).toBeCloseTo(4, 12) // √(5² − 3²)
  })

  it('handles empty input', () => {
    expect(swarmLayout([], 3)).toEqual([])
  })
})

describe('fitSwarm', () => {
  it('keeps the radius when the swarm fits', () => {
    const f = fitSwarm([[0, 50, 100]], 20, 4)
    expect(f.r).toBe(4)
    expect(f.reach).toBe(4)
  })

  it('shrinks the radius until every swarm stays within half', () => {
    const many = Array.from({ length: 30 }, (_, i) => (i % 10) * 3)
    const f = fitSwarm([many, many.slice(0, 20)], 12, 5, 1)
    expect(f.r).toBeLessThan(5)
    expect(f.reach).toBeLessThanOrEqual(12)
    expect(f.offsets).toHaveLength(2)
    expect(minGapOf(many, f.offsets[0])).toBeGreaterThanOrEqual(2 * f.r + 1 - 1e-6)
  })

  it('stops at the minimum radius when nothing fits', () => {
    const f = fitSwarm([Array.from({ length: 60 }, (_, i) => (i % 10) * 3)], 12, 5, 1, 1.25)
    expect(f.r).toBe(1.25)
    expect(f.reach).toBeGreaterThan(12)
  })

  function minGapOf(pos: number[], off: number[]) {
    let m = Infinity
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) m = Math.min(m, Math.hypot(pos[i] - pos[j], off[i] - off[j]))
    return m
  }

  it('beeswarm rows name the category', () => {
    expect(beeswarmToRows([{ label: 'Fjordvik AS', value: 12, group: 'Nordics', category: 'in' }], [{ id: 'in', label: 'Inbound' }])).toEqual([{ label: 'Fjordvik AS', group: 'Nordics', category: 'Inbound', value: 12 }])
  })
})

describe('smallMultiplesGrid', () => {
  it('fits as many columns of the minimum width as possible', () => {
    // floor((960 + 20) / (200 + 20)) = 4 columns, (960 − 3 · 20) / 4 = 225 px each
    expect(smallMultiplesGrid(12, 960, 200, 20)).toEqual({ cols: 4, rows: 3, panelW: 225 })
    expect(smallMultiplesGrid(12, 360, 200, 20)).toEqual({ cols: 1, rows: 12, panelW: 360 })
    expect(smallMultiplesGrid(3, 1300, 200, 20).cols).toBe(3)
  })

  it('honours a fixed column count and degenerate input', () => {
    expect(smallMultiplesGrid(12, 1000, 200, 20, 5)).toEqual({ cols: 5, rows: 3, panelW: 184 })
    expect(smallMultiplesGrid(0, 800).rows).toBe(0)
    expect(smallMultiplesGrid(5, 0).panelW).toBe(0)
  })
})

describe('seriesChange', () => {
  const v = [100, null, 120, 90]
  it('latest value against the first', () => {
    expect(seriesChange(v)).toEqual({ index: 3, value: 90, baseIndex: 0, base: 100, delta: -10, ratio: -0.1 })
  })
  it('against the previous defined value, skipping gaps', () => {
    const c = seriesChange(v, 2, 'previous')
    expect(c.base).toBe(100)
    expect(c.ratio).toBeCloseTo(0.2, 12)
  })
  it('no change at the base itself, or from zero; |base| for negatives', () => {
    expect(seriesChange(v, 0).ratio).toBeNull()
    expect(seriesChange([0, 5]).ratio).toBeNull()
    expect(seriesChange([-50, -25]).ratio).toBeCloseTo(0.5, 12)
    expect(seriesChange([null, null]).value).toBeNull()
  })
  it('rows: one per x, one column per series', () => {
    expect(smallMultiplesToRows(['Jan', 'Feb'], [{ label: 'Oslo', values: [1, null] }])).toEqual([
      { x: 'Jan', Oslo: 1 },
      { x: 'Feb', Oslo: null },
    ])
  })
})

describe('polar area geometry', () => {
  it('radius grows with the square root of the value', () => {
    expect(polarAreaRadius(25, 100, 100)).toBeCloseTo(50, 12)
    expect(polarAreaRadius(100, 100, 100)).toBe(100)
    expect(polarAreaRadius(0, 100, 100)).toBe(0)
    expect(polarAreaRadius(5, 0, 100)).toBe(0)
  })

  it('each stacked ring’s area is proportional to its own value', () => {
    const [w] = polarAreaLayout([[1, 3, 2]], 6, 10)
    const area = (r: { r0: number; r1: number }) => r.r1 ** 2 - r.r0 ** 2
    const unit = area(w.rings[0]) / 1
    expect(area(w.rings[1]) / unit).toBeCloseTo(3, 10)
    expect(area(w.rings[2]) / unit).toBeCloseTo(2, 10)
    expect(w.rings[2].r1).toBeCloseTo(10, 12)
    expect(w.total).toBe(6)
  })

  it('equal angles from the start angle, minus the padding', () => {
    const ws = polarAreaLayout([[1], [2], [3], [4]], 4, 10, Math.PI / 2, 0.1)
    for (const w of ws) expect(w.a1 - w.a0).toBeCloseTo(Math.PI / 2 - 0.1, 12)
    expect(ws[0].a0).toBeCloseTo(Math.PI / 2 + 0.05, 12)
    expect(ws[3].a1).toBeCloseTo(Math.PI / 2 + 2 * Math.PI - 0.05, 12)
  })

  it('negative and non-finite values count as zero', () => {
    const [w] = polarAreaLayout([[-3, NaN, 4]], 4, 10)
    expect(w.rings.map((r) => r.value)).toEqual([0, 0, 4])
    expect(w.rings[2].r0).toBe(0)
    expect(w.rings[2].r1).toBe(10)
    expect(polarAreaLayout([], 1, 10)).toEqual([])
  })

  it('rows: one per wedge with a total', () => {
    expect(polarAreaToRows([{ label: 'Jan', values: [1, 2] }], [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }])).toEqual([{ label: 'Jan', A: 1, B: 2, total: 3 }])
    expect(polarAreaToRows([{ label: 'Jan', value: 4 }])).toEqual([{ label: 'Jan', value: 4 }])
  })
})
