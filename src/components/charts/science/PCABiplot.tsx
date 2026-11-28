import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, FOCUS_RING, SCI_COLORS, SciTip, sciFormat, stepKey, usePlotPointer, type TipRow } from './parts'
import { ticks as niceTicks } from './util'

/* ------------------------------------------------------------------ */
/*  Maths: symmetric eigen-decomposition and PCA                       */
/* ------------------------------------------------------------------ */

/**
 * Eigen-decomposition of a real symmetric matrix by the cyclic Jacobi method
 * (Golub & Van Loan, "Matrix Computations", §8.5). Returns eigenvalues in descending
 * order and the matching unit eigenvectors as columns: `vectors[i][k]` is component i of vector k.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function jacobiEigen(A: number[][], { maxSweeps = 100, tol = 1e-14 }: { maxSweeps?: number; tol?: number } = {}) {
  const n = A.length
  const a = A.map((r) => r.slice())
  const V: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)))
  let norm = 0
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) norm += a[i][j] ** 2
  const eps = tol * tol * (norm || 1)
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let off = 0
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2
    if (off <= eps) break
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p][q]
        if (Math.abs(apq) < 1e-300) continue
        const theta = (a[q][q] - a[p][p]) / (2 * apq)
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k][p]
          const akq = a[k][q]
          a[k][p] = c * akp - s * akq
          a[k][q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k]
          const aqk = a[q][k]
          a[p][k] = c * apk - s * aqk
          a[q][k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p]
          const vkq = V[k][q]
          V[k][p] = c * vkp - s * vkq
          V[k][q] = s * vkp + c * vkq
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i])
  return {
    values: order.map((i) => a[i][i]),
    vectors: V.map((row) => order.map((i) => row[i])),
  }
}

export interface PCAResult {
  /** Samples and variables used (rows with a non-finite value are dropped). */
  n: number
  p: number
  /** Indices of the input rows that were used. */
  used: number[]
  /** Column means. */
  center: number[]
  /** Column standard deviations used for scaling (all 1 when unscaled). */
  scale: number[]
  /** Variances of the principal components (eigenvalues of the covariance / correlation matrix). */
  eigenvalues: number[]
  /** Standard deviations of the components, as R `prcomp()$sdev`. */
  sdev: number[]
  /** Share of total variance per component, and running total. */
  explained: number[]
  cumulative: number[]
  /** p × p: `rotation[j][k]` is the weight of variable j on PC k (R `prcomp()$rotation`). */
  rotation: number[][]
  /** p × p: `rotation × sdev`; with `scale`, the correlation of variable j with PC k. */
  loadings: number[][]
  /** n × p: sample scores (R `prcomp()$x`). */
  scores: number[][]
}

/**
 * Principal component analysis of a samples × variables matrix: centres each column (and, with
 * `scale`, divides by its sample standard deviation, n − 1), forms the covariance (correlation)
 * matrix and diagonalises it with Jacobi. Matches R `prcomp(x, scale. = scale)` up to the sign of
 * each component, which is arbitrary in PCA.
 *
 * Sign convention: every component is oriented so that its largest-magnitude weight is positive,
 * so the result is deterministic and does not flip between runs or datasets of the same shape.
 * Constant columns get a scale of 1 (they contribute nothing).
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function pca(rows: number[][], { scale = true }: { scale?: boolean } = {}): PCAResult {
  const used: number[] = []
  rows.forEach((r, i) => {
    if (r.length && r.every((v) => Number.isFinite(v))) used.push(i)
  })
  const p = used.length ? rows[used[0]].length : 0
  const n = used.length
  const X = used.map((i) => rows[i])
  const center = Array.from({ length: p }, (_, j) => X.reduce((s, r) => s + r[j], 0) / (n || 1))
  const sds = Array.from({ length: p }, (_, j) => Math.sqrt(X.reduce((s, r) => s + (r[j] - center[j]) ** 2, 0) / Math.max(1, n - 1)))
  const sc = sds.map((s) => (scale && s > 0 ? s : 1))
  const Z = X.map((r) => r.map((v, j) => (v - center[j]) / sc[j]))
  const C = Array.from({ length: p }, () => new Array<number>(p).fill(0))
  for (const z of Z)
    for (let i = 0; i < p; i++) {
      const zi = z[i]
      for (let j = i; j < p; j++) C[i][j] += zi * z[j]
    }
  for (let i = 0; i < p; i++)
    for (let j = i; j < p; j++) {
      C[i][j] /= Math.max(1, n - 1)
      C[j][i] = C[i][j]
    }
  const { values, vectors } = jacobiEigen(C)
  // orient: largest-|w| weight positive
  for (let k = 0; k < p; k++) {
    let big = 0
    for (let j = 0; j < p; j++) if (Math.abs(vectors[j][k]) > Math.abs(vectors[big][k])) big = j
    if (vectors[big][k] < 0) for (let j = 0; j < p; j++) vectors[j][k] = -vectors[j][k]
  }
  const eigenvalues = values.map((v) => Math.max(0, v))
  const sdev = eigenvalues.map(Math.sqrt)
  const total = eigenvalues.reduce((s, v) => s + v, 0) || 1
  const explained = eigenvalues.map((v) => v / total)
  let run = 0
  const cumulative = explained.map((v) => (run += v))
  const scores = Z.map((z) => Array.from({ length: p }, (_, k) => z.reduce((s, zj, j) => s + zj * vectors[j][k], 0)))
  const loadings = vectors.map((row) => row.map((w, k) => w * sdev[k]))
  return {
    n,
    p,
    used,
    center,
    scale: sc,
    eigenvalues,
    sdev,
    explained,
    cumulative,
    rotation: vectors,
    loadings,
    scores,
  }
}

/** Mean, covariance and the 2-D normal-theory coverage ellipse of a point set (χ² with 2 df). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function covarianceEllipse(xs: number[], ys: number[], level = 0.95) {
  const n = xs.length
  const mx = xs.reduce((s, v) => s + v, 0) / n
  const my = ys.reduce((s, v) => s + v, 0) / n
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2
    syy += (ys[i] - my) ** 2
    sxy += (xs[i] - mx) * (ys[i] - my)
  }
  sxx /= n - 1
  syy /= n - 1
  sxy /= n - 1
  const tr = (sxx + syy) / 2
  const det = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy)
  const l1 = tr + det
  const l2 = Math.max(0, tr - det)
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  // χ²(2) quantile is closed form: −2 ln(1 − level)
  const k = -2 * Math.log(1 - level)
  return {
    cx: mx,
    cy: my,
    rx: Math.sqrt(k * l1),
    ry: Math.sqrt(k * l2),
    angle,
    cov: [sxx, sxy, syy] as const,
  }
}

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

export interface PCAVariable {
  key: string
  label: string
  /** Short name drawn at the arrow tip (default `label`). */
  short?: string
  unit?: string
  format?: (v: number) => string
}

export interface PCAGroup {
  id: string
  label: string
  color?: string
}

export type PCARow = Record<string, number | string>

export interface PCABiplotProps {
  /** One object per sample; numeric fields named by `variables[].key`. */
  rows: PCARow[]
  variables: PCAVariable[]
  /** Row field holding the group id (colours, ellipses, legend). */
  groupKey?: string
  groups?: PCAGroup[]
  /** Row field used as the sample name in the readout. */
  labelKey?: string
  /** Standardise variables first (correlation PCA). Default true. */
  scale?: boolean
  /** Components on the axes, zero-based, e.g. [0, 1] for PC1 × PC2 (controlled). */
  pcs?: [number, number]
  /** Initial pair when uncontrolled. */
  defaultPcs?: [number, number]
  onPcsChange?: (pcs: [number, number]) => void
  /** Pairs offered in the scree panel. Default PC1×PC2, PC1×PC3, PC2×PC3. */
  pairs?: [number, number][]
  /** Per-group coverage ellipses. */
  ellipses?: boolean
  /** Coverage of the ellipses (default 0.95). */
  ellipseLevel?: number
  /** Variable loading arrows. */
  arrows?: boolean
  /** Scree panel with the pair picker (needs ~ 640 px width; hidden below). */
  scree?: boolean
  height?: number
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description of the analysis. */
  ariaLabel?: string
  className?: string
}

const numRows = (rows: PCARow[], variables: PCAVariable[]) => rows.map((r) => variables.map((v) => Number(r[v.key])))

/** One row per sample: name, group and its scores on the first `components` PCs (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function pcaBiplotToRows(
  rows: PCARow[],
  variables: PCAVariable[],
  {
    scale = true,
    groupKey,
    labelKey,
    components = 3,
  }: {
    scale?: boolean
    groupKey?: string
    labelKey?: string
    components?: number
  } = {},
) {
  const r = pca(numRows(rows, variables), { scale })
  return r.used.map((i, s) => {
    const out: Record<string, string | number> = {
      sample: labelKey ? String(rows[i][labelKey]) : i + 1,
    }
    if (groupKey) out.group = String(rows[i][groupKey])
    for (let k = 0; k < Math.min(components, r.p); k++) out[`PC${k + 1}`] = +r.scores[s][k].toFixed(4)
    return out
  })
}

/* ------------------------------------------------------------------ */
/*  Layout constants                                                  */
/* ------------------------------------------------------------------ */

const PAD_L = 46
const TOP = 30
const AXIS_H = 46
const RAIL = 196
const MAX_MARKS = 2500
const ellipsePath = (e: { cx: number; cy: number; rx: number; ry: number; angle: number }, px: (x: number) => number, py: (y: number) => number) => {
  const N = 72
  let d = ''
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2
    const ux = e.rx * Math.cos(t)
    const uy = e.ry * Math.sin(t)
    const x = e.cx + ux * Math.cos(e.angle) - uy * Math.sin(e.angle)
    const y = e.cy + ux * Math.sin(e.angle) + uy * Math.cos(e.angle)
    d += `${i ? 'L' : 'M'}${px(x).toFixed(1)},${py(y).toFixed(1)}`
  }
  return d + 'Z'
}
const textW = (s: string, size = 11) => s.length * size * 0.56 + 2
type Box = { x: number; y: number; w: number; h: number }
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const segDist = (px: number, py: number, x0: number, y0: number, x1: number, y1: number) => {
  const dx = x1 - x0
  const dy = y1 - y0
  const L = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / L))
  return Math.hypot(px - x0 - t * dx, py - y0 - t * dy)
}

type Hover = { kind: 'sample'; i: number } | { kind: 'var'; j: number } | null

/**
 * PCA biplot: computes a principal component analysis of a samples × variables table and draws
 * the sample scores (coloured by group, with 95% normal-theory ellipses from each group's score
 * covariance), the variable loading arrows rescaled into the score space with collision-avoided
 * labels, equal-aspect axes titled with the variance each component explains, and a scree strip
 * (explained and cumulative variance) whose pair picker switches between PC1×PC2, PC1×PC3, PC2×PC3.
 *
 * Data: `rows[]` of objects with one numeric field per `variables[].key`, optional `groupKey` /
 * `labelKey`. Rows with a missing value are left out.
 *
 * Pointer, touch and keyboard: hover or tap a sample for its scores and its most distinctive
 * original values; hover an arrow (or its label) for the loadings and to highlight it. Focus the
 * chart: ←/→ step through samples in PC order, ↑/↓ through the variables, Esc clears.
 * Scale: comfortable to ~2,500 samples and ~30 variables (beyond that a regular subsample is drawn).
 */
export function PCABiplot({
  rows,
  variables,
  groupKey,
  groups,
  labelKey,
  scale = true,
  pcs: pcsProp,
  defaultPcs = [0, 1],
  onPcsChange,
  pairs: pairsProp,
  ellipses = true,
  ellipseLevel = 0.95,
  arrows = true,
  scree = true,
  height = 480,
  locale,
  ariaLabel,
  className,
}: PCABiplotProps) {
  const [ref, { width: W }] = useMeasure()
  const nf = sciFormat(locale)
  const uid = useId().replace(/:/g, '')
  const [pcsInner, setPcsInner] = useState<[number, number]>(defaultPcs)
  const pcs = pcsProp ?? pcsInner
  const setPcs = (v: [number, number]) => {
    if (!pcsProp) setPcsInner(v)
    onPcsChange?.(v)
  }
  const [hover, setHover] = useState<Hover>(null)

  const res = useMemo(() => pca(numRows(rows, variables), { scale }), [rows, variables, scale])
  const P = res.p
  const [ia, ib] = [Math.min(pcs[0], P - 1), Math.min(pcs[1], P - 1)]
  const pairs = (
    pairsProp ??
    ([
      [0, 1],
      [0, 2],
      [1, 2],
    ] as [number, number][])
  ).filter(([a, b]) => a < P && b < P)

  const gs = useMemo(() => {
    if (!groupKey) return [{ id: '_', label: 'Samples', color: SCI_COLORS[0] }]
    const ids = groups?.length ? groups.map((g) => g.id) : [...new Set(rows.map((r) => String(r[groupKey])))]
    return ids.map((id, i) => {
      const g = groups?.find((x) => x.id === id)
      return {
        id,
        label: g?.label ?? id,
        color: g?.color ?? SCI_COLORS[i % SCI_COLORS.length],
      }
    })
  }, [rows, groupKey, groups])
  const gOf = useMemo(() => res.used.map((i) => Math.max(0, groupKey ? gs.findIndex((g) => g.id === String(rows[i][groupKey])) : 0)), [res, rows, groupKey, gs])

  /* per-group ellipses in the chosen pair */
  const ells = useMemo(
    () =>
      gs.map((_, gi) => {
        const xs: number[] = []
        const ys: number[] = []
        res.scores.forEach((s, k) => {
          if (gOf[k] === gi) {
            xs.push(s[ia])
            ys.push(s[ib])
          }
        })
        return {
          n: xs.length,
          e: xs.length > 2 ? covarianceEllipse(xs, ys, ellipseLevel) : null,
          mx: xs.reduce((a, b) => a + b, 0) / (xs.length || 1),
          my: ys.reduce((a, b) => a + b, 0) / (ys.length || 1),
        }
      }),
    [gs, res, gOf, ia, ib, ellipseLevel],
  )

  /* drawn subset for huge inputs */
  const drawn = useMemo(() => {
    const n = res.n
    if (n <= MAX_MARKS) return res.scores.map((_, i) => i)
    const step = n / MAX_MARKS
    return Array.from({ length: MAX_MARKS }, (_, i) => Math.floor(i * step))
  }, [res])

  /* geometry */
  const rail = scree && W >= 640 ? RAIL : 0
  const x0 = PAD_L
  const xR = Math.max(x0 + 80, W - rail - (rail ? 28 : 14))
  const y0 = TOP
  const y1 = height - AXIS_H

  const geo = useMemo(() => {
    const sx = res.scores.map((s) => s[ia] ?? 0)
    const sy = res.scores.map((s) => s[ib] ?? 0)
    let xmin = Math.min(0, ...sx)
    let xmax = Math.max(0, ...sx)
    let ymin = Math.min(0, ...sy)
    let ymax = Math.max(0, ...sy)
    if (ellipses)
      for (const g of ells)
        if (g.e) {
          const { cx, cy, rx, ry, angle } = g.e
          const ex = Math.sqrt((rx * Math.cos(angle)) ** 2 + (ry * Math.sin(angle)) ** 2)
          const ey = Math.sqrt((rx * Math.sin(angle)) ** 2 + (ry * Math.cos(angle)) ** 2)
          xmin = Math.min(xmin, cx - ex)
          xmax = Math.max(xmax, cx + ex)
          ymin = Math.min(ymin, cy - ey)
          ymax = Math.max(ymax, cy + ey)
        }
    // arrows: loadings rescaled so the longest reaches ~85% of the score cloud's reach
    const L = res.loadings.map((l) => [l[ia] ?? 0, l[ib] ?? 0] as const)
    const longest = Math.max(1e-9, ...L.map(([a, b]) => Math.hypot(a, b)))
    const reach = Math.max(Math.max(-xmin, xmax), Math.max(-ymin, ymax))
    const k = (0.82 * reach) / longest
    const padX = (xmax - xmin) * 0.05 || 1
    const padY = (ymax - ymin) * 0.05 || 1
    return {
      xmin: xmin - padX,
      xmax: xmax + padX,
      ymin: ymin - padY,
      ymax: ymax + padY,
      L,
      k,
    }
  }, [res, ia, ib, ells, ellipses])

  // equal aspect: one score unit is the same length on both axes
  const u = Math.max(1e-6, Math.min((xR - x0) / (geo.xmax - geo.xmin), (y1 - y0) / (geo.ymax - geo.ymin)))
  const cxD = (geo.xmin + geo.xmax) / 2
  const cyD = (geo.ymin + geo.ymax) / 2
  const dx: [number, number] = [cxD - (xR - x0) / u / 2, cxD + (xR - x0) / u / 2]
  const dy: [number, number] = [cyD - (y1 - y0) / u / 2, cyD + (y1 - y0) / u / 2]
  const px = (v: number) => x0 + (v - dx[0]) * u
  const py = (v: number) => y1 - (v - dy[0]) * u
  const tickCount = Math.max(3, Math.floor((xR - x0) / 80))
  const xt = niceTicks(dx[0], dx[1], tickCount).filter((t) => t >= dx[0] && t <= dx[1])
  const yt = niceTicks(dy[0], dy[1], Math.max(3, Math.floor((y1 - y0) / 64))).filter((t) => t >= dy[0] && t <= dy[1])

  /* arrows + label placement */
  const arrowGeo = (() => {
    if (!arrows || W <= 0) return []
    const ox = px(0)
    const oy = py(0)
    const items = variables.map((v, j) => {
      const [a, b] = geo.L[j]
      const tx = px(a * geo.k)
      const ty = py(b * geo.k)
      const len = Math.hypot(tx - ox, ty - oy)
      return {
        j,
        v,
        tx,
        ty,
        len,
        ux: len ? (tx - ox) / len : 1,
        uy: len ? (ty - oy) / len : 0,
        text: v.short ?? v.label,
      }
    })
    const placed: Box[] = []
    const order = [...items].sort((p, q) => q.len - p.len)
    const out = new Map<
      number,
      {
        lx: number
        ly: number
        anchor: 'start' | 'middle' | 'end'
        leader: boolean
      }
    >()
    for (const it of order) {
      if (it.len < 12) continue
      const w = textW(it.text, 11)
      const h = 13
      let best: {
        box: Box
        lx: number
        ly: number
        anchor: 'start' | 'middle' | 'end'
        cost: number
        r: number
      } | null = null
      for (const r of [7, 14, 22, 32, 44]) {
        for (const t of [0, 9, -9, 18, -18]) {
          const cx = it.tx + it.ux * r - it.uy * t
          const cy = it.ty + it.uy * r + it.ux * t
          const anchor: 'start' | 'middle' | 'end' = it.ux > 0.35 ? 'start' : it.ux < -0.35 ? 'end' : 'middle'
          const bx = anchor === 'start' ? cx : anchor === 'end' ? cx - w : cx - w / 2
          const by = cy - h / 2 + (Math.abs(it.ux) <= 0.35 ? (it.uy > 0 ? h / 2 : -h / 2) : 0)
          const box = { x: bx - 2, y: by, w: w + 4, h }
          let cost = placed.reduce((s, p) => s + (overlap(box, p) ? 10 : 0), 0)
          if (box.x < x0 || box.x + box.w > xR + (rail ? 20 : 8) || box.y < y0 - 4 || box.y + box.h > y1) cost += 6
          cost += r / 30 + Math.abs(t) / 40
          if (!best || cost < best.cost)
            best = {
              box,
              lx: anchor === 'start' ? bx : anchor === 'end' ? bx + w : bx + w / 2,
              ly: by + h / 2,
              anchor,
              cost,
              r,
            }
        }
        if (best && best.cost < 2) break
      }
      if (best) {
        placed.push(best.box)
        out.set(it.j, {
          lx: best.lx,
          ly: best.ly,
          anchor: best.anchor,
          leader: best.r > 16,
        })
      }
    }
    return items.map((it) => ({
      ...it,
      lx: it.tx,
      ly: it.ty,
      anchor: 'middle' as const,
      leader: false,
      hidden: !out.has(it.j),
      ...out.get(it.j),
      w: textW(it.text, 11),
    }))
  })()

  const order = useMemo(() => [...drawn].sort((a, b) => res.scores[a][ia] - res.scores[b][ia]), [drawn, res, ia])
  const pointer = (mx: number, my: number) => {
    let best = -1
    let bd = Infinity
    for (const i of drawn) {
      const d = Math.hypot(px(res.scores[i][ia]) - mx, py(res.scores[i][ib]) - my)
      if (d < bd) {
        bd = d
        best = i
      }
    }
    if (best >= 0 && bd < 7) return setHover({ kind: 'sample', i: best })
    if (arrows) {
      const ox = px(0)
      const oy = py(0)
      let aj = -1
      let ad = 6
      for (const a of arrowGeo) {
        const d = segDist(mx, my, ox, oy, a.tx, a.ty)
        const lbx = a.anchor === 'start' ? a.lx : a.anchor === 'end' ? a.lx - a.w : a.lx - a.w / 2
        const inLabel = !a.hidden && mx >= lbx - 3 && mx <= lbx + a.w + 3 && Math.abs(my - a.ly) < 8
        if (inLabel) {
          aj = a.j
          ad = 0
        } else if (d < ad) {
          ad = d
          aj = a.j
        }
      }
      if (aj >= 0) return setHover({ kind: 'var', j: aj })
    }
    setHover(best >= 0 && bd < 20 ? { kind: 'sample', i: best } : null)
  }
  const handlers = usePlotPointer(pointer, () => setHover(null))

  const pcName = (k: number) => `PC${k + 1}`
  const pctOf = (k: number) => nf.fixed(res.explained[k] * 100, 1) + '%'
  const hs = hover?.kind === 'sample' ? hover.i : null
  const hv = hover?.kind === 'var' ? hover.j : null
  const label = ariaLabel ?? `PCA biplot of ${res.n} samples on ${res.p} ${scale ? 'standardised ' : ''}variables: ${pcName(ia)} explains ${pctOf(ia)} and ${pcName(ib)} ${pctOf(ib)} of the variance`

  /* readout content */
  const sampleTip = (() => {
    if (hs == null) return null
    const ri = res.used[hs]
    const g = gs[gOf[hs]]
    const z = variables.map((v, j) => {
      const raw = Number(rows[ri][v.key])
      return { v, raw, z: (raw - res.center[j]) / (sdOfCol(res, j) || 1) }
    })
    const top = [...z].sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, 3)
    const rowsOut: TipRow[] = [
      { label: `${pcName(ia)} score`, value: nf.fixed(res.scores[hs][ia], 2) },
      { label: `${pcName(ib)} score`, value: nf.fixed(res.scores[hs][ib], 2) },
      ...top.map((t) => ({
        label: t.v.short ?? t.v.label,
        value: (t.v.format ?? ((x: number) => nf.fixed(x, Math.abs(x) >= 100 ? 0 : 2)))(t.raw) + (t.v.unit ? ` ${t.v.unit}` : ''),
        sub: <span style={{ color: t.z >= 0 ? 'var(--green)' : 'var(--red)' }}>{(t.z >= 0 ? '+' : '−') + nf.fixed(Math.abs(t.z), 1)}σ</span>,
      })),
    ]
    return {
      x: px(res.scores[hs][ia]),
      y: py(res.scores[hs][ib]),
      title: labelKey ? String(rows[ri][labelKey]) : `Sample ${ri + 1}`,
      g,
      rows: rowsOut,
    }
  })()
  const varTip = (() => {
    if (hv == null) return null
    const a = arrowGeo.find((x) => x.j === hv)
    if (!a) return null
    const v = variables[hv]
    const fmt = v.format ?? ((x: number) => nf.fixed(x, Math.abs(x) >= 100 ? 0 : 2))
    const sdRaw = sdOfCol(res, hv)
    const rowsOut: TipRow[] = [
      {
        label: `Weight on ${pcName(ia)}`,
        value: nf.fixed(res.rotation[hv][ia], 3),
      },
      {
        label: `Weight on ${pcName(ib)}`,
        value: nf.fixed(res.rotation[hv][ib], 3),
      },
      ...(scale
        ? [
            {
              label: `r with ${pcName(ia)}`,
              value: nf.fixed(res.loadings[hv][ia], 2),
            },
            {
              label: `r with ${pcName(ib)}`,
              value: nf.fixed(res.loadings[hv][ib], 2),
            },
          ]
        : []),
      {
        label: `Share of ${pcName(ia)}`,
        value: nf.fixed(res.rotation[hv][ia] ** 2 * 100, 1) + '%',
      },
    ]
    const left = a.anchor === 'start' ? a.lx : a.anchor === 'end' ? a.lx - a.w : a.lx - a.w / 2
    const right = left + a.w
    const lim = rail ? W - rail : W
    const side: 'left' | 'right' = a.ux >= 0 ? (right + 230 < lim ? 'right' : 'left') : left - 230 > 0 ? 'left' : 'right'
    const above = a.ly > (y0 + y1) / 2
    return {
      x: side === 'right' ? right + 2 : right + 4,
      y: side === 'right' ? a.ly : above ? a.ly - 10 : a.ly + 10,
      anchor: (above ? 'bottom' : 'top') as 'bottom' | 'top',
      side,
      title: v.label,
      rows: rowsOut,
      foot: `Mean ${fmt(res.center[hv])}${v.unit ? ' ' + v.unit : ''} · SD ${fmt(sdRaw)}`,
    }
  })()

  /* scree geometry */
  const sK = Math.min(P, 8)
  const sX = W - rail + 4
  const sW = rail - 8
  const sTop = TOP + 22
  const sH = 84
  const sy = (f: number) => sTop + sH - f * sH
  const bw = sW / sK
  const kaiser = scale ? 1 / P : null

  const legendTop = sTop + sH + 104

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      role="group"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          if (!arrows || !variables.length) return
          e.preventDefault()
          const cur = hv
          const n = variables.length
          setHover({
            kind: 'var',
            j: cur == null ? (e.key === 'ArrowDown' ? 0 : n - 1) : (cur + (e.key === 'ArrowDown' ? 1 : n - 1)) % n,
          })
          return
        }
        const cur = hs != null ? order.indexOf(hs) : null
        const n = stepKey(e, order.length, cur, {
          next: ['ArrowRight'],
          prev: ['ArrowLeft'],
        })
        if (n === undefined) {
          if (e.key === 'Escape' && hover) {
            e.preventDefault()
            setHover(null)
          }
          return
        }
        e.preventDefault()
        setHover(n == null ? null : { kind: 'sample', i: order[n] })
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg width={W} height={height} {...handlers} className="block overflow-visible" role="img" aria-label={label}>
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0} y={y0} width={xR - x0} height={y1 - y0} />
            </clipPath>
            <marker id={`${uid}-head`} viewBox="0 0 10 10" refX={8.5} refY={5} markerWidth={7} markerHeight={7} orient="auto-start-reverse" markerUnits="userSpaceOnUse">
              <path d="M0,1L9,5L0,9Z" fill="context-stroke" />
            </marker>
          </defs>

          <AxisY ticks={yt} scale={py} x={x0} y0={y0} y1={y1} grid={[x0, xR]} format={(v) => nf.tick(v, yt[1] - yt[0])} title={`${pcName(ib)} (${pctOf(ib)})`} />
          <AxisX ticks={xt} scale={px} y={y1} x0={x0} x1={xR} grid={[y0, y1]} format={(v) => nf.tick(v, xt[1] - xt[0])} title={`${pcName(ia)} (${pctOf(ia)})`} />
          {/* origin cross */}
          <g pointerEvents="none" stroke="var(--fg-4)" strokeWidth={1} opacity={0.7}>
            <line x1={x0} x2={xR} y1={py(0)} y2={py(0)} />
            <line x1={px(0)} x2={px(0)} y1={y0} y2={y1} />
          </g>

          <g clipPath={`url(#${uid}-clip)`}>
            {ellipses &&
              ells.map((g, gi) =>
                g.e ? (
                  <path
                    key={`${gi}-${ia}-${ib}`}
                    className="anim-fade"
                    d={ellipsePath(g.e, px, py)}
                    fill={`color-mix(in oklab, ${gs[gi].color} 8%, transparent)`}
                    stroke={gs[gi].color}
                    strokeOpacity={hs != null && gOf[hs] !== gi ? 0.3 : 0.75}
                    strokeWidth={1.25}
                    pointerEvents="none"
                  />
                ) : null,
              )}

            {order.map((i) => {
              const gi = gOf[i]
              const on = hs === i
              const dim = (hs != null && !on) || hv != null
              return (
                <circle
                  key={i}
                  cx={px(res.scores[i][ia])}
                  cy={py(res.scores[i][ib])}
                  r={on ? 5.2 : 3.4}
                  fill={gs[gi].color}
                  fillOpacity={dim ? 0.38 : 0.8}
                  stroke="var(--surface)"
                  strokeWidth={on ? 2 : 0.8}
                  style={{ transition: 'r 120ms, fill-opacity 160ms' }}
                />
              )
            })}

            {/* group centroids */}
            {gs.length > 1 &&
              ells.map((g, gi) =>
                g.n ? (
                  <g key={gi} transform={`translate(${px(g.mx)},${py(g.my)})`} pointerEvents="none">
                    <circle r={6.5} fill="var(--surface)" stroke={gs[gi].color} strokeWidth={1.75} />
                    <path d="M-3,0H3M0,-3V3" stroke={gs[gi].color} strokeWidth={1.6} strokeLinecap="round" />
                  </g>
                ) : null,
              )}
          </g>

          {/* loading arrows */}
          {arrows && (
            <g>
              {arrowGeo.map((a) => {
                const on = hv === a.j
                const dim = hv != null && !on
                const col = on ? 'var(--fg)' : 'var(--fg-2)'
                return (
                  <g key={a.j} opacity={dim ? 0.28 : hs != null ? 0.55 : 1} style={{ transition: 'opacity 160ms' }}>
                    <line x1={px(0)} y1={py(0)} x2={a.tx} y2={a.ty} stroke="var(--surface)" strokeWidth={on ? 5 : 4} strokeOpacity={0.7} />
                    <line x1={px(0)} y1={py(0)} x2={a.tx} y2={a.ty} stroke={col} strokeWidth={on ? 2 : 1.3} markerEnd={`url(#${uid}-head)`} />
                    {a.leader && (
                      <line
                        x1={a.tx + a.ux * 4}
                        y1={a.ty + a.uy * 4}
                        x2={a.lx - (a.anchor === 'start' ? 2 : a.anchor === 'end' ? -2 : 0)}
                        y2={a.ly}
                        stroke="var(--fg-4)"
                        strokeWidth={0.75}
                        strokeDasharray="1 2"
                      />
                    )}
                    {!a.hidden && (
                      <text
                        x={a.lx}
                        y={a.ly}
                        dy="0.35em"
                        textAnchor={a.anchor}
                        className={cn('text-[11px]', on ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}
                        stroke="var(--surface)"
                        strokeWidth={3}
                        strokeLinejoin="round"
                        paintOrder="stroke"
                      >
                        {a.text}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          )}

          {sampleTip && <circle cx={sampleTip.x} cy={sampleTip.y} r={10} fill="none" stroke={sampleTip.g.color} strokeOpacity={0.55} pointerEvents="none" />}

          {/* scree strip + legend rail */}
          {rail > 0 && (
            <g>
              <line x1={sX - 12} x2={sX - 12} y1={TOP - 8} y2={y1} stroke="var(--border)" />
              <text x={sX} y={TOP} className="fill-fg-2 text-[11px] font-semibold">
                Variance explained
              </text>
              <text x={sX + sW} y={TOP} textAnchor="end" className="num fill-fg-3 text-[10.5px]">
                {scale ? 'correlation' : 'covariance'}
              </text>
              {[0, 0.5, 1].map((f) => (
                <line key={f} x1={sX} x2={sX + sW} y1={sy(f)} y2={sy(f)} stroke="var(--border)" strokeDasharray={f ? '2 4' : undefined} />
              ))}
              {kaiser != null && (
                <g>
                  <line x1={sX} x2={sX + sW} y1={sy(kaiser)} y2={sy(kaiser)} stroke="var(--fg-4)" strokeDasharray="4 3" />
                  <text x={sX + sW} y={sy(kaiser) - 3} textAnchor="end" className="fill-fg-3 text-[9.5px]">
                    λ = 1
                  </text>
                </g>
              )}
              {Array.from({ length: sK }, (_, k) => {
                const sel = k === ia || k === ib
                const h = res.explained[k] * sH
                return (
                  <g key={k}>
                    <rect
                      x={sX + k * bw + 2}
                      y={sTop + sH - h}
                      width={bw - 4}
                      height={Math.max(0.5, h)}
                      rx={2}
                      fill={sel ? 'var(--accent)' : 'color-mix(in oklab, var(--fg-3) 38%, transparent)'}
                      className="anim-grow-y"
                    />
                    <text x={sX + k * bw + bw / 2} y={sTop + sH + 12} textAnchor="middle" className={cn('num text-[10px]', sel ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                      {k + 1}
                    </text>
                  </g>
                )
              })}
              <path
                d={'M' + Array.from({ length: sK }, (_, k) => `${(sX + k * bw + bw / 2).toFixed(1)},${sy(res.cumulative[k]).toFixed(1)}`).join('L')}
                fill="none"
                stroke="var(--fg-2)"
                strokeWidth={1.3}
              />
              {Array.from({ length: sK }, (_, k) => (
                <circle key={k} cx={sX + k * bw + bw / 2} cy={sy(res.cumulative[k])} r={2.2} fill="var(--surface)" stroke="var(--fg-2)" strokeWidth={1.2} />
              ))}
              {/* value labels for the selected components */}
              {[ia, ib]
                .filter((k, i, a) => a.indexOf(k) === i && k < sK)
                .map((k) => (
                  <text key={k} x={sX + k * bw + bw / 2} y={sTop + sH - res.explained[k] * sH - 4} textAnchor="middle" className="num fill-fg text-[9.5px] font-semibold">
                    {nf.fixed(res.explained[k] * 100, 0)}
                  </text>
                ))}
              <text x={sX} y={sTop + sH + 28} className="fill-fg-3 text-[10.5px]">
                Component · bars % · line cumulative
              </text>
              <text x={sX} y={sTop + sH + 44} className="num fill-fg-2 text-[11px]">
                {pcName(ia)} + {pcName(ib)} = {nf.fixed((res.explained[ia] + res.explained[ib]) * 100, 1)}% of variance
              </text>

              {/* legend */}
              <text x={sX} y={legendTop} className="fill-fg-2 text-[11px] font-semibold">
                {gs.length > 1 ? 'Groups' : 'Samples'}
              </text>
              {gs.map((g, gi) => (
                <g key={g.id} transform={`translate(${sX},${legendTop + 18 + gi * 19})`}>
                  <circle cx={4} cy={-3.5} r={4} fill={g.color} fillOpacity={0.85} />
                  <text x={14} y={0} className="fill-fg-2 text-[11.5px]">
                    {g.label}
                  </text>
                  <text x={sW} y={0} textAnchor="end" className="num fill-fg-3 text-[11px]">
                    {nf.int(ells[gi].n)}
                  </text>
                </g>
              ))}
              <g transform={`translate(${sX},${legendTop + 18 + gs.length * 19 + 8})`} className="text-[10.5px]">
                {ellipses && (
                  <g>
                    <ellipse cx={7} cy={-4} rx={7} ry={4.5} fill="color-mix(in oklab, var(--fg-3) 12%, transparent)" stroke="var(--fg-3)" strokeWidth={1} />
                    <text x={20} y={0} className="fill-fg-3">
                      {Math.round(ellipseLevel * 100)}% normal ellipse (χ², 2 df)
                    </text>
                  </g>
                )}
                {arrows && (
                  <g transform={`translate(0,${ellipses ? 18 : 0})`}>
                    <line x1={0} x2={13} y1={-4} y2={-4} stroke="var(--fg-2)" strokeWidth={1.3} markerEnd={`url(#${uid}-head)`} />
                    <text x={20} y={0} className="fill-fg-3">
                      Loadings × {nf.fixed(geo.k, geo.k >= 10 ? 0 : geo.k >= 1 ? 1 : 2)}
                      {arrowGeo.some((a) => a.hidden) ? ` · ${arrowGeo.filter((a) => a.hidden).length} unlabelled` : ''}
                    </text>
                  </g>
                )}
              </g>
            </g>
          )}
        </svg>
      )}

      {/* pair picker */}
      {W > 0 && pairs.length > 1 && (
        <div
          role="tablist"
          aria-label="Components on the axes"
          className="absolute inline-flex items-center gap-0.5 rounded-[9px] border border-border bg-surface-2 p-0.5"
          style={rail ? { left: sX - 2, top: sTop + sH + 52 } : { right: 8, top: 0 }}
        >
          {pairs.map(([a, b]) => {
            const on = a === ia && b === ib
            return (
              <button
                key={`${a}-${b}`}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setPcs([a, b])}
                className={cn(
                  'num inline-flex h-[22px] items-center rounded-[7px] px-1.5 text-[11px] font-medium transition-all',
                  on ? 'bg-surface text-fg shadow-[0_1px_2px_rgba(0,0,0,.08)] ring-1 ring-border' : 'text-fg-3 hover:text-fg-2',
                )}
              >
                {a + 1} × {b + 1}
              </button>
            )
          })}
        </div>
      )}

      {W > 0 && sampleTip && (
        <SciTip
          x={sampleTip.x}
          y={sampleTip.y}
          W={rail ? W - rail : W}
          width={220}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: sampleTip.g.color }} />
              {sampleTip.title}
            </span>
          }
          subtitle={gs.length > 1 ? sampleTip.g.label : undefined}
          rows={sampleTip.rows}
          foot="Most distinctive original values, in SD from the mean"
        />
      )}
      {W > 0 && varTip && (
        <SciTip
          x={varTip.x}
          y={varTip.y}
          W={rail ? W - rail : W}
          width={210}
          side={varTip.side}
          anchor={varTip.side === 'left' ? varTip.anchor : 'middle'}
          title={varTip.title}
          subtitle={`${pcName(ia)} × ${pcName(ib)}`}
          rows={varTip.rows}
          foot={varTip.foot}
        />
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'sample', label: 'Sample' },
          ...(groupKey ? [{ key: 'group', label: 'Group' }] : []),
          ...Array.from({ length: Math.min(3, P) }, (_, k) => ({
            key: `PC${k + 1}`,
            label: `PC${k + 1} (${pctOf(k)})`,
            format: (v: unknown) => nf.fixed(v as number, 2),
          })),
        ]}
        rows={pcaBiplotToRows(rows, variables, { scale, groupKey, labelKey })}
      />
    </figure>
  )
}

/** Sample SD of an original column (from the scaled data when the PCA was scaled). */
function sdOfCol(res: PCAResult, j: number) {
  if (res.scale[j] !== 1) return res.scale[j]
  // unscaled: recover the column variance from the scores (Σ_k rotation²·λ)
  let v = 0
  for (let k = 0; k < res.p; k++) v += res.rotation[j][k] ** 2 * res.eigenvalues[k]
  return Math.sqrt(v)
}
