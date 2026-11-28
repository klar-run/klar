import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, ChartTooltip, formatter } from './core'
import { FOCUS_RING, NEUTRAL, barPath, clamp, spacedTicks, tableColumns, textW, truncate, useChartHover, valueFormat, xScale, type ChartUnit } from './util-a'

export interface HorizontalBarDatum {
  /** Stable key; falls back to the label. */
  id?: string
  label: string
  value: number
  /** Comparison value drawn as a tick: a target, a budget or the previous period. */
  compare?: number
  color?: string
}

export interface HorizontalBarProps {
  data: HorizontalBarDatum[]
  /** Fixed height. Leave out and the chart is as tall as its rows need. */
  height?: number
  sort?: 'desc' | 'asc' | 'none'
  /** `id` (or label) of the bar to emphasise; the rest go neutral. */
  highlight?: string
  /** Name of the bar's measure in the readout, e.g. "This quarter". */
  valueLabel?: string
  /** Name of the comparison tick, e.g. "Target" or "Last year". */
  compareLabel?: string
  /** Show 1, 2, 3… before each label. */
  rank?: boolean
  /** Where category labels sit: beside the bar, on their own line above it, or chosen by width. */
  labels?: 'left' | 'above' | 'auto'
  /** Widest a label column may get before labels are cut with an ellipsis. */
  maxLabelWidth?: number
  valueLabels?: boolean
  /** Value axis with gridlines. */
  axis?: boolean
  color?: string
  unit?: ChartUnit
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Flat rows for CSV export or a data table. */
export function horizontalBarToRows(data: HorizontalBarDatum[], compareLabel = 'compare'): Record<string, unknown>[] {
  const withCompare = data.some((d) => d.compare != null)
  return data.map((d) => ({ label: d.label, value: d.value, ...(withCompare ? { [compareLabel]: d.compare ?? null } : {}) }))
}

/**
 * Ranked horizontal bars for categories with long names. Labels are cut to fit
 * (or move above the bar on narrow widths), each bar carries its value, an
 * optional tick marks a comparison such as a target or last year, and one bar
 * can be highlighted. Negative values grow left from the zero line.
 * Data: `{ label, value, compare?, id?, color? }[]`. Meant for up to a few
 * hundred rows; beyond that, aggregate the tail into an "Other" row first.
 */
export function HorizontalBar({
  data,
  height,
  sort = 'desc',
  highlight,
  valueLabel = 'Value',
  compareLabel = 'Target',
  rank = false,
  labels = 'auto',
  maxLabelWidth,
  valueLabels = true,
  axis = true,
  color = 'var(--accent)',
  unit = 'number',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Horizontal bar chart',
}: HorizontalBarProps) {
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const rows = useMemo(() => {
    const clean = data.filter((d) => d.value != null && isFinite(d.value)).map((d) => ({ ...d, id: d.id ?? d.label }))
    return sort === 'none' ? clean : [...clean].sort((a, b) => (sort === 'desc' ? b.value - a.value : a.value - b.value))
  }, [data, sort])
  const n = rows.length
  const hover = useChartHover(n, { axis: 'y' })
  const vf = valueFormat(f, unit, rows.flatMap((d) => (d.compare != null ? [d.value, d.compare] : [d.value])), format)

  const above = labels === 'above' || (labels === 'auto' && width > 0 && width < 440)
  const hasCompare = rows.some((d) => d.compare != null)
  const hasNeg = rows.some((d) => d.value < 0)
  const padT = hasCompare ? 22 : 2
  const axisH = axis ? 26 : 2
  const rowH = height ? Math.max(above ? 34 : 18, (height - padT - axisH) / Math.max(1, n)) : above ? 46 : 34
  const total = height ?? (n === 0 ? 120 : Math.round(padT + n * rowH + axisH))
  const barH = above ? Math.min(10, rowH - 26) : Math.min(22, Math.max(6, Math.round(rowH * 0.58)))

  /* ---- columns ---- */
  const rankW = rank ? textW(String(n), 11) + 12 : 0
  const labelMax = maxLabelWidth ?? clamp(width * 0.42, 90, 260)
  const labelW = above ? 0 : Math.min(labelMax, Math.max(0, ...rows.map((d) => textW(d.label, 12, d.id === highlight ? 600 : 400)))) + rankW
  const valW = valueLabels && !above ? Math.max(0, ...rows.map((d) => textW(vf.short(d.value), 11.5, 600))) + 12 : 6
  const left = above ? 0 : labelW + 14 + (hasNeg ? valW : 0)
  const right = Math.max(left + 20, width - valW)
  const lo = Math.min(0, ...rows.flatMap((d) => [d.value, d.compare ?? 0]))
  const hi = Math.max(0, ...rows.flatMap((d) => [d.value, d.compare ?? 0]))
  const x = xScale([lo, hi === lo ? lo + 1 : hi], left, right, { zero: true, ticks: width < 520 ? 3 : 5 })
  const tick = vf.axis(x.ticks)
  const zeroX = x(0)
  const plotBottom = padT + n * rowH

  /* ---- hover ---- */
  const py = hover.point?.y
  const idx = n === 0 ? null : py != null ? (py >= padT && py <= plotBottom ? clamp(Math.floor((py - padT) / rowH), 0, n - 1) : null) : (hover.key?.i ?? null)
  const hd = idx != null ? rows[idx] : null

  const tableRows = useMemo(() => horizontalBarToRows(rows, compareLabel), [rows, compareLabel])
  const summary = n === 0 ? emptyLabel : `${n} bars. Highest: ${rows.reduce((a, b) => (b.value > a.value ? b : a)).label}.`

  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to read values.`} className={cn('relative', FOCUS_RING)} {...hover.bind} style={{ ...hover.bind.style, height: total }}>
        {width > 0 && n > 0 && (
          <svg width={width} height={total} overflow="visible" className="block">
            {/* grid */}
            {axis &&
              x.ticks.map((t) => (
                <line key={t} x1={x(t)} x2={x(t)} y1={padT} y2={plotBottom + 4} stroke={t === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={t === 0 ? undefined : '3 4'} />
              ))}
            {axis && <AxisX labels={spacedTicks(x.ticks, x, tick).map((t) => ({ x: x(t), text: tick(t), anchor: x(t) > width - 18 ? ('end' as const) : x(t) < 18 ? ('start' as const) : ('middle' as const) }))} y={plotBottom + 20} />}

            {hasCompare && (
              <g aria-hidden>
                <rect x={right - textW(compareLabel, 11) - 9} y={3} width={2.5} height={11} rx={1} fill="var(--fg)" />
                <text x={right} y={12.5} textAnchor="end" className="fill-fg-3 text-[11px]">
                  {compareLabel}
                </text>
              </g>
            )}

            {idx != null && <rect x={-8} y={padT + idx * rowH + 1} width={width + 16} height={rowH - 2} rx={7} fill="color-mix(in oklab, var(--fg) 5%, transparent)" />}

            {rows.map((d, i) => {
              const on = highlight == null || d.id === highlight
              const fill = d.color ?? (on ? color : NEUTRAL)
              const xv = x(d.value)
              const neg = d.value < 0
              const bx = Math.min(zeroX, xv)
              const bw = Math.abs(xv - zeroX)
              const by = above ? 22 : (rowH - barH) / 2
              const cx = d.compare != null ? x(d.compare) : null
              const text = vf.short(d.value)
              const tw = textW(text, 11.5, 600)
              /* the value steps past the comparison tick when the two would touch */
              let lx = neg ? xv - 8 : xv + 8
              if (cx != null && !neg && cx > xv - 2 && cx < xv + tw + 14) lx = cx + 8
              if (cx != null && neg && cx < xv + 2 && cx > xv - tw - 14) lx = cx - 8
              const strong = highlight != null && d.id === highlight
              const shown = truncate(d.label, above ? width - (valueLabels ? tw + 16 : 0) - rankW : labelW - rankW, 12, strong ? 600 : 400)
              return (
                <g key={d.id} style={{ transform: `translateY(${padT + i * rowH}px)`, transition: 'transform 420ms cubic-bezier(0.2, 0.8, 0.2, 1)' }}>
                  {rank && (
                    <text x={0} y={above ? 14 : rowH / 2 + 4} className="num fill-fg-4 text-[11px]">
                      {i + 1}
                    </text>
                  )}
                  <text x={rankW} y={above ? 14 : rowH / 2 + 4} className={cn('text-[12px]', strong ? 'fill-fg font-semibold' : idx === i ? 'fill-fg' : 'fill-fg-2')}>
                    {shown}
                    {shown !== d.label && <title>{d.label}</title>}
                  </text>
                  {above && <rect x={left} y={by} width={right - left} height={barH} rx={barH / 2} fill="var(--surface-3)" />}
                  <path
                    d={barPath(bx, by, Math.max(bw, 1.5), barH, above ? barH / 2 : 4, above ? 'all' : neg ? 'left' : 'right')}
                    fill={fill}
                    className="anim-grow-x"
                    style={{ transformBox: 'fill-box', transformOrigin: neg ? 'right' : 'left', animationDelay: `${Math.min(i, 14) * 35}ms`, transition: 'd 420ms cubic-bezier(0.2, 0.8, 0.2, 1), fill 200ms' }}
                  />
                  {cx != null && (
                    <rect x={cx - 1.25} y={by - 4} width={2.5} height={barH + 8} rx={1} fill="var(--fg)" stroke="var(--surface)" strokeWidth={1.5} paintOrder="stroke" style={{ transition: 'x 420ms' }} />
                  )}
                  {valueLabels && (
                    <text
                      x={above ? width : lx}
                      y={above ? 14 : rowH / 2 + 4}
                      textAnchor={above || neg ? 'end' : 'start'}
                      className={cn('num text-[11.5px]', strong || idx === i ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}
                    >
                      {text}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        )}
        {n === 0 && <div className="absolute inset-0 grid min-h-24 place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {hd && idx != null && (
          <ChartTooltip
            x={clamp(hover.point?.x ?? Math.max(x(hd.value), zeroX), left, right)}
            y={padT + idx * rowH + rowH / 2}
            containerWidth={width}
            title={hd.label}
            rows={[
              { label: valueLabel, value: vf.value(hd.value), color: hd.color ?? (highlight == null || hd.id === highlight ? color : NEUTRAL) },
              ...(hd.compare != null
                ? [
                    { label: compareLabel, value: vf.value(hd.compare), strong: false },
                    { label: 'Difference', value: hd.compare !== 0 ? `${f.delta(((hd.value - hd.compare) / Math.abs(hd.compare)) * 100, 1)}%` : '–', strong: false },
                  ]
                : []),
            ]}
            footer={sort === 'none' ? undefined : `Rank ${sort === 'desc' ? idx + 1 : n - idx} of ${n}`}
          />
        )}
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows, vf.value)} rows={tableRows} />
    </figure>
  )
}
