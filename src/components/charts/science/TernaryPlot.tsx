import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { FOCUS_RING, SCI_COLORS, SciTip, sciFormat, stepKey, usePlotPointer, type TipRow } from './parts'
import { quantile, rampCss } from './util'

/* ------------------------------------------------------------------ */
/*  Geometry                                                          */
/* ------------------------------------------------------------------ */

const H = Math.sqrt(3) / 2

/**
 * Composition (a, b, c) → Cartesian position in the unit equilateral triangle with
 * A = (0, 0) bottom-left, B = (1, 0) bottom-right and C = (½, √3⁄2) at the top.
 * Parts may use any closure (fractions, percentages, mg/kg); they are normalised first.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function ternaryToXY(a: number, b: number, c: number): [number, number] {
  const s = a + b + c || 1
  return [(b + c / 2) / s, (H * c) / s]
}

/** Inverse of `ternaryToXY`: a position in the unit triangle → fractions [a, b, c] summing to 1. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function xyToTernary(x: number, y: number): [number, number, number] {
  const c = y / H
  const b = x - c / 2
  return [1 - b - c, b, c]
}

/** Even–odd ray-casting test (Shimrat 1962 / Franklin's PNPOLY). Points exactly on an edge may go either way. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function pointInPolygon([x, y]: readonly [number, number], poly: readonly (readonly [number, number])[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export interface TernaryRegion {
  name: string
  /** Vertices as compositions [a, b, c] in the axes' order (any closure, e.g. percent). */
  points: [number, number, number][]
  /** Label text drawn in the region (default `name`); `\n` breaks lines. */
  label?: string
  /** Where to put the label, as a composition (default: the polygon's centroid). */
  labelAt?: [number, number, number]
  /** Label rotation in degrees (screen, clockwise). */
  labelAngle?: number
  color?: string
}

/** The region containing a composition, or null. Boundary points take a tiny inward nudge toward the centre. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function classifyTernary(a: number, b: number, c: number, regions: TernaryRegion[]) {
  const [x, y] = ternaryToXY(a, b, c)
  const tries: [number, number][] = [
    [x, y],
    [x + (0.5 - x) * 1e-7, y + (H / 3 - y) * 1e-7],
  ]
  for (const p of tries)
    for (const r of regions)
      if (
        pointInPolygon(
          p,
          r.points.map(([pa, pb, pc]) => ternaryToXY(pa, pb, pc)),
        )
      )
        return r
  return null
}

/**
 * The USDA soil texture triangle (Soil Survey Manual, USDA Handbook 18, ch. 3): twelve classes as
 * polygons in (sand, silt, clay) percent, the order the axes are drawn (sand bottom-left,
 * silt bottom-right, clay at the top). The classes tile the triangle exactly.
 */
// oxlint-disable-next-line react/only-export-components -- public constant exported with its chart
export const USDA_SOIL_CLASSES: TernaryRegion[] = [
  {
    name: 'Sand',
    points: [
      [100, 0, 0],
      [85, 15, 0],
      [90, 0, 10],
    ],
    labelAt: [91.5, 5.5, 3],
  },
  {
    name: 'Loamy sand',
    points: [
      [85, 15, 0],
      [70, 30, 0],
      [85, 0, 15],
      [90, 0, 10],
    ],
    labelAt: [81, 14, 5],
    labelAngle: 31,
    label: 'Loamy sand',
  },
  {
    name: 'Sandy loam',
    points: [
      [85, 0, 15],
      [70, 30, 0],
      [50, 50, 0],
      [43, 50, 7],
      [52, 41, 7],
      [52, 28, 20],
      [80, 0, 20],
    ],
    labelAt: [63, 27, 10],
    label: 'Sandy\nloam',
  },
  {
    name: 'Loam',
    points: [
      [43, 50, 7],
      [52, 41, 7],
      [52, 28, 20],
      [45, 28, 27],
      [23, 50, 27],
    ],
    labelAt: [41, 40, 19],
  },
  {
    name: 'Silt loam',
    points: [
      [50, 50, 0],
      [20, 80, 0],
      [8, 80, 12],
      [0, 88, 12],
      [0, 73, 27],
      [23, 50, 27],
      [43, 50, 7],
    ],
    labelAt: [22, 64, 14],
    label: 'Silt loam',
  },
  {
    name: 'Silt',
    points: [
      [20, 80, 0],
      [0, 100, 0],
      [0, 88, 12],
      [8, 80, 12],
    ],
    labelAt: [7, 88, 5],
  },
  {
    name: 'Sandy clay loam',
    points: [
      [80, 0, 20],
      [52, 28, 20],
      [45, 28, 27],
      [45, 20, 35],
      [65, 0, 35],
    ],
    labelAt: [59.5, 13, 27.5],
    label: 'Sandy clay\nloam',
  },
  {
    name: 'Clay loam',
    points: [
      [45, 28, 27],
      [20, 53, 27],
      [20, 40, 40],
      [45, 15, 40],
    ],
    labelAt: [32.5, 34, 33.5],
    label: 'Clay loam',
  },
  {
    name: 'Silty clay loam',
    points: [
      [20, 53, 27],
      [0, 73, 27],
      [0, 60, 40],
      [20, 40, 40],
    ],
    labelAt: [9.5, 57, 33.5],
    label: 'Silty clay\nloam',
  },
  {
    name: 'Sandy clay',
    points: [
      [65, 0, 35],
      [45, 20, 35],
      [45, 0, 55],
    ],
    labelAt: [51, 8, 41],
    label: 'Sandy\nclay',
  },
  {
    name: 'Silty clay',
    points: [
      [20, 40, 40],
      [0, 60, 40],
      [0, 40, 60],
    ],
    labelAt: [7, 46, 47],
    label: 'Silty\nclay',
  },
  {
    name: 'Clay',
    points: [
      [45, 15, 40],
      [20, 40, 40],
      [0, 40, 60],
      [0, 0, 100],
      [45, 0, 55],
    ],
    labelAt: [25, 22, 53],
  },
]

/* ------------------------------------------------------------------ */
/*  Density on the simplex                                            */
/* ------------------------------------------------------------------ */

/**
 * Gaussian kernel density of compositions in the triangle's (isometric) Cartesian plane, with a
 * product kernel and Scott's-rule bandwidths (σ · n^(−1/6) per axis). Returns a function of (x, y).
 * Distances in this plane are proportional to the Euclidean distance between compositions.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function ternaryKDE(xy: [number, number][], bandwidth?: number) {
  const n = xy.length
  const sdOf = (k: 0 | 1) => {
    const m = xy.reduce((s, p) => s + p[k], 0) / n
    return Math.sqrt(xy.reduce((s, p) => s + (p[k] - m) ** 2, 0) / Math.max(1, n - 1))
  }
  const f = Math.pow(n, -1 / 6)
  const hx = bandwidth ?? Math.max(0.01, sdOf(0) * f)
  const hy = bandwidth ?? Math.max(0.01, sdOf(1) * f)
  const norm = 1 / (n * 2 * Math.PI * hx * hy)
  return (x: number, y: number) => {
    let s = 0
    for (const [px, py] of xy) {
      const u = (x - px) / hx
      const v = (y - py) / hy
      const q = u * u + v * v
      if (q < 25) s += Math.exp(-0.5 * q)
    }
    return s * norm
  }
}

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

export interface TernaryAxis {
  label: string
  /** Name in the readout (default `label`). */
  short?: string
}

export interface TernaryPoint {
  /** The three parts in axis order (any closure). */
  a: number
  b: number
  c: number
  group?: string
  /** A fourth variable, for `colorBy="value"`. */
  value?: number
  label?: string
}

export interface TernaryGroup {
  id: string
  label: string
  color?: string
}

export interface TernaryPlotProps {
  points: TernaryPoint[]
  /** [bottom-left, bottom-right, top] vertex components. */
  axes: [TernaryAxis, TernaryAxis, TernaryAxis]
  groups?: TernaryGroup[]
  /** Named classification polygons, e.g. `USDA_SOIL_CLASSES`. */
  regions?: TernaryRegion[]
  /** Draw the region polygons and labels (classification still shows in the readout). */
  showRegions?: boolean
  /** Shade highest-density regions of a kernel density on the simplex. */
  density?: boolean
  /** Probability mass of each density band. Default [0.95, 0.8, 0.5]. */
  densityLevels?: number[]
  /** Point colour: by group, or by the fourth variable on the collection ramp. */
  colorBy?: 'group' | 'value'
  valueLabel?: string
  formatValue?: (v: number) => string
  /** Grid spacing in percent (default 10). */
  gridStep?: number
  height?: number
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description of the compositions. */
  ariaLabel?: string
  className?: string
}

const pct = (v: number, sum: number) => (100 * v) / (sum || 1)

/** One row per point: name, group, the three parts in percent, the fourth value and the region (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function ternaryPlotToRows(
  points: TernaryPoint[],
  {
    axes,
    regions,
    groups,
  }: {
    axes: [TernaryAxis, TernaryAxis, TernaryAxis]
    regions?: TernaryRegion[]
    groups?: TernaryGroup[]
  },
) {
  return points.map((p, i) => {
    const s = p.a + p.b + p.c
    const out: Record<string, string | number> = { point: p.label ?? i + 1 }
    if (p.group != null) out.group = groups?.find((g) => g.id === p.group)?.label ?? p.group
    out[axes[0].label] = +pct(p.a, s).toFixed(2)
    out[axes[1].label] = +pct(p.b, s).toFixed(2)
    out[axes[2].label] = +pct(p.c, s).toFixed(2)
    if (p.value != null) out.value = p.value
    if (regions) out.region = classifyTernary(p.a, p.b, p.c, regions)?.name ?? ''
    return out
  })
}

const M_SIDE = 58
const M_TOP = 26
const M_BOT = 62
const ROT = [0, 60, -60] // label rotation along the edge each axis is read on: bottom, right, left

/**
 * Ternary diagram: three-part compositions on an equilateral triangle with a proper ternary grid
 * (lines every 10% in the three directions, ticks and labels angled along each edge, axis titles
 * with arrows pointing the way each part increases), optional named classification regions (the
 * USDA soil texture triangle ships as `USDA_SOIL_CLASSES`), points coloured by group or by a fourth
 * variable, and optional highest-density shading from a kernel density on the simplex.
 *
 * Axes: component `a` sits at the bottom-left vertex and is read on the bottom edge, `b` at the
 * bottom-right read on the right edge, `c` at the top read on the left edge (the USDA convention
 * for sand, silt, clay). Data: `points[]` of `{ a, b, c, group?, value?, label? }`, any closure.
 *
 * Pointer, touch and keyboard: hover or tap a point for its three percentages, region and value,
 * with reading guides to each axis; anywhere else in the triangle reads the composition under the
 * cursor. Focus the chart and use ←/→ to step through the points, Esc to clear.
 * Scale: comfortable to ~2,500 points.
 */
export function TernaryPlot({
  points,
  axes,
  groups,
  regions,
  showRegions = true,
  density = false,
  densityLevels = [0.95, 0.8, 0.5],
  colorBy = 'group',
  valueLabel = 'Value',
  formatValue,
  gridStep = 10,
  height = 480,
  locale,
  ariaLabel,
  className,
}: TernaryPlotProps) {
  const [ref, { width: W }] = useMeasure()
  const { theme } = useTheme()
  const nf = sciFormat(locale)
  const uid = useId().replace(/:/g, '')
  const fv = formatValue ?? ((v: number) => nf.fixed(v, 2))
  const [hover, setHover] = useState<number | null>(null)
  const [cursor, setCursor] = useState<[number, number] | null>(null)

  const gs = useMemo(() => {
    const ids = groups?.length ? groups.map((g) => g.id) : [...new Set(points.map((p) => p.group ?? '_'))]
    return ids.map((id, i) => {
      const g = groups?.find((x) => x.id === id)
      return {
        id,
        label: g?.label ?? (id === '_' ? 'Samples' : id),
        color: g?.color ?? SCI_COLORS[i % SCI_COLORS.length],
      }
    })
  }, [points, groups])
  const gIdx = (p: TernaryPoint) =>
    Math.max(
      0,
      gs.findIndex((g) => g.id === (p.group ?? '_')),
    )

  /* unit coordinates, classes */
  const data = useMemo(
    () =>
      points.map((p) => {
        const s = p.a + p.b + p.c
        return {
          xy: ternaryToXY(p.a, p.b, p.c),
          f: [p.a / s, p.b / s, p.c / s] as const,
          region: regions ? classifyTernary(p.a, p.b, p.c, regions) : null,
        }
      }),
    [points, regions],
  )
  const vr = useMemo(() => {
    const vs = points.map((p) => p.value).filter((v): v is number => v != null && Number.isFinite(v))
    return vs.length ? ([Math.min(...vs), Math.max(...vs)] as const) : null
  }, [points])

  /* geometry: side length L, A at (ax, base) */
  const L = Math.max(80, Math.min(W - 2 * M_SIDE, (height - M_TOP - M_BOT) / H))
  const ax = (W - L) / 2
  const base = M_TOP + L * H + (height - M_TOP - M_BOT - L * H) / 2
  const X = (x: number) => ax + x * L
  const Y = (y: number) => base - y * L
  const P = (a: number, b: number, c: number) => {
    const [x, y] = ternaryToXY(a, b, c)
    return [X(x), Y(y)] as const
  }
  const polyD = (pts: [number, number, number][]) =>
    'M' +
    pts
      .map(([a, b, c]) =>
        P(a, b, c)
          .map((v) => v.toFixed(1))
          .join(','),
      )
      .join('L') +
    'Z'

  /* density bands by marching triangles on a barycentric lattice */
  const bands = useMemo(() => {
    if (!density || points.length < 5) return null
    const kde = ternaryKDE(data.map((d) => d.xy as [number, number]))
    const atPts = data.map((d) => kde(d.xy[0], d.xy[1])).sort((p, q) => p - q)
    const levels = [...densityLevels].sort((p, q) => q - p).map((m) => ({ mass: m, t: quantile(atPts, 1 - m) }))
    const N = 64
    const vtx: number[][] = []
    for (let i = 0; i <= N; i++) {
      vtx.push([])
      for (let j = 0; i + j <= N; j++) {
        const [x, y] = ternaryToXY(N - i - j, i, j)
        vtx[i].push(kde(x, y))
      }
    }
    const tri: [number, number][][] = []
    for (let i = 0; i < N; i++)
      for (let j = 0; i + j < N; j++) {
        tri.push([
          [i, j],
          [i + 1, j],
          [i, j + 1],
        ])
        if (i + j < N - 1)
          tri.push([
            [i + 1, j],
            [i + 1, j + 1],
            [i, j + 1],
          ])
      }
    const xyOf = (i: number, j: number) => ternaryToXY(N - i - j, i, j)
    return levels.map(({ mass, t }) => {
      let fill = ''
      let line = ''
      for (const T of tri) {
        const v = T.map(([i, j]) => vtx[i][j] - t)
        const q = T.map(([i, j]) => xyOf(i, j))
        if (v.every((d) => d < 0)) continue
        const poly: [number, number][] = []
        const cross: [number, number][] = []
        for (let k = 0; k < 3; k++) {
          const k2 = (k + 1) % 3
          if (v[k] >= 0) poly.push(q[k])
          if (v[k] >= 0 !== v[k2] >= 0) {
            const s = v[k] / (v[k] - v[k2])
            const pt: [number, number] = [q[k][0] + s * (q[k2][0] - q[k][0]), q[k][1] + s * (q[k2][1] - q[k][1])]
            poly.push(pt)
            cross.push(pt)
          }
        }
        fill += 'M' + poly.map(([x, y]) => `${(ax + x * L).toFixed(1)},${(base - y * L).toFixed(1)}`).join('L') + 'Z'
        if (cross.length === 2) line += `M${(ax + cross[0][0] * L).toFixed(1)},${(base - cross[0][1] * L).toFixed(1)}L${(ax + cross[1][0] * L).toFixed(1)},${(base - cross[1][1] * L).toFixed(1)}`
      }
      return { mass, fill, line }
    })
  }, [density, data, densityLevels, points.length, ax, base, L])

  /* grid lines and ticks */
  const steps: number[] = []
  for (let v = gridStep; v < 100 - 1e-9; v += gridStep) steps.push(+v.toFixed(6))
  // for axis k: [point on the edge the axis is read on, point on the other edge]
  const ends = (k: number, v: number): [[number, number, number], [number, number, number]] => {
    const w = 100 - v
    if (k === 0)
      return [
        [v, w, 0],
        [v, 0, w],
      ] // a: read on bottom (c = 0)
    if (k === 1)
      return [
        [0, v, w],
        [w, v, 0],
      ] // b: read on right (a = 0)
    return [
      [w, 0, v],
      [0, w, v],
    ] // c: read on left (b = 0)
  }

  const hp = hover != null && hover < points.length ? hover : null
  const pointer = usePlotPointer(
    (mx, my) => {
      let best = -1
      let bd = 16 * 16
      data.forEach((d, i) => {
        const dd = (X(d.xy[0]) - mx) ** 2 + (Y(d.xy[1]) - my) ** 2
        if (dd < bd) {
          bd = dd
          best = i
        }
      })
      if (best >= 0) {
        setHover(best)
        setCursor(null)
        return
      }
      setHover(null)
      const t = xyToTernary((mx - ax) / L, (base - my) / L)
      setCursor(t.every((v) => v >= -0.002) ? [mx, my] : null)
    },
    () => {
      setHover(null)
      setCursor(null)
    },
  )

  const order = useMemo(() => data.map((_, i) => i).sort((i, j) => data[i].xy[0] - data[j].xy[0] || data[i].xy[1] - data[j].xy[1]), [data])
  const colorOf = (i: number) => {
    const p = points[i]
    if (colorBy === 'value' && vr && p.value != null) return rampCss(theme, (p.value - vr[0]) / (vr[1] - vr[0] || 1))
    return gs[gIdx(p)].color
  }

  /* readouts */
  const short = (k: number) => axes[k].short ?? axes[k].label.replace(/\s*\(.*\)$/, '')
  const fp = (v: number) => nf.fixed(v * 100, 1) + '%'
  const readF = hp != null ? data[hp].f : cursor ? xyToTernary((cursor[0] - ax) / L, (base - cursor[1]) / L).map((v) => Math.max(0, v)) : null
  const readRegion = hp != null ? data[hp].region : cursor && regions && readF ? classifyTernary(readF[0], readF[1], readF[2], regions) : null
  const anchor = hp != null ? ([X(data[hp].xy[0]), Y(data[hp].xy[1])] as const) : cursor

  /* class counts (top-right) */
  const counts = useMemo(() => {
    if (!regions) return []
    const m = new Map<string, number>()
    for (const d of data) if (d.region) m.set(d.region.name, (m.get(d.region.name) ?? 0) + 1)
    return [...m.entries()].sort((p, q) => q[1] - p[1]).slice(0, 5)
  }, [data, regions])

  const label =
    ariaLabel ??
    `Ternary diagram of ${points.length} compositions of ${axes.map((a) => short(axes.indexOf(a))).join(', ')}${counts.length ? `; most common class ${counts[0][0]} (${counts[0][1]})` : ''}`
  const narrow = W < 420

  const tipRows: TipRow[] = readF
    ? [
        { label: short(0), value: fp(readF[0]) },
        { label: short(1), value: fp(readF[1]) },
        { label: short(2), value: fp(readF[2]) },
        ...(hp != null && points[hp].value != null ? [{ label: valueLabel, value: fv(points[hp].value!) }] : []),
      ]
    : []

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      role="group"
      tabIndex={0}
      onKeyDown={(e) => {
        const cur = hp != null ? order.indexOf(hp) : null
        const n = stepKey(e, order.length, cur)
        if (n === undefined) return
        e.preventDefault()
        setCursor(null)
        setHover(n == null ? null : order[n])
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible" role="img" aria-label={label}>
          <defs>
            <clipPath id={`${uid}-tri`}>
              <path
                d={polyD([
                  [100, 0, 0],
                  [0, 100, 0],
                  [0, 0, 100],
                ])}
              />
            </clipPath>
          </defs>

          {/* plate */}
          <path
            d={polyD([
              [100, 0, 0],
              [0, 100, 0],
              [0, 0, 100],
            ])}
            fill="color-mix(in oklab, var(--surface-2) 55%, transparent)"
          />

          {/* density bands */}
          {bands && (
            <g clipPath={`url(#${uid}-tri)`} pointerEvents="none" className="anim-fade">
              {bands.map((b, i) => (
                <path key={b.mass} d={b.fill} fill="var(--accent)" fillOpacity={0.09 + i * 0.03} />
              ))}
              {bands.map((b, i) => (
                <path key={`l${b.mass}`} d={b.line} fill="none" stroke="var(--accent)" strokeOpacity={0.45 + i * 0.2} strokeWidth={i === bands.length - 1 ? 1.4 : 1} strokeLinecap="round" />
              ))}
            </g>
          )}

          {/* grid */}
          <g pointerEvents="none">
            {[0, 1, 2].flatMap((k) =>
              steps.map((v) => {
                const [p0, p1] = ends(k, v)
                const [x0, y0] = P(...p0)
                const [x1, y1] = P(...p1)
                return <line key={`${k}-${v}`} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--border)" strokeDasharray={v % 50 === 0 ? undefined : '2 4'} />
              }),
            )}
          </g>

          {/* regions */}
          {regions && showRegions && (
            <g>
              {regions.map((r) => {
                const on = readRegion?.name === r.name
                return (
                  <path
                    key={r.name}
                    d={polyD(r.points)}
                    fill={on ? 'color-mix(in oklab, var(--accent) 10%, transparent)' : r.color ? `color-mix(in oklab, ${r.color} 10%, transparent)` : 'transparent'}
                    stroke="color-mix(in oklab, var(--fg-3) 55%, transparent)"
                    strokeWidth={on ? 1.4 : 1}
                    strokeLinejoin="round"
                    style={{ transition: 'fill 160ms' }}
                  />
                )
              })}
            </g>
          )}

          {/* frame */}
          <path
            d={polyD([
              [100, 0, 0],
              [0, 100, 0],
              [0, 0, 100],
            ])}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth={1.25}
            strokeLinejoin="round"
            pointerEvents="none"
          />

          {/* ticks, labels, titles */}
          <g pointerEvents="none">
            {[0, 1, 2].map((k) =>
              steps.map((v) => {
                const [p0, p1] = ends(k, v)
                const [x0, y0] = P(...p0)
                const [x1, y1] = P(...p1)
                const len = Math.hypot(x0 - x1, y0 - y1) || 1
                const ux = (x0 - x1) / len
                const uy = (y0 - y1) / len
                const tx = x0 + ux * 15
                const ty = y0 + uy * 15
                return (
                  <g key={`t${k}-${v}`}>
                    <line x1={x0} y1={y0} x2={x0 + ux * 5} y2={y0 + uy * 5} stroke="var(--fg-4)" />
                    <text x={tx} y={ty} dy="0.35em" textAnchor="middle" transform={`rotate(${ROT[k]} ${tx} ${ty})`} className="num fill-fg-3 text-[10.5px]">
                      {nf.str(v)}
                    </text>
                  </g>
                )
              }),
            )}
            {[0, 1, 2].map((k) => {
              // midpoint of the edge axis k is read on, pushed outward along the edge normal
              const [mx, my] = k === 0 ? P(50, 50, 0) : k === 1 ? P(0, 50, 50) : P(50, 0, 50)
              const [gx, gy] = P(1, 1, 1)
              const d = Math.hypot(mx - gx, my - gy)
              const off = 38
              const tx = mx + ((mx - gx) / d) * off
              const ty = my + ((my - gy) / d) * off
              const text = k === 0 ? `← ${axes[0].label}` : `${axes[k].label} →`
              return (
                <text key={k} x={tx} y={ty} dy="0.35em" textAnchor="middle" transform={`rotate(${ROT[k]} ${tx} ${ty})`} className="fill-fg-2 text-[11.5px] font-semibold">
                  {text}
                </text>
              )
            })}
            {/* vertex names */}
            {(() => {
              const [axx, ayy] = P(100, 0, 0)
              const [bxx, byy] = P(0, 100, 0)
              const [cxx, cyy] = P(0, 0, 100)
              return (
                <g className="fill-fg-3 text-[10.5px] font-medium">
                  <text x={axx - 8} y={ayy + 16} textAnchor="end">
                    100% {short(0)}
                  </text>
                  <text x={bxx + 8} y={byy + 16} textAnchor="start">
                    100% {short(1)}
                  </text>
                  <text x={cxx} y={cyy - 9} textAnchor="middle">
                    100% {short(2)}
                  </text>
                </g>
              )
            })()}
          </g>

          {/* reading guides */}
          {readF && anchor && (
            <g pointerEvents="none">
              {[0, 1, 2].map((k) => {
                const [p0] = ends(k, readF[k] * 100)
                const [ex, ey] = P(...p0)
                return <line key={k} x1={anchor[0]} y1={anchor[1]} x2={ex} y2={ey} stroke="var(--fg-2)" strokeDasharray="2 3" strokeWidth={1} />
              })}
              {[0, 1, 2].map((k) => {
                const [p0] = ends(k, readF[k] * 100)
                const [ex, ey] = P(...p0)
                return <circle key={k} cx={ex} cy={ey} r={2.6} fill="var(--fg)" stroke="var(--surface)" strokeWidth={1.2} />
              })}
            </g>
          )}

          {/* points */}
          <g>
            {order.map((i) => {
              const d = data[i]
              const on = hp === i
              return (
                <circle
                  key={i}
                  cx={X(d.xy[0])}
                  cy={Y(d.xy[1])}
                  r={on ? 5.2 : 3.5}
                  fill={colorOf(i)}
                  fillOpacity={hp == null || on ? 0.85 : 0.4}
                  stroke="var(--surface)"
                  strokeWidth={on ? 2 : 0.9}
                  style={{ transition: 'r 120ms, fill-opacity 160ms' }}
                />
              )
            })}
            {hp != null && <circle cx={X(data[hp].xy[0])} cy={Y(data[hp].xy[1])} r={10} fill="none" stroke={colorOf(hp)} strokeOpacity={0.55} pointerEvents="none" />}
            {cursor && <circle cx={cursor[0]} cy={cursor[1]} r={3} fill="none" stroke="var(--fg)" strokeWidth={1.25} pointerEvents="none" />}
          </g>

          {/* region labels, above the points with a halo */}
          {regions && showRegions && (
            <g>
              {regions.map((r) => {
                const at = r.labelAt ?? centroid(r.points)
                const [lx, ly] = P(...at)
                const lines = (r.label ?? r.name).split('\n')
                const on = readRegion?.name === r.name
                const small = L < 380
                return (
                  <text
                    key={`t${r.name}`}
                    x={lx}
                    y={ly}
                    transform={r.labelAngle ? `rotate(${r.labelAngle} ${lx} ${ly})` : undefined}
                    textAnchor="middle"
                    className={cn(small ? 'text-[9px]' : 'text-[10.5px]', on ? 'fill-fg font-semibold' : 'fill-fg-3 font-medium')}
                    pointerEvents="none"
                    stroke="color-mix(in oklab, var(--surface) 82%, transparent)"
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    style={{ letterSpacing: '0.01em' }}
                  >
                    {lines.map((t, i) => (
                      <tspan key={i} x={lx} dy={i === 0 ? `${0.35 - (lines.length - 1) * 0.55}em` : '1.1em'}>
                        {t}
                      </tspan>
                    ))}
                  </text>
                )
              })}
            </g>
          )}

          {/* legend (top-left) */}
          {!narrow && (
            <g transform="translate(4,12)" pointerEvents="none">
              {colorBy === 'value' && vr ? (
                <g>
                  <text className="fill-fg-2 text-[11px] font-semibold">{valueLabel}</text>
                  <defs>
                    <linearGradient id={`${uid}-ramp`} x1="0" x2="1" y1="0" y2="0">
                      {Array.from({ length: 9 }, (_, i) => (
                        <stop key={i} offset={i / 8} style={{ stopColor: rampCss(theme, i / 8) }} />
                      ))}
                    </linearGradient>
                  </defs>
                  <rect x={0} y={10} width={120} height={8} rx={2} fill={`url(#${uid}-ramp)`} />
                  <text x={0} y={32} className="num fill-fg-3 text-[10.5px]">
                    {fv(vr[0])}
                  </text>
                  <text x={120} y={32} textAnchor="end" className="num fill-fg-3 text-[10.5px]">
                    {fv(vr[1])}
                  </text>
                </g>
              ) : (
                <g>
                  <text className="fill-fg-2 text-[11px] font-semibold">{gs.length > 1 ? 'Sites' : 'Samples'}</text>
                  {gs.map((g, gi) => (
                    <g key={g.id} transform={`translate(0,${19 + gi * 18})`}>
                      <circle cx={4} cy={-3.5} r={4} fill={g.color} fillOpacity={0.85} />
                      <text x={14} y={0} className="fill-fg-2 text-[11.5px]">
                        {g.label}
                      </text>
                      <text x={14 + Math.max(...gs.map((x) => x.label.length)) * 6.3 + 10} y={0} textAnchor="end" className="num fill-fg-3 text-[11px]">
                        {nf.int(points.filter((p) => (p.group ?? '_') === g.id).length)}
                      </text>
                    </g>
                  ))}
                </g>
              )}
              {bands && (
                <g transform={`translate(0,${(colorBy === 'value' && vr ? 52 : 19 + gs.length * 18) + 12})`}>
                  <text className="fill-fg-2 text-[11px] font-semibold">Highest density</text>
                  {bands.map((b, i) => (
                    <g key={b.mass} transform={`translate(${i * 46},12)`}>
                      <rect width={12} height={9} rx={2} fill="var(--accent)" fillOpacity={0.09 * (i + 1) + (0.03 * i * (i + 1)) / 2} stroke="var(--accent)" strokeOpacity={0.45 + i * 0.2} />
                      <text x={16} y={8} className="num fill-fg-3 text-[10.5px]">
                        {Math.round(b.mass * 100)}%
                      </text>
                    </g>
                  ))}
                </g>
              )}
            </g>
          )}

          {/* class counts (top-right) */}
          {!narrow && counts.length > 0 && (
            <g transform={`translate(${W - 4},12)`} pointerEvents="none">
              <text textAnchor="end" className="fill-fg-2 text-[11px] font-semibold">
                Texture classes
              </text>
              {counts.map(([name, n], i) => {
                const w = (n / counts[0][1]) * 44
                const on = readRegion?.name === name
                return (
                  <g key={name} transform={`translate(0,${19 + i * 17})`}>
                    <text x={-80} y={0} textAnchor="end" className={cn('text-[11px]', on ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                      {name}
                    </text>
                    <rect x={-72} y={-7.5} width={44} height={7} rx={1.5} fill="color-mix(in oklab, var(--fg-3) 14%, transparent)" />
                    <rect x={-72} y={-7.5} width={Math.max(1.5, w)} height={7} rx={1.5} fill={on ? 'var(--accent)' : 'color-mix(in oklab, var(--fg-2) 60%, transparent)'} />
                    <text x={0} y={0} textAnchor="end" className="num fill-fg-3 text-[10.5px]">
                      {n}
                    </text>
                  </g>
                )
              })}
            </g>
          )}
        </svg>
      )}

      {W > 0 && readF && anchor && (
        <SciTip
          x={anchor[0]}
          y={anchor[1]}
          W={W}
          width={hp != null ? 198 : 176}
          title={
            hp != null ? (
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: colorOf(hp) }} />
                {points[hp].label ?? `Point ${hp + 1}`}
              </span>
            ) : (
              <span className="text-fg-2">Composition at cursor</span>
            )
          }
          subtitle={hp != null && gs.length > 1 ? gs[gIdx(points[hp])].label : undefined}
          rows={tipRows}
          foot={
            readRegion ? (
              <span>
                Class: <span className="font-medium text-fg">{readRegion.name}</span>
              </span>
            ) : regions ? (
              'Outside the named classes'
            ) : undefined
          }
        />
      )}

      <ChartDataTable
        caption={label}
        columns={Object.keys(
          ternaryPlotToRows(points.slice(0, 1), {
            axes,
            regions,
            groups,
          })[0] ?? { point: 1 },
        ).map((key) => ({ key, label: key }))}
        rows={ternaryPlotToRows(points, { axes, regions, groups })}
      />
    </figure>
  )
}

/** Area-weighted centroid of a composition polygon, returned as a composition. */
function centroid(pts: [number, number, number][]): [number, number, number] {
  const q = pts.map(([a, b, c]) => ternaryToXY(a, b, c))
  let A = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < q.length; i++) {
    const [x0, y0] = q[i]
    const [x1, y1] = q[(i + 1) % q.length]
    const cr = x0 * y1 - x1 * y0
    A += cr
    cx += (x0 + x1) * cr
    cy += (y0 + y1) * cr
  }
  if (Math.abs(A) < 1e-12) return pts[0]
  const [a, b, c] = xyToTernary(cx / (3 * A), cy / (3 * A))
  return [a * 100, b * 100, c * 100]
}
