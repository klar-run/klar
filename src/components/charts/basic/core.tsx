/**
 * Shared foundation for the basic charts: scales, ticks, locale-aware formatting,
 * pointer (mouse + touch + pen) hover tracking, axes, legend and tooltip.
 * Advanced charts can use it too.
 */
import { useCallback, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/* ------------------------------------------------------------------ */
/*  Scales and ticks                                                  */
/* ------------------------------------------------------------------ */

export interface LinearScale {
  (v: number): number
  invert: (px: number) => number
  domain: [number, number]
  range: [number, number]
  ticks: number[]
}

/** "Nice" tick values covering [min, max] with about `count` steps. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!isFinite(min) || !isFinite(max)) return [0]
  if (min === max) {
    max = min + (Math.abs(min) || 1)
  }
  const span = max - min
  const raw = span / Math.max(1, count)
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / mag
  const step = (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1) * mag
  const start = Math.floor(min / step) * step
  const end = Math.ceil(max / step) * step
  const out: number[] = []
  for (let v = start; v <= end + step * 1e-6; v += step) out.push(+v.toPrecision(12))
  return out
}

/**
 * Linear scale. With `nice` (default) the domain is widened to round tick values.
 * `zero` forces the domain to include 0 (right for bars, optional for lines).
 */
export function linearScale(
  domain: [number, number],
  range: [number, number],
  { nice = true, zero = false, ticks = 5 }: { nice?: boolean; zero?: boolean; ticks?: number } = {},
): LinearScale {
  let [d0, d1] = domain
  if (zero) {
    d0 = Math.min(0, d0)
    d1 = Math.max(0, d1)
  }
  let t = niceTicks(d0, d1, ticks)
  if (nice) {
    d0 = t[0]
    d1 = t[t.length - 1]
  } else {
    t = t.filter((v) => v >= d0 - 1e-9 && v <= d1 + 1e-9)
  }
  const [r0, r1] = range
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0)
  const scale = ((v: number) => r0 + (v - d0) * k) as LinearScale
  scale.invert = (px) => (k === 0 ? d0 : d0 + (px - r0) / k)
  scale.domain = [d0, d1]
  scale.range = [r0, r1]
  scale.ticks = t
  return scale
}

export interface BandScale {
  (i: number): number
  bandwidth: number
  step: number
  /** Index of the band containing a pixel position (clamped). */
  indexAt: (px: number) => number
}

/** Evenly spaced bands for `count` categories; `padding` is the gap fraction per step. */
export function bandScale(count: number, range: [number, number], padding = 0.3): BandScale {
  const [r0, r1] = range
  const step = count > 0 ? (r1 - r0) / count : 0
  const bandwidth = step * (1 - padding)
  const scale = ((i: number) => r0 + step * i + (step - bandwidth) / 2) as BandScale
  scale.bandwidth = bandwidth
  scale.step = step
  scale.indexAt = (px) => Math.max(0, Math.min(count - 1, Math.floor((px - r0) / (step || 1))))
  return scale
}

export const extent = (values: number[]): [number, number] => {
  let lo = Infinity
  let hi = -Infinity
  for (const v of values) {
    if (v == null || !isFinite(v)) continue
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  return lo === Infinity ? [0, 1] : [lo, hi]
}

/* ------------------------------------------------------------------ */
/*  Locale-aware formatting                                           */
/* ------------------------------------------------------------------ */

export interface Formatter {
  /** 12,480 */
  number: (v: number, digits?: number) => string
  /** 12.5K, 3.2M */
  compact: (v: number) => string
  /** 34.5% from 0.345 */
  percent: (v: number, digits?: number) => string
  currency: (v: number, digits?: number) => string
  /** $1.2M */
  currencyCompact: (v: number) => string
  /** Signed: +4.2 / −4.2 */
  delta: (v: number, digits?: number) => string
  date: (d: Date | string | number, opts?: Intl.DateTimeFormatOptions) => string
}

const cache = new Map<string, Formatter>()

/**
 * Formatter bound to a locale and currency. Pass `locale` to any basic chart to
 * localise every label, e.g. `formatter('de-DE', 'EUR').currency(1234.5)` → "1.234,50 €".
 */
export function formatter(locale = 'en-US', currency = 'USD'): Formatter {
  const key = `${locale}|${currency}`
  const hit = cache.get(key)
  if (hit) return hit
  const nf = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, o)
  const compact = nf({ notation: 'compact', maximumFractionDigits: 1 })
  const curCompact = nf({ style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 })
  const f: Formatter = {
    number: (v, digits = 0) => nf({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v),
    compact: (v) => compact.format(v),
    percent: (v, digits = 0) => nf({ style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v),
    currency: (v, digits = 0) => nf({ style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v),
    currencyCompact: (v) => curCompact.format(v),
    delta: (v, digits = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(v)),
    date: (d, opts = { month: 'short', day: 'numeric' }) => new Intl.DateTimeFormat(locale, opts).format(new Date(d)),
  }
  cache.set(key, f)
  return f
}

/* ------------------------------------------------------------------ */
/*  Pointer hover (mouse, touch and pen)                              */
/* ------------------------------------------------------------------ */

export interface HoverPoint {
  /** Position inside the element, in its own (unscaled) pixels. */
  x: number
  y: number
}

/**
 * Tracks the pointer over a chart for mouse, touch and pen alike.
 * Spread `bind` on the plot container. On touch, a tap or drag shows the readout
 * and it stays until the next tap elsewhere; on mouse it clears on leave.
 */
export function usePointerHover<T extends HTMLElement | SVGElement = HTMLDivElement>() {
  const [point, setPoint] = useState<HoverPoint | null>(null)
  const touch = useRef(false)

  const locate = useCallback((e: PointerEvent<T>) => {
    const el = e.currentTarget as unknown as HTMLElement
    const r = el.getBoundingClientRect()
    // Compensate for ancestor CSS transforms (scaled previews).
    const sx = el.offsetWidth ? r.width / el.offsetWidth : 1
    const sy = el.offsetHeight ? r.height / el.offsetHeight : 1
    setPoint({ x: (e.clientX - r.left) / (sx || 1), y: (e.clientY - r.top) / (sy || 1) })
  }, [])

  const bind = {
    onPointerDown: (e: PointerEvent<T>) => {
      touch.current = e.pointerType !== 'mouse'
      locate(e)
    },
    onPointerMove: (e: PointerEvent<T>) => {
      if (e.pointerType === 'mouse' || e.buttons > 0 || e.pressure > 0) locate(e)
    },
    onPointerLeave: (e: PointerEvent<T>) => {
      if (e.pointerType === 'mouse') setPoint(null)
    },
    onPointerCancel: () => setPoint(null),
    style: { touchAction: 'pan-y' } as CSSProperties,
  }
  return { point, bind, clear: () => setPoint(null), isTouch: touch }
}

/* ------------------------------------------------------------------ */
/*  Axes (SVG)                                                        */
/* ------------------------------------------------------------------ */

/** Horizontal gridlines with value labels on the left. */
export function AxisY({
  scale,
  x0,
  x1,
  format = String,
  grid = true,
  side = 'left',
  label,
}: {
  scale: LinearScale
  /** Left and right pixel edges of the plot. */
  x0: number
  x1: number
  format?: (v: number) => string
  grid?: boolean
  side?: 'left' | 'right'
  label?: string
}) {
  return (
    <g aria-hidden>
      {scale.ticks.map((t) => {
        const y = scale(t)
        const zero = t === 0
        return (
          <g key={t}>
            {grid && (
              <line
                x1={x0}
                x2={x1}
                y1={y}
                y2={y}
                stroke={zero ? 'var(--border-strong)' : 'var(--border)'}
                strokeDasharray={zero || t === scale.ticks[0] ? undefined : '3 4'}
              />
            )}
            <text
              x={side === 'left' ? x0 - 10 : x1 + 10}
              y={y + 4}
              textAnchor={side === 'left' ? 'end' : 'start'}
              className="num fill-fg-3 text-[11px]"
            >
              {format(t)}
            </text>
          </g>
        )
      })}
      {label && (
        <text x={side === 'left' ? x0 - 10 : x1 + 10} y={scale.range[1] - 12} textAnchor={side === 'left' ? 'end' : 'start'} className="fill-fg-4 text-[10.5px]">
          {label}
        </text>
      )}
    </g>
  )
}

/** Category or tick labels under the plot. Skips labels that would collide. */
export function AxisX({
  labels,
  y,
  minGap = 8,
  charWidth = 6.2,
}: {
  labels: { x: number; text: string; anchor?: 'start' | 'middle' | 'end' }[]
  y: number
  minGap?: number
  charWidth?: number
}) {
  let lastEnd = -Infinity
  return (
    <g aria-hidden>
      {labels.map((l, i) => {
        const w = l.text.length * charWidth
        const start = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2
        if (start < lastEnd + minGap) return null
        lastEnd = start + w
        return (
          <text key={i} x={l.x} y={y} textAnchor={l.anchor ?? 'middle'} className="fill-fg-3 text-[11px]">
            {l.text}
          </text>
        )
      })}
    </g>
  )
}

/* ------------------------------------------------------------------ */
/*  Legend and tooltip (HTML)                                         */
/* ------------------------------------------------------------------ */

export interface LegendItem {
  id: string
  label: ReactNode
  color: string
  value?: ReactNode
  /** line | bar | dot | dash */
  mark?: 'line' | 'bar' | 'dot' | 'dash'
}

/** Legend whose items can be hovered (to highlight) and clicked (to toggle). */
export function ChartLegend({
  items,
  active,
  hidden,
  onHover,
  onToggle,
  className,
}: {
  items: LegendItem[]
  active?: string | null
  hidden?: Set<string>
  onHover?: (id: string | null) => void
  onToggle?: (id: string) => void
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-fg-2', className)}>
      {items.map((it) => {
        const off = hidden?.has(it.id)
        const dim = active != null && active !== it.id
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={onToggle ? !off : undefined}
            onPointerEnter={() => onHover?.(it.id)}
            onPointerLeave={() => onHover?.(null)}
            onFocus={() => onHover?.(it.id)}
            onBlur={() => onHover?.(null)}
            onClick={() => onToggle?.(it.id)}
            className={cn('inline-flex items-center gap-1.5 rounded-md transition-opacity', (dim || off) && 'opacity-40', !onToggle && 'cursor-default')}
          >
            <span
              className={cn(
                'shrink-0',
                it.mark === 'line' ? 'h-[2.5px] w-3.5 rounded-full' : it.mark === 'dash' ? 'h-0 w-3.5 border-t-2 border-dashed' : it.mark === 'bar' ? 'size-2.5 rounded-[3px]' : 'size-2 rounded-full',
              )}
              style={it.mark === 'dash' ? { borderColor: it.color } : { background: it.color }}
            />
            <span className={off ? 'line-through' : undefined}>{it.label}</span>
            {it.value != null && <span className="num text-fg-3">{it.value}</span>}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Tooltip card positioned inside a `relative` chart container. It flips to stay
 * inside `containerWidth` and never captures the pointer.
 */
export function ChartTooltip({
  x,
  y,
  containerWidth,
  title,
  rows,
  footer,
  width = 170,
}: {
  x: number
  y: number
  containerWidth: number
  title?: ReactNode
  rows: { label: ReactNode; value: ReactNode; color?: string; strong?: boolean }[]
  footer?: ReactNode
  width?: number
}) {
  const flip = x > containerWidth - width - 24
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-30 rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
      style={{ left: x, top: Math.max(0, y), minWidth: width - 20, transform: `translate(${flip ? 'calc(-100% - 12px)' : '12px'}, -50%)` }}
    >
      {title != null && <div className="mb-1.5 text-[11.5px] font-medium text-fg-3">{title}</div>}
      <div className="flex flex-col gap-1">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between gap-5 text-[12.5px]">
            <span className="flex items-center gap-1.5 text-fg-2">
              {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className={cn('num text-fg', r.strong === false ? 'font-medium' : 'font-semibold')}>{r.value}</span>
          </div>
        ))}
      </div>
      {footer != null && <div className="mt-2 border-t border-border pt-1.5 text-[11.5px] text-fg-3">{footer}</div>}
    </div>
  )
}

/** Default categorical palette, in order. */
export const PALETTE = ['var(--blue)', 'var(--orange)', 'var(--teal)', 'var(--violet)', 'var(--pink)', 'var(--amber)', 'var(--green)', 'var(--sky)']
