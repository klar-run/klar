import { useId, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { CircleDollarSign, Gauge, Info, TrendingUp, UserPlus, Wallet } from 'lucide-react'
import { smoothPath } from '@/components/charts'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { blendedRoas, cac, channels, dailyRevenue, dailySpend, monthlyPlan, newByChannel, newCustomers, prev, prevCac, prevRevenue, targetRoas, totals, weeklyCac } from './data'
import { DeltaChip } from './ui'
import { useCompare } from './context'

export function KpiRow() {
  const compare = useCompare()
  const prevRoas = prev.revenue / prev.spend
  return (
    <div className="grid grid-cols-6 gap-4 @7xl/app:grid-cols-5">
      <Kpi
        className="col-span-3 @4xl/app:col-span-2 @7xl/app:col-span-1"
        label="Spend"
        icon={Wallet}
        value={<>$184.2<Unit>K</Unit></>}
        delta={compare ? <DeltaChip value={(totals.spend / prev.spend - 1) * 100} neutral /> : null}
        note={`${Math.round((totals.spend / monthlyPlan) * 100)}% of $${monthlyPlan}K plan`}
        viz={<SpendColumns />}
      />
      <Kpi
        className="col-span-3 @4xl/app:col-span-2 @7xl/app:col-span-1"
        label="Attributed revenue"
        icon={CircleDollarSign}
        value={<>$742.9<Unit>K</Unit></>}
        delta={compare ? <DeltaChip value={(totals.revenue / prev.revenue - 1) * 100} /> : null}
        note="data-driven model"
        viz={<RevenueSpark compare={compare} />}
      />
      <Kpi
        className="col-span-3 @4xl/app:col-span-2 @7xl/app:col-span-1"
        label="Blended ROAS"
        icon={Gauge}
        value={<>{blendedRoas.toFixed(2)}<Unit>×</Unit></>}
        delta={compare ? <DeltaChip value={blendedRoas - prevRoas} suffix="×" digits={2} /> : null}
        note={`target ${targetRoas}×`}
        viz={<RoasScale value={blendedRoas} />}
      />
      <Kpi
        className="col-span-3 @7xl/app:col-span-1"
        label="CAC"
        icon={TrendingUp}
        value={<>${cac.toFixed(2)}</>}
        delta={compare ? <DeltaChip value={(cac / prevCac - 1) * 100} invert /> : null}
        note="target $40"
        viz={<CacLollipops />}
      />
      <Kpi
        className="col-span-6 @4xl/app:col-span-3 @7xl/app:col-span-1"
        label="New customers"
        icon={UserPlus}
        value={newCustomers.toLocaleString('en-US')}
        delta={compare ? <DeltaChip value={(newCustomers / prev.newCustomers - 1) * 100} /> : null}
        note="first purchase"
        viz={<ChannelSplit />}
      />
    </div>
  )
}

function Unit({ children }: { children: ReactNode }) {
  return <span className="ml-0.5 text-[0.62em] font-medium tracking-normal text-fg-3">{children}</span>
}

function Kpi({
  label,
  icon: Icon,
  value,
  delta,
  note,
  viz,
  className,
}: {
  label: string
  icon: LucideIcon
  value: ReactNode
  delta: ReactNode
  note: string
  viz: ReactNode
  className?: string
}) {
  return (
    <div className={cn('group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface p-[18px] shadow-card transition-shadow hover:shadow-pop', className)}>
      <div
        aria-hidden
        className="dot-grid pointer-events-none absolute inset-y-0 right-0 w-2/3 opacity-70"
        style={{ maskImage: 'radial-gradient(70% 60% at 90% 10%, #000 5%, transparent 70%)', WebkitMaskImage: 'radial-gradient(70% 60% at 90% 10%, #000 5%, transparent 70%)' }}
      />
      <div className="relative flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[13.5px] text-fg-2">
          <span className="truncate">{label}</span>
          <Info size={13} className="shrink-0 text-fg-4" />
        </span>
        <span className="grid size-[26px] shrink-0 place-items-center rounded-lg border border-border bg-surface text-fg-2 shadow-btn">
          <Icon size={14} strokeWidth={2} />
        </span>
      </div>
      <div className="num relative mt-3.5 text-[32px] leading-none font-medium tracking-[-0.035em] text-fg">{value}</div>
      <div className="relative mt-2.5 flex min-h-[22px] items-center gap-2 text-[12px] whitespace-nowrap text-fg-3">
        {delta}
        <span className="truncate">{note}</span>
      </div>
      <div className="relative mt-4 h-[38px]">{viz}</div>
    </div>
  )
}

/* ---------------- micro-viz ---------------- */

function SpendColumns() {
  const max = Math.max(...dailySpend)
  const [h, setH] = useState<number | null>(null)
  return (
    <div className="relative flex h-full items-end gap-[2px]" style={{ touchAction: 'pan-y' }} onPointerLeave={(e) => e.pointerType === 'mouse' && setH(null)}>
      {dailySpend.map((v, i) => {
        const last = i === dailySpend.length - 1
        const push = i >= 12
        return (
          <span
            key={i}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setH(i)}
            onPointerDown={() => setH(i)}
            className="anim-grow-y flex-1 rounded-[2px] transition-colors"
            style={{
              height: `${(v / max) * 100}%`,
              background: last || h === i ? 'var(--accent)' : push ? 'color-mix(in oklab, var(--accent) 34%, var(--surface-4))' : 'var(--surface-4)',
              animationDelay: `${i * 12}ms`,
            }}
          />
        )
      })}
      {h != null && (
        <span className="num pointer-events-none absolute -top-6 right-0 rounded-md bg-invert px-1.5 py-0.5 text-[10.5px] font-semibold text-invert-fg">
          ${dailySpend[h].toFixed(1)}K
        </span>
      )}
    </div>
  )
}

function RevenueSpark({ compare }: { compare: boolean }) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width: W }] = useMeasure()
  const Hh = 38
  const all = [...dailyRevenue, ...prevRevenue]
  const lo = Math.min(...all) * 0.9
  const hi = Math.max(...all)
  const pts = (vs: number[]) => vs.map((v, i) => [(i / (vs.length - 1)) * W, Hh - 2 - ((v - lo) / (hi - lo)) * (Hh - 6)] as [number, number])
  const d = smoothPath(pts(dailyRevenue))
  const p = smoothPath(pts(prevRevenue))
  const end = pts(dailyRevenue).at(-1)!
  return (
    <div ref={ref} className="h-full w-full">
      {W > 0 && (
        <svg width={W} height={Hh} className="overflow-visible">
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={`${d}L${W},${Hh}L0,${Hh}Z`} fill={`url(#${gid})`} />
          {compare && <path d={p} fill="none" stroke="var(--fg-4)" strokeWidth={1.4} strokeDasharray="2.5 3" />}
          <path d={d} fill="none" stroke="var(--accent)" strokeWidth={1.9} strokeLinecap="round" />
          <circle cx={end[0]} cy={end[1]} r={3} fill="var(--accent)" stroke="var(--surface)" strokeWidth={1.5} />
        </svg>
      )}
    </div>
  )
}

function RoasScale({ value }: { value: number }) {
  const lo = 1
  const hi = 6
  const p = (v: number) => ((v - lo) / (hi - lo)) * 100
  return (
    <div className="relative flex h-full flex-col justify-end">
      <div className="relative h-[14px]">
        {/* ticks */}
        <div className="absolute inset-0 flex items-end justify-between">
          {Array.from({ length: 26 }, (_, i) => {
            const v = lo + (i / 25) * (hi - lo)
            const on = v <= value
            const major = i % 5 === 0
            return (
              <span
                key={i}
                className="w-[2px] rounded-full"
                style={{
                  height: major ? 14 : 9,
                  background: on ? (v < targetRoas ? 'color-mix(in oklab, var(--accent) 45%, var(--surface-4))' : 'var(--accent)') : 'var(--surface-4)',
                }}
              />
            )
          })}
        </div>
        {/* target */}
        <span className="absolute -top-[5px] -bottom-[3px] w-0 border-l-[1.5px] border-dashed border-fg-2" style={{ left: `${p(targetRoas)}%` }} />
        {/* marker */}
        <span
          className="absolute -top-[9px] size-0 -translate-x-1/2 border-x-[5px] border-t-[6px] border-x-transparent border-t-fg"
          style={{ left: `${p(value)}%` }}
        />
      </div>
      <div className="num mt-1.5 flex justify-between text-[10px] text-fg-4">
        <span>1×</span>
        <span>2×</span>
        <span>3×</span>
        <span>4×</span>
        <span>5×</span>
        <span>6×</span>
      </div>
    </div>
  )
}

function CacLollipops() {
  const lo = 30
  const hi = 46
  const target = 40
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100
  return (
    <div className="relative h-full">
      <span className="absolute inset-x-0 border-t border-dashed border-green/70" style={{ top: `${y(target)}%` }} />
      <span className="absolute -top-0.5 right-0 -translate-y-full text-[9.5px] font-medium text-green">$40</span>
      <div className="absolute inset-0 flex items-stretch justify-around">
        {weeklyCac.map((w, i) => {
          const good = w.v <= target
          const last = i === weeklyCac.length - 1
          return (
            <div key={w.w} className="relative w-3" title={`${w.w}: $${w.v.toFixed(2)}`}>
              <span className="absolute bottom-0 left-1/2 w-[2px] -translate-x-1/2 rounded-full bg-surface-4" style={{ top: `${y(w.v)}%` }} />
              <span
                className="absolute left-1/2 size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
                style={{ top: `${y(w.v)}%`, background: good ? (last ? 'var(--green)' : 'color-mix(in oklab, var(--green) 55%, var(--surface-4))') : 'var(--fg-4)' }}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ChannelSplit() {
  const [h, setH] = useState<number | null>(null)
  const top = channels[h ?? 0]
  const share = newByChannel[top.id] / newCustomers
  return (
    <div className="flex h-full flex-col justify-end gap-2" style={{ touchAction: 'pan-y' }} onPointerLeave={(e) => e.pointerType === 'mouse' && setH(null)}>
      <div className="flex items-center justify-between text-[11.5px]">
        <span className="flex items-center gap-1.5 text-fg-2">
          <span className="size-2 rounded-full" style={{ background: top.color }} />
          {top.name}
        </span>
        <span className="num font-semibold text-fg">
          {newByChannel[top.id].toLocaleString('en-US')} <span className="font-normal text-fg-3">· {Math.round(share * 100)}%</span>
        </span>
      </div>
      <div className="flex h-[10px] gap-[3px]">
        {channels.map((c, i) => (
          <span
            key={c.id}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setH(i)}
            onPointerDown={() => setH(i)}
            className="anim-grow-x h-full rounded-[3px] transition-opacity"
            style={{ flex: newByChannel[c.id], background: c.color, opacity: h == null || h === i ? 1 : 0.3 }}
          />
        ))}
      </div>
    </div>
  )
}
