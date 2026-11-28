import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from './a11y'
import { formatter, usePointerHover } from './basic/core'
import { niceMax, Tooltip } from './bars'
import { ringRect, useChartNav } from './bi/interaction'

/** Min / max without spreading (spread throws on very large arrays). */
function minMax(values: number[]): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const v of values) {
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  return [lo, hi]
}

/* ------------------------------------------------------------------ */
/*  Path helpers                                                      */
/* ------------------------------------------------------------------ */

type Pt = [number, number]

/** Monotone cubic interpolation — smooth without overshooting. */
// oxlint-disable-next-line react/only-export-components -- shared path helper used across the kit
export function smoothPath(pts: Pt[]) {
  if (pts.length < 2) return ''
  const n = pts.length
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0])
    m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1))
  }
  const t: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) {
    t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2)
  }
  t.push(m[n - 2])
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const c = dx[i] / 3
    d += `C${pts[i][0] + c},${pts[i][1] + t[i] * c} ${pts[i + 1][0] - c},${pts[i + 1][1] - t[i + 1] * c} ${pts[i + 1][0]},${pts[i + 1][1]}`
  }
  return d
}

// oxlint-disable-next-line react/only-export-components -- shared path helper used across the kit
export function linePath(pts: Pt[]) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join('')
}

/* ------------------------------------------------------------------ */
/*  AreaChart: multi-series smooth lines with gradient area fills,    */
/*  crosshair, hover tooltip and optional marker annotations.         */
/* ------------------------------------------------------------------ */

export interface LineSeries {
  key: string
  label: string
  color: string
  /** Fill under the line. */
  area?: boolean
  dashed?: boolean
  width?: number
}

/**
 * Comfortable to ~2,000 points per series (SVG paths); past that, downsample first.
 * Hover, tap or drag to scrub; focus the chart and use ←/→, Home/End, Esc.
 */
export function AreaChart({
  data,
  series,
  xKey = 'x',
  height = 240,
  yTicks = 4,
  formatY: formatYProp,
  formatTooltip,
  xLabelEvery = 1,
  curve = 'smooth',
  markers,
  min = 0,
  className,
  grid = 'dashed',
  showDots = false,
  locale,
  currency,
  ariaLabel,
}: {
  data: Record<string, number | string>[]
  series: LineSeries[]
  xKey?: string
  height?: number
  yTicks?: number
  formatY?: (v: number) => string
  formatTooltip?: (v: number) => string
  xLabelEvery?: number
  curve?: 'smooth' | 'linear' | 'step'
  /** Vertical annotation markers at data indices. */
  markers?: { index: number; label: ReactNode; color?: string }[]
  min?: number
  className?: string
  grid?: 'dashed' | 'solid' | 'none'
  showDots?: boolean
  /** Locale for the default number format (default: plain rounded integers, as today). */
  locale?: string
  currency?: string
  ariaLabel?: string
}) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const { point, bind, clear } = usePointerHover<HTMLDivElement>()
  const [keyed, setKeyed] = useState<number | null>(null)
  const formatY = formatYProp ?? (locale ? (v: number) => formatter(locale, currency).number(v) : (v: number) => String(Math.round(v)))
  const padL = 44
  const padR = 8
  const padT = 12
  const padB = 26
  const innerW = Math.max(0, width - padL - padR)
  const innerH = height - padT - padB
  const allVals = data.flatMap((d) => series.map((s) => Number(d[s.key] ?? 0)))
  const max = niceMax(Math.max(minMax(allVals)[1], 1))
  const lo = min
  const x = (i: number) => padL + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW)
  const y = (v: number) => padT + innerH - ((v - lo) / (max - lo)) * innerH
  const fmtTip = formatTooltip ?? formatY
  const pointIndex = point
    ? Math.max(0, Math.min(data.length - 1, Math.round(((point.x - padL) / innerW) * (data.length - 1))))
    : null
  const hover = keyed ?? pointIndex
  const nav = useChartNav({
    count: data.length,
    onMove: (p) => {
      clear()
      setKeyed(p.i)
    },
    onClear: () => {
      clear()
      setKeyed(null)
    },
    start: hover != null ? { i: hover, j: 0 } : null,
  })
  const label = ariaLabel ?? `Line chart of ${series.map((s) => s.label).join(', ')} across ${data.length} points`

  const build = (pts: Pt[]) => {
    if (curve === 'linear') return linePath(pts)
    if (curve === 'step') {
      return pts
        .map((p, i) => (i ? `H${p[0]}V${p[1]}` : `M${p[0]},${p[1]}`))
        .join('')
    }
    return smoothPath(pts)
  }

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      className={cn('relative w-full select-none', className)}
      {...nav.root}
      {...bind}
      onPointerDown={(e) => {
        setKeyed(null)
        bind.onPointerDown(e)
      }}
      onPointerMove={(e) => {
        nav.root.onPointerMove(e)
        if (keyed != null && e.pointerType === 'mouse') setKeyed(null)
        bind.onPointerMove(e)
      }}
      style={{ height, ...bind.style }}
    >
      <ChartDataTable
        caption={label}
        columns={[{ key: xKey, label: xKey }, ...series.map((s) => ({ key: s.label, label: s.label, format: (v: unknown) => fmtTip(Number(v)) }))]}
        rows={areaChartToRows(data, series, xKey)}
      />
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible" aria-hidden>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`${gid}-${s.key}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
            <clipPath id={`${gid}-reveal`}>
              <rect x={0} y={0} width={width} height={height} className="anim-grow-x" />
            </clipPath>
          </defs>
          {grid !== 'none' &&
            Array.from({ length: yTicks + 1 }, (_, i) => {
              const v = lo + ((max - lo) / yTicks) * i
              return (
                <g key={i}>
                  <line
                    x1={padL}
                    x2={width - padR}
                    y1={y(v)}
                    y2={y(v)}
                    stroke="var(--border)"
                    strokeDasharray={i === 0 || grid === 'solid' ? undefined : '3 4'}
                  />
                  <text x={padL - 10} y={y(v) + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                    {formatY(v)}
                  </text>
                </g>
              )
            })}
          {data.map((d, i) =>
            i % xLabelEvery === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={height - 6}
                textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
                className="fill-fg-3 text-[11px]"
              >
                {String(d[xKey])}
              </text>
            ) : null,
          )}
          {markers?.map((m, i) => (
            <g key={i}>
              <line
                x1={x(m.index)}
                x2={x(m.index)}
                y1={padT}
                y2={padT + innerH}
                stroke={m.color ?? 'var(--fg-4)'}
                strokeDasharray="2 3"
              />
            </g>
          ))}
          <g clipPath={`url(#${gid}-reveal)`}>
            {series.map((s) => {
              const pts: Pt[] = data.map((d, i) => [x(i), y(Number(d[s.key] ?? 0))])
              const path = build(pts)
              return (
                <g key={s.key}>
                  {s.area && (
                    <path
                      d={`${path}L${x(data.length - 1)},${y(lo)}L${x(0)},${y(lo)}Z`}
                      fill={`url(#${gid}-${s.key})`}
                    />
                  )}
                  <path
                    d={path}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.width ?? 2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={s.dashed ? '4 5' : undefined}
                  />
                  {showDots &&
                    pts.map((p, i) => (
                      <circle key={i} cx={p[0]} cy={p[1]} r={2.5} fill="var(--surface)" stroke={s.color} strokeWidth={1.5} />
                    ))}
                </g>
              )
            })}
          </g>
          {hover != null && (
            <g>
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={padT}
                y2={padT + innerH}
                stroke="var(--fg-4)"
                strokeDasharray="3 3"
              />
              {series.map((s) => (
                <circle
                  key={s.key}
                  cx={x(hover)}
                  cy={y(Number(data[hover][s.key] ?? 0))}
                  r={4.5}
                  fill="var(--surface)"
                  stroke={s.color}
                  strokeWidth={2.2}
                />
              ))}
            </g>
          )}
          {nav.pos && <rect {...ringRect(x(nav.pos.i) - 7, padT, 14, innerH, { rx: 7 })} />}
        </svg>
      )}
      {markers?.map((m, i) =>
        width > 0 ? (
          <span
            key={i}
            className="absolute -translate-x-1/2 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-fg-2 shadow-btn"
            style={{ left: x(m.index), top: padT - 4 }}
          >
            {m.label}
          </span>
        ) : null,
      )}
      {hover != null && width > 0 && (
        <Tooltip
          x={x(hover)}
          y={y(Math.max(...series.map((s) => Number(data[hover][s.key] ?? 0))))}
          containerWidth={width}
          title={String(data[hover][xKey])}
          rows={series.map((s) => ({
            label: s.label,
            color: s.color,
            value: fmtTip(Number(data[hover][s.key] ?? 0)),
          }))}
        />
      )}
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function areaChartToRows(data: Record<string, number | string>[], series: LineSeries[], xKey = 'x') {
  return data.map((d) => {
    const row: Record<string, string | number> = { [xKey]: String(d[xKey]) }
    for (const s of series) row[s.label] = Number(d[s.key] ?? 0)
    return row
  })
}

/* ------------------------------------------------------------------ */
/*  Sparkline                                                         */
/* ------------------------------------------------------------------ */

/** Micro-chart, comfortable to a few hundred values. Read out as first / last / range via `aria-label`. */
export function Sparkline({
  values,
  color = 'var(--accent)',
  width = 80,
  height = 24,
  area = false,
  strokeWidth = 1.75,
  className,
  ariaLabel,
}: {
  values: number[]
  color?: string
  width?: number
  height?: number
  area?: boolean
  strokeWidth?: number
  className?: string
  ariaLabel?: string
}) {
  const gid = useId().replace(/:/g, '')
  const [lo, hi] = minMax(values)
  const pts: Pt[] = values.map((v, i) => [
    (i / (values.length - 1)) * width,
    height - 2 - ((v - lo) / (hi - lo || 1)) * (height - 4),
  ])
  const d = smoothPath(pts)
  const label =
    ariaLabel ??
    (values.length
      ? `Trend of ${values.length} values, from ${values[0]} to ${values[values.length - 1]} (low ${lo}, high ${hi})`
      : 'Empty trend')
  return (
    <svg role="img" aria-label={label} width={width} height={height} className={cn('overflow-visible', className)}>
      {area && (
        <>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.25} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={`${d}L${width},${height}L0,${height}Z`} fill={`url(#${gid})`} />
        </>
      )}
      <path d={d} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function sparklineToRows(values: number[]) {
  return values.map((value, index) => ({ index, value }))
}

/** ECG-like heartbeat glyph used beside headline percentages. Decorative (hidden from screen readers). */
export function Pulse({ color = 'var(--green)', width = 70, height = 22 }: { color?: string; width?: number; height?: number }) {
  const m = height / 2
  const d = `M0,${m} L${width * 0.3},${m} L${width * 0.38},${m - 2} L${width * 0.45},${height - 1} L${width * 0.53},1 L${width * 0.6},${m + 3} L${width * 0.66},${m} L${width},${m}`
  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
