import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, FOCUS_RING, SciTip, sciFormat, Sym, usePlotPointer } from './parts'
import { clamp, rampCss, rampGradient, rampLUT, readToken, scaleLinear, ticks as niceTicks } from './util'

export type Vec2 = [number, number]
/** A vector field as a function of position; null where it is undefined (land, outside the data). */
export type FieldFn = (x: number, y: number) => Vec2 | null

/** A vector field sampled on a regular or irregular rectilinear grid: `u[j][i]`, `v[j][i]` at (`x[i]`, `y[j]`). */
export interface GridField {
  x: number[]
  y: number[]
  u: (number | null)[][]
  v: (number | null)[][]
}

export type FixedPointKind = 'saddle' | 'stable node' | 'unstable node' | 'stable spiral' | 'unstable spiral' | 'centre'
export interface FixedPoint {
  x: number
  y: number
  kind: FixedPointKind
  /** Jacobian [[∂u/∂x, ∂u/∂y], [∂v/∂x, ∂v/∂y]] at the point. */
  jacobian: [[number, number], [number, number]]
}

export interface VectorFieldProps {
  /** A function (x, y) → [u, v], or gridded u / v (interpolated bilinearly). */
  field: FieldFn | GridField
  /** Required with a function; defaults to the grid's extent. */
  xDomain?: [number, number]
  yDomain?: [number, number]
  /** Evenly spaced streamlines, a grid of arrows, or both (default streamlines). */
  mode?: 'streamlines' | 'arrows' | 'both'
  /** Streamline separation in px (default 16). Smaller is denser. */
  separation?: number
  /** Arrow grid spacing in px (default 30). */
  arrowSpacing?: number
  /** Speed shaded behind the lines (default on). */
  background?: boolean
  /** Dashes travel along the streamlines (default on; still under reduced motion). */
  animate?: boolean
  /** Equal px per unit on both axes (maps, physical space), or fill the box (default fill). */
  aspect?: 'equal' | 'fill'
  /** Find and classify the fixed points (zeros of the field), for phase portraits. */
  fixedPoints?: boolean
  /** Direction in the readout: maths angle, or compass "from" bearing for winds (default angle). */
  direction?: 'angle' | 'compass'
  xLabel?: string
  yLabel?: string
  /** Short variable names in the readout (default x, y). */
  xName?: string
  yName?: string
  /** Unit of the speed, e.g. "m/s". */
  unit?: string
  formatX?: (v: number) => string
  formatY?: (v: number) => string
  height?: number
  locale?: string
  ariaLabel?: string
  className?: string
}

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/** Index of the cell containing v in ascending `xs` and the fraction across it; null outside. */
function locate(xs: number[], v: number): [number, number] | null {
  const n = xs.length
  if (n < 2 || v < xs[0] || v > xs[n - 1]) return null
  let lo = 0
  let hi = n - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (xs[m] <= v) lo = m
    else hi = m
  }
  return [lo, (v - xs[lo]) / (xs[lo + 1] - xs[lo] || 1)]
}

/** Bilinear interpolation of a gridded field. Null outside the grid or next to a missing node. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function bilinearField(g: GridField): FieldFn {
  return (x, y) => {
    const a = locate(g.x, x)
    const b = locate(g.y, y)
    if (!a || !b) return null
    const [i, fx] = a
    const [j, fy] = b
    const at = (m: (number | null)[][]) => {
      const q00 = m[j]?.[i]
      const q10 = m[j]?.[i + 1]
      const q01 = m[j + 1]?.[i]
      const q11 = m[j + 1]?.[i + 1]
      if (q00 == null || q10 == null || q01 == null || q11 == null) return null
      return q00 * (1 - fx) * (1 - fy) + q10 * fx * (1 - fy) + q01 * (1 - fx) * fy + q11 * fx * fy
    }
    const u = at(g.u)
    const v = at(g.v)
    return u == null || v == null ? null : [u, v]
  }
}

/** One classical Runge–Kutta (RK4) step of size h along f. Null if the field is undefined on the way. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function rk4Step(f: FieldFn, p: Vec2, h: number): Vec2 | null {
  const k1 = f(p[0], p[1])
  if (!k1) return null
  const k2 = f(p[0] + (h / 2) * k1[0], p[1] + (h / 2) * k1[1])
  if (!k2) return null
  const k3 = f(p[0] + (h / 2) * k2[0], p[1] + (h / 2) * k2[1])
  if (!k3) return null
  const k4 = f(p[0] + h * k3[0], p[1] + h * k3[1])
  if (!k4) return null
  return [p[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), p[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])]
}

/** Divergence ∂u/∂x + ∂v/∂y and curl (vorticity) ∂v/∂x − ∂u/∂y by central differences. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function fieldDerivatives(f: FieldFn, x: number, y: number, h: number) {
  const J = jacobianAt(f, x, y, h)
  if (!J) return null
  return { divergence: J[0][0] + J[1][1], curl: J[1][0] - J[0][1], jacobian: J }
}

function jacobianAt(f: FieldFn, x: number, y: number, h: number): [[number, number], [number, number]] | null {
  const px = f(x + h, y)
  const mx = f(x - h, y)
  const py = f(x, y + h)
  const my = f(x, y - h)
  if (!px || !mx || !py || !my) return null
  return [
    [(px[0] - mx[0]) / (2 * h), (py[0] - my[0]) / (2 * h)],
    [(px[1] - mx[1]) / (2 * h), (py[1] - my[1]) / (2 * h)],
  ]
}

/** Classify a fixed point from its Jacobian (trace–determinant plane). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function classifyFixedPoint(J: [[number, number], [number, number]], tol = 1e-6): FixedPointKind {
  const tr = J[0][0] + J[1][1]
  const det = J[0][0] * J[1][1] - J[0][1] * J[1][0]
  const scale = Math.max(1e-12, Math.abs(J[0][0]) + Math.abs(J[0][1]) + Math.abs(J[1][0]) + Math.abs(J[1][1]))
  if (det < -tol * scale * scale) return 'saddle'
  if (Math.abs(tr) <= tol * scale) return 'centre'
  const disc = tr * tr - 4 * det
  if (disc >= 0) return tr < 0 ? 'stable node' : 'unstable node'
  return tr < 0 ? 'stable spiral' : 'unstable spiral'
}

/**
 * Zeros of the field inside the box: Newton's method from the local minima of |f| on an n × n
 * sampling grid, deduplicated, each classified from its Jacobian.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function findFixedPoints(f: FieldFn, xDomain: [number, number], yDomain: [number, number], n = 32): FixedPoint[] {
  const dx = (xDomain[1] - xDomain[0]) / n
  const dy = (yDomain[1] - yDomain[0]) / n
  const mag = (x: number, y: number) => {
    const v = f(x, y)
    return v ? Math.hypot(v[0], v[1]) : Infinity
  }
  const M: number[][] = []
  for (let j = 0; j <= n; j++) {
    M.push([])
    for (let i = 0; i <= n; i++) M[j].push(mag(xDomain[0] + i * dx, yDomain[0] + j * dy))
  }
  const out: FixedPoint[] = []
  const h = Math.min(dx, dy) * 1e-3
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const m = M[j][i]
      if (!Number.isFinite(m)) continue
      let local = true
      for (let b = -1; b <= 1 && local; b++)
        for (let a = -1; a <= 1; a++) {
          if (!a && !b) continue
          const q = M[j + b]?.[i + a]
          if (q != null && q < m) {
            local = false
            break
          }
        }
      if (!local) continue
      // Newton
      let x = xDomain[0] + i * dx
      let y = yDomain[0] + j * dy
      let ok = false
      for (let it = 0; it < 40; it++) {
        const v = f(x, y)
        const J = jacobianAt(f, x, y, h)
        if (!v || !J) break
        const det = J[0][0] * J[1][1] - J[0][1] * J[1][0]
        if (Math.abs(det) < 1e-14) break
        const sx = (J[1][1] * v[0] - J[0][1] * v[1]) / det
        const sy = (-J[1][0] * v[0] + J[0][0] * v[1]) / det
        x -= sx
        y -= sy
        if (Math.abs(sx) < dx * 1e-9 && Math.abs(sy) < dy * 1e-9) {
          ok = true
          break
        }
      }
      if (!ok) continue
      const eps = 1e-6
      if (x < xDomain[0] - eps * dx || x > xDomain[1] + eps * dx || y < yDomain[0] - eps * dy || y > yDomain[1] + eps * dy) continue
      if (out.some((p) => Math.abs(p.x - x) < dx * 0.25 && Math.abs(p.y - y) < dy * 0.25)) continue
      const J = jacobianAt(f, x, y, h)
      if (!J) continue
      out.push({ x, y, kind: classifyFixedPoint(J), jacobian: J })
    }
  return out
}

export interface Streamline {
  /** Points in the box's (pixel) coordinates. */
  points: Vec2[]
  /** Field magnitude at each point (in the field's own units). */
  speeds: number[]
}

export interface StreamlineOptions {
  /** Separation between neighbouring lines. */
  dsep: number
  /** A line stops when it comes this close to another (default 0.5 · dsep). */
  dtest?: number
  /** Integration step along the line (default dsep / 6, at most 2). */
  step?: number
  /** Maximum steps in each direction from a seed (default 2000). */
  maxSteps?: number
  /** Lines shorter than this many points are dropped (default 4). */
  minPoints?: number
  /** Stop after this many lines (default 800). */
  maxLines?: number
}

/**
 * Evenly spaced streamlines (Jobard & Lefer, 1997) in a w × h box. `f` gives the velocity in box
 * coordinates; lines follow its direction with RK4 at a fixed arc-length step, stop near other
 * lines (dtest) or the edge, and new seeds are tried one separation away on either side of every
 * finished line, then on a coarse scan for regions nothing reached.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function evenStreamlines(f: FieldFn, w: number, h: number, opts: StreamlineOptions): Streamline[] {
  const dsep = Math.max(1, opts.dsep)
  const dtest = opts.dtest ?? dsep * 0.5
  const step = opts.step ?? Math.min(2, dsep / 6)
  const maxSteps = opts.maxSteps ?? 2000
  const minPoints = opts.minPoints ?? 4
  const maxLines = opts.maxLines ?? 800
  const cell = dsep
  const gw = Math.ceil(w / cell) + 1
  const gh = Math.ceil(h / cell) + 1
  /** Occupancy grid: per cell, [x, y, line, index along the line]. */
  const grid: number[][] = Array.from({ length: gw * gh }, () => [])
  const dead = new Set<number>()
  const selfWindow = Math.ceil((dsep * 2.2) / step)

  const dir: FieldFn = (x, y) => {
    const v = f(x, y)
    if (!v) return null
    const m = Math.hypot(v[0], v[1])
    return m > 1e-12 ? [v[0] / m, v[1] / m] : null
  }
  const inside = (p: Vec2) => p[0] >= 0 && p[0] <= w && p[1] >= 0 && p[1] <= h
  const near = (p: Vec2, d: number, line = -1, idx = 0) => {
    const ci = Math.floor(p[0] / cell)
    const cj = Math.floor(p[1] / cell)
    const r = Math.ceil(d / cell)
    for (let b = -r; b <= r; b++)
      for (let a = -r; a <= r; a++) {
        const c = grid[(cj + b) * gw + (ci + a)]
        if (!c || ci + a < 0 || ci + a >= gw) continue
        for (let k = 0; k < c.length; k += 4) {
          const ln = c[k + 2]
          if (dead.has(ln)) continue
          if (ln === line && Math.abs(c[k + 3] - idx) < selfWindow) continue
          if ((c[k] - p[0]) ** 2 + (c[k + 1] - p[1]) ** 2 < d * d) return true
        }
      }
    return false
  }
  const occupy = (p: Vec2, line: number, idx: number) => {
    const c = grid[Math.floor(p[1] / cell) * gw + Math.floor(p[0] / cell)]
    if (c) c.push(p[0], p[1], line, idx)
  }
  const speedAt = (p: Vec2) => {
    const v = f(p[0], p[1])
    return v ? Math.hypot(v[0], v[1]) : 0
  }

  const lines: Streamline[] = []
  let id = 0
  const trace = (seed: Vec2): Streamline | null => {
    if (!inside(seed) || !dir(seed[0], seed[1]) || near(seed, dsep * 0.98)) return null
    const line = id++
    occupy(seed, line, 0)
    const halves: Vec2[][] = [[], []]
    for (const s of [1, -1] as const) {
      let p = seed
      const g: FieldFn = (x, y) => {
        const v = dir(x, y)
        return v ? [v[0] * s, v[1] * s] : null
      }
      for (let k = 1; k <= maxSteps; k++) {
        const q = rk4Step(g, p, step)
        if (!q || !inside(q)) break
        const idx = s * k
        if (near(q, dtest, line, idx)) break
        // closed orbit: back at the seed after going round
        if (k > selfWindow && (q[0] - seed[0]) ** 2 + (q[1] - seed[1]) ** 2 < step * step * 1.2) {
          halves[s === 1 ? 0 : 1].push(q)
          break
        }
        occupy(q, line, idx)
        halves[s === 1 ? 0 : 1].push(q)
        p = q
      }
    }
    const points = [...halves[1].reverse(), seed, ...halves[0]]
    let ax = Infinity
    let ay = Infinity
    let bx = -Infinity
    let by = -Infinity
    for (const p of points) {
      ax = Math.min(ax, p[0])
      ay = Math.min(ay, p[1])
      bx = Math.max(bx, p[0])
      by = Math.max(by, p[1])
    }
    // too short, or a tiny loop round a zero of the field
    if (points.length < minPoints || Math.hypot(bx - ax, by - ay) < dsep * 0.6) {
      dead.add(line)
      return null
    }
    return { points, speeds: points.map(speedAt) }
  }

  const queue: Vec2[] = [[w / 2, h / 2]]
  const seedsFrom = (l: Streamline) => {
    const every = Math.max(1, Math.round(dsep / step / 2))
    for (let k = 0; k < l.points.length; k += every) {
      const a = l.points[Math.max(0, k - 1)]
      const b = l.points[Math.min(l.points.length - 1, k + 1)]
      const tx = b[0] - a[0]
      const ty = b[1] - a[1]
      const m = Math.hypot(tx, ty) || 1
      const p = l.points[k]
      queue.push([p[0] - (ty / m) * dsep, p[1] + (tx / m) * dsep], [p[0] + (ty / m) * dsep, p[1] - (tx / m) * dsep])
    }
  }
  let scanJ = 0
  while (lines.length < maxLines) {
    let seed = queue.shift()
    if (!seed) {
      // scan for an empty region
      const sp = dsep * 1.5
      const rows = Math.ceil(h / sp)
      const cols = Math.ceil(w / sp)
      let found: Vec2 | null = null
      for (; scanJ < rows * cols && !found; scanJ++) {
        const p: Vec2 = [((scanJ % cols) + 0.5) * sp, (Math.floor(scanJ / cols) + 0.5) * sp]
        if (inside(p) && dir(p[0], p[1]) && !near(p, dsep * 0.98)) found = p
      }
      if (!found) break
      seed = found
    }
    const l = trace(seed)
    if (l) {
      lines.push(l)
      seedsFrom(l)
    }
  }
  return lines
}

/** The field sampled on an nx × ny grid over the domain (x, y, u, v, speed) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function vectorFieldToRows(field: FieldFn | GridField, xDomain?: [number, number], yDomain?: [number, number], nx = 21, ny = 21) {
  if (typeof field !== 'function') {
    const rows: { x: number; y: number; u: number; v: number; speed: number }[] = []
    field.y.forEach((y, j) =>
      field.x.forEach((x, i) => {
        const u = field.u[j]?.[i]
        const v = field.v[j]?.[i]
        if (u != null && v != null) rows.push({ x, y, u, v, speed: +Math.hypot(u, v).toFixed(6) })
      }),
    )
    return rows
  }
  const xd = xDomain ?? [0, 1]
  const yd = yDomain ?? [0, 1]
  const rows: { x: number; y: number; u: number; v: number; speed: number }[] = []
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = +(xd[0] + ((xd[1] - xd[0]) * i) / (nx - 1)).toPrecision(10)
      const y = +(yd[0] + ((yd[1] - yd[0]) * j) / (ny - 1)).toPrecision(10)
      const q = field(x, y)
      if (q) rows.push({ x, y, u: +q[0].toFixed(6), v: +q[1].toFixed(6), speed: +Math.hypot(q[0], q[1]).toFixed(6) })
    }
  return rows
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

const PAD_L = 50
const PAD_R = 12
const LEGEND_H = 30
const AXIS_H = 44
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

const FP_LABEL: Record<FixedPointKind, string> = {
  saddle: 'Saddle',
  'stable node': 'Stable node',
  'unstable node': 'Unstable node',
  'stable spiral': 'Stable spiral',
  'unstable spiral': 'Unstable spiral',
  centre: 'Centre',
}

/**
 * A two-dimensional vector field drawn as evenly spaced streamlines (Jobard–Lefer seeding, RK4
 * integration), a grid of arrows scaled by magnitude, or both, over a shaded speed raster.
 * Dashes run along the streamlines in the direction of flow. Takes a function (x, y) → [u, v] or
 * gridded u / v (bilinear interpolation, gaps allowed), so it suits wind and current fields,
 * gradients and the phase portraits of two-variable ODEs, whose fixed points it can find and
 * classify (saddle, node, spiral, centre).
 *
 * Hover or tap for the vector at that point (components, speed, direction, divergence and
 * vorticity) and the path a particle would take from there. Keyboard: focus the chart, arrows move
 * the probe (Shift for bigger steps), Esc clears. Data: `field` plus domains for a function.
 */
export function VectorField({
  field,
  xDomain: xDomainProp,
  yDomain: yDomainProp,
  mode = 'streamlines',
  separation = 16,
  arrowSpacing = 30,
  background = true,
  animate = true,
  aspect = 'fill',
  fixedPoints: showFixed = false,
  direction = 'angle',
  xLabel,
  yLabel,
  xName = 'x',
  yName = 'y',
  unit = '',
  formatX: formatXProp,
  formatY: formatYProp,
  height = 520,
  locale,
  ariaLabel,
  className,
}: VectorFieldProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const uid = useId().replace(/:/g, '')
  const { theme } = useTheme()
  const nf = sciFormat(locale)
  const formatX = formatXProp ?? ((v: number) => nf.fixed(v, 1))
  const formatY = formatYProp ?? ((v: number) => nf.fixed(v, 1))
  const [probe, setProbe] = useState<Vec2 | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  const f = useMemo<FieldFn>(() => (typeof field === 'function' ? field : bilinearField(field)), [field])
  const xd0: [number, number] = useMemo(
    () => xDomainProp ?? (typeof field === 'function' ? [0, 1] : [field.x[0], field.x[field.x.length - 1]]),
    [xDomainProp, field],
  )
  const yd0: [number, number] = useMemo(
    () => yDomainProp ?? (typeof field === 'function' ? [0, 1] : [field.y[0], field.y[field.y.length - 1]]),
    [yDomainProp, field],
  )

  /* geometry */
  const top = LEGEND_H + 8
  const bx0 = PAD_L
  const bx1 = Math.max(bx0 + 60, W - PAD_R)
  const by0 = top
  const by1 = Math.max(by0 + 60, height - AXIS_H)
  // equal aspect: shrink the box along one side and centre it
  let x0 = bx0
  let x1 = bx1
  let y0 = by0
  let y1 = by1
  if (aspect === 'equal' && W > 0) {
    const kx = (bx1 - bx0) / (xd0[1] - xd0[0])
    const ky = (by1 - by0) / (yd0[1] - yd0[0])
    const k = Math.min(kx, ky)
    const pw = k * (xd0[1] - xd0[0])
    const ph = k * (yd0[1] - yd0[0])
    x0 = bx0 + ((bx1 - bx0) - pw) / 2
    x1 = x0 + pw
    y0 = by0
    y1 = by0 + ph
  }
  const pw = x1 - x0
  const ph = y1 - y0
  const sx = useMemo(() => scaleLinear(xd0, [x0, x1]), [xd0, x0, x1])
  const sy = useMemo(() => scaleLinear(yd0, [y1, y0]), [yd0, y0, y1])
  const kx = pw / (xd0[1] - xd0[0])
  const ky = ph / (yd0[1] - yd0[0])

  /** The field in box pixels (origin at the plot's top-left, y down). */
  const fpx = useMemo<FieldFn>(
    () => (px, py) => {
      const v = f(xd0[0] + px / kx, yd0[1] - py / ky)
      return v ? [v[0] * kx, -v[1] * ky] : null
    },
    [f, xd0, yd0, kx, ky],
  )

  /* speed range from a sampling grid */
  const speedMax = useMemo(() => {
    let m = 0
    for (let j = 0; j <= 40; j++)
      for (let i = 0; i <= 40; i++) {
        const v = f(xd0[0] + ((xd0[1] - xd0[0]) * i) / 40, yd0[0] + ((yd0[1] - yd0[0]) * j) / 40)
        if (v) m = Math.max(m, Math.hypot(v[0], v[1]))
      }
    return m || 1
  }, [f, xd0, yd0])
  const tOf = (s: number) => clamp(s / speedMax, 0, 1)
  const ink = (s: number) => rampCss(theme, 0.32 + 0.68 * tOf(s))

  const wantLines = mode !== 'arrows'
  const wantArrows = mode !== 'streamlines'
  const sep = Math.max(6, separation)
  const lines = useMemo(() => (W > 0 && wantLines ? evenStreamlines(fpx, pw, ph, { dsep: sep }) : []), [W, wantLines, fpx, pw, ph, sep])

  /* streamlines cut into short chunks, each coloured by its mean speed */
  const chunks = useMemo(() => {
    const out: { d: string; s: number; key: string }[] = []
    lines.forEach((l, li) => {
      const L = 10
      for (let a = 0; a < l.points.length - 1; a += L) {
        const pts = l.points.slice(a, Math.min(l.points.length, a + L + 1))
        const sp = l.speeds.slice(a, a + L + 1)
        out.push({
          d: 'M' + pts.map((p) => `${(x0 + p[0]).toFixed(1)},${(y0 + p[1]).toFixed(1)}`).join('L'),
          s: sp.reduce((q, v) => q + v, 0) / sp.length,
          key: `${li}-${a}`,
        })
      }
    })
    return out
  }, [lines, x0, y0])
  const flows = useMemo(
    () =>
      lines.map((l, li) => ({
        d: 'M' + l.points.map((p) => `${(x0 + p[0]).toFixed(1)},${(y0 + p[1]).toFixed(1)}`).join('L'),
        dur: clamp(2.6 * (1 - 0.65 * clamp(l.speeds.reduce((q, v) => q + v, 0) / l.speeds.length / speedMax, 0, 1)), 0.7, 2.6),
        key: li,
      })),
    [lines, x0, y0, speedMax],
  )
  const heads = useMemo(
    () =>
      lines
        .filter((l) => l.points.length > 24)
        .map((l, li) => {
          const k = Math.floor(l.points.length / 2)
          const a = l.points[k - 1]
          const b = l.points[k + 1]
          return { x: x0 + l.points[k][0], y: y0 + l.points[k][1], ang: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, s: l.speeds[k], key: li }
        }),
    [lines, x0, y0],
  )

  /* arrow grid */
  const arrows = useMemo(() => {
    if (!W || !wantArrows) return []
    const sp = Math.max(14, arrowSpacing)
    const cols = Math.max(1, Math.floor(pw / sp))
    const rows = Math.max(1, Math.floor(ph / sp))
    const ox = (pw - (cols - 1) * sp) / 2
    const oy = (ph - (rows - 1) * sp) / 2
    const out: { x: number; y: number; ang: number; len: number; s: number }[] = []
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const px = ox + i * sp
        const py = oy + j * sp
        const v = fpx(px, py)
        if (!v) continue
        const q = f(xd0[0] + px / kx, yd0[1] - py / ky)
        const s = q ? Math.hypot(q[0], q[1]) : 0
        const m = Math.hypot(v[0], v[1])
        if (m < 1e-12) continue
        out.push({ x: x0 + px, y: y0 + py, ang: (Math.atan2(v[1], v[0]) * 180) / Math.PI, len: sp * 0.86 * Math.sqrt(clamp(s / speedMax, 0, 1)), s })
      }
    return out
  }, [W, wantArrows, arrowSpacing, pw, ph, fpx, f, x0, y0, kx, ky, xd0, yd0, speedMax])

  const fixed = useMemo(() => (showFixed ? findFixedPoints(f, xd0, yd0) : []), [showFixed, f, xd0, yd0])

  /* speed raster on a canvas behind the plot (resolved from the live theme tokens) */
  useEffect(() => {
    const cv = canvas.current
    if (!cv || !background || pw <= 0 || ph <= 0) return
    const nx = clamp(Math.round(pw / 5), 16, 220)
    const ny = clamp(Math.round(ph / 5), 16, 160)
    cv.width = nx
    cv.height = ny
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const lut = rampLUT(cv, theme)
    // pre-mix with the surface so the hatch shows only where the field is undefined
    const bg = readToken(cv, '--surface-2')
    const a = theme === 'dark' ? 0.36 : 0.3
    for (let k = 0; k < lut.length; k++) lut[k] = Math.round(bg[k % 3] + (lut[k] - bg[k % 3]) * a)
    const img = ctx.createImageData(nx, ny)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = f(xd0[0] + ((i + 0.5) / nx) * (xd0[1] - xd0[0]), yd0[1] - ((j + 0.5) / ny) * (yd0[1] - yd0[0]))
        const k = (j * nx + i) * 4
        if (!v) continue
        const li = Math.round(clamp(Math.hypot(v[0], v[1]) / speedMax, 0, 1) * 255) * 3
        img.data[k] = lut[li]
        img.data[k + 1] = lut[li + 1]
        img.data[k + 2] = lut[li + 2]
        img.data[k + 3] = 255
      }
    ctx.putImageData(img, 0, 0)
  }, [background, pw, ph, f, xd0, yd0, theme, speedMax])

  /* probe */
  const pointer = usePlotPointer(
    (mx, my) => {
      if (mx < x0 || mx > x1 || my < y0 || my > y1) return setProbe(null)
      setProbe([sx.invert(mx), sy.invert(my)])
    },
    () => setProbe(null),
  )
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (probe) {
        e.preventDefault()
        setProbe(null)
      }
      return
    }
    const d: Record<string, Vec2> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
    if (!d[e.key]) return
    e.preventDefault()
    if (!probe) return setProbe([(xd0[0] + xd0[1]) / 2, (yd0[0] + yd0[1]) / 2])
    const k = e.shiftKey ? 1 / 8 : 1 / 40
    setProbe([clamp(probe[0] + d[e.key][0] * (xd0[1] - xd0[0]) * k, xd0[0], xd0[1]), clamp(probe[1] + d[e.key][1] * (yd0[1] - yd0[0]) * k, yd0[0], yd0[1])])
  }
  const read = useMemo(() => {
    if (!probe) return null
    const v = f(probe[0], probe[1])
    if (!v) return null
    const h = Math.min(xd0[1] - xd0[0], yd0[1] - yd0[0]) * 1e-3
    const der = fieldDerivatives(f, probe[0], probe[1], h)
    const speed = Math.hypot(v[0], v[1])
    const ang = (Math.atan2(v[1], v[0]) * 180) / Math.PI
    const from = ((Math.atan2(-v[0], -v[1]) * 180) / Math.PI + 360) % 360
    // particle path from the probe, forward in time, in box px
    const path: Vec2[] = []
    let p: Vec2 = [sx(probe[0]) - x0, sy(probe[1]) - y0]
    const dirf: FieldFn = (x, y) => {
      const q = fpx(x, y)
      if (!q) return null
      const m = Math.hypot(q[0], q[1])
      return m > 1e-12 ? [q[0] / m, q[1] / m] : null
    }
    path.push(p)
    const start = p
    for (let k = 0; k < 900; k++) {
      const q = rk4Step(dirf, p, 2)
      if (!q || q[0] < 0 || q[0] > pw || q[1] < 0 || q[1] > ph) break
      path.push(q)
      p = q
      // a closed orbit: stop once round
      if (k > 12 && (q[0] - start[0]) ** 2 + (q[1] - start[1]) ** 2 < 9) break
    }
    return { v, speed, ang, from, der, path }
  }, [probe, f, fpx, xd0, yd0, x0, y0, pw, ph, sx, sy])

  const sig = (v: number) => (v === 0 ? '0' : Math.abs(v) >= 0.01 && Math.abs(v) < 1000 ? nf.str(+v.toPrecision(3)) : v.toExponential(2).replace('-', '−'))
  const u = unit ? ` ${unit}` : ''
  const label =
    ariaLabel ??
    `Vector field${xLabel && yLabel ? ` of ${yLabel} against ${xLabel}` : ''}, ${lines.length ? `${lines.length} streamlines` : `${arrows.length} arrows`}, peak speed ${sig(speedMax)}${u}` +
      (fixed.length ? `; fixed points: ${fixed.map((p) => `${FP_LABEL[p.kind].toLowerCase()} at (${formatX(p.x)}, ${formatY(p.y)})`).join(', ')}` : '')
  const tableRows = useMemo(() => vectorFieldToRows(field, xd0, yd0, 11, 11), [field, xd0, yd0])
  const xt = niceTicks(xd0[0], xd0[1], Math.max(4, Math.floor(pw / 80)))
  const yt = niceTicks(yd0[0], yd0[1], Math.max(3, Math.floor(ph / 56)))

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height: aspect === 'equal' && W ? Math.min(height, y1 + AXIS_H) : height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setProbe(null)}
    >
      {W > 0 && (
        <div className="absolute top-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fg-3" style={{ left: x0, right: W - x1 }}>
          <span className="flex items-center gap-2">
            <span>Speed{u ? ` (${unit})` : ''}</span>
            <span className="relative inline-block h-2.5 w-32 rounded-[3px] ring-1 ring-border" style={{ background: rampGradient(theme) }} />
            <span className="num">
              0 – {sig(speedMax)}
            </span>
          </span>
          {fixed.length > 0 && (
            <span className="flex flex-wrap items-center gap-x-3">
              {fixed.map((p, k) => (
                <span key={k} className="flex items-center gap-1.5">
                  <FixedMark kind={p.kind} />
                  <span className="text-fg-2">{FP_LABEL[p.kind]}</span>
                  <span className="num">
                    ({formatX(p.x)}, {formatY(p.y)})
                  </span>
                </span>
              ))}
            </span>
          )}
          <span className="ml-auto text-fg-4">{mode === 'arrows' ? `${arrows.length} arrows` : `${lines.length} streamlines`}</span>
        </div>
      )}

      {W > 0 && (
        <div
          aria-hidden
          className="absolute overflow-hidden rounded-[4px]"
          style={{ left: x0, top: y0, width: pw, height: ph, background: 'repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 6px), var(--surface-2)' }}
        >
          {background && (
            <div className="anim-fade size-full">
              <canvas ref={canvas} className="block size-full" />
            </div>
          )}
        </div>
      )}
      {W > 0 && (
        <svg width={W} height={aspect === 'equal' ? Math.min(height, y1 + AXIS_H) : height} {...pointer} className="absolute inset-0 block overflow-visible">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0} y={y0} width={pw} height={ph} rx={4} />
            </clipPath>
            <style>{`@keyframes ${uid}-flow{to{stroke-dashoffset:-26}}@media (prefers-reduced-motion: reduce){.${uid}-flow{animation:none!important}}`}</style>
          </defs>

          <AxisY ticks={yt} scale={sy} x={x0} y0={y0} y1={y1} format={nf.str} />
          <text x={x0 - 38} y={(y0 + y1) / 2} transform={`rotate(-90 ${x0 - 38} ${(y0 + y1) / 2})`} textAnchor="middle" className="fill-fg-3 text-[11px] font-medium">
            {yLabel}
          </text>
          <AxisX ticks={xt} scale={sx} y={y1} x0={x0} x1={x1} title={xLabel} format={nf.str} />

          <g clipPath={`url(#${uid}-clip)`}>
            {xt.map((t) => (
              <line key={`gx${t}`} x1={sx(t)} x2={sx(t)} y1={y0} y2={y1} stroke="var(--fg)" strokeOpacity={0.06} />
            ))}
            {yt.map((t) => (
              <line key={`gy${t}`} x1={x0} x2={x1} y1={sy(t)} y2={sy(t)} stroke="var(--fg)" strokeOpacity={0.06} />
            ))}

            <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={probe ? 0.55 : 1} style={{ transition: 'opacity 160ms' }}>
              {chunks.map((c) => (
                <path key={c.key} d={c.d} stroke={ink(c.s)} strokeWidth={1.35} />
              ))}
              {animate &&
                flows.map((l) => (
                  <path
                    key={l.key}
                    d={l.d}
                    className={`${uid}-flow`}
                    stroke="var(--fg)"
                    strokeOpacity={theme === 'dark' ? 0.75 : 0.6}
                    strokeWidth={1.6}
                    strokeDasharray="4 22"
                    style={{ animation: `${uid}-flow ${l.dur.toFixed(2)}s linear infinite` }}
                  />
                ))}
              {heads.map((a) => (
                <path key={a.key} d="M-3.2,-2.6L1.4,0L-3.2,2.6" transform={`translate(${a.x},${a.y}) rotate(${a.ang})`} stroke={ink(a.s)} strokeWidth={1.3} />
              ))}
              {arrows.map((a, k) => {
                const L = Math.max(3, a.len)
                const hh = Math.min(4.2, 1.6 + L * 0.2)
                return (
                  <g key={k} transform={`translate(${a.x},${a.y}) rotate(${a.ang})`}>
                    <path d={`M${-L / 2},0H${L / 2}`} stroke={mode === 'both' ? 'var(--fg)' : ink(a.s)} strokeOpacity={mode === 'both' ? 0.75 : 1} strokeWidth={1.4} />
                    <path d={`M${L / 2 - hh},${-hh * 0.7}L${L / 2},0L${L / 2 - hh},${hh * 0.7}`} stroke={mode === 'both' ? 'var(--fg)' : ink(a.s)} strokeOpacity={mode === 'both' ? 0.75 : 1} strokeWidth={1.4} />
                  </g>
                )
              })}
            </g>

            {fixed.map((p, k) => (
              <g key={k} transform={`translate(${sx(p.x)},${sy(p.y)})`} pointerEvents="none">
                <FixedGlyph kind={p.kind} />
              </g>
            ))}

            {probe && read && (
              <g pointerEvents="none">
                <path
                  d={'M' + read.path.map((p) => `${(x0 + p[0]).toFixed(1)},${(y0 + p[1]).toFixed(1)}`).join('L')}
                  fill="none"
                  stroke="var(--surface)"
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.9}
                />
                <path d={'M' + read.path.map((p) => `${(x0 + p[0]).toFixed(1)},${(y0 + p[1]).toFixed(1)}`).join('L')} fill="none" stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                {read.path.length > 2 &&
                  (() => {
                    const a = read.path[read.path.length - 2]
                    const b = read.path[read.path.length - 1]
                    const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
                    return <path d="M-5,-4L1.5,0L-5,4Z" transform={`translate(${x0 + b[0]},${y0 + b[1]}) rotate(${ang})`} fill="var(--fg)" />
                  })()}
                <circle cx={sx(probe[0])} cy={sy(probe[1])} r={4.5} fill={ink(read.speed)} stroke="var(--surface)" strokeWidth={2} />
              </g>
            )}
          </g>
          <rect x={x0} y={y0} width={pw} height={ph} rx={4} fill="none" stroke="var(--border-strong)" />
        </svg>
      )}

      {W > 0 && probe && read && (
        <SciTip
          x={sx(probe[0])}
          y={sy(probe[1])}
          W={W}
          width={236}
          title={`${formatX(probe[0])}, ${formatY(probe[1])}`}
          subtitle={`${xName} · ${yName}`}
          rows={[
            { label: 'Speed', value: `${sig(read.speed)}${u}`, color: ink(read.speed) },
            { label: <>(<Sym>u</Sym>, <Sym>v</Sym>)</>, value: `${sig(read.v[0])}, ${sig(read.v[1])}` },
            direction === 'compass'
              ? { label: 'From', value: `${COMPASS[Math.round(read.from / 22.5) % 16]}`, sub: `${Math.round(read.from)}°` }
              : { label: 'Direction', value: `${Math.round(read.ang)}°` },
            ...(read.der
              ? [
                  { label: 'Divergence', value: sig(read.der.divergence), sub: read.der.divergence < 0 ? 'converging' : 'spreading' },
                  { label: 'Vorticity', value: sig(read.der.curl), sub: read.der.curl > 0 ? 'anticlockwise' : 'clockwise' },
                ]
              : []),
          ]}
          foot="The line shows where a particle released here would go."
        />
      )}

      <div className="sr-only" aria-live="polite">
        {probe && read ? `${xName} ${formatX(probe[0])}, ${yName} ${formatY(probe[1])}: speed ${sig(read.speed)}${u}, direction ${Math.round(direction === 'compass' ? read.from : read.ang)} degrees` : ''}
      </div>

      <ChartDataTable
        caption={`${label}. The field on an 11 × 11 grid${typeof field === 'function' ? '' : ' (the grid nodes)'}.`}
        columns={[
          { key: 'x', label: xName, format: (v) => formatX(v as number) },
          { key: 'y', label: yName, format: (v) => formatY(v as number) },
          { key: 'u', label: 'u', format: (v) => sig(v as number) },
          { key: 'v', label: 'v', format: (v) => sig(v as number) },
          { key: 'speed', label: 'Speed', format: (v) => sig(v as number) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}

function FixedGlyph({ kind }: { kind: FixedPointKind }) {
  const halo = <circle r={9} fill="var(--surface)" opacity={0.85} />
  if (kind === 'saddle')
    return (
      <>
        {halo}
        <path d="M-4.5,-4.5L4.5,4.5M-4.5,4.5L4.5,-4.5" stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" />
      </>
    )
  if (kind === 'centre')
    return (
      <>
        {halo}
        <circle r={5.5} fill="none" stroke="var(--fg)" strokeWidth={1.6} />
        <circle r={1.8} fill="var(--fg)" />
      </>
    )
  const stable = kind.startsWith('stable')
  return (
    <>
      {halo}
      <circle r={5} fill={stable ? 'var(--fg)' : 'var(--surface)'} stroke="var(--fg)" strokeWidth={1.6} />
    </>
  )
}

function FixedMark({ kind }: { kind: FixedPointKind }) {
  return (
    <svg width={14} height={14} viewBox="-7 -7 14 14" className="shrink-0">
      <FixedGlyph kind={kind} />
    </svg>
  )
}
