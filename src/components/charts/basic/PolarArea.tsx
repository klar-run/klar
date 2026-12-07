import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ChartLegend, ChartTooltip, PALETTE, formatter, niceTicks } from './core'
import { boxesHit, exportLegend, polarPt, sectorD, useLegend, type Box } from './util-a'
import { PLOT_FOCUS, autoFormat, emptyState, fitLabel, textW, tipRows, useActive, useFontsReady } from './util-b'

export interface PolarAreaDatum {
  /** Wedge label, e.g. a month. */
  label: string
  /** Single-series value (used when no `segments` are given). */
  value?: number
  /** Stacked values, one per entry of `segments`, innermost first. */
  values?: number[]
}

export interface PolarAreaSegment {
  id: string
  label: string
  color?: string
}

export interface PolarAreaProps {
  data: PolarAreaDatum[]
  /** Stacked components of each wedge, innermost first. Without it each wedge is one value. */
  segments?: PolarAreaSegment[]
  /** Where the first wedge starts, degrees clockwise from 12 o'clock. */
  startAngle?: number
  /** Gap between neighbouring wedges, degrees. */
  padAngle?: number
  /** Fix the value at the outer ring (e.g. to compare two roses); defaults to a nice value above the largest wedge. */
  max?: number
  /** Concentric value rings with labels. */
  grid?: boolean
  /** Colour of single-series wedges. */
  color?: string
  height?: number
  legend?: boolean
  /** Name of the measure, used in the readout and the data table. */
  valueLabel?: string
  locale?: string
  /** ISO currency code; when set, values are formatted as money. */
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/* ------------------------------------------------------------------ */
/*  Geometry                                                          */
/* ------------------------------------------------------------------ */

/** Radius at which a wedge of `value` ends when `max` reaches `R`: area-true, so r ∝ √value. */
// oxlint-disable-next-line react/only-export-components -- geometry helper exported with its chart (public API)
export const polarAreaRadius = (value: number, max: number, R: number) => (max > 0 && value > 0 ? R * Math.sqrt(Math.min(value, max) / max) : 0)

export interface PolarAreaWedge {
  index: number
  /** Start and end angle in radians, clockwise from 12 o'clock (padding excluded). */
  a0: number
  a1: number
  total: number
  /** One ring per segment, innermost first: radii and the value it stands for. */
  rings: { r0: number; r1: number; value: number }[]
}

/**
 * Equal-angle wedges for a polar area (Nightingale rose) chart. Each wedge gets
 * 2π / n radians from `startAngle` (radians, clockwise from 12 o'clock); its
 * stacked values become rings whose outer radius is R·√(cumulative / max), so
 * every ring's area, (θ / 2)(r1² − r0²), is proportional to its own value.
 * Negative and non-finite values count as zero.
 */
// oxlint-disable-next-line react/only-export-components -- geometry helper exported with its chart (public API)
export function polarAreaLayout(stacks: number[][], max: number, R: number, startAngle = 0, padAngle = 0): PolarAreaWedge[] {
  const n = stacks.length
  if (!n) return []
  const step = (Math.PI * 2) / n
  const pad = Math.min(Math.max(0, padAngle), step * 0.5)
  return stacks.map((vals, index) => {
    let cum = 0
    const rings = vals.map((v) => {
      const value = Number.isFinite(v) && v > 0 ? v : 0
      const r0 = polarAreaRadius(cum, max, R)
      cum += value
      return { r0, r1: polarAreaRadius(cum, max, R), value }
    })
    const a0 = startAngle + step * index + pad / 2
    return { index, a0, a1: a0 + step - pad, total: cum, rings }
  })
}

/** Flat rows for CSV export or a data table: one per wedge, one column per segment, and the total. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function polarAreaToRows(data: PolarAreaDatum[], segments?: PolarAreaSegment[]): Record<string, unknown>[] {
  return data.map((d) => {
    if (!segments?.length) return { label: d.label, value: d.value ?? (d.values ?? []).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0) }
    const vals = segments.map((_, k) => d.values?.[k] ?? 0)
    return { label: d.label, ...Object.fromEntries(segments.map((s, k) => [s.label, vals[k]])), total: vals.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0) }
  })
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

/**
 * Polar area chart (Nightingale rose): equal-angle wedges whose radius encodes
 * the value, area-true (r ∝ √value) so a wedge twice the value covers twice the
 * area rather than four times. Wedges can stack several components, each ring's
 * area proportional to its own value; value rings with labels sit behind and the
 * category names go round the outside, thinned so they never overlap. Suits
 * cyclic categories: months, weekdays, hours, compass points.
 *
 * Data: `{ label, value }[]`, or `{ label, values: number[] }[]` with
 * `segments: { id, label, color? }[]` for stacked wedges.
 *
 * Interaction: hover, tap or use the arrow keys to read a wedge's components,
 * total and share of the whole; Esc clears. The legend highlights a component and
 * toggles it out of the stack.
 * Comfortable size: 4–36 wedges of up to 5 components.
 */
export function PolarArea({
  data,
  segments,
  startAngle = 0,
  padAngle = 1.2,
  max,
  grid = true,
  color = 'var(--accent)',
  height = 440,
  legend = true,
  valueLabel = 'Value',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Polar area chart',
}: PolarAreaProps) {
  useFontsReady()
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const segs = useMemo(() => (segments?.length ? segments.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] })) : [{ id: '__v', label: valueLabel, color }]), [segments, valueLabel, color])
  const stacked = !!segments?.length
  const lg = useLegend(stacked ? segs.map((s) => s.id) : [])
  const n = data.length

  const raw = data.map((d) => (stacked ? segs.map((_, k) => d.values?.[k] ?? 0) : [d.value ?? (d.values ?? []).reduce((a, b) => a + b, 0)]))
  const stacks = raw.map((vals) => vals.map((v, k) => (lg.hidden.has(segs[k].id) || !Number.isFinite(v) || v < 0 ? 0 : v)))
  const totals = stacks.map((s) => s.reduce((a, b) => a + b, 0))
  const grand = totals.reduce((a, b) => a + b, 0)
  const top = Math.max(0, ...totals)
  const fmt = format ?? autoFormat(f, raw.flat().concat(totals), currency, locale)
  const ticks = niceTicks(0, max ?? (top || 1), 4).filter((t) => t > 0)
  const outer = max ?? ticks[ticks.length - 1] ?? 1
  const ringTicks = ticks.filter((t) => t <= outer + 1e-9)

  /* ---------- geometry ---------- */
  const H = height
  const labelPx = 11.5
  const widest = Math.max(0, ...data.map((d) => textW(d.label, labelPx, 500)))
  const sideRoom = Math.min(widest, Math.max(40, width * 0.16)) + 14
  const R = Math.max(30, Math.min(width / 2 - sideRoom, H / 2 - 26))
  const cx = width / 2
  const cy = H / 2
  const a00 = (startAngle * Math.PI) / 180
  const wedges = polarAreaLayout(stacks, outer, R, a00, (padAngle * Math.PI) / 180)
  const step = n ? (Math.PI * 2) / n : 0

  const { active, pointer, keys } = useActive(ref, n, (p) => {
    const dx = p.x - cx
    const dy = p.y - cy
    const d = Math.hypot(dx, dy)
    if (d > R + 18 || !n) return null
    let a = Math.atan2(dx, -dy) - a00
    a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
    return Math.min(n - 1, Math.floor(a / step))
  })

  /* category labels round the outside, dropped when they would collide */
  const labels = useMemo(() => {
    const placed: Box[] = []
    return data.map((d, i) => {
      const mid = a00 + step * (i + 0.5)
      const s = Math.sin(mid)
      const c = -Math.cos(mid)
      const [lx, ly] = polarPt(cx, cy, R + 10, mid)
      const anchor: 'start' | 'middle' | 'end' = s > 0.2 ? 'start' : s < -0.2 ? 'end' : 'middle'
      const text = fitLabel(d.label, sideRoom - 14, labelPx, 500)
      const w = textW(text, labelPx, 500)
      const y = ly + (c > 0.2 ? 11 : c < -0.2 ? -2 : 4)
      const x0 = anchor === 'start' ? lx : anchor === 'end' ? lx - w : lx - w / 2
      const box = { x: x0, y: y - 11, w, h: 14 }
      if (placed.some((b) => boxesHit(b, box, 3))) return null
      placed.push(box)
      return { x: lx, y, anchor, text }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, a00, step, cx, cy, R, sideRoom])

  const tableRows = useMemo(() => polarAreaToRows(data, segments), [data, segments])
  if (!n) return emptyState(emptyLabel, Math.min(H, 260))

  const aw = active != null ? wedges[active] : null
  const live = aw && active != null ? `${data[active].label}: ${fmt(aw.total)}${stacked ? ` (${segs.map((s, k) => `${s.label} ${fmt(stacks[active][k])}`).join(', ')})` : ''}, ${grand ? f.percent(aw.total / grand, 1) : '0%'} of the whole.` : ''
  const showLegend = legend && stacked
  const ringLabelA = a00
  const [tipX, tipY] = aw ? polarPt(cx, cy, Math.max(R * 0.35, aw.rings[aw.rings.length - 1]?.r1 ?? 0), (aw.a0 + aw.a1) / 2) : [0, 0]

  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      {showLegend && (
        <ChartLegend
          className="mb-3"
          items={segs.map((s) => ({ id: s.id, label: s.label, color: s.color, mark: 'bar' }))}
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
        aria-label={`${ariaLabel}. ${n} wedges${stacked ? ` of ${segs.length} components` : ''}, total ${fmt(grand)}. Use the arrow keys to read each wedge.`}
        className={cn('relative w-full', PLOT_FOCUS)}
        style={{ height: H, ...pointer.style }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {showLegend && exportLegend(segs.map((s) => ({ label: s.label, color: s.color })))}
            {/* spokes and value rings */}
            {grid && (
              <g>
                {wedges.map((w) => {
                  const [x1, y1] = polarPt(cx, cy, R, w.a0 - ((padAngle * Math.PI) / 180) / 2)
                  return <line key={w.index} x1={cx} y1={cy} x2={x1} y2={y1} stroke="var(--border)" />
                })}
                {ringTicks.map((t) => (
                  <circle key={t} cx={cx} cy={cy} r={polarAreaRadius(t, outer, R)} fill="none" stroke={t === outer ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={t === outer ? undefined : '3 4'} />
                ))}
              </g>
            )}
            {/* wedges */}
            {wedges.map((w) => {
              const on = active === w.index
              const dim = active != null && !on
              return (
                <g key={w.index} className="anim-fade" style={{ animationDelay: `${w.index * 40}ms` }}>
                  <g opacity={dim ? 0.42 : 1} style={{ transition: 'opacity .15s' }}>
                    {w.rings.map((r, k) =>
                      r.r1 - r.r0 > 0.05 ? (
                        <path
                          key={k}
                          d={sectorD(cx, cy, r.r0, r.r1, w.a0, w.a1)}
                          fill={segs[k].color}
                          fillOpacity={lg.active != null && lg.active !== segs[k].id ? 0.2 : stacked ? 0.88 : 0.85}
                          stroke="var(--surface)"
                          strokeWidth={stacked ? 1 : 0}
                          style={{ transition: 'fill-opacity .15s' }}
                        />
                      ) : null,
                    )}
                  </g>
                  {on && w.total > 0 && <path d={sectorD(cx, cy, 0, w.rings[w.rings.length - 1].r1, w.a0, w.a1)} fill="none" stroke="var(--fg)" strokeWidth={1.5} strokeLinejoin="round" />}
                </g>
              )
            })}
            {/* ring labels along the start spoke */}
            {grid &&
              ringTicks.map((t) => {
                const [x, y] = polarPt(cx, cy, polarAreaRadius(t, outer, R), ringLabelA)
                return (
                  <text key={t} x={x + 4} y={y + 11} className="num fill-fg-3 text-[10.5px]" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
                    {fmt(t)}
                  </text>
                )
              })}
            {/* category labels */}
            {labels.map((l, i) =>
              l ? (
                <text key={i} x={l.x} y={l.y} textAnchor={l.anchor} className={cn('text-[11.5px]', active === i ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}>
                  {l.text}
                </text>
              ) : null,
            )}
          </svg>
        )}
        {aw && active != null && width > 0 && (
          <ChartTooltip
            x={tipX}
            y={tipY}
            containerWidth={width}
            width={184}
            title={data[active].label}
            rows={tipRows([
              ...(stacked
                ? segs
                    .map((s, k) => ({ s, k }))
                    .filter(({ s }) => !lg.hidden.has(s.id))
                    .reverse()
                    .map(({ s, k }) => ({ label: s.label, value: fmt(stacks[active][k]), color: s.color, strong: false }))
                : []),
              { label: stacked ? 'Total' : valueLabel, value: fmt(aw.total), color: stacked ? undefined : color },
              { label: 'Share of all', value: grand ? f.percent(aw.total / grand, 1) : '–', strong: false },
            ])}
          />
        )}
        <div className="sr-only" aria-live="polite">
          {live}
        </div>
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={Object.keys(tableRows[0] ?? {}).map((key, i) => ({ key, label: key === 'label' ? 'Category' : key === 'value' ? valueLabel : key === 'total' ? 'Total' : key, align: i === 0 ? ('left' as const) : ('right' as const), format: i === 0 ? undefined : (v: unknown) => fmt(v as number) }))}
        rows={tableRows}
      />
    </figure>
  )
}
