import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowRight, CalendarDays, ChevronDown, Gem, Sparkles } from 'lucide-react'
import { Badge, Button, Card, CardHeader } from '@/components/ui'
import { PillMeter, Pulse } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { conversion, FUNNEL_TOTAL, mix, refractive, TOTAL_CONSULTS } from './data'
import { HexFunnel } from './HexFunnel'

const TARGET = 76

/** Arrow-key stepping over `n` items for a hover index; Escape clears. */
function stepKeys(n: number, cur: number | null, set: (i: number | null) => void) {
  return (e: KeyboardEvent) => {
    let next: number | null | undefined
    if (e.key === 'Escape' && cur != null) e.stopPropagation()
    if (e.key === 'Escape') next = null
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = cur == null ? 0 : Math.min(n - 1, cur + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = cur == null ? n - 1 : Math.max(0, cur - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = n - 1
    if (next === undefined) return
    e.preventDefault()
    set(next)
  }
}

/** One row per procedure for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function conversionToRows(data: typeof conversion = conversion, target = TARGET): Record<string, unknown>[] {
  return data.map((c) => {
    const pct = Math.round((c.won / c.of) * 100)
    return { procedure: c.label, booked: c.won, consults: c.of, conversionPct: pct, vsTargetPts: pct - target, revenue: c.revenue }
  })
}

/** One row per procedure category for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function mixToRows(data: typeof mix = mix): Record<string, unknown>[] {
  const total = data.reduce((a, s) => a + s.value, 0)
  return data.map((s) => ({ category: s.label, consults: s.value, sharePct: +((s.value / total) * 100).toFixed(1) }))
}

/* ------------------------------------------------------------------ */
/*  Conversion by procedure                                           */
/* ------------------------------------------------------------------ */

export function ConversionCard() {
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em]">Conversion</h3>
          <span className="h-4 w-px bg-border-strong" />
          <button className="flex items-center gap-1 text-[13px] text-fg-3 transition-colors hover:text-fg">
            By procedure <ChevronDown size={14} />
          </button>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="num text-[28px] leading-none font-medium tracking-[-0.04em]">76%</span>
          <span className="text-[13px] text-fg-3">overall</span>
          <Pulse color="var(--accent)" width={62} height={22} />
        </div>
      </div>
      <ConversionColumns className="mt-7" />
    </Card>
  )
}

/** Conversion columns vs. target (HTML bars). Hover, tap or arrow keys. Comfortable up to ~8 procedures. */
function ConversionColumns({ className, height = 236 }: { className?: string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null)
  return (
    <div
      role="figure"
      aria-label={`Conversion by procedure, target ${TARGET}%: ${conversion.map((c) => `${c.label} ${Math.round((c.won / c.of) * 100)}%`).join(', ')}. Use arrow keys to read each procedure.`}
      tabIndex={0}
      onKeyDown={stepKeys(conversion.length, hover, setHover)}
      onBlur={() => setHover(null)}
      onPointerDown={(e) => !(e.target as Element).closest('[data-mark]') && setHover(null)}
      className={cn('relative flex flex-col', FOCUS_RING, className)}
      style={{ touchAction: 'pan-y' }}
    >
      <div className="flex">
        <div className="relative mr-3 w-10 shrink-0 text-right text-[11.5px] text-fg-3" style={{ height }}>
          {[100, 50, 25, 0].map((t) => (
            <span key={t} className="num absolute right-0 -translate-y-1/2" style={{ top: `${100 - t}%` }}>
              {t}%
            </span>
          ))}
          <span
            className="num absolute right-0 z-10 -translate-y-1/2 rounded-full bg-orange px-1.5 py-[3px] text-[10.5px] leading-none font-semibold text-white shadow-[0_2px_6px_-1px_color-mix(in_oklab,var(--orange)_60%,transparent)]"
            style={{ top: `${100 - TARGET}%` }}
          >
            {TARGET}%
          </span>
        </div>
        <div className="relative flex flex-1 items-end gap-3.5" style={{ height }}>
          {[100, 50, 25].map((t) => (
            <div key={t} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border" style={{ top: `${100 - t}%` }} />
          ))}
          <div className="pointer-events-none absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-orange" style={{ bottom: `${TARGET}%` }} />
          {conversion.map((c, i) => {
            const v = Math.round((c.won / c.of) * 100)
            const hl = !!c.highlight
            const dim = hover != null && hover !== i
            return (
              <div
                key={c.id}
                className="relative h-full flex-1 transition-opacity duration-200"
                style={{ opacity: dim ? 0.55 : 1 }}
                data-mark=""
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                onPointerDown={() => setHover(i)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
              >
                <div className="absolute inset-0 rounded-[14px] bg-surface-2 ring-1 ring-border ring-inset" />
                <div
                  className={cn('anim-grow-y absolute inset-x-0 bottom-0 overflow-hidden rounded-[14px]', !hl && 'hatch bg-surface-3 ring-1 ring-border-strong ring-inset')}
                  style={{
                    height: `${Math.max(v, 2)}%`,
                    background: hl
                      ? 'linear-gradient(180deg, var(--accent) 0%, color-mix(in oklab, var(--lime) 70%, var(--surface)) 62%, color-mix(in oklab, var(--lime) 30%, var(--surface)) 100%)'
                      : undefined,
                    animationDelay: `${i * 80}ms`,
                    boxShadow: hl ? 'inset 0 1px 0 rgba(255,255,255,.35), 0 10px 24px -12px color-mix(in oklab, var(--accent) 70%, transparent)' : undefined,
                  }}
                />
                <div className="absolute inset-x-1.5 z-20 flex justify-center @container" style={{ bottom: `max(8px, calc(${v}% - 18px))` }}>
                  <span
                    className={cn(
                      'num inline-flex h-9 items-center gap-1.5 rounded-[11px] px-2.5 text-[14px] font-semibold whitespace-nowrap @[100px]:px-3',
                      hl
                        ? 'bg-[color-mix(in_oklab,var(--accent)_88%,black)] text-white shadow-[0_6px_16px_-6px_color-mix(in_oklab,var(--accent)_80%,transparent),inset_0_1px_0_rgba(255,255,255,.2)]'
                        : 'border border-border bg-surface text-fg shadow-btn',
                    )}
                  >
                    {v}%<span className={cn('hidden text-[11.5px] font-medium @[92px]:inline', hl ? 'text-white/75' : 'text-fg-3')}>{c.won}/{c.of}</span>
                  </span>
                </div>
                {hover === i && (
                  <div className="pointer-events-none absolute top-2 left-1/2 z-30 w-[168px] -translate-x-1/2 rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop">
                    <div className="text-[11.5px] font-medium text-fg-3">{c.label}</div>
                    <div className="mt-1.5 flex flex-col gap-1 text-[12.5px]">
                      <Row k="Booked" v={`${c.won} of ${c.of}`} />
                      <Row k="Revenue" v={c.revenue} />
                      <Row
                        k="vs target"
                        v={<span style={{ color: v >= TARGET ? 'var(--green)' : 'var(--red)' }}>{v - TARGET > 0 ? '+' : ''}{v - TARGET} pts</span>}
                      />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-3.5 ml-[52px] flex gap-3.5">
        {conversion.map((c) => (
          <div key={c.id} className={cn('min-w-0 flex-1 truncate text-center text-[13px]', c.highlight ? 'font-semibold text-fg' : 'text-fg-2')}>
            {c.label}
          </div>
        ))}
      </div>
      <ChartDataTable
        caption="Conversion by procedure"
        columns={[
          { key: 'procedure', label: 'Procedure' },
          { key: 'conversionPct', label: 'Conversion', format: (v) => `${v}%` },
          { key: 'booked', label: 'Booked' },
          { key: 'consults', label: 'Consults' },
          { key: 'revenue', label: 'Revenue' },
        ]}
        rows={conversionToRows()}
      />
    </div>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-fg-3">{k}</span>
      <span className="num font-semibold text-fg">{v}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Consultation mix                                                  */
/* ------------------------------------------------------------------ */

export function MixCard() {
  const [hover, setHover] = useState<number | null>(null)
  const total = mix.reduce((a, s) => a + s.value, 0)
  return (
    <Card className="flex flex-col p-6">
      <CardHeader
        title="Consultation mix"
        subtitle="Consults by procedure category"
        action={<Button size="sm" icon={CalendarDays}>All time</Button>}
      />
      <div className="mt-5 flex items-baseline gap-2.5">
        <span className="num text-[44px] leading-none font-medium tracking-[-0.045em]">{TOTAL_CONSULTS}</span>
        <span className="text-[15px] text-fg-3">consults</span>
      </div>
      <div
        role="figure"
        aria-label={`Consultation mix: ${mix.map((s) => `${s.label} ${s.value}`).join(', ')}. Use arrow keys to read each category.`}
        tabIndex={0}
        onKeyDown={stepKeys(mix.length, hover, setHover)}
        onBlur={() => setHover(null)}
        onPointerDown={(e) => !(e.target as Element).closest('[data-mark]') && setHover(null)}
        className={cn('relative mt-6 min-h-[150px] flex-1', FOCUS_RING)}
        style={{ touchAction: 'pan-y' }}
      >
        <div className="absolute inset-0 flex gap-1.5">
          {mix.map((s, i) => {
            const pct = (s.value / total) * 100
            const label = pct >= 10
            const last = i === mix.length - 1
            const on = hover === i
            return (
              <div
                key={s.label}
                className="relative flex min-w-[10px] flex-col"
                style={{ flexGrow: s.value, flexBasis: 0 }}
                data-mark=""
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                onPointerDown={() => setHover(i)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
              >
                {label ? (
                  <div className={cn('flex flex-1 flex-col', last && 'items-end')}>
                    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                      <span className="num text-[20px] font-semibold tracking-[-0.03em]">{Math.round(pct)}%</span>
                      <span className="num text-[12.5px] text-fg-3">{s.value}</span>
                    </div>
                    <div className={cn('mt-1.5 w-px flex-1 transition-colors', last ? 'mr-px' : 'ml-px', on ? 'bg-fg-3' : 'bg-border-strong')} />
                  </div>
                ) : (
                  <div className="flex-1" />
                )}
                <div
                  className={cn('anim-grow-x relative h-[14px] rounded-full transition-transform', s.color === 'hatch' && 'hatch bg-surface-4')}
                  style={{
                    background: s.color === 'hatch' ? undefined : s.color,
                    animationDelay: `${i * 90}ms`,
                    transform: on ? 'scaleY(1.25)' : undefined,
                  }}
                />
                {on && (
                  <div className="pointer-events-none absolute bottom-7 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-pop">
                    <span className="font-medium">{s.label}</span>
                    <span className="num ml-2 text-fg-3">{s.value} · {((s.value / total) * 100).toFixed(1)}%</span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="hatch pointer-events-none absolute inset-x-0 -bottom-[7px] -z-0 h-[28px] rounded-full opacity-80" />
        <ChartDataTable
          caption="Consultation mix"
          columns={[
            { key: 'category', label: 'Category' },
            { key: 'consults', label: 'Consults' },
            { key: 'sharePct', label: 'Share', format: (v) => `${v}%` },
          ]}
          rows={mixToRows()}
        />
      </div>
      <div className="mt-7 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12px] text-fg-2">
        {mix.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: s.color === 'hatch' ? 'var(--fg-4)' : s.color }} />
            {s.label}
            <span className="num text-fg-3">{s.value}</span>
          </span>
        ))}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Refractive revenue                                                */
/* ------------------------------------------------------------------ */

const pillColors = ['#f59a52', '#e7c33f', 'var(--lime)', 'var(--green)']

export function RevenueCard() {
  return (
    <Card className="p-6">
      <CardHeader
        title="Refractive revenue"
        action={
          <span className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[color-mix(in_oklab,var(--orange)_10%,transparent)] px-2.5 text-[12.5px] font-medium text-[color-mix(in_oklab,var(--orange)_70%,var(--fg))]">
            <Gem size={13} className="text-orange" /> 100% premium
          </span>
        }
      />
      <div className="mt-4 flex items-baseline gap-2.5">
        <span className="num text-[44px] leading-none font-medium tracking-[-0.045em]">$86K</span>
        <span className="text-[15px] text-fg-3">90% of office revenue</span>
      </div>
      <div className="mt-6">
        <div className="grid grid-cols-[1fr_44px_64px_86px] items-center border-b border-border pb-2 text-[11.5px] font-medium text-fg-3">
          <span>Procedure</span>
          <span className="text-right">Cases</span>
          <span className="text-right">Revenue</span>
          <span className="text-right">Share</span>
        </div>
        {refractive.map((r) => (
          <div
            key={r.name}
            className="group grid h-[46px] grid-cols-[1fr_44px_64px_86px] items-center border-b border-border text-[14px] transition-colors last:border-b-0 hover:bg-surface-2"
          >
            <span className="truncate text-fg-2 group-hover:text-fg">{r.name}</span>
            <span className="num text-right text-fg-2">{r.n}</span>
            <span className="num text-right font-medium">${r.usd}K</span>
            <span className="flex items-center justify-end gap-2.5">
              <PillMeter value={r.pct / 100} colors={pillColors} />
              <span className="num w-8 text-right font-medium">{r.pct}%</span>
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Outcome funnel (signature)                                        */
/* ------------------------------------------------------------------ */

export function FunnelCard() {
  return (
    <Card className="p-6">
      <CardHeader title="Outcome funnel" subtitle="Hover a petal to see its share" action={<Badge tone="green">76% conversion</Badge>} />
      <div className="mt-4 @container">
        <div className="grid items-center gap-6 @[460px]:grid-cols-[minmax(0,280px)_1fr]">
          <HexFunnel />
          <div className="flex flex-col">
            <div className="flex items-baseline gap-2">
              <span className="num text-[48px] leading-none font-medium tracking-[-0.05em]">{FUNNEL_TOTAL}</span>
              <span className="text-[15px] text-fg-3">consults</span>
            </div>
            <div className="my-5 h-px bg-border" />
            <div className="text-[19px] font-medium tracking-[-0.02em]">76% conversion</div>
            <div className="mt-1 text-[13.5px] text-fg-3">48 of 63 marked consults scheduled</div>
            <div className="mt-4">
              <div className="h-1.5 rounded-full" style={{ background: 'linear-gradient(90deg, var(--green), var(--lime) 40%, var(--amber) 70%, var(--red))' }} />
              <div className="mt-1.5 flex justify-between text-[11px] text-fg-3">
                <span>Booked</span>
                <span>Lost</span>
              </div>
            </div>
            <div className="my-5 h-px bg-border" />
            <button className="group inline-flex items-center gap-1.5 self-start text-[14.5px] font-semibold text-[color-mix(in_oklab,var(--accent)_80%,var(--fg))]">
              Mark 78 outcomes
              <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Premium wins                                                      */
/* ------------------------------------------------------------------ */

export function PremiumCard() {
  const pct = 61
  return (
    <Card className="flex flex-col p-6">
      <CardHeader
        title="Premium wins"
        subtitle="Premium scheduled mix"
        action={
          <span className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[color-mix(in_oklab,var(--orange)_10%,transparent)] px-2.5 text-[12.5px] font-medium text-[color-mix(in_oklab,var(--orange)_70%,var(--fg))]">
            <Sparkles size={13} className="text-orange" /> Premium handoff
          </span>
        }
      />
      <div className="mt-5 flex items-end justify-between gap-4 border-t border-border pt-5">
        <div className="flex items-baseline gap-2.5">
          <span className="num text-[48px] leading-none font-medium tracking-[-0.05em]">17</span>
          <span className="text-[15px] text-fg-3">premium wins</span>
        </div>
        <div className="text-right">
          <div className="num text-[28px] leading-none font-medium tracking-[-0.04em]">$86K</div>
          <div className="mt-1.5 text-[13px] text-fg-3">premium revenue</div>
        </div>
      </div>
      <div className="mt-6 flex items-center justify-between text-[13.5px]">
        <span className="font-medium">Upgrade offered</span>
        <span className="text-fg-3">
          <span className="num font-semibold text-[color-mix(in_oklab,var(--accent)_85%,var(--fg))]">{pct}%</span> of 28 consults
        </span>
      </div>
      <div className="relative mt-3 flex h-12 items-stretch gap-1">
        <div
          className="anim-grow-x relative flex items-center rounded-[12px] px-4"
          style={{
            width: `${pct}%`,
            background: 'linear-gradient(90deg, color-mix(in oklab, var(--lime) 45%, var(--surface)) 0%, var(--lime) 55%, var(--accent) 100%)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,.35), 0 8px 20px -10px color-mix(in oklab, var(--accent) 80%, transparent)',
          }}
        >
          <span className="num text-[14px] font-semibold text-[#1d3a10]">0</span>
          <span className="num ml-auto text-[13px] font-semibold text-white/95">17 accepted</span>
        </div>
        <span className="my-1 w-1 shrink-0 rounded-full bg-fg-2" />
        <div className="hatch flex flex-1 items-center justify-end rounded-[12px] bg-surface-2 px-4 ring-1 ring-border ring-inset">
          <span className="num text-[14px] font-semibold text-fg-2">28</span>
        </div>
      </div>
      <div className="mt-auto grid grid-cols-3 divide-x divide-border pt-6">
        {[
          { k: 'Avg premium ticket', v: '$5.1K' },
          { k: 'Declined upgrade', v: '11' },
          { k: 'Median days to book', v: '9' },
        ].map((s) => (
          <div key={s.k} className="min-w-0 px-4 first:pl-0">
            <div className="num text-[17px] font-medium tracking-tight">{s.v}</div>
            <div className="mt-0.5 truncate text-[12px] text-fg-3">{s.k}</div>
          </div>
        ))}
      </div>
    </Card>
  )
}
