/**
 * Grouped median and band parsing (population pyramid), front-chain circle packing and
 * the minimal enclosing circle (circle packing), icon counts and largest-remainder
 * apportionment (pictogram), against values worked out by hand or from textbooks.
 */
import { describe, expect, it } from 'vitest'
import { bandBounds, groupedMedian, populationPyramidToRows, pyramidMedians } from '@/components/charts/bi/PopulationPyramid'
import { circlePackingToRows, encloseCircles, packHierarchy, packSiblings, type PackCircle, type PackDatum } from '@/components/charts/bi/CirclePacking'
import { largestRemainder, pictogramPer, pictogramToRows, pictogramUnits } from '@/components/charts/bi/Pictogram'
import { seeded } from '@/lib/format'

describe('groupedMedian', () => {
  it('textbook example: L + (N/2 − F)/f · w', () => {
    // classes 0–10:5, 10–20:8, 20–30:12, 30–40:10, 40–50:5 → N = 40, median class 20–30, F = 13, f = 12
    const m = groupedMedian([
      { lo: 0, hi: 10, count: 5 },
      { lo: 10, hi: 20, count: 8 },
      { lo: 20, hi: 30, count: 12 },
      { lo: 30, hi: 40, count: 10 },
      { lo: 40, hi: 50, count: 5 },
    ])
    expect(m).toBeCloseTo(20 + (7 / 12) * 10, 12)
  })

  it('half the mass exactly at a class boundary lands on the boundary', () => {
    expect(groupedMedian([{ lo: 0, hi: 10, count: 5 }, { lo: 10, hi: 20, count: 5 }])).toBeCloseTo(10, 12)
  })

  it('skips empty classes and returns null for no data', () => {
    expect(groupedMedian([{ lo: 0, hi: 5, count: 0 }, { lo: 5, hi: 10, count: 4 }])).toBeCloseTo(7.5, 12)
    expect(groupedMedian([])).toBeNull()
    expect(groupedMedian([{ lo: 0, hi: 5, count: 0 }])).toBeNull()
  })
})

describe('bandBounds', () => {
  it('integer bands are inclusive, open ends borrow the neighbour width', () => {
    expect(bandBounds([{ label: '0–4' }, { label: '5–9' }, { label: '10+' }])).toEqual([
      [0, 5],
      [5, 10],
      [10, 15],
    ])
    expect(bandBounds([{ label: '<20' }, { label: '20-29' }, { label: '30 to 39' }])).toEqual([
      [10, 20],
      [20, 30],
      [30, 40],
    ])
    expect(bandBounds([{ label: '0.5-1.5' }])).toEqual([[0.5, 1.5]])
  })

  it('explicit bounds win; unparseable labels give null', () => {
    expect(bandBounds([{ label: 'Juniors', lo: 18, hi: 25 }])).toEqual([[18, 25]])
    expect(bandBounds([{ label: 'Juniors' }])).toBeNull()
    expect(bandBounds([{ label: '65+' }])).toBeNull()
  })
})

describe('pyramidMedians and rows', () => {
  const bands = [
    { label: '20–29', left: 10, right: 30, priorLeft: 12 },
    { label: '30–39', left: 20, right: 10 },
    { label: '40–49', left: 10, right: 0 },
  ]
  it('medians per side by interpolation', () => {
    const m = pyramidMedians(bands)
    // left: N = 40, half 20, class 30–40 with F = 10, f = 20 → 35
    expect(m.left).toBeCloseTo(35, 12)
    // right: N = 40, half 20, class 20–30 with f = 30 → 20 + 20/30·10
    expect(m.right).toBeCloseTo(20 + (20 / 30) * 10, 12)
  })
  it('rows carry shares of the grand total, surplus and change', () => {
    const r = populationPyramidToRows(bands)
    expect(r[0]).toMatchObject({ band: '20–29', left: 10, right: 30, surplus: 20, priorLeft: 12, changeLeft: -2, priorRight: null, changeRight: null })
    expect(r[0].leftShare).toBeCloseTo(10 / 80, 12)
    expect(r.reduce((s, x) => s + x.leftShare + x.rightShare, 0)).toBeCloseTo(1, 12)
    expect(populationPyramidToRows([{ label: 'a', left: 0, right: 0 }])[0].leftShare).toBe(0)
  })
})

/* ------------------------------------------------------------------ */

const dist = (a: PackCircle, b: PackCircle) => Math.hypot(a.x - b.x, a.y - b.y)

describe('encloseCircles (minimal enclosing circle)', () => {
  it('known cases', () => {
    // right triangle of points: circumcircle on the hypotenuse
    const e1 = encloseCircles([{ x: 0, y: 0, r: 0 }, { x: 4, y: 0, r: 0 }, { x: 0, y: 3, r: 0 }])!
    expect(e1.x).toBeCloseTo(2, 9)
    expect(e1.y).toBeCloseTo(1.5, 9)
    expect(e1.r).toBeCloseTo(2.5, 9)
    // equilateral triangle of side 2: circumradius 2/√3
    const e2 = encloseCircles([{ x: 0, y: 0, r: 0 }, { x: 2, y: 0, r: 0 }, { x: 1, y: Math.sqrt(3), r: 0 }])!
    expect(e2.r).toBeCloseTo(2 / Math.sqrt(3), 9)
    // two circles: diameter along the centre line
    const e3 = encloseCircles([{ x: -3, y: 0, r: 1 }, { x: 3, y: 0, r: 2 }])!
    expect(e3.r).toBeCloseTo(4.5, 9)
    expect(e3.x).toBeCloseTo(0.5, 9)
    // one circle inside another
    const e4 = encloseCircles([{ x: 0, y: 0, r: 5 }, { x: 1, y: 1, r: 1 }, { x: -2, y: 0, r: 0.5 }])!
    expect(e4).toEqual({ x: 0, y: 0, r: 5 })
    // obtuse triangle: the long side's midpoint, not the circumcircle
    const e5 = encloseCircles([{ x: 0, y: 0, r: 0 }, { x: 10, y: 0, r: 0 }, { x: 5, y: 1, r: 0 }])!
    expect(e5.r).toBeCloseTo(5, 9)
    expect(encloseCircles([])).toBeNull()
  })

  it('three equal tangent circles: R = r(1 + 2/√3)', () => {
    const c = [{ x: 0, y: 0, r: 1 }, { x: 2, y: 0, r: 1 }, { x: 1, y: Math.sqrt(3), r: 1 }]
    expect(encloseCircles(c)!.r).toBeCloseTo(1 + 2 / Math.sqrt(3), 9)
  })

  it('random sets: encloses all and touches at least two (so it cannot shrink)', () => {
    const rnd = seeded(7)
    for (let t = 0; t < 30; t++) {
      const cs = Array.from({ length: 3 + Math.floor(rnd() * 25) }, () => ({ x: rnd() * 100 - 50, y: rnd() * 100 - 50, r: rnd() * 12 }))
      const e = encloseCircles(cs)!
      for (const c of cs) expect(dist(e, c) + c.r).toBeLessThanOrEqual(e.r + 1e-6)
      const touching = cs.filter((c) => Math.abs(dist(e, c) + c.r - e.r) < 1e-6)
      expect(touching.length).toBeGreaterThanOrEqual(touching.some((c) => c.r === e.r) ? 1 : 2)
    }
  })
})

describe('packSiblings (front chain)', () => {
  it('one and two circles', () => {
    const one = [{ x: 9, y: 9, r: 3 }]
    expect(packSiblings(one)).toBe(3)
    expect(one[0]).toMatchObject({ x: 0, y: 0 })
    const two = [{ x: 0, y: 0, r: 1 }, { x: 0, y: 0, r: 1 }]
    expect(packSiblings(two)).toBeCloseTo(2, 9)
    expect(dist(two[0], two[1])).toBeCloseTo(2, 9)
    expect(two[0].x + two[1].x).toBeCloseTo(0, 9)
    expect(packSiblings([])).toBe(0)
  })

  it('three equal circles pack into a tangent triangle', () => {
    const c = [1, 1, 1].map((r) => ({ x: 0, y: 0, r }))
    expect(packSiblings(c)).toBeCloseTo(1 + 2 / Math.sqrt(3), 9)
    expect(dist(c[0], c[1])).toBeCloseTo(2, 9)
    expect(dist(c[1], c[2])).toBeCloseTo(2, 9)
    expect(dist(c[0], c[2])).toBeCloseTo(2, 9)
  })

  it('random radii: no overlaps, all inside the returned radius around the origin, reasonably dense', () => {
    const rnd = seeded(42)
    for (let t = 0; t < 20; t++) {
      const cs = Array.from({ length: 4 + Math.floor(rnd() * 60) }, () => ({ x: 0, y: 0, r: 0.5 + rnd() * 10 }))
      const R = packSiblings(cs)
      for (let i = 0; i < cs.length; i++) {
        expect(Math.hypot(cs[i].x, cs[i].y) + cs[i].r).toBeLessThanOrEqual(R + 1e-6)
        for (let j = i + 1; j < cs.length; j++) expect(dist(cs[i], cs[j])).toBeGreaterThanOrEqual(cs[i].r + cs[j].r - 1e-5)
      }
      // circles cover a fair share of the enclosing disc
      const area = cs.reduce((s, c) => s + c.r * c.r, 0)
      expect(area / (R * R)).toBeGreaterThan(0.45)
    }
  })
})

describe('packHierarchy', () => {
  const tree: PackDatum = {
    name: 'All',
    children: [
      { name: 'A', children: [{ name: 'a1', value: 40 }, { name: 'a2', value: 10 }, { name: 'a3', value: 10 }] },
      { name: 'B', children: [{ name: 'b1', value: 25 }, { name: 'b2', value: 5 }, { name: 'zero', value: 0 }] },
      { name: 'C', value: 10 },
    ],
  }

  it('sums values, sorts children, drops zero leaves and fits the root to size', () => {
    const n = packHierarchy(tree, { size: 400, padding: 4 })
    expect(n[0]).toMatchObject({ name: 'All', value: 100, depth: 0, x: 0, y: 0 })
    expect(n[0].r).toBeCloseTo(200, 9)
    expect(n[0].children.map((c) => n[c].name)).toEqual(['A', 'B', 'C'])
    expect(n.find((x) => x.name === 'zero')).toBeUndefined()
    expect(n.find((x) => x.name === 'b2')).toMatchObject({ group: 1, path: ['B', 'b2'], depth: 2 })
  })

  it('children inside their parent (with padding), siblings apart, leaf area ∝ value', () => {
    const pad = 4
    const n = packHierarchy(tree, { size: 400, padding: pad })
    for (const p of n)
      for (const c of p.children) {
        expect(dist(p, n[c]) + n[c].r).toBeLessThanOrEqual(p.r - pad + 1e-3)
        for (const d of p.children) if (d > c) expect(dist(n[c], n[d])).toBeGreaterThanOrEqual(n[c].r + n[d].r + 2 * pad - 1e-3)
      }
    const a1 = n.find((x) => x.name === 'a1')!
    const b2 = n.find((x) => x.name === 'b2')!
    expect((a1.r / b2.r) ** 2).toBeCloseTo(40 / 5, 9)
  })

  it('degenerate inputs do not produce NaN', () => {
    const empty = packHierarchy({ name: 'x', children: [] }, { size: 100 })
    expect(empty).toHaveLength(1)
    expect(empty[0].r).toBe(50)
    const leaf = packHierarchy({ name: 'x', value: 5 }, { size: 100, padding: 3 })
    expect(leaf[0].r).toBeCloseTo(50, 9)
    const single = packHierarchy({ name: 'x', children: [{ name: 'y', children: [{ name: 'z', value: 1 }] }] }, { size: 100, padding: 3 })
    for (const s of single) expect([s.x, s.y, s.r].every(Number.isFinite)).toBe(true)
  })

  it('rows: shares of parent and total', () => {
    const r = circlePackingToRows(tree)
    const a2 = r.find((x) => x.name === 'a2')!
    expect(a2).toMatchObject({ path: 'A / a2', level: 2, value: 10 })
    expect(a2.shareOfParent).toBeCloseTo(10 / 60, 12)
    expect(a2.shareOfTotal).toBeCloseTo(0.1, 12)
  })
})

/* ------------------------------------------------------------------ */

describe('pictogramUnits', () => {
  it('whole and partial icons', () => {
    expect(pictogramUnits(1250, 100)).toMatchObject({ full: 12, icons: 13 })
    expect(pictogramUnits(1250, 100).partial).toBeCloseTo(0.5, 12)
    expect(pictogramUnits(300, 100)).toMatchObject({ full: 3, partial: 0, icons: 3 })
    expect(pictogramUnits(40, 100)).toMatchObject({ full: 0, icons: 1 })
  })
  it('float noise below a whole number is snapped (no sliver icon)', () => {
    expect(0.3 / 0.1).toBeLessThan(3)
    expect(pictogramUnits(0.3, 0.1)).toMatchObject({ full: 3, partial: 0, icons: 3 })
  })
  it('zero, negative and bad per give no icons', () => {
    expect(pictogramUnits(0, 10).icons).toBe(0)
    expect(pictogramUnits(-5, 10).icons).toBe(0)
    expect(pictogramUnits(5, 0).icons).toBe(0)
  })
})

describe('largestRemainder', () => {
  it('Hamilton method, textbook example: 10 seats', () => {
    // quotas 4.7, 1.6, 1.58, 1.2, 0.61, 0.31 → floors 4,1,1,1,0,0; three seats to .7, .61, .6
    expect(largestRemainder([47000, 16000, 15800, 12000, 6100, 3100], 10)).toEqual([5, 2, 1, 1, 1, 0])
  })
  it('thirds to 100; ties go to the earlier category', () => {
    expect(largestRemainder([1, 1, 1], 100)).toEqual([34, 33, 33])
  })
  it('always sums to the total', () => {
    const rnd = seeded(3)
    for (let t = 0; t < 50; t++) {
      const v = Array.from({ length: 1 + Math.floor(rnd() * 9) }, () => rnd() * 1000)
      expect(largestRemainder(v).reduce((s, x) => s + x, 0)).toBe(100)
    }
  })
  it('zeros and negatives get nothing; all-zero gives zeros', () => {
    expect(largestRemainder([3, 0, -2, 1], 100)).toEqual([75, 0, 0, 25])
    expect(largestRemainder([0, 0])).toEqual([0, 0])
    expect(largestRemainder([])).toEqual([])
  })
})

describe('pictogramPer and rows', () => {
  it('round units per icon so the largest value takes ≤ 20 icons', () => {
    expect(pictogramPer(1240)).toBe(100)
    expect(pictogramPer(45)).toBe(2.5)
    expect(pictogramPer(20)).toBe(1)
    expect(pictogramPer(0)).toBe(1)
  })
  it('rows: icons, share and grid cells', () => {
    const r = pictogramToRows([{ label: 'A', value: 150 }, { label: 'B', value: 50 }], 20)
    expect(r[0]).toMatchObject({ category: 'A', icons: 7.5, fullIcons: 7, gridCells: 75 })
    expect(r[0].partialIcon).toBeCloseTo(0.5, 12)
    expect(r[1].share).toBeCloseTo(0.25, 12)
  })
})
