/* Geometry for the Voronoi treemap: convex polygons, half-plane clipping, power diagrams
   and the area-fitting iteration. No DOM, no React. */

export type Pt = [number, number]

/** Absolute area of a simple polygon (shoelace). */
export function polygonArea(p: Pt[]): number {
  let s = 0
  for (let i = 0, n = p.length; i < n; i++) {
    const [x0, y0] = p[i]
    const [x1, y1] = p[(i + 1) % n]
    s += x0 * y1 - x1 * y0
  }
  return Math.abs(s) / 2
}

/** Area centroid of a simple polygon; the vertex mean for a degenerate one. */
export function polygonCentroid(p: Pt[]): Pt {
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0, n = p.length; i < n; i++) {
    const [x0, y0] = p[i]
    const [x1, y1] = p[(i + 1) % n]
    const f = x0 * y1 - x1 * y0
    a += f
    cx += (x0 + x1) * f
    cy += (y0 + y1) * f
  }
  if (Math.abs(a) < 1e-12) {
    const n = p.length || 1
    return [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n]
  }
  return [cx / (3 * a), cy / (3 * a)]
}

/** Keeps the part of a convex polygon where `a·x + b·y ≤ c` (Sutherland–Hodgman, one edge). */
export function clipHalfPlane(poly: Pt[], a: number, b: number, c: number): Pt[] {
  const out: Pt[] = []
  const n = poly.length
  if (!n) return out
  const side = (p: Pt) => a * p[0] + b * p[1] - c
  for (let i = 0; i < n; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % n]
    const sp = side(p)
    const sq = side(q)
    if (sp <= 0) out.push(p)
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq)
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  }
  return out.length >= 3 ? out : []
}

/**
 * Power diagram (weighted Voronoi, Laguerre) of `sites` with `weights`, clipped to the
 * convex polygon `clip`: cell i holds the points p where |p − sᵢ|² − wᵢ is smallest.
 * Each cell is the clip polygon cut by one half-plane per other site, so it is convex.
 */
export function powerCells(sites: Pt[], weights: number[], clip: Pt[]): Pt[][] {
  return sites.map((si, i) => {
    let cell = clip
    for (let j = 0; j < sites.length && cell.length; j++) {
      if (j === i) continue
      const sj = sites[j]
      // 2p·(sj − si) ≤ |sj|² − |si|² − wj + wi
      const a = 2 * (sj[0] - si[0])
      const b = 2 * (sj[1] - si[1])
      const c = sj[0] * sj[0] + sj[1] * sj[1] - si[0] * si[0] - si[1] * si[1] - weights[j] + weights[i]
      if (a === 0 && b === 0) {
        if (c < 0) cell = []
        continue
      }
      cell = clipHalfPlane(cell, a, b, c)
    }
    return cell
  })
}

/** Deterministic uniform [0, 1) generator (Park–Miller). */
const lcg = (seed: number) => {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const inside = (poly: Pt[], p: Pt) => {
  // convex, either winding: all cross products share a sign
  let pos = 0
  let neg = 0
  for (let i = 0, n = poly.length; i < n; i++) {
    const [x0, y0] = poly[i]
    const [x1, y1] = poly[(i + 1) % n]
    const c = (x1 - x0) * (p[1] - y0) - (y1 - y0) * (p[0] - x0)
    if (c > 0) pos++
    else if (c < 0) neg++
  }
  return !(pos && neg)
}

export interface VoronoiMapResult {
  sites: Pt[]
  weights: number[]
  cells: Pt[][]
  /** Σ|areaᵢ − targetᵢ| / (2 · total area): 0 is a perfect fit. */
  error: number
  iterations: number
}

/**
 * Weighted Voronoi map (Nocaj & Brandes 2012): fits a power diagram inside the convex
 * polygon `clip` so cell areas are proportional to `values`. Each round computes the
 * cells, moves every site to its cell's centroid (Lloyd) and grows or shrinks its weight
 * by the gap between the radius of its target area and the radius of its current area;
 * weights are then capped so no site falls outside its own cell. Stops when `error`
 * drops under `tolerance` or after `maxIter` rounds. Deterministic for a given `seed`.
 */
export function voronoiMap(values: number[], clip: Pt[], { seed = 7, maxIter = 400, tolerance = 0.002 }: { seed?: number; maxIter?: number; tolerance?: number } = {}): VoronoiMapResult {
  const n = values.length
  const total = polygonArea(clip)
  const vsum = values.reduce((s, v) => s + Math.max(0, v), 0)
  if (!n || !(total > 0)) return { sites: [], weights: [], cells: [], error: 0, iterations: 0 }
  if (n === 1) return { sites: [polygonCentroid(clip)], weights: [0], cells: [clip], error: 0, iterations: 0 }
  const target = values.map((v) => (vsum > 0 ? (Math.max(0, v) / vsum) * total : total / n))

  // seed sites uniformly inside the clip's bounding box, rejecting points outside it
  const rnd = lcg(seed)
  const xs = clip.map((p) => p[0])
  const ys = clip.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const sites: Pt[] = []
  for (let guard = 0; sites.length < n && guard < n * 400; guard++) {
    const p: Pt = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)]
    if (inside(clip, p)) sites.push(p)
  }
  const c0 = polygonCentroid(clip)
  while (sites.length < n) sites.push([c0[0] + (rnd() - 0.5) * 1e-3, c0[1] + (rnd() - 0.5) * 1e-3])

  const mean = total / n
  const weights = values.map(() => (mean / Math.PI) * 0.1)
  let cells = powerCells(sites, weights, clip)
  let err = Infinity
  let it = 0
  let best: VoronoiMapResult | null = null
  const error = (cs: Pt[][]) => cs.reduce((s, c, i) => s + Math.abs(polygonArea(c) - target[i]), 0) / (2 * total)

  for (; it < maxIter; it++) {
    err = error(cells)
    if (!best || err < best.error) best = { sites: sites.map((p) => [...p] as Pt), weights: [...weights], cells, error: err, iterations: it }
    if (err < tolerance) break
    // Lloyd step: sites to centroids
    for (let i = 0; i < n; i++) if (cells[i].length) sites[i] = polygonCentroid(cells[i])
    // weight step on the equivalent-circle radius
    const rad = weights.map((w) => Math.sqrt(Math.max(0, w)))
    for (let i = 0; i < n; i++) {
      const a = polygonArea(cells[i])
      const dr = Math.sqrt(target[i] / Math.PI) - Math.sqrt(a / Math.PI)
      rad[i] = Math.max(0, rad[i] + dr)
    }
    for (let i = 0; i < n; i++) weights[i] = rad[i] * rad[i]
    // cap: wⱼ − wᵢ ≤ |sᵢ − sⱼ|² keeps site i inside its own cell
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          if (i === j) continue
          const d2 = (sites[i][0] - sites[j][0]) ** 2 + (sites[i][1] - sites[j][1]) ** 2
          if (weights[j] - weights[i] > d2 * 0.98) weights[j] = weights[i] + d2 * 0.98
        }
    cells = powerCells(sites, weights, clip)
  }
  err = error(cells)
  if (best && best.error < err) return { ...best, iterations: it }
  return { sites, weights, cells, error: err, iterations: it }
}

/**
 * Convex outline of the treemap, centred in a `w` × `h` box: a circle (as a `segments`-gon),
 * a rounded rectangle approximated by its corner arcs, or a pointy-top hexagon.
 */
export function shapePolygon(shape: 'circle' | 'square' | 'hexagon', w: number, h: number, segments = 96): Pt[] {
  const cx = w / 2
  const cy = h / 2
  if (shape === 'square') {
    const r = Math.min(w, h) * 0.06
    const out: Pt[] = []
    const corners: [number, number, number][] = [
      [w - r, r, -Math.PI / 2],
      [w - r, h - r, 0],
      [r, h - r, Math.PI / 2],
      [r, r, Math.PI],
    ]
    for (const [x, y, a0] of corners) for (let k = 0; k <= 6; k++) out.push([x + Math.cos(a0 + (k / 6) * (Math.PI / 2)) * r, y + Math.sin(a0 + (k / 6) * (Math.PI / 2)) * r])
    return out
  }
  if (shape === 'hexagon') {
    const R = Math.min(w / Math.sqrt(3), h / 2)
    return Array.from({ length: 6 }, (_, k) => {
      const a = -Math.PI / 2 + (k * Math.PI) / 3
      return [cx + Math.cos(a) * R, cy + Math.sin(a) * R] as Pt
    })
  }
  const R = Math.min(w, h) / 2
  return Array.from({ length: segments }, (_, k) => {
    const a = (k / segments) * Math.PI * 2
    return [cx + Math.cos(a) * R, cy + Math.sin(a) * R] as Pt
  })
}

/** Moves every edge of a convex polygon inward by `d` (for the gap between a parent and its children). */
export function insetPolygon(poly: Pt[], d: number): Pt[] {
  if (d <= 0 || poly.length < 3) return poly
  // orientation: positive area = counter-clockwise in y-up, clockwise on screen
  let s = 0
  for (let i = 0, n = poly.length; i < n; i++) s += poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1]
  const sign = s > 0 ? 1 : -1
  let out = poly
  for (let i = 0, n = poly.length; i < n; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % n]
    const ex = q[0] - p[0]
    const ey = q[1] - p[1]
    const len = Math.hypot(ex, ey)
    if (len < 1e-9) continue
    // inward normal
    const nx = (-ey / len) * sign
    const ny = (ex / len) * sign
    // keep n·x ≥ n·p + d  ⇔  −n·x ≤ −(n·p + d)
    out = clipHalfPlane(out, -nx, -ny, -(nx * p[0] + ny * p[1] + d))
    if (!out.length) return []
  }
  return out
}

/**
 * SVG path of a polygon with its corners rounded by up to `r` px (each corner's radius is
 * also limited to 40% of its shorter adjacent edge, so small cells stay their shape).
 */
export function roundedPath(poly: Pt[], r: number): string {
  const n = poly.length
  if (n < 3) return ''
  if (r <= 0) return `M${poly.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join('L')}Z`
  let d = ''
  for (let i = 0; i < n; i++) {
    const p0 = poly[(i - 1 + n) % n]
    const p1 = poly[i]
    const p2 = poly[(i + 1) % n]
    const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    const l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1])
    const k = Math.min(r, l1 * 0.4, l2 * 0.4)
    const a: Pt = [p1[0] + ((p0[0] - p1[0]) / (l1 || 1)) * k, p1[1] + ((p0[1] - p1[1]) / (l1 || 1)) * k]
    const b: Pt = [p1[0] + ((p2[0] - p1[0]) / (l2 || 1)) * k, p1[1] + ((p2[1] - p1[1]) / (l2 || 1)) * k]
    d += `${i ? 'L' : 'M'}${a[0].toFixed(2)},${a[1].toFixed(2)}Q${p1[0].toFixed(2)},${p1[1].toFixed(2)} ${b[0].toFixed(2)},${b[1].toFixed(2)}`
  }
  return d + 'Z'
}

/** Radius of the largest circle centred at `c` that stays inside the convex polygon (label room). */
export function innerRadius(poly: Pt[], c: Pt): number {
  let r = Infinity
  for (let i = 0, n = poly.length; i < n; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % n]
    const ex = q[0] - p[0]
    const ey = q[1] - p[1]
    const len = Math.hypot(ex, ey) || 1
    r = Math.min(r, Math.abs((c[0] - p[0]) * ey - (c[1] - p[1]) * ex) / len)
  }
  return Number.isFinite(r) ? r : 0
}
