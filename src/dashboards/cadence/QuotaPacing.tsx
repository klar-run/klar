import { useState, type KeyboardEvent } from 'react'
import { arcPath, polar, Sparkline } from '@/components/charts'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { Avatar } from '@/components/ui'
import { cn } from '@/lib/cn'
import { CLOSED, ELAPSED, QUOTA, reps, type Rep } from './data'

// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export const paceColor = (att: number) =>
  att >= ELAPSED ? 'var(--accent)' : att >= ELAPSED - 0.08 ? 'var(--amber)' : 'var(--red)'

const sorted = [...reps].sort((a, b) => b.closed / b.quota - a.closed / a.quota)

/** Flat rows (one per rep, best first; $M) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function quotaPacingToRows(data: Rep[] = reps) {
  return [...data]
    .sort((a, b) => b.closed / b.quota - a.closed / a.quota)
    .map((r, i) => ({ rank: i + 1, rep: r.name, role: r.role, closedM: r.closed, quotaM: r.quota, attainmentPct: Math.round((r.closed / r.quota) * 100), pacePct: Math.round(ELAPSED * 100) }))
}

/** mouse: hover; touch/pen: tap (sticky until the next tap). */
const pick = (on: () => void, off: () => void) => ({
  onPointerEnter: (e: { pointerType: string }) => e.pointerType === 'mouse' && on(),
  onPointerLeave: (e: { pointerType: string }) => e.pointerType === 'mouse' && off(),
  onPointerDown: on,
})

/**
 * Pacing dial: one 270° track per rep (best outermost). The radial needle
 * marks time elapsed in the quarter; arcs past it are ahead of pace.
 *
 * Hover or tap a track; focus + arrow keys step through reps, Escape clears.
 * Comfortable with up to ~10 reps (one ring each).
 */
export function PacingDial({
  size = 300,
  hover,
  onHover,
  ariaLabel = 'Quota pacing by rep',
}: {
  size?: number
  hover: string | null
  onHover: (n: string | null) => void
  ariaLabel?: string
}) {
  const c = size / 2
  const th = 7
  const gap = 4
  const start = Math.PI * 0.75
  const sweep = Math.PI * 1.5
  const ang = (v: number) => start + Math.min(1, v) * sweep
  const rOuter = c - 24
  const rInner = rOuter - (sorted.length - 1) * (th + gap)
  const [n0, n1] = [polar(c, c, rInner - 10, ang(ELAPSED)), polar(c, c, rOuter + 12, ang(ELAPSED))]
  const lab = polar(c, c, rOuter + 18, ang(ELAPSED))
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = sorted.findIndex((r) => r.name === hover)
    let next: number | null | undefined
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = at < 0 ? 0 : Math.min(sorted.length - 1, at + 1)
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = at < 0 ? sorted.length - 1 : Math.max(0, at - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = sorted.length - 1
    else if (e.key === 'Escape') {
      if (hover == null) return // let the page handle Escape
      e.stopPropagation()
      next = null
    }
    if (next === undefined) return
    e.preventDefault()
    onHover(next == null ? null : sorted[next].name)
  }
  const cur = sorted.find((r) => r.name === hover)
  return (
    <div
      role="figure"
      aria-label={`${ariaLabel}: team at ${Math.round((CLOSED / QUOTA) * 100)}% of quota with ${Math.round(ELAPSED * 100)}% of the quarter elapsed. Use arrow keys to read reps.`}
      tabIndex={0}
      className={cn('relative', FOCUS_RING)}
      style={{ width: size, height: size, touchAction: 'pan-y' }}
      onKeyDown={onKey}
      onBlur={() => onHover(null)}
    >
      <span className="sr-only" aria-live="polite">
        {cur ? `${cur.name}: ${Math.round((cur.closed / cur.quota) * 100)}% of $${cur.quota.toFixed(1)}M quota.` : ''}
      </span>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'rep', label: 'Rep' },
          { key: 'closedM', label: 'Closed', align: 'right', format: (v) => `$${Math.round((v as number) * 1000)}K` },
          { key: 'quotaM', label: 'Quota', align: 'right', format: (v) => `$${(v as number).toFixed(1)}M` },
          { key: 'attainmentPct', label: 'Attainment', align: 'right', format: (v) => `${v}%` },
        ]}
        rows={quotaPacingToRows()}
      />
      <svg width={size} height={size} className="overflow-visible">
        {/* elapsed sector wash */}
        <path
          d={`M${c},${c} L${polar(c, c, rOuter + 8, start).join(',')} A${rOuter + 8},${rOuter + 8} 0 ${ELAPSED * sweep > Math.PI ? 1 : 0} 1 ${polar(c, c, rOuter + 8, ang(ELAPSED)).join(',')}Z`}
          fill="color-mix(in oklab, var(--fg) 2.5%, transparent)"
        />
        {sorted.map((r, i) => {
          const rad = rOuter - i * (th + gap)
          const att = r.closed / r.quota
          const col = paceColor(att)
          const on = hover === r.name
          const dim = hover != null && !on
          const [ex, ey] = polar(c, c, rad, ang(att))
          return (
            <g key={r.name} style={{ opacity: dim ? 0.3 : 1, transition: 'opacity .2s' }} {...pick(() => onHover(r.name), () => onHover(null))}>
              <path d={arcPath(c, c, rad, start, start + sweep)} fill="none" stroke="var(--surface-3)" strokeWidth={th} strokeLinecap="round" />
              <path
                d={arcPath(c, c, rad, start, ang(att))}
                fill="none"
                stroke={col}
                strokeWidth={th}
                strokeLinecap="round"
                className="anim-fade"
                style={{ animationDelay: `${i * 80}ms` }}
              />
              <circle cx={ex} cy={ey} r={2.2} fill="var(--surface)" />
            </g>
          )
        })}
        {/* pace needle */}
        <line x1={n0[0]} y1={n0[1]} x2={n1[0]} y2={n1[1]} stroke="var(--fg)" strokeWidth={1.75} strokeLinecap="round" />
        <circle cx={n1[0]} cy={n1[1]} r={3} fill="var(--fg)" />
        <text x={lab[0] + 4} y={lab[1] - 2} className="num fill-fg-2 text-[10.5px] font-medium">
          Day 58
        </text>
        {/* Centre readout for exported SVG/PNG only (HTML shows on screen). */}
        <g className="hidden" aria-hidden>
          <text x={c} y={c - 2} textAnchor="middle" fontSize={34} fontWeight={500} fill="var(--fg)">
            {Math.round((CLOSED / QUOTA) * 100)}%
          </text>
          <text x={c} y={c + 18} textAnchor="middle" fontSize={11.5} fill="var(--fg-3)">
            ${CLOSED.toFixed(1)}M of ${QUOTA.toFixed(1)}M
          </text>
          <text x={c} y={c + 40} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--green)">
            +9 pts vs. pace
          </text>
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="num text-[34px] leading-none font-medium tracking-[-0.04em]">{Math.round((CLOSED / QUOTA) * 100)}%</div>
          <div className="mt-1 text-[11.5px] text-fg-3">
            ${CLOSED.toFixed(1)}M of ${QUOTA.toFixed(1)}M
          </div>
          <div className="num mt-2 inline-flex h-5 items-center rounded-full bg-green/12 px-2 text-[11px] font-semibold text-green">+9 pts vs. pace</div>
        </div>
      </div>
    </div>
  )
}

export function QuotaPacing() {
  const [hover, setHover] = useState<string | null>(null)
  return (
    <div className="grid items-center gap-6 @4xl/cc:grid-cols-[300px_1fr]">
      <div className="flex justify-center">
        <PacingDial hover={hover} onHover={setHover} />
      </div>
      <div className="min-w-0">
        <div className="grid grid-cols-[22px_minmax(150px,1.3fr)_64px_minmax(120px,1.4fr)_72px] items-center gap-x-4 border-b border-border pb-2 text-[11.5px] font-medium text-fg-3">
          <span>#</span>
          <span>Rep</span>
          <span className="text-right">Closed</span>
          <span>Attainment vs. pace</span>
          <span className="text-right">Weekly</span>
        </div>
        {sorted.map((r, i) => (
          <Row key={r.name} r={r} i={i} on={hover === r.name} dim={hover != null && hover !== r.name} onHover={setHover} />
        ))}
      </div>
    </div>
  )
}

function Row({ r, i, on, dim, onHover }: { r: Rep; i: number; on: boolean; dim: boolean; onHover: (n: string | null) => void }) {
  const att = r.closed / r.quota
  const col = paceColor(att)
  return (
    <div
      className={cn(
        'grid grid-cols-[22px_minmax(150px,1.3fr)_64px_minmax(120px,1.4fr)_72px] items-center gap-x-4 border-b border-border py-2.5 transition-[opacity,background] last:border-b-0',
        on && 'bg-surface-2',
        dim && 'opacity-50',
      )}
      {...pick(() => onHover(r.name), () => onHover(null))}
    >
      <span className="num text-[12px] font-medium text-fg-3">{i + 1}</span>
      <div className="flex min-w-0 items-center gap-2.5">
        <Avatar name={r.name} size={30} variant={r.photo ? 'photo' : 'initials'} />
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-medium">{r.name}</div>
          <div className="truncate text-[11.5px] text-fg-3">{r.role}</div>
        </div>
      </div>
      <div className="text-right">
        <div className="num text-[13.5px] font-semibold">${Math.round(r.closed * 1000)}K</div>
        <div className="num text-[11px] text-fg-3">of ${r.quota.toFixed(1)}M</div>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="relative h-2 flex-1 rounded-full bg-surface-3">
          <div className="anim-grow-x absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, att * 100)}%`, background: col }} />
          <span className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-fg" style={{ left: `${ELAPSED * 100}%` }} />
        </div>
        <span className="num w-9 text-right text-[12.5px] font-semibold" style={{ color: att >= ELAPSED ? 'var(--fg)' : col }}>
          {Math.round(att * 100)}%
        </span>
      </div>
      <div className="flex justify-end">
        <Sparkline values={r.weekly} width={68} height={22} color={col} area strokeWidth={1.5} />
      </div>
    </div>
  )
}
