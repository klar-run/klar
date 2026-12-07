/*
 * Geographic maths for the Klar map charts, with no dependencies: compact geometry decoding
 * (encoded polylines, TopoJSON), antimeridian cutting, equal-area projections (Equal Earth,
 * Albers equal-area conic, the Albers USA composite), fit-to-extent, SVG paths, area-weighted
 * centroids and a region resolver that accepts ids, codes and names.
 *
 * Coordinates: geographic positions are [lon, lat] in degrees. Projected positions are
 * planar [x, y] with y pointing down (screen convention), in projection units until fitted.
 */

export type Position = [number, number]
/** A closed ring; the closing point may be repeated or implied. */
export type Ring = Position[]
/** Exterior ring first, then holes. */
export type Polygon = Ring[]

/** One map region (country, state, custom area) in lon/lat. */
export interface GeoRegion {
  /** Stable id: ISO 3166-1 numeric for countries, FIPS for US states, or your own. */
  id: string
  /** Short code: ISO alpha-3 for countries, USPS code for US states. */
  code: string
  name: string
  polygons: Polygon[]
}

/** Compact storage of a region: [id, code, name, polygons → rings as encoded polylines]. */
export type EncodedRegion = [id: string, code: string, name: string, polygons: string[][]]

/** GeoJSON-like input for custom regions (Polygon / MultiPolygon in lon/lat). */
export interface GeoFeature {
  type: 'Feature'
  id?: string | number
  properties?: Record<string, unknown> | null
  geometry: { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] } | null
}
export interface GeoFeatureCollection {
  type: 'FeatureCollection'
  features: GeoFeature[]
}

/* ------------------------------------------------------------------ */
/*  Decoding                                                          */
/* ------------------------------------------------------------------ */

/**
 * Decodes a Google encoded polyline (lat/lon pairs, zig-zag varints in base64-ish ASCII)
 * into [lon, lat] positions. `precision` is the number of decimals (5 in Google's format;
 * the bundled maps use 2, i.e. 0.01°).
 */
export function decodePolyline(s: string, precision = 5): Position[] {
  const out: Position[] = []
  const f = Math.pow(10, precision)
  let i = 0
  let lat = 0
  let lon = 0
  const next = () => {
    let shift = 0
    let res = 0
    let b: number
    do {
      b = s.charCodeAt(i++) - 63
      res |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20 && i < s.length)
    return res & 1 ? ~(res >> 1) : res >> 1
  }
  while (i < s.length) {
    lat += next()
    if (i >= s.length) break
    lon += next()
    out.push([lon / f, lat / f])
  }
  return out
}

/** Expands the bundled compact geometry (see ./world.ts) into regions. */
export function decodeRegions(list: EncodedRegion[], precision = 2): GeoRegion[] {
  return list.map(([id, code, name, polys]) => ({ id, code, name, polygons: polys.map((p) => p.map((r) => decodePolyline(r, precision))) }))
}

interface TopoGeometry {
  type: string
  id?: string | number
  properties?: Record<string, unknown> | null
  arcs?: number[][] | number[][][]
  geometries?: TopoGeometry[]
}
/** Minimal TopoJSON topology (as written by topojson / world-atlas / us-atlas). */
export interface Topology {
  type: 'Topology'
  transform?: { scale: [number, number]; translate: [number, number] }
  arcs: number[][][]
  objects: Record<string, TopoGeometry>
}

/** Decodes TopoJSON arcs: quantized + delta-encoded when the topology has a transform. */
export function topologyArcs(topo: Topology): Position[][] {
  const t = topo.transform
  return topo.arcs.map((arc) => {
    if (!t) return arc.map((p) => [p[0], p[1]] as Position)
    let x = 0
    let y = 0
    return arc.map((p) => {
      x += p[0]
      y += p[1]
      return [x * t.scale[0] + t.translate[0], y * t.scale[1] + t.translate[1]] as Position
    })
  })
}

/**
 * Turns one object of a TopoJSON topology (a GeometryCollection of Polygons /
 * MultiPolygons) into a GeoJSON-like FeatureCollection. Arc index `~i` means arc `i`
 * reversed; consecutive arcs share their joining point.
 */
export function topologyFeatures(topo: Topology, object: string): GeoFeatureCollection {
  const arcs = topologyArcs(topo)
  const ring = (idx: number[]) => {
    const out: number[][] = []
    for (const i of idx) {
      const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]
      a.forEach((p, k) => {
        if (k > 0 || out.length === 0) out.push([p[0], p[1]])
      })
    }
    return out
  }
  const obj = topo.objects[object]
  const geoms = obj?.type === 'GeometryCollection' ? (obj.geometries ?? []) : obj ? [obj] : []
  return {
    type: 'FeatureCollection',
    features: geoms.map((g): GeoFeature => ({
      type: 'Feature',
      id: g.id,
      properties: g.properties ?? {},
      geometry:
        g.type === 'Polygon'
          ? { type: 'Polygon', coordinates: (g.arcs as number[][]).map(ring) }
          : g.type === 'MultiPolygon'
            ? { type: 'MultiPolygon', coordinates: (g.arcs as number[][][]).map((p) => p.map(ring)) }
            : null,
    })),
  }
}

/**
 * Regions from a GeoJSON-like FeatureCollection. The id comes from `feature.id`, else
 * the `idKey` property; the name from `nameKey` (default `name`); the code from `codeKey`.
 */
export function regionsFromFeatures(fc: GeoFeatureCollection, { idKey = 'id', nameKey = 'name', codeKey = 'code' }: { idKey?: string; nameKey?: string; codeKey?: string } = {}): GeoRegion[] {
  const out: GeoRegion[] = []
  fc.features.forEach((f, i) => {
    const g = f.geometry
    if (!g) return
    const props = f.properties ?? {}
    const id = String(f.id ?? props[idKey] ?? props[codeKey] ?? props[nameKey] ?? i)
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    out.push({
      id,
      code: String(props[codeKey] ?? id),
      name: String(props[nameKey] ?? id),
      polygons: polys.map((p) => p.map((r) => r.map((c) => [c[0], c[1]] as Position))).filter((p) => p.length > 0 && p[0].length >= 3),
    })
  })
  return out
}

/* ------------------------------------------------------------------ */
/*  Antimeridian                                                      */
/* ------------------------------------------------------------------ */

/** Wraps a longitude into [−180, 180], keeping an exact +180 on its own side. */
const wrapLon = (x: number) => {
  const r = ((((x + 180) % 360) + 360) % 360) - 180
  return r === -180 && x > 0 ? 180 : r
}

function clipX(ring: Ring, lo: number, hi: number): Ring {
  const edge = (pts: Ring, inside: (p: Position) => boolean, at: number) => {
    const out: Ring = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      const ia = inside(a)
      const ib = inside(b)
      if (ia) out.push(a)
      if (ia !== ib && b[0] !== a[0]) {
        const t = (at - a[0]) / (b[0] - a[0])
        out.push([at, a[1] + t * (b[1] - a[1])])
      }
    }
    return out
  }
  const a = edge(ring, (p) => p[0] >= lo, lo)
  return a.length ? edge(a, (p) => p[0] <= hi, hi) : a
}

/**
 * Cuts a ring where it crosses the antimeridian of a projection centred on `lon0`, so a
 * projected polygon never draws a wrap-around streak (Russia, Fiji, Antarctica…).
 * Returns rings with longitudes relative to `lon0`, each inside [−180, 180]. A ring that
 * encircles a pole (net 360° of longitude) is closed along that pole.
 */
export function splitAntimeridian(ring: Ring, lon0 = 0): Ring[] {
  let pts = ring
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts = pts.slice(0, -1)
  const n = pts.length
  if (n < 3) return []
  const u: Ring = []
  let prev = 0
  for (let i = 0; i < n; i++) {
    let x = wrapLon(pts[i][0] - lon0)
    if (i > 0) {
      while (x - prev > 180) x -= 360
      while (x - prev < -180) x += 360
    }
    u.push([x, pts[i][1]])
    prev = x
  }
  // where the closing edge lands: a full turn means the ring goes round a pole
  let xc = u[0][0]
  while (xc - prev > 180) xc -= 360
  while (xc - prev < -180) xc += 360
  if (Math.abs(xc - u[0][0]) > 1e-9) {
    const pole = u.reduce((s, p) => s + p[1], 0) < 0 ? -90 : 90
    u.push([xc, u[0][1]], [xc, pole], [u[0][0], pole])
  }
  let min = Infinity
  let max = -Infinity
  for (const p of u) {
    if (p[0] < min) min = p[0]
    if (p[0] > max) max = p[0]
  }
  if (min >= -180 && max <= 180) return [u]
  const out: Ring[] = []
  for (let k = Math.floor((min + 180) / 360); k * 360 - 180 < max; k++) {
    const lo = k * 360 - 180
    const piece = clipX(u, lo, lo + 360)
    if (piece.length >= 3 && Math.abs(ringArea(piece)) > 1e-12) out.push(piece.map(([x, y]) => [x - k * 360, y] as Position))
  }
  return out
}

/** Whether a ring winds once around a pole (its longitudes, unwrapped, gain or lose 360°). */
export function windsAroundPole(ring: Ring): boolean {
  let turn = 0
  for (let i = 0; i < ring.length; i++) {
    let d = ring[(i + 1) % ring.length][0] - ring[i][0]
    if (d > 180) d -= 360
    else if (d < -180) d += 360
    turn += d
  }
  return Math.abs(turn) > 180
}

/**
 * Cuts a polygon (exterior + holes) at lon0 ± 180°. A ring that winds around a pole is an
 * exterior after cutting even when it was given as a hole: Natural Earth's Antarctica is a
 * tiny ring round the pole with the coast as its “hole”, which on the sphere is the land
 * in between; on the map it is the coast closed along the pole. Zero-area pieces are dropped
 * and every hole goes to the piece containing it. Longitudes come back relative to lon0.
 */
export function splitPolygon(poly: Polygon, lon0 = 0): Polygon[] {
  const outer: Ring[] = []
  const holes: Ring[] = []
  poly.forEach((r, i) => {
    const pieces = splitAntimeridian(r, lon0)
    if (i === 0 || windsAroundPole(r)) outer.push(...pieces.filter((p) => Math.abs(ringArea(p)) > 1e-9))
    else holes.push(...pieces)
  })
  const out = outer.map((r) => [r] as Polygon)
  for (const h of holes) out.find((p) => pointInRing(h[0], p[0]))?.push(h)
  return out
}

/* ------------------------------------------------------------------ */
/*  Projections                                                       */
/* ------------------------------------------------------------------ */

/**
 * A projection: degrees in, planar out (y down). When `lon0` is set, `forward` takes
 * longitudes already made relative to it (in [−180, 180]) and rings are cut at lon0 ± 180°
 * first; composite projections that never wrap (Albers USA) have `lon0: null` and take
 * absolute longitudes.
 */
export interface GeoProjection {
  name: string
  lon0: number | null
  forward: (lon: number, lat: number) => Position | null
}

const RAD = Math.PI / 180
const A1 = 1.340264
const A2 = -0.081106
const A3 = 0.000893
const A4 = 0.003796
const M = Math.sqrt(3) / 2

/**
 * Equal Earth (Šavrič, Patterson & Jenny 2018), λ and φ in radians, y up:
 *   θ = asin(√3/2 · sin φ)
 *   x = 2√3 · λ · cos θ / (3 · (9A₄θ⁸ + 7A₃θ⁶ + 3A₂θ² + A₁))
 *   y = A₄θ⁹ + A₃θ⁷ + A₂θ³ + A₁θ
 */
export function equalEarthRaw(lambda: number, phi: number): Position {
  const t = Math.asin(M * Math.sin(phi))
  const t2 = t * t
  const t6 = t2 * t2 * t2
  return [(lambda * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))]
}

/** Equal Earth centred on `lon0` (degrees). */
export function equalEarth(lon0 = 0): GeoProjection {
  return {
    name: 'equal-earth',
    lon0,
    forward: (lon, lat) => {
      const [x, y] = equalEarthRaw(lon * RAD, lat * RAD)
      return [x, -y]
    },
  }
}

/**
 * Albers equal-area conic with standard parallels φ₀, φ₁ (radians), y up (as d3's
 * conicEqualAreaRaw): n = (sin φ₀ + sin φ₁)/2, C = 1 + sin φ₀ (2n − sin φ₀),
 * ρ = √(C − 2n sin φ)/n, x = ρ sin(nλ), y = ρ₀ − ρ cos(nλ). Falls back to the
 * cylindrical equal-area when the parallels are symmetric about the equator.
 */
export function conicEqualAreaRaw(phi0: number, phi1: number): (lambda: number, phi: number) => Position {
  const s0 = Math.sin(phi0)
  const n = (s0 + Math.sin(phi1)) / 2
  if (Math.abs(n) < 1e-6) {
    const c0 = Math.cos(phi0) || 1
    return (l, p) => [l * c0, Math.sin(p) / c0]
  }
  const c = 1 + s0 * (2 * n - s0)
  const r0 = Math.sqrt(c) / n
  return (l, p) => {
    const r = Math.sqrt(Math.max(0, c - 2 * n * Math.sin(p))) / n
    return [r * Math.sin(l * n), r0 - r * Math.cos(l * n)]
  }
}

/** Albers equal-area conic centred on `lon0`, standard parallels in degrees. */
export function albers(parallels: [number, number], lon0 = 0): GeoProjection {
  const raw = conicEqualAreaRaw(parallels[0] * RAD, parallels[1] * RAD)
  return {
    name: 'albers',
    lon0,
    forward: (lon, lat) => {
      const [x, y] = raw(lon * RAD, lat * RAD)
      return [x, -y]
    },
  }
}

/** One conic of the Albers USA composite, in d3's unit space (scale 1, translate 0). */
function usPart(parallels: [number, number], rotate: number, center: [number, number], k: number, dx: number, dy: number) {
  const raw = conicEqualAreaRaw(parallels[0] * RAD, parallels[1] * RAD)
  const [cx, cy] = raw(center[0] * RAD, center[1] * RAD)
  return (lon: number, lat: number): Position => {
    const [x, y] = raw(wrapLon(lon + rotate) * RAD, lat * RAD)
    return [dx + k * (x - cx), dy - k * (y - cy)]
  }
}
const lower48 = usPart([29.5, 45.5], 96, [-0.6, 38.7], 1, 0, 0)
const alaska = usPart([55, 65], 154, [-2, 58.5], 0.35, -0.307, 0.201)
const hawaii = usPart([8, 18], 157, [-3, 19.9], 1, -0.205, 0.212)

/**
 * Albers USA composite, identical to d3.geoAlbersUsa at scale 1, translate [0, 0]:
 * the lower 48 on a conic with parallels 29.5° and 45.5°, Alaska at 0.35× scale and
 * Hawaii as insets bottom-left. Points are routed by where they are (Alaska north of
 * 50°N and west of 129°W or east of 170°E, Hawaii west of 150°W and south of 30°N).
 */
export const albersUsa: GeoProjection = {
  name: 'albers-usa',
  lon0: null,
  forward: (lon, lat) => {
    if (lat > 50 && (lon < -129 || lon > 170)) return alaska(lon, lat)
    if (lon < -150 && lat < 30 && lat > 15) return hawaii(lon, lat)
    return lower48(lon, lat)
  },
}

/** Projects a lon/lat point, applying the projection's central meridian. */
export function projectPoint(p: GeoProjection, lon: number, lat: number): Position | null {
  if (!isFinite(lon) || !isFinite(lat)) return null
  return p.forward(p.lon0 == null ? lon : wrapLon(lon - p.lon0), lat)
}

/**
 * A projection suited to a lon/lat box: Equal Earth for spans wider than 120° of
 * longitude or 80° of latitude, else an Albers conic centred on the box with standard
 * parallels at 1/6 and 5/6 of its latitude range (the usual rule of thumb).
 */
export function projectionForExtent([[lonA, latA], [lonB, latB]]: [Position, Position]): GeoProjection {
  const dLon = lonB >= lonA ? lonB - lonA : lonB + 360 - lonA
  const lon0 = wrapLon(lonA + dLon / 2)
  if (dLon > 120 || Math.abs(latB - latA) > 80) return equalEarth(lon0)
  const lo = Math.min(latA, latB)
  const span = Math.abs(latB - latA)
  return albers([lo + span / 6, lo + (span * 5) / 6], lon0)
}

/* ------------------------------------------------------------------ */
/*  Projecting regions, fitting, paths                                */
/* ------------------------------------------------------------------ */

/** A region with its projected polygons (projection units, y down). */
export interface ProjectedRegion {
  region: GeoRegion
  polygons: Polygon[]
}

/** Cuts (when the projection wraps) and projects every ring of every region. */
export function projectRegions(regions: GeoRegion[], proj: GeoProjection): ProjectedRegion[] {
  return regions.map((region) => {
    const polygons: Polygon[] = []
    for (const poly of region.polygons) {
      if (proj.lon0 == null) {
        const rings = poly.map((r) => r.map(([x, y]) => proj.forward(x, y)).filter((p): p is Position => p != null && isFinite(p[0]) && isFinite(p[1])))
        if (rings[0]?.length >= 3) polygons.push(rings.filter((r) => r.length >= 3))
        continue
      }
      for (const piece of splitPolygon(poly, proj.lon0)) polygons.push(piece.map((r) => r.map(([x, y]) => proj.forward(x, y) ?? ([0, 0] as Position))))
    }
    return { region, polygons }
  })
}

export function pointInRing([x, y]: Position, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi) inside = !inside
  }
  return inside
}

export type Bounds = [Position, Position]

/** Planar bounds [[x0, y0], [x1, y1]] of projected regions (or null when empty). */
export function projectedBounds(list: ProjectedRegion[]): Bounds | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const r of list)
    for (const poly of r.polygons)
      for (const p of poly[0] ?? []) {
        if (p[0] < x0) x0 = p[0]
        if (p[0] > x1) x1 = p[0]
        if (p[1] < y0) y0 = p[1]
        if (p[1] > y1) y1 = p[1]
      }
  return isFinite(x0) ? [[x0, y0], [x1, y1]] : null
}

/** Planar bounds of a lon/lat box, sampled along its edges (conics bend parallels). */
export function extentBounds(proj: GeoProjection, [[lonA, latA], [lonB, latB]]: [Position, Position], steps = 16): Bounds | null {
  const pts: Position[] = []
  const dLon = lonB >= lonA ? lonB - lonA : lonB + 360 - lonA
  for (let i = 0; i <= steps; i++) {
    const lon = lonA + (dLon * i) / steps
    const lat = latA + ((latB - latA) * i) / steps
    for (const p of [projectPoint(proj, lon, latA), projectPoint(proj, lon, latB), projectPoint(proj, lonA, lat), projectPoint(proj, lonA + dLon, lat)]) if (p) pts.push(p)
  }
  if (!pts.length) return null
  return [
    [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))],
    [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))],
  ]
}

/** Uniform scale + translate placing planar `bounds` centred in a `width` × `height` box. */
export interface Fit {
  k: number
  x: number
  y: number
}

/** Fits bounds into [pad, width − pad] × [pad, height − pad], keeping the aspect ratio. */
export function fitExtent(bounds: Bounds | null, width: number, height: number, pad = 0): Fit {
  if (!bounds) return { k: 1, x: width / 2, y: height / 2 }
  const [[x0, y0], [x1, y1]] = bounds
  const w = Math.max(1, width - pad * 2)
  const h = Math.max(1, height - pad * 2)
  const bw = x1 - x0
  const bh = y1 - y0
  const k = bw > 0 || bh > 0 ? Math.min(bw > 0 ? w / bw : Infinity, bh > 0 ? h / bh : Infinity) : 1
  return { k, x: width / 2 - (k * (x0 + x1)) / 2, y: height / 2 - (k * (y0 + y1)) / 2 }
}

export const applyFit = (f: Fit, [x, y]: Position): Position => [f.x + f.k * x, f.y + f.k * y]

/** SVG path data for projected polygons under a fit, rounded to 0.1 px, tiny steps dropped. */
export function polygonsPath(polygons: Polygon[], f: Fit): string {
  let d = ''
  for (const poly of polygons)
    for (const ring of poly) {
      let lx = NaN
      let ly = NaN
      let n = 0
      let s = ''
      for (const p of ring) {
        const x = Math.round((f.x + f.k * p[0]) * 10) / 10
        const y = Math.round((f.y + f.k * p[1]) * 10) / 10
        if (Math.abs(x - lx) < 0.3 && Math.abs(y - ly) < 0.3) continue
        s += (n ? 'L' : 'M') + x + ',' + y
        lx = x
        ly = y
        n++
      }
      if (n >= 3) d += s + 'Z'
    }
  return d
}

/* ------------------------------------------------------------------ */
/*  Area and centroid                                                 */
/* ------------------------------------------------------------------ */

/** Signed shoelace area of a ring (positive when counter-clockwise in a y-up frame). */
export function ringArea(ring: Ring): number {
  let s = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
  return s / 2
}

/** Area-weighted centroid of one ring: Cx = Σ(xᵢ + xᵢ₊₁)(xᵢyᵢ₊₁ − xᵢ₊₁yᵢ) / 6A (and Cy alike). */
export function ringCentroid(ring: Ring): { x: number; y: number; area: number } {
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[j]
    const [x1, y1] = ring[i]
    const c = x0 * y1 - x1 * y0
    a += c
    cx += (x0 + x1) * c
    cy += (y0 + y1) * c
  }
  a /= 2
  if (Math.abs(a) < 1e-12) {
    const n = ring.length || 1
    return { x: ring.reduce((s, p) => s + p[0], 0) / n, y: ring.reduce((s, p) => s + p[1], 0) / n, area: 0 }
  }
  return { x: cx / (6 * a), y: cy / (6 * a), area: Math.abs(a) }
}

/**
 * Area-weighted centroid of a (multi)polygon in the plane: each polygon's exterior minus
 * its holes, polygons weighted by area. Parts smaller than `minShare` of the largest are
 * left out (so France sits in Europe, not pulled towards French Guiana); `minShare: 0`
 * weighs every part. On an equal-area projection this is the true area centroid of the
 * drawn shape.
 */
export function polygonsCentroid(polygons: Polygon[], { minShare = 0.25 }: { minShare?: number } = {}): Position | null {
  const parts = polygons
    .map((poly) => {
      const o = ringCentroid(poly[0] ?? [])
      let a = o.area
      let mx = o.x * o.area
      let my = o.y * o.area
      for (const h of poly.slice(1)) {
        const c = ringCentroid(h)
        a -= c.area
        mx -= c.x * c.area
        my -= c.y * c.area
      }
      return a > 1e-12 ? { a, x: mx / a, y: my / a } : { a: 0, x: o.x, y: o.y }
    })
    .filter((p) => isFinite(p.x) && isFinite(p.y))
  if (!parts.length) return null
  const big = Math.max(...parts.map((p) => p.a))
  if (big <= 0) return [parts[0].x, parts[0].y]
  const keep = parts.filter((p) => p.a >= big * minShare)
  const A = keep.reduce((s, p) => s + p.a, 0)
  return [keep.reduce((s, p) => s + p.x * p.a, 0) / A, keep.reduce((s, p) => s + p.y * p.a, 0) / A]
}

/* ------------------------------------------------------------------ */
/*  Region resolver                                                   */
/* ------------------------------------------------------------------ */

/** Common alternative names, by ISO alpha-3 / USPS code. World-atlas short names included. */
const ALIASES: Record<string, string[]> = {
  USA: ['United States of America', 'US', 'U.S.', 'U.S.A.', 'America'],
  GBR: ['UK', 'U.K.', 'Great Britain', 'Britain'],
  RUS: ['Russian Federation'],
  CZE: ['Czech Republic'],
  TUR: ['Turkey'],
  CIV: ['Ivory Coast'],
  COD: ['Democratic Republic of the Congo', 'Dem. Rep. Congo', 'Congo, Dem. Rep.', 'DRC', 'Congo-Kinshasa'],
  COG: ['Republic of the Congo', 'Congo, Rep.', 'Congo-Brazzaville'],
  KOR: ['Korea', 'Republic of Korea', 'Korea, Rep.'],
  PRK: ["Democratic People's Republic of Korea", "Korea, Dem. People's Rep."],
  MKD: ['Macedonia'],
  SWZ: ['Swaziland', 'eSwatini'],
  MMR: ['Burma'],
  CPV: ['Cape Verde'],
  TLS: ['East Timor'],
  IRN: ['Iran, Islamic Rep.'],
  VNM: ['Viet Nam'],
  LAO: ['Lao PDR'],
  SYR: ['Syrian Arab Republic'],
  EGY: ['Egypt, Arab Rep.'],
  YEM: ['Yemen, Rep.'],
  VEN: ['Venezuela, RB'],
  BIH: ['Bosnia and Herz.', 'Bosnia'],
  CAF: ['Central African Rep.'],
  DOM: ['Dominican Rep.'],
  GNQ: ['Eq. Guinea'],
  SSD: ['S. Sudan'],
  ESH: ['W. Sahara'],
  SLB: ['Solomon Is.'],
  FLK: ['Falkland Is.'],
  ATF: ['Fr. S. Antarctic Lands'],
  VAT: ['Vatican', 'Holy See'],
  ATG: ['Antigua and Barb.'],
  VCT: ['St. Vin. and Gren.'],
  KNA: ['St. Kitts and Nevis'],
  FRO: ['Faeroe Is.'],
  STP: ['Sao Tome and Principe'],
  NLD: ['Holland', 'The Netherlands'],
  BHS: ['The Bahamas'],
  GMB: ['The Gambia'],
  DC: ['Washington DC', 'Washington, D.C.'],
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * A lookup that finds a region by its id (numeric ids with or without leading zeros:
 * 4, '4' and '004' are Afghanistan; 6 and '06' California), its code (ISO alpha-3 or
 * USPS, any case), its name (case, accents and punctuation ignored) or a common alias
 * ('UK', 'Czech Republic', 'Ivory Coast'…).
 */
export function regionResolver(regions: GeoRegion[]): (key: string | number) => GeoRegion | undefined {
  const map = new Map<string, GeoRegion>()
  const put = (k: string, r: GeoRegion) => {
    if (k && !map.has(k)) map.set(k, r)
  }
  for (const r of regions) {
    if (/^\d+$/.test(r.id)) put('#' + Number(r.id), r)
    put(norm(r.id), r)
  }
  for (const r of regions) put(norm(r.code), r)
  for (const r of regions) put(norm(r.name), r)
  for (const r of regions) for (const a of ALIASES[r.code] ?? []) put(norm(a), r)
  return (key) => {
    if (typeof key === 'number') return isFinite(key) ? map.get('#' + key) : undefined
    const s = String(key).trim()
    if (/^\d+$/.test(s)) return map.get('#' + Number(s)) ?? map.get(norm(s))
    return map.get(norm(s))
  }
}
