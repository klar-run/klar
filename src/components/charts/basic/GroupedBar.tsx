import { useMemo, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, bandScale, extent, formatter } from './core'
import { FOCUS_RING, barPath, clamp, exportLegend, spacedTicks, tableColumns, textW, truncate, useChartHover, useLegend, valueFormat, wrapLabel, xScale, yScale, type ChartUnit } from './util-a'

export interface GroupedBarSeries {
  id: string
  label: string
  color?: string
}

export interface GroupedBarDatum {
  label: string
  /** Value per series id; a missing or `null` value leaves that slot empty. */
  values: Record<string, number | null | undefined>
}

export interface GroupedBarProps {
  data: GroupedBarDatum[]
  /** Two to four series read best. */
  series: GroupedBarSeries[]
  orientation?: 'vertical' | 'horizontal'
  height?: number
  /** Value on each bar; `auto` shows them only when every label fits its bar. */
  valueLabels?: boolean | 'auto'
  legend?: boolean
  yLabel?: string
  unit?: ChartUnit
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Flat rows for CSV export or a data table: one row per category, one column per series. */
export function groupedBarToRows(data: GroupedBarDatum[], series: GroupedBarSeries[]): Record<string, unknown>[] {
  return data.map((d) => ({ category: d.label, ...Object.fromEntries(series.map((s) => [s.label, d.values[s.id] ?? null])) }))
}

/**
 * Grouped bars: two to four series side by side in each category, standing up
 * or lying down. Values are printed on the bars when they fit, hovering a
 * category reads all of its series, and the legend highlights or hides a series.
 * Negative values hang below the zero line.
 * Data: `data: { label, values: { [seriesId]: number } }[]` and `series: { id, label }[]`.
 * Meant for up to roughly 60 categories × 4 series; aggregate beyond that.
 */
export function GroupedBar({
  data,
  series,
  orientation = 'vertical',
  height = 340,
  valueLabels = 'auto',
  legend = true,
  yLabel,
  unit = 'number',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Grouped bar chart',
}: GroupedBarProps) {
  const [ref, { width, height: h }] = useMeasure()
  const f = formatter(locale, currency)
  const lg = useLegend(series.map((s) => s.id))
  const all = useMemo(() => series.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] })), [series])
  const shown = all.filter((s) => !lg.hidden.has(s.id))
  const n = data.length
  const m = shown.length
  const vert = orientation === 'vertical'
  const hover = useChartHover(n, { axis: vert ? 'x' : 'y' })

  const val = (d: GroupedBarDatum, id: string) => {
    const v = d.values[id]
    return v != null && isFinite(v) ? v : null
  }
  const nums = data.flatMap((d) => shown.map((s) => val(d, s.id)).filter((v): v is number => v != null))
  const vf = valueFormat(f, unit, nums, format)
  const empty = n === 0 || nums.length === 0
  const hasNeg = nums.some((v) => v < 0)
  const widestValue = Math.max(0, ...nums.map((v) => textW(vf.short(v), 10.5, 500)))

  /* ---- geometry ---- */
  type Bar = { key: string; ci: number; sid: string; color: string; d: string; lx: number; ly: number; anchor: 'start' | 'middle' | 'end'; text: string; neg: boolean }
  const bars: Bar[] = []
  let labelsFit = false
  let plot = { x0: 0, x1: width, top: 0, bottom: h }
  let axes: (hi: number | null) => ReactNode = () => null
  let bandAt: (i: number) => { a: number; b: number } = () => ({ a: 0, b: 0 })
  let indexAt: (p: { x: number; y: number }) => number = () => 0

  if (vert) {
    const padT = (yLabel ? 24 : 6) + 14
    const probeStep = Math.max(1, (width - 60) / Math.max(1, n))
    const lines = data.map((d) => wrapLabel(d.label, probeStep - 8, 11, 2))
    const padB = probeStep >= 38 && lines.some((l) => l.length > 1) ? 40 : 27
    const y = yScale(extent(nums), padT, Math.max(padT + 20, h - padB - (hasNeg ? 12 : 0)), { zero: true })
    const tick = vf.axis(y.ticks)
    const x0 = Math.round(Math.max(26, ...y.ticks.map((t) => textW(tick(t), 11))) + 12) + 0.5
    const x1 = Math.max(x0 + 10, width)
    const band = bandScale(n, [x0, x1], 0.26)
    const gap = m > 1 ? clamp(band.bandwidth * 0.04, 1.5, 3) : 0
    const bw = Math.max(1, Math.min(40, (band.bandwidth - gap * (m - 1)) / Math.max(1, m)))
    const groupW = bw * m + gap * (m - 1)
    labelsFit = widestValue <= bw + gap - 1
    const wrapped = data.map((d) => wrapLabel(d.label, band.step - 8, 11, 2))
    plot = { x0, x1, top: y.range[1], bottom: y.range[0] }
    bandAt = (i) => ({ a: x0 + band.step * i, b: x0 + band.step * (i + 1) })
    indexAt = (p) => band.indexAt(p.x)
    data.forEach((d, ci) => {
      const gx = band(ci) + (band.bandwidth - groupW) / 2
      shown.forEach((s, si) => {
        const v = val(d, s.id)
        if (v == null) return
        const bx = gx + si * (bw + gap)
        const yv = y(v)
        const y0 = y(0)
        const neg = v < 0
        bars.push({
          key: `${ci}-${s.id}`,
          ci,
          sid: s.id,
          color: s.color,
          d: barPath(bx, Math.min(yv, y0), bw, Math.max(1.5, Math.abs(yv - y0)), Math.min(3.5, bw / 3), neg ? 'bottom' : 'top'),
          lx: bx + bw / 2,
          ly: neg ? yv + 13 : yv - 5,
          anchor: 'middle',
          text: vf.short(v),
          neg,
        })
      })
    })
    axes = (hi) => (
      <>
        {yLabel && (
          <text x={0} y={11} className="fill-fg-3 text-[11px]">
            {yLabel}
          </text>
        )}
        <AxisY scale={y} x0={x0} x1={x1} format={tick} />
        {band.step < 38 && <AxisX labels={data.map((d, i) => ({ x: band(i) + band.bandwidth / 2, text: d.label }))} y={y.range[0] + (hasNeg ? 12 : 0) + 18} />}
        <g aria-hidden>
          {band.step >= 38 && wrapped.map((ls, i) =>
            ls.map((line, k) => (
              <text key={`${i}-${k}`} x={band(i) + band.bandwidth / 2} y={y.range[0] + (hasNeg ? 12 : 0) + 18 + k * 13} textAnchor="middle" className={cn('text-[11px]', hi === i ? 'fill-fg' : 'fill-fg-3')}>
                {line}
              </text>
            )),
          )}
        </g>
      </>
    )
  } else {
    const padT = 4
    const axisH = 26
    const labelW = Math.min(clamp(width * 0.28, 80, 200), Math.max(0, ...data.map((d) => textW(d.label, 12))))
    const valW = widestValue + 10
    const left = labelW + 14 + (hasNeg ? valW : 0)
    const right = Math.max(left + 20, width - valW)
    const [lo, hi] = extent(nums)
    const x = xScale([Math.min(0, lo), Math.max(0, hi)], left, right, { zero: true, ticks: width < 520 ? 3 : 5 })
    const tick = vf.axis(x.ticks)
    const bottom = Math.max(padT + 20, h - axisH)
    const band = bandScale(n, [padT, bottom], 0.3)
    const gap = m > 1 ? 2 : 0
    const bw = Math.max(1, Math.min(22, (band.bandwidth - gap * (m - 1)) / Math.max(1, m)))
    const groupH = bw * m + gap * (m - 1)
    labelsFit = bw >= 9
    plot = { x0: left, x1: right, top: padT, bottom }
    bandAt = (i) => ({ a: padT + band.step * i, b: padT + band.step * (i + 1) })
    indexAt = (p) => band.indexAt(p.y)
    data.forEach((d, ci) => {
      const gy = band(ci) + (band.bandwidth - groupH) / 2
      shown.forEach((s, si) => {
        const v = val(d, s.id)
        if (v == null) return
        const by = gy + si * (bw + gap)
        const xv = x(v)
        const x0 = x(0)
        const neg = v < 0
        bars.push({
          key: `${ci}-${s.id}`,
          ci,
          sid: s.id,
          color: s.color,
          d: barPath(Math.min(xv, x0), by, Math.max(1.5, Math.abs(xv - x0)), bw, Math.min(3.5, bw / 3), neg ? 'left' : 'right'),
          lx: neg ? xv - 6 : xv + 6,
          ly: by + bw / 2 + 3.5,
          anchor: neg ? 'end' : 'start',
          text: vf.short(v),
          neg,
        })
      })
    })
    axes = (hi) => (
      <>
        {x.ticks.map((t) => (
          <line key={t} x1={x(t)} x2={x(t)} y1={padT} y2={bottom + 4} stroke={t === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={t === 0 ? undefined : '3 4'} />
        ))}
        <AxisX labels={spacedTicks(x.ticks, x, tick).map((t) => ({ x: x(t), text: tick(t) }))} y={bottom + 20} />
        <g aria-hidden>
          {data.map((d, i) => {
            const t = truncate(d.label, labelW, 12)
            return (
              <text key={i} x={0} y={band(i) + band.bandwidth / 2 + 4} className={cn('text-[12px]', hi === i ? 'fill-fg' : 'fill-fg-2')}>
                {t}
                {t !== d.label && <title>{d.label}</title>}
              </text>
            )
          })}
        </g>
      </>
    )
  }

  /* ---- hover ---- */
  const inside = hover.point && hover.point.y >= plot.top - 16 && hover.point.y <= h
  const idx = empty ? null : hover.point ? (inside ? indexAt(hover.point) : null) : (hover.key?.i ?? null)
  const showLabels = valueLabels === true || (valueLabels === 'auto' && labelsFit)
  const hb = idx != null ? bandAt(idx) : null
  const hd = idx != null ? data[idx] : null

  const tableRows = useMemo(() => groupedBarToRows(data, series), [data, series])
  const summary = empty ? emptyLabel : `${n} categories, ${m} series: ${shown.map((s) => s.label).join(', ')}.`

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height }}>
      {legend && all.length > 1 && (
        <ChartLegend className="mb-3" items={all.map((s) => ({ id: s.id, label: s.label, color: s.color, mark: 'bar' }))} active={lg.active} hidden={lg.hidden} onHover={lg.setActive} onToggle={lg.toggle} />
      )}
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to read values.`} className={cn('relative min-h-0 flex-1', FOCUS_RING)} {...hover.bind}>
        {width > 0 && h > 0 && (
          <svg width={width} height={h} overflow="visible" className="block">
            {legend && all.length > 1 && exportLegend(all.map((s) => ({ label: s.label, color: s.color })))}
            {hb &&
              (vert ? (
                <rect x={hb.a + 2} y={plot.top - 14} width={hb.b - hb.a - 4} height={plot.bottom - plot.top + 14} rx={7} fill="color-mix(in oklab, var(--fg) 5%, transparent)" />
              ) : (
                <rect x={-8} y={hb.a + 1} width={width + 16} height={hb.b - hb.a - 2} rx={7} fill="color-mix(in oklab, var(--fg) 5%, transparent)" />
              ))}
            {axes(idx)}
            {bars.map((b) => {
              const dim = (lg.active != null && lg.active !== b.sid) || (idx != null && idx !== b.ci)
              return (
                <g key={b.key} style={{ opacity: dim ? (lg.active != null && lg.active !== b.sid ? 0.22 : 0.5) : 1, transition: 'opacity 160ms' }}>
                  <path
                    d={b.d}
                    fill={b.color}
                    className={vert ? 'anim-grow-y' : 'anim-grow-x'}
                    style={{
                      transformBox: 'fill-box',
                      transformOrigin: vert ? (b.neg ? 'top' : 'bottom') : b.neg ? 'right' : 'left',
                      animationDelay: `${Math.min(b.ci, 16) * 40}ms`,
                      transition: 'd 320ms cubic-bezier(0.2, 0.8, 0.2, 1)',
                    }}
                  />
                  {(showLabels || idx === b.ci) && (labelsFit || !vert) && (
                    <text x={b.lx} y={b.ly} textAnchor={b.anchor} className={cn('num text-[10.5px] font-medium', idx === b.ci ? 'fill-fg' : 'fill-fg-2')}>
                      {b.text}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {hd && hb && idx != null && (
          <ChartTooltip
            x={vert ? (hb.a + hb.b) / 2 + Math.min(40, (hb.b - hb.a) / 2 - 6) : clamp(hover.point?.x ?? plot.x1, plot.x0, plot.x1)}
            y={vert ? clamp(hover.point?.y ?? (plot.top + plot.bottom) / 2, 30 + m * 11, Math.max(30 + m * 11, h - 30 - m * 11)) : (hb.a + hb.b) / 2}
            containerWidth={width}
            title={hd.label}
            rows={shown.map((s) => {
              const v = val(hd, s.id)
              return { label: <span className="whitespace-nowrap">{s.label}</span>, color: s.color, value: v != null ? vf.value(v) : '–', strong: lg.active ? lg.active === s.id : true }
            })}
          />
        )}
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows, vf.value)} rows={tableRows} />
    </figure>
  )
}
