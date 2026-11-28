import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, bandScale, formatter } from './core'
import { FOCUS_RING, barPath, clamp, crisp, exportLegend, fixedScale, onFill, tableColumns, textW, truncate, useChartHover, useLegend, valueFormat, wrapLabel, type ChartUnit } from './util-a'

export interface StackedBar100Series {
  id: string
  label: string
  color?: string
}

export interface StackedBar100Datum {
  label: string
  /** Absolute value per series id; shares are worked out per category. */
  values: Record<string, number | null | undefined>
}

export interface StackedBar100Props {
  data: StackedBar100Datum[]
  series: StackedBar100Series[]
  orientation?: 'horizontal' | 'vertical'
  /** Fixed height. Horizontal charts size themselves to their rows when this is left out. */
  height?: number
  /** What is printed inside a segment when it fits. */
  segmentLabels?: 'percent' | 'value' | 'none'
  /** Print each category's absolute total beside its bar. */
  totals?: boolean
  totalLabel?: string
  legend?: boolean
  /** Unit of the absolute values (shares are always percentages). */
  unit?: ChartUnit
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Flat rows for CSV export or a data table: one row per category with each series and the total. */
export function stackedBar100ToRows(data: StackedBar100Datum[], series: StackedBar100Series[], totalLabel = 'Total'): Record<string, unknown>[] {
  return data.map((d) => {
    const vals = series.map((s) => Math.max(0, d.values[s.id] ?? 0))
    return { category: d.label, ...Object.fromEntries(series.map((s, i) => [s.label, vals[i]])), [totalLabel]: vals.reduce((a, b) => a + b, 0) }
  })
}

/**
 * 100% stacked bars: every category is stretched to the same length so the mix
 * can be compared, whatever the totals are. Shares are printed inside segments
 * that have room, hovering a segment lights up that series in every bar, and
 * the absolute total can sit at the end of each bar. Hiding a series in the
 * legend rebases the rest to 100%.
 * Data: `data: { label, values: { [seriesId]: number } }[]` and `series: { id, label }[]`.
 * Negative values count as zero. Meant for up to roughly 60 categories × 8 series.
 */
export function StackedBar100({
  data,
  series,
  orientation = 'horizontal',
  height,
  segmentLabels = 'percent',
  totals = false,
  totalLabel = 'Total',
  legend = true,
  unit = 'number',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = '100% stacked bar chart',
}: StackedBar100Props) {
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const lg = useLegend(series.map((s) => s.id))
  const all = useMemo(() => series.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] })), [series])
  const shown = all.filter((s) => !lg.hidden.has(s.id))
  const n = data.length
  const m = shown.length
  const horiz = orientation === 'horizontal'
  const hover = useChartHover(n, { axis: horiz ? 'y' : 'x', cross: m })

  const stacks = data.map((d) => {
    const vals = shown.map((s) => Math.max(0, d.values[s.id] ?? 0) || 0)
    const total = vals.reduce((a, b) => a + b, 0)
    let run = 0
    return { total, segs: vals.map((v) => ({ v, f0: total ? run / total : 0, f1: total ? (run += v) / total : 0 })) }
  })
  const vf = valueFormat(f, unit, stacks.flatMap((s) => [s.total, ...s.segs.map((g) => g.v)]), format)
  const empty = n === 0 || stacks.every((s) => s.total === 0)
  const pct = (p: number) => f.percent(p, p > 0 && p < 0.00995 ? 1 : 0)
  const totalW = totals ? Math.max(textW(totalLabel, 10.5), ...stacks.map((s) => textW(vf.short(s.total), 11.5, 600))) : 0
  const pctTicks = [0, 0.25, 0.5, 0.75, 1]

  /* ---- geometry ---- */
  const H = height ?? (horiz ? Math.round((totals ? 20 : 4) + n * 40 + 26) : 340)
  const legendOn = legend && all.length > 1
  const h = Math.max(40, H - (legendOn ? 30 : 0))
  const labelW = horiz ? Math.min(clamp(width * 0.28, 70, 200), Math.max(0, ...data.map((d) => textW(d.label, 12)))) : 0
  const yTickW = textW(f.percent(1), 11) + 12
  const L = Math.round(horiz ? labelW + 14 : yTickW)
  const R = Math.round(Math.max(L + 20, width - (horiz && totals ? totalW + 12 : horiz ? 14 : 0)))
  const T = horiz ? (totals ? 20 : 4) : totals ? 22 : 8
  const xStep = (R - L) / Math.max(1, n)
  const wrapped = horiz ? [] : data.map((d) => wrapLabel(d.label, xStep - 8, 11, 2))
  const B = Math.round(h - (horiz ? 26 : wrapped.some((l) => l.length > 1) ? 40 : 27))
  const band = bandScale(n, horiz ? [T, B] : [L, R], horiz ? 0.34 : 0.3)
  const thick = Math.round(Math.max(4, Math.min(horiz ? 30 : 64, band.bandwidth)))
  const len = horiz ? R - L : B - T
  const gap = len > 200 ? 2 : 1

  const segBox = (i: number, k: number) => {
    const g = stacks[i].segs[k]
    const a = Math.round(g.f0 * len)
    const b = Math.round(g.f1 * len)
    const last = g.f1 >= 0.9999
    const size = Math.max(0, b - a - (last ? 0 : gap))
    const off = Math.round(band(i) + (band.bandwidth - thick) / 2)
    return horiz ? { x: L + a, y: off, w: size, h: thick, first: g.f0 <= 0.0001, last } : { x: off, y: B - a - size, w: thick, h: size, first: g.f0 <= 0.0001, last }
  }

  /* ---- hover ---- */
  let hi: number | null = null
  let hk: number | null = null
  if (!empty && hover.point) {
    const p = hover.point
    const along = horiz ? (p.x - L) / len : (B - p.y) / len
    const across = horiz ? p.y : p.x
    const r0 = horiz ? T : L
    const r1 = horiz ? B : R
    if (across >= r0 && across <= r1 && along >= -0.03 && along <= 1.03) {
      hi = band.indexAt(across)
      const fr = clamp(along, 0, 0.9999)
      hk = stacks[hi].segs.findIndex((g) => g.v > 0 && fr >= g.f0 && fr < g.f1)
      if (hk < 0) hk = null
    }
  } else if (!empty && hover.key) {
    hi = hover.key.i
    hk = clamp(hover.key.j, 0, m - 1)
  }
  const pct1 = (p: number) => f.percent(p, 1)
  const dimmed = (i: number, id: string) => (lg.active != null ? lg.active !== id : hi === i && hk != null && shown[hk].id !== id)

  const tableRows = useMemo(() => stackedBar100ToRows(data, series, totalLabel), [data, series, totalLabel])
  const summary = empty ? emptyLabel : `${n} categories split across ${m} series: ${shown.map((s) => s.label).join(', ')}.`
  const hb = hi != null ? segBox(hi, hk ?? 0) : null

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height: H }}>
      {legendOn && (
        <ChartLegend className="mb-3 h-[18px]" items={all.map((s) => ({ id: s.id, label: s.label, color: s.color, mark: 'bar' }))} active={lg.active} hidden={lg.hidden} onHover={lg.setActive} onToggle={lg.toggle} />
      )}
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to read values.`} className={cn('relative', FOCUS_RING)} {...hover.bind} style={{ ...hover.bind.style, height: h }}>
        {width > 0 && !empty && (
          <svg width={width} height={h} overflow="visible" className="block">
            {legendOn && exportLegend(all.map((s) => ({ label: s.label, color: s.color })))}

            {/* share axis */}
            {horiz ? (
              <>
                {pctTicks.map((t) => (
                  <line key={t} x1={crisp(L + t * len)} x2={crisp(L + t * len)} y1={T} y2={B + 4} stroke={t === 0 || t === 1 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={t === 0 || t === 1 ? undefined : '3 4'} />
                ))}
                <AxisX labels={pctTicks.map((t) => ({ x: L + t * len, text: f.percent(t), anchor: t === 1 && !totals ? ('end' as const) : ('middle' as const) }))} y={B + 20} />
                {totals && (
                  <text x={width} y={11} textAnchor="end" className="fill-fg-3 text-[10.5px]">
                    {totalLabel}
                  </text>
                )}
              </>
            ) : (
              <AxisY scale={fixedScale(0, 1, [crisp(B), crisp(B) - len], pctTicks)} x0={L} x1={R} format={(v) => f.percent(v)} />
            )}

            {hi != null && hb && (horiz ? (
              <rect x={-8} y={band(hi) - (band.step - band.bandwidth) / 2 + 1} width={width + 16} height={band.step - 2} rx={7} fill="color-mix(in oklab, var(--fg) 5%, transparent)" />
            ) : (
              <rect x={L + band.step * hi + 2} y={T - 18} width={band.step - 4} height={B - T + 18} rx={7} fill="color-mix(in oklab, var(--fg) 5%, transparent)" />
            ))}

            {data.map((d, i) => {
              const t = horiz ? truncate(d.label, labelW, 12) : ''
              const off = Math.round(band(i) + (band.bandwidth - thick) / 2)
              return (
                <g key={i}>
                  {horiz ? (
                    <text x={0} y={off + thick / 2 + 4} className={cn('text-[12px]', hi === i ? 'fill-fg' : 'fill-fg-2')}>
                      {t}
                      {t !== d.label && <title>{d.label}</title>}
                    </text>
                  ) : (
                    wrapped[i].map((line, k) => (
                      <text key={k} x={off + thick / 2} y={B + 18 + k * 13} textAnchor="middle" className={cn('text-[11px]', hi === i ? 'fill-fg' : 'fill-fg-3')}>
                        {line}
                      </text>
                    ))
                  )}
                  {stacks[i].total === 0 && (horiz ? <rect x={L} y={off} width={len} height={thick} rx={4} fill="var(--surface-3)" /> : <rect x={off} y={T} width={thick} height={len} rx={4} fill="var(--surface-3)" />)}
                  <g className={horiz ? 'anim-grow-x' : 'anim-grow-y'} style={{ transformBox: 'fill-box', animationDelay: `${Math.min(i, 16) * 45}ms` }}>
                    {shown.map((s, k) => {
                      const b = segBox(i, k)
                      if (b.w <= 0 || b.h <= 0) return null
                      const end = horiz ? (b.first && b.last ? 'all' : b.first ? 'left' : b.last ? 'right' : 'none') : b.first && b.last ? 'all' : b.last ? 'top' : b.first ? 'none' : 'none'
                      return (
                        <path
                          key={s.id}
                          d={barPath(b.x, b.y, b.w, b.h, 4, end)}
                          fill={s.color}
                          style={{ opacity: dimmed(i, s.id) ? (lg.active != null ? 0.22 : 0.45) : 1, transition: 'opacity 160ms, d 320ms cubic-bezier(0.2, 0.8, 0.2, 1)' }}
                        />
                      )
                    })}
                  </g>
                  {segmentLabels !== 'none' && (
                    <g className="anim-fade" style={{ animationDelay: `${420 + Math.min(i, 16) * 45}ms` }} aria-hidden>
                      {shown.map((s, k) => {
                        const b = segBox(i, k)
                        const g = stacks[i].segs[k]
                        const text = segmentLabels === 'percent' ? pct(g.f1 - g.f0) : vf.short(g.v)
                        if (g.v <= 0 || b.w < textW(text, 11, 600) + 8 || b.h < 15) return null
                        return (
                          <text key={s.id} x={b.x + b.w / 2} y={b.y + b.h / 2 + 4} textAnchor="middle" className="num text-[11px] font-semibold" fill={onFill(s.color)} style={{ opacity: dimmed(i, s.id) ? 0.55 : 1, transition: 'opacity 160ms' }}>
                            {text}
                          </text>
                        )
                      })}
                    </g>
                  )}
                  {totals &&
                    (horiz ? (
                      <text x={width} y={off + thick / 2 + 4} textAnchor="end" className={cn('num text-[11.5px] font-semibold', hi === i ? 'fill-fg' : 'fill-fg-2')}>
                        {vf.short(stacks[i].total)}
                      </text>
                    ) : (
                      thick + (band.step - thick) * 0.8 >= textW(vf.short(stacks[i].total), 11, 600) && (
                        <text x={off + thick / 2} y={T - 7} textAnchor="middle" className={cn('num text-[11px] font-semibold', hi === i ? 'fill-fg' : 'fill-fg-2')}>
                          {vf.short(stacks[i].total)}
                        </text>
                      )
                    ))}
                </g>
              )
            })}

            {/* outline on the segment being read */}
            {hi != null && hk != null && hb && hb.w > 0 && hb.h > 0 && (
              <rect x={hb.x - 1.5} y={hb.y - 1.5} width={hb.w + 3} height={hb.h + 3} rx={5} fill="none" stroke="var(--fg)" strokeWidth={1.5} pointerEvents="none" />
            )}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {hi != null && hb && (
          <ChartTooltip
            x={horiz ? clamp(hover.point?.x ?? hb.x + hb.w / 2, L, R) : hb.x + hb.w}
            y={horiz ? clamp(hb.y + hb.h / 2, 30 + m * 11, Math.max(30 + m * 11, h - 20)) : clamp(hover.point?.y ?? hb.y + hb.h / 2, 30 + m * 11, Math.max(30 + m * 11, h - 30 - m * 11))}
            containerWidth={width}
            width={210}
            title={data[hi].label}
            rows={shown.map((s, k) => {
              const g = stacks[hi!].segs[k]
              return {
                label: <span className="whitespace-nowrap">{s.label}</span>,
                color: s.color,
                strong: hk == null || hk === k,
                value: (
                  <span className="whitespace-nowrap">
                    <span className="mr-2 font-normal text-fg-3">{vf.short(g.v)}</span>
                    <span className="inline-block min-w-[3.2em] text-right">{pct1(g.f1 - g.f0)}</span>
                  </span>
                ),
              }
            })}
            footer={`${totalLabel} ${vf.value(stacks[hi].total)}`}
          />
        )}
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows, vf.value)} rows={tableRows} />
    </figure>
  )
}
