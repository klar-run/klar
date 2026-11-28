import { useId, useState } from 'react'
import { AlarmClock, Car, Flame, House, Tv, Waves, Wifi, type LucideIcon } from 'lucide-react'
import { Badge, Button, Card, CardHeader, Segmented } from '@/components/ui'
import { niceMax } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { goals, months, type GoalId } from './data'

const NOW = 5

/* ------------------------------------------------------------------ */
/*  Savings goal projection: actual line, dashed forecast with a      */
/*  widening confidence band, and a flag where the target is reached. */
/* ------------------------------------------------------------------ */

export function SavingsProjection() {
  const [id, setId] = useState<GoalId>('emergency')
  const g = goals[id]
  return (
    <Card className="flex flex-col p-6">
      <CardHeader
        title="Savings goal projection"
        subtitle={
          <>
            At <span className="num font-medium text-fg-2">${g.monthly}/mo</span> you reach{' '}
            <span className="num font-medium text-fg-2">${g.target.toLocaleString()}</span> by {g.targetLabel}
          </>
        }
        action={
          <Segmented
            size="xs"
            value={id}
            onChange={(v) => setId(v as GoalId)}
            items={[
              { id: 'emergency', label: 'Emergency' },
              { id: 'lisbon', label: 'Lisbon' },
              { id: 'laptop', label: 'Laptop' },
            ]}
          />
        }
      />
      <div className="mt-5 flex items-end gap-6">
        <div>
          <div className="num text-[30px] leading-none font-medium tracking-[-0.04em]">${g.actual[NOW].toLocaleString()}</div>
          <div className="mt-1.5 text-[12.5px] text-fg-3">saved of ${g.target.toLocaleString()}</div>
        </div>
        <div className="mb-0.5">
          <Badge tone="green" dot>
            {Math.round((g.actual[NOW] / g.target) * 100)}% funded
          </Badge>
        </div>
        <div className="ml-auto flex items-center gap-4 text-[12px] text-fg-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full" style={{ background: g.color }} /> Saved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed" style={{ borderColor: g.color }} /> Forecast
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm" style={{ background: `color-mix(in oklab, ${g.color} 14%, transparent)` }} /> Range
          </span>
        </div>
      </div>
      <ProjectionChart key={id} id={id} className="mt-4 flex-1" />
    </Card>
  )
}

/** Monthly rows for one savings goal: saved so far, then forecast with its low/high range. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function savingsProjectionToRows(id: GoalId = 'emergency') {
  const g = goals[id]
  return months.map((m, i) => {
    const year = i >= 7 ? 2027 : 2026
    if (i <= NOW) return { month: `${m} ${year}`, kind: 'saved', value: g.actual[i], low: null, high: null }
    const v = g.actual[NOW] + g.monthly * (i - NOW)
    const s = g.monthly * 0.35 * Math.pow(i - NOW, 1.15)
    return { month: `${m} ${year}`, kind: 'forecast', value: Math.round(v), low: Math.round(Math.max(0, v - s)), high: Math.round(v + s) }
  })
}

/**
 * Saved-to-date line, dashed forecast with a widening range, and a flag where
 * the target is reached. Hover, drag, tap or use the arrow keys to read a month.
 * Comfortable up to ~60 months.
 */
function ProjectionChart({ id, className, ariaLabel }: { id: GoalId; className?: string; ariaLabel?: string }) {
  const gid = useId().replace(/:/g, '')
  const g = goals[id]
  const [ref, { width, height }] = useMeasure()
  const n0 = months.length
  const nav = useChartHover(n0)
  const H = Math.max(230, height)
  const padL = 44
  const padR = 16
  const padT = 26
  const padB = 26
  const n = months.length
  const forecast = months.map((_, i) => (i < NOW ? null : g.actual[NOW] + g.monthly * (i - NOW)))
  const spreadAt = (i: number) => g.monthly * 0.35 * Math.pow(Math.max(0, i - NOW), 1.15)
  const top = Math.max(g.target * 1.12, ...forecast.map((v, i) => (v ?? 0) + spreadAt(i)))
  const step = niceMax(top / 4)
  const max = Math.ceil(top / step) * step
  const iw = Math.max(0, width - padL - padR)
  const ih = H - padT - padB
  const X = (i: number) => padL + (i / (n - 1)) * iw
  const Y = (v: number) => padT + ih - (v / max) * ih

  const actualPts = g.actual.map((v, i) => [X(i), Y(v)] as const)
  const actualD = actualPts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ')
  const fIdx = months.map((_, i) => i).filter((i) => i >= NOW)
  const fD = fIdx.map((i, k) => `${k ? 'L' : 'M'}${X(i)},${Y(forecast[i]!)}`).join(' ')
  const bandD =
    fIdx.map((i, k) => `${k ? 'L' : 'M'}${X(i)},${Y(forecast[i]! + spreadAt(i))}`).join(' ') +
    ' ' +
    [...fIdx].reverse().map((i) => `L${X(i)},${Y(Math.max(0, forecast[i]! - spreadAt(i)))}`).join(' ') +
    'Z'
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, k) => k * step)
  const tx = X(g.targetIndex)
  const ty = Y(g.target)

  const p = nav.point
  const inPlot = p && iw > 0 && p.x >= padL && p.x <= padL + iw && p.y >= padT && p.y <= padT + ih
  const hover = inPlot ? Math.max(0, Math.min(n - 1, Math.round(((p.x - padL) / iw) * (n - 1)))) : p ? null : (nav.key?.i ?? null)
  const hv = hover != null ? (hover <= NOW ? g.actual[hover] : forecast[hover]!) : null
  const label = ariaLabel ?? `${g.label} savings projection`
  const rows = savingsProjectionToRows(id)

  return (
    <div
      ref={ref}
      {...nav.bind}
      onKeyDown={(e) => {
        // Escape clears the readout; with nothing to clear it falls through to the page.
        if (e.key === 'Escape') {
          if (!nav.key && !nav.point) return
          e.stopPropagation()
        }
        nav.bind.onKeyDown(e)
      }}
      role="img"
      aria-label={`${label}. Target $${g.target.toLocaleString()} by ${g.targetLabel}. Use arrow keys to read each month.`}
      className={cn('relative w-full', FOCUS_RING, className)}
      style={{ ...nav.bind.style, minHeight: 230 }}
    >
      {width > 0 && (
        <svg width={width} height={H} className="overflow-visible">
          <defs>
            <linearGradient id={`${gid}-a`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={g.color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={g.color} stopOpacity={0} />
            </linearGradient>
          </defs>
          {ticks.map((t, k) => (
            <g key={k}>
              <line x1={padL} x2={width - padR} y1={Y(t)} y2={Y(t)} stroke="var(--border)" strokeDasharray={k ? '3 4' : undefined} />
              <text x={padL - 10} y={Y(t) + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {t >= 1000 ? `$${(t / 1000).toFixed(t % 1000 ? 1 : 0)}K` : `$${t}`}
              </text>
            </g>
          ))}
          {/* future zone */}
          <rect x={X(NOW)} y={padT} width={X(n - 1) - X(NOW)} height={ih} className="hatch" fill="var(--surface-2)" opacity={0.5} />
          <path d={bandD} fill={g.color} opacity={0.12} />
          <path d={`${actualD} L${X(NOW)},${Y(0)} L${X(0)},${Y(0)}Z`} fill={`url(#${gid}-a)`} />
          <path d={fD} fill="none" stroke={g.color} strokeWidth={2} strokeDasharray="5 5" strokeLinecap="round" opacity={0.85} />
          <path d={actualD} fill="none" stroke={g.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
          {/* target */}
          <line x1={padL} x2={width - padR} y1={ty} y2={ty} stroke="var(--fg-3)" strokeDasharray="1 4" strokeLinecap="round" strokeWidth={1.5} />
          <line x1={tx} x2={tx} y1={ty} y2={padT + ih} stroke={g.color} strokeOpacity={0.4} strokeDasharray="2 3" />
          <g transform={`translate(${tx},${ty})`}>
            <circle r={9} fill={g.color} opacity={0.18} />
            <circle r={4.5} fill="var(--surface)" stroke={g.color} strokeWidth={2.2} />
            <path d="M0,-6 L0,-24" stroke="var(--fg)" strokeWidth={1.5} />
            <path d="M0,-24 L13,-20 L0,-16Z" fill={g.color} />
          </g>
          {/* now marker */}
          <line x1={X(NOW)} x2={X(NOW)} y1={padT - 6} y2={padT + ih} stroke="var(--fg-3)" strokeWidth={1} />
          <g transform={`translate(${X(NOW)},${padT - 12})`}>
            <rect x={-18} y={-9} width={36} height={18} rx={9} fill="var(--invert)" />
            <text y={4} textAnchor="middle" className="fill-invert-fg text-[10.5px] font-semibold">
              Now
            </text>
          </g>
          <circle cx={X(NOW)} cy={Y(g.actual[NOW])} r={5} fill={g.color} stroke="var(--surface)" strokeWidth={2.5} />
          {months.map((m, i) => (
            <text key={i} x={X(i)} y={H - 6} textAnchor="middle" className={cn('text-[11px]', i === NOW ? 'fill-fg font-semibold' : 'fill-fg-3')}>
              {m}
            </text>
          ))}
          {hover != null && hv != null && (
            <g>
              <line x1={X(hover)} x2={X(hover)} y1={padT} y2={padT + ih} stroke="var(--fg-4)" />
              <circle cx={X(hover)} cy={Y(hv)} r={4.5} fill="var(--surface)" stroke={g.color} strokeWidth={2} />
            </g>
          )}
          {/* Target note for exported images (on screen it's the HTML label below). */}
          <text className="hidden num text-[10.5px] font-semibold" x={padL + 14} y={ty - 11} fill="var(--fg-2)">
            Target ${g.target.toLocaleString()} · {g.targetLabel}
          </text>
        </svg>
      )}
      {width > 0 && (
        <span
          className="num pointer-events-none absolute rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap text-fg-2 shadow-btn"
          style={{ left: padL + 8, top: ty - 24 }}
        >
          Target ${g.target.toLocaleString()} · {g.targetLabel}
        </span>
      )}
      {hover != null && hv != null && (
        <div
          className="pointer-events-none absolute z-30 rounded-xl border border-border bg-surface px-3 py-2 shadow-pop"
          style={{ left: X(hover), top: Y(hv), transform: `translate(${X(hover) > width - 170 ? 'calc(-100% - 12px)' : '12px'}, -50%)` }}
        >
          <div className="text-[11px] font-medium text-fg-3">
            {months[hover]} {hover >= 7 ? '2027' : '2026'} · {hover <= NOW ? 'saved' : 'forecast'}
          </div>
          <div className="num mt-0.5 text-[15px] font-semibold">${Math.round(hv).toLocaleString()}</div>
          {hover > NOW && <div className="num text-[11px] text-fg-3">±${Math.round(spreadAt(hover)).toLocaleString()} range</div>}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {hover != null && hv != null ? `${months[hover]} ${hover >= 7 ? '2027' : '2026'}: ${hover <= NOW ? 'saved' : 'forecast'} $${Math.round(hv).toLocaleString()}` : ''}
      </span>
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'month', label: 'Month' },
          { key: 'kind', label: 'Type', align: 'left' },
          { key: 'value', label: 'Amount', format: (v) => `$${(v as number).toLocaleString()}` },
          { key: 'low', label: 'Range low', format: (v) => (v == null ? '' : `$${(v as number).toLocaleString()}`) },
          { key: 'high', label: 'Range high', format: (v) => (v == null ? '' : `$${(v as number).toLocaleString()}`) },
        ]}
        rows={rows}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Upcoming bills                                                    */
/* ------------------------------------------------------------------ */

const bills: { m: string; d: number; name: string; icon: LucideIcon; amount: number; when: string; tone: 'red' | 'amber' | 'neutral'; auto?: boolean }[] = [
  { m: 'Nov', d: 20, name: 'Electric & gas', icon: Flame, amount: 142.6, when: '7 days late', tone: 'red' },
  { m: 'Nov', d: 30, name: "Kids' swim lessons", icon: Waves, amount: 96, when: 'In 3 days', tone: 'amber' },
  { m: 'Dec', d: 1, name: 'Mortgage', icon: House, amount: 1840, when: 'In 4 days', tone: 'neutral', auto: true },
  { m: 'Dec', d: 5, name: 'Phone & fibre', icon: Wifi, amount: 89, when: 'In 8 days', tone: 'neutral', auto: true },
  { m: 'Dec', d: 12, name: 'Streaming bundle', icon: Tv, amount: 24, when: 'In 15 days', tone: 'neutral', auto: true },
  { m: 'Dec', d: 15, name: 'Car insurance', icon: Car, amount: 118, when: 'In 18 days', tone: 'neutral', auto: true },
]

export function UpcomingBills() {
  const total = bills.reduce((a, b) => a + b.amount, 0)
  return (
    <Card className="flex flex-col p-6">
      <CardHeader
        title="Upcoming bills"
        subtitle="Next 3 weeks · 4 on autopay"
        action={
          <span className="num text-[15px] font-semibold tracking-tight">
            ${total.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        }
      />
      <div className="mt-4 flex flex-col">
        {bills.map((b) => (
          <div key={b.name} className="group flex items-center gap-3 border-t border-border py-2.5 first:border-t-0">
            <span
              className={cn(
                'flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-[10px] border leading-none',
                b.tone === 'red' ? 'border-[color-mix(in_oklab,var(--red)_35%,transparent)] bg-[color-mix(in_oklab,var(--red)_8%,transparent)]' : 'border-border bg-surface-2',
              )}
            >
              <span className={cn('text-[9.5px] font-semibold uppercase', b.tone === 'red' ? 'text-red' : 'text-fg-3')}>{b.m}</span>
              <span className="num mt-0.5 text-[15px] font-semibold">{b.d}</span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[13.5px] font-medium">
                <b.icon size={13} className="shrink-0 text-fg-3" />
                <span className="truncate">{b.name}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px]" style={{ color: b.tone === 'red' ? 'var(--red)' : b.tone === 'amber' ? 'var(--amber)' : 'var(--fg-3)' }}>
                {b.tone !== 'neutral' && <AlarmClock size={11} />}
                {b.when}
                {b.auto && <span className="text-fg-4">· Autopay</span>}
              </div>
            </div>
            {b.tone === 'red' ? (
              <Button size="xs" variant="accent">
                Pay ${b.amount.toFixed(2)}
              </Button>
            ) : (
              <span className="num text-[13.5px] font-semibold">${b.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
            )}
          </div>
        ))}
      </div>
    </Card>
  )
}
