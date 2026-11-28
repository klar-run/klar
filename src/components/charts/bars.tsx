import { isValidElement, useState, type ReactNode } from 'react'
import { ArrowUp } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from './a11y'
import { formatter } from './basic/core'
import { markHover, ringRect, useChartNav } from './bi/interaction'

/** Plain text of a ReactNode label (for aria-labels, tables and CSV). */
function textOf(n: ReactNode): string {
  if (n == null || typeof n === 'boolean') return ''
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  if (Array.isArray(n)) return n.map(textOf).join('')
  if (isValidElement<{ children?: ReactNode }>(n)) return textOf(n.props.children)
  return ''
}

/** Max without spreading (spread throws on very large arrays). */
function maxOf(values: number[], floor = -Infinity) {
  let m = floor
  for (const v of values) if (v > m) m = v
  return m
}

/* ------------------------------------------------------------------ */
/*  HatchColumns: tall columns on a hatched track with the value as a */
/*  solid fill, optional dashed target line and a callout pin.        */
/*  (Tessera "Team performance", Insights "Conversion")               */
/* ------------------------------------------------------------------ */

export interface HatchColumn {
  label: ReactNode
  value: number // 0..100
  color: string
  /** Text drawn inside the bottom of the fill. Defaults to `${value}%`. */
  display?: ReactNode
  /** Small pill pinned above the fill, e.g. "↑ 12%". */
  callout?: ReactNode
  /** Label shown in a floating chip at the fill top, Insights-style. */
  chip?: ReactNode
  textColor?: string
  highlight?: boolean
}

/**
 * Comfortable with 2–12 columns (each is a flex child; past ~20 they get too thin to read).
 * HTML, not SVG: PNG/SVG export does not capture it; use `hatchColumnsToRows` for CSV.
 */
export function HatchColumns({
  data,
  height = 250,
  target,
  targetLabel,
  gap = 14,
  radius = 10,
  axis,
  fillStyle = 'solid',
  className,
  locale,
  ariaLabel,
}: {
  data: HatchColumn[]
  height?: number
  target?: number
  targetLabel?: ReactNode
  gap?: number
  radius?: number
  /** Show a 0–100% y axis on the left. */
  axis?: boolean
  /** "gradient" fades the fill downward (Insights highlight bar). */
  fillStyle?: 'solid' | 'gradient'
  className?: string
  /** Formats the default value text and axis ticks (default: "12%" as today). */
  locale?: string
  ariaLabel?: string
}) {
  const pct = (v: number) => (locale ? formatter(locale).percent(v / 100, Number.isInteger(v) ? 0 : 1) : `${v}%`)
  const rows = hatchColumnsToRows(data)
  const label = ariaLabel ?? `Columns: ${rows.map((r) => `${r.label} ${pct(r.value)}`).join(', ')}${target != null ? `; target ${pct(target)}` : ''}`
  return (
    <div role="figure" aria-label={label} className={cn('flex flex-col', className)}>
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'label', label: 'Column' },
          { key: 'value', label: 'Value', format: (v) => pct(Number(v)) },
        ]}
        rows={rows}
      />
      <div className="flex">
        {axis && (
          <div
            className="relative mr-3 w-9 shrink-0 text-right text-[11.5px] text-fg-3"
            style={{ height }}
          >
            {[100, 50, 25, 0].map((t) => (
              <span
                key={t}
                className="num absolute right-0 -translate-y-1/2"
                style={{ top: `${100 - t}%` }}
              >
                {pct(t)}
              </span>
            ))}
            {target != null && (
              <span
                className="num absolute right-0 -translate-y-1/2 rounded-full bg-orange px-1.5 py-0.5 text-[10.5px] font-semibold text-white"
                style={{ top: `${100 - target}%` }}
              >
                {pct(target)}
              </span>
            )}
          </div>
        )}
        <div className="relative flex flex-1 items-end" style={{ height, gap }}>
          {target != null && (
            <div
              className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
              style={{ bottom: `${target}%` }}
            >
              <div
                className="h-0 flex-1 border-t-[1.5px] border-dashed"
                style={{ borderColor: axis ? 'var(--orange)' : 'var(--fg-4)' }}
              />
              {targetLabel && (
                <span className="ml-1 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10.5px] whitespace-nowrap text-fg-2 shadow-btn">
                  {targetLabel}
                </span>
              )}
            </div>
          )}
          {data.map((d, i) => {
            const textColor = d.textColor ?? (d.value > 20 ? '#fff' : 'var(--fg)')
            return (
              <div key={i} className="relative h-full flex-1">
                <div
                  className="hatch absolute inset-0 border border-border/60 bg-surface-2/60"
                  style={{ borderRadius: radius }}
                />
                <div
                  className="anim-grow-y absolute inset-x-0 bottom-0 flex items-end overflow-hidden"
                  style={{
                    height: `${Math.max(d.value, 0)}%`,
                    borderRadius: radius,
                    background:
                      fillStyle === 'gradient'
                        ? `linear-gradient(180deg, ${d.color}, color-mix(in oklab, ${d.color} 25%, transparent))`
                        : d.color,
                    animationDelay: `${i * 70}ms`,
                  }}
                >
                  {!d.chip && (
                    <span
                      className="num px-3 pb-2.5 text-[13px] font-semibold"
                      style={{ color: textColor }}
                    >
                      {d.display ?? pct(d.value)}
                    </span>
                  )}
                </div>
                {d.chip && (
                  <div
                    className="absolute inset-x-1.5 z-20 flex justify-center"
                    style={{ bottom: `calc(${d.value}% - 18px)` }}
                  >
                    <span
                      className={cn(
                        'num inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[14px] font-semibold whitespace-nowrap shadow-btn',
                        d.highlight
                          ? 'text-white'
                          : 'border border-border bg-surface text-fg',
                      )}
                      style={d.highlight ? { background: d.color } : undefined}
                    >
                      {d.chip}
                    </span>
                  </div>
                )}
                {d.callout && (
                  <div
                    className="absolute inset-x-0 z-20 flex justify-center"
                    style={{ bottom: `calc(${d.value}% + 8px)` }}
                  >
                    <span className="relative inline-flex items-center gap-0.5 rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-fg shadow-pop">
                      {d.callout}
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-3 flex" style={{ gap, marginLeft: axis ? 48 : 0 }}>
        {data.map((d, i) => (
          <div
            key={i}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 text-[13px]',
              d.highlight ? 'font-semibold text-fg' : 'text-fg-2',
            )}
          >
            {d.label}
          </div>
        ))}
      </div>
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function hatchColumnsToRows(data: HatchColumn[]) {
  return data.map((d) => ({ label: textOf(d.label), value: d.value }))
}

export const Up = ({ children }: { children: ReactNode }) => (
  <>
    <ArrowUp size={10} strokeWidth={3} />
    {children}
  </>
)

/* ------------------------------------------------------------------ */
/*  SegmentMeter: big % labels over guide lines that drop to a thick  */
/*  segmented bar. (Tessera "Cycle capacity", Insights "Mix")         */
/* ------------------------------------------------------------------ */

export interface Segment {
  label: string
  value: number
  color: string
  /** Secondary label next to the %, e.g. "120h". */
  detail?: ReactNode
  /** Draw the label column above this segment. Default true. */
  showLabel?: boolean
}

/** Comfortable with 2–6 segments (labels need room above each one). */
export function SegmentMeter({
  segments,
  height = 150,
  barHeight = 12,
  hatchRemainder = true,
  className,
  locale,
  ariaLabel,
}: {
  segments: Segment[]
  height?: number
  barHeight?: number
  hatchRemainder?: boolean
  className?: string
  /** Formats the % labels (default "42%" as today). */
  locale?: string
  ariaLabel?: string
}) {
  const total = segments.reduce((a, s) => a + s.value, 0)
  const pctText = (p: number) => (locale ? formatter(locale).percent(Math.round(p) / 100) : `${Math.round(p)}%`)
  const rows = segmentMeterToRows(segments)
  const label = ariaLabel ?? `Split: ${rows.map((r) => `${r.label} ${pctText(r.share * 100)}`).join(', ')}`
  return (
    <div role="figure" aria-label={label} className={cn('relative', className)} style={{ height }}>
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'label', label: 'Segment' },
          { key: 'value', label: 'Value' },
          { key: 'share', label: 'Share', format: (v) => pctText(Number(v) * 100) },
        ]}
        rows={rows}
      />
      <div className="absolute inset-x-0 top-0 bottom-0 flex gap-1">
        {segments.map((s, i) => {
          const pct = (s.value / total) * 100
          return (
            <div key={i} className="relative flex min-w-0 flex-col" style={{ width: `${pct}%` }}>
              {s.showLabel !== false && (
                <>
                  <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="num text-[17px] font-semibold text-fg">{pctText(pct)}</span>
                    {s.detail && <span className="num text-xs text-fg-3">{s.detail}</span>}
                  </div>
                  <div className="ml-[1px] w-px flex-1 bg-border-strong" />
                </>
              )}
              {s.showLabel === false && <div className="flex-1" />}
              <div
                className={cn('anim-grow-x relative rounded-full', hatchRemainder && i === segments.length - 1 && s.color === 'hatch' && 'hatch bg-surface-3')}
                style={{
                  height: barHeight,
                  background: s.color === 'hatch' ? undefined : s.color,
                  animationDelay: `${i * 90}ms`,
                }}
              />
            </div>
          )
        })}
      </div>
      {hatchRemainder && (
        <div
          className="hatch pointer-events-none absolute inset-x-0 -z-0 rounded-full opacity-70"
          style={{ bottom: -6, height: barHeight + 12 }}
        />
      )}
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function segmentMeterToRows(segments: Segment[]) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1
  return segments.map((s) => ({ label: s.label, value: s.value, share: s.value / total }))
}

/* ------------------------------------------------------------------ */
/*  StackBar: thin 100% horizontal bar with gaps between segments.    */
/* ------------------------------------------------------------------ */

/** Micro-chart: comfortable with up to ~10 segments. Labelled for screen readers via `aria-label`. */
export function StackBar({
  segments,
  height = 10,
  gap = 3,
  className,
  ariaLabel,
}: {
  segments: { value: number; color: string; label?: string }[]
  height?: number
  gap?: number
  className?: string
  ariaLabel?: string
}) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1
  const label =
    ariaLabel ?? stackBarToRows(segments).map((r) => `${r.label}: ${r.value} (${Math.round(r.share * 100)}%)`).join(', ')
  return (
    <div role="img" aria-label={label} className={cn('flex w-full', className)} style={{ gap, height }}>
      {segments.map((s, i) => (
        <div
          key={i}
          title={s.label}
          className="anim-grow-x h-full min-w-[3px] rounded-full"
          style={{ flexGrow: s.value / total, flexBasis: 0, background: s.color, animationDelay: `${i * 60}ms` }}
        />
      ))}
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function stackBarToRows(segments: { value: number; label?: string }[]) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1
  return segments.map((s, i) => ({ label: s.label ?? `Segment ${i + 1}`, value: s.value, share: s.value / total }))
}

/* ------------------------------------------------------------------ */
/*  PillMeter: four small vertical pills, n filled (Insights table)   */
/* ------------------------------------------------------------------ */

/** Micro-chart for one 0..1 value. */
export function PillMeter({
  value,
  count = 4,
  colors = ['var(--lime)', 'var(--lime)', 'var(--lime)', 'var(--lime)'],
  className,
  ariaLabel,
}: {
  /** 0..1 */
  value: number
  count?: number
  colors?: string[]
  className?: string
  ariaLabel?: string
}) {
  const filled = Math.max(1, Math.round(value * count))
  return (
    <span role="img" aria-label={ariaLabel ?? `${filled} of ${count}`} className={cn('inline-flex items-center gap-[3px]', className)}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="h-[18px] w-[6px] rounded-full"
          style={{ background: i < filled ? colors[i % colors.length] : 'var(--surface-4)' }}
        />
      ))}
    </span>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function pillMeterToRows(value: number, count = 4) {
  return [{ value, filled: Math.max(1, Math.round(value * count)), count }]
}

/* ------------------------------------------------------------------ */
/*  BarChart: vertical bars (single or stacked) with axis + tooltip.  */
/* ------------------------------------------------------------------ */

export interface BarSeries {
  key: string
  label: string
  color: string
}

/**
 * Comfortable up to ~60 periods × 6 series; beyond that bars get thinner than a pixel
 * and labels collide (aggregate first). Tap or hover a period for the readout;
 * focus the chart and use ←/→, Home/End, Esc.
 */
export function BarChart({
  data,
  series,
  height = 220,
  stacked = true,
  barRadius = 6,
  yTicks = 4,
  formatY: formatYProp,
  formatTooltip,
  xKey = 'x',
  highlightIndex,
  barWidth = 0.62,
  className,
  locale,
  currency,
  ariaLabel,
}: {
  data: Record<string, number | string>[]
  series: BarSeries[]
  height?: number
  stacked?: boolean
  barRadius?: number
  yTicks?: number
  formatY?: (v: number) => string
  formatTooltip?: (v: number) => string
  xKey?: string
  highlightIndex?: number
  /** Fraction of the slot the bar group occupies. */
  barWidth?: number
  className?: string
  /** Locale for the default number format (default: plain rounded integers, as today). */
  locale?: string
  currency?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const formatY = formatYProp ?? (locale ? (v: number) => formatter(locale, currency).number(v) : (v: number) => String(Math.round(v)))
  const nav = useChartNav({ count: data.length, onMove: (p) => setHover(p.i), onClear: () => setHover(null), start: hover != null ? { i: hover, j: 0 } : null })
  const padL = 40
  const padB = 24
  const padT = 8
  const innerW = Math.max(0, width - padL)
  const innerH = height - padB - padT
  const totals = data.map((d) =>
    stacked
      ? series.reduce((a, s) => a + Number(d[s.key] ?? 0), 0)
      : Math.max(...series.map((s) => Number(d[s.key] ?? 0))),
  )
  const max = niceMax(maxOf(totals, 1))
  const slot = innerW / data.length
  const bw = slot * barWidth
  const fmtTip = formatTooltip ?? formatY
  const rows = barChartToRows(data, series, xKey)
  const label = ariaLabel ?? `Bar chart of ${series.map((s) => s.label).join(', ')} across ${data.length} periods`

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      className={cn('relative w-full', className)}
      {...nav.root}
      style={{ height, ...nav.root.style }}
    >
      <ChartDataTable
        caption={label}
        columns={[{ key: xKey, label: xKey }, ...series.map((s) => ({ key: s.label, label: s.label, format: (v: unknown) => fmtTip(Number(v)) }))]}
        rows={rows}
      />
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible" aria-hidden>
          {Array.from({ length: yTicks + 1 }, (_, i) => {
            const v = (max / yTicks) * i
            const y = padT + innerH - (v / max) * innerH
            return (
              <g key={i}>
                <line
                  x1={padL}
                  x2={width}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={i === 0 ? undefined : '3 4'}
                />
                <text x={padL - 10} y={y + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {formatY(v)}
                </text>
              </g>
            )
          })}
          {data.map((d, i) => {
            const x0 = padL + slot * i + (slot - bw) / 2
            const dim = (hover != null && hover !== i) || (highlightIndex != null && highlightIndex !== i && hover == null)
            let acc = 0
            return (
              <g
                key={i}
                {...markHover(setHover, i)}
                style={{ opacity: dim ? 0.45 : 1, transition: 'opacity .15s' }}
              >
                <rect x={padL + slot * i} y={padT} width={slot} height={innerH} fill="transparent" />
                {series.map((s, si) => {
                  const v = Number(d[s.key] ?? 0)
                  const h = (v / max) * innerH
                  if (stacked) {
                    const y = padT + innerH - acc - h
                    acc += h
                    const top = si === series.length - 1
                    return (
                      <rect
                        key={s.key}
                        x={x0}
                        y={y}
                        width={bw}
                        height={Math.max(0, h - (top ? 0 : 2))}
                        rx={top ? Math.min(barRadius, bw / 2) : 2}
                        fill={s.color}
                        className="anim-grow-y"
                        style={{ transformBox: 'fill-box', animationDelay: `${i * 25}ms` }}
                      />
                    )
                  }
                  const gw = bw / series.length
                  return (
                    <rect
                      key={s.key}
                      x={x0 + gw * si + 1}
                      y={padT + innerH - h}
                      width={gw - 2}
                      height={h}
                      rx={Math.min(barRadius, gw / 2)}
                      fill={s.color}
                      className="anim-grow-y"
                      style={{ transformBox: 'fill-box', animationDelay: `${i * 25}ms` }}
                    />
                  )
                })}
                <text
                  x={x0 + bw / 2}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-fg-3 text-[11px]"
                >
                  {String(d[xKey])}
                </text>
              </g>
            )
          })}
          {nav.pos && <rect {...ringRect(padL + slot * nav.pos.i + 1, padT, slot - 2, innerH, { rx: 6 })} />}
        </svg>
      )}
      {hover != null && width > 0 && (
        <Tooltip
          x={padL + slot * hover + slot / 2}
          y={padT + innerH - (totals[hover] / max) * innerH}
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
export function barChartToRows(data: Record<string, number | string>[], series: BarSeries[], xKey = 'x') {
  return data.map((d) => {
    const row: Record<string, string | number> = { [xKey]: String(d[xKey]) }
    for (const s of series) row[s.label] = Number(d[s.key] ?? 0)
    return row
  })
}

// oxlint-disable-next-line react/only-export-components -- shared scale helper used by lines/matrix
export function niceMax(v: number) {
  const exp = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / exp
  const nice = f <= 1 ? 1 : f <= 1.5 ? 1.5 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 3 ? 3 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 6 ? 6 : f <= 8 ? 8 : 10
  return nice * exp
}

export function Tooltip({
  x,
  y,
  title,
  rows,
  containerWidth,
}: {
  x: number
  y: number
  title: ReactNode
  rows: { label: ReactNode; value: ReactNode; color?: string }[]
  containerWidth: number
}) {
  const flip = x > containerWidth - 170
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-30 min-w-[150px] rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
      style={{
        left: x,
        top: y,
        transform: `translate(${flip ? 'calc(-100% - 12px)' : '12px'}, -50%)`,
      }}
    >
      <div className="mb-1.5 text-[11.5px] font-medium text-fg-3">{title}</div>
      <div className="flex flex-col gap-1">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between gap-4 text-[12.5px]">
            <span className="flex items-center gap-1.5 text-fg-2">
              {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className="num font-semibold text-fg">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
