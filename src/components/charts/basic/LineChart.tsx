import { useId, useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, extent, formatter } from './core'
import {
  FOCUS_RING,
  clamp,
  crisp,
  curvePath,
  decimate,
  exportLegend,
  tableColumns,
  xText,
  dodge,
  fitTicks,
  ink,
  nearestIndex,
  runsOf,
  textW,
  tint,
  truncate,
  useChartHover,
  useLegend,
  valueFormat,
  xModel,
  yScale,
  type ChartUnit,
  type Pt,
  type XValue,
} from './util-a'

export interface LineChartSeries {
  id: string
  label: string
  /** One value per x position; `null` leaves a gap. */
  values: (number | null | undefined)[]
  color?: string
  dashed?: boolean
}

/** A horizontal reference: a line at `value`, or a band from `value` to `to`. */
export interface LineChartReference {
  value: number
  to?: number
  label?: string
  color?: string
}

export interface LineChartProps {
  /** X positions: dates are spaced in proportion to time, strings and numbers evenly. */
  x: XValue[]
  series: LineChartSeries[]
  height?: number
  curve?: 'linear' | 'smooth' | 'step'
  /** Point markers; `auto` shows them when there are few points. */
  markers?: boolean | 'auto'
  /** Name and latest value at the end of each line, kept from overlapping. */
  endLabels?: boolean
  legend?: boolean
  /** How holes in the data are drawn: a faint dashed bridge, or nothing. */
  gaps?: 'bridge' | 'break'
  reference?: LineChartReference | LineChartReference[]
  /** Force the value axis to start at zero. */
  zero?: boolean
  yLabel?: string
  unit?: ChartUnit
  locale?: string
  currency?: string
  /** Overrides every value label. */
  format?: (v: number) => string
  dateFormat?: Intl.DateTimeFormatOptions
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Flat rows for CSV export or a data table: one row per x position, one column per series. */
export function lineChartToRows(x: XValue[], series: Pick<LineChartSeries, 'label' | 'values'>[]): Record<string, unknown>[] {
  return x.map((v, i) => ({ x: xText(v), ...Object.fromEntries(series.map((s) => [s.label, s.values[i] ?? null])) }))
}

/**
 * Line chart for one or more series over time or an ordered category.
 * Holes in the data break the line (with an optional dashed bridge), each line
 * ends in a name and value label that dodges its neighbours, and a crosshair
 * reads every series at once. The legend highlights on hover and toggles on click.
 * Data: `x: (Date | string | number)[]` and `series: { id, label, values: (number | null)[] }[]`.
 * Scale: series longer than about four points per pixel are thinned for drawing
 * (each pixel column keeps its first, last, lowest and highest point), so tens of
 * thousands of points stay responsive; readouts still use every point.
 */
export function LineChart({
  x,
  series,
  height = 320,
  curve = 'linear',
  markers = 'auto',
  endLabels = true,
  legend = true,
  gaps = 'bridge',
  reference,
  zero = false,
  yLabel,
  unit = 'number',
  locale,
  currency,
  format,
  dateFormat,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Line chart',
}: LineChartProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width, height: h }] = useMeasure()
  const f = formatter(locale, currency)
  const lg = useLegend(series.map((s) => s.id))
  const n = x.length
  const hover = useChartHover(n)

  const all = useMemo(() => series.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] })), [series])
  const shown = all.filter((s) => !lg.hidden.has(s.id))
  const refs = reference ? (Array.isArray(reference) ? reference : [reference]) : []

  const nums = shown.flatMap((s) => s.values.slice(0, n).filter((v): v is number => v != null && isFinite(v)))
  const vf = valueFormat(f, unit, nums, format)
  const empty = nums.length === 0 || n === 0
  const showLegend = legend && all.length > 1

  /* ---- geometry ---- */
  const padT = yLabel ? 24 : 10
  const padB = 28
  const y = yScale(extent([...nums, ...refs.flatMap((r) => (r.to != null ? [r.value, r.to] : [r.value]))]), padT, Math.max(padT + 20, h - padB), { zero })
  const tick = vf.axis(y.ticks)
  const padL = Math.max(26, ...y.ticks.map((t) => textW(tick(t), 11))) + 12
  const bottom = y.range[0]
  const top = y.range[1]

  const ends = shown
    .map((s) => {
      let li = -1
      for (let i = Math.min(n, s.values.length) - 1; i >= 0; i--) {
        const v = s.values[i]
        if (v != null && isFinite(v)) {
          li = i
          break
        }
      }
      return { s, li, v: li >= 0 ? (s.values[li] as number) : 0 }
    })
    .filter((e) => e.li >= 0)
  const withNames = width >= 520 && all.length > 1
  const endText = ends.map((e) => ({ name: withNames ? truncate(e.s.label, 104, 11.5, 500) : '', value: vf.short(e.v) }))
  const endW = endLabels && !empty ? Math.max(0, ...endText.map((t) => (t.name ? textW(t.name, 11.5, 500) + 7 : 0) + textW(t.value, 11.5, 600))) : 0
  const padR = endW ? Math.ceil(endW) + 16 : 10
  const x0 = crisp(padL)
  const x1 = Math.max(x0 + 10, width - padR)
  const xm = xModel(x, x0, x1, f, { dateFormat, inset: n > 1 ? 6 : 0 })

  const showMarkers = markers === true || (markers === 'auto' && n <= 14)
  const pt = (i: number, v: number): Pt => [xm.pos[i], y(v)]

  const endY = dodge(
    ends.map((e) => y(e.v)),
    15,
    top + 4,
    bottom - 4,
  )

  /* ---- hover ---- */
  const idx = empty ? null : hover.point ? nearestIndex(xm.pos, hover.point.x) : (hover.key?.i ?? null)
  const hx = idx != null ? xm.pos[idx] : 0
  const rows =
    idx != null
      ? shown
          .map((s) => ({ s, v: s.values[idx] }))
          .sort((a, b) => (b.v ?? -Infinity) - (a.v ?? -Infinity))
          .map(({ s, v }) => ({ label: <span className="whitespace-nowrap">{s.label}</span>, color: s.color, value: v != null && isFinite(v) ? vf.value(v) : '–', strong: lg.active ? lg.active === s.id : true }))
      : []
  const hoverYs = idx != null ? shown.map((s) => s.values[idx]).filter((v): v is number => v != null && isFinite(v)).map(y) : []
  const tipY = clamp(hover.point?.y ?? (hoverYs.length ? hoverYs.reduce((a, b) => a + b, 0) / hoverYs.length : (top + bottom) / 2), 20 + rows.length * 11, Math.max(20 + rows.length * 11, h - 20 - rows.length * 11))

  const tableRows = useMemo(() => lineChartToRows(x, series).slice(0, 500), [x, series])
  const summary = empty
    ? emptyLabel
    : `${shown.length} series over ${n} points, ${xm.label(0)} to ${xm.label(n - 1)}. Latest: ${ends.map((e) => `${e.s.label} ${vf.value(e.v)}`).join(', ')}.`

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height }}>
      {showLegend && (
        <ChartLegend
          className="mb-3"
          items={all.map((s) => ({ id: s.id, label: s.label, color: s.color, mark: s.dashed ? 'dash' : 'line' }))}
          active={lg.active}
          hidden={lg.hidden}
          onHover={lg.setActive}
          onToggle={lg.toggle}
        />
      )}
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to read values.`} className={cn('relative min-h-0 flex-1', FOCUS_RING)} {...hover.bind}>
        {width > 0 && h > 0 && (
          <svg width={width} height={h} overflow="visible" className="block">
            <defs>
              <clipPath id={`${uid}-wipe`}>
                <rect x={x0 - 8} y={top - 10} width={x1 - x0 + 16} height={bottom - top + 20} className="anim-grow-x" style={{ transformBox: 'fill-box' }} />
              </clipPath>
            </defs>
            {showLegend && exportLegend(all.map((s) => ({ label: s.label, color: s.color })))}
            {yLabel && (
              <text x={0} y={11} className="fill-fg-3 text-[11px]">
                {yLabel}
              </text>
            )}
            <AxisY scale={y} x0={x0} x1={x1} format={tick} />

            {refs.map((r, k) => {
              const c = r.color ?? 'var(--fg-2)'
              if (r.to != null) {
                const ya = Math.min(y(r.value), y(r.to))
                const yb = Math.max(y(r.value), y(r.to))
                return (
                  <g key={k}>
                    <rect x={x0} y={ya} width={x1 - x0} height={yb - ya} fill={tint(c, 9)} />
                    <line x1={x0} x2={x1} y1={crisp(ya)} y2={crisp(ya)} stroke={tint(c, 40)} />
                    <line x1={x0} x2={x1} y1={crisp(yb)} y2={crisp(yb)} stroke={tint(c, 40)} />
                    {r.label && (
                      <text x={x0 + 8} y={ya + 14} className="text-[10.5px] font-medium" fill={ink(c, 80)}>
                        {r.label}
                      </text>
                    )}
                  </g>
                )
              }
              const yy = crisp(y(r.value))
              return (
                <g key={k}>
                  <line x1={x0} x2={x1} y1={yy} y2={yy} stroke={c} strokeOpacity={0.8} strokeDasharray="5 4" />
                  {r.label && (
                    <text x={x0 + 8} y={yy - 6} className="text-[10.5px] font-medium" fill={ink(c, 80)} stroke="var(--surface)" strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">
                      {r.label}
                    </text>
                  )}
                </g>
              )
            })}

            {/* crosshair sits under the lines */}
            {idx != null && <line x1={crisp(hx)} x2={crisp(hx)} y1={top} y2={bottom} stroke="var(--fg-3)" strokeOpacity={0.7} />}

            <g clipPath={`url(#${uid}-wipe)`}>
              {shown.map((s) => {
                const vals = s.values.slice(0, n)
                const keep = decimate(vals, Math.max(50, Math.round(x1 - x0)))
                const runs = keep ? runsOf(keep.map((i) => vals[i])).map((run) => run.map((p) => ({ i: keep[p.i], v: p.v }))) : runsOf(vals)
                const dim = lg.active != null && lg.active !== s.id
                return (
                  <g key={s.id} style={{ opacity: dim ? 0.18 : 1, transition: 'opacity 160ms' }}>
                    {gaps === 'bridge' &&
                      runs.slice(1).map((run, k) => {
                        const a = runs[k][runs[k].length - 1]
                        const b = run[0]
                        return <path key={k} d={`M${pt(a.i, a.v).join(',')}L${pt(b.i, b.v).join(',')}`} fill="none" stroke={s.color} strokeWidth={1.5} strokeOpacity={0.45} strokeDasharray="1.5 4" strokeLinecap="round" />
                      })}
                    {runs.map((run, k) =>
                      run.length === 1 ? null : (
                        <path
                          key={k}
                          d={curvePath(run.map((p) => pt(p.i, p.v)), curve)}
                          fill="none"
                          stroke={s.color}
                          strokeWidth={lg.active === s.id ? 2.5 : 2}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          strokeDasharray={s.dashed ? '6 4' : undefined}
                          style={{ transition: 'd 320ms ease, stroke-width 160ms' }}
                        />
                      ),
                    )}
                    {runs.flatMap((run) =>
                      run
                        .filter(() => showMarkers || run.length === 1)
                        .map((p) => <circle key={p.i} cx={xm.pos[p.i]} cy={y(p.v)} r={run.length === 1 ? 3.25 : 3} fill="var(--surface)" stroke={s.color} strokeWidth={1.75} />),
                    )}
                  </g>
                )
              })}
            </g>

            {/* end-of-line labels */}
            {endLabels &&
              ends.map((e, k) => {
                const yy = y(e.v)
                const ex = xm.pos[e.li]
                const dim = lg.active != null && lg.active !== e.s.id
                const moved = Math.abs(endY[k] - yy) > 2.5
                const early = e.li < n - 1
                return (
                  <g key={e.s.id} className="anim-fade" style={{ animationDelay: '520ms', opacity: dim ? 0.25 : 1, transition: 'opacity 160ms' }}>
                    {early && <line x1={ex + 5} x2={x1 + 4} y1={yy} y2={yy} stroke={e.s.color} strokeOpacity={0.4} strokeDasharray="1.5 3.5" strokeLinecap="round" />}
                    {moved && <path d={`M${x1 + 3},${yy}L${x1 + 9},${endY[k]}`} fill="none" stroke={e.s.color} strokeOpacity={0.55} />}
                    <circle cx={ex} cy={yy} r={3.25} fill={e.s.color} stroke="var(--surface)" strokeWidth={1.5} />
                    <text x={x1 + 12} y={endY[k] + 4} className="text-[11.5px]">
                      {endText[k].name && (
                        <tspan className="font-medium" fill={ink(e.s.color)}>
                          {endText[k].name}{' '}
                        </tspan>
                      )}
                      <tspan className="num font-semibold" fill={endText[k].name ? 'var(--fg)' : ink(e.s.color, 80)}>
                        {endText[k].value}
                      </tspan>
                    </text>
                  </g>
                )
              })}

            {/* hover points */}
            {idx != null &&
              shown.map((s) => {
                const v = s.values[idx]
                if (v == null || !isFinite(v)) return null
                return <circle key={s.id} cx={hx} cy={y(v)} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} opacity={lg.active != null && lg.active !== s.id ? 0.3 : 1} />
              })}

            <AxisX labels={fitTicks(xm.ticks, 0, width)} y={bottom + 19} />
            {xm.time && xm.ticks.map((t, k) => <line key={k} x1={crisp(t.x)} x2={crisp(t.x)} y1={bottom} y2={bottom + 4} stroke="var(--border-strong)" />)}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {idx != null && <ChartTooltip x={hx} y={tipY} containerWidth={width} title={xm.label(idx)} rows={rows} />}
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows, vf.value)} rows={tableRows} />
    </figure>
  )
}
