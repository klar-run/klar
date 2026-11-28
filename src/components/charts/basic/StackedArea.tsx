import { useId, useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, formatter } from './core'
import {
  FOCUS_RING,
  clamp,
  crisp,
  curvePath,
  dodge,
  exportLegend,
  fitTicks,
  fixedScale,
  ink,
  nearestIndex,
  tableColumns,
  textW,
  truncate,
  useChartHover,
  useLegend,
  valueFormat,
  xModel,
  xText,
  yScale,
  type ChartUnit,
  type Pt,
  type XValue,
} from './util-a'

export interface StackedAreaSeries {
  id: string
  label: string
  /** One value per x position. Missing or negative values count as zero. */
  values: (number | null | undefined)[]
  color?: string
}

export interface StackedAreaProps {
  /** X positions: dates are spaced in proportion to time, strings and numbers evenly. */
  x: XValue[]
  /** Drawn bottom to top in this order. */
  series: StackedAreaSeries[]
  /** `absolute` stacks the values; `percent` stretches every moment to 100%. */
  mode?: 'absolute' | 'percent'
  curve?: 'smooth' | 'linear'
  height?: number
  /** Name and latest value (or share) at the right edge of each layer. */
  endLabels?: boolean
  legend?: boolean
  yLabel?: string
  totalLabel?: string
  unit?: ChartUnit
  locale?: string
  currency?: string
  format?: (v: number) => string
  dateFormat?: Intl.DateTimeFormatOptions
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Flat rows for CSV export or a data table: one row per x position, one column per series. */
export function stackedAreaToRows(x: XValue[], series: Pick<StackedAreaSeries, 'label' | 'values'>[]): Record<string, unknown>[] {
  return x.map((v, i) => ({ x: xText(v), ...Object.fromEntries(series.map((s) => [s.label, s.values[i] ?? null])) }))
}

/**
 * Stacked area chart: how a total is made up over time. `absolute` mode shows
 * the real amounts piling up; `percent` mode shows only the mix. A crosshair
 * reads every layer's value and share, layers are labelled at their right
 * edge, and the legend highlights or hides a layer (the rest restack).
 * Data: `x: (Date | string | number)[]` and `series: { id, label, values: number[] }[]`.
 * Scale: beyond about two points per pixel the layers are drawn from an even
 * sample of the points; readouts still use every point.
 */
export function StackedArea({
  x,
  series,
  mode = 'absolute',
  curve = 'smooth',
  height = 340,
  endLabels = true,
  legend = true,
  yLabel,
  totalLabel = 'Total',
  unit = 'number',
  locale,
  currency,
  format,
  dateFormat,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Stacked area chart',
}: StackedAreaProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width, height: h }] = useMeasure()
  const f = formatter(locale, currency)
  const lg = useLegend(series.map((s) => s.id))
  const n = x.length
  const hover = useChartHover(n)
  const all = useMemo(() => series.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] })), [series])
  const shown = all.filter((s) => !lg.hidden.has(s.id))
  const m = shown.length
  const pctMode = mode === 'percent'

  /* raw[k][i], totals[i], and cumulative tops in data units */
  const raw = shown.map((s) => Array.from({ length: n }, (_, i) => Math.max(0, s.values[i] ?? 0) || 0))
  const totals = Array.from({ length: n }, (_, i) => raw.reduce((a, r) => a + r[i], 0))
  const tops: number[][] = []
  raw.forEach((r, k) => tops.push(r.map((v, i) => (k ? tops[k - 1][i] : 0) + (pctMode ? (totals[i] ? v / totals[i] : 0) : v))))
  const vf = valueFormat(f, unit, [...raw.flat(), ...totals], format)
  const empty = n === 0 || m === 0 || totals.every((t) => t === 0)
  const share = (k: number, i: number) => (totals[i] ? raw[k][i] / totals[i] : 0)
  const pct = (p: number) => f.percent(p, p > 0 && p < 0.00995 ? 1 : 0)

  /* ---- geometry ---- */
  const padT = yLabel ? 24 : 10
  const padB = 28
  const bottomPx = Math.max(padT + 20, h - padB)
  const probe = yScale([0, Math.max(1e-9, ...totals)], padT, bottomPx, { zero: true })
  const y = pctMode ? fixedScale(0, 1, [probe.range[0], probe.range[0] - Math.floor((probe.range[0] - padT) / 4) * 4], [0, 0.25, 0.5, 0.75, 1]) : probe
  const tick = pctMode ? (v: number) => f.percent(v) : vf.axis(y.ticks)
  const bottom = y.range[0]
  const top = y.range[1]
  const padL = Math.max(26, ...y.ticks.map((t) => textW(tick(t), 11))) + 12
  const last = n - 1
  const withNames = width >= 520
  const endText = shown.map((s, k) => ({ name: withNames ? truncate(s.label, 104, 11.5, 500) : '', value: empty ? '' : pctMode ? pct(share(k, last)) : vf.short(raw[k][last]) }))
  const endW = endLabels && !empty ? Math.max(0, ...endText.map((t) => (t.name ? textW(t.name, 11.5, 500) + 7 : 0) + textW(t.value, 11.5, 600))) : 0
  const padR = endW ? Math.ceil(endW) + 16 : 10
  const x0 = crisp(padL)
  const x1 = Math.max(x0 + 10, width - padR)
  const xm = xModel(x, x0, x1, f, { dateFormat })

  const stride = Math.max(1, Math.floor(n / Math.max(1, (x1 - x0) / 2)))
  const keep = Array.from({ length: n }, (_, i) => i).filter((i) => i % stride === 0 || i === last)
  const line = (k: number): Pt[] => keep.map((i) => [xm.pos[i], k < 0 ? bottom : y(tops[k][i])])

  const mids = shown.map((_, k) => (y(tops[k][last] ?? 0) + (k ? y(tops[k - 1][last] ?? 0) : bottom)) / 2)
  const endY = dodge(mids, 15, top + 4, bottom - 4)

  /* ---- hover ---- */
  const idx = empty ? null : hover.point ? nearestIndex(xm.pos, hover.point.x) : (hover.key?.i ?? null)
  const hx = idx != null ? xm.pos[idx] : 0
  const tipHalf = 34 + m * 11
  const tableRows = useMemo(() => stackedAreaToRows(x, series).slice(0, 500), [x, series])
  const summary = empty ? emptyLabel : `${m} layers over ${n} points, ${xm.label(0)} to ${xm.label(last)}. Latest total ${vf.value(totals[last])}.`
  const legendOn = legend && all.length > 1

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height }}>
      {legendOn && (
        <ChartLegend className="mb-3" items={all.map((s) => ({ id: s.id, label: s.label, color: s.color, mark: 'bar' }))} active={lg.active} hidden={lg.hidden} onHover={lg.setActive} onToggle={lg.toggle} />
      )}
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to read values.`} className={cn('relative min-h-0 flex-1', FOCUS_RING)} {...hover.bind}>
        {width > 0 && h > 0 && (
          <svg width={width} height={h} overflow="visible" className="block">
            <defs>
              <clipPath id={`${uid}-wipe`}>
                <rect x={x0 - 2} y={top - 10} width={x1 - x0 + 8} height={bottom - top + 20} className="anim-grow-x" style={{ transformBox: 'fill-box' }} />
              </clipPath>
            </defs>
            {legendOn && exportLegend(all.map((s) => ({ label: s.label, color: s.color })))}
            {yLabel && (
              <text x={0} y={11} className="fill-fg-3 text-[11px]">
                {yLabel}
              </text>
            )}
            <AxisY scale={y} x0={x0} x1={x1} format={tick} />

            {!empty && n === 1 && (
              <g className="anim-grow-y" style={{ transformBox: 'fill-box' }}>
                {shown.map((s, k) => {
                  const yt = y(tops[k][0])
                  const yb = k ? y(tops[k - 1][0]) : bottom
                  return <rect key={s.id} x={xm.pos[0] - 18} y={yt} width={36} height={Math.max(0, yb - yt - (k < m - 1 ? 0 : 0))} fill={`color-mix(in oklab, ${s.color} 62%, var(--surface))`} stroke="var(--surface)" strokeWidth={1.5} opacity={lg.active != null && lg.active !== s.id ? 0.3 : 1} />
                })}
              </g>
            )}
            {!empty && n > 1 && (
              <g clipPath={`url(#${uid}-wipe)`}>
                {shown.map((s, k) => {
                  const up = line(k)
                  const down = line(k - 1).reverse()
                  const dim = lg.active != null && lg.active !== s.id
                  return (
                    <g key={s.id} style={{ opacity: dim ? 0.3 : 1, transition: 'opacity 160ms' }}>
                      <path d={`${curvePath(up, curve)}${curvePath(down, curve, false)}Z`} fill={`color-mix(in oklab, ${s.color} 62%, var(--surface))`} style={{ transition: 'd 380ms cubic-bezier(0.2, 0.8, 0.2, 1)' }} />
                      <path d={curvePath(up, curve)} fill="none" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" style={{ transition: 'd 380ms cubic-bezier(0.2, 0.8, 0.2, 1)' }} />
                      <path d={curvePath(up, curve)} fill="none" stroke={s.color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" style={{ transition: 'd 380ms cubic-bezier(0.2, 0.8, 0.2, 1)' }} />
                    </g>
                  )
                })}
              </g>
            )}

            {/* gridlines read through the layers, faintly */}
            {!empty && y.ticks.slice(1).map((t) => <line key={t} x1={x0} x2={x1} y1={y(t)} y2={y(t)} stroke="var(--surface)" strokeOpacity={0.35} strokeDasharray="3 4" />)}

            {endLabels &&
              !empty &&
              shown.map((s, k) => {
                const dim = lg.active != null && lg.active !== s.id
                const moved = Math.abs(endY[k] - mids[k]) > 2.5
                return (
                  <g key={s.id} className="anim-fade" style={{ animationDelay: '520ms', opacity: dim ? 0.25 : 1, transition: 'opacity 160ms' }}>
                    <path d={`M${x1 + 3},${mids[k]}L${x1 + 9},${endY[k]}`} fill="none" stroke={s.color} strokeOpacity={moved ? 0.7 : 0} />
                    <text x={x1 + 12} y={endY[k] + 4} className="text-[11.5px]">
                      {endText[k].name && (
                        <tspan className="font-medium" fill={ink(s.color)}>
                          {endText[k].name}{' '}
                        </tspan>
                      )}
                      <tspan className="num font-semibold" fill={endText[k].name ? 'var(--fg)' : ink(s.color, 80)}>
                        {endText[k].value}
                      </tspan>
                    </text>
                  </g>
                )
              })}

            {idx != null && (
              <g>
                <line x1={crisp(hx)} x2={crisp(hx)} y1={top} y2={bottom} stroke="var(--fg)" strokeOpacity={0.55} />
                {shown.map((s, k) => (
                  <circle key={s.id} cx={hx} cy={y(tops[k][idx])} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} opacity={lg.active != null && lg.active !== s.id ? 0.3 : 1} />
                ))}
              </g>
            )}

            <AxisX labels={fitTicks(xm.ticks, 0, width)} y={bottom + 19} />
            {xm.time && xm.ticks.map((t, k) => <line key={k} x1={crisp(t.x)} x2={crisp(t.x)} y1={bottom} y2={bottom + 4} stroke="var(--border-strong)" />)}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {idx != null && (
          <ChartTooltip
            x={hx}
            y={clamp(hover.point?.y ?? (top + bottom) / 2, tipHalf, Math.max(tipHalf, h - tipHalf))}
            containerWidth={width}
            width={220}
            title={xm.label(idx)}
            rows={shown
              .map((s, k) => ({
                label: <span className="whitespace-nowrap">{s.label}</span>,
                color: s.color,
                strong: lg.active ? lg.active === s.id : true,
                value: (
                  <span className="whitespace-nowrap">
                    {pctMode ? <span className="mr-2 font-normal text-fg-3">{vf.short(raw[k][idx])}</span> : null}
                    {pctMode ? <span className="inline-block min-w-[3.2em] text-right">{f.percent(share(k, idx), 1)}</span> : vf.value(raw[k][idx])}
                    {!pctMode ? <span className="ml-2 inline-block min-w-[3.2em] text-right font-normal text-fg-3">{f.percent(share(k, idx), 1)}</span> : null}
                  </span>
                ),
              }))
              .reverse()}
            footer={
              <span className="flex justify-between gap-4">
                {totalLabel}
                <span className="num font-semibold text-fg">{vf.value(totals[idx])}</span>
              </span>
            }
          />
        )}
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows, vf.value)} rows={tableRows} />
    </figure>
  )
}
