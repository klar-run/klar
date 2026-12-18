import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ChartLegend, ChartTooltip, PALETTE, formatter, niceTicks } from './core'
import { exportLegend, polarPt, sectorD, truncate, useLegend, valueFormat, type ChartUnit } from './util-a'
import { PLOT_FOCUS, textW, tipRows, useActive, useFontsReady } from './util-b'

export interface CircularBarDatum {
  label: string
  value: number
  /** Group id (from `groups`): colours the bar and, with `groupGap`, opens a gap between groups. */
  group?: string
}

export interface CircularBarGroup {
  id: string
  label: string
  color?: string
}

export interface CircularBarProps {
  data: CircularBarDatum[]
  groups?: CircularBarGroup[]
  /** `desc` ranks the bars (within each group when grouped); `none` keeps input order. */
  sort?: 'desc' | 'none'
  /** `sqrt`: each bar's area is true to its value (the outer end sits further out to make up for the wider ring); `linear`: length is. */
  scale?: 'sqrt' | 'linear'
  /** Empty slots, in bar widths, between groups. */
  groupGap?: number
  /** Inner hole as a fraction of the outer radius. */
  inner?: number
  /** Degrees of the circle the bars use; the rest is an opening centred on 12 o'clock where the value rings are labelled. */
  sweep?: number
  /** Fix the value at the outer ring; defaults to a nice value above the largest bar. */
  max?: number
  height?: number
  unit?: ChartUnit
  format?: (v: number) => string
  /** Name of the measure, used in the readout, the centre and the data table. */
  valueLabel?: string
  /** Caption under the centre total, e.g. "tickets, Q4". */
  centerLabel?: string
  legend?: boolean
  locale?: string
  currency?: string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/* ------------------------------------------------------------------ */
/*  Geometry                                                          */
/* ------------------------------------------------------------------ */

/**
 * Outer radius of a bar of `value` growing out from `r0` towards `R` (reached at `max`).
 * `linear` maps value to length; `sqrt` maps it to the annular sector's area,
 * r = √(r0² + (R² − r0²)·v / max), so a bar twice the value covers twice the ink.
 */
// oxlint-disable-next-line react/only-export-components -- geometry helper exported with its chart (public API)
export function circularBarRadius(value: number, max: number, r0: number, R: number, scale: 'sqrt' | 'linear' = 'sqrt'): number {
  if (!(max > 0) || !(value > 0)) return r0
  const u = Math.min(1, value / max)
  return scale === 'linear' ? r0 + (R - r0) * u : Math.sqrt(r0 * r0 + (R * R - r0 * r0) * u)
}

export interface CircularBarSlot {
  /** Index into the input data. */
  index: number
  /** Start and end angle, radians clockwise from 12 o'clock. */
  a0: number
  a1: number
}

/**
 * Orders the bars (ranked inside each group, groups in `groups` order) and gives
 * each an equal angular slot of `sweep` radians, leaving `groupGap` empty slots
 * between groups and a pad of `pad` (fraction of a slot) on each side of a bar.
 */
// oxlint-disable-next-line react/only-export-components -- geometry helper exported with its chart (public API)
export function circularBarLayout(
  data: CircularBarDatum[],
  { groups, sort = 'desc', groupGap = 1, sweep = Math.PI * 2, pad = 0.14 }: { groups?: string[]; sort?: 'desc' | 'none'; groupGap?: number; sweep?: number; pad?: number } = {},
): CircularBarSlot[] {
  const idx = data.map((_, i) => i)
  const byValue = (a: number, b: number) => (sort === 'desc' ? (data[b].value || 0) - (data[a].value || 0) || a - b : a - b)
  let runs: number[][]
  if (groups?.length) {
    runs = groups.map((g) => idx.filter((i) => data[i].group === g).sort(byValue))
    const rest = idx.filter((i) => !groups.includes(data[i].group ?? '')).sort(byValue)
    if (rest.length) runs.push(rest)
    runs = runs.filter((r) => r.length)
  } else runs = [idx.sort(byValue)]
  const gaps = runs.length > 1 ? Math.max(0, groupGap) * (sweep >= Math.PI * 2 - 1e-9 ? runs.length : runs.length - 1) : 0
  const slots = data.length + gaps
  const step = slots ? sweep / slots : 0
  const out: CircularBarSlot[] = []
  let at = 0
  runs.forEach((run, k) => {
    if (k > 0) at += Math.max(0, groupGap)
    for (const i of run) {
      out.push({ index: i, a0: (at + pad) * step, a1: (at + 1 - pad) * step })
      at++
    }
  })
  /* a closed ring: shift by half a gap so the first group gap straddles 12 o'clock;
     an open one: centre the opening on 12 o'clock */
  const shift = sweep >= Math.PI * 2 - 1e-9 ? (runs.length > 1 ? (Math.max(0, groupGap) * step) / 2 : 0) : (Math.PI * 2 - sweep) / 2
  if (shift) out.forEach((s) => ((s.a0 += shift), (s.a1 += shift)))
  return out
}

/** Flat rows for CSV export or a data table: one per bar, in the drawn order. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function circularBarToRows(data: CircularBarDatum[], groups?: CircularBarGroup[]): Record<string, unknown>[] {
  return data.map((d) => ({ label: d.label, ...(groups?.length ? { group: groups.find((g) => g.id === d.group)?.label ?? d.group ?? '' } : {}), value: d.value }))
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

/**
 * Circular bar chart: a ranked bar chart wrapped round a ring, for long lists
 * (20–80 items) that would make a very tall bar chart. Bars grow outwards from
 * an inner hole, area-true by default (√ scale) so outer bars are not flattered
 * by the wider ring; names run radially from each bar's tip and flip on the left
 * half to stay upright; dashed value rings give the scale. Optional groups get
 * their own colour, a gap and a coloured arc round the hole. The
 * hole holds the grand total, or the hovered bar.
 *
 * Data: `{ label, value, group? }[]`, with `groups: { id, label, color? }[]`.
 *
 * Interaction: hover or tap a bar; the arrow keys walk the ring clockwise; Esc
 * clears. The legend highlights and hides a group.
 * Comfortable size: 12–90 bars in up to 8 groups.
 */
export function CircularBar({
  data,
  groups,
  sort = 'desc',
  scale = 'sqrt',
  groupGap = 1.5,
  inner = 0.34,
  sweep = 334,
  max,
  height = 560,
  unit = 'number',
  format,
  valueLabel = 'Value',
  centerLabel,
  legend = true,
  locale,
  currency,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Circular bar chart',
}: CircularBarProps) {
  useFontsReady()
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const gs = useMemo(() => (groups ?? []).map((g, i) => ({ ...g, color: g.color ?? PALETTE[i % PALETTE.length] })), [groups])
  const lg = useLegend(gs.map((g) => g.id))
  const rows = useMemo(() => data.filter((d) => Number.isFinite(d.value) && !(d.group && lg.hidden.has(d.group))), [data, lg.hidden])
  const vf = valueFormat(f, unit, rows.map((d) => d.value), format)
  const total = rows.reduce((a, d) => a + Math.max(0, d.value), 0)
  const top = Math.max(0, ...rows.map((d) => d.value))
  const ticks = niceTicks(0, max ?? (top || 1), 4).filter((t) => t > 0)
  const outer = max ?? ticks[ticks.length - 1] ?? 1

  /* ---- geometry ---- */
  const H = height
  const labelPx = 11
  const widest = Math.max(0, ...rows.map((d) => textW(d.label, labelPx, 500)))
  const labelRoom = Math.min(widest, 120) + 12
  const R = Math.max(40, Math.min(width / 2 - labelRoom - 4, H / 2 - labelRoom - 2))
  const r0 = R * inner
  const cx = width / 2
  const cy = H / 2
  const sw = (Math.min(360, Math.max(30, sweep)) * Math.PI) / 180
  const slots = useMemo(
    () => circularBarLayout(rows, { groups: gs.length ? gs.map((g) => g.id) : undefined, sort, groupGap, sweep: sw }),
    [rows, gs, sort, groupGap, sw],
  )
  const n = slots.length
  const colorOf = (d: CircularBarDatum) => (gs.length ? (gs.find((g) => g.id === d.group)?.color ?? 'var(--fg-3)') : 'var(--accent)')
  const rad = (v: number) => circularBarRadius(v, outer, r0, R, scale)

  const { active, pointer, keys } = useActive(ref, n, (p) => {
    const dx = p.x - cx
    const dy = p.y - cy
    const d = Math.hypot(dx, dy)
    if (d < r0 - 4 || d > R + labelRoom) return null
    let a = Math.atan2(dx, -dy)
    if (a < 0) a += Math.PI * 2
    let best: number | null = null
    let bd = Infinity
    slots.forEach((s, k) => {
      const mid = (s.a0 + s.a1) / 2
      let diff = Math.abs(a - mid)
      diff = Math.min(diff, Math.PI * 2 - diff)
      if (diff < bd) {
        bd = diff
        best = k
      }
    })
    const step = n ? sw / n : 0
    return bd <= step * 1.2 ? best : null
  })

  /* group arcs on the inside of the bars */
  const groupArcs = useMemo(() => {
    if (!gs.length) return []
    return gs
      .map((g) => {
        const mine = slots.filter((s) => rows[s.index].group === g.id)
        if (!mine.length) return null
        const sub = mine.reduce((a, s) => a + Math.max(0, rows[s.index].value), 0)
        return { g, a0: Math.min(...mine.map((s) => s.a0)), a1: Math.max(...mine.map((s) => s.a1)), sub }
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
  }, [gs, slots, rows])

  const tableRows = useMemo(() => circularBarToRows(data, groups), [data, groups])
  if (!rows.length) {
    return (
      <div role="status" className="flex w-full items-center justify-center rounded-xl border border-dashed border-border-strong text-[12.5px] text-fg-3" style={{ height: Math.min(H, 260) }}>
        {emptyLabel}
      </div>
    )
  }

  const as = active != null ? slots[active] : null
  const ad = as ? rows[as.index] : null
  const rank = ad ? [...rows].sort((a, b) => b.value - a.value).indexOf(ad) + 1 : 0
  const live = ad ? `${ad.label}${ad.group ? ` (${gs.find((g) => g.id === ad.group)?.label})` : ''}: ${vf.value(ad.value)}, rank ${rank} of ${rows.length}.` : ''
  const showLegend = legend && gs.length > 0
  const thin = n > 0 ? ((sw / n) * (r0 + R)) / 2 : 0
  const labelPxEff = Math.max(8.5, Math.min(labelPx, thin * 0.95))
  const ringLabelA = 0
  const [tipX, tipY] = as ? polarPt(cx, cy, (r0 + rad(rows[as.index].value)) / 2 + 6, (as.a0 + as.a1) / 2) : [0, 0]

  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      {showLegend && (
        <ChartLegend
          className="mb-3"
          items={gs.map((g) => ({ id: g.id, label: g.label, color: g.color, mark: 'bar' }))}
          active={lg.active}
          hidden={lg.hidden}
          onHover={lg.setActive}
          onToggle={lg.toggle}
        />
      )}
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. ${n} bars${gs.length ? ` in ${groupArcs.length} groups` : ''}, total ${vf.value(total)}. Use the arrow keys to read each bar.`}
        className={cn('relative w-full', PLOT_FOCUS)}
        style={{ height: H, ...pointer.style }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {showLegend && exportLegend(gs.map((g) => ({ label: g.label, color: g.color })))}
            {/* value rings */}
            <g>
              <circle cx={cx} cy={cy} r={r0} fill="none" stroke="var(--border-strong)" />
              {ticks
                .filter((t) => t <= outer + 1e-9)
                .map((t) => (
                  <circle key={t} cx={cx} cy={cy} r={rad(t)} fill="none" stroke="var(--border)" strokeDasharray="3 4" />
                ))}
            </g>
            {/* group arcs */}
            {groupArcs.map(({ g, a0, a1 }) => {
              const dim = lg.active != null && lg.active !== g.id
              return <path key={g.id} d={sectorD(cx, cy, r0 - 7, r0 - 4, a0, a1)} fill={g.color} opacity={dim ? 0.25 : 0.9} />
            })}
            {/* bars */}
            {slots.map((s, k) => {
              const d = rows[s.index]
              const c = colorOf(d)
              const on = active === k
              const dimByLegend = lg.active != null && d.group !== lg.active
              const dim = (active != null && !on) || dimByLegend
              const r1 = rad(d.value)
              return (
                <path
                  key={s.index}
                  d={sectorD(cx, cy, r0, Math.max(r0 + 0.5, r1), s.a0, s.a1)}
                  fill={c}
                  fillOpacity={dimByLegend ? 0.18 : dim ? 0.45 : 0.9}
                  stroke={on ? 'var(--fg)' : 'none'}
                  strokeWidth={1.25}
                  className="anim-fade"
                  style={{ animationDelay: `${Math.min(600, k * 12)}ms`, transition: 'fill-opacity .15s' }}
                />
              )
            })}
            {/* ring values along the gap (or 12 o'clock) */}
            {ticks
              .filter((t) => t <= outer + 1e-9)
              .map((t) => {
                const [x, y] = polarPt(cx, cy, rad(t), ringLabelA)
                return (
                  <text key={t} x={x} y={y + 3.5} textAnchor="middle" className="num fill-fg-3 text-[10px]" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
                    {vf.short(t)}
                  </text>
                )
              })}
            {/* names, radial from each tip; flipped on the left half to stay upright */}
            {slots.map((s, k) => {
              const d = rows[s.index]
              const mid = (s.a0 + s.a1) / 2
              const deg = (mid * 180) / Math.PI
              const right = mid < Math.PI
              const r1 = rad(d.value) + 5
              const [x, y] = polarPt(cx, cy, r1, mid)
              const rot = right ? deg - 90 : deg + 90
              const on = active === k
              const dim = lg.active != null && d.group !== lg.active
              return (
                <text
                  key={s.index}
                  x={x}
                  y={y}
                  dy="0.34em"
                  textAnchor={right ? 'start' : 'end'}
                  transform={`rotate(${rot.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})`}
                  className={cn(on ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}
                  style={{ fontSize: labelPxEff }}
                  opacity={dim ? 0.3 : 1}
                >
                  {truncate(d.label, labelRoom - 8, labelPxEff, 500)}
                </text>
              )
            })}
            {/* centre */}
            <g pointerEvents="none">
              {ad ? (
                <>
                  <text x={cx} y={cy - r0 * 0.18} textAnchor="middle" className="num fill-fg-3 text-[11px] font-medium">
                    #{rank} of {rows.length}
                  </text>
                  <text x={cx} y={cy + Math.min(14, r0 * 0.16)} textAnchor="middle" className="num fill-fg font-semibold tracking-[-0.02em]" style={{ fontSize: Math.max(16, Math.min(30, r0 * 0.32)) }}>
                    {vf.value(ad.value)}
                  </text>
                  <text x={cx} y={cy + r0 * 0.4} textAnchor="middle" className="fill-fg-2 text-[11.5px] font-medium">
                    {truncate(ad.label, r0 * 1.5, 11.5, 500)}
                  </text>
                </>
              ) : (
                <>
                  <text x={cx} y={cy + Math.min(8, r0 * 0.1)} textAnchor="middle" className="num fill-fg font-semibold tracking-[-0.02em]" style={{ fontSize: Math.max(16, Math.min(32, r0 * 0.34)) }}>
                    {vf.value(total)}
                  </text>
                  <text x={cx} y={cy + r0 * 0.34} textAnchor="middle" className="fill-fg-3 text-[11px]">
                    {centerLabel ?? `${valueLabel}, total`}
                  </text>
                </>
              )}
            </g>
          </svg>
        )}
        {ad && as && width > 0 && (
          <ChartTooltip
            x={tipX}
            y={tipY}
            containerWidth={width}
            width={190}
            title={ad.label}
            rows={tipRows([
              { label: valueLabel, value: vf.value(ad.value), color: colorOf(ad) },
              { label: 'Rank', value: `${rank} of ${rows.length}`, strong: false },
              ...(ad.group
                ? (() => {
                    const ga = groupArcs.find((x) => x.g.id === ad.group)
                    return ga ? [{ label: `Share of ${ga.g.label}`, value: ga.sub ? f.percent(ad.value / ga.sub, 1) : '–', strong: false }] : []
                  })()
                : [{ label: 'Share of all', value: total ? f.percent(ad.value / total, 1) : '–', strong: false }]),
            ])}
          />
        )}
        <div className="sr-only" aria-live="polite">
          {live}
        </div>
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={Object.keys(tableRows[0] ?? {}).map((key) => ({
          key,
          label: key === 'label' ? 'Item' : key === 'group' ? 'Group' : valueLabel,
          align: key === 'value' ? ('right' as const) : ('left' as const),
          format: key === 'value' ? (v: unknown) => vf.value(v as number) : undefined,
        }))}
        rows={tableRows}
      />
    </figure>
  )
}
