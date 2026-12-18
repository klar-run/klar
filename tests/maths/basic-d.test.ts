/**
 * Connected scatter's Catmull–Rom controls and arrow tangents, the bar chart
 * race's ranks and interpolated frames, the Venn diagram's lens areas,
 * inclusion–exclusion and layout, and the circular bar chart's area-true radii
 * and slots. Reference values are worked by hand in the comments.
 */
import { describe, expect, it } from 'vitest'
import { catmullRomControls, connectedPath, connectedScatterToRows, segmentArrows } from '@/components/charts/basic/ConnectedScatter'
import { barRaceToRows, raceEase, raceFrame, raceRanks } from '@/components/charts/basic/BarRace'
import { circleOverlap, distanceForOverlap, vennExclusive, vennLayout, vennRegionAreas, vennToRows } from '@/components/charts/basic/Venn'
import { circularBarLayout, circularBarRadius, circularBarToRows } from '@/components/charts/basic/CircularBar'

describe('connected scatter geometry', () => {
  it('Catmull–Rom controls: p1 + (p2 − p0)/6 and p2 − (p3 − p1)/6, ends clamped', () => {
    // (0,0) (1,1) (2,0). Segment 0: p0 = p1 = (0,0) → c1 = (0,0) + ((1,1) − (0,0))/6 = (1/6, 1/6);
    //   c2 = (1,1) − ((2,0) − (0,0))/6 = (2/3, 1).
    // Segment 1: c1 = (1,1) + ((2,0) − (0,0))/6 = (4/3, 1); p3 = p2 = (2,0) → c2 = (2,0) − ((2,0) − (1,1))/6 = (11/6, 1/6).
    const c = catmullRomControls([
      [0, 0],
      [1, 1],
      [2, 0],
    ])
    expect(c).toHaveLength(2)
    expect(c[0][0][0]).toBeCloseTo(1 / 6, 12)
    expect(c[0][0][1]).toBeCloseTo(1 / 6, 12)
    expect(c[0][1][0]).toBeCloseTo(2 / 3, 12)
    expect(c[0][1][1]).toBeCloseTo(1, 12)
    expect(c[1][0][0]).toBeCloseTo(4 / 3, 12)
    expect(c[1][1][0]).toBeCloseTo(11 / 6, 12)
    expect(c[1][1][1]).toBeCloseTo(1 / 6, 12)
  })

  it('evenly spaced collinear points give a straight spline (controls at the thirds)', () => {
    const c = catmullRomControls([
      [0, 0],
      [3, 3],
      [6, 6],
      [9, 9],
    ])
    // interior segment 1: c1 = (3,3) + ((6,6) − (0,0))/6 = (4,4); c2 = (6,6) − ((9,9) − (3,3))/6 = (5,5)
    expect(c[1]).toEqual([
      [4, 4],
      [5, 5],
    ])
  })

  it('paths: straight segments, or cubic Béziers through every point', () => {
    expect(
      connectedPath(
        [
          [0, 0],
          [10, 5],
        ],
        'smooth',
      ),
    ).toBe('M0,0L10,5')
    expect(
      connectedPath(
        [
          [0, 0],
          [1, 1],
          [2, 0],
        ],
        'linear',
      ),
    ).toBe('M0,0L1,1L2,0')
    const d = connectedPath([
      [0, 0],
      [1, 1],
      [2, 0],
    ])
    expect(d.startsWith('M0,0C0.17,0.17 0.67,1 1,1C')).toBe(true)
    expect(d.endsWith(' 2,0')).toBe(true)
  })

  it('arrows sit mid-segment and point along the tangent', () => {
    const [a] = segmentArrows(
      [
        [0, 0],
        [4, 3],
      ],
      'linear',
    )
    expect(a.x).toBe(2)
    expect(a.y).toBe(1.5)
    expect(a.length).toBe(5)
    expect(a.angle).toBeCloseTo(Math.atan2(3, 4), 12)
    // Symmetric bump (0,0) (1,1) (2,0): at the apex of each half the Bézier midpoint of segment 0 is
    // (0 + 3/6 + 3·2/3 + 1)/8 = 0.4375 in x and (0 + 3/6 + 3 + 1)/8 = 0.5625 in y.
    const s = segmentArrows([
      [0, 0],
      [1, 1],
      [2, 0],
    ])
    expect(s[0].x).toBeCloseTo(0.4375, 12)
    expect(s[0].y).toBeCloseTo(0.5625, 12)
    // the curve is mirror-symmetric, so the two tangents mirror too
    expect(s[1].angle).toBeCloseTo(-s[0].angle, 12)
  })

  it('rows: one per observation', () => {
    expect(connectedScatterToRows([{ id: 'a', label: 'A', points: [{ label: '2025', x: 1, y: 2 }] }], 'Growth', 'Margin')).toEqual([{ series: 'A', when: '2025', Growth: 1, Margin: 2 }])
  })
})

describe('bar chart race', () => {
  it('ranks descend, ties keep input order', () => {
    expect(raceRanks([5, 9, 5, 1])).toEqual([1, 0, 2, 3])
  })

  it('smoothstep easing: 0, ½ and 1 are fixed, ¼ → 0.15625', () => {
    expect(raceEase(0)).toBe(0)
    expect(raceEase(0.5)).toBe(0.5)
    expect(raceEase(1)).toBe(1)
    expect(raceEase(0.25)).toBeCloseTo(0.15625, 12)
  })

  const items = [
    { values: [10, 20] }, // A: rank 0 → 1
    { values: [8, 30] }, //  B: rank 1 → 0
    { values: [1, 2] }, //   C: rank 2 → 3
    { values: [0, 5] }, //   D: rank 3 → 2
  ]

  it('on a frame: exact values and integer slots; the top-n cut drops the rest', () => {
    const f0 = raceFrame(items, 0, 2)
    expect(f0.map((b) => [b.index, b.value, b.position, b.presence])).toEqual([
      [0, 10, 0, 1],
      [1, 8, 1, 1],
    ])
  })

  it('between frames: values linear, slots eased, entering bars fade in', () => {
    // t = 0.25: A = 10 + 10·0.25 = 12.5, B = 8 + 22·0.25 = 13.5; e = 0.15625
    // slots: A 0 → 1 = 0.15625, B 1 → 0 = 0.84375. Top 3: C is 2 → 3 (leaving), D 3 → 2 (entering)
    const f = raceFrame(items, 0.25, 3)
    const by = Object.fromEntries(f.map((b) => [b.index, b]))
    expect(by[0].value).toBeCloseTo(12.5, 12)
    expect(by[1].value).toBeCloseTo(13.5, 12)
    expect(by[0].position).toBeCloseTo(0.15625, 12)
    expect(by[1].position).toBeCloseTo(0.84375, 12)
    expect(by[2].presence).toBeCloseTo(1 - 0.15625, 12)
    expect(by[3].presence).toBeCloseTo(0.15625, 12)
    expect(f.map((b) => b.index)).toEqual([0, 1, 2, 3])
  })

  it('t is clamped; missing values count as 0', () => {
    expect(raceFrame(items, 9, 1)[0]).toMatchObject({ index: 1, value: 30, position: 0 })
    expect(raceFrame([{ values: [NaN] }, { values: [3] }], 0, 2).map((b) => b.value)).toEqual([3, 0])
    expect(raceFrame([], 0, 3)).toEqual([])
  })

  it('rows: one per item, a column per frame', () => {
    expect(barRaceToRows(['2025', '2026'], [{ id: 'a', label: 'Oslo', group: 'no', values: [1, 2] }], [{ id: 'no', label: 'Norway' }])).toEqual([{ item: 'Oslo', group: 'Norway', 2025: 1, 2026: 2 }])
  })
})

describe('Venn / Euler', () => {
  it('lens area of two unit circles one radius apart: 2π/3 − √3/2', () => {
    // 2r²·acos(d/2r) − (d/2)·√(4r² − d²) = 2·π/3 − ½·√3 = 1.228369…
    expect(circleOverlap(1, 1, 1)).toBeCloseTo((2 * Math.PI) / 3 - Math.sqrt(3) / 2, 12)
    expect(circleOverlap(1, 1, 2)).toBe(0)
    expect(circleOverlap(2, 1, 0.5)).toBeCloseTo(Math.PI, 12)
    expect(circleOverlap(1, 1, 0)).toBeCloseTo(Math.PI, 12)
  })

  it('distanceForOverlap inverts circleOverlap', () => {
    for (const [r1, r2, d] of [
      [1, 1, 1],
      [2, 1.2, 2.4],
      [3, 0.8, 2.5],
    ]) {
      expect(distanceForOverlap(r1, r2, circleOverlap(r1, r2, d))).toBeCloseTo(d, 9)
    }
    expect(distanceForOverlap(2, 1, 0)).toBeGreaterThan(3)
    expect(distanceForOverlap(2, 1, 99)).toBe(1)
  })

  it('exclusive regions by inclusion–exclusion', () => {
    // A 100, B 80, C 60; AB 30, AC 20, BC 10, ABC 5.
    // only A = 100 − 30 − 20 + 5 = 55; only B = 80 − 30 − 10 + 5 = 45; only C = 60 − 20 − 10 + 5 = 35
    // AB only = 30 − 5 = 25; AC only = 15; BC only = 5; ABC = 5. Union = 185.
    const r = vennExclusive(
      [
        { id: 'a', size: 100 },
        { id: 'b', size: 80 },
        { id: 'c', size: 60 },
      ],
      [
        { sets: ['a', 'b'], size: 30 },
        { sets: ['c', 'a'], size: 20 },
        { sets: ['b', 'c'], size: 10 },
        { sets: ['a', 'b', 'c'], size: 5 },
      ],
    )
    expect(r.map((x) => [x.sets.join(''), x.size])).toEqual([
      ['a', 55],
      ['b', 45],
      ['c', 35],
      ['ab', 25],
      ['ac', 15],
      ['bc', 5],
      ['abc', 5],
    ])
    expect(r.reduce((s, x) => s + x.size, 0)).toBe(100 + 80 + 60 - 30 - 20 - 10 + 5)
  })

  it('two-set Euler layout is exact: circle areas are the sizes, the lens is the overlap', () => {
    const c = vennLayout(
      [
        { id: 'a', size: 40 },
        { id: 'b', size: 25 },
      ],
      [{ sets: ['a', 'b'], size: 9 }],
    )
    expect(Math.PI * c[0].r ** 2).toBeCloseTo(40, 9)
    expect(Math.PI * c[1].r ** 2).toBeCloseTo(25, 9)
    expect(circleOverlap(c[0].r, c[1].r, Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y))).toBeCloseTo(9, 6)
    // measured on a grid, the exclusive regions come out 31 / 16 / 9 to within 1.5%
    const areas = vennRegionAreas(c, 400)
    expect(areas[0]).toBeCloseTo(31, 0)
    expect(areas[1]).toBeCloseTo(16, 0)
    expect(Math.abs(areas[2] - 9) / 9).toBeLessThan(0.015)
  })

  it('three-set layout honours every pairwise distance; classic is an equilateral triangle', () => {
    const sets = [
      { id: 'a', size: 50 },
      { id: 'b', size: 40 },
      { id: 'c', size: 30 },
    ]
    const ov = [
      { sets: ['a', 'b'], size: 12 },
      { sets: ['a', 'c'], size: 8 },
      { sets: ['b', 'c'], size: 6 },
      { sets: ['a', 'b', 'c'], size: 3 },
    ]
    const c = vennLayout(sets, ov)
    const d = (i: number, j: number) => Math.hypot(c[i].x - c[j].x, c[i].y - c[j].y)
    expect(circleOverlap(c[0].r, c[1].r, d(0, 1))).toBeCloseTo(12, 6)
    expect(circleOverlap(c[0].r, c[2].r, d(0, 2))).toBeCloseTo(8, 6)
    expect(circleOverlap(c[1].r, c[2].r, d(1, 2))).toBeCloseTo(6, 6)
    const v = vennLayout(sets, ov, false)
    expect(v.map((q) => q.r)).toEqual([1, 1, 1])
    expect(v[2].x).toBeCloseTo(0.5, 12)
    expect(v[2].y).toBeCloseTo(Math.sqrt(3) / 2, 12)
  })

  it('rows name each region and give its share of the union', () => {
    const rows = vennToRows(
      [
        { id: 'a', label: 'App', size: 10 },
        { id: 'n', label: 'News', size: 6 },
      ],
      [{ sets: ['a', 'n'], size: 4 }],
    )
    expect(rows).toEqual([
      { region: 'App only', size: 6, share: 0.5 },
      { region: 'News only', size: 2, share: 2 / 12 },
      { region: 'Both: App & News', size: 4, share: 4 / 12 },
    ])
  })
})

describe('circular bar chart', () => {
  it('sqrt radius keeps the annular sector area proportional to the value', () => {
    // r0 = 10, R = 50, max 100: area-true r = √(100 + 2400·v/100). v = 25 → √700; v = 100 → 50.
    expect(circularBarRadius(25, 100, 10, 50)).toBeCloseTo(Math.sqrt(700), 12)
    expect(circularBarRadius(100, 100, 10, 50)).toBe(50)
    expect(circularBarRadius(0, 100, 10, 50)).toBe(10)
    expect(circularBarRadius(25, 100, 10, 50, 'linear')).toBe(20)
    // twice the value, twice the ring area
    const ring = (v: number) => circularBarRadius(v, 100, 10, 50) ** 2 - 100
    expect(ring(40) / ring(20)).toBeCloseTo(2, 12)
  })

  it('slots: ranked inside groups, with gap slots between groups', () => {
    const data = [
      { label: 'a', value: 1, group: 'x' },
      { label: 'b', value: 3, group: 'y' },
      { label: 'c', value: 2, group: 'x' },
      { label: 'd', value: 5, group: 'y' },
    ]
    // open sweep of 6 rad: 4 bars + 1 gap between the two groups → 5 slots of 6/5 = 1.2,
    // the whole run shifted by (2π − 6)/2 so the opening is centred on 12 o'clock
    const s = circularBarLayout(data, { groups: ['x', 'y'], groupGap: 1, sweep: 6, pad: 0 })
    const o = Math.PI - 3
    expect(s.map((q) => q.index)).toEqual([2, 0, 3, 1])
    expect(s.map((q) => +(q.a0 - o).toFixed(9))).toEqual([0, 1.2, 3.6, 4.8])
    expect(s[3].a1).toBeCloseTo(6 + o, 12)
  })

  it('a closed ring opens a gap after every group and centres the first on 12 o’clock', () => {
    // 4 bars, 2 groups, gap 1 → 6 slots of 2π/6; shifted by half a gap slot
    const s = circularBarLayout(
      [
        { label: 'a', value: 1, group: 'x' },
        { label: 'b', value: 2, group: 'x' },
        { label: 'c', value: 3, group: 'y' },
        { label: 'd', value: 4, group: 'y' },
      ],
      { groups: ['x', 'y'], groupGap: 1, pad: 0 },
    )
    const step = (Math.PI * 2) / 6
    expect(s[0].a0).toBeCloseTo(step / 2, 12)
    expect(s[2].a0).toBeCloseTo(3 * step + step / 2, 12)
    expect(s.map((q) => q.index)).toEqual([1, 0, 3, 2])
  })

  it('ungrouped and unsorted keeps input order', () => {
    const s = circularBarLayout(
      [
        { label: 'a', value: 1 },
        { label: 'b', value: 9 },
      ],
      { sort: 'none', sweep: 2, pad: 0.25 },
    )
    const o = Math.PI - 1
    expect(s.map((q) => q.index)).toEqual([0, 1])
    expect(s.map((q) => [q.a0 - o, q.a1 - o].map((v) => +v.toFixed(9)))).toEqual([
      [0.25, 0.75],
      [1.25, 1.75],
    ])
    expect(circularBarToRows([{ label: 'a', value: 1, group: 'x' }], [{ id: 'x', label: 'X' }])).toEqual([{ label: 'a', group: 'X', value: 1 }])
  })
})
