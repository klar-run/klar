import { useState } from 'react'
import { CalendarRange, Plus } from 'lucide-react'
import { Avatar, Badge, Button, Segmented } from '@/components/ui'
import { cn } from '@/lib/cn'
import { channelById, dayOfQ, flights, milestones, push, quarterDays, today, type Flight, type FlightStatus } from './data'
import { Head } from './ui'
import { k } from './context'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'

const pos = (d: number) => `${(d / quarterDays) * 100}%`
const months = [
  { label: 'October', start: 0, days: 31 },
  { label: 'November', start: 31, days: 30 },
  { label: 'December', start: 61, days: 31 },
]
// Mondays in Q4 2026
const mondays = [4, 11, 18, 25, 32, 39, 46, 53, 60, 67, 74, 81, 88]
const dateOf = (d: number) => (d < 31 ? d + 1 : d < 61 ? d - 30 : d - 60)

const statusMeta: Record<FlightStatus, { label: string; tone: 'green' | 'amber' | 'neutral' | 'blue' }> = {
  live: { label: 'Live', tone: 'green' },
  over: { label: 'Over-pacing', tone: 'amber' },
  ended: { label: 'Ended', tone: 'neutral' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
}

const md = ([m, d]: [number, number]) => `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** Flat rows (one per flight) for CSV export. Money in $K, dates ISO. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function flightTimelineToRows(data: readonly Flight[] = flights): Record<string, unknown>[] {
  return data.map((f) => ({
    flight: f.name,
    channel: channelById[f.channel]?.name ?? f.channel,
    owner: f.owner,
    start: md(f.start),
    end: md(f.end),
    budgetK: f.budget,
    spentK: f.spent,
    status: statusMeta[f.status].label,
  }))
}

/**
 * Q4 flight plan: Gantt bars per campaign with budget-pacing fill, today line and retail milestones.
 *
 * HTML (no SVG): hover or tap a row to highlight it; focus the rows and use ↑/↓ to step, Esc clears.
 * Comfortable up to ~25 flights in one quarter.
 */
export function FlightTimeline({ ariaLabel = 'Campaign flights: Q4 2026 flight plan with budget spent per campaign' }: { ariaLabel?: string } = {}) {
  const [hoverPtr, setHover] = useState<number | null>(null)
  const nav = useChartHover(flights.length, { axis: 'y' })
  const hover = hoverPtr ?? nav.key?.i ?? null
  const t = dayOfQ(today)
  const pushStart = dayOfQ([11, 10])
  const pushEnd = dayOfQ([12, 21]) + 1
  const liveCount = flights.filter((f) => f.status === 'live' || f.status === 'over').length

  return (
    <section className="relative min-w-0 rounded-2xl border border-border bg-surface p-6 shadow-card">
      <Head
        title={
          <>
            Campaign flights
            <span className="num rounded-md bg-surface-3 px-1.5 text-[11.5px] font-medium text-fg-2">{flights.length}</span>
          </>
        }
        sub={`Q4 2026 flight plan · ${liveCount} live · fill is budget spent, tick is expected pace today`}
        action={
          <>
            <Segmented size="xs" items={['Quarter', 'Month', 'Week']} />
            <Button size="xs" icon={Plus} className="hidden @6xl/app:inline-flex">Add flight</Button>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] @5xl/app:grid-cols-[208px_minmax(0,1fr)_104px] @7xl/app:grid-cols-[236px_minmax(0,1fr)_112px]">
        {/* header ------------------------------------------------ */}
        <div className="hidden items-end pb-2 text-[11.5px] font-medium tracking-[0.04em] text-fg-3 uppercase @5xl/app:flex">Campaign</div>
        <div className="relative h-[84px]">
          {/* holiday push band label */}
          <div
            className="absolute top-0 flex h-[20px] items-center gap-1.5 rounded-t-md border-x border-t px-2 text-[11px] font-medium whitespace-nowrap"
            style={{
              left: pos(pushStart),
              width: `calc(${pos(pushEnd - pushStart)})`,
              borderColor: 'color-mix(in oklab, var(--accent) 35%, transparent)',
              background: 'color-mix(in oklab, var(--accent) 9%, transparent)',
              color: 'color-mix(in oklab, var(--accent) 70%, var(--fg))',
            }}
          >
            <CalendarRange size={12} /> Holiday push · day {push.day} of {push.of}
          </div>
          {/* months */}
          {months.map((m) => (
            <div key={m.label} className="absolute top-[28px] border-l border-border-strong pl-2 text-[12.5px] leading-4 font-semibold text-fg" style={{ left: pos(m.start), width: pos(m.days) }}>
              {m.label}
            </div>
          ))}
          {/* week dates */}
          {mondays.map((d) => (
            <span key={d} className="num absolute top-[47px] -translate-x-1/2 text-[10.5px] text-fg-3" style={{ left: pos(d) }}>
              {dateOf(d)}
            </span>
          ))}
          {/* milestones */}
          {milestones.map((m, i) => {
            const d = dayOfQ(m.at) + 0.5
            const leftSide = i === 0
            return (
              <div key={m.label} className="absolute top-[72px] z-30" style={{ left: pos(d) }}>
                <span className="absolute size-[9px] -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] bg-fg ring-2 ring-surface" />
                <span
                  className={cn(
                    'absolute top-0 -translate-y-1/2 text-[11px] leading-none font-semibold whitespace-nowrap text-fg-2',
                    leftSide ? 'right-[10px]' : 'left-[10px]',
                  )}
                >
                  {m.label}
                </span>
              </div>
            )
          })}
        </div>
        <div className="hidden items-end justify-end pb-2 text-[11.5px] font-medium tracking-[0.04em] text-fg-3 uppercase @5xl/app:flex">Status</div>

        {/* rows ---------------------------------------------------- */}
        <div
          className={cn('relative col-span-full grid grid-cols-subgrid', FOCUS_RING)}
          role="group"
          aria-label={`${ariaLabel}. Use arrow keys to step through flights.`}
          tabIndex={nav.bind.tabIndex}
          style={{ touchAction: 'pan-y' }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && hover != null) e.stopPropagation()
            setHover(null)
            nav.bind.onKeyDown(e)
          }}
          onBlur={() => {
            nav.bind.onBlur()
            setHover(null)
          }}
          onPointerDown={(e) => nav.bind.onPointerDown(e)}
          onPointerMove={(e) => nav.bind.onPointerMove(e)}
        >
          {/* shared track overlay: grid lines, push band, today line */}
          <div className="pointer-events-none absolute inset-y-0 col-start-1 col-end-2 @5xl/app:col-start-2 @5xl/app:col-end-3" style={{ left: 0, right: 0 }}>
            <div className="relative h-full">
              <div
                className="absolute inset-y-0"
                style={{ left: pos(pushStart), width: pos(pushEnd - pushStart), background: 'color-mix(in oklab, var(--accent) 5%, transparent)', borderInline: '1px dashed color-mix(in oklab, var(--accent) 30%, transparent)' }}
              />
              {mondays.map((d) => (
                <span key={d} className="absolute inset-y-0 w-px bg-border" style={{ left: pos(d), opacity: 0.7 }} />
              ))}
              {[31, 61].map((d) => (
                <span key={d} className="absolute inset-y-0 w-px bg-border-strong" style={{ left: pos(d) }} />
              ))}
              {milestones.map((m) => (
                <span key={m.label} className="absolute inset-y-0 border-l border-dashed border-fg-4" style={{ left: pos(dayOfQ(m.at) + 0.5) }} />
              ))}
            </div>
          </div>

          {/* today line, drawn under the bars so labels stay legible */}
          <div className="pointer-events-none absolute inset-y-0 col-start-1 col-end-2 @5xl/app:col-start-2 @5xl/app:col-end-3" style={{ left: 0, right: 0 }}>
            <div className="relative h-full">
              <span className="absolute -top-[12px] bottom-0 w-[2px] -translate-x-1/2 rounded-full bg-accent" style={{ left: pos(t + 0.5) }} />
              <span
                className="absolute -bottom-[22px] -translate-x-1/2 rounded-md bg-accent px-1.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap text-accent-fg shadow-btn"
                style={{ left: pos(t + 0.5) }}
              >
                Today · Nov 27
              </span>
            </div>
          </div>
          {flights.map((f, i) => (
            <FlightRow key={f.name} f={f} i={i} hover={hover} setHover={setHover} />
          ))}
          <ChartDataTable
            caption={ariaLabel}
            columns={[
              { key: 'flight', label: 'Flight' },
              { key: 'channel', label: 'Channel', align: 'left' },
              { key: 'start', label: 'Start', align: 'left' },
              { key: 'end', label: 'End', align: 'left' },
              { key: 'budgetK', label: 'Budget', format: (v) => k(v as number, 0) },
              { key: 'spentK', label: 'Spent', format: (v) => k(v as number) },
              { key: 'status', label: 'Status', align: 'left' },
            ]}
            rows={flightTimelineToRows()}
          />

        </div>
      </div>

      <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-4 text-[12px] text-fg-3">
        <LegendSwatch kind="fill" /> Budget spent
        <LegendSwatch kind="track" /> Remaining budget
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-[2px] rounded bg-fg" /> Expected pace today</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rotate-45 rounded-[1px] bg-fg" /> Retail milestone</span>
        <span className="num ml-auto text-fg-2">
          Flighted <b className="font-semibold text-fg">{k(flights.reduce((a, f) => a + f.budget, 0), 0)}</b> · Q4 spend to date{' '}
          <b className="font-semibold text-fg">{k(flights.reduce((a, f) => a + f.spent, 0))}</b>
        </span>
      </div>
    </section>
  )
}

function LegendSwatch({ kind }: { kind: 'fill' | 'track' }) {
  return (
    <span
      className="-mr-3 inline-block h-2.5 w-5 rounded-[4px]"
      style={
        kind === 'fill'
          ? { background: 'linear-gradient(90deg, color-mix(in oklab, var(--accent) 70%, transparent), var(--accent))' }
          : { background: 'color-mix(in oklab, var(--accent) 16%, transparent)', boxShadow: 'inset 0 0 0 1px color-mix(in oklab, var(--accent) 35%, transparent)' }
      }
    />
  )
}

function FlightRow({ f, i, hover, setHover }: { f: Flight; i: number; hover: number | null; setHover: (n: number | null) => void }) {
  const ch = channelById[f.channel]
  const s = dayOfQ(f.start)
  const e = dayOfQ(f.end) + 1
  const t = dayOfQ(today) + 1
  const spentPct = f.budget ? f.spent / f.budget : 0
  const elapsed = Math.max(0, Math.min(1, (t - s) / (e - s)))
  const span = e - s
  const wide = span > 22
  const meta = statusMeta[f.status]
  const dim = hover != null && hover !== i
  const color = ch.color
  const sched = f.status === 'scheduled'
  const ended = f.status === 'ended'

  return (
    <div
      className="col-span-full grid grid-cols-subgrid border-t border-border/70 transition-colors first:border-t-0"
      aria-current={hover === i || undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
      onPointerDown={() => setHover(i)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      <div className={cn('hidden min-w-0 items-center gap-2.5 py-2 pr-4 transition-opacity @5xl/app:flex', dim && 'opacity-50')}>
        <span className="h-7 w-[3px] shrink-0 rounded-full" style={{ background: color }} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium text-fg">{f.name}</div>
          <div className="flex items-center gap-1.5 truncate text-[11.5px] text-fg-3">
            {ch.name}
            <span className="text-fg-4">·</span>
            {f.owner.split(' ')[0]}
          </div>
        </div>
        <Avatar name={f.owner} size={20} className="hidden @7xl/app:inline-flex" />
      </div>

      <div className="relative h-[46px]">
        <div
          className={cn('absolute top-1/2 h-[26px] -translate-y-1/2 overflow-hidden rounded-[8px] transition-[opacity,box-shadow]', dim && 'opacity-45', sched && 'hatch')}
          style={{
            left: pos(s),
            width: pos(span),
            background: sched ? undefined : `linear-gradient(90deg, color-mix(in oklab, ${color} 11%, transparent), color-mix(in oklab, ${color} 22%, transparent))`,
            boxShadow:
              hover === i
                ? `inset 0 0 0 1.5px ${color}, 0 4px 14px -4px color-mix(in oklab, ${color} 55%, transparent)`
                : `inset 0 0 0 1px color-mix(in oklab, ${color} ${sched ? 45 : 32}%, transparent)`,
            ...(sched ? { outline: `1px dashed color-mix(in oklab, ${color} 55%, transparent)`, outlineOffset: -1 } : {}),
          }}
        >
          {/* pacing fill */}
          {!sched && (
            <div
              className="anim-grow-x absolute inset-y-0 left-0 rounded-[8px]"
              style={{
                width: `${Math.min(1, spentPct) * 100}%`,
                background: ended
                  ? `color-mix(in oklab, ${color} 45%, var(--surface-3))`
                  : `linear-gradient(90deg, color-mix(in oklab, ${color} 62%, transparent), ${color})`,
                animationDelay: `${i * 40}ms`,
              }}
            />
          )}
          {/* expected pace tick */}
          {(f.status === 'live' || f.status === 'over') && (
            <span className="absolute inset-y-[3px] w-[2px] rounded-full bg-fg" style={{ left: `calc(${elapsed * 100}% - 1px)` }} />
          )}
          {wide && (
            <span className="num absolute top-1/2 left-1 inline-flex h-[18px] -translate-y-1/2 items-center gap-1 rounded-[6px] bg-surface/92 px-1.5 text-[11px] font-medium whitespace-nowrap text-fg shadow-[0_1px_2px_rgba(0,0,0,.12)]">
              {sched ? `${k(f.budget, 0)} planned` : `${k(f.spent)} / ${k(f.budget, 0)}`}
              {!sched && <span className="text-fg-3">{Math.round(spentPct * 100)}%</span>}
            </span>
          )}
        </div>
        {!wide && (
          <span
            className={cn('num absolute top-1/2 -translate-y-1/2 px-2 text-[11px] font-medium whitespace-nowrap text-fg-2 transition-opacity', dim && 'opacity-45')}
            style={e / quarterDays > 0.78 ? { right: `calc(100% - ${pos(s)})` } : { left: pos(e) }}
          >
            {sched ? `${k(f.budget, 0)} planned` : `${k(f.spent)} / ${k(f.budget, 0)}`}
          </span>
        )}
      </div>

      <div className={cn('hidden items-center justify-end transition-opacity @5xl/app:flex', dim && 'opacity-50')}>
        <Badge tone={meta.tone} dot size="xs">
          {meta.label}
        </Badge>
      </div>
    </div>
  )
}
