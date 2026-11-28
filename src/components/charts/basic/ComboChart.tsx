import { useId, useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, ChartLegend, ChartTooltip, bandScale, extent, formatter } from './core'
import { FOCUS_RING, alignedTicks, barPath, clamp, curvePath, exportLegend, fixedScale, ink, onFill, runsOf, tableColumns, textW, useChartHover, useLegend, valueFormat, wrapLabel, yScale, type ChartUnit, type Pt } from './util-a'

export interface ComboChartDatum {
  label: string
  /** Bar value, read on the left axis. */
  bar: number | null
  /** Line value, read on the right axis; `null` leaves a gap. */
  line: number | null
}

export interface ComboChartProps {
  data: ComboChartDatum[]
  barLabel?: string
  lineLabel?: string
  barColor?: string
  lineColor?: string
  /** Unit of the bars (left axis). */
  unit?: ChartUnit
  /** Unit of the line (right axis). */
  lineUnit?: ChartUnit
  /** Overrides the bar value labels. */
  format?: (v: number) => string
  /** Overrides the line value labels. */
  lineFormat?: (v: number) => string
  /** Start the line's axis at zero as well (the bar axis always does). */
  lineZero?: boolean
  curve?: 'linear' | 'smooth'
  /** Line values printed on the chart: `auto` marks the low, the high and the latest point; `true` marks every point. */
  lineLabels?: boolean | 'auto'
  height?: number
  locale?: string
  currency?: string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Flat rows for CSV export or a data table. */
export function comboChartToRows(data: ComboChartDatum[], barLabel = 'bar', lineLabel = 'line'): Record<string, unknown>[] {
  return data.map((d) => ({ category: d.label, [barLabel]: d.bar, [lineLabel]: d.line }))
}

/**
 * Bars on the left axis with a line on the right axis, for two measures in
 * different units that belong together: revenue with margin %, orders with
 * conversion. Each axis is drawn in its measure's colour and the two share the
 * same gridlines. Hovering a category reads both values and tags them on their axes.
 * Data: `{ label, bar, line }[]`. Meant for up to roughly 120 categories.
 */
export function ComboChart({
  data,
  barLabel = 'Bars',
  lineLabel = 'Line',
  barColor = 'var(--blue)',
  lineColor = 'var(--orange)',
  unit = 'number',
  lineUnit = 'number',
  format,
  lineFormat,
  lineZero = false,
  curve = 'linear',
  lineLabels = 'auto',
  height = 340,
  locale,
  currency,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Bar and line combination chart',
}: ComboChartProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width, height: h }] = useMeasure()
  const f = formatter(locale, currency)
  const lg = useLegend(['bar', 'line'])
  const n = data.length
  const hover = useChartHover(n)
  const showBars = !lg.hidden.has('bar')
  const showLine = !lg.hidden.has('line')

  const ok = (v: number | null | undefined): v is number => v != null && isFinite(v)
  const barVals = data.map((d) => d.bar).filter(ok)
  const lineVals = data.map((d) => d.line).filter(ok)
  const bf = valueFormat(f, unit, barVals, format)
  const lf = valueFormat(f, lineUnit, lineVals, lineFormat)
  const empty = n === 0 || (barVals.length === 0 && lineVals.length === 0)

  /* ---- geometry: two axes sharing one set of gridlines ---- */
  const padT = 14
  const lines = data.map((d) => wrapLabel(d.label, Math.max(40, (width - 110) / Math.max(1, n) - 6), 11, 2))
  const roomy = (width - 110) / Math.max(1, n) >= 44
  const padB = roomy && lines.some((l) => l.length > 1) ? 40 : 27
  const yL = yScale(barVals.length ? extent(barVals) : [0, 1], padT, Math.max(padT + 20, h - padB), { zero: true })
  const intervals = yL.ticks.length - 1
  const [l0, l1] = lineVals.length ? extent(lineVals) : [0, 1]
  const spread = l1 - l0 || Math.abs(l1) || 1
  const rt = alignedTicks(lineZero ? Math.min(0, l0) : l0 - spread * 0.08, lineZero ? Math.max(0, l1) : l1 + spread * 0.08, intervals)
  const yR = fixedScale(rt[0], rt[rt.length - 1], yL.range, rt)
  const tickL = bf.axis(yL.ticks)
  const tickR = lf.axis(rt)
  const bottom = yL.range[0]
  const top = yL.range[1]
  /* each gutter fits its tick labels and the wider hover tag */
  const x0 = Math.round(Math.max(26, ...yL.ticks.map((t) => textW(tickL(t), 11)), ...barVals.map((v) => textW(bf.short(v), 11, 600) + 5)) + 12) + 0.5
  const x1 = Math.max(x0 + 10, Math.round(width - (Math.max(22, ...rt.map((t) => textW(tickR(t), 11)), ...lineVals.map((v) => textW(lf.short(v), 11, 600) + 5)) + 12)) + 0.5)
  const band = bandScale(n, [x0, x1], 0.38)
  const bw = Math.max(1, Math.min(48, band.bandwidth))
  const cx = (i: number) => band(i) + band.bandwidth / 2
  const barInk = ink(barColor, 78)
  const lineInk = ink(lineColor, 78)

  const pts = runsOf(data.map((d) => d.line)).map((run) => run.map((p): Pt => [cx(p.i), yR(p.v)]))
  const widestLineLabel = Math.max(0, ...lineVals.map((v) => textW(lf.short(v), 10.5, 600)))
  const lineIdx = data.map((d, i) => (ok(d.line) ? i : -1)).filter((i) => i >= 0)
  const keyPoints = new Set(lineIdx.length ? [lineIdx[lineIdx.length - 1], lineIdx.reduce((a, i) => (data[i].line! < data[a].line! ? i : a)), lineIdx.reduce((a, i) => (data[i].line! > data[a].line! ? i : a))] : [])
  const lowPoint = lineIdx.length ? lineIdx.reduce((a, i) => (data[i].line! < data[a].line! ? i : a)) : -1
  const labelled = (i: number) => showLine && (lineLabels === true ? widestLineLabel + 6 <= band.step : lineLabels === 'auto' && keyPoints.has(i))

  /* ---- hover ---- */
  const idx = empty ? null : hover.point ? band.indexAt(hover.point.x) : (hover.key?.i ?? null)
  const hd = idx != null ? data[idx] : null
  const tableRows = useMemo(() => comboChartToRows(data, barLabel, lineLabel), [data, barLabel, lineLabel])
  const summary = empty ? emptyLabel : `${n} categories. ${barLabel} on the left axis, ${lineLabel} on the right axis.`

  const tag = (side: 'left' | 'right', yy: number, text: string, color: string) => {
    const w = textW(text, 11, 600) + 12
    const x = side === 'left' ? x0 - w - 3 : x1 + 3
    return (
      <g pointerEvents="none">
        <rect x={x} y={clamp(yy, top, bottom) - 9} width={w} height={18} rx={5} fill={color} />
        <text x={x + w / 2} y={clamp(yy, top, bottom) + 4} textAnchor="middle" className="num text-[11px] font-semibold" fill={onFill(color)}>
          {text}
        </text>
      </g>
    )
  }

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height }}>
      <ChartLegend
        className="mb-3 justify-between"
        items={[
          { id: 'bar', label: <span style={{ color: barInk }}>{barLabel}</span>, color: barColor, mark: 'bar' },
          { id: 'line', label: <span style={{ color: lineInk }}>{lineLabel}</span>, color: lineColor, mark: 'line' },
        ]}
        active={lg.active}
        hidden={lg.hidden}
        onHover={lg.setActive}
        onToggle={lg.toggle}
      />
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to read values.`} className={cn('relative min-h-0 flex-1', FOCUS_RING)} {...hover.bind}>
        {width > 0 && h > 0 && (
          <svg width={width} height={h} overflow="visible" className="block">
            <defs>
              <clipPath id={`${uid}-wipe`}>
                <rect x={x0 - 8} y={top - 24} width={x1 - x0 + 16} height={bottom - top + 34} className="anim-grow-x" style={{ transformBox: 'fill-box', animationDelay: '250ms' }} />
              </clipPath>
            </defs>
            {exportLegend([
              { label: `${barLabel} (left axis)`, color: barColor },
              { label: `${lineLabel} (right axis)`, color: lineColor },
            ])}

            {/* shared grid, with each axis in its measure's colour */}
            <g aria-hidden>
              {yL.ticks.map((t, k) => (
                <g key={t}>
                  <line x1={x0} x2={x1} y1={yL(t)} y2={yL(t)} stroke={t === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={k === 0 ? undefined : '3 4'} />
                  <text x={x0 - 10} y={yL(t) + 4} textAnchor="end" className="num text-[11px]" fill={barInk} opacity={!showBars ? 0.3 : hd && ok(hd.bar) && Math.abs(yL(t) - yL(hd.bar)) < 17 ? 0 : 1}>
                    {tickL(t)}
                  </text>
                  <text x={x1 + 10} y={yL(t) + 4} className="num text-[11px]" fill={lineInk} opacity={!showLine ? 0.3 : hd && ok(hd.line) && Math.abs(yL(t) - yR(hd.line)) < 17 ? 0 : 1}>
                    {tickR(rt[k])}
                  </text>
                </g>
              ))}
            </g>

            {idx != null && <rect x={x0 + band.step * idx + 2} y={top - 6} width={band.step - 4} height={bottom - top + 6} rx={7} fill="color-mix(in oklab, var(--fg) 5%, transparent)" />}

            {showBars &&
              data.map((d, i) => {
                if (!ok(d.bar)) return null
                const yv = yL(d.bar)
                const y0 = yL(0)
                const neg = d.bar < 0
                return (
                  <path
                    key={i}
                    d={barPath(cx(i) - bw / 2, Math.min(yv, y0), bw, Math.max(1.5, Math.abs(yv - y0)), Math.min(4, bw / 3), neg ? 'bottom' : 'top')}
                    fill={idx === i ? barColor : `color-mix(in oklab, ${barColor} 72%, var(--surface))`}
                    className="anim-grow-y"
                    style={{
                      transformBox: 'fill-box',
                      transformOrigin: neg ? 'top' : 'bottom',
                      animationDelay: `${Math.min(i, 20) * 30}ms`,
                      opacity: lg.active === 'line' ? 0.3 : 1,
                      transition: 'opacity 160ms, fill 160ms, d 320ms cubic-bezier(0.2, 0.8, 0.2, 1)',
                    }}
                  />
                )
              })}

            {showLine && (
              <g clipPath={`url(#${uid}-wipe)`} style={{ opacity: lg.active === 'bar' ? 0.25 : 1, transition: 'opacity 160ms' }}>
                {pts.map((run, k) => (
                  <g key={k}>
                    <path d={curvePath(run, curve)} fill="none" stroke="var(--surface)" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
                    <path d={curvePath(run, curve)} fill="none" stroke={lineColor} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" style={{ transition: 'd 320ms ease' }} />
                  </g>
                ))}
                {n <= 40 && pts.flat().map(([px, py], k) => <circle key={k} cx={px} cy={py} r={3.25} fill="var(--surface)" stroke={lineColor} strokeWidth={2} />)}
                {data.map((d, i) =>
                    ok(d.line) && labelled(i) && idx !== i ? (
                      <text key={i} x={cx(i)} y={yR(d.line) + (lineLabels === 'auto' && i === lowPoint && i !== lineIdx[lineIdx.length - 1] ? 19 : -11)} textAnchor="middle" className="num text-[10.5px] font-semibold" fill={lineInk} stroke="var(--surface)" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">
                        {lf.short(d.line)}
                      </text>
                    ) : null,
                  )}
              </g>
            )}

            {hd && idx != null && (
              <g>
                {showLine && ok(hd.line) && <circle cx={cx(idx)} cy={yR(hd.line)} r={5} fill={lineColor} stroke="var(--surface)" strokeWidth={2} />}
                {showBars && ok(hd.bar) && tag('left', yL(hd.bar), bf.short(hd.bar), barColor)}
                {showLine && ok(hd.line) && tag('right', yR(hd.line), lf.short(hd.line), lineColor)}
              </g>
            )}

            {roomy ? (
              <g aria-hidden>
                {lines.map((ls, i) =>
                  ls.map((line, k) => (
                    <text key={`${i}-${k}`} x={cx(i)} y={bottom + 18 + k * 13} textAnchor="middle" className={cn('text-[11px]', idx === i ? 'fill-fg' : 'fill-fg-3')}>
                      {line}
                    </text>
                  )),
                )}
              </g>
            ) : (
              <AxisX labels={data.map((d, i) => ({ x: cx(i), text: d.label }))} y={bottom + 18} />
            )}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {hd && idx != null && (
          <ChartTooltip
            x={x0 + band.step * (idx + 1) - 6}
            y={clamp(hover.point?.y ?? (top + bottom) / 2, 44, Math.max(44, h - 44))}
            containerWidth={width - (x1 < width ? width - x1 - 30 : 0)}
            title={hd.label}
            rows={[
              ...(showBars ? [{ label: barLabel, color: barColor, value: ok(hd.bar) ? bf.value(hd.bar) : '–' }] : []),
              ...(showLine ? [{ label: lineLabel, color: lineColor, value: ok(hd.line) ? lf.value(hd.line) : '–' }] : []),
            ]}
          />
        )}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={tableColumns(tableRows).map((c) => ({ ...c, format: (v: unknown) => (v == null ? '' : typeof v === 'number' ? (c.key === lineLabel ? lf.value(v) : bf.value(v)) : String(v)) }))}
        rows={tableRows}
      />
    </figure>
  )
}
