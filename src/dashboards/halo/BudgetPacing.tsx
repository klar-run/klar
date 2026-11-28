import { useState } from 'react'
import { MoreHorizontal, Sparkles } from 'lucide-react'
import { Button, IconButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { channelById, pacing, push } from './data'
import { Head } from './ui'
import { k } from './context'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** Flat rows (one per channel) for CSV export. Money in $K. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function budgetPacingToRows(data: typeof pacing = pacing): Record<string, unknown>[] {
  return data.map((p) => ({
    channel: channelById[p.channel]?.name ?? p.channel,
    budgetK: p.budget,
    plannedK: p.planned,
    actualK: p.actual,
    vsPlan: +((p.actual / p.planned - 1) * 100).toFixed(1),
  }))
}

/**
 * Holiday push budget pacing per channel: actual vs. planned-to-date with a pace tick.
 *
 * HTML bars: hover or tap a row for its plan readout; focus the list and use ↑/↓, Esc clears.
 * Comfortable up to ~12 channels.
 */
export function BudgetPacing({ ariaLabel = 'Budget pacing per channel: actual spend against plan to date' }: { ariaLabel?: string } = {}) {
  const [hoverPtr, setHover] = useState<number | null>(null)
  const nav = useChartHover(pacing.length, { axis: 'y' })
  const hover = hoverPtr ?? nav.key?.i ?? null
  const budget = sum(pacing.map((p) => p.budget))
  const actual = sum(pacing.map((p) => p.actual))
  const planned = sum(pacing.map((p) => p.planned))
  const elapsed = push.day / push.of

  return (
    <section className="relative flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-6 shadow-card">
      <Head title="Budget pacing" sub={`Holiday push · ${push.start} – ${push.end}`} action={<IconButton icon={MoreHorizontal} label="More" size="xs" />} />

      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="num text-[34px] leading-none font-medium tracking-[-0.035em]">{k(actual)}</span>
            <span className="num text-[14px] text-fg-3">of {k(budget, 0)}</span>
          </div>
          <div className="mt-2 text-[13px] text-fg-3">
            <span className="num font-semibold text-fg">{k(actual - planned)}</span> ahead of plan · {((actual / planned - 1) * 100).toFixed(1)}%
          </div>
        </div>
        {/* time vs money */}
        <div className="flex w-[148px] shrink-0 flex-col gap-2 text-[11.5px]">
          <MiniBar label="Time" value={elapsed} color="var(--fg-3)" />
          <MiniBar label="Spend" value={actual / budget} color="var(--accent)" />
        </div>
      </div>

      <div
        className={cn('mt-6 grid flex-1 content-between gap-x-10 gap-y-1 @4xl/app:grid-cols-2 @7xl/app:grid-cols-1', FOCUS_RING)}
        role="group"
        aria-label={`${ariaLabel}. Use arrow keys to step through channels.`}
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
        {pacing.map((p, i) => {
          const ch = channelById[p.channel]
          const d = p.actual / p.planned - 1
          const state = d > 0.05 ? 'over' : d < -0.05 ? 'under' : 'on'
          const tone = state === 'over' ? 'var(--amber)' : state === 'under' ? 'var(--blue)' : 'var(--green)'
          return (
            <div
              key={p.channel}
              className={cn('grid grid-cols-[112px_minmax(0,1fr)_60px] items-center gap-3 py-1 transition-opacity', hover != null && hover !== i && 'opacity-50')}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
              onPointerDown={() => setHover(i)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] text-fg">
                  <span className="size-2 shrink-0 rounded-[3px]" style={{ background: ch.color }} />
                  <span className="truncate">{ch.name}</span>
                </div>
                <div className="num mt-0.5 pl-4 text-[11.5px] text-fg-3">
                  <span className="font-medium text-fg-2">{k(p.actual)}</span> / {k(p.budget, 0)}
                </div>
              </div>
              <div className="relative h-[10px]">
                <div className="hatch absolute inset-0 rounded-full bg-surface-3" />
                <div
                  className="anim-grow-x absolute inset-y-0 left-0 rounded-full"
                  style={{
                    width: `${(p.actual / p.budget) * 100}%`,
                    background: `linear-gradient(90deg, color-mix(in oklab, ${ch.color} 50%, transparent), ${ch.color})`,
                    animationDelay: `${i * 50}ms`,
                  }}
                />
                {/* pace tick */}
                <span
                  className="absolute -top-[5px] -bottom-[5px] w-[2px] -translate-x-1/2 rounded-full bg-fg ring-2 ring-surface"
                  style={{ left: `${(p.planned / p.budget) * 100}%` }}
                />
                {hover === i && (
                  <span
                    className="num absolute -top-[28px] -translate-x-1/2 rounded-md bg-invert px-1.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap text-invert-fg"
                    style={{ left: `${(p.planned / p.budget) * 100}%` }}
                  >
                    Plan {k(p.planned)}
                  </span>
                )}
              </div>
              <span
                className="num justify-self-end rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold"
                style={{ color: `color-mix(in oklab, ${tone} 85%, var(--fg))`, background: `color-mix(in oklab, ${tone} 12%, transparent)` }}
              >
                {d > 0 ? '+' : '−'}
                {Math.abs(d * 100).toFixed(1)}%
              </span>
            </div>
          )
        })}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'channel', label: 'Channel' },
          { key: 'budgetK', label: 'Budget', format: (v) => k(v as number, 0) },
          { key: 'plannedK', label: 'Planned to date', format: (v) => k(v as number) },
          { key: 'actualK', label: 'Actual', format: (v) => k(v as number) },
          { key: 'vsPlan', label: 'vs. plan (%)' },
        ]}
        rows={budgetPacingToRows()}
      />

      <div className="relative mt-5 overflow-hidden rounded-xl border border-border bg-surface-2 p-3.5">
        <div className="pointer-events-none absolute -top-8 -right-6 size-24 rounded-full bg-accent/20 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
            <Sparkles size={15} />
          </span>
          <div className="min-w-0 flex-1 text-[12.5px] leading-snug text-fg-2">
            Creators is <b className="font-semibold text-fg">$2.9K under plan</b>. Shift it to Paid search, running at 4.8× ROAS.
          </div>
          <Button size="xs" variant="primary" className="shrink-0">Shift</Button>
        </div>
      </div>
    </section>
  )
}

function MiniBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="grid grid-cols-[38px_1fr_34px] items-center gap-2">
      <span className="text-fg-3">{label}</span>
      <span className="relative h-[6px] overflow-hidden rounded-full bg-surface-3">
        <span className="anim-grow-x absolute inset-y-0 left-0 rounded-full" style={{ width: `${value * 100}%`, background: color }} />
      </span>
      <span className="num text-right font-semibold text-fg">{Math.round(value * 100)}%</span>
    </div>
  )
}
