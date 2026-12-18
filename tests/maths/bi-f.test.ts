/**
 * Cycle-plot grouping and seasonal index, spiral placement and its inverse, and the Voronoi
 * treemap geometry (shoelace area, half-plane clipping, power-diagram bisectors) and its
 * area-fitting iteration, against values worked out by hand.
 */
import { describe, expect, it } from 'vitest'
import { cycleModel, cyclePlotToRows, seasonalIndex, weekOf } from '@/components/charts/bi/CyclePlot'
import { dayNormals, dayOfYear, daysInYear, spiralDays, spiralHit, spiralPoint, type SpiralGeometry } from '@/components/charts/bi/SpiralPlot'
import { voronoiTreemap, voronoiTreemapToRows, type VoronoiDatum } from '@/components/charts/bi/VoronoiTreemap'
import { clipHalfPlane, insetPolygon, polygonArea, polygonCentroid, powerCells, shapePolygon, voronoiMap, type Pt } from '@/components/charts/bi/voronoi-geom'

const square = (s: number): Pt[] => [
  [0, 0],
  [s, 0],
  [s, s],
  [0, s],
]

/* ------------------------------------------------------------------ */
/*  Cycle plot                                                        */
/* ------------------------------------------------------------------ */

describe('weekOf', () => {
  it('Wednesday 5 Aug 2026 belongs to the week of Monday 3 Aug (or Sunday 2 Aug)', () => {
    expect(weekOf('2026-08-05')).toBe('2026-08-03')
    expect(weekOf('2026-08-05', 0)).toBe('2026-08-02')
    expect(weekOf('2026-08-03')).toBe('2026-08-03')
    expect(weekOf('2026-08-09')).toBe('2026-08-03')
    // across a year boundary: Thu 1 Jan 2026 → Mon 29 Dec 2025
    expect(weekOf('2026-01-01')).toBe('2025-12-29')
  })
})

describe('cycleModel', () => {
  const data = [
    { date: '2024-01-01', value: 10 },
    { date: '2024-01-02', value: 20 },
    { date: '2025-01-05', value: 30 },
    { date: '2024-02-10', value: 5 },
    { date: '2024-03-01', value: Number.NaN },
  ]
  it('month cycle: cells averaged, one point per year, panel means', () => {
    const m = cycleModel(data)
    expect(m.periods).toEqual(['2024', '2025'])
    expect(m.panels).toHaveLength(12)
    expect(m.panels[0].label).toBe('Jan')
    expect(m.panels[0].points.map((p) => [p.period, p.p, p.value, p.n])).toEqual([
      ['2024', 0, 15, 2],
      ['2025', 1, 30, 1],
    ])
    expect(m.panels[0].mean).toBe(22.5)
    expect(m.panels[1].points.map((p) => p.value)).toEqual([5])
    expect(m.panels[2].points).toEqual([]) // NaN skipped
    expect(m.mean).toBeCloseTo(50 / 3, 12)
  })
  it('sum aggregate', () => {
    expect(cycleModel(data, { aggregate: 'sum' }).panels[0].points[0].value).toBe(30)
  })
  it('weekday cycle starts on the week start and keeps the last N weeks', () => {
    const wk = [
      { date: '2026-08-03', value: 10 }, // Mon
      { date: '2026-08-10', value: 20 }, // Mon
      { date: '2026-08-04', value: 7 }, // Tue
    ]
    const m = cycleModel(wk, { cycle: 'weekday' })
    expect(m.panels.map((p) => p.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(m.periods).toEqual(['2026-08-03', '2026-08-10'])
    expect(m.panels[0].points.map((p) => p.value)).toEqual([10, 20])
    expect(m.panels[0].mean).toBe(15)
    expect(m.panels[1].points.map((p) => [p.p, p.value])).toEqual([[0, 7]])
    const last = cycleModel(wk, { cycle: 'weekday', last: 1 })
    expect(last.panels[0].points.map((p) => [p.p, p.value])).toEqual([[0, 20]])
    expect(last.panels[1].points).toEqual([])
    expect(cycleModel(wk, { cycle: 'weekday', weekStart: 0 }).panels[0].label).toBe('Sun')
  })
  it('seasonal index is each panel mean over the mean of panel means', () => {
    const idx = seasonalIndex(cycleModel(data).panels)
    // panel means 22.5 and 5 → base 13.75
    expect(idx[0]).toBeCloseTo(22.5 / 13.75, 12)
    expect(idx[1]).toBeCloseTo(5 / 13.75, 12)
    expect(idx[2]).toBeNaN()
  })
  it('rows carry the panel mean and the deviation from it', () => {
    const rows = cyclePlotToRows(data)
    expect(rows[0]).toEqual({ panel: 'Jan', period: '2024', value: 15, panelMean: 22.5, deviation: -7.5, observations: 2 })
    expect(rows).toHaveLength(3)
  })
})

/* ------------------------------------------------------------------ */
/*  Spiral                                                            */
/* ------------------------------------------------------------------ */

describe('calendar helpers', () => {
  it('leap years and day of year', () => {
    expect(daysInYear(2024)).toBe(366)
    expect(daysInYear(2023)).toBe(365)
    expect(daysInYear(1900)).toBe(365)
    expect(daysInYear(2000)).toBe(366)
    expect(dayOfYear('2024-01-01')).toBe(0)
    expect(dayOfYear('2024-03-01')).toBe(60)
    expect(dayOfYear('2023-03-01')).toBe(59)
    expect(dayOfYear('2024-12-31')).toBe(365)
  })
  it('spiralDays sorts, numbers the turns from the first year and drops non-finite values', () => {
    const d = spiralDays([
      { date: '2025-07-02', value: 3 },
      { date: '2024-01-01', value: 1 },
      { date: '2024-07-02', value: Number.POSITIVE_INFINITY },
    ])
    expect(d.map((x) => [x.date, x.turn, x.doy, x.days])).toEqual([
      ['2024-01-01', 0, 0, 366],
      ['2025-07-02', 1, 182, 365],
    ])
    expect(d[1].frac).toBeCloseTo(182 / 365, 12)
  })
})

describe('spiral geometry', () => {
  const g: SpiralGeometry = { cx: 100, cy: 100, r0: 10, pitch: 20 }
  it('angle 0 at 12 o’clock, clockwise; radius grows one pitch per turn', () => {
    const p0 = spiralPoint(g, 0)
    expect(p0[0]).toBeCloseTo(100, 12)
    expect(p0[1]).toBeCloseTo(90, 12)
    const q = spiralPoint(g, 0.25) // r = 15, 3 o'clock
    expect(q[0]).toBeCloseTo(115, 12)
    expect(q[1]).toBeCloseTo(100, 12)
    const h = spiralPoint(g, 1.5) // r = 40, 6 o'clock
    expect(h[0]).toBeCloseTo(100, 12)
    expect(h[1]).toBeCloseTo(140, 12)
    const o = spiralPoint(g, 0.75, 5) // r = 25 + 5, 9 o'clock
    expect(o[0]).toBeCloseTo(70, 12)
  })
  it('spiralHit inverts the band centre for every turn and angle', () => {
    const band = 18
    for (let turn = 0; turn < 5; turn++)
      for (const frac of [0.01, 0.2, 0.5, 0.77, 0.98]) {
        const [x, y] = spiralPoint(g, turn + frac, band / 2)
        const hit = spiralHit(g, x, y, 5, band)
        expect(hit?.turn).toBe(turn)
        expect(hit!.frac).toBeCloseTo(frac, 9)
      }
  })
  it('spiralHit returns null in the centre and beyond the last turn', () => {
    expect(spiralHit(g, 100, 100, 3, 18)).toBeNull()
    const [x, y] = spiralPoint(g, 3.5, 9)
    expect(spiralHit(g, x, y, 3, 18)).toBeNull()
  })
  it('dayNormals averages a date across years (window 0) and its neighbours (window 1)', () => {
    const d = spiralDays([
      { date: '2023-01-02', value: 2 },
      { date: '2024-01-02', value: 4 },
      { date: '2024-01-03', value: 9 },
    ])
    expect(dayNormals(d, 0).get(1)).toBe(3)
    expect(dayNormals(d, 1).get(1)).toBeCloseTo(5, 12)
    expect(dayNormals(d, 0).has(5)).toBe(false)
  })
})

/* ------------------------------------------------------------------ */
/*  Voronoi geometry                                                  */
/* ------------------------------------------------------------------ */

describe('polygon basics', () => {
  it('shoelace area and centroid', () => {
    expect(polygonArea(square(10))).toBe(100)
    expect(polygonArea([...square(10)].reverse())).toBe(100)
    expect(polygonArea([[0, 0], [4, 0], [0, 3]])).toBe(6)
    const c = polygonCentroid([[0, 0], [6, 0], [6, 2], [0, 2]])
    expect(c[0]).toBeCloseTo(3, 12)
    expect(c[1]).toBeCloseTo(1, 12)
    // right triangle: centroid at the mean of the vertices
    const t = polygonCentroid([[0, 0], [6, 0], [0, 3]])
    expect(t[0]).toBeCloseTo(2, 12)
    expect(t[1]).toBeCloseTo(1, 12)
  })
  it('half-plane clip keeps x ≤ 4 of a 10 × 10 square; the diagonal halves it', () => {
    expect(polygonArea(clipHalfPlane(square(10), 1, 0, 4))).toBeCloseTo(40, 12)
    expect(polygonArea(clipHalfPlane(square(10), 1, 1, 10))).toBeCloseTo(50, 12)
    expect(clipHalfPlane(square(10), 1, 0, -1)).toEqual([])
    expect(polygonArea(clipHalfPlane(square(10), 1, 0, 20))).toBe(100)
  })
  it('inset moves every edge in: a 10 square inset by 1 is 8 × 8', () => {
    expect(polygonArea(insetPolygon(square(10), 1))).toBeCloseTo(64, 9)
    expect(insetPolygon(square(10), 6)).toEqual([])
  })
  it('shapes: circle ≈ πR², hexagon = (3√3/2)R²', () => {
    expect(polygonArea(shapePolygon('circle', 200, 200, 720)) / (Math.PI * 100 * 100)).toBeCloseTo(1, 4)
    const R = Math.min(200 / Math.sqrt(3), 100)
    expect(polygonArea(shapePolygon('hexagon', 200, 200))).toBeCloseTo(((3 * Math.sqrt(3)) / 2) * R * R, 9)
  })
})

describe('power diagram', () => {
  it('equal weights: the perpendicular bisector splits the square in half', () => {
    const cells = powerCells(
      [
        [2, 5],
        [8, 5],
      ],
      [0, 0],
      square(10),
    )
    expect(polygonArea(cells[0])).toBeCloseTo(50, 12)
    expect(polygonArea(cells[1])).toBeCloseTo(50, 12)
  })
  it('w₁ − w₂ = 24 moves the boundary to x = 7: (x−2)² − (x−8)² = 24 ⇒ 12x − 60 = 24', () => {
    const cells = powerCells(
      [
        [2, 5],
        [8, 5],
      ],
      [24, 0],
      square(10),
    )
    expect(polygonArea(cells[0])).toBeCloseTo(70, 12)
    expect(polygonArea(cells[1])).toBeCloseTo(30, 12)
    // adding a constant to every weight changes nothing
    const shifted = powerCells(
      [
        [2, 5],
        [8, 5],
      ],
      [124, 100],
      square(10),
    )
    expect(polygonArea(shifted[0])).toBeCloseTo(70, 12)
  })
  it('cells tile the clip polygon', () => {
    const sites: Pt[] = [[1, 1], [9, 2], [5, 5], [2, 8], [8, 9]]
    const cells = powerCells(sites, [0, 3, 1, 0, 2], square(10))
    expect(cells.reduce((s, c) => s + polygonArea(c), 0)).toBeCloseTo(100, 9)
  })
})

describe('voronoiMap', () => {
  const circle = shapePolygon('circle', 600, 500)
  const area = polygonArea(circle)
  const cases = [
    [1, 2, 3, 4, 5, 6, 7, 8],
    [40, 22, 14, 9, 6, 4, 3, 2],
    [30, 25, 20, 10, 8, 4, 2, 1, 0.5, 0.3, 0.2, 0.1],
    [100, 1, 1, 1],
  ]
  for (const values of cases)
    it(`fits ${values.length} cells to within the tolerance (${values.join(', ')})`, () => {
      const m = voronoiMap(values, circle)
      const sum = values.reduce((s, v) => s + v, 0)
      expect(m.error).toBeLessThan(0.002)
      expect(m.cells.every((c) => c.length >= 3)).toBe(true)
      expect(m.cells.reduce((s, c) => s + polygonArea(c), 0)).toBeCloseTo(area, 6)
      // total misplaced area < 0.2% ⇒ no cell is off by more than 0.4% of the whole
      for (let i = 0; i < values.length; i++) expect(Math.abs(polygonArea(m.cells[i]) / area - values[i] / sum)).toBeLessThan(0.004)
    })
  it('converges: the error after the run is far below the error of the first round', () => {
    const one = voronoiMap([1, 2, 3, 4, 5, 6, 7, 8], circle, { maxIter: 1, tolerance: 0 })
    const many = voronoiMap([1, 2, 3, 4, 5, 6, 7, 8], circle)
    expect(one.error).toBeGreaterThan(0.05)
    expect(many.error).toBeLessThan(one.error / 20)
  })
  it('is deterministic and handles one or no value', () => {
    const a = voronoiMap([3, 1, 2], circle)
    const b = voronoiMap([3, 1, 2], circle)
    expect(a.sites).toEqual(b.sites)
    expect(voronoiMap([5], circle).cells[0]).toBe(circle)
    expect(voronoiMap([], circle).cells).toEqual([])
  })
})

describe('voronoiTreemap', () => {
  const tree: VoronoiDatum = {
    name: 'All',
    children: [
      { name: 'A', children: [{ name: 'a1', value: 30 }, { name: 'a2', value: 10 }] },
      { name: 'B', children: [{ name: 'b1', value: 20 }, { name: 'b2', value: 20 }, { name: 'b3', value: 0 }] },
      { name: 'C', value: 20 },
    ],
  }
  it('values sum up, zero leaves drop, children sort by value', () => {
    const nodes = voronoiTreemap(tree, square(300))
    expect(nodes[0].value).toBe(100)
    expect(nodes[0].children.map((c) => nodes[c].name)).toEqual(['A', 'B', 'C'])
    expect(nodes.find((n) => n.name === 'b3')).toBeUndefined()
    expect(nodes.find((n) => n.name === 'a1')!.path).toEqual(['A', 'a1'])
  })
  it('top-level cells take their share of the outline; leaves their share of the parent (inset) cell', () => {
    const padding = 4
    const nodes = voronoiTreemap(tree, square(300), { padding })
    const total = polygonArea(square(300))
    for (const id of nodes[0].children) expect(Math.abs(polygonArea(nodes[id].polygon) / total - nodes[id].value / 100)).toBeLessThan(0.004)
    for (const n of nodes.filter((x) => x.depth === 1 && x.children.length)) {
      const room = polygonArea(insetPolygon(n.polygon, padding))
      const kids = n.children.map((c) => nodes[c])
      expect(kids.reduce((s, k) => s + polygonArea(k.polygon), 0)).toBeCloseTo(room, 6)
      for (const k of kids) expect(Math.abs(polygonArea(k.polygon) / room - k.value / n.value)).toBeLessThan(0.004)
    }
  })
  it('rows: path, level and shares', () => {
    const rows = voronoiTreemapToRows(tree)
    expect(rows.map((r) => r.path)).toEqual(['A', 'A / a1', 'A / a2', 'B', 'B / b1', 'B / b2', 'C'])
    expect(rows[1]).toEqual({ path: 'A / a1', name: 'a1', level: 2, value: 30, shareOfParent: 0.75, shareOfTotal: 0.3 })
  })
})
