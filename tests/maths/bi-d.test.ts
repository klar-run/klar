/**
 * Map charts: geometry decoding (encoded polylines, TopoJSON), antimeridian cutting, the
 * Equal Earth / Albers / Albers USA projections, fitting, centroids, the region resolver,
 * the choropleth's class breaks and the symbol map's size legend and rows.
 * Projection references are d3-geo 3.1 outputs (geoEqualEarth at its default scale 177.158
 * and translate [480, 250]; geoAlbersUsa at scale 1300, translate [487.5, 305], the
 * us-atlas settings), which follow the published formulas.
 */
import { describe, expect, it } from 'vitest'
import {
  albers,
  albersUsa,
  conicEqualAreaRaw,
  decodePolyline,
  decodeRegions,
  equalEarth,
  equalEarthRaw,
  fitExtent,
  polygonsCentroid,
  polygonsPath,
  projectPoint,
  projectRegions,
  regionResolver,
  regionsFromFeatures,
  ringArea,
  ringCentroid,
  splitAntimeridian,
  splitPolygon,
  topologyFeatures,
  type Position,
  type Topology,
} from '@/components/charts/bi/geo/geo'
import { WORLD } from '@/components/charts/bi/geo/world'
import { US_STATES } from '@/components/charts/bi/geo/us-states'
import { mapProjection, mapRegions } from '@/components/charts/bi/geo/maps'
import { binIndex, choroplethScale, choroplethToRows, quantile, quantileBreaks, quantizeBreaks } from '@/components/charts/bi/Choropleth'
import { sizeLegendValues, symbolMapToRows, symbolRadius } from '@/components/charts/bi/SymbolMap'

const RAD = Math.PI / 180

describe('Equal Earth (Šavrič, Patterson & Jenny 2018)', () => {
  it('extent matches the published constants', () => {
    // x at λ = π, φ = 0: θ = 0, so x = 2√3π / 3A₁ = π / (M·A₁) = 2.7066299…
    expect(equalEarthRaw(Math.PI, 0)[0]).toBeCloseTo(2.70663, 5)
    // y at the pole: θ = asin(√3/2) = π/3, y = A₁θ + A₂θ³ + A₃θ⁷ + A₄θ⁹ = 1.3173628
    expect(equalEarthRaw(0, Math.PI / 2)[1]).toBeCloseTo(1.3173628, 6)
    // width : height of the whole map ≈ 2.05 : 1, as in the paper
    expect(equalEarthRaw(Math.PI, 0)[0] / equalEarthRaw(0, Math.PI / 2)[1]).toBeCloseTo(2.0546, 3)
  })

  it('matches d3.geoEqualEarth', () => {
    const p = equalEarth()
    const px = (lon: number, lat: number) => {
      const [x, y] = projectPoint(p, lon, lat)!
      return [480 + 177.158 * x, 250 + 177.158 * y]
    }
    const cases: [Position, Position][] = [
      [[0, 0], [480, 250]],
      [[180, 0], [959.501155, 250]],
      [[0, 90], [480, 16.618648]],
      [[10.75, 59.91], [501.593111, 57.413369]],
      [[-74, 40.7], [306.055276, 110.604743]],
      [[151.2, -33.87], [849.722559, 367.757944]],
      [[-180, -60], [118.764193, 442.801199]],
    ]
    for (const [ll, want] of cases) {
      const got = px(ll[0], ll[1])
      expect(got[0]).toBeCloseTo(want[0], 4)
      expect(got[1]).toBeCloseTo(want[1], 4)
    }
  })

  it('is equal-area: a 1° cell’s area is proportional to sin φ₂ − sin φ₁', () => {
    const p = equalEarth()
    const cell = (lat: number) => {
      const ring = [
        [10, lat],
        [11, lat],
        [11, lat + 1],
        [10, lat + 1],
      ].map(([x, y]) => projectPoint(p, x, y)!)
      return Math.abs(ringArea(ring)) / (Math.sin((lat + 1) * RAD) - Math.sin(lat * RAD))
    }
    const ref = cell(0)
    for (const lat of [20, 45, 70, 85]) expect(cell(lat) / ref).toBeCloseTo(1, 3)
  })
})

describe('Albers conics', () => {
  it('Albers USA matches d3.geoAlbersUsa (scale 1300, translate 487.5, 305)', () => {
    const cases: [Position, Position][] = [
      [[-122.42, 37.77], [34.8, 261.5406]], // San Francisco
      [[-74.0, 40.71], [869.833, 215.7794]], // New York
      [[-87.63, 41.88], [638.2125, 226.0693]], // Chicago
      [[-109.05, 37.0], [264.5557, 327.9293]], // Four Corners
      [[-149.9, 61.22], [112.2776, 544.2627]], // Anchorage (Alaska inset)
      [[-157.86, 21.31], [266.924, 549.1204]], // Honolulu (Hawaii inset)
    ]
    for (const [ll, want] of cases) {
      const [x, y] = projectPoint(albersUsa, ll[0], ll[1])!
      expect(487.5 + 1300 * x).toBeCloseTo(want[0], 3)
      expect(305 + 1300 * y).toBeCloseTo(want[1], 3)
    }
  })

  it('Albers equal-area conic matches d3.geoConicEqualArea, parallels 20° and 50°, rotated to 10°E', () => {
    const p = albers([20, 50], 10)
    expect(projectPoint(p, 10, 35)![1]).toBeCloseTo(-0.599076, 6)
    expect(projectPoint(p, 25, 60)![0]).toBeCloseTo(0.1434594, 6)
    expect(projectPoint(p, 25, 60)![1]).toBeCloseTo(-1.0455396, 6)
    expect(projectPoint(p, -5, 40)![0]).toBeCloseTo(-0.193432, 6)
  })

  it('falls back to the cylindrical equal-area for parallels symmetric about the equator', () => {
    const raw = conicEqualAreaRaw(-30 * RAD, 30 * RAD)
    const [x, y] = raw(1, 0.5)
    expect(x).toBeCloseTo(Math.cos(30 * RAD), 12)
    expect(y).toBeCloseTo(Math.sin(0.5) / Math.cos(30 * RAD), 12)
  })

  it('picks a projection by extent: Equal Earth for the world, a conic for Europe', () => {
    expect(mapProjection('world').name).toBe('equal-earth')
    expect(mapProjection('us-states').name).toBe('albers-usa')
    const eu = mapProjection('world', [
      [-12, 36],
      [34, 71],
    ])
    expect(eu.name).toBe('albers')
    expect(eu.lon0).toBe(11)
  })
})

describe('decoding', () => {
  it('decodes Google’s published polyline example', () => {
    // developers.google.com/maps/documentation/utilities/polylinealgorithm
    const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')
    expect(pts).toHaveLength(3)
    expect(pts[0][0]).toBeCloseTo(-120.2, 5)
    expect(pts[0][1]).toBeCloseTo(38.5, 5)
    expect(pts[1]).toEqual([-120.95, 40.7])
    expect(pts[2][0]).toBeCloseTo(-126.453, 5)
    expect(pts[2][1]).toBeCloseTo(43.252, 5)
  })

  it('decodes a quantized, delta-encoded TopoJSON with a shared arc', () => {
    // Two unit squares sharing the edge x = 1. Arc 0 is the shared edge (1,0)→(1,1);
    // arc 1 the rest of the left square, arc 2 the rest of the right one.
    const topo: Topology = {
      type: 'Topology',
      transform: { scale: [0.5, 0.25], translate: [10, 20] },
      arcs: [
        [
          [2, 0],
          [0, 4],
        ],
        [
          [2, 4],
          [-2, 0],
          [0, -4],
          [2, 0],
        ],
        [
          [2, 0],
          [2, 0],
          [0, 4],
          [-2, 0],
        ],
      ],
      objects: {
        cells: {
          type: 'GeometryCollection',
          geometries: [
            { type: 'Polygon', id: 'L', arcs: [[0, 1]], properties: { name: 'Left' } },
            { type: 'Polygon', id: 'R', arcs: [[2, -1]], properties: { name: 'Right' } },
          ],
        },
      },
    }
    const fc = topologyFeatures(topo, 'cells')
    expect(fc.features).toHaveLength(2)
    // quantized (2,0) → 10 + 2·0.5 = 11, 20; (2,4) → 11, 21
    expect(fc.features[0].geometry!.coordinates).toEqual([
      [
        [11, 20],
        [11, 21],
        [10, 21],
        [10, 20],
        [11, 20],
      ],
    ])
    // arc −1 is arc 0 reversed: (11,21) → (11,20)
    expect(fc.features[1].geometry!.coordinates).toEqual([
      [
        [11, 20],
        [12, 20],
        [12, 21],
        [11, 21],
        [11, 20],
      ],
    ])
    const regions = regionsFromFeatures(fc)
    expect(regions.map((r) => [r.id, r.name])).toEqual([
      ['L', 'Left'],
      ['R', 'Right'],
    ])
  })

  it('the bundled world and US geometry decode cleanly', () => {
    const world = decodeRegions(WORLD)
    expect(world.length).toBe(240)
    expect(new Set(world.map((r) => r.id)).size).toBe(world.length)
    expect(world.every((r) => /^[A-Z]{3}$/.test(r.code) && r.polygons.length > 0)).toBe(true)
    for (const r of world)
      for (const poly of r.polygons)
        for (const ring of poly) {
          expect(ring.length).toBeGreaterThanOrEqual(3)
          for (let i = 1; i < ring.length; i++) {
            // only edges along the ±180° boundary (Antarctica's pole line) may be long
            const along = Math.abs(ring[i][0]) === 180 && Math.abs(ring[i - 1][0]) === 180
            if (!along) expect(Math.abs(ring[i][0] - ring[i - 1][0])).toBeLessThanOrEqual(180)
          }
        }
    const us = decodeRegions(US_STATES)
    expect(us.length).toBe(51)
    expect(us.every((r) => /^\d\d$/.test(r.id) && /^[A-Z]{2}$/.test(r.code))).toBe(true)
  })

  it('no projected world edge streaks across the map', () => {
    for (const proj of [equalEarth(0), equalEarth(150)]) {
      const width = 2 * equalEarthRaw(Math.PI, 0)[0]
      for (const r of projectRegions(mapRegions('world', { antarctica: true }), proj))
        for (const poly of r.polygons)
          for (const ring of poly)
            for (let i = 0; i < ring.length; i++) {
              const a = ring[i]
              const b = ring[(i + 1) % ring.length]
              // the flat pole line at the bottom is the only long edge; nothing crosses the map
              const poleY = equalEarthRaw(0, Math.PI / 2)[1]
              if (Math.abs(Math.abs(a[1]) - poleY) < 1e-6 && Math.abs(Math.abs(b[1]) - poleY) < 1e-6) continue
              expect(Math.abs(a[0] - b[0]), `${r.region.name}`).toBeLessThan(width * 0.25)
            }
    }
  })
})

describe('splitAntimeridian', () => {
  const sq = (x0: number, x1: number, y0 = 0, y1 = 10): Position[] => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ]

  it('leaves a ring that does not cross alone', () => {
    expect(splitAntimeridian(sq(10, 20))).toEqual([sq(10, 20)])
  })

  it('cuts a ring crossing 180° into an east and a west piece', () => {
    // 170°E → 170°W across the antimeridian
    const pieces = splitAntimeridian(sq(170, -170))
    expect(pieces).toHaveLength(2)
    const spans = pieces.map((p) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0]))]).sort((a, b) => a[0] - b[0])
    expect(spans).toEqual([
      [-180, -170],
      [170, 180],
    ])
    // area is preserved: 20° × 10°
    expect(pieces.reduce((s, p) => s + Math.abs(ringArea(p)), 0)).toBeCloseTo(200, 9)
  })

  it('cuts relative to a rotated central meridian', () => {
    // centred on 165°W, the cut is at 15°E: a 10°–20°E box is split
    const pieces = splitAntimeridian(sq(10, 20), -165)
    expect(pieces).toHaveLength(2)
    expect(pieces.reduce((s, p) => s + Math.abs(ringArea(p)), 0)).toBeCloseTo(100, 9)
  })

  it('closes a ring around a pole along the pole', () => {
    const ring: Position[] = [
      [-180, -70],
      [-90, -72],
      [0, -68],
      [90, -71],
    ]
    const pieces = splitAntimeridian(ring)
    const xs = pieces.flat().map((p) => p[0])
    const ys = pieces.flat().map((p) => p[1])
    expect(Math.min(...xs)).toBe(-180)
    expect(Math.max(...xs)).toBe(180)
    expect(Math.min(...ys)).toBe(-90)
    // a band from the coast to the pole: 360° × ~20°
    const area = pieces.reduce((s, p) => s + Math.abs(ringArea(p)), 0)
    expect(area).toBeGreaterThan(360 * 18)
    expect(area).toBeLessThan(360 * 22)
  })
})

describe('splitPolygon on the bundled world', () => {
  const area = (ps: Position[][][]) => ps.reduce((s, p) => s + Math.abs(ringArea(p[0])) - p.slice(1).reduce((t, h) => t + Math.abs(ringArea(h)), 0), 0)
  it('keeps the area of Antarctica, Russia and Fiji whatever the central meridian', () => {
    const world = mapRegions('world', { antarctica: true })
    for (const code of ['ATA', 'RUS', 'FJI']) {
      const r = world.find((x) => x.code === code)!
      const base = area(r.polygons)
      for (const lon0 of [0, 150, -100, 15]) expect(area(r.polygons.flatMap((p) => splitPolygon(p, lon0))), `${code} @ ${lon0}`).toBeCloseTo(base, 6)
    }
  })

  it('a polar “hole” becomes the land between the coast and the pole (Natural Earth’s Antarctica)', () => {
    const pole: Position[] = [
      [-180, -89.9],
      [0, -89.9],
      [179, -89.9],
    ]
    const coast: Position[] = [
      [-180, -70],
      [-60, -72],
      [60, -71],
      [179, -70],
    ]
    const out = splitPolygon([pole, coast])
    expect(out.length).toBeGreaterThan(0)
    expect(area(out)).toBeGreaterThan(360 * 18)
  })
})

describe('centroids and fitting', () => {
  it('ring centroid: square, triangle and L-shape', () => {
    const sq = ringCentroid([
      [0, 0],
      [4, 0],
      [4, 2],
      [0, 2],
    ])
    expect([sq.x, sq.y, sq.area]).toEqual([2, 1, 8])
    // triangle: the mean of its vertices
    const tri = ringCentroid([
      [0, 0],
      [6, 0],
      [0, 3],
    ])
    expect(tri.x).toBeCloseTo(2, 12)
    expect(tri.y).toBeCloseTo(1, 12)
    expect(tri.area).toBeCloseTo(9, 12)
    // L: a 2×1 bar (centre 1, 0.5, area 2) + a 1×1 block on top-left (0.5, 1.5, area 1)
    // → ((1·2 + 0.5·1)/3, (0.5·2 + 1.5·1)/3) = (5/6, 5/6)
    const L = ringCentroid([
      [0, 0],
      [2, 0],
      [2, 1],
      [1, 1],
      [1, 2],
      [0, 2],
    ])
    expect(L.x).toBeCloseTo(5 / 6, 12)
    expect(L.y).toBeCloseTo(5 / 6, 12)
    expect(L.area).toBeCloseTo(3, 12)
  })

  it('polygon centroid subtracts holes and weights parts by area', () => {
    // 4×4 square with a 2×2 hole in its right half: (8·4·… ) → x̄ = (16·2 − 4·3) / 12 = 5/3
    const c = polygonsCentroid([
      [
        [
          [0, 0],
          [4, 0],
          [4, 4],
          [0, 4],
        ],
        [
          [2, 1],
          [4, 1],
          [4, 3],
          [2, 3],
        ],
      ],
    ])!
    expect(c[0]).toBeCloseTo(5 / 3, 12)
    expect(c[1]).toBeCloseTo(2, 12)
    // two parts, 4 and 1 in area: weighted → (0.5·4 + 10.5·1)/5 = 2.5
    const parts = [
      [
        [
          [0, 0],
          [1, 0],
          [1, 4],
          [0, 4],
        ] as Position[],
      ],
      [
        [
          [10, 0],
          [11, 0],
          [11, 1],
          [10, 1],
        ] as Position[],
      ],
    ]
    expect(polygonsCentroid(parts, { minShare: 0 })![0]).toBeCloseTo(2.5, 12)
    // the small part (¼ of the large) is dropped at minShare 0.3
    expect(polygonsCentroid(parts, { minShare: 0.3 })![0]).toBeCloseTo(0.5, 12)
    expect(polygonsCentroid([])).toBeNull()
  })

  it('France’s centroid sits in metropolitan France, not off towards French Guiana', () => {
    const fr = projectRegions(mapRegions('world').filter((r) => r.code === 'FRA'), equalEarth())[0]
    const c = polygonsCentroid(fr.polygons)!
    const paris = projectPoint(equalEarth(), 2.35, 46.5)!
    expect(Math.hypot(c[0] - paris[0], c[1] - paris[1])).toBeLessThan(0.05)
  })

  it('fitExtent centres and scales bounds into a box', () => {
    const f = fitExtent(
      [
        [0, 0],
        [2, 1],
      ],
      400,
      300,
      10,
    )
    // limited by width: (400 − 20) / 2 = 190; height used 190, centred in 300
    expect(f.k).toBe(190)
    expect(f.x).toBe(10)
    expect(f.y).toBe(150 - 95)
    expect(fitExtent(null, 100, 50)).toEqual({ k: 1, x: 50, y: 25 })
    expect(
      polygonsPath(
        [
          [
            [
              [0, 0],
              [1, 0],
              [1, 1],
            ],
          ],
        ],
        { k: 10, x: 5, y: 5 },
      ),
    ).toBe('M5,5L15,5L15,15Z')
  })
})

describe('regionResolver', () => {
  const world = regionResolver(mapRegions('world', { antarctica: true }))
  const us = regionResolver(mapRegions('us-states'))

  it('countries by alpha-3, numeric, name and alias', () => {
    for (const k of ['NOR', 'nor', 578, '578', 'Norway', ' norway ']) expect(world(k)?.code, String(k)).toBe('NOR')
    expect(world(4)?.name).toBe('Afghanistan')
    expect(world('004')?.name).toBe('Afghanistan')
    expect(world("Cote d'Ivoire")?.code).toBe('CIV')
    expect(world('Ivory Coast')?.code).toBe('CIV')
    expect(world('UK')?.code).toBe('GBR')
    expect(world('United States of America')?.code).toBe('USA')
    expect(world('Czech Republic')?.code).toBe('CZE')
    expect(world('Dem. Rep. Congo')?.code).toBe('COD')
    expect(world('Bosnia & Herzegovina')?.code).toBe('BIH')
    expect(world('XKX')?.name).toBe('Kosovo')
    expect(world('Narnia')).toBeUndefined()
    expect(world(NaN)).toBeUndefined()
  })

  it('US states by FIPS, USPS code and name', () => {
    for (const k of [6, '6', '06', 'CA', 'ca', 'California']) expect(us(k)?.name, String(k)).toBe('California')
    expect(us('DC')?.name).toBe('District of Columbia')
    expect(us('Washington DC')?.code).toBe('DC')
    expect(us('Washington')?.code).toBe('WA')
  })

  it('custom regions: ids from feature.id or properties', () => {
    const fc = {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          properties: { code: 'N1', name: 'Nordvik' },
          geometry: {
            type: 'Polygon' as const,
            coordinates: [
              [
                [10, 60],
                [11, 60],
                [11, 61],
                [10, 60],
              ],
            ],
          },
        },
      ],
    }
    const r = regionResolver(regionsFromFeatures(fc))
    expect(r('N1')?.name).toBe('Nordvik')
    expect(r('nordvik')?.code).toBe('N1')
  })
})

describe('choropleth classes', () => {
  it('quantile is R type 7', () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    // R: quantile(1:10, c(.25, .5, .75)) → 3.25 5.50 7.75
    expect(quantile(xs, 0.25)).toBeCloseTo(3.25, 12)
    expect(quantileBreaks([...xs].reverse(), 4)).toEqual([3.25, 5.5, 7.75])
    expect(quantile([7], 0.5)).toBe(7)
    expect(quantileBreaks([], 5)).toEqual([])
  })

  it('quantize splits the range evenly; a value on a threshold goes to the upper class', () => {
    expect(quantizeBreaks(0, 100, 5)).toEqual([20, 40, 60, 80])
    expect(binIndex(19.9, [20, 40])).toBe(0)
    expect(binIndex(20, [20, 40])).toBe(1)
    expect(binIndex(99, [20, 40])).toBe(2)
    expect(binIndex(5, [])).toBe(0)
  })

  it('sequential quantiles: counts per class and colour steps', () => {
    const sc = choroplethScale([1, 2, 3, 4, 5, 6, 7, 8], { mode: 'quantile', bins: 4 })
    // breaks at 2.75, 4.5, 6.25 → two values per class
    expect(sc.breaks).toEqual([2.75, 4.5, 6.25])
    expect(sc.bins.map((b) => b.count)).toEqual([2, 2, 2, 2])
    expect(sc.bins[0]).toMatchObject({ lo: 1, hi: 2.75 })
    expect([1, 3, 5, 8].map(sc.t)).toEqual([0.25, 0.5, 0.75, 1])
  })

  it('diverging quantiles take quantiles separately each side of the midpoint', () => {
    const sc = choroplethScale([-3, -2, -1, 1, 2, 3], { mode: 'quantile', bins: 4, midpoint: 0 })
    // below: median of (−3, −2, −1) = −2; above: median of (1, 2, 3) = 2
    expect(sc.breaks).toEqual([-2, 0, 2])
    expect(sc.bins.map((b) => b.count)).toEqual([1, 2, 1, 2])
    expect([-3, -2, 1, 3].map(sc.t)).toEqual([-1, -0.5, 0.5, 1])
    // an odd class count rounds up to even so the midpoint is a threshold
    expect(choroplethScale([-1, 1], { mode: 'quantile', bins: 5, midpoint: 0 }).bins).toHaveLength(6)
  })

  it('diverging quantize is symmetric about the midpoint', () => {
    const sc = choroplethScale([0, 10], { mode: 'quantize', bins: 4, midpoint: 2 })
    // m = max(10 − 2, 2 − 0) = 8 → domain [−6, 10], thresholds every 4
    expect(sc.domain).toEqual([-6, 10])
    expect(sc.breaks).toEqual([-2, 2, 6])
    expect(sc.t(0)).toBe(-0.5)
    expect(sc.t(10)).toBe(1)
  })

  it('continuous maps linearly, diverging to −1…1, and survives constant data', () => {
    const sc = choroplethScale([10, 20, 30], { mode: 'continuous' })
    expect(sc.t(20)).toBe(0.5)
    expect(sc.bins.length).toBeGreaterThanOrEqual(10)
    expect(choroplethScale([10, 20, 30], { mode: 'continuous', midpoint: 25 }).t(15)).toBe(-2 / 3)
    const flat = choroplethScale([5, 5, 5], { mode: 'quantize', bins: 3 })
    expect(flat.bins.reduce((s, b) => s + b.count, 0)).toBe(3)
    expect(Number.isFinite(flat.t(5))).toBe(true)
    expect(choroplethScale([], {}).bins.every((b) => b.count === 0)).toBe(true)
  })

  it('choroplethToRows resolves keys, ranks and compares with the average', () => {
    const rows = choroplethToRows(
      [
        { id: 'NOR', value: 98 },
        { id: 752, value: 69 },
        { id: 'Finland', value: 69 },
        { id: 'Narnia', value: 5 },
        { id: 'DNK', value: null },
      ],
      { map: 'world', scale: 'quantize', bins: 2 },
    )
    expect(rows.map((r) => [r.code, r.rank])).toEqual([
      ['NOR', 1],
      ['SWE', 2],
      ['FIN', 2],
    ])
    expect(rows[0].vsAverage).toBeCloseTo(98 - (98 + 69 + 69) / 3, 12)
    expect(rows[0].class).toBe('83.5–98')
  })
})

describe('symbol map', () => {
  it('size legend values are nice, about ¼ and ¹⁄₁₆ of the top', () => {
    expect(sizeLegendValues(847)).toEqual([800, 200, 50])
    expect(sizeLegendValues(412000)).toEqual([400000, 100000, 25000])
    expect(sizeLegendValues(1)).toEqual([1, 0.25, 0.06])
    expect(sizeLegendValues(0)).toEqual([])
    expect(sizeLegendValues(NaN)).toEqual([])
  })

  it('radius is area-true', () => {
    expect(symbolRadius(100, 100, 40)).toBe(40)
    expect(symbolRadius(25, 100, 40)).toBe(20)
    expect(symbolRadius(5, 0, 40)).toBe(0)
  })

  it('symbolMapToRows: largest first with shares', () => {
    const rows = symbolMapToRows(
      [
        { label: 'Bergen', lon: 5.32, lat: 60.39, value: 25 },
        { id: 'SWE', value: 75, color: 3 },
      ],
      { map: 'world' },
    )
    expect(rows.map((r) => [r.label, r.rank, r.share])).toEqual([
      ['Sweden', 1, 0.75],
      ['Bergen', 2, 0.25],
    ])
    expect(rows[1]).toMatchObject({ lon: 5.32, lat: 60.39, color: null })
  })
})
