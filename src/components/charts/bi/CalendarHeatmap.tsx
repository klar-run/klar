import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { ringRect, useChartNav } from './interaction'
import { biNumbers, calendarNames } from './util'

export interface CalendarDay {
  /** ISO date, `YYYY-MM-DD`. */
  date: string
  value: number
}

const DAY_MS = 86_400_000
const STEPS = [14, 32, 54, 80, 100]

/** Sequential step: tints of the hue over the empty-cell colour; the last step is pushed toward ink. */
const stepColor = (color: string, i: number) =>
  i >= STEPS.length - 1
    ? `color-mix(in oklab, ${color} 84%, var(--fg))`
    : `color-mix(in oklab, ${color} ${STEPS[i]}%, var(--surface-3))`

const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const parse = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))

/** Quantile thresholds of the non-zero values, rounded to 2 significant digits. */
function quantiles(v: number[], k: number) {
  const s = v.filter((x) => x > 0).sort((a, b) => a - b)
  if (!s.length) return Array.from({ length: k - 1 }, (_, i) => i + 1)
  return Array.from({ length: k - 1 }, (_, i) => {
    const q = s[Math.floor(((i + 1) / k) * (s.length - 1))]
    const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(q)) - 1))
    return Math.round(q / p) * p
  })
}

/**
 * Calendar heatmap: a GitHub-style year of days (weeks × weekdays) per year,
 * with month labels, a sequential colour scale and legend, a today marker,
 * a strip of monthly totals under each year and a per-year summary. Stacks
 * several years. Data: `{ date: 'YYYY-MM-DD', value }[]`.
 *
 * Interaction: hover, tap or drag over days; Tab to the chart, then ←/→ move a week,
 * ↑/↓ a day, Home/End to the first/last recorded day, Esc clears. Comfortable up to
 * ~5 stacked years (about 1,800 cells); each year adds one block.
 */
export function CalendarHeatmap({
  data,
  years,
  today,
  weekStart = 1,
  color = 'var(--accent)',
  thresholds,
  format: formatIn,
  unit = '',
  monthTotals = true,
  summary = true,
  maxCell = 17,
  locale,
  className,
  ariaLabel = 'Calendar heatmap of daily values',
}: {
  data: CalendarDay[]
  /** Years to draw, newest first by default. Inferred from the data. */
  years?: number[]
  /** ISO date drawn with a ring; later days render as not-yet-recorded. */
  today?: string
  /** 0 = Sunday, 1 = Monday. */
  weekStart?: 0 | 1
  color?: string
  /** Upper bounds of the first four colour steps; defaults to quantiles. */
  thresholds?: number[]
  format?: (v: number) => string
  /** Unit after the value, e.g. "orders". */
  unit?: string
  monthTotals?: boolean
  /** Per-year totals column on the right (wide layouts). */
  summary?: boolean
  /** Largest cell size in px. */
  maxCell?: number
  /** BCP 47 locale for numbers and month/weekday names, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<string | null>(null)
  const [keyed, setKeyed] = useState(false)
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => nums.int(v))
  const { months: MONTHS, days: DAYS } = calendarNames(locale)

  const byDate = useMemo(() => new Map(data.map((d) => [d.date, d.value])), [data])
  const ys = years ?? [...new Set(data.map((d) => +d.date.slice(0, 4)))].sort((a, b) => b - a)
  const ysKey = ys.join(',')
  const th = thresholds ?? quantiles(data.map((d) => d.value), STEPS.length)
  const level = (v: number) => (v <= 0 ? -1 : th.findIndex((t) => v <= t) === -1 ? STEPS.length - 1 : th.findIndex((t) => v <= t))
  const fill = (v: number | undefined) => (v == null || v <= 0 ? 'var(--surface-3)' : stepColor(color, level(v)))
  const todayT = today ? parse(today) : Infinity

  const showSummary = summary && width > 860
  const LW = 34
  const RW = showSummary ? 176 : 0
  const gap = 3
  const step = Math.max(8, Math.min(maxCell + gap, Math.floor((width - LW - RW - 8) / 54)))
  const cell = step - gap
  const headH = 26
  const monthH = 16
  const gridH = 7 * step
  const stripH = monthTotals ? 34 : 0
  const blockH = headH + monthH + gridH + stripH
  const blockGap = 22
  const legendH = 28
  const height = ys.length * blockH + (ys.length - 1) * blockGap + legendH

  const blocks = useMemo(
    () =>
      ys.map((yr) => {
        const start = Date.UTC(yr, 0, 1)
        const end = Date.UTC(yr + 1, 0, 1)
        const off = (new Date(start).getUTCDay() - weekStart + 7) % 7
        const days: { t: number; date: string; col: number; row: number; v: number | undefined; m: number }[] = []
        for (let t = start, i = 0; t < end; t += DAY_MS, i++) {
          const d = iso(t)
          days.push({ t, date: d, col: Math.floor((i + off) / 7), row: (i + off) % 7, v: byDate.get(d), m: new Date(t).getUTCMonth() })
        }
        const months = MONTHS.map((_, m) => {
          const md = days.filter((d) => d.m === m)
          const recorded = md.filter((d) => d.t <= todayT && d.v != null)
          return {
            m,
            c0: md[0].col,
            c1: md[md.length - 1].col,
            total: recorded.reduce((a, d) => a + (d.v ?? 0), 0),
            partial: md.some((d) => d.t > todayT),
            any: recorded.length > 0,
          }
        })
        const rec = days.filter((d) => d.t <= todayT && d.v != null)
        const total = rec.reduce((a, d) => a + (d.v ?? 0), 0)
        const best = rec.reduce((a, d) => ((d.v ?? 0) > (a?.v ?? -1) ? d : a), rec[0])
        const sorted = rec.map((d) => d.v ?? 0).sort((a, b) => b - a)
        const wkAvg = DAYS.map((_, wd) => {
          const w = rec.filter((d) => new Date(d.t).getUTCDay() === wd)
          return w.length ? w.reduce((a, d) => a + (d.v ?? 0), 0) / w.length : 0
        })
        return { yr, days, months, total, best, sorted, wkAvg, recorded: rec.length }
      }),
    [ysKey, byDate, weekStart, todayT], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const maxMonth = Math.max(1, ...blocks.flatMap((b) => b.months.map((m) => m.total)))

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !(e.buttons > 0)) return
    setKeyed(false)
    const r = e.currentTarget.getBoundingClientRect()
    const mx = e.clientX - r.left
    const my = e.clientY - r.top
    const bi = Math.floor(my / (blockH + blockGap))
    const b = blocks[bi]
    if (!b) return setHover(null)
    const gy = my - bi * (blockH + blockGap) - headH - monthH
    const col = Math.floor((mx - LW) / step)
    const row = Math.floor(gy / step)
    if (gy < 0 || row > 6 || col < 0) return setHover(null)
    const d = b.days.find((x) => x.col === col && x.row === row)
    setHover(d && d.t <= todayT ? d.date : null)
  }

  const hb = hover ? blocks.find((b) => b.yr === +hover.slice(0, 4)) : null
  const hd = hb && hover ? hb.days.find((d) => d.date === hover) : null
  const hbi = hb ? blocks.indexOf(hb) : 0

  /* Keyboard: recorded days in time order across the drawn years. */
  const recordedT = useMemo(
    () => blocks.flatMap((b) => b.days.filter((d) => d.t <= todayT).map((d) => d.t)).sort((a, b) => a - b),
    [blocks, todayT],
  )
  const nav = useChartNav({ count: recordedT.length, onMove: () => {}, onClear: () => {
    setHover(null)
    setKeyed(false)
  } })
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!recordedT.length) return
    const cur = hover ? parse(hover) : null
    const first = recordedT[0]
    const last = recordedT[recordedT.length - 1]
    const step: Record<string, number> = { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 }
    let next: number | null | undefined
    if (e.key in step) next = cur == null ? (step[e.key] > 0 ? first : last) : cur + step[e.key] * DAY_MS
    else if (e.key === 'Home') next = first
    else if (e.key === 'End') next = last
    else if (e.key === 'Escape') next = null
    if (next === undefined) return
    e.preventDefault()
    if (next === null) {
      setHover(null)
      setKeyed(false)
      return
    }
    const t = Math.max(first, Math.min(last, next))
    // Skip to the nearest drawn day if the step lands outside the drawn years.
    const hit = recordedT.reduce((a, v) => (Math.abs(v - t) < Math.abs(a - t) ? v : a), first)
    setHover(iso(hit))
    setKeyed(true)
  }

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={ariaLabel}
      {...nav.root}
      onKeyDown={onKeyDown}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height: width ? height : 300 }}
    >
      {width > 0 && (
        <svg
          width={width}
          height={height - legendH}
          className="overflow-visible"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        >
          {blocks.map((b, bi) => {
            const oy = bi * (blockH + blockGap)
            const gy = oy + headH + monthH
            const gridW = 54 * step
            return (
              <g key={b.yr}>
                {/* year header */}
                <text x={0} y={oy + 14} className="num fill-fg text-[14px] font-semibold">
                  {b.yr}
                  <tspan dx={10} className="fill-fg-3 text-[12px] font-normal">
                    {format(b.total)} {unit}
                  </tspan>
                  {b.days.some((d) => d.t > todayT) && (
                    <tspan dx={6} className="fill-fg-4 text-[11.5px] font-normal">
                      · year to date
                    </tspan>
                  )}
                </text>
                {/* month labels */}
                {b.months.map((m) => (
                  <text
                    key={m.m}
                    x={LW + (m.c0 + (b.days.find((d) => d.m === m.m)!.row > 0 ? 1 : 0)) * step}
                    y={oy + headH + 10}
                    className={cn('text-[11px]', hd && hd.m === m.m && hb === b ? 'fill-fg font-semibold' : 'fill-fg-3')}
                  >
                    {MONTHS[m.m]}
                  </text>
                ))}
                {/* weekday labels */}
                {[0, 2, 4].map((r) => (
                  <text key={r} x={LW - 8} y={gy + r * step + cell / 2 + 3.5} textAnchor="end" className="fill-fg-3 text-[10.5px]">
                    {DAYS[(r + weekStart) % 7]}
                  </text>
                ))}
                {/* cells */}
                {b.days.map((d) => {
                  const future = d.t > todayT
                  const x = LW + d.col * step
                  const y = gy + d.row * step
                  if (future)
                    return (
                      <rect key={d.date} x={x + 0.5} y={y + 0.5} width={cell - 1} height={cell - 1} rx={3} fill="none" stroke="var(--border-strong)" strokeDasharray="2 2" />
                    )
                  return <rect key={d.date} x={x} y={y} width={cell} height={cell} rx={3} fill={fill(d.v)} />
                })}
                {/* today ring */}
                {(() => {
                  const td = b.days.find((d) => d.t === todayT)
                  if (!td) return null
                  const x = LW + td.col * step
                  const y = gy + td.row * step
                  return (
                    <g pointerEvents="none">
                      <rect x={x - 2} y={y - 2} width={cell + 4} height={cell + 4} rx={4.5} fill="none" stroke="var(--fg)" strokeWidth={1.5} />
                      <path d={`M${x + cell / 2 - 4},${oy + 19}L${x + cell / 2 + 4},${oy + 19}L${x + cell / 2},${oy + 24}Z`} fill="var(--fg)" />
                      <text x={x + cell / 2} y={oy + 14} textAnchor="middle" className="fill-fg text-[11px] font-semibold">
                        Today
                      </text>
                    </g>
                  )
                })()}
                {/* hover outline */}
                {hd && hb === b && (
                  <rect
                    x={LW + hd.col * step - 1.5}
                    y={gy + hd.row * step - 1.5}
                    width={cell + 3}
                    height={cell + 3}
                    rx={4}
                    fill="none"
                    stroke="var(--fg)"
                    strokeWidth={2}
                    pointerEvents="none"
                  />
                )}
                {hd && hb === b && keyed && <rect {...ringRect(LW + hd.col * step, gy + hd.row * step, cell, cell, { pad: 3.5, rx: 5 })} />}
                {/* monthly totals strip */}
                {monthTotals &&
                  b.months.map((m) => {
                    const x0 = LW + m.c0 * step + (m.m === 0 ? 0 : step / 2)
                    const x1 = LW + (m.c1 + 1) * step - gap - (m.m === 11 ? 0 : step / 2) - 2
                    const t = m.total / maxMonth
                    const sy = gy + gridH + 6
                    const on = hd && hb === b && hd.m === m.m
                    const wide = x1 - x0 > 34
                    return (
                      <g key={m.m}>
                        <rect x={x0} y={sy} width={Math.max(0, x1 - x0)} height={6} rx={3} fill="var(--surface-3)" />
                        {m.any && (
                          <rect
                            x={x0}
                            y={sy}
                            width={Math.max(3, (x1 - x0) * t)}
                            height={6}
                            rx={3}
                            fill={on ? color : `color-mix(in oklab, ${color} ${Math.round(35 + t * 50)}%, var(--surface-3))`}
                            className="anim-grow-x"
                            style={{ transformBox: 'fill-box', animationDelay: `${m.m * 40}ms` }}
                          />
                        )}
                        {wide && m.any && (
                          <text x={x0} y={sy + 19} className={cn('num text-[10.5px]', on ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                            {nums.short(m.total)}
                            {m.partial && <tspan className="fill-fg-4"> mtd</tspan>}
                          </text>
                        )}
                      </g>
                    )
                  })}
                {/* summary column */}
                {showSummary && (
                  <g transform={`translate(${LW + gridW + 18}, ${gy})`}>
                    <line x1={-10} x2={-10} y1={0} y2={gridH} stroke="var(--border)" />
                    {[
                      ['Total', format(b.total)],
                      ['Daily average', format(b.total / Math.max(1, b.recorded))],
                      ['Best day', b.best ? `${format(b.best.v ?? 0)}` : '–'],
                    ].map(([k, v], i) => (
                      <g key={k} transform={`translate(0, ${i * (gridH / 3) + 12})`}>
                        <text className="fill-fg-3 text-[11px]">
                          {k}
                          {k === 'Best day' && b.best && (
                            <tspan className="fill-fg-4">
                              {' '}
                              · {MONTHS[new Date(b.best.t).getUTCMonth()]} {new Date(b.best.t).getUTCDate()}
                            </tspan>
                          )}
                        </text>
                        <text y={19} className="num fill-fg text-[16px] font-semibold">
                          {v}
                        </text>
                      </g>
                    ))}
                  </g>
                )}
              </g>
            )
          })}
        </svg>
      )}

      {hd && hb && (
        <Readout
          x={LW + hd.col * step + cell / 2}
          y={hbi * (blockH + blockGap) + headH + monthH + hd.row * step - 4}
          containerWidth={width}
          containerHeight={height - legendH}
          place="above"
          avoid={{
            x0: LW + Math.max(0, hd.col - 1) * step - 2,
            x1: LW + (hd.col + 2) * step + 2,
            y0: hbi * (blockH + blockGap) + headH + monthH - 2,
            y1: hbi * (blockH + blockGap) + headH + monthH + gridH + 2,
            cy: hbi * (blockH + blockGap) + headH + monthH + hd.row * step + cell / 2,
          }}
          eyebrow={DAYS[new Date(hd.t).getUTCDay()]}
          title={`${new Date(hd.t).getUTCDate()} ${MONTHS[hd.m]} ${hb.yr}`}
          headline={
            <span className="flex items-baseline gap-1.5">
              {hd.v != null ? format(hd.v) : '–'}
              <span className="text-[11.5px] font-medium text-fg-3">{unit}</span>
            </span>
          }
          rows={[
            {
              label: `${DAYS[new Date(hd.t).getUTCDay()]} average`,
              value: format(hb.wkAvg[new Date(hd.t).getUTCDay()]),
              muted: true,
            },
            { label: `${MONTHS[hd.m]} total`, value: format(hb.months[hd.m].total), muted: true },
            {
              label: 'Rank in year',
              value: hd.v != null ? `#${hb.sorted.indexOf(hd.v) + 1} of ${hb.recorded}` : '–',
              muted: true,
            },
          ]}
          width={200}
        />
      )}

      {/* legend */}
      <div className="absolute inset-x-0 bottom-0 flex h-[20px] items-center gap-4 text-[11px] text-fg-3" style={{ paddingLeft: LW }}>
        <span className="flex items-center gap-1.5">
          Less
          <span className="flex gap-[3px]">
            <span className="size-[11px] rounded-[3px] bg-surface-3" />
            {STEPS.map((s, i) => (
              <span key={s} className="size-[11px] rounded-[3px]" style={{ background: stepColor(color, i) }} />
            ))}
          </span>
          More
        </span>
        <span className="num text-fg-4">
          0 · ≤{th.map((t) => nums.short(t)).join(' · ≤')} · &gt;{nums.short(th[th.length - 1])}
        </span>
        {today && (
          <span className="ml-auto flex items-center gap-1.5">
            <span className="size-[11px] rounded-[3px] border-[1.5px] border-fg" />
            Today
            <span className="ml-2 size-[11px] rounded-[3px] border border-dashed border-border-strong" />
            Not yet recorded
          </span>
        )}
      </div>
      {width > 0 && (
        <ExportLegend
          width={width}
          x={LW}
          items={[
            { label: '0', color: 'var(--surface-3)', mark: 'bar' as const },
            ...STEPS.map((_, i) => ({
              label: i < th.length ? `≤${nums.short(th[i])}` : `>${nums.short(th[th.length - 1])}`,
              color: stepColor(color, i),
              mark: 'bar' as const,
            })),
          ]}
        />
      )}
      {keyed && hd && (
        <div className="sr-only" aria-live="polite">
          {`${new Date(hd.t).getUTCDate()} ${MONTHS[hd.m]} ${hb?.yr}: ${hd.v != null ? format(hd.v) : 'no data'} ${unit}`}
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'date', label: 'Date' },
          { key: 'value', label: unit || 'Value', format: (v) => (v == null ? '–' : format(v as number)) },
        ]}
        rows={calendarHeatmapToRows(data.filter((d) => ys.includes(+d.date.slice(0, 4)) && parse(d.date) <= todayT))}
      />
    </div>
  )
}

/** Flat rows for CSV export: one per day, in date order. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function calendarHeatmapToRows(data: CalendarDay[]) {
  return [...data].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map((d) => ({ date: d.date, value: d.value }))
}
