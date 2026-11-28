import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { ChartDataTable } from './a11y'
import { formatter } from './basic/core'
import { markHover, useChartNav } from './bi/interaction'

const TAU = Math.PI * 2

// oxlint-disable-next-line react/only-export-components -- shared geometry helper used across the kit
export function polar(cx: number, cy: number, r: number, a: number): [number, number] {
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
}

/** SVG arc path between two angles (radians, 0 = 3 o'clock, clockwise). */
// oxlint-disable-next-line react/only-export-components -- shared geometry helper used across the kit
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number) {
  const [x0, y0] = polar(cx, cy, r, a0)
  const [x1, y1] = polar(cx, cy, r, a1)
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1}`
}

/** Filled annular sector. */
// oxlint-disable-next-line react/only-export-components -- shared geometry helper used across the kit
export function sectorPath(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const [ax, ay] = polar(cx, cy, r1, a0)
  const [bx, by] = polar(cx, cy, r1, a1)
  const [cx2, cy2] = polar(cx, cy, r0, a1)
  const [dx, dy] = polar(cx, cy, r0, a0)
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M${ax},${ay} A${r1},${r1} 0 ${large} 1 ${bx},${by} L${cx2},${cy2} A${r0},${r0} 0 ${large} 0 ${dx},${dy}Z`
}

/* ------------------------------------------------------------------ */
/*  Ring: small progress ring with a number inside (Tessera workload) */
/* ------------------------------------------------------------------ */

/** Micro-chart for one 0..1 value; the ring is labelled with its percentage for screen readers. */
export function Ring({
  value,
  size = 36,
  stroke = 3,
  color = 'var(--accent)',
  children,
  dashed = true,
  className,
  ariaLabel,
}: {
  /** 0..1 */
  value: number
  size?: number
  stroke?: number
  color?: string
  children?: ReactNode
  dashed?: boolean
  className?: string
  ariaLabel?: string
}) {
  const r = (size - stroke) / 2
  const c = TAU * r
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={ariaLabel ?? `${Math.round(value * 100)}% complete`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--fg-4)"
          strokeOpacity={0.6}
          strokeWidth={stroke - 0.5}
          strokeDasharray={dashed ? `${c / 22 - 2} 2` : undefined}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * value} ${c}`}
          style={{ transition: 'stroke-dasharray .8s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <span className="num absolute text-[13px] font-semibold text-fg">{children}</span>
    </span>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function ringToRows(value: number) {
  return [{ value }]
}

/* ------------------------------------------------------------------ */
/*  Donut: segmented with rounded gaps and a centre slot.             */
/* ------------------------------------------------------------------ */

/**
 * Comfortable with 2–8 segments (smaller ones vanish into the gaps). Hover or tap a
 * segment to emphasise it; focus the chart and use ←/→, Home/End, Esc.
 */
export function Donut({
  segments,
  size = 180,
  thickness = 18,
  gap = 0.035,
  children,
  className,
  startAngle = -Math.PI / 2,
  sweep = TAU,
  locale,
  ariaLabel,
}: {
  segments: { value: number; color: string; label?: string }[]
  size?: number
  thickness?: number
  gap?: number
  children?: ReactNode
  className?: string
  startAngle?: number
  /** Total angle covered; Math.PI makes a half donut. Note: `gap` above is in radians (default 0.035). */
  sweep?: number
  /** Locale for the share percentages read to assistive tech (default en-US). */
  locale?: string
  ariaLabel?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const total = segments.reduce((a, s) => a + s.value, 0) || 1
  const cx = size / 2
  const r = size / 2 - thickness / 2 - 2
  // Segment angles, accumulated before render (same arithmetic as drawing in order).
  const arcs: { a0: number; a1: number }[] = []
  for (let k = 0, a = startAngle; k < segments.length; k++) {
    const span = (segments[k].value / total) * sweep
    arcs.push({ a0: a + gap / 2, a1: a + span - gap / 2 })
    a += span
  }
  const drawn = arcs.map((g, k) => (g.a1 > g.a0 ? k : -1)).filter((k) => k >= 0)
  const nav = useChartNav({
    count: drawn.length,
    onMove: (p) => setHover(drawn[p.i]),
    onClear: () => setHover(null),
    start: hover != null && drawn.includes(hover) ? { i: drawn.indexOf(hover), j: 0 } : null,
  })
  const f = formatter(locale)
  const rows = donutToRows(segments)
  const say = (k: number) => `${rows[k].label}: ${rows[k].value} (${f.percent(rows[k].share, 1)})`
  const label = ariaLabel ?? `Donut chart: ${rows.map((_, k) => say(k)).join(', ')}`
  const keyed = nav.pos ? drawn[nav.pos.i] : null
  return (
    <div
      role="figure"
      aria-label={label}
      className={cn('relative inline-flex items-center justify-center', className)}
      {...nav.root}
      style={{ width: size, height: sweep < TAU ? size / 2 + thickness : size, ...nav.root.style }}
    >
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'label', label: 'Segment' },
          { key: 'value', label: 'Value' },
          { key: 'share', label: 'Share', format: (v) => f.percent(Number(v), 1) },
        ]}
        rows={rows}
      />
      <span className="sr-only" role="status">
        {keyed != null ? say(keyed) : ''}
      </span>
      <svg width={size} height={size} className="absolute top-0 left-0 overflow-visible" aria-hidden>
        <path d={arcPath(cx, cx, r, startAngle, startAngle + sweep - 0.0001)} fill="none" stroke="var(--surface-3)" strokeWidth={thickness} strokeLinecap="round" />
        {segments.map((s, i) => {
          const { a0, a1 } = arcs[i]
          if (a1 <= a0) return null
          return (
            <path
              key={i}
              d={arcPath(cx, cx, r, a0, a1)}
              fill="none"
              stroke={s.color}
              strokeWidth={hover === i ? thickness + 4 : thickness}
              strokeLinecap="round"
              {...markHover(setHover, i)}
              style={{ transition: 'stroke-width .15s' }}
            >
              {s.label && <title>{s.label}</title>}
            </path>
          )
        })}
        {keyed != null && (
          <path
            d={arcPath(cx, cx, r + thickness / 2 + 4, arcs[keyed].a0, arcs[keyed].a1)}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinecap="round"
            pointerEvents="none"
            data-focus-ring=""
          />
        )}
      </svg>
      <div className="relative flex flex-col items-center text-center" style={sweep < TAU ? { marginTop: size / 4 } : undefined}>
        {children}
      </div>
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function donutToRows(segments: { value: number; label?: string }[]) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1
  return segments.map((s, i) => ({ label: s.label ?? `Segment ${i + 1}`, value: s.value, share: s.value / total }))
}

/* ------------------------------------------------------------------ */
/*  Gauge: ticked semicircle with a needle-free gradient progress.    */
/* ------------------------------------------------------------------ */

/** One 0..1 value on a ticked arc; comfortable with 12–96 ticks. */
export function Gauge({
  value,
  size = 220,
  ticks = 48,
  colors = ['var(--red)', 'var(--amber)', 'var(--green)'],
  children,
  className,
  ariaLabel,
}: {
  /** 0..1 */
  value: number
  size?: number
  ticks?: number
  colors?: string[]
  children?: ReactNode
  className?: string
  ariaLabel?: string
}) {
  const cx = size / 2
  const cy = size / 2
  const r0 = size / 2 - 26
  const r1 = size / 2 - 6
  const active = Math.round(value * ticks)
  const colorAt = (t: number) => {
    const idx = Math.min(colors.length - 1, Math.floor(t * colors.length))
    return colors[idx]
  }
  return (
    <div className={cn('relative', className)} style={{ width: size, height: size / 2 + 16 }}>
      <svg width={size} height={size / 2 + 8} className="overflow-visible" role="img" aria-label={ariaLabel ?? `Gauge at ${Math.round(value * 100)}%`}>
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const t = i / ticks
          const a = Math.PI + t * Math.PI
          const [x0, y0] = polar(cx, cy, r0, a)
          const [x1, y1] = polar(cx, cy, i % 6 === 0 ? r1 + 2 : r1, a)
          const on = i <= active
          return (
            <line
              key={i}
              x1={x0}
              y1={y0}
              x2={x1}
              y2={y1}
              stroke={on ? colorAt(t) : 'var(--surface-4)'}
              strokeWidth={3}
              strokeLinecap="round"
              style={{ transition: `stroke .3s ${i * 12}ms` }}
            />
          )
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">{children}</div>
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function gaugeToRows(value: number) {
  return [{ value }]
}

/* ------------------------------------------------------------------ */
/*  Radar: polygon grid with spokes and a radial-gradient blob fill.  */
/* ------------------------------------------------------------------ */

/** 3–12 axes. Static (no readout); values are read out through `aria-label`. */
export function Radar({
  axes,
  values,
  size = 240,
  color = 'var(--green)',
  glow = 'var(--amber)',
  rings = 4,
  className,
  compare,
  ariaLabel,
}: {
  axes: string[]
  /** 0..1 per axis */
  values: number[]
  size?: number
  color?: string
  glow?: string
  rings?: number
  className?: string
  compare?: { values: number[]; color: string }
  ariaLabel?: string
}) {
  const gid = useId().replace(/:/g, '')
  const label =
    ariaLabel ??
    `Radar: ${radarToRows(axes, values, compare?.values)
      .map((r) => `${r.axis} ${Math.round(r.value * 100)}%${r.compare != null ? ` (compare ${Math.round(r.compare * 100)}%)` : ''}`)
      .join(', ')}`
  const cx = size / 2
  const cy = size / 2
  const R = size / 2 - 34
  const n = axes.length
  const ang = (i: number) => -Math.PI / 2 + (i / n) * TAU
  const poly = (vals: number[]) =>
    vals.map((v, i) => polar(cx, cy, R * Math.max(0.04, v), ang(i)).join(',')).join(' ')
  return (
    <svg width={size} height={size} className={cn('overflow-visible', className)} role="img" aria-label={label}>
      <defs>
        <radialGradient id={gid} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor={glow} stopOpacity={0.9} />
          <stop offset="55%" stopColor={color} stopOpacity={0.5} />
          <stop offset="100%" stopColor={color} stopOpacity={0.12} />
        </radialGradient>
        <marker id={`${gid}-arr`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M1,1 L8,5 L1,9" fill="none" stroke={color} strokeWidth={1.6} />
        </marker>
      </defs>
      {Array.from({ length: rings }, (_, k) => (
        <polygon
          key={k}
          points={Array.from({ length: n }, (_, i) => polar(cx, cy, (R * (k + 1)) / rings, ang(i)).join(',')).join(' ')}
          fill={k === rings - 1 ? 'var(--surface-2)' : 'none'}
          stroke="var(--border-strong)"
          strokeOpacity={0.7}
        />
      ))}
      {axes.map((_, i) => {
        const [x, y] = polar(cx, cy, R + 8, ang(i))
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={color} strokeOpacity={0.55} markerEnd={`url(#${gid}-arr)`} />
      })}
      {compare && (
        <polygon points={poly(compare.values)} fill="none" stroke={compare.color} strokeDasharray="3 3" strokeWidth={1.4} />
      )}
      <polygon points={poly(values)} fill={`url(#${gid})`} stroke={color} strokeWidth={1.6} strokeLinejoin="round" className="anim-fade" />
      {values.map((v, i) => {
        const [x, y] = polar(cx, cy, R * Math.max(0.04, v), ang(i))
        return <circle key={i} cx={x} cy={y} r={2.6} fill="var(--surface)" stroke={color} strokeWidth={1.5} />
      })}
      {axes.map((a, i) => {
        const [x, y] = polar(cx, cy, R + 22, ang(i))
        const cos = Math.cos(ang(i))
        return (
          <text
            key={a}
            x={x}
            y={y + 4}
            textAnchor={Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end'}
            className="fill-fg-2 text-[11.5px] font-medium"
          >
            {a}
          </text>
        )
      })}
    </svg>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function radarToRows(axes: string[], values: number[], compare?: number[]) {
  return axes.map((axis, i) => ({ axis, value: values[i], ...(compare ? { compare: compare[i] } : {}) })) as {
    axis: string
    value: number
    compare?: number
  }[]
}

/* ------------------------------------------------------------------ */
/*  RadialBars: concentric progress tracks (Apple-fitness-ish).       */
/* ------------------------------------------------------------------ */

/** 1–5 concentric tracks (inner ones shrink fast). Values are read out through `aria-label`. */
export function RadialBars({
  items,
  size = 200,
  thickness = 12,
  gap = 5,
  sweep = TAU * 0.75,
  children,
  className,
  ariaLabel,
}: {
  items: { value: number; color: string; label?: string }[]
  size?: number
  thickness?: number
  gap?: number
  sweep?: number
  children?: ReactNode
  className?: string
  ariaLabel?: string
}) {
  const cx = size / 2
  const start = -Math.PI / 2
  const label = ariaLabel ?? radialBarsToRows(items).map((r) => `${r.label}: ${Math.round(r.value * 100)}%`).join(', ')
  return (
    <div className={cn('relative', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} role="img" aria-label={label}>
        {items.map((it, i) => {
          const r = size / 2 - thickness / 2 - i * (thickness + gap)
          return (
            <g key={i}>
              <path d={arcPath(cx, cx, r, start, start + sweep)} fill="none" stroke="var(--surface-3)" strokeWidth={thickness} strokeLinecap="round" />
              <path
                d={arcPath(cx, cx, r, start, start + Math.max(0.02, sweep * Math.min(1, it.value)))}
                fill="none"
                stroke={it.color}
                strokeWidth={thickness}
                strokeLinecap="round"
              />
            </g>
          )
        })}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function radialBarsToRows(items: { value: number; label?: string }[]) {
  return items.map((it, i) => ({ label: it.label ?? `Track ${i + 1}`, value: it.value }))
}
