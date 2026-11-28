import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Clock4, Leaf, PackageSearch, Siren, Timer } from 'lucide-react'
import { Delta } from '@/components/ui'
import { cn } from '@/lib/cn'
import { dwell, exceptionCounts } from './data'

export function KpiStrip() {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-card @6xl/app:grid-cols-5">
      <Kpi icon={PackageSearch} label="In transit" value="1,284" unit="shipments" delta={<Delta value={46}>vs last wk</Delta>} viz={<ModeTicks />} />
      <Kpi icon={Clock4} label="On-time" value="92.4" unit="%" delta={<Delta value="+1.3 pt">vs Oct</Delta>} viz={<OnTimeColumns />} />
      <Kpi icon={Timer} label="Avg dwell" value="2.6" unit="days" delta={<Delta value="-0.4 d" invert>vs Oct</Delta>} viz={<DwellRange />} />
      <Kpi icon={Siren} label="Open exceptions" value="17" delta={<Delta value={5} invert>since 06:00</Delta>} viz={<SeverityPips />} tone="red" />
      <Kpi icon={Leaf} label="CO₂e this month" value="8,420" unit="t" delta={<Delta value="-6.1%" invert>per TEU</Delta>} viz={<CarbonPace />} last />
    </div>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  unit,
  delta,
  viz,
  tone,
  last,
}: {
  icon: LucideIcon
  label: string
  value: string
  unit?: string
  delta: ReactNode
  viz: ReactNode
  tone?: 'red'
  last?: boolean
}) {
  return (
    <div
      className={cn(
        'relative flex min-w-0 flex-col bg-surface p-[18px] transition-colors hover:bg-surface-2',
        last && 'col-span-2 @6xl/app:col-span-1',
      )}
    >
      <div className="flex items-center gap-2 text-[13px] text-fg-2">
        <Icon size={15} className={tone === 'red' ? 'text-red' : 'text-fg-3'} />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="num text-[32px] leading-none font-medium tracking-[-0.035em] text-fg">{value}</span>
        {unit && <span className="text-[13px] text-fg-3">{unit}</span>}
      </div>
      <div className="mt-2">{delta}</div>
      <div className="mt-4 h-[38px]">{viz}</div>
    </div>
  )
}

/* 1,284 shipments as 32 ticks (~40 each), ocean vs road. */
function ModeTicks() {
  const n = 32
  const ocean = Math.round((1012 / 1284) * n)
  return (
    <div className="flex h-full flex-col justify-end gap-1.5">
      <div className="flex h-[18px] items-end gap-[3px]">
        {Array.from({ length: n }, (_, i) => (
          <span
            key={i}
            className="anim-grow-y flex-1 rounded-[2px]"
            style={{
              height: i < ocean ? '100%' : '70%',
              background: i < ocean ? 'var(--blue)' : 'var(--accent)',
              opacity: i < ocean ? 0.55 + 0.45 * (i / ocean) : 1,
              animationDelay: `${i * 14}ms`,
            }}
          />
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-fg-3">
        <span>
          Ocean <span className="num font-medium text-fg-2">1,012</span>
        </span>
        <span>
          Road <span className="num font-medium text-fg-2">272</span>
        </span>
      </div>
    </div>
  )
}

/* 14 days of on-time %, scaled 80–100 with the 90% target line. */
function OnTimeColumns() {
  const v = [91.2, 92.8, 90.4, 89.1, 93.5, 94.2, 92.9, 88.7, 91.6, 93.1, 94.6, 92.2, 93.8, 92.4]
  const lo = 82
  const hi = 98
  const t = ((90 - lo) / (hi - lo)) * 100
  return (
    <div className="relative flex h-full items-end gap-[3px] pr-9">
      <span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-fg-4" style={{ bottom: `${t}%` }} />
      <span className="num absolute right-0 z-10 translate-y-1/2 rounded-[4px] bg-surface px-1 text-[9.5px] font-medium text-fg-3 ring-1 ring-border" style={{ bottom: `${t}%` }}>90%</span>
      {v.map((x, i) => (
        <span
          key={i}
          className="anim-grow-y flex-1 rounded-[3px]"
          style={{
            height: `${((x - lo) / (hi - lo)) * 100}%`,
            background: x < 90 ? 'var(--amber)' : i === v.length - 1 ? 'var(--accent)' : 'color-mix(in oklab, var(--fg) 22%, var(--surface-3))',
            animationDelay: `${i * 30}ms`,
          }}
        />
      ))}
    </div>
  )
}

/* Port medians on a 0–5 day rail with the network average marked. */
function DwellRange() {
  const max = 5
  const pos = (d: number) => `${(d / max) * 100}%`
  return (
    <div className="flex h-full flex-col justify-end gap-1.5">
      <div className="relative h-[18px]">
        <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-surface-3" />
        <span className="hatch absolute top-1/2 h-[9px] -translate-y-1/2 rounded-full bg-teal/10" style={{ left: 0, width: pos(3) }} />
        {dwell.map((d) => (
          <span
            key={d.port}
            title={`${d.port} · ${d.median} d`}
            className="absolute top-1/2 size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
            style={{ left: pos(d.median), background: d.median > 3 ? 'var(--amber)' : 'var(--fg-3)' }}
          />
        ))}
        <span className="absolute top-0 h-full w-[2px] -translate-x-1/2 rounded-full bg-accent" style={{ left: pos(2.6) }} />
      </div>
      <div className="num flex justify-between text-[10.5px] text-fg-3">
        <span>0 d</span>
        <span>target &lt; 3 d</span>
        <span>5 d</span>
      </div>
    </div>
  )
}

function SeverityPips() {
  const pips = [
    ...Array(exceptionCounts.critical).fill('var(--red)'),
    ...Array(exceptionCounts.high).fill('var(--orange)'),
    ...Array(exceptionCounts.medium).fill('var(--amber)'),
  ] as string[]
  return (
    <div className="flex h-full flex-col justify-end gap-1.5">
      <div className="flex h-[18px] gap-[3px]">
        {pips.map((c, i) => (
          <span key={i} className="anim-fade flex-1 rounded-[3px]" style={{ background: c, opacity: c === 'var(--amber)' ? 0.75 : 1, animationDelay: `${i * 25}ms` }} />
        ))}
      </div>
      <div className="flex gap-3 text-[11px] text-fg-3">
        <span><b className="num font-semibold text-red">4</b> critical</span>
        <span><b className="num font-semibold text-orange">7</b> high</span>
        <span><b className="num font-semibold text-fg-2">6</b> med</span>
      </div>
    </div>
  )
}

/* Month-to-date emissions against budget, with calendar pace marker. */
function CarbonPace() {
  const used = 8420 / 11000
  const pace = 27 / 30
  return (
    <div className="flex h-full flex-col justify-end gap-1.5">
      <div className="relative h-[18px]">
        <div className="hatch absolute inset-0 rounded-[5px] bg-surface-2 ring-1 ring-border ring-inset" />
        <div
          className="anim-grow-x absolute inset-y-0 left-0 rounded-[5px]"
          style={{ width: `${used * 100}%`, background: 'linear-gradient(90deg, color-mix(in oklab, var(--green) 45%, var(--surface)), var(--green))' }}
        />
        <span className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-fg" style={{ left: `${pace * 100}%` }} />
      </div>
      <div className="num flex justify-between text-[11px] text-fg-3">
        <span>
          <span className="font-medium text-fg-2">77%</span> of 11,000 t budget
        </span>
        <span>day 27</span>
      </div>
    </div>
  )
}
