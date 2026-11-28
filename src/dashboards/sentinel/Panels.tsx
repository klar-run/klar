import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ArrowUpRight, GitCommitHorizontal, MessageSquareText, MoreHorizontal, RotateCcw, Siren, Users } from 'lucide-react'
import { Gauge, smoothPath, Sparkline } from '@/components/charts'
import { Avatar, AvatarStack, Badge, Button, Card, CardHeader, IconButton, SelectButton } from '@/components/ui'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { budget, budgetRemaining, burn, deploys, errSpark, incidentUpdates, internalServices, p99Spark, rpsSpark, uptimeDays, type Health } from './data'

/* ------------------------------------------------------------------ */
/*  KPI strip                                                         */
/* ------------------------------------------------------------------ */

function Fill({ children, height }: { children: (w: number) => ReactNode; height: number }) {
  const [ref, { width }] = useMeasure()
  return (
    <div ref={ref} className="w-full" style={{ height }}>
      {width > 0 && children(width)}
    </div>
  )
}

function Kpi({ label, value, unit, foot, children, alert }: { label: string; value: string; unit?: string; foot: ReactNode; children: ReactNode; alert?: boolean }) {
  return (
    <div className={cn('relative flex min-w-0 flex-col bg-surface p-[18px] transition-colors hover:bg-surface-2', alert && 'bg-[color-mix(in_oklab,var(--red)_6%,var(--surface))]')}>
      <div className="flex items-center justify-between text-[13px] text-fg-2">
        <span className="truncate">{label}</span>
        <ArrowUpRight size={14} className="text-fg-4" />
      </div>
      <div className="mt-3 flex items-baseline gap-1">
        <span className={cn('num text-[32px] leading-none font-medium tracking-[-0.035em]', alert ? 'text-red' : 'text-fg')}>{value}</span>
        {unit && <span className="text-[13px] text-fg-3">{unit}</span>}
      </div>
      <div className="mt-2 text-[12px] text-fg-3">{foot}</div>
      <div className="mt-auto pt-4">{children}</div>
    </div>
  )
}

export function KpiStrip() {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-card @6xl/app:grid-cols-5">
      <Kpi label="Requests / s" value="18.4K" foot={<><span className="num font-medium text-accent">+6.2%</span> vs same hour last week</>}>
        <Fill height={36}>{(w) => <Sparkline values={rpsSpark} width={w} height={36} area color="var(--accent)" />}</Fill>
      </Kpi>
      <Kpi label="Error rate" value="0.12" unit="%" foot={<>budget 0.05% · <span className="font-medium text-amber">2.4× normal</span></>}>
        <div className="flex h-9 items-end gap-[2px]">
          {errSpark.map((v, i) => (
            <span key={i} className="anim-grow-y flex-1 rounded-[2px]" style={{ height: `${(v / 0.5) * 100}%`, background: v > 0.3 ? 'var(--red)' : 'var(--fg-4)', opacity: v > 0.3 ? 1 : 0.6, animationDelay: `${i * 12}ms` }} />
          ))}
        </div>
      </Kpi>
      <Kpi label="p99 latency" value="412" unit="ms" foot={<>p50 <span className="num font-medium text-fg-2">48 ms</span> · SLO 800 ms</>}>
        <Fill height={36}>
          {(w) => (
            <div className="relative">
              <Sparkline values={p99Spark} width={w} height={36} color="var(--amber)" />
            </div>
          )}
        </Fill>
      </Kpi>
      <Kpi label="Availability · 30d" value="99.982" unit="%" foot={<>SLO 99.95% · <span className="num font-medium text-fg-2">7.8 min</span> down</>}>
        <div className="flex h-9 items-end gap-[2px]">
          {Array.from({ length: 30 }, (_, i) => {
            const bad = i === 29 ? 'warn' : i === 11 ? 'warn' : i === 19 ? 'warn' : 'ok'
            return <span key={i} className="flex-1 rounded-[2px]" style={{ height: bad === 'ok' ? '100%' : '62%', background: bad === 'ok' ? 'var(--accent)' : 'var(--amber)', opacity: bad === 'ok' ? 0.75 : 1 }} />
          })}
        </div>
      </Kpi>
      <Kpi label="Active incidents" value="1" alert foot={<><span className="font-medium text-red">SEV-2</span> · card-auth · open 48 min</>}>
        <div className="relative h-9">
          <div className="absolute inset-x-0 top-[15px] h-[6px] overflow-hidden rounded-full bg-surface-3">
            <div className="hatch absolute inset-y-0 left-0 w-[66%] bg-red/25" />
            <div className="absolute inset-y-0 left-[66%] right-0 bg-teal/40" />
          </div>
          {[0, 0.19, 0.48, 0.83].map((t, i) => (
            <span key={i} className="absolute top-[12px] size-3 -translate-x-1/2 rounded-full border-2 border-surface" style={{ left: `${t * 100}%`, background: ['var(--red)', 'var(--orange)', 'var(--amber)', 'var(--teal)'][i] }} />
          ))}
          <span className="num absolute bottom-[-2px] left-0 text-[10.5px] text-fg-3">13:42</span>
          <span className="num absolute right-0 bottom-[-2px] text-[10.5px] text-fg-3">now</span>
        </div>
      </Kpi>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Error budget                                                      */
/* ------------------------------------------------------------------ */

export function ErrorBudget() {
  const left = budget.allowedMin - budget.usedMin
  return (
    <Card className="flex flex-col p-6">
      <CardHeader title="Error budget" subtitle="Availability SLO 99.95% · rolling 30 days" action={<SelectButton>All services</SelectButton>} />
      <div className="mt-5 flex justify-center">
        <Gauge value={budgetRemaining} size={236} ticks={54} colors={['var(--red)', 'var(--amber)', 'var(--accent)', 'var(--accent)', 'var(--accent)', 'var(--accent)', 'var(--accent)', 'var(--accent)']}>
          <span className="num text-[40px] leading-none font-medium tracking-[-0.04em]">{Math.round(budgetRemaining * 100)}%</span>
          <span className="mt-1 text-[12.5px] text-fg-3">budget remaining</span>
        </Gauge>
      </div>
      <div className="mt-5 grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-surface-2 py-3 text-center">
        <Stat label="Left" value={`${left.toFixed(1)} min`} />
        <Stat label="Burned" value={`${budget.usedMin} min`} />
        <Stat label="Exhausts in" value="4.7 d" tone="var(--amber)" />
      </div>
      <div className="mt-6 flex items-center justify-between">
        <span className="text-[13px] font-medium">Burn rate · 24h</span>
        <span className="num flex items-center gap-1.5 rounded-md bg-red/12 px-1.5 py-0.5 text-[11.5px] font-semibold text-red">
          <Siren size={12} /> 4.1× now
        </span>
      </div>
      <BurnChart />
    </Card>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[11px] text-fg-3">{label}</div>
      <div className="num mt-0.5 text-[15px] font-semibold" style={{ color: tone }}>
        {value}
      </div>
    </div>
  )
}

/** Hourly burn-rate rows (oldest first) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function burnChartToRows(values: number[] = burn): Record<string, unknown>[] {
  return values.map((v, i) => ({ hoursAgo: values.length - 1 - i, burnRate: +v.toFixed(2) }))
}

/** 24 h error-budget burn rate against the 1× and 6× (page) thresholds. Comfortable up to a few hundred points. */
function BurnChart() {
  const [ref, { width: W }] = useMeasure()
  const gid = useId().replace(/:/g, '')
  const H = 150
  const padL = 26
  const top = 8
  const bottom = H - 18
  const max = 8
  const y = (v: number) => bottom - (Math.min(v, max) / max) * (bottom - top)
  const x = (i: number) => padL + (i / (burn.length - 1)) * (W - padL - 2)
  const pts = burn.map((v, i) => [x(i), y(v)] as [number, number])
  return (
    <div ref={ref} role="img" aria-label={`Error budget burn rate, last 24 hours. Now ${burn[burn.length - 1].toFixed(1)}×, peak ${Math.max(...burn).toFixed(1)}×; page threshold 6×.`} className="mt-2 w-full" style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} className="overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${gid}-s`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(8)} y2={y(0)}>
              <stop offset={0} stopColor="var(--red)" />
              <stop offset={(y(6) - y(8)) / (y(0) - y(8))} stopColor="var(--red)" />
              <stop offset={(y(2.5) - y(8)) / (y(0) - y(8))} stopColor="var(--amber)" />
              <stop offset={(y(1) - y(8)) / (y(0) - y(8))} stopColor="var(--accent)" />
              <stop offset={1} stopColor="var(--accent)" />
            </linearGradient>
            <linearGradient id={`${gid}-a`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity={0.22} />
              <stop offset="1" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <rect x={padL} y={y(8)} width={W - padL} height={y(6) - y(8)} className="hatch" fill="color-mix(in oklab, var(--red) 8%, transparent)" />
          {[
            { v: 6, label: '6×', c: 'var(--red)', note: 'page' },
            { v: 1, label: '1×', c: 'var(--fg-3)', note: 'sustainable' },
          ].map((t) => (
            <g key={t.v}>
              <line x1={padL} x2={W} y1={y(t.v)} y2={y(t.v)} stroke={t.c} strokeDasharray="4 4" strokeOpacity={0.8} />
              <text x={padL - 6} y={y(t.v) + 4} textAnchor="end" className="num text-[10.5px] font-medium" fill={t.c}>
                {t.label}
              </text>
              <text x={padL + 6} y={y(t.v) - 5} className="text-[10px]" fill={t.c}>
                {t.note}
              </text>
            </g>
          ))}
          <path d={`${smoothPath(pts)}L${x(burn.length - 1)},${bottom}L${padL},${bottom}Z`} fill={`url(#${gid}-a)`} />
          <path d={smoothPath(pts)} fill="none" stroke={`url(#${gid}-s)`} strokeWidth={2} strokeLinejoin="round" />
          <circle cx={x(46)} cy={y(burn[46])} r={4} fill="var(--red)" stroke="var(--surface)" strokeWidth={2} />
          <line x1={padL} x2={W} y1={bottom} y2={bottom} stroke="var(--border)" />
          {['24h ago', '12h', 'now'].map((l, i) => (
            <text key={l} x={i === 0 ? padL : i === 1 ? (padL + W) / 2 : W} y={H - 3} textAnchor={i === 0 ? 'start' : i === 1 ? 'middle' : 'end'} className="num fill-fg-3 text-[10.5px]">
              {l}
            </text>
          ))}
        </svg>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  90-day uptime                                                     */
/* ------------------------------------------------------------------ */

const stripColor: Record<Health, string> = { ok: 'var(--accent)', warn: 'var(--amber)', down: 'var(--red)' }

const dayLabel = (d: number) => (89 - d === 0 ? 'Today' : `${89 - d}d ago`)
const dayValue = (h: Health) => (h === 'ok' ? '100%' : h === 'warn' ? '99.6% · degraded' : '97.9% · outage')

/** One row per service: 90-day uptime plus degraded / outage day counts. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function uptimeBoardToRows(): Record<string, unknown>[] {
  return internalServices.map((s) => {
    const days = uptimeDays(s.id)
    return { service: s.name, uptimePct: s.uptime, degradedDays: days.filter((d) => d === 'warn').length, outageDays: days.filter((d) => d === 'down').length }
  })
}

/**
 * 90-day availability strips, one per service. Hover, tap or arrow keys
 * (←→ day, ↑↓ service). Comfortable up to ~20 services × 90 days.
 */
export function UptimeBoard() {
  const [hover, setHover] = useState<{ s: string; d: number } | null>(null)
  const ids = internalServices.map((s) => s.id)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const r = hover ? ids.indexOf(hover.s) : -1
    let next: { s: string; d: number } | null | undefined
    if (e.key === 'Escape' && hover) e.stopPropagation()
    if (e.key === 'Escape') next = null
    else if (!hover && /^Arrow|^Home$|^End$/.test(e.key)) next = { s: ids[0], d: 89 }
    else if (!hover) return
    else if (e.key === 'ArrowRight') next = { ...hover, d: Math.min(89, hover.d + 1) }
    else if (e.key === 'ArrowLeft') next = { ...hover, d: Math.max(0, hover.d - 1) }
    else if (e.key === 'ArrowDown') next = { ...hover, s: ids[Math.min(ids.length - 1, r + 1)] }
    else if (e.key === 'ArrowUp') next = { ...hover, s: ids[Math.max(0, r - 1)] }
    else if (e.key === 'Home') next = { ...hover, d: 0 }
    else if (e.key === 'End') next = { ...hover, d: 89 }
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }
  return (
    <Card className="p-6">
      <CardHeader
        title="90-day uptime"
        subtitle="Daily availability per service · production"
        action={
          <div className="flex items-center gap-3 text-[11.5px] text-fg-3">
            {(['ok', 'warn', 'down'] as Health[]).map((h) => (
              <span key={h} className="flex items-center gap-1.5">
                <span className="h-2.5 w-1 rounded-full" style={{ background: stripColor[h] }} />
                {h === 'ok' ? 'Operational' : h === 'warn' ? 'Degraded' : 'Outage'}
              </span>
            ))}
          </div>
        }
      />
      <div
        role="figure"
        aria-label="90-day uptime per service. Use arrow keys to read each day."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setHover(null)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        className={cn('relative mt-5 flex flex-col', FOCUS_RING)}
        style={{ touchAction: 'pan-y' }}
      >
        {internalServices.map((s) => {
          const days = uptimeDays(s.id)
          return (
            <div key={s.id} className="grid grid-cols-[132px_minmax(0,1fr)_64px] items-center gap-4 border-t border-border py-2.5 first:border-t-0">
              <span className="flex items-center gap-2 truncate text-[13px] font-medium">
                <span className="size-2 shrink-0 rounded-full" style={{ background: stripColor[s.health] }} />
                {s.name}
              </span>
              <div className="relative flex h-6 items-stretch gap-[2px]">
                {days.map((d, i) => (
                  <span
                    key={i}
                    onPointerEnter={(e: PointerEvent) => e.pointerType === 'mouse' && setHover({ s: s.id, d: i })}
                    onPointerDown={() => setHover({ s: s.id, d: i })}
                    className="flex-1 rounded-[2px] transition-transform hover:scale-y-110"
                    style={{ background: stripColor[d], opacity: d === 'ok' ? (hover?.s === s.id && hover.d === i ? 1 : 0.7) : 1 }}
                  />
                ))}
                {hover?.s === s.id && (
                  <span
                    className="pointer-events-none absolute -top-8 z-20 -translate-x-1/2 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] whitespace-nowrap shadow-pop"
                    style={{ left: `${((hover.d + 0.5) / 90) * 100}%` }}
                  >
                    <span className="text-fg-3">{dayLabel(hover.d)}</span> <span className="font-semibold">{dayValue(days[hover.d])}</span>
                  </span>
                )}
              </div>
              <span className={cn('num text-right text-[13px] font-semibold', s.uptime < 99.95 ? 'text-amber' : 'text-fg')}>{s.uptime.toFixed(3)}%</span>
            </div>
          )
        })}
        <ChartDataTable
          caption="90-day uptime per service"
          columns={[
            { key: 'service', label: 'Service' },
            { key: 'uptimePct', label: 'Uptime', format: (v) => `${(v as number).toFixed(3)}%` },
            { key: 'degradedDays', label: 'Degraded days' },
            { key: 'outageDays', label: 'Outage days' },
          ]}
          rows={uptimeBoardToRows()}
        />
      </div>
      <div className="mt-1 grid grid-cols-[132px_minmax(0,1fr)_64px] gap-4 text-[11px] text-fg-3">
        <span />
        <span className="flex justify-between">
          <span>90 days ago</span>
          <span>Today</span>
        </span>
        <span />
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Active incident                                                   */
/* ------------------------------------------------------------------ */

export function IncidentCard() {
  return (
    <Card className="relative flex flex-col overflow-hidden p-0" padded={false}>
      <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-red/15 blur-3xl" />
      <div className="relative border-b border-border p-6 pb-5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-red px-2 text-[11.5px] font-semibold text-white">
              <span className="size-1.5 rounded-full bg-white" style={{ animation: 'pulse-dot 1.6s ease-in-out infinite', color: '#fff' }} />
              SEV-2
            </span>
            <Badge tone="teal" dot>Monitoring</Badge>
          </span>
          <IconButton icon={MoreHorizontal} label="Incident actions" size="xs" />
        </div>
        <h3 className="mt-3 text-[17px] leading-snug font-semibold tracking-[-0.015em]">Elevated card-auth latency in eu-west-1</h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-fg-3">
          <span className="num">INC-2291</span>
          <span>Started 13:42 UTC · 48 min</span>
          <span className="flex items-center gap-1.5">
            <Users size={13} /> <AvatarStack names={['Hana Sato', 'Mateo Ruiz', 'Priya Raman']} size={20} variant="photo" />
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ['Auths > 1 s', '2.1%', 'var(--red)'],
            ['Checkout success', '−0.8 pt', 'var(--amber)'],
            ['Merchants hit', '312', 'var(--fg)'],
          ].map(([l, v, c]) => (
            <div key={l} className="rounded-xl bg-surface-2 px-3 py-2 ring-1 ring-border">
              <div className="truncate text-[11px] text-fg-3">{l}</div>
              <div className="num text-[15px] font-semibold" style={{ color: c }}>
                {v}
              </div>
            </div>
          ))}
        </div>
      </div>
      <ol className="relative px-6 pt-5">
        {incidentUpdates.map((u, i) => (
          <li key={u.time} className="relative flex gap-3.5 pb-5">
            {i < incidentUpdates.length - 1 && <span className="absolute top-5 bottom-0 left-[5.5px] w-px bg-border-strong" />}
            <span className="relative mt-1 size-3 shrink-0 rounded-full border-2 border-surface" style={{ background: `var(--${u.tone})`, boxShadow: `0 0 0 3px color-mix(in oklab, var(--${u.tone}) 18%, transparent)` }} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[12.5px]">
                <span className="font-semibold" style={{ color: `color-mix(in oklab, var(--${u.tone}) 80%, var(--fg))` }}>
                  {u.state}
                </span>
                <span className="num text-fg-3">{u.time}</span>
                <span className="text-fg-4">·</span>
                <span className="text-fg-3">{u.who}</span>
              </div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-fg-2">{u.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mx-6 mb-4">
        <div className="mb-2 flex items-center justify-between text-[12px] font-medium text-fg-3">
          Linked alerts <span className="num">3</span>
        </div>
        {[
          ['card-auth p99 > 800 ms', 'eu-west-1 · 48m', 'Firing', 'red'],
          ['Checkout success < 98.5%', 'payments-core · 41m', 'Firing', 'red'],
          ['Acquirer RTT > 400 ms', 'card-auth · 13m', 'Resolved', 'teal'],
        ].map(([t, m, st, tone]) => (
          <div key={t} className="flex items-center gap-2.5 border-t border-border py-2 text-[12.5px]">
            <span className="size-1.5 shrink-0 rounded-full" style={{ background: `var(--${tone})` }} />
            <span className="flex-1 truncate font-medium">{t}</span>
            <span className="num text-[11.5px] text-fg-3">{m}</span>
            <Badge size="xs" tone={tone as 'red' | 'teal'}>{st}</Badge>
          </div>
        ))}
      </div>
      <div className="mx-6 mt-auto mb-5 rounded-xl border border-border bg-surface-2 p-4">
        <div className="flex items-center justify-between text-[12.5px]">
          <span className="font-medium">card-auth p99 · 13:00–now</span>
          <span className="num font-semibold text-amber">780 ms</span>
        </div>
        <IncidentSpark />
      </div>
      <div className="flex gap-2 border-t border-border px-6 py-4">
        <Button variant="primary" icon={MessageSquareText}>Post update</Button>
        <Button>Open war room</Button>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Deploys                                                           */
/* ------------------------------------------------------------------ */

export function DeploysCard() {
  return (
    <Card className="p-6">
      <CardHeader title="Recent deploys" subtitle="Production · error-rate change in the 30 min after rollout" action={<Button size="xs">View all</Button>} />
      <div className="mt-4 flex flex-col">
        {deploys.map((d) => {
          const bad = d.status === 'rolledback'
          return (
            <div key={d.sha} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-t border-border py-3 first:border-t-0 @6xl/app:grid-cols-[minmax(0,1fr)_auto_84px_150px]">
              <div className="flex min-w-0 items-center gap-3">
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-[9px]', bad ? 'bg-red/12 text-red' : 'bg-surface-3 text-fg-2')}>
                  {bad ? <RotateCcw size={15} /> : <GitCommitHorizontal size={16} />}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[13.5px] whitespace-nowrap">
                    <span className="font-semibold">{d.service}</span>
                    <span className="num truncate text-[12px] text-fg-3">{d.version}</span>
                  </div>
                  <div className="truncate text-[12.5px] text-fg-3">{d.msg}</div>
                </div>
              </div>
              <div className="hidden items-center gap-2 @6xl/app:flex" title={d.who}>
                <span className="rounded-md border border-border bg-surface-2 px-1.5 py-[1px] font-mono text-[11.5px] text-fg-2">{d.sha}</span>
                <Avatar name={d.who} size={22} variant="photo" />
              </div>
              <span className="num hidden text-right text-[12.5px] text-fg-3 @6xl/app:block">{d.when}</span>
              <div className="flex items-center justify-end gap-2.5">
                <span className={cn('num text-[12px] font-semibold', d.delta > 0.5 ? 'text-red' : 'text-fg-3')}>
                  {d.delta > 0 ? '+' : ''}
                  {d.delta.toFixed(2)}%
                </span>
                {bad ? <Badge tone="red" size="xs">Rolled back</Badge> : <Badge tone="teal" size="xs">Healthy</Badge>}
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

const incP99 = Array.from({ length: 46 }, (_, i) => {
  const wob = Math.sin(i * 1.7) * 18 + Math.cos(i * 0.9) * 12
  if (i < 21) return 190 + wob
  if (i < 30) return 190 + ((i - 20) / 9) * 1050 + wob * 2
  if (i < 41) return 1240 + wob * 3
  return 780 + wob * 2
})

/** Incident p99 samples (ms) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function incidentSparkToRows(values: number[] = incP99): Record<string, unknown>[] {
  return values.map((v, i) => ({ sample: i, p99Ms: Math.round(v) }))
}

function IncidentSpark() {
  const [ref, { width: W }] = useMeasure()
  const gid = useId().replace(/:/g, '')
  const H = 78
  const max = 1400
  const y = (v: number) => 6 + (1 - v / max) * (H - 22)
  const x = (i: number) => (i / (incP99.length - 1)) * W
  const pts = incP99.map((v, i) => [x(i), y(v)] as [number, number])
  const d = smoothPath(pts)
  return (
    <div ref={ref} role="img" aria-label={`card-auth p99 during the incident: from about ${Math.round(incP99[0])} ms to a peak of ${Math.round(Math.max(...incP99))} ms, now ${Math.round(incP99[incP99.length - 1])} ms; SLO 800 ms.`} className="mt-2 w-full" style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} className="overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--red)" stopOpacity={0.3} />
              <stop offset="1" stopColor="var(--red)" stopOpacity={0} />
            </linearGradient>
            <clipPath id={`${gid}-c`}>
              <rect x={0} y={0} width={W} height={y(800)} />
            </clipPath>
          </defs>
          <rect x={x(21)} y={0} width={W - x(21)} height={H - 16} rx={4} fill="color-mix(in oklab, var(--red) 7%, transparent)" />
          <line x1={0} x2={W} y1={y(800)} y2={y(800)} stroke="var(--red)" strokeDasharray="4 4" strokeOpacity={0.7} />
          <text x={W} y={y(800) + 12} textAnchor="end" className="num fill-red text-[10px]">SLO 800</text>
          <path d={`${d}L${W},${H - 16}L0,${H - 16}Z`} fill={`url(#${gid})`} clipPath={`url(#${gid}-c)`} />
          <path d={d} fill="none" stroke="var(--fg-3)" strokeWidth={1.6} />
          <path d={d} fill="none" stroke="var(--red)" strokeWidth={1.8} clipPath={`url(#${gid}-c)`} />
          {[
            [21, 'var(--red)'],
            [25, 'var(--orange)'],
            [32, 'var(--amber)'],
            [41, 'var(--teal)'],
          ].map(([i, c]) => (
            <circle key={i as number} cx={x(i as number)} cy={H - 16} r={3.5} fill={c as string} stroke="var(--surface-2)" strokeWidth={2} />
          ))}
          {['13:00', '13:42', '14:22'].map((t, k) => (
            <text key={t} x={k === 0 ? 0 : x(k === 1 ? 21 : 41)} y={H - 1} textAnchor={k === 0 ? 'start' : 'middle'} className="num fill-fg-3 text-[10px]">
              {t}
            </text>
          ))}
        </svg>
      )}
    </div>
  )
}
