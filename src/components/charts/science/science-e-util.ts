/*
 * Science collection, set E: two-dimensional kernel density and contouring (marching squares).
 * Plain numerics, no DOM. The public functions are re-exported by ContourDensity.
 * Not re-exported from the collection index.
 */
import { sd } from './util'

/**
 * Scott's rule for a 2-D product Gaussian kernel: hₓ = σₓ · n^(−1/6), h_y = σ_y · n^(−1/6) (sample SDs).
 * These are the diagonal of SciPy `gaussian_kde`'s default (Scott) kernel. Degenerate axes fall back to 1.
 */
export function scottBandwidth2d(points: readonly (readonly [number, number])[]): [number, number] {
  const n = points.length
  if (n < 2) return [1, 1]
  const f = Math.pow(n, -1 / 6)
  const sx = sd(points.map((p) => p[0]))
  const sy = sd(points.map((p) => p[1]))
  return [sx > 0 ? sx * f : 1, sy > 0 ? sy * f : 1]
}

export interface Grid2d {
  /** Densities at the grid vertices, row-major from the bottom row (y ascending): values[j * nx + i]. */
  values: Float64Array
  nx: number
  ny: number
  x: [number, number]
  y: [number, number]
  max: number
}

/**
 * Gaussian product-kernel density estimate on an nx × ny vertex grid spanning [x0, x1] × [y0, y1]:
 * f(x, y) = 1/n Σ φ((x − xᵢ)/hₓ) φ((y − yᵢ)/h_y) / (hₓ h_y). Integrates to 1 over the plane.
 * Separable, so the cost is n · (nx + ny) exponentials plus the products inside a 4h window.
 */
export function kde2d(
  points: readonly (readonly [number, number])[],
  opts: { x: [number, number]; y: [number, number]; nx: number; ny: number; bandwidth?: [number, number] },
): Grid2d {
  const nx = Math.max(2, Math.round(opts.nx))
  const ny = Math.max(2, Math.round(opts.ny))
  const values = new Float64Array(nx * ny)
  const [xa, xb] = opts.x
  const [ya, yb] = opts.y
  const dx = (xb - xa) / (nx - 1) || 1
  const dy = (yb - ya) / (ny - 1) || 1
  const pts = points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
  const n = pts.length
  if (!n) return { values, nx, ny, x: [xa, xb], y: [ya, yb], max: 0 }
  const [hx, hy] = opts.bandwidth ?? scottBandwidth2d(pts)
  const norm = 1 / (n * 2 * Math.PI * hx * hy)
  const kx = new Float64Array(nx)
  const ky = new Float64Array(ny)
  for (const [px, py] of pts) {
    const i0 = Math.max(0, Math.floor((px - 4 * hx - xa) / dx))
    const i1 = Math.min(nx - 1, Math.ceil((px + 4 * hx - xa) / dx))
    const j0 = Math.max(0, Math.floor((py - 4 * hy - ya) / dy))
    const j1 = Math.min(ny - 1, Math.ceil((py + 4 * hy - ya) / dy))
    if (i0 > i1 || j0 > j1) continue
    for (let i = i0; i <= i1; i++) {
      const u = (xa + i * dx - px) / hx
      kx[i] = Math.exp(-0.5 * u * u)
    }
    for (let j = j0; j <= j1; j++) {
      const u = (ya + j * dy - py) / hy
      ky[j] = Math.exp(-0.5 * u * u)
    }
    for (let j = j0; j <= j1; j++) {
      const w = ky[j] * norm
      const row = j * nx
      for (let i = i0; i <= i1; i++) values[row + i] += kx[i] * w
    }
  }
  let max = 0
  for (let k = 0; k < values.length; k++) if (values[k] > max) max = values[k]
  return { values, nx, ny, x: [xa, xb], y: [ya, yb], max }
}

/** Density at (x, y) by bilinear interpolation of a grid; 0 outside it. */
export function gridAt(g: Grid2d, x: number, y: number) {
  const fx = ((x - g.x[0]) / (g.x[1] - g.x[0] || 1)) * (g.nx - 1)
  const fy = ((y - g.y[0]) / (g.y[1] - g.y[0] || 1)) * (g.ny - 1)
  if (!(fx >= 0 && fy >= 0 && fx <= g.nx - 1 && fy <= g.ny - 1)) return 0
  const i = Math.min(g.nx - 2, Math.floor(fx))
  const j = Math.min(g.ny - 2, Math.floor(fy))
  const tx = fx - i
  const ty = fy - j
  const v = g.values
  const a = v[j * g.nx + i]
  const b = v[j * g.nx + i + 1]
  const c = v[(j + 1) * g.nx + i]
  const d = v[(j + 1) * g.nx + i + 1]
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty
}

/**
 * Highest-density-region thresholds: for each probability p, the density level whose super-level set
 * holds a share p of the grid's mass (Hyndman 1996, on the grid).
 */
export function hdrThresholds(values: ArrayLike<number>, probs: number[]) {
  const sorted = Float64Array.from(values).sort().reverse()
  let total = 0
  for (const v of sorted) total += v
  return probs.map((p) => {
    if (!total) return 0
    let acc = 0
    for (const v of sorted) {
      acc += v
      if (acc >= p * total) return v
    }
    return sorted[sorted.length - 1]
  })
}

/** Share of the grid's mass at densities ≥ v (so a point at density v sits on the boundary of this HDR). */
export function massAbove(sortedDesc: ArrayLike<number>, cum: ArrayLike<number>, v: number) {
  const n = sortedDesc.length
  if (!n || !cum[n - 1]) return 0
  let lo = 0
  let hi = n
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (sortedDesc[m] >= v) lo = m + 1
    else hi = m
  }
  return lo ? cum[lo - 1] / cum[n - 1] : 0
}

/* marching squares: segments per case (corners TL 8, TR 4, BR 2, BL 1), edges 0 top 1 right 2 bottom 3 left */
const SEG: number[][][] = [[], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], [[0, 1], [3, 2]], [[0, 2]], [[3, 0]], [[3, 0]], [[0, 2]], [[3, 0], [2, 1]], [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], []]
/* saddles when the cell centre is inside: join the inside corners instead */
const SADDLE_IN: Record<number, number[][]> = { 5: [[0, 3], [2, 1]], 10: [[0, 1], [3, 2]] }

/**
 * Marching squares: the closed rings where a grid field crosses `level`, in grid coordinates
 * (x = column index, y = row index). Vertices ≥ level are inside; the field is padded with −∞, so
 * every ring closes (regions touching the border run along it). Saddles are resolved by the cell's
 * mean. Fill the rings of one level with the even-odd rule to get the super-level set with its holes.
 */
export function contourRings(values: ArrayLike<number>, nx: number, ny: number, level: number): [number, number][][] {
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= ny ? -Infinity : values[j * nx + i])
  const W = nx + 2
  const keyH = (i: number, j: number) => ((j + 1) * W + (i + 1)) * 2
  const keyV = (i: number, j: number) => ((j + 1) * W + (i + 1)) * 2 + 1
  const cross = (a: number, b: number) => {
    if (a === -Infinity) return 1
    if (b === -Infinity) return 0
    const t = (level - a) / (b - a)
    return Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0.5
  }
  const segs: { k: [number, number]; p: [[number, number], [number, number]] }[] = []
  for (let j = -1; j < ny; j++)
    for (let i = -1; i < nx; i++) {
      const tl = at(i, j)
      const tr = at(i + 1, j)
      const br = at(i + 1, j + 1)
      const bl = at(i, j + 1)
      const c = (tl >= level ? 8 : 0) | (tr >= level ? 4 : 0) | (br >= level ? 2 : 0) | (bl >= level ? 1 : 0)
      if (c === 0 || c === 15) continue
      let table = SEG[c]
      if (c === 5 || c === 10) {
        const mid = (tl + tr + br + bl) / 4
        if (mid >= level) table = SADDLE_IN[c]
      }
      const edge = (e: number): { k: number; p: [number, number] } => {
        if (e === 0) return { k: keyH(i, j), p: [i + cross(tl, tr), j] }
        if (e === 1) return { k: keyV(i + 1, j), p: [i + 1, j + cross(tr, br)] }
        if (e === 2) return { k: keyH(i, j + 1), p: [i + cross(bl, br), j + 1] }
        return { k: keyV(i, j), p: [i, j + cross(tl, bl)] }
      }
      for (const [e1, e2] of table) {
        const a = edge(e1)
        const b = edge(e2)
        segs.push({ k: [a.k, b.k], p: [a.p, b.p] })
      }
    }
  const byKey = new Map<number, number[]>()
  segs.forEach((s, idx) => {
    for (const k of s.k) {
      const l = byKey.get(k)
      if (l) l.push(idx)
      else byKey.set(k, [idx])
    }
  })
  const used = new Uint8Array(segs.length)
  const rings: [number, number][][] = []
  for (let s0 = 0; s0 < segs.length; s0++) {
    if (used[s0]) continue
    used[s0] = 1
    const start = segs[s0].k[0]
    const ring: [number, number][] = [segs[s0].p[0], segs[s0].p[1]]
    let cur = segs[s0].k[1]
    let guard = segs.length + 2
    while (cur !== start && guard-- > 0) {
      const next = (byKey.get(cur) ?? []).find((q) => !used[q])
      if (next == null) break
      used[next] = 1
      const s = segs[next]
      const forward = s.k[0] === cur
      const far = forward ? s.p[1] : s.p[0]
      cur = forward ? s.k[1] : s.k[0]
      if (cur !== start) ring.push(far)
    }
    if (ring.length >= 3) rings.push(ring)
  }
  return rings
}

/** Signed area of a ring (shoelace); positive when counter-clockwise in a y-up frame. */
export function ringArea(ring: readonly (readonly [number, number])[]) {
  let a = 0
  for (let k = 0; k < ring.length; k++) {
    const [x1, y1] = ring[k]
    const [x2, y2] = ring[(k + 1) % ring.length]
    a += x1 * y2 - x2 * y1
  }
  return a / 2
}
