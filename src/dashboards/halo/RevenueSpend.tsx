import { useId } from 'react'
import { SelectButton } from '@/components/ui'
import { niceMax, smoothPath } from '@/components/charts'
import { useMeasure } from '@/lib/use-measure'
import { dailyRevenue, dailySpend, dayLabel, days, events, prevRevenue, targetRoas } from './data'
import { Dot, Head, TipCard, TipRow } from './ui'
import { k, useCompare, x } from './context'
import { cn } from '@/lib/cn'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'

const H = 268
const PAD = { l: 46, r: 50, t: 30, b: 50 }

/** Flat rows (one per day) for CSV export. Money in $K. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function revenueSpendToRows(
  data: { days: readonly Date[]; revenue: readonly number[]; spend: readonly number[]; prev?: readonly number[] } = { days, revenue: dailyRevenue, spend: dailySpend, prev: prevRevenue },
): Record<string, unknown>[] {
  return data.days.map((d, i) => ({
    day: dayLabel(d),
    revenueK: data.revenue[i],
    spendK: data.spend[i],
    ...(data.prev ? { prevRevenueK: data.prev[i] } : {}),
    roas: +(data.revenue[i] / data.spend[i]).toFixed(2),
  }))
}

/**
 * Daily attributed revenue (left axis) vs. spend (right axis) with campaign event markers and a ROAS strip.
 *
 * Mouse/touch/pen: hover, tap or drag to scrub days (a tap sticks). Keyboard: focus the plot,
 * ←/→ step days, Home/End jump, Esc clears. Comfortable up to ~120 days.
 */
export function RevenueSpend({ ariaLabel = 'Revenue vs. spend: daily attributed revenue and media spend, Oct 29 to Nov 27' }: { ariaLabel?: string } = {}) {
  const gid = useId().replace(/:/g, '')
  const compare = useCompare()
  const [ref, { width }] = useMeasure()

  const n = days.length
  const nav = useChartHover(n)
  const iw = Math.max(0, width - PAD.l - PAD.r)
  const hover = nav.point ? Math.max(0, Math.min(n - 1, Math.round(((nav.point.x - PAD.l) / iw) * (n - 1)))) : (nav.key?.i ?? null)
  const ih = H - PAD.t - PAD.b
  const revMax = niceMax(Math.max(...dailyRevenue, ...(compare ? prevRevenue : [])) * 1.05)
  const spendMax = revMax / 2.5
  const sx = (i: number) => PAD.l + (i / (n - 1)) * iw
  const sr = (v: number) => PAD.t + ih - (v / revMax) * ih
  const ss = (v: number) => PAD.t + ih - (v / spendMax) * ih
  const ticks = 5

  const rev = smoothPath(dailyRevenue.map((v, i) => [sx(i), sr(v)]))
  const spend = smoothPath(dailySpend.map((v, i) => [sx(i), ss(v)]))
  const prevP = smoothPath(prevRevenue.map((v, i) => [sx(i), sr(v)]))
  const base = PAD.t + ih
  const roas = dailyRevenue.map((v, i) => v / dailySpend[i])
  const peak = dailyRevenue.indexOf(Math.max(...dailyRevenue))
  const cellW = iw / n

  return (
    <section className="relative min-w-0 rounded-2xl border border-border bg-surface p-6 shadow-card">
      <Head
        title="Revenue vs. spend"
        sub="Daily attributed revenue and media spend · Oct 29 – Nov 27"
        action={<SelectButton>Daily</SelectButton>}
      />
      <div className="grid gap-6 @7xl/app:grid-cols-[minmax(0,1fr)_236px]">
      <div className="min-w-0">
      <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-3">
        <Stat label="Revenue" value={k(dailyRevenue.reduce((a, b) => a + b, 0))} color="var(--accent)" />
        <Stat label="Spend" value={k(dailySpend.reduce((a, b) => a + b, 0))} color="var(--fg-2)" hatch />
        <Stat label="Peak day" value={k(dailyRevenue[peak])} note={`${dayLabel(days[peak])} · so far`} />
        {compare && (
          <span className="ml-auto inline-flex items-center gap-2 text-[12px] text-fg-3">
            <svg width="22" height="6"><line x1="1" x2="21" y1="3" y2="3" stroke="var(--fg-3)" strokeWidth="1.5" strokeDasharray="3 3" strokeLinecap="round" /></svg>
            Revenue, previous 30 days
          </span>
        )}
      </div>

      <div
        ref={ref}
        role="img"
        aria-label={`${ariaLabel}. Use arrow keys to read days.`}
        {...nav.bind}
      onKeyDown={(e) => {
        // Escape clears an active readout without triggering the page's own Escape handler.
        if (e.key === 'Escape' && hover != null) e.stopPropagation()
        nav.bind.onKeyDown(e)
      }}
        className={cn('relative mt-4 select-none', FOCUS_RING)}
        style={{ height: H, ...nav.bind.style }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="overflow-visible">
            <defs>
              <linearGradient id={`${gid}-rev`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.3} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
              <pattern id={`${gid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="var(--fg-3)" strokeOpacity={0.28} strokeWidth="1.5" />
              </pattern>
              <clipPath id={`${gid}-reveal`}>
                <rect x={0} y={0} width={width} height={H} className="anim-grow-x" />
              </clipPath>
            </defs>

            {Array.from({ length: ticks + 1 }, (_, i) => {
              const v = (revMax / ticks) * i
              const y = sr(v)
              return (
                <g key={i}>
                  <line x1={PAD.l} x2={PAD.l + iw} y1={y} y2={y} stroke="var(--border)" strokeDasharray={i ? '3 4' : undefined} />
                  <text x={PAD.l - 10} y={y + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                    {i ? `$${Math.round(v)}K` : '$0'}
                  </text>
                  <text x={PAD.l + iw + 10} y={y + 4} className="num fill-fg-4 text-[11px]">
                    {i ? `$${+((spendMax / ticks) * i).toFixed(1)}K` : ''}
                  </text>
                </g>
              )
            })}

            {/* event markers */}
            {events.map((ev) => (
              <line key={ev.index} x1={sx(ev.index)} x2={sx(ev.index)} y1={PAD.t - 6} y2={base} stroke="var(--fg-4)" strokeDasharray="2 3" />
            ))}

            <g clipPath={`url(#${gid}-reveal)`}>
              {/* spend: hatched area */}
              <path d={`${spend}L${sx(n - 1)},${base}L${sx(0)},${base}Z`} fill={`url(#${gid}-hatch)`} />
              <path d={spend} fill="none" stroke="var(--fg-3)" strokeWidth={1.5} strokeLinecap="round" />
              {/* previous period */}
              {compare && <path d={prevP} fill="none" stroke="var(--fg-3)" strokeWidth={1.5} strokeDasharray="3 4" strokeLinecap="round" opacity={0.8} />}
              {/* revenue */}
              <path d={`${rev}L${sx(n - 1)},${base}L${sx(0)},${base}Z`} fill={`url(#${gid}-rev)`} />
              <path d={rev} fill="none" stroke="var(--accent)" strokeWidth={2.4} strokeLinecap="round" />
            </g>

            {/* live end point */}
            <circle cx={sx(n - 1)} cy={sr(dailyRevenue[n - 1])} r={9} fill="var(--accent)" opacity={0.18}>
              <animate attributeName="r" values="5;11;5" dur="2.4s" repeatCount="indefinite" />
            </circle>
            <circle cx={sx(n - 1)} cy={sr(dailyRevenue[n - 1])} r={4} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />

            {/* ROAS strip */}
            {roas.map((r, i) => {
              const t = Math.max(0, Math.min(1, (r - 3.4) / 1.4))
              const below = r < targetRoas
              return (
                <rect
                  key={i}
                  x={PAD.l + i * cellW + 0.75}
                  y={base + 26}
                  width={Math.max(1, cellW - 1.5)}
                  height={10}
                  rx={2}
                  fill={below ? 'var(--red)' : 'var(--accent)'}
                  opacity={hover === i ? 1 : 0.16 + t * 0.7}
                />
              )
            })}
            <text x={PAD.l - 10} y={base + 35} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium">ROAS</text>
            <text x={PAD.l + iw + 10} y={base + 35} className="num fill-fg-3 text-[10.5px]">{Math.min(...roas).toFixed(1)}–{x(Math.max(...roas), 1)}</text>

            {/* x labels */}
            {days.map((d, i) =>
              i % 4 === 1 || i === n - 1 ? (
                <text key={i} x={sx(i)} y={base + 17} textAnchor={i === n - 1 ? 'end' : 'middle'} className="num fill-fg-3 text-[11px]">
                  {dayLabel(d)}
                </text>
              ) : null,
            )}

            {/* Export-only copies of the HTML event pills. */}
            <g className="hidden" aria-hidden>
              {events.map((ev) => (
                <text key={ev.index} x={sx(ev.index)} y={PAD.t - 12} textAnchor={ev.index === n - 1 ? 'end' : 'middle'} fontSize={10.5} fontWeight={500} fill="var(--fg-2)">
                  {ev.label}
                </text>
              ))}
            </g>

            {hover != null && (
              <g>
                <line x1={sx(hover)} x2={sx(hover)} y1={PAD.t} y2={base} stroke="var(--fg-3)" strokeDasharray="3 3" />
                <circle cx={sx(hover)} cy={ss(dailySpend[hover])} r={4} fill="var(--surface)" stroke="var(--fg-2)" strokeWidth={2} />
                {compare && <circle cx={sx(hover)} cy={sr(prevRevenue[hover])} r={3.5} fill="var(--surface)" stroke="var(--fg-3)" strokeWidth={1.75} />}
                <circle cx={sx(hover)} cy={sr(dailyRevenue[hover])} r={5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2.4} />
              </g>
            )}
          </svg>
        )}

        {/* event pills */}
        {width > 0 &&
          events.map((ev) => {
            const last = ev.index === n - 1
            return (
              <span
                key={ev.index}
                className="absolute inline-flex items-center gap-1 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-fg-2 shadow-btn"
                style={{ left: sx(ev.index), top: PAD.t - 26, transform: last ? 'translateX(calc(-100% + 8px))' : 'translateX(-50%)' }}
              >
                {last && <span className="size-1.5 rounded-full bg-accent" />}
                {ev.label}
              </span>
            )
          })}

        {hover != null && width > 0 && (
          <TipCard left={sx(hover)} top={sr(dailyRevenue[hover]) + 20} flip={sx(hover) > width - 240}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-[11.5px] font-medium text-fg-3">
              {dayLabel(days[hover])}, 2026
              {events.find((e) => e.index === hover) && <span className="rounded bg-accent/12 px-1 text-[10.5px] text-accent">{events.find((e) => e.index === hover)!.short}</span>}
            </div>
            <div className="flex flex-col gap-1">
              <TipRow label="Revenue" color="var(--accent)" value={k(dailyRevenue[hover])} />
              <TipRow label="Spend" color="var(--fg-3)" value={k(dailySpend[hover])} />
              {compare && <TipRow label="Prev. period" value={k(prevRevenue[hover])} />}
              <div className="my-1 h-px bg-border" />
              <TipRow label="ROAS" value={x(roas[hover])} />
            </div>
          </TipCard>
        )}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'day', label: 'Day' },
          { key: 'revenueK', label: 'Revenue', format: (v) => k(v as number) },
          { key: 'spendK', label: 'Spend', format: (v) => k(v as number) },
          { key: 'prevRevenueK', label: 'Prev. period revenue', format: (v) => k(v as number) },
          { key: 'roas', label: 'ROAS', format: (v) => x(v as number) },
        ]}
        rows={revenueSpendToRows()}
      />
      </div>
      <EventImpact hover={hover} />
      </div>
    </section>
  )
}

function EventImpact({ hover }: { hover: number | null }) {
  const rows = events.map((ev) => {
    const prior = dailyRevenue.slice(Math.max(0, ev.index - 7), ev.index)
    const base = prior.reduce((a, b) => a + b, 0) / prior.length
    return { ...ev, rev: dailyRevenue[ev.index], lift: dailyRevenue[ev.index] / base - 1 }
  })
  const max = Math.max(...rows.map((r) => r.lift))
  return (
    <div className="flex min-w-0 flex-col @7xl/app:mt-5 @7xl/app:border-l @7xl/app:border-border @7xl/app:pl-6">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold text-fg">Event lift</span>
        <span className="text-[11.5px] text-fg-3">vs. prior 7-day avg</span>
      </div>
      <div className="mt-3 grid flex-1 grid-cols-2 gap-x-6 gap-y-1 @4xl/app:grid-cols-4 @7xl/app:grid-cols-1">
        {rows.map((r) => (
          <div
            key={r.index}
            className="flex flex-col justify-center gap-1.5 rounded-lg border-t border-border py-2.5 transition-colors first:border-t-0 @max-7xl/app:border-t-0"
            style={hover === r.index ? { background: 'color-mix(in oklab, var(--accent) 6%, transparent)' } : undefined}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[12.5px] text-fg-2">{r.label}</span>
              <span className="num text-[11px] text-fg-3">{dayLabel(days[r.index])}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="num w-[52px] text-[17px] font-medium tracking-[-0.02em] text-fg">+{Math.round(r.lift * 100)}%</span>
              <span className="relative h-[6px] flex-1 overflow-hidden rounded-full bg-surface-3">
                <span
                  className="anim-grow-x absolute inset-y-0 left-0 rounded-full"
                  style={{ width: `${(r.lift / max) * 100}%`, background: 'linear-gradient(90deg, color-mix(in oklab, var(--accent) 45%, transparent), var(--accent))' }}
                />
              </span>
              <span className="num w-[44px] text-right text-[11.5px] text-fg-3">{k(r.rev)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Stat({ label, value, color, hatch, note }: { label: string; value: string; color?: string; hatch?: boolean; note?: string }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[12.5px] text-fg-3">
        {color &&
          (hatch ? (
            <svg width="14" height="10" className="shrink-0">
              <defs>
                <pattern id="halo-sw-hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="3" stroke="var(--fg-3)" strokeWidth="1" />
                </pattern>
              </defs>
              <rect y="2" width="14" height="8" fill="url(#halo-sw-hatch)" opacity="0.6" />
              <line x1="0" x2="14" y1="2" y2="2" stroke="var(--fg-2)" strokeWidth="1.5" />
            </svg>
          ) : (
            <Dot color={color} />
          ))}
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="num text-[22px] leading-none font-medium tracking-[-0.03em]">{value}</span>
        {note && <span className="text-[12px] text-fg-3">{note}</span>}
      </div>
    </div>
  )
}
