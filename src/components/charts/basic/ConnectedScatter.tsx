import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, extent, formatter } from './core'
import { boxHitsCircle, boxesHit, clamp, crisp, exportLegend, spacedTicks, tableColumns, textW, useLegend, valueFormat, xScale, yScale, type Box, type ChartUnit, type Pt } from './util-a'
import { PLOT_FOCUS, useActive } from './util-b'

export interface ConnectedPoint {
  /** When this observation was taken, as it should read: "2021", "Q3 24", "Mar". */
  label: string
  x: number
  y: number
}

export interface ConnectedSeries {
  id: string
  label: string
  color?: string
  /** Observations in time order. Non-finite points are skipped. */
  points: ConnectedPoint[]
}

export interface ConnectedGuide {
  /** y = slope · x + intercept, drawn across the plot (e.g. the rule of 40 is slope −1, intercept 40). */
  slope: number
  intercept: number
  label?: string
}

export interface ConnectedScatterProps {
  series: ConnectedSeries[]
  xLabel?: string
  yLabel?: string
  xUnit?: ChartUnit
  yUnit?: ChartUnit
  xFormat?: (v: number) => string
  yFormat?: (v: number) => string
  /** `smooth` passes a Catmull–Rom curve through every point; `linear` joins them with straight segments. */
  curve?: 'smooth' | 'linear'
  /** Small arrowheads along the path showing the direction of time. */
  arrows?: boolean
  /** Which time labels to draw beside the points: the first and last, every n-th, or all that fit. */
  labels?: 'ends' | 'all' | number
  /** Older points fade so the eye reads the path from its end. */
  fade?: boolean
  /** Dashed reference lines at x and/or y values (e.g. zero growth). */
  reference?: { x?: number; y?: number; xLabel?: string; yLabel?: string }
  /** A diagonal guide line. */
  guide?: ConnectedGuide
  /** Plot height in pixels (legend excluded). */
  height?: number
  legend?: boolean
  locale?: string
  currency?: string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/* ------------------------------------------------------------------ */
/*  Geometry                                                          */
/* ------------------------------------------------------------------ */

const r2 = (v: number) => +v.toFixed(2)

/**
 * Cubic Bézier control points of a uniform Catmull–Rom spline through `pts`
 * (tension 0.5, ends clamped by repeating the end points). Segment i runs from
 * pts[i] to pts[i + 1] with controls pts[i] + (pts[i+1] − pts[i−1]) / 6 and
 * pts[i+1] − (pts[i+2] − pts[i]) / 6. Unlike a monotone curve it works for paths
 * that double back on x, which is the whole point of a connected scatter.
 */
// oxlint-disable-next-line react/only-export-components -- geometry helper exported with its chart (public API)
export function catmullRomControls(pts: Pt[]): [Pt, Pt][] {
  const n = pts.length
  const out: [Pt, Pt][] = []
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(n - 1, i + 2)]
    out.push([
      [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
      [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
    ])
  }
  return out
}

/** SVG path through the points: straight segments, or the Catmull–Rom spline of `catmullRomControls`. */
// oxlint-disable-next-line react/only-export-components -- geometry helper exported with its chart (public API)
export function connectedPath(pts: Pt[], curve: 'smooth' | 'linear' = 'smooth'): string {
  if (!pts.length) return ''
  let d = `M${r2(pts[0][0])},${r2(pts[0][1])}`
  if (curve === 'linear' || pts.length < 3) {
    for (let i = 1; i < pts.length; i++) d += `L${r2(pts[i][0])},${r2(pts[i][1])}`
    return d
  }
  catmullRomControls(pts).forEach(([c1, c2], i) => {
    d += `C${r2(c1[0])},${r2(c1[1])} ${r2(c2[0])},${r2(c2[1])} ${r2(pts[i + 1][0])},${r2(pts[i + 1][1])}`
  })
  return d
}

/** Point and tangent direction (radians, atan2 convention) halfway along each segment, for arrowheads. */
// oxlint-disable-next-line react/only-export-components -- geometry helper exported with its chart (public API)
export function segmentArrows(pts: Pt[], curve: 'smooth' | 'linear' = 'smooth'): { x: number; y: number; angle: number; length: number }[] {
  if (pts.length < 2) return []
  const ctrl = curve === 'smooth' && pts.length >= 3 ? catmullRomControls(pts) : null
  return pts.slice(0, -1).map((p, i) => {
    const q = pts[i + 1]
    const length = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (!ctrl) return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, angle: Math.atan2(q[1] - p[1], q[0] - p[0]), length }
    const [c1, c2] = ctrl[i]
    /* Bézier at t = ½ and its derivative there */
    const x = (p[0] + 3 * c1[0] + 3 * c2[0] + q[0]) / 8
    const y = (p[1] + 3 * c1[1] + 3 * c2[1] + q[1]) / 8
    const dx = q[0] + c2[0] - c1[0] - p[0]
    const dy = q[1] + c2[1] - c1[1] - p[1]
    return { x, y, angle: Math.atan2(dy, dx), length }
  })
}

/** Flat rows for CSV export or a data table: one per observation. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function connectedScatterToRows(series: ConnectedSeries[], xLabel = 'x', yLabel = 'y'): Record<string, unknown>[] {
  return series.flatMap((s) => s.points.map((p) => ({ series: s.label, when: p.label, [xLabel]: p.x, [yLabel]: p.y })))
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

/**
 * Connected scatter: two measures plotted against each other with the points
 * joined in time order, so the path shows how the pair moved together: loops,
 * reversals and drifts that two separate line charts hide. Arrowheads give the
 * direction of time, older points fade, and the first and last points (or every
 * n-th) carry their time label, placed where it touches no mark. Optional
 * dashed references and a diagonal guide (y = a·x + b, such as the rule of 40).
 *
 * Data: `series: { id, label, color?, points: { label, x, y }[] }[]`, points in time order.
 *
 * Interaction: hover or tap the nearest point; the arrow keys walk the path in
 * time order (every series, one after the other); Esc clears. The legend
 * highlights and toggles a series.
 * Comfortable size: 1–4 series of 6–40 points.
 */
export function ConnectedScatter({
  series,
  xLabel,
  yLabel,
  xUnit = 'number',
  yUnit = 'number',
  xFormat,
  yFormat,
  curve = 'smooth',
  arrows = true,
  labels = 'ends',
  fade = true,
  reference,
  guide,
  height = 440,
  legend = true,
  locale,
  currency,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Connected scatter plot',
}: ConnectedScatterProps) {
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const ss = useMemo(
    () => series.map((s, i) => ({ ...s, color: s.color ?? (series.length === 1 ? 'var(--accent)' : PALETTE[i % PALETTE.length]), points: s.points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) })),
    [series],
  )
  const lg = useLegend(ss.map((s) => s.id))
  const shown = ss.filter((s) => !lg.hidden.has(s.id))
  /* flat index over the visible points, in series then time order */
  const flat = shown.flatMap((s) => s.points.map((p, k) => ({ s, p, k })))
  const n = flat.length
  const empty = n === 0

  const xs = flat.map((d) => d.p.x)
  const ys = flat.map((d) => d.p.y)
  const vx = valueFormat(f, xUnit, xs, xFormat)
  const vy = valueFormat(f, yUnit, ys, yFormat)

  /* ---- geometry ---- */
  const H = height
  const pad = (e: [number, number], extra?: number): [number, number] => {
    const lo = Math.min(e[0], extra ?? e[0])
    const hi = Math.max(e[1], extra ?? e[1])
    const s = hi - lo || Math.abs(hi) || 1
    return [lo >= 0 ? Math.max(0, lo - s * 0.06) : lo - s * 0.06, hi <= 0 ? Math.min(0, hi + s * 0.06) : hi + s * 0.06]
  }
  const padT = yLabel ? 26 : 12
  const padB = xLabel ? 46 : 28
  const y = yScale(pad(empty ? [0, 1] : extent(ys), reference?.y), padT, Math.max(padT + 20, H - padB))
  const tickY = vy.axis(y.ticks)
  const left = Math.max(26, ...y.ticks.map((t) => textW(tickY(t), 11))) + 12
  const x = xScale(pad(empty ? [0, 1] : extent(xs), reference?.x), left, Math.max(left + 20, width - 14), { ticks: Math.max(2, Math.min(9, Math.floor((width - left) / 86))) })
  const tickX = vx.axis(x.ticks)
  const [x0, x1] = x.range
  const [bottom, top] = y.range
  const px = flat.map((d) => [x(d.p.x), y(d.p.y)] as Pt)

  /* ---- hover ---- */
  const { active, pointer, keys } = useActive(ref, n, (p) => {
    let best = 40 ** 2
    let hit: number | null = null
    px.forEach(([mx, my], i) => {
      const d2 = (mx - p.x) ** 2 + (my - p.y) ** 2
      if (d2 < best) {
        best = d2
        hit = i
      }
    })
    return hit
  })
  const hd = active != null ? flat[active] : null
  const hp = active != null ? px[active] : null
  const hotSeries = hd?.s.id ?? lg.active

  /* ---- per-series paths and point labels ---- */
  const starts = shown.map((_, i) => shown.slice(0, i).reduce((a, q) => a + q.points.length, 0))
  const drawn = shown.map((s, i) => {
    const pts = px.slice(starts[i], starts[i] + s.points.length)
    return { s, pts, d: connectedPath(pts, curve), arrows: arrows ? segmentArrows(pts, curve) : [] }
  })

  const timeLabels = (() => {
    const placed: Box[] = []
    const marks = px.map(([mx, my]) => ({ x: mx, y: my, r: 4 }))
    const out: { x: number; y: number; anchor: 'start' | 'end' | 'middle'; text: string; i: number; end: boolean; box: Box }[] = []
    drawn.forEach(({ s, pts }, di) => {
      const base = starts[di]
      const m = pts.length
      const want = (k: number) => (labels === 'all' ? true : labels === 'ends' ? k === 0 || k === m - 1 : k === 0 || k === m - 1 || k % Math.max(1, labels) === 0)
      /* the ends first, so they always win a spot */
      const order = [...Array(m).keys()].filter(want).sort((a, b) => Number(b === m - 1) - Number(a === m - 1) || Number(b === 0) - Number(a === 0) || a - b)
      for (const k of order) {
        const [mx, my] = pts[k]
        const text = s.points[k].label
        const end = k === 0 || k === m - 1
        const pxSize = end ? 11.5 : 10.5
        const w = textW(text, pxSize, end ? 600 : 500)
        const hgt = pxSize + 3
        /* away from the neighbouring segment first */
        const prev = pts[Math.max(0, k - 1)]
        const next = pts[Math.min(m - 1, k + 1)]
        const ax = mx - (prev[0] + next[0]) / 2
        const ay = my - (prev[1] + next[1]) / 2
        const r = 7
        const cands: [Box, { x: number; y: number; anchor: 'start' | 'end' | 'middle' }][] = [
          [{ x: mx + r, y: my - hgt / 2, w, h: hgt }, { x: mx + r, y: my + pxSize * 0.36, anchor: 'start' }],
          [{ x: mx - r - w, y: my - hgt / 2, w, h: hgt }, { x: mx - r, y: my + pxSize * 0.36, anchor: 'end' }],
          [{ x: mx - w / 2, y: my - r - hgt, w, h: hgt }, { x: mx, y: my - r - 3, anchor: 'middle' }],
          [{ x: mx - w / 2, y: my + r, w, h: hgt }, { x: mx, y: my + r + pxSize * 0.86, anchor: 'middle' }],
        ]
        const pref = (b: Box) => -((b.x + b.w / 2 - mx) * ax + (b.y + b.h / 2 - my) * ay)
        cands.sort((a, b) => pref(a[0]) - pref(b[0]))
        const hit = cands.find(
          ([b]) =>
            b.x >= x0 && b.x + b.w <= x1 + 10 && b.y >= top - 4 && b.y + b.h <= bottom && !placed.some((o) => boxesHit(b, o, 2)) && !marks.some((o, j) => j !== base + k && boxHitsCircle(b, o.x, o.y, o.r + 1)),
        )
        if (hit) {
          placed.push(hit[0])
          out.push({ ...hit[1], text, i: base + k, end, box: hit[0] })
        }
      }
    })
    return out
  })()

  const tableRows = useMemo(() => connectedScatterToRows(series, xLabel ?? 'x', yLabel ?? 'y'), [series, xLabel, yLabel])
  const legendOn = legend && ss.length > 1
  const rx = reference?.x != null ? crisp(x(reference.x)) : null
  const ry = reference?.y != null ? crisp(y(reference.y)) : null

  /* guide line clipped to the plot */
  let guideSeg: { a: Pt; b: Pt; lx: number; ly: number; angle: number } | null = null
  if (guide && !empty) {
    const [dx0, dx1] = x.domain
    const [dy0, dy1] = y.domain
    const cand: Pt[] = []
    const yAt = (vx2: number) => guide.slope * vx2 + guide.intercept
    const xAt = (vy2: number) => (guide.slope === 0 ? NaN : (vy2 - guide.intercept) / guide.slope)
    for (const vxx of [dx0, dx1]) if (yAt(vxx) >= Math.min(dy0, dy1) && yAt(vxx) <= Math.max(dy0, dy1)) cand.push([vxx, yAt(vxx)])
    for (const vyy of [dy0, dy1]) {
      const xx = xAt(vyy)
      if (Number.isFinite(xx) && xx >= dx0 && xx <= dx1) cand.push([xx, vyy])
    }
    if (cand.length >= 2) {
      cand.sort((p, q) => p[0] - q[0])
      const a: Pt = [x(cand[0][0]), y(cand[0][1])]
      const b: Pt = [x(cand[cand.length - 1][0]), y(cand[cand.length - 1][1])]
      const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
      /* the label goes where the line runs clear of points and time labels */
      const half = (guide.label ? textW(guide.label.toUpperCase(), 10.5, 600) * 1.05 : 0) / 2 + 6
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const ux = (b[0] - a[0]) / len
      const uy = (b[1] - a[1]) / len
      /* every point plus samples along each segment, so the label stays off the lines too */
      const ink: Pt[] = drawn.flatMap(({ pts }) =>
        pts.flatMap((p, k) => {
          const q = pts[k + 1]
          if (!q) return [p]
          const steps = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6))
          return Array.from({ length: steps }, (_, j) => [p[0] + ((q[0] - p[0]) * j) / steps, p[1] + ((q[1] - p[1]) * j) / steps] as Pt)
        }),
      )
      const clearAt = (u: number) => {
        const cx = a[0] + (b[0] - a[0]) * u
        const cy = a[1] + (b[1] - a[1]) * u - 7
        let worst = Infinity
        for (let s2 = -half; s2 <= half; s2 += 6) {
          const qx = cx + ux * s2
          const qy = cy + uy * s2
          for (const [mx, my] of ink) worst = Math.min(worst, Math.hypot(mx - qx, my - qy))
          for (const l of timeLabels) worst = Math.min(worst, Math.max(0, Math.abs(qx - (l.box.x + l.box.w / 2)) - l.box.w / 2) + Math.max(0, Math.abs(qy - (l.box.y + l.box.h / 2)) - l.box.h / 2))
        }
        return worst
      }
      const fracs = [0.88, 0.8, 0.72, 0.64, 0.56, 0.48, 0.4, 0.32, 0.24, 0.16].filter((u) => u * len > half + 8 && (1 - u) * len > half + 8)
      const u = fracs.find((q) => clearAt(q) > 10) ?? fracs.reduce((p, q) => (clearAt(q) > clearAt(p) ? q : p), fracs[0] ?? 0.5)
      guideSeg = { a, b, lx: a[0] + (b[0] - a[0]) * u, ly: a[1] + (b[1] - a[1]) * u, angle }
    }
  }

  const tag = (text: string, cxp: number, cyp: number, anchor: 'end' | 'middle') => {
    const w = textW(text, 11, 600) + 12
    const tx = anchor === 'end' ? cxp - w : clamp(cxp - w / 2, x0, x1 - w)
    return (
      <g pointerEvents="none">
        <rect x={tx} y={cyp - 9} width={w} height={18} rx={5} fill="var(--invert)" />
        <text x={tx + w / 2} y={cyp + 4} textAnchor="middle" className="num text-[11px] font-semibold" fill="var(--invert-fg)">
          {text}
        </text>
      </g>
    )
  }

  const prevOf = hd && hd.k > 0 ? hd.s.points[hd.k - 1] : null
  const live = hd ? `${hd.s.label}, ${hd.p.label}: ${xLabel ?? 'x'} ${vx.value(hd.p.x)}, ${yLabel ?? 'y'} ${vy.value(hd.p.y)}.` : ''
  const summary = empty ? emptyLabel : `${shown.length} series, ${n} points in time order.`

  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      {legendOn && <ChartLegend className="mb-3" items={ss.map((s) => ({ id: s.id, label: s.label, color: s.color, mark: 'line' }))} active={lg.active} hidden={lg.hidden} onHover={lg.setActive} onToggle={lg.toggle} />}
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. ${summary} Use the arrow keys to walk the path.`}
        className={cn('relative w-full', PLOT_FOCUS)}
        style={{ height: H, ...pointer.style }}
      >
        {width > 0 && (
          <svg width={width} height={H} overflow="visible" className="block" aria-hidden>
            {legendOn && exportLegend(ss.map((s) => ({ label: s.label, color: s.color })))}
            <defs>
              {drawn.map(({ s, pts }) =>
                pts.length > 1 ? (
                  <linearGradient key={s.id} id={`cs-fade-${s.id}`} gradientUnits="userSpaceOnUse" x1={pts[0][0]} y1={pts[0][1]} x2={pts[pts.length - 1][0]} y2={pts[pts.length - 1][1]}>
                    <stop offset="0" stopColor={s.color} stopOpacity={fade ? 0.28 : 1} />
                    <stop offset="1" stopColor={s.color} stopOpacity={1} />
                  </linearGradient>
                ) : null,
              )}
            </defs>
            {yLabel && (
              <text x={0} y={11} className="fill-fg-3 text-[11px]">
                {yLabel}
              </text>
            )}
            <AxisY scale={y} x0={x0} x1={x1} format={(t) => (hp && Math.abs(y(t) - hp[1]) < 17 ? '' : tickY(t))} />
            <g aria-hidden>
              {x.ticks.map((t, k) => (
                <line key={t} x1={x(t)} x2={x(t)} y1={top} y2={bottom + 4} stroke="var(--border)" strokeDasharray={k === 0 ? undefined : '3 4'} />
              ))}
            </g>
            <AxisX labels={spacedTicks(x.ticks, x, tickX).filter((t) => !hp || Math.abs(x(t) - hp[0]) > 40).map((t) => ({ x: x(t), text: tickX(t) }))} y={bottom + 19} />
            {xLabel && (
              <text x={x1} y={bottom + 38} textAnchor="end" className="fill-fg-3 text-[11px]">
                {xLabel}
              </text>
            )}

            {/* references */}
            {rx != null && <line x1={rx} x2={rx} y1={top} y2={bottom} stroke="var(--fg-3)" strokeDasharray="5 4" />}
            {ry != null && <line x1={x0} x2={x1} y1={ry} y2={ry} stroke="var(--fg-3)" strokeDasharray="5 4" />}
            {rx != null && reference?.xLabel && (
              <text x={rx + 6} y={top + 11} className="fill-fg-3 text-[10.5px] font-medium" stroke="var(--surface)" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">
                {reference.xLabel}
              </text>
            )}
            {ry != null && reference?.yLabel && (
              <text x={x1 - 6} y={ry - 6} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium" stroke="var(--surface)" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">
                {reference.yLabel}
              </text>
            )}
            {guideSeg && (
              <g pointerEvents="none">
                <line x1={guideSeg.a[0]} y1={guideSeg.a[1]} x2={guideSeg.b[0]} y2={guideSeg.b[1]} stroke="var(--fg-3)" strokeOpacity={0.7} strokeDasharray="1 5" strokeLinecap="round" strokeWidth={1.6} />
                {guide?.label && (
                  <text
                    x={guideSeg.lx}
                    y={guideSeg.ly - 7}
                    textAnchor="middle"
                    transform={`rotate(${guideSeg.angle} ${guideSeg.lx} ${guideSeg.ly - 7})`}
                    className="fill-fg-3 text-[10.5px] font-semibold tracking-[0.04em] uppercase"
                    stroke="var(--surface)"
                    strokeWidth={3.5}
                    paintOrder="stroke"
                    strokeLinejoin="round"
                  >
                    {guide.label}
                  </text>
                )}
              </g>
            )}

            {/* paths, arrows and points */}
            {drawn.map(({ s, pts, d, arrows: arr }, si) => {
              const dim = hotSeries != null && hotSeries !== s.id
              const m = pts.length
              return (
                <g key={s.id} className="anim-fade" style={{ animationDelay: `${si * 90}ms` }}>
                <g opacity={dim ? 0.22 : 1} style={{ transition: 'opacity .16s' }}>
                  <path d={d} fill="none" stroke="var(--surface)" strokeWidth={5.5} strokeLinejoin="round" strokeLinecap="round" />
                  <path d={d} fill="none" stroke={m > 1 ? `url(#cs-fade-${s.id})` : s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  {arr.map((a, k) =>
                    a.length > 34 && (arr.length < 10 || k % 2 === 1) ? (
                      <path
                        key={k}
                        d="M-4.2,-3.4L1.8,0L-4.2,3.4"
                        transform={`translate(${r2(a.x)} ${r2(a.y)}) rotate(${r2((a.angle * 180) / Math.PI)})`}
                        fill="none"
                        stroke={s.color}
                        strokeOpacity={fade ? 0.35 + (0.65 * (k + 1)) / Math.max(1, arr.length) : 1}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : null,
                  )}
                  {pts.map(([mx, my], k) => {
                    const last = k === m - 1
                    const first = k === 0
                    const op = fade ? 0.35 + (0.65 * k) / Math.max(1, m - 1) : 1
                    return last ? (
                      <g key={k}>
                        <circle cx={mx} cy={my} r={9} fill={s.color} fillOpacity={0.16} />
                        <circle cx={mx} cy={my} r={4.6} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
                      </g>
                    ) : (
                      <circle key={k} cx={mx} cy={my} r={first ? 3.6 : 2.9} fill={first ? 'var(--surface)' : s.color} fillOpacity={first ? 1 : op} stroke={first ? s.color : 'var(--surface)'} strokeWidth={first ? 1.6 : 1} />
                    )
                  })}
                </g>
                </g>
              )
            })}

            {/* time labels */}
            <g className="anim-fade" style={{ animationDelay: '260ms' }}>
              {timeLabels.map((l) => {
                const s = flat[l.i].s
                const dim = hotSeries != null && hotSeries !== s.id
                return (
                  <text
                    key={l.i}
                    x={l.x}
                    y={l.y}
                    textAnchor={l.anchor}
                    opacity={dim ? 0.25 : active === l.i ? 0 : 1}
                    className={cn('num', l.end ? 'text-[11.5px] font-semibold' : 'fill-fg-3 text-[10.5px] font-medium')}
                    style={l.end ? { fill: `color-mix(in oklab, ${s.color} 72%, var(--fg))` } : undefined}
                    stroke="var(--surface)"
                    strokeWidth={3}
                    paintOrder="stroke"
                    strokeLinejoin="round"
                  >
                    {l.text}
                  </text>
                )
              })}
            </g>

            {hd && hp && (
              <g pointerEvents="none">
                <path d={`M${x0},${crisp(hp[1])}H${hp[0]}M${crisp(hp[0])},${bottom}V${hp[1]}`} fill="none" stroke="var(--fg-3)" strokeDasharray="2 3" />
                <circle cx={hp[0]} cy={hp[1]} r={10} fill={hd.s.color} fillOpacity={0.18} />
                <circle cx={hp[0]} cy={hp[1]} r={5} fill={hd.s.color} stroke="var(--surface)" strokeWidth={2} />
                {tag(vy.short(hd.p.y), x0 - 3, hp[1], 'end')}
                {tag(vx.short(hd.p.x), hp[0], bottom + 15, 'middle')}
              </g>
            )}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {hd && hp && (
          <ChartTooltip
            x={hp[0] + 6}
            y={clamp(hp[1], 50, Math.max(50, H - 50))}
            containerWidth={width}
            width={196}
            title={
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: hd.s.color }} />
                {ss.length > 1 ? `${hd.s.label} · ` : ''}
                <span className="font-semibold text-fg">{hd.p.label}</span>
              </span>
            }
            rows={[
              { label: <span className="whitespace-nowrap">{xLabel ?? 'x'}</span>, value: vx.value(hd.p.x) },
              { label: <span className="whitespace-nowrap">{yLabel ?? 'y'}</span>, value: vy.value(hd.p.y) },
            ]}
            footer={
              prevOf ? (
                <span className="num whitespace-nowrap">
                  Since {prevOf.label}: {(hd.p.x - prevOf.x >= 0 ? '+' : '−') + vx.value(Math.abs(hd.p.x - prevOf.x))} · {(hd.p.y - prevOf.y >= 0 ? '+' : '−') + vy.value(Math.abs(hd.p.y - prevOf.y))}
                </span>
              ) : (
                'First observation'
              )
            }
          />
        )}
        <div className="sr-only" aria-live="polite">
          {live}
        </div>
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows)} rows={tableRows} />
    </figure>
  )
}
