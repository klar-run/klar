/** Finance collection: treemap layout, correlation clustering, drawdowns and the shared helpers. */
import { describe, expect, it } from 'vitest'
import { squarify, type Rect } from '@/components/charts/finance/MarketTreemap'
import { clusterCorrelation } from '@/components/charts/finance/CorrelationMatrix'
import { drawdownEpisodes } from '@/components/charts/finance/Drawdown'
import { businessDays, compact, daysBetween, decimalsFor, fixed, fmtDate, niceDomain, niceStep, parseColor, rampAt, scale, signed, ticks } from '@/components/charts/finance/util'
import { seeded } from '@/lib/format'

const overlapArea = (a: Rect<unknown>, b: Rect<unknown>) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

function checkTreemap(values: number[], x: number, y: number, w: number, h: number) {
  const rects = squarify(values.map((value, i) => ({ value, data: i })), x, y, w, h)
  const total = values.reduce((a, b) => a + b, 0)
  expect(rects).toHaveLength(values.length)
  // every item appears exactly once
  expect(rects.map((r) => r.data).sort((a, b) => a - b)).toEqual(values.map((_, i) => i))
  let area = 0
  for (const r of rects) {
    // area proportional to value
    expect(r.w * r.h).toBeCloseTo((values[r.data] / total) * w * h, 6)
    // inside the rectangle
    expect(r.x).toBeGreaterThanOrEqual(x - 1e-9)
    expect(r.y).toBeGreaterThanOrEqual(y - 1e-9)
    expect(r.x + r.w).toBeLessThanOrEqual(x + w + 1e-6)
    expect(r.y + r.h).toBeLessThanOrEqual(y + h + 1e-6)
    area += r.w * r.h
  }
  // tiles fill the rectangle …
  expect(area).toBeCloseTo(w * h, 5)
  // … without overlapping
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlapArea(rects[i], rects[j])).toBeLessThan(1e-6)
  return rects
}

describe('squarify', () => {
  it('reproduces the worked example of Bruls, Huizing & van Wijk (2000)', () => {
    // Areas 6, 6, 4, 3, 2, 2, 1 in a 6 × 4 rectangle (fig. 4 of the paper): the first row is the
    // two 6s side by side as 3 × 2 tiles... laid along the short side, i.e. a 3-wide strip on the
    // left holding two 3 × 2 tiles; then 4 and 3 share the next row.
    const rects = checkTreemap([6, 6, 4, 3, 2, 2, 1], 0, 0, 6, 4)
    const byValue = (i: number) => rects.find((r) => r.data === i)!
    expect(byValue(0)).toMatchObject({ x: 0, y: 0, w: 3, h: 2 })
    expect(byValue(1)).toMatchObject({ x: 0, y: 2, w: 3, h: 2 })
    // Second row: areas 4 and 3 across the top of the remaining 3 × 4 block, height 7/3.
    expect(byValue(2).x).toBeCloseTo(3, 9)
    expect(byValue(2).y).toBeCloseTo(0, 9)
    expect(byValue(2).h).toBeCloseTo(7 / 3, 9)
    expect(byValue(2).w).toBeCloseTo(12 / 7, 9)
    expect(byValue(3).h).toBeCloseTo(7 / 3, 9)
    expect(byValue(3).w).toBeCloseTo(9 / 7, 9)
  })

  it('areas are proportional, tiles fill the rectangle and never overlap', () => {
    checkTreemap([500, 300, 200, 120, 80, 50, 40, 25, 10, 5, 3, 1], 10, 20, 900, 520)
    checkTreemap([1, 1, 1, 1, 1, 1, 1, 1, 1], 0, 0, 300, 300)
    checkTreemap([42], 5, 5, 100, 60)
    const rnd = seeded(5)
    checkTreemap(Array.from({ length: 60 }, () => 1 + rnd() ** 4 * 2000), 0, 0, 1180, 470)
    checkTreemap(Array.from({ length: 25 }, () => 1 + rnd() * 9), 0, 0, 120, 900) // tall and narrow
  })

  it('keeps tiles close to square for comparable values', () => {
    const rects = checkTreemap(Array.from({ length: 16 }, () => 10), 0, 0, 400, 400)
    for (const r of rects) expect(Math.max(r.w / r.h, r.h / r.w)).toBeLessThan(1.01)
  })

  it('returns nothing for an empty or zero-area input', () => {
    expect(squarify([], 0, 0, 100, 100)).toEqual([])
    expect(squarify([{ value: 3, data: 'a' }], 0, 0, 0, 100)).toEqual([])
    expect(squarify([{ value: 0, data: 'a' }], 0, 0, 100, 100)).toEqual([])
  })
})

describe('clusterCorrelation', () => {
  // Two tight blocks (0, 2, 4 and 1, 3, 5) interleaved in the input order.
  const within = 0.85
  const across = 0.05
  const n = 6
  const m = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : i % 2 === j % 2 ? within : across)))
  const root = clusterCorrelation(m)

  it('returns a valid permutation of the assets', () => {
    expect([...root.members].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('puts correlated assets next to each other', () => {
    const order = root.members
    const parity = order.map((i) => i % 2)
    expect(parity.slice(0, 3).every((p) => p === parity[0])).toBe(true)
    expect(parity.slice(3).every((p) => p === parity[3])).toBe(true)
    expect(parity[0]).not.toBe(parity[3])
    const side = (k: 'left' | 'right') => [...root[k]!.members].sort((a, b) => a - b)
    expect([side('left'), side('right')].sort((a, b) => a[0] - b[0])).toEqual([[0, 2, 4], [1, 3, 5]])
  })

  it('merge heights are average-linkage distances 1 − r, increasing to the root', () => {
    expect(root.h).toBeCloseTo(1 - across, 12) // every cross pair is 0.95 apart
    expect(root.left!.h).toBeCloseTo(1 - within, 12)
    expect(root.right!.h).toBeCloseTo(1 - within, 12)
    const walk = (node: typeof root): void => {
      for (const c of [node.left, node.right]) if (c) {
        expect(c.h).toBeLessThanOrEqual(node.h + 1e-12)
        walk(c)
      }
    }
    walk(root)
  })

  it('matches a hand-worked average-linkage example', () => {
    // Distances: d(0,1) = 0.1, d(0,2) = 0.5, d(1,2) = 0.7, d(·,3) = 0.9.
    // Step 1 merges {0,1} at 0.1; step 2 joins 2 at mean(0.5, 0.7) = 0.6; root at 0.9.
    const d = [[0, 0.1, 0.5, 0.9], [0.1, 0, 0.7, 0.9], [0.5, 0.7, 0, 0.9], [0.9, 0.9, 0.9, 0]]
    const r = clusterCorrelation(d.map((row) => row.map((v) => 1 - v)))
    expect(r.h).toBeCloseTo(0.9, 12)
    expect(r.left!.h).toBeCloseTo(0.6, 12)
    expect(r.left!.left!.h).toBeCloseTo(0.1, 12)
    expect(r.members).toEqual([0, 1, 2, 3])
  })
})

describe('drawdownEpisodes', () => {
  it('finds peak, trough, recovery and depth for a known series', () => {
    //        0    1    2   3   4    5    6    7    8
    const v = [100, 120, 90, 80, 110, 130, 125, 104, 140]
    expect(drawdownEpisodes(v)).toEqual([
      { peak: 1, trough: 3, recovery: 5, depth: 80 / 120 - 1 },
      { peak: 5, trough: 7, recovery: 8, depth: 104 / 130 - 1 },
    ])
    const max = Math.min(...drawdownEpisodes(v).map((e) => e.depth))
    expect(max).toBeCloseTo(-1 / 3, 12) // maximum drawdown −33.3%
  })

  it('leaves recovery null while still underwater', () => {
    const eps = drawdownEpisodes([100, 150, 120, 75, 90])
    expect(eps).toEqual([{ peak: 1, trough: 3, recovery: null, depth: -0.5 }])
  })

  it('a rising series has no drawdowns; regaining the exact peak counts as recovery', () => {
    expect(drawdownEpisodes([1, 2, 3, 4])).toEqual([])
    expect(drawdownEpisodes([10, 8, 10])).toEqual([{ peak: 0, trough: 1, recovery: 2, depth: 8 / 10 - 1 }])
  })

  it('agrees with a brute-force maximum drawdown on a random walk', () => {
    const rnd = seeded(77)
    const v = [100]
    for (let i = 1; i < 500; i++) v.push(v[i - 1] * (1 + (rnd() - 0.48) * 0.04))
    let peak = -Infinity
    let brute = 0
    for (const x of v) {
      peak = Math.max(peak, x)
      brute = Math.min(brute, x / peak - 1)
    }
    const eps = drawdownEpisodes(v)
    expect(Math.min(...eps.map((e) => e.depth))).toBeCloseTo(brute, 12)
    for (const e of eps) {
      expect(e.trough).toBeGreaterThan(e.peak)
      if (e.recovery != null) {
        expect(e.recovery).toBeGreaterThan(e.trough)
        expect(v[e.recovery]).toBeGreaterThanOrEqual(v[e.peak])
      }
      expect(v[e.trough]).toBe(Math.min(...v.slice(e.peak, (e.recovery ?? v.length - 1) + 1)))
    }
  })
})

describe('finance helpers', () => {
  it('niceStep, ticks and niceDomain', () => {
    expect(niceStep(100, 5)).toBe(20)
    expect(niceStep(1, 4)).toBe(0.25)
    expect(niceStep(7, 5)).toBe(1)
    expect(ticks(0, 100, 5).map((v) => v + 0)).toEqual([0, 20, 40, 60, 80, 100]) // + 0 folds −0, see below
    expect(ticks(98.2, 101.7, 4)).toEqual([99, 100, 101])
    expect(niceDomain(98.2, 101.7, 4)).toEqual([98, 102])
    expect(decimalsFor(0.25)).toBe(1)
    expect(decimalsFor(0.01)).toBe(2)
    expect(decimalsFor(5)).toBe(0)
  })

  /*
   * KNOWN BUG (finance/util.ts `ticks`), kept as a failing expectation rather than adjusted:
   * `ticks(0, 100, 5)[0]` is −0, because `Math.ceil(0 / step - 1e-9)` is −0 and −0 · step stays −0.
   * The same happens when a negative range steps up to zero (`ticks(-0.3, 0, 3)` ends in −0).
   * The built-in charts guard with `t === 0`, but any formatter based on `toLocaleString`
   * prints it as "-0" / "-0.00" (e.g. YieldCurve's default `format` for a domain starting at 0).
   * Remove `.fails` once `ticks` normalises zero (e.g. `|| 0`).
   */
  it('ticks never returns negative zero', () => {
    const all = [...ticks(0, 100, 5), ...ticks(-0.3, 0, 3), ...ticks(0, 4.5, 5)]
    expect(all.filter((v) => Object.is(v, -0))).toEqual([])
  })

  it('scale maps a domain to a range and is flat for an empty domain', () => {
    const f = scale(0, 10, 100, 200)
    expect(f(0)).toBe(100)
    expect(f(5)).toBe(150)
    expect(f(10)).toBe(200)
    expect(scale(3, 3, 0, 50)(3)).toBe(0)
  })

  it('business days skip weekends; dates are parsed as UTC', () => {
    // 2026-11-27 is a Friday.
    expect(businessDays('2026-11-27', 4)).toEqual(['2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02'])
    expect(businessDays('2026-11-28', 1)).toEqual(['2026-11-30']) // starting on a Saturday
    expect(daysBetween('2026-02-27', '2026-03-01')).toBe(2)
    expect(daysBetween('2028-02-27', '2028-03-01')).toBe(3) // leap year
    expect(fmtDate('2026-11-27')).toBe('Nov 27, 2026')
    expect(fmtDate('2026-01-05', false)).toBe('Jan 5')
  })

  it('number formats', () => {
    expect(fixed(1234.5)).toBe('1,234.50')
    expect(signed(1.234)).toBe('+1.23')
    expect(signed(-1.234, 1, '%')).toBe('−1.2%')
    expect(signed(0)).toBe('±0.00')
    expect(compact(1_250_000)).toBe('1.3M')
    expect(compact(-3_400)).toBe('−3.4K')
    expect(compact(2.7e12, 2)).toBe('2.70T')
    expect(compact(950)).toBe('950')
  })

  it('colour parsing and ramps', () => {
    expect(parseColor('#fff')).toEqual([255, 255, 255])
    expect(parseColor('#16a34a')).toEqual([22, 163, 74])
    expect(parseColor('rgb(10, 20, 30)')).toEqual([10, 20, 30])
    const stops: [number, number, number][] = [[0, 0, 0], [255, 255, 255]]
    expect(rampAt(stops, 0).map(Math.round)).toEqual([0, 0, 0])
    expect(rampAt(stops, 1).map(Math.round)).toEqual([255, 255, 255])
    // Midpoint in linear light: 0.5 → sRGB 188 (not 128).
    expect(rampAt(stops, 0.5).map(Math.round)).toEqual([188, 188, 188])
  })
})
