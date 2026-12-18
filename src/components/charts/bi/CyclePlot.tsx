import { useMemo, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { releaseTouch, useChartNav } from './interaction'
import { biNumbers, calendarNames, niceTicks, signed, trimTick } from './util'

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

export interface CycleDatum {
  /** ISO date, `YYYY-MM-DD`. Daily or monthly observations. */
  date: string
  value: number
}

/** `month`: one panel per calendar month, one point per year. `weekday`: one panel per weekday, one point per week. */
export type CycleKind = 'month' | 'weekday'

export interface CyclePoint {
  /** Period key: the year (`2024`) or the week's first day (`2026-08-03`). */
  period: string
  /** Index of the period among all periods drawn (shared x position in every panel). */
  p: number
  value: number
  /** Observations aggregated into this point. */
  n: number
}

export interface CyclePanel {
  /** Month 0–11 or weekday 0–6 (0 = Sunday). */
  key: number
  label: string
  points: CyclePoint[]
  /** Mean of the panel's points (the cycle plot's horizontal). */
  mean: number
}

export interface CycleOptions {
  cycle?: CycleKind
  /** How observations inside one month/week-day cell combine (default mean). */
  aggregate?: 'mean' | 'sum'
  /** Weekday the week starts on, for `weekday` panels (1 = Monday). */
  weekStart?: 0 | 1
  /** Keep only the last N periods (years or weeks). */
  last?: number
  locale?: string
}

export interface CycleModel {
  panels: CyclePanel[]
  /** Every period, oldest first; `CyclePoint.p` indexes this. */
  periods: string[]
  /** Mean of all points. */
  mean: number
}

const DAY = 86_400_000
const parse = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0)

/** First day (ISO date) of the week containing `date`, weeks starting on `weekStart`. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function weekOf(date: string, weekStart: 0 | 1 = 1) {
  const t = parse(date)
  const dow = new Date(t).getUTCDay()
  return iso(t - ((dow - weekStart + 7) % 7) * DAY)
}

/**
 * Cycle-plot model: observations grouped into (period, sub-period) cells, aggregated,
 * then laid out as one panel per sub-period (month or weekday) holding that sub-period's
 * value in every period, with the panel mean. Non-finite values are skipped.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function cycleModel(data: CycleDatum[], { cycle = 'month', aggregate = 'mean', weekStart = 1, last, locale }: CycleOptions = {}): CycleModel {
  const cells = new Map<string, { period: string; key: number; sum: number; n: number }>()
  for (const d of data) {
    if (!Number.isFinite(d.value) || d.date.length < 10) continue
    const period = cycle === 'month' ? d.date.slice(0, 4) : weekOf(d.date, weekStart)
    const key = cycle === 'month' ? +d.date.slice(5, 7) - 1 : new Date(parse(d.date)).getUTCDay()
    const id = `${period}|${key}`
    const c = cells.get(id) ?? { period, key, sum: 0, n: 0 }
    c.sum += d.value
    c.n++
    cells.set(id, c)
  }
  let periods = [...new Set([...cells.values()].map((c) => c.period))].sort()
  if (last != null && last > 0) periods = periods.slice(-last)
  const pIndex = new Map(periods.map((p, i) => [p, i]))
  const { months, days } = calendarNames(locale)
  const keys = cycle === 'month' ? months.map((_, i) => i) : days.map((_, i) => (i + weekStart) % 7)
  const panels: CyclePanel[] = keys.map((key) => {
    const points: CyclePoint[] = []
    for (const c of cells.values()) {
      const p = pIndex.get(c.period)
      if (c.key !== key || p == null) continue
      points.push({ period: c.period, p, value: aggregate === 'sum' ? c.sum : c.sum / c.n, n: c.n })
    }
    points.sort((a, b) => a.p - b.p)
    return { key, label: cycle === 'month' ? months[key] : days[key], points, mean: mean(points.map((q) => q.value)) }
  })
  const all = panels.flatMap((p) => p.points.map((q) => q.value))
  return { panels, periods, mean: mean(all) }
}

/**
 * Seasonal index of each panel: its mean over the mean of the panel means (1 = an average
 * month/day). Empty panels give NaN.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function seasonalIndex(panels: CyclePanel[]) {
  const ms = panels.filter((p) => p.points.length).map((p) => p.mean)
  const base = mean(ms)
  return panels.map((p) => (p.points.length && base ? p.mean / base : NaN))
}

/** Flat rows for CSV export: every point with its panel mean and deviation from it. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function cyclePlotToRows(data: CycleDatum[], opts: CycleOptions = {}) {
  const m = cycleModel(data, opts)
  return m.panels.flatMap((pn) =>
    pn.points.map((q) => ({ panel: pn.label, period: q.period, value: q.value, panelMean: pn.mean, deviation: q.value - pn.mean, observations: q.n })),
  )
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

const SHORT_MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const periodLabel = (p: string, cycle: CycleKind) => {
  if (cycle === 'month') return p
  const d = new Date(parse(p))
  return `Week of ${d.getUTCDate()} ${SHORT_MONTH[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}
const periodTick = (p: string, cycle: CycleKind) => (cycle === 'month' ? `’${p.slice(2)}` : `${+p.slice(8)} ${SHORT_MONTH[+p.slice(5, 7) - 1]}`)

/**
 * Cycle plot (seasonal subseries): one small panel per month or weekday, each holding
 * that month's (or day's) value in every year (or week), drawn as a line with the panel
 * mean as a bold horizontal. Reading across the means gives the seasonal profile;
 * reading inside a panel gives the trend for that part of the cycle, which a single
 * long line hides. The latest period is marked in every panel.
 *
 * Data: `{ date: 'YYYY-MM-DD', value }[]`, daily or monthly; cells are averaged (or
 * summed with `aggregate="sum"`).
 *
 * Interaction: hover, tap or drag inside a panel to read the nearest point; the same
 * period lights up in every panel. Tab to the chart, then ←/→ step panels, ↑/↓ step
 * periods, Esc clears. Comfortable with 12 × 15 years or 7 × 52 weeks.
 */
export function CyclePlot({
  data,
  cycle = 'month',
  aggregate = 'mean',
  weekStart = 1,
  last,
  height = 420,
  color = 'var(--accent)',
  format: formatIn,
  unit = '',
  valueLabel = 'Value',
  profile = true,
  zero = false,
  locale,
  className,
  ariaLabel,
}: {
  data: CycleDatum[]
  cycle?: CycleKind
  aggregate?: 'mean' | 'sum'
  weekStart?: 0 | 1
  /** Keep only the last N periods (years or weeks). */
  last?: number
  height?: number
  /** Colour of the panel means and the latest-period marks. */
  color?: string
  format?: (v: number) => string
  /** Unit after values in the readout, e.g. "trips". */
  unit?: string
  /** Name of the measure, e.g. "Trips per day". */
  valueLabel?: string
  /** Dotted line through the panel means (default true). */
  profile?: boolean
  /** Start the value axis at zero. */
  zero?: boolean
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => nums.group(v, 1))
  const model = useMemo(() => cycleModel(data, { cycle, aggregate, weekStart, last, locale }), [data, cycle, aggregate, weekStart, last, locale])
  const { panels, periods } = model
  const index = useMemo(() => seasonalIndex(panels), [panels])
  const P = periods.length
  const sub = cycle === 'month' ? 'month' : 'weekday'
  const per = cycle === 'month' ? 'year' : 'week'
  const label = ariaLabel ?? `Cycle plot of ${valueLabel.toLowerCase()}: ${panels.length} ${sub} panels over ${P} ${per}s`

  const [hover, setHover] = useState<{ i: number; j: number } | null>(null)
  const maxPts = Math.max(1, ...panels.map((p) => p.points.length))
  const nav = useChartNav({
    count: panels.length,
    cross: maxPts,
    onMove: (p) => setHover({ i: p.i, j: Math.min(p.j, Math.max(0, panels[p.i].points.length - 1)) }),
    onClear: () => setHover(null),
    start: hover ? { i: hover.i, j: hover.j } : null,
  })

  const legendH = 26
  const pad = { l: 46, r: 8, t: 30, b: 46 }
  const H = height - legendH
  const iw = Math.max(40, width - pad.l - pad.r)
  const ih = Math.max(40, H - pad.t - pad.b)
  const n = panels.length || 1
  const gap = width < 640 ? 4 : 10
  const pw = (iw - gap * (n - 1)) / n
  const inset = Math.min(8, pw * 0.12)
  const px = (i: number) => pad.l + i * (pw + gap)
  const xIn = (i: number, p: number) => px(i) + inset + (P > 1 ? (p / (P - 1)) * (pw - inset * 2) : (pw - inset * 2) / 2)

  const vals = panels.flatMap((p) => p.points.map((q) => q.value))
  let lo = vals.length ? Math.min(...vals) : 0
  let hi = vals.length ? Math.max(...vals) : 1
  if (zero) lo = Math.min(0, lo)
  const span = hi - lo || Math.abs(hi) || 1
  const yt = niceTicks(lo - (zero ? 0 : span * 0.06), hi + span * 0.08, Math.max(3, Math.round(ih / 60)))
  lo = Math.min(lo, yt[0])
  hi = Math.max(hi, yt[yt.length - 1])
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo || 1)) * ih

  const hp = hover ? panels[hover.i] : null
  const hq = hp?.points[hover!.j] ?? null
  const latest = P - 1

  const onMove = (i: number) => (e: PointerEvent<SVGRectElement>) => {
    releaseTouch(e)
    const pts = panels[i].points
    if (!pts.length) return setHover(null)
    const r = (e.currentTarget.ownerSVGElement ?? e.currentTarget).getBoundingClientRect()
    const mx = e.clientX - r.left
    let best = 0
    for (let j = 1; j < pts.length; j++) if (Math.abs(xIn(i, pts[j].p) - mx) < Math.abs(xIn(i, pts[best].p) - mx)) best = j
    setHover({ i, j: best })
  }

  const accentInk = `color-mix(in oklab, ${color} 78%, var(--fg))`
  const showTicks = pw > 56

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      <div className="flex h-[26px] flex-wrap items-center gap-x-5 gap-y-1 text-[11.5px] whitespace-nowrap text-fg-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[3px] w-3.5 rounded-full" style={{ background: color }} />
          {`Mean of each ${sub}`}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[1.5px] w-3.5 rounded-full bg-fg-3" />
          {`Each ${per}, oldest to newest`}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: color }} />
          {`Latest ${per}`}
        </span>
        {profile && width >= 640 && (
          <span className="inline-flex items-center gap-1.5">
            <svg width={16} height={4} aria-hidden>
              <path d="M1 2H15" stroke="var(--fg-3)" strokeWidth={1.25} strokeDasharray="1.5 2.5" strokeLinecap="round" />
            </svg>
            Seasonal profile
          </span>
        )}
      </div>
      <ExportLegend
        width={width}
        height={22}
        className="top-0 bottom-auto"
        items={[
          { label: `Mean of each ${sub}`, color, mark: 'bar' },
          { label: `Each ${per}`, color: 'var(--fg-3)', mark: 'line' },
          { label: `Latest ${per}`, color },
        ]}
      />
      {width > 0 && (
        <svg width={width} height={H} className="overflow-visible">
          {/* value axis */}
          {yt.map((t, k) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={k === 0 ? undefined : '2 4'} />
              <text x={pad.l - 10} y={y(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {trimTick(nums.short(t))}
              </text>
            </g>
          ))}
          <text x={0} y={pad.t - 14} className="fill-fg-3 text-[11px] font-medium">
            {valueLabel}
          </text>

          {/* overall mean */}
          <line x1={pad.l} x2={pad.l + iw} y1={y(model.mean)} y2={y(model.mean)} stroke="var(--fg-3)" strokeOpacity={0.5} strokeDasharray="6 4" />
          <text x={pad.l + iw} y={y(model.mean) - 5} textAnchor="end" className="num fill-fg-3 text-[10.5px]" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
            {`all ${per}s ${format(model.mean)}`}
          </text>

          {panels.map((pn, i) => {
            const x0 = px(i)
            const on = hover?.i === i
            const pts = pn.points
            const line = pts.map((q, j) => `${j ? 'L' : 'M'}${xIn(i, q.p).toFixed(2)},${y(q.value).toFixed(2)}`).join('')
            const ym = y(pn.mean)
            const area = pts.length > 1 ? `${line}L${xIn(i, pts[pts.length - 1].p).toFixed(2)},${ym}L${xIn(i, pts[0].p).toFixed(2)},${ym}Z` : ''
            const idx = index[i]
            return (
              <g key={pn.key}>
                <rect x={x0} y={pad.t - 4} width={pw} height={ih + 8} rx={6} fill={on ? 'color-mix(in oklab, var(--fg) 5%, transparent)' : 'color-mix(in oklab, var(--fg) 2.2%, transparent)'} />
                {area && <path d={area} fill={color} fillOpacity={0.09} />}
                <line x1={x0 + 2} x2={x0 + pw - 2} y1={ym} y2={ym} stroke={color} strokeWidth={2.75} strokeLinecap="round" />
                <path d={line} fill="none" stroke="var(--fg-2)" strokeOpacity={hover && !on ? 0.55 : 0.85} strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" />
                {pts.map((q) =>
                  q.p === latest ? (
                    <circle key={q.period} cx={xIn(i, q.p)} cy={y(q.value)} r={3.4} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
                  ) : pw > 40 ? (
                    <circle key={q.period} cx={xIn(i, q.p)} cy={y(q.value)} r={1.5} fill="var(--fg-2)" fillOpacity={0.7} />
                  ) : null,
                )}
                {/* panel label, mean and seasonal index */}
                <text x={x0 + pw / 2} y={pad.t + ih + 20} textAnchor="middle" className={cn('text-[11.5px] font-semibold', on ? 'fill-fg' : 'fill-fg-2')}>
                  {pn.label}
                </text>
                {showTicks && Number.isFinite(idx) && (
                  <text x={x0 + pw / 2} y={pad.t + ih + 35} textAnchor="middle" className="num text-[10.5px]" fill={idx >= 1 ? accentInk : 'var(--fg-3)'}>
                    {`×${nums.fixed(idx, 2)}`}
                  </text>
                )}
                <rect
                  x={x0}
                  y={pad.t - 4}
                  width={pw + gap}
                  height={ih + 8}
                  fill="transparent"
                  onPointerMove={onMove(i)}
                  onPointerDown={onMove(i)}
                />
              </g>
            )
          })}

          {/* seasonal profile through the panel means */}
          {profile && (
            <path
              d={panels
                .map((pn, i) => [pn, i] as const)
                .filter(([pn]) => pn.points.length)
                .map(([pn, i], k) => `${k ? 'L' : 'M'}${(px(i) + pw / 2).toFixed(2)},${y(pn.mean).toFixed(2)}`)
                .join('')}
              fill="none"
              stroke="var(--fg-3)"
              strokeWidth={1.25}
              strokeDasharray="1.5 3"
              strokeLinecap="round"
              pointerEvents="none"
            />
          )}

          {/* first/last period ticks under the hovered panel (or the first one) */}
          {showTicks && P > 1 && (
            <g pointerEvents="none">
              {(() => {
                const i = hover?.i ?? 0
                return (
                  <>
                    <text x={xIn(i, 0)} y={pad.t + ih + 4 - 8} textAnchor="start" className="num fill-fg-4 text-[9.5px]">
                      {periodTick(periods[0], cycle)}
                    </text>
                    <text x={xIn(i, P - 1)} y={pad.t + ih + 4 - 8} textAnchor="end" className="num fill-fg-4 text-[9.5px]">
                      {periodTick(periods[P - 1], cycle)}
                    </text>
                  </>
                )
              })()}
            </g>
          )}

          {/* the hovered period in every panel */}
          {hq && (
            <g pointerEvents="none">
              {panels.map((pn, i) => {
                const q = pn.points.find((r) => r.p === hq.p)
                if (!q) return null
                const me = i === hover!.i
                return (
                  <g key={pn.key}>
                    {me && <line x1={xIn(i, q.p)} x2={xIn(i, q.p)} y1={y(q.value)} y2={y(pn.mean)} stroke={accentInk} strokeWidth={1.25} strokeDasharray="2 2" />}
                    <circle cx={xIn(i, q.p)} cy={y(q.value)} r={me ? 5 : 3} fill={me ? 'var(--surface)' : accentInk} stroke={accentInk} strokeWidth={me ? 2.25 : 0} />
                  </g>
                )
              })}
            </g>
          )}
        </svg>
      )}

      {hp && hq && width > 0 && (
        <Readout
          x={xIn(hover!.i, hq.p)}
          y={y(hq.value) + legendH}
          containerWidth={width}
          containerHeight={height}
          avoid={{ x0: px(hover!.i) - 2, x1: px(hover!.i) + pw + 2, y0: y(hq.value) + legendH - 10, y1: y(hq.value) + legendH + 10 }}
          eyebrow={`${hp.label} · ${periodLabel(hq.period, cycle)}`}
          headline={
            <>
              {format(hq.value)}
              {unit && <span className="ml-1 text-[12px] font-medium text-fg-3">{unit}</span>}
            </>
          }
          rows={[
            { label: `${hp.label} mean`, value: format(hp.mean), color, line: true },
            { label: `vs ${hp.label} mean`, value: hp.mean ? `${signed(((hq.value - hp.mean) / hp.mean) * 100, (v) => nums.fixed(v, 1))}%` : '–' },
            {
              label: `Rank among ${hp.points.length} ${per}s`,
              value: `#${1 + hp.points.filter((r) => r.value > hq.value).length}`,
              muted: true,
            },
          ]}
          width={212}
        />
      )}
      {nav.pos && hp && hq && (
        <div className="sr-only" aria-live="polite">
          {`${hp.label}, ${periodLabel(hq.period, cycle)}: ${format(hq.value)}${unit ? ' ' + unit : ''}; ${hp.label} mean ${format(hp.mean)}`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'panel', label: cycle === 'month' ? 'Month' : 'Weekday' },
          { key: 'period', label: cycle === 'month' ? 'Year' : 'Week of' },
          { key: 'value', label: valueLabel, format: (v) => format(v as number) },
          { key: 'panelMean', label: 'Panel mean', format: (v) => format(v as number) },
        ]}
        rows={cyclePlotToRows(data, { cycle, aggregate, weekStart, last, locale })}
      />
    </div>
  )
}
