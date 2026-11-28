import { useId } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, ChartLegend, ChartTooltip, extent, formatter, linearScale, type LegendItem } from './core'
import { PLOT_FOCUS, tickFormat, autoFormat, crisp, emptyState, fitLabel, gridX, ink, signed, textW, tint, useActive, useFontsReady, tipRows } from './util-b'

export interface RangeBarRow {
  label: string
  min: number
  max: number
  /** A point inside the range drawn as a tick: the median or midpoint. */
  mid?: number
  /** A point drawn as a dot: the current or actual value. May fall outside the range. */
  marker?: number
  /** Reference range for this row, drawn behind the bar (e.g. market P25–P75). */
  benchmark?: [number, number]
  color?: string
}

export interface RangeBarProps {
  rows: RangeBarRow[]
  /** One reference band across every row. */
  benchmark?: { from: number; to: number; label?: string }
  sort?: 'none' | 'min' | 'max' | 'mid' | 'span'
  sortDir?: 'asc' | 'desc'
  rowHeight?: number
  barSize?: number
  color?: string
  /** Colour of a marker that falls outside its range. */
  outsideColor?: string
  /** Min and max printed at the bar ends. */
  showValues?: boolean
  legend?: boolean
  /** Names used in the legend, readout and data table. */
  labels?: { range?: string; mid?: string; marker?: string; benchmark?: string }
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Rows for CSV export: one per row with its range, spread and markers. */
export function rangeBarToRows(rows: RangeBarRow[]) {
  return rows.map((r) => ({
    label: r.label,
    min: r.min,
    max: r.max,
    spread: r.max - r.min,
    mid: r.mid ?? null,
    marker: r.marker ?? null,
    benchmarkFrom: r.benchmark?.[0] ?? null,
    benchmarkTo: r.benchmark?.[1] ?? null,
  }))
}

/**
 * Range bar chart: a min–max bar per row on a shared scale, with an optional
 * tick for the median or midpoint, a dot for the current value (flagged when it
 * falls outside the range) and a benchmark, either one band across all rows or
 * a hatched reference range per row. For salary bands, price ranges,
 * temperature ranges and tolerances.
 * Data: `{ label, min, max, mid?, marker?, benchmark?: [from, to] }[]`.
 */
export function RangeBar({
  rows: input,
  benchmark,
  sort = 'none',
  sortDir = 'desc',
  rowHeight = 38,
  barSize = 10,
  color = 'var(--accent)',
  outsideColor = 'var(--red)',
  showValues = true,
  legend = true,
  labels,
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Range bar chart',
}: RangeBarProps) {
  useFontsReady()
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const L = { range: 'Range', mid: 'Midpoint', marker: 'Current', benchmark: 'Benchmark', ...labels }

  const keyOf = (r: RangeBarRow) => (sort === 'min' ? r.min : sort === 'max' ? r.max : sort === 'mid' ? (r.mid ?? (r.min + r.max) / 2) : r.max - r.min)
  const rows = sort === 'none' ? input : [...input].sort((a, b) => (sortDir === 'desc' ? keyOf(b) - keyOf(a) : keyOf(a) - keyOf(b)))
  const n = rows.length
  const all = rows.flatMap((r) => [r.min, r.max, ...(r.marker != null ? [r.marker] : []), ...(r.benchmark ?? [])]).concat(benchmark ? [benchmark.from, benchmark.to] : [])
  const fmt = format ?? autoFormat(f, all, currency, locale)
  const [lo, hi] = extent(all)
  const hasMid = rows.some((r) => r.mid != null)
  const hasMarker = rows.some((r) => r.marker != null)
  const hasRowBench = rows.some((r) => r.benchmark)

  const topPad = benchmark?.label ? 24 : 8
  const axisH = 26
  const H = topPad + n * rowHeight + axisH
  const labelW = Math.min(Math.min(200, width * 0.32), Math.max(0, ...rows.map((r) => textW(r.label, 12.5, 500))))
  const valW = showValues ? Math.max(0, ...rows.flatMap((r) => [textW(fmt(r.min), 11, 500, true), textW(fmt(r.max), 11, 500, true)])) + 12 : 6
  const x0 = labelW + 18 + valW
  const x1 = Math.max(x0 + 40, width - valW)
  const pad = (hi - lo) * 0.02
  const xs = linearScale([lo - pad, hi + pad], [x0, x1], { nice: false, ticks: Math.max(2, Math.min(7, Math.floor((x1 - x0) / 84))) })

  const { active, pointer, keys } = useActive(ref, n, (p) => {
    if (p.y < topPad || p.y >= topPad + rowHeight * n) return null
    return Math.floor((p.y - topPad) / rowHeight)
  })

  if (!n) return emptyState(emptyLabel, 200)

  const a = active != null ? rows[active] : null
  const outside = (r: RangeBarRow) => r.marker != null && (r.marker < r.min || r.marker > r.max)
  const items: LegendItem[] = [
    { id: 'range', label: L.range, color: tint(color, 45), mark: 'bar' },
    ...(hasMid ? [{ id: 'mid', label: L.mid, color, mark: 'line' as const }] : []),
    ...(hasMarker ? [{ id: 'marker', label: L.marker, color: 'var(--fg)', mark: 'dot' as const }] : []),
    ...(hasRowBench || benchmark ? [{ id: 'bench', label: L.benchmark, color: 'var(--fg-3)', mark: 'dash' as const }] : []),
  ]

  return (
    <div role="figure" aria-label={ariaLabel} className={cn('w-full', className)}>
      {legend && items.length > 1 && <ChartLegend className="mb-3" items={items} />}
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. Use the arrow keys to read each row.`}
        className={cn('relative w-full select-none', PLOT_FOCUS)}
        style={{ height: H, ...pointer.style }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            <defs>
              <pattern id={`${uid}-h`} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} y1={0} x2={0} y2={5} stroke="var(--fg-3)" strokeWidth={1.6} />
              </pattern>
            </defs>
            {gridX(xs, topPad, topPad + rowHeight * n + 4)}
            {benchmark && (
              <g>
                <rect x={xs(benchmark.from)} y={topPad - 2} width={Math.max(0, xs(benchmark.to) - xs(benchmark.from))} height={rowHeight * n + 6} fill={tint('var(--fg-3)', 9)} />
                <line x1={crisp(xs(benchmark.from))} x2={crisp(xs(benchmark.from))} y1={topPad - 2} y2={topPad + rowHeight * n + 4} stroke="var(--fg-4)" strokeDasharray="3 3" />
                <line x1={crisp(xs(benchmark.to))} x2={crisp(xs(benchmark.to))} y1={topPad - 2} y2={topPad + rowHeight * n + 4} stroke="var(--fg-4)" strokeDasharray="3 3" />
                {benchmark.label && (
                  <text x={(xs(benchmark.from) + xs(benchmark.to)) / 2} y={11} textAnchor="middle" className="fill-fg-2 text-[11px] font-medium">
                    {benchmark.label}
                  </text>
                )}
              </g>
            )}
            {rows.map((r, i) => {
              const cy = Math.round(topPad + rowHeight * (i + 0.5)) - (hasRowBench ? 3 : 0)
              const on = active === i
              const c = r.color ?? color
              const xa = xs(r.min)
              const xb = xs(r.max)
              const out = outside(r)
              const mc = out ? outsideColor : 'var(--fg)'
              return (
                <g key={r.label + i}>
                  <rect x={0} y={topPad + rowHeight * i + 1} width={width} height={rowHeight - 2} rx={8} fill={on ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
                  <text x={8} y={cy + 4} className={cn('text-[12.5px]', on ? 'fill-fg font-medium' : 'fill-fg-2')}>
                    {fitLabel(r.label, labelW + 1, 12.5, 500)}
                  </text>
                  {r.benchmark && (
                    <g className="anim-fade" style={{ animationDelay: `${200 + i * 35}ms` }}>
                      <rect x={xs(r.benchmark[0])} y={cy + barSize / 2 + 3} width={Math.max(1, xs(r.benchmark[1]) - xs(r.benchmark[0]))} height={5} rx={1.5} fill={`url(#${uid}-h)`} />
                      <rect x={Math.round(xs(r.benchmark[0]))} y={cy + barSize / 2 + 2} width={1.5} height={7} rx={0.75} fill="var(--fg-3)" />
                      <rect x={Math.round(xs(r.benchmark[1])) - 1.5} y={cy + barSize / 2 + 2} width={1.5} height={7} rx={0.75} fill="var(--fg-3)" />
                    </g>
                  )}
                  <g className="anim-grow-x" style={{ transformBox: 'fill-box', transformOrigin: 'left', animationDelay: `${i * 35}ms` }}>
                    <rect x={xa} y={cy - barSize / 2} width={Math.max(2, xb - xa)} height={barSize} rx={barSize / 2} fill={tint(c, on ? 50 : 38)} style={{ transition: 'fill .15s' }} />
                    <rect x={xa} y={cy - barSize / 2} width={3} height={barSize} rx={1.5} fill={c} />
                    <rect x={Math.max(xa, xb - 3)} y={cy - barSize / 2} width={3} height={barSize} rx={1.5} fill={c} />
                  </g>
                  {r.mid != null && <rect x={xs(r.mid) - 1} y={cy - barSize / 2 - 3} width={2} height={barSize + 6} rx={1} fill={c} className="anim-fade" style={{ animationDelay: `${300 + i * 35}ms` }} />}
                  {r.marker != null && (
                    <g className="anim-fade" style={{ animationDelay: `${380 + i * 35}ms` }}>
                      {out && <circle cx={xs(r.marker)} cy={cy} r={9} fill={tint(outsideColor, 18)} />}
                      <circle cx={xs(r.marker)} cy={cy} r={4.5} fill={mc} stroke="var(--surface)" strokeWidth={1.75} />
                    </g>
                  )}
                  {showValues && (
                    <g className="num text-[11px]">
                      <text x={Math.min(xa, r.marker != null && r.marker < r.min ? xs(r.marker) - 6 : xa) - 8} y={cy + 4} textAnchor="end" className={on ? 'fill-fg font-medium' : 'fill-fg-3'}>
                        {fmt(r.min)}
                      </text>
                      <text x={Math.max(xb, r.marker != null && r.marker > r.max ? xs(r.marker) + 6 : xb) + 8} y={cy + 4} className={on ? 'fill-fg font-medium' : 'fill-fg-3'}>
                        {fmt(r.max)}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
            <AxisX y={H - 7} labels={xs.ticks.map((t) => ({ x: xs(t), text: tickFormat(f, fmt)(t) }))} minGap={14} />
          </svg>
        )}

        {a && active != null && width > 0 && (
          <ChartTooltip
            x={Math.max(xs(a.max), a.marker != null ? xs(a.marker) : 0) + 4}
            y={topPad + rowHeight * (active + 0.5)}
            containerWidth={width}
            width={196}
            title={a.label}
            rows={tipRows([
              { label: L.range, value: `${fmt(a.min)} – ${fmt(a.max)}`, color: a.color ?? color },
              { label: 'Spread', value: fmt(a.max - a.min), strong: false },
              ...(a.mid != null ? [{ label: L.mid, value: fmt(a.mid), strong: false }] : []),
              ...(a.marker != null ? [{ label: L.marker, value: fmt(a.marker), color: outside(a) ? outsideColor : 'var(--fg)' }] : []),
              ...(a.benchmark ? [{ label: L.benchmark, value: `${fmt(a.benchmark[0])} – ${fmt(a.benchmark[1])}`, strong: false }] : []),
            ])}
            footer={
              a.marker != null ? (
                outside(a) ? (
                  <span style={{ color: ink(outsideColor) }}>
                    {fmt(Math.abs(a.marker < a.min ? a.min - a.marker : a.marker - a.max))} {a.marker < a.min ? 'below' : 'above'} the range
                  </span>
                ) : (
                  `${f.percent((a.marker - a.min) / (a.max - a.min || 1))} through the range${a.mid != null ? ` · ${signed(a.marker - a.mid, fmt)} vs ${L.mid.toLowerCase()}` : ''}`
                )
              ) : undefined
            }
          />
        )}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'label', label: 'Row' },
          { key: 'min', label: 'Minimum', format: (v) => fmt(v as number) },
          { key: 'max', label: 'Maximum', format: (v) => fmt(v as number) },
          ...(hasMid ? [{ key: 'mid', label: L.mid, format: (v: unknown) => (v == null ? '–' : fmt(v as number)) }] : []),
          ...(hasMarker ? [{ key: 'marker', label: L.marker, format: (v: unknown) => (v == null ? '–' : fmt(v as number)) }] : []),
          ...(hasRowBench ? [{ key: 'benchmarkFrom', label: `${L.benchmark} from`, format: (v: unknown) => (v == null ? '–' : fmt(v as number)) }, { key: 'benchmarkTo', label: `${L.benchmark} to`, format: (v: unknown) => (v == null ? '–' : fmt(v as number)) }] : []),
        ]}
        rows={rangeBarToRows(rows)}
      />
    </div>
  )
}
