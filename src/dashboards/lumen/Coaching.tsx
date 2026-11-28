import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, MoreHorizontal } from 'lucide-react'
import { Avatar, Badge, Card, CardHeader, IconButton, Segmented } from '@/components/ui'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { counselors, days, hours, rhythm, type Counselor, type Outcome } from './data'

const outColor: Record<Outcome, string> = {
  scheduled: 'var(--green)',
  follow: 'var(--amber)',
  lost: 'var(--red)',
  open: 'var(--fg-4)',
}
const outLabel: Record<Outcome, string> = { scheduled: 'Booked', follow: 'Follow up', lost: 'Lost', open: 'Unmarked' }

const MAXMIN = 15
const BAND: [number, number] = [6, 9]

/* ------------------------------------------------------------------ */
/*  Counselor coaching scorecards with consult-length dot plots.      */
/* ------------------------------------------------------------------ */

export function CoachingCard() {
  return (
    <Card className="p-6" padded={false}>
      <CardHeader
        title="Counselor coaching"
        subtitle="Last 24 consults per counselor · length vs. outcome"
        action={
          <>
            <Segmented size="xs" items={['This month', 'Quarter']} />
            <IconButton icon={MoreHorizontal} label="More" size="xs" />
          </>
        }
      />
      <div className="mt-5">
        <div className="grid grid-cols-[176px_1fr_132px] items-end gap-5 border-b border-border pb-2 text-[11.5px] font-medium text-fg-3">
          <span>Counselor</span>
          <AxisHeader />
          <span className="text-right">Conversion · focus</span>
        </div>
        {counselors.map((c) => (
          <CounselorRow key={c.name} c={c} />
        ))}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-fg-2">
          {(Object.keys(outColor) as Outcome[]).map((o) => (
            <span key={o} className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: outColor[o] }} />
              {outLabel[o]}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-[3px] bg-[color-mix(in_oklab,var(--green)_16%,transparent)] ring-1 ring-[color-mix(in_oklab,var(--green)_35%,transparent)]" />
            Sweet spot 6–9 min
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-fg-3">
            <span className="h-3 w-[2px] rounded-full bg-fg" /> Median
          </span>
        </div>
      </div>
    </Card>
  )
}

function AxisHeader() {
  return (
    <div className="relative h-4">
      {[0, 3, 6, 9, 12, 15].map((m) => (
        <span key={m} className="num absolute -translate-x-1/2 text-[11px] whitespace-nowrap" style={{ left: `${(m / MAXMIN) * 100}%` }}>
          {m === 15 ? '15m' : m}
        </span>
      ))}
    </div>
  )
}

function CounselorRow({ c }: { c: Counselor }) {
  const up = c.trend >= 0
  return (
    <div className="grid grid-cols-[176px_1fr_132px] items-center gap-5 border-b border-border py-3.5 last:border-b-0">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={c.name} variant="photo" size={34} />
        <div className="min-w-0">
          <div className="truncate text-[14px] font-medium">{c.name}</div>
          <div className="truncate text-[12px] text-fg-3">
            <span className="num">{c.consults}</span> consults · <span className="num">{c.premiumAsk}%</span> ask
          </div>
        </div>
      </div>
      <DotPlot c={c} />
      <div className="flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="relative h-1 w-10 rounded-full bg-surface-3">
            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${c.conv}%`, background: c.conv >= 76 ? 'var(--green)' : c.conv >= 65 ? 'var(--amber)' : 'var(--red)' }} />
            <span className="absolute -top-[3px] h-2.5 w-[2px] rounded-full bg-orange" style={{ left: '76%' }} />
          </span>
          <span className="num text-[14.5px] font-semibold">{c.conv}%</span>
          <span className="inline-flex items-center text-[11px] font-semibold" style={{ color: up ? 'var(--green)' : 'var(--red)' }}>
            {up ? <ArrowUpRight size={12} strokeWidth={2.5} /> : <ArrowDownRight size={12} strokeWidth={2.5} />}
            {Math.abs(c.trend)}
          </span>
        </div>
        <Badge tone={c.focus.tone} size="xs" dot>
          {c.focus.label}
        </Badge>
      </div>
    </div>
  )
}

/** One row per consult (counselor, length, outcome) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function coachingToRows(data: Counselor[] = counselors): Record<string, unknown>[] {
  return data.flatMap((c) => c.dots.map((d) => ({ counselor: c.name, minutes: +d.min.toFixed(1), outcome: outLabel[d.out], medianMinutes: c.median })))
}

/** Consult-length dot plot for one counselor (0–15 min). Comfortable up to ~60 dots per row. */
function DotPlot({ c }: { c: Counselor }) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  // keyboard walks the dots left → right by length
  const order = c.dots.map((_, i) => i).sort((a, b) => c.dots[a].min - c.dots[b].min)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = hover == null ? -1 : order.indexOf(hover)
    let next: number | null | undefined
    if (e.key === 'Escape' && hover != null) e.stopPropagation()
    if (e.key === 'Escape') next = null
    else if (e.key === 'ArrowRight') next = order[k < 0 ? 0 : Math.min(order.length - 1, k + 1)]
    else if (e.key === 'ArrowLeft') next = order[k < 0 ? order.length - 1 : Math.max(0, k - 1)]
    else if (e.key === 'Home') next = order[0]
    else if (e.key === 'End') next = order[order.length - 1]
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }
  const H = 40
  const x = (m: number) => (m / MAXMIN) * width
  const d = hover != null ? c.dots[hover] : null
  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${c.name}: ${c.dots.length} consults, median ${c.median.toFixed(1)} minutes. Use arrow keys to read each consult.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={() => setHover(null)}
      onPointerDown={(e) => !(e.target as Element).closest('circle') && setHover(null)}
      className={cn('relative w-full', FOCUS_RING)}
      style={{ height: H, touchAction: 'pan-y' }}
    >
      {width > 0 && (
        <svg width={width} height={H} className="overflow-visible" aria-hidden>
          <rect x={0} y={4} width={width} height={H - 8} rx={8} fill="var(--surface-2)" />
          <rect
            x={x(BAND[0])}
            y={4}
            width={x(BAND[1]) - x(BAND[0])}
            height={H - 8}
            fill="color-mix(in oklab, var(--green) 11%, transparent)"
            stroke="color-mix(in oklab, var(--green) 30%, transparent)"
            strokeDasharray="2 3"
          />
          {[3, 6, 9, 12].map((m) => (
            <line key={m} x1={x(m)} x2={x(m)} y1={4} y2={H - 4} stroke="var(--border-strong)" strokeDasharray="1 3" />
          ))}
          {c.dots.map((p, i) => (
            <circle
              key={i}
              cx={x(p.min)}
              cy={10 + p.lane * (H - 20)}
              r={hover === i ? 5 : 3.6}
              fill={outColor[p.out]}
              stroke="var(--surface)"
              strokeWidth={1.2}
              opacity={hover != null && hover !== i ? 0.45 : 0.95}
              onPointerEnter={(e: PointerEvent) => e.pointerType === 'mouse' && setHover(i)}
              onPointerDown={() => setHover(i)}
              onPointerLeave={(e: PointerEvent) => e.pointerType === 'mouse' && setHover(null)}
              style={{ transition: 'r .12s, opacity .15s' }}
            />
          ))}
          <line x1={x(c.median)} x2={x(c.median)} y1={1} y2={H - 1} stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" pointerEvents="none" />
        </svg>
      )}
      <span
        className="num pointer-events-none absolute -top-0.5 -translate-x-1/2 -translate-y-full rounded-md bg-invert px-1.5 py-px text-[10px] font-semibold text-invert-fg opacity-0 transition-opacity [div:focus-visible>&]:opacity-100 [div:hover>&]:opacity-100"
        style={{ left: x(c.median) }}
      >
        {c.median.toFixed(1)}m
      </span>
      {d && (
        <div
          className="pointer-events-none absolute bottom-full z-30 mb-2 -translate-x-1/2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-pop"
          style={{ left: x(d.min) }}
        >
          <span className="num font-semibold">{d.min.toFixed(1)} min</span>
          <span className="ml-2 inline-flex items-center gap-1 text-fg-2">
            <span className="size-1.5 rounded-full" style={{ background: outColor[d.out] }} />
            {outLabel[d.out]}
          </span>
        </div>
      )}
      <ChartDataTable
        caption={`${c.name} consult lengths`}
        columns={[
          { key: 'minutes', label: 'Minutes', format: (v) => (v as number).toFixed(1) },
          { key: 'outcome', label: 'Outcome' },
        ]}
        rows={coachingToRows([c])}
      />
    </div>
  )
}

/** Weekday × hour rows (consults and booked %) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function rhythmToRows(data: typeof rhythm = rhythm): Record<string, unknown>[] {
  return data.flat().map((c) => ({ day: c.day, hour: c.hour, consults: c.closed ? null : c.n, bookedPct: c.closed || !c.n ? null : c.conv, closed: !!c.closed }))
}

/* ------------------------------------------------------------------ */
/*  Consult rhythm: weekday × hour heat calendar.                     */
/* ------------------------------------------------------------------ */

export function RhythmCard() {
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null)
  const max = Math.max(...rhythm.flat().map((c) => c.n))
  let peak = { d: 0, h: 0 }
  rhythm.forEach((row, d) => row.forEach((c, h) => c.n > rhythm[peak.d][peak.h].n && (peak = { d, h })))
  const pk = rhythm[peak.d][peak.h]
  const cur = hover ? rhythm[hover.d][hover.h] : pk
  const fmtH = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`
  // Arrow keys move focus between slots; focus drives the same readout as hover.
  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-d]')
    if (!t) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      t.blur()
      return setHover(null)
    }
    let d = +t.dataset.d!
    let h = +t.dataset.h!
    if (e.key === 'ArrowRight') h = Math.min(hours.length - 1, h + 1)
    else if (e.key === 'ArrowLeft') h = Math.max(0, h - 1)
    else if (e.key === 'ArrowDown') d = Math.min(rhythm.length - 1, d + 1)
    else if (e.key === 'ArrowUp') d = Math.max(0, d - 1)
    else return
    e.preventDefault()
    e.currentTarget.querySelector<HTMLElement>(`[data-d="${d}"][data-h="${h}"]`)?.focus()
  }

  return (
    <Card className="flex flex-col p-6">
      <CardHeader title="Consult rhythm" subtitle="When consults happen, and when they book" />
      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-fg-3">{hover ? 'Selected slot' : 'Busiest slot'}</div>
          <div className="mt-1 text-[22px] font-medium tracking-[-0.03em]">
            {cur.day} {fmtH(cur.hour)}–{fmtH(cur.hour + 1)}
          </div>
        </div>
        <div className="flex gap-5 text-right">
          <div>
            <div className="num text-[22px] leading-none font-medium tracking-[-0.03em]">{cur.closed ? '—' : cur.n}</div>
            <div className="mt-1 text-[12px] text-fg-3">consults</div>
          </div>
          <div>
            <div className="num text-[22px] leading-none font-medium tracking-[-0.03em]" style={{ color: cur.closed ? undefined : cur.conv >= 76 ? 'var(--green)' : 'var(--fg)' }}>
              {cur.closed || !cur.n ? '—' : `${cur.conv}%`}
            </div>
            <div className="mt-1 text-[12px] text-fg-3">booked</div>
          </div>
        </div>
      </div>
      <div
        role="group"
        aria-label="Consults by weekday and hour. Arrow keys move between slots."
        className="relative mt-5 grid grid-cols-[32px_repeat(10,minmax(0,1fr))] gap-[5px]"
        onKeyDown={onGridKey}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        style={{ touchAction: 'pan-y' }}
      >
        <span />
        {hours.map((h) => (
          <span key={h} className="num text-center text-[10.5px] text-fg-3">
            {h > 12 ? h - 12 : h}
          </span>
        ))}
        {rhythm.map((row, d) => (
          <Row key={d} label={days[d]}>
            {row.map((c, h) => {
              const t = c.n / max
              const on = hover?.d === d && hover?.h === h
              const isPeak = !hover && peak.d === d && peak.h === h
              return (
                <button
                  key={h}
                  type="button"
                  aria-label={c.closed ? `${c.day} ${c.hour}:00, closed` : `${c.day} ${c.hour}:00, ${c.n} consults${c.n ? `, ${c.conv}% booked` : ''}`}
                  data-d={d}
                  data-h={h}
                  tabIndex={d === peak.d && h === peak.h ? 0 : -1}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover({ d, h })}
                  onPointerDown={() => setHover({ d, h })}
                  onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
                  onFocus={() => setHover({ d, h })}
                  onBlur={() => setHover(null)}
                  className={cn(
                    'relative grid h-[30px] place-items-center rounded-[7px] transition-transform duration-150',
                    c.closed && 'hatch bg-surface-2',
                    (on || isPeak) && 'z-10 scale-110 ring-2 ring-fg ring-offset-2 ring-offset-surface',
                  )}
                  style={
                    c.closed
                      ? undefined
                      : {
                          background:
                            c.n === 0
                              ? 'var(--surface-3)'
                              : `color-mix(in oklab, var(--accent) ${Math.round(14 + t * 82)}%, var(--surface-3))`,
                        }
                  }
                >
                  {!c.closed && c.n > 0 && c.conv >= 85 && <span className="size-[5px] rounded-full bg-white/90 shadow-[0_0_0_1px_rgba(0,0,0,.08)]" />}
                </button>
              )
            })}
          </Row>
        ))}
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-[11.5px] text-fg-3">
        <span className="flex items-center gap-1.5">
          Fewer
          {[0.14, 0.35, 0.55, 0.75, 0.96].map((k) => (
            <span key={k} className="size-3 rounded-[4px]" style={{ background: `color-mix(in oklab, var(--accent) ${k * 100}%, var(--surface-3))` }} />
          ))}
          More
        </span>
        <span className="flex items-center gap-1.5">
          <span className="grid size-3 place-items-center rounded-[4px] bg-accent">
            <span className="size-[4px] rounded-full bg-white" />
          </span>
          85%+ booked
        </span>
        <span className="flex items-center gap-1.5">
          <span className="hatch size-3 rounded-[4px] bg-surface-2 ring-1 ring-border" /> Closed
        </span>
      </div>
    </Card>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span className="self-center text-[11.5px] font-medium text-fg-3">{label}</span>
      {children}
    </>
  )
}
