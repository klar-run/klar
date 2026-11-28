import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ChartLegend, ChartTooltip, PALETTE, formatter } from './core'
import { FOCUS_RING, clamp, dodge, ink, polarPt, sectorD, tableColumns, textW, truncate, useChartHover, valueFormat, type ChartUnit } from './util-a'

export interface PieChartDatum {
  /** Stable key; falls back to the label. */
  id?: string
  label: string
  value: number
  color?: string
}

export interface PieChartProps {
  data: PieChartDatum[]
  /** Most slices drawn; anything beyond is rolled into one "Other" slice. */
  maxSlices?: number
  otherLabel?: string
  /** Largest first (the "Other" slice always goes last). */
  sort?: boolean
  /** Ring instead of a full pie, with the total in the middle. A number sets the hole size (0–0.9). */
  donut?: boolean | number
  /** Small caption above the total in donut mode. */
  totalLabel?: string
  /** `outside` draws labels with leader lines; `legend` lists them underneath; `auto` picks by width. */
  labels?: 'auto' | 'outside' | 'legend' | 'none'
  height?: number
  unit?: ChartUnit
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Flat rows for CSV export or a data table: every item with its share of the total. */
export function pieChartToRows(data: PieChartDatum[]): Record<string, unknown>[] {
  const total = data.reduce((a, d) => a + Math.max(0, d.value || 0), 0)
  return data.map((d) => ({ label: d.label, value: d.value, share: total ? +(Math.max(0, d.value) / total).toFixed(4) : 0 }))
}

/**
 * Pie (or donut) for a simple part-to-whole split of up to about six slices.
 * Every slice is labelled directly with its name, share and value on leader
 * lines that never overlap; small items beyond `maxSlices` are grouped into
 * "Other". The slice under the pointer lifts out, and in donut mode the centre
 * swaps from the total to that slice.
 * Data: `{ label, value, id?, color? }[]`. Negative and zero values are left out.
 * Below about 430px wide the labels move to a legend under the pie (HTML, so an
 * exported image then carries the slices only; export at a wider size for labels).
 */
export function PieChart({
  data,
  maxSlices = 6,
  otherLabel = 'Other',
  sort = true,
  donut = false,
  totalLabel = 'Total',
  labels = 'auto',
  height = 320,
  unit = 'number',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Pie chart',
}: PieChartProps) {
  const [ref, { width, height: h }] = useMeasure()
  const f = formatter(locale, currency)

  const slices = useMemo(() => {
    const clean = data.filter((d) => d.value > 0 && isFinite(d.value)).map((d, i) => ({ id: d.id ?? d.label, label: d.label, value: d.value, color: d.color ?? PALETTE[i % PALETTE.length], members: [] as string[] }))
    const ordered = sort ? [...clean].sort((a, b) => b.value - a.value) : clean
    /* palette follows rank, so the biggest slice always gets the first colour */
    ordered.forEach((s, i) => (s.color = data.find((d) => (d.id ?? d.label) === s.id)?.color ?? PALETTE[i % PALETTE.length]))
    const cap = Math.max(2, maxSlices)
    if (ordered.length <= cap) return ordered
    const rest = ordered.slice(cap - 1)
    return [...ordered.slice(0, cap - 1), { id: '__other', label: otherLabel, value: rest.reduce((a, d) => a + d.value, 0), color: 'var(--fg-4)', members: rest.map((d) => d.label) }]
  }, [data, sort, maxSlices, otherLabel])

  const n = slices.length
  const hover = useChartHover(n)
  const total = slices.reduce((a, d) => a + d.value, 0)
  const vf = valueFormat(f, unit, [total, ...slices.map((d) => d.value)], format)
  const empty = n === 0 || total <= 0
  const pct = (p: number) => f.percent(p, 1)

  /* ---- layout ---- */
  const mode = labels === 'auto' ? (width >= 430 ? 'outside' : 'legend') : labels
  const meta = slices.map((s) => `${pct(s.value / total)} · ${vf.short(s.value)}`)
  const colW = mode === 'outside' ? Math.min(clamp(width * 0.24, 84, 170), Math.max(0, ...slices.map((s, i) => Math.max(textW(s.label, 12, 500), textW(meta[i], 11, 500))))) : 0
  const R = Math.max(30, Math.min(160, mode === 'outside' ? Math.min((h - 44) / 2, (width - 2 * (colW + 30)) / 2) : Math.min((h - 16) / 2, (width - 16) / 2)))
  const hole = donut === false ? 0 : clamp(typeof donut === 'number' ? donut : 0.64, 0, 0.9)
  const r0 = R * hole
  const cx = Math.round(width / 2)
  const cy = Math.round(h / 2)

  let run = 0
  const arcs = slices.map((s) => {
    const a0 = (run / total) * Math.PI * 2
    const a1 = ((run += s.value) / total) * Math.PI * 2
    return { a0, a1, mid: (a0 + a1) / 2 }
  })

  /* outside labels: one column per side, dodged so none overlap and leaders never cross */
  const side = arcs.map((a) => (Math.sin(a.mid) >= 0 ? 1 : -1))
  const want = arcs.map((a) => polarPt(cx, cy, R + 14, a.mid)[1])
  const labelY = new Array<number>(n).fill(0)
  for (const dir of [1, -1]) {
    const ids = arcs.map((_, i) => i).filter((i) => side[i] === dir)
    const ys = dodge(ids.map((i) => want[i]), 34, 16, Math.max(16, h - 18))
    ids.forEach((i, k) => (labelY[i] = ys[k]))
  }
  const colX = (i: number) => cx + side[i] * (R + 28)

  /* ---- hover ---- */
  let idx: number | null = null
  if (!empty && hover.point) {
    const dx = hover.point.x - cx
    const dy = hover.point.y - cy
    const dist = Math.hypot(dx, dy)
    if (dist <= R + 10 && dist >= r0 - 2) {
      let a = Math.atan2(dx, -dy)
      if (a < 0) a += Math.PI * 2
      idx = arcs.findIndex((s) => a >= s.a0 && a < s.a1)
      if (idx < 0) idx = n - 1
    } else if (mode === 'outside' && dist > R + 10) {
      const k = arcs.findIndex((_, i) => side[i] === (dx >= 0 ? 1 : -1) && Math.abs(hover.point!.y - labelY[i]) <= 17 && Math.abs(hover.point!.x - colX(i)) <= colW + 8 && (hover.point!.x - colX(i)) * side[i] >= -22)
      idx = k >= 0 ? k : null
    }
  } else if (!empty && hover.key) idx = hover.key.i
  const hs = idx != null ? slices[idx] : null

  const tableRows = useMemo(() => pieChartToRows(slices), [slices])
  const summary = empty ? emptyLabel : `${n} slices, total ${vf.value(total)}. Largest: ${slices[0].label}, ${pct(slices[0].value / total)}.`
  const big = clamp(r0 * 0.36, 15, 30)

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height }}>
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to read slices.`} className={cn('relative min-h-0 flex-1', FOCUS_RING)} {...hover.bind}>
        {width > 0 && h > 0 && (
          <svg width={width} height={h} overflow="visible" className="block">
            {empty ? (
              <circle cx={cx} cy={cy} r={(R + r0) / 2} fill="none" stroke="var(--surface-3)" strokeWidth={Math.max(2, R - r0)} strokeDasharray={hole ? undefined : '0'} />
            ) : (
              <>
                {slices.map((s, i) => {
                  const a = arcs[i]
                  const lift = idx === i ? 7 : 0
                  const [ox, oy] = polarPt(0, 0, lift, a.mid)
                  return (
                    <g key={s.id} className="anim-fade" style={{ animationDelay: `${i * 70}ms` }}>
                      <path
                        d={sectorD(cx, cy, r0, R, a.a0, a.a1)}
                        fill={s.color}
                        stroke="var(--surface)"
                        strokeWidth={n > 1 ? 2 : 0}
                        strokeLinejoin="round"
                        style={{ transform: `translate(${ox}px, ${oy}px)`, opacity: idx != null && idx !== i ? 0.55 : 1, transition: 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 160ms' }}
                      />
                    </g>
                  )
                })}

                {mode === 'outside' &&
                  slices.map((s, i) => {
                    const a = arcs[i]
                    const [x1, y1] = polarPt(cx, cy, R + 4, a.mid)
                    const [x2, y2] = polarPt(cx, cy, R + 14, a.mid)
                    const ex = colX(i) - side[i] * 6
                    /* radial stub, a slanted run to the label's height, then a short level tail */
                    const kx = side[i] > 0 ? Math.max(x2, ex - 10) : Math.min(x2, ex + 10)
                    const on = idx === i
                    const name = truncate(s.label, colW, 12, 500)
                    return (
                      <g key={s.id} className="anim-fade" style={{ animationDelay: `${300 + i * 70}ms`, opacity: idx != null && !on ? 0.5 : 1, transition: 'opacity 160ms' }}>
                        <path d={`M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}L${kx.toFixed(1)},${labelY[i].toFixed(1)}L${ex.toFixed(1)},${labelY[i].toFixed(1)}`} fill="none" stroke={on ? 'var(--fg-2)' : 'var(--fg-4)'} strokeLinejoin="round" />
                        <circle cx={x1} cy={y1} r={1.75} fill={on ? 'var(--fg-2)' : 'var(--fg-4)'} />
                        <text x={colX(i)} y={labelY[i] - 2} textAnchor={side[i] > 0 ? 'start' : 'end'} className="fill-fg text-[12px] font-medium">
                          {name}
                          {name !== s.label && <title>{s.label}</title>}
                        </text>
                        <text x={colX(i)} y={labelY[i] + 12} textAnchor={side[i] > 0 ? 'start' : 'end'} className="num text-[11px]">
                          <tspan className="font-semibold" fill={ink(s.color, 78)}>
                            {pct(s.value / total)}
                          </tspan>
                          <tspan className="fill-fg-3"> · {vf.short(s.value)}</tspan>
                        </text>
                      </g>
                    )
                  })}

                {hole > 0 && r0 >= 34 && (
                  <g pointerEvents="none">
                    <text x={cx} y={cy - big * 0.62} textAnchor="middle" className="fill-fg-3 text-[11px]">
                      {truncate(hs ? hs.label : totalLabel, r0 * 1.7, 11)}
                    </text>
                    <text x={cx} y={cy + big * 0.42} textAnchor="middle" className="num fill-fg font-semibold" style={{ fontSize: big, letterSpacing: '-0.02em' }}>
                      {vf.short(hs ? hs.value : total)}
                    </text>
                    {hs && (
                      <text x={cx} y={cy + big * 0.42 + 17} textAnchor="middle" className="num text-[11.5px] font-semibold" fill={ink(hs.color, 78)}>
                        {pct(hs.value / total)}
                      </text>
                    )}
                  </g>
                )}
              </>
            )}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {/* the slice being read is announced even when its label, not a tooltip, carries the numbers */}
        <div role="status" className="sr-only">
          {hs ? `${hs.label}: ${pct(hs.value / total)}, ${vf.value(hs.value)}` : ''}
        </div>
        {hs && idx != null && (mode !== 'outside' || hs.members.length > 0 || (hole > 0 && r0 < 34)) && (
          <ChartTooltip
            x={polarPt(cx, cy, R * 0.72, arcs[idx].mid)[0]}
            y={clamp(polarPt(cx, cy, R * 0.72, arcs[idx].mid)[1], 44, Math.max(44, h - 44))}
            containerWidth={width}
            title={hs.label}
            rows={[
              { label: 'Share', color: hs.color, value: pct(hs.value / total) },
              { label: 'Value', value: vf.value(hs.value), strong: false },
            ]}
            footer={hs.members.length ? `${hs.members.length} items: ${hs.members.slice(0, 4).join(', ')}${hs.members.length > 4 ? '…' : ''}` : undefined}
          />
        )}
      </div>
      {mode === 'legend' && !empty && (
        <ChartLegend className="mt-3 justify-center" items={slices.map((s) => ({ id: s.id, label: s.label, color: s.color, value: pct(s.value / total), mark: 'bar' as const }))} active={hs?.id ?? null} />
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={tableColumns(tableRows).map((c) => ({ ...c, format: (v: unknown) => (typeof v === 'number' ? (c.key === 'share' ? f.percent(v, 1) : vf.value(v)) : String(v ?? '')) }))}
        rows={tableRows}
      />
    </figure>
  )
}
