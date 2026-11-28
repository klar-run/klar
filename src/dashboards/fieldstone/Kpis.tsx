import { useId, type ReactNode } from 'react'
import { Card, Delta } from '@/components/ui'
import { smoothPath } from '@/components/charts'
import { useMeasure } from '@/lib/use-measure'
import { cn } from '@/lib/cn'
import { NOW, ordersToday } from './data'

function Kpi({ label, value, foot, children, featured }: { label: string; value: ReactNode; foot: ReactNode; children: ReactNode; featured?: boolean }) {
  return (
    <Card padded={false} className={cn('overflow-hidden', featured && 'border-transparent')}>
      {featured && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(120% 90% at 100% 0%, color-mix(in oklab, var(--accent) 14%, transparent), transparent 60%)' }}
        />
      )}
      {featured && <div aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-accent/35 ring-inset" />}
      <div className="relative flex h-full flex-col p-[18px]">
        <span className="text-[13px] text-fg-2">{label}</span>
        <span className="num mt-2.5 text-[30px] leading-none font-medium tracking-[-0.04em] text-fg">{value}</span>
        <div className="mt-2">{foot}</div>
        <div className="mt-auto pt-4">{children}</div>
      </div>
    </Card>
  )
}

export function KpiRow() {
  return (
    <div className="grid grid-cols-2 gap-4 @4xl/app:grid-cols-3 @6xl/app:grid-cols-5">
      <Kpi featured label="Revenue today" value="$18,240" foot={<Delta value="+12.4%">vs. $16,228</Delta>}>
        <CumulativeRevenue />
      </Kpi>
      <Kpi label="Orders" value="214" foot={<Delta value="+9.2%">vs. 196</Delta>}>
        <HourTicks />
      </Kpi>
      <Kpi label="Conversion rate" value="3.4%" foot={<Delta value="+0.3 pts">vs. 3.1%</Delta>}>
        <Bullet value={3.4} prev={3.1} target={3.5} max={5} />
      </Kpi>
      <Kpi label="Average order value" value="$85.20" foot={<Delta value="+2.9%">vs. $82.80</Delta>}>
        <AovHistogram />
      </Kpi>
      <Kpi label="Returning customers" value="41%" foot={<Delta value="-2 pts">vs. 43%</Delta>}>
        <ReturningDots />
      </Kpi>
    </div>
  )
}

/** Running revenue through the day vs. last Thursday (dashed). */
function CumulativeRevenue() {
  const [ref, { width }] = useMeasure()
  const gid = useId().replace(/:/g, '')
  const H = 38
  const today: number[] = []
  let acc = 0
  ordersToday.forEach((o) => today.push((acc += o)))
  const last = [3, 5, 7, 8, 9, 10, 13, 19, 32, 50, 72, 95, 120, 145, 170, 196, 218, 240, 266, 294, 318, 336, 346, 352]
  const max = 360
  const x = (h: number) => (h / 23) * width
  const y = (v: number) => H - 2 - (v / max) * (H - 4)
  const pT = today.map((v, h) => [x(h), y(v)] as [number, number])
  const pL = last.map((v, h) => [x(h), y(v)] as [number, number])
  const d = smoothPath(pT)
  return (
    <div ref={ref} className="h-[38px]">
      {width > 0 && (
        <svg width={width} height={H} className="block overflow-visible">
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={smoothPath(pL)} fill="none" stroke="var(--fg-4)" strokeWidth={1.25} strokeDasharray="3 3" />
          <path d={`${d}L${x(NOW.hour)},${H}L0,${H}Z`} fill={`url(#${gid})`} />
          <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" />
          <circle cx={x(NOW.hour)} cy={y(today[NOW.hour])} r={3.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={1.5} />
          <line x1={x(NOW.hour)} x2={x(NOW.hour)} y1={y(today[NOW.hour]) + 5} y2={H} stroke="var(--accent)" strokeDasharray="2 2" opacity={0.6} />
        </svg>
      )}
    </div>
  )
}

/** 24 hour ticks, filled to the current hour. */
function HourTicks() {
  const max = Math.max(...ordersToday)
  return (
    <div>
      <div className="flex h-8 items-end gap-[2px]">
        {Array.from({ length: 24 }, (_, h) => {
          const v = ordersToday[h]
          return (
            <span
              key={h}
              className="flex-1 rounded-[2px]"
              style={{
                height: v == null ? 3 : `${Math.max(8, (v / max) * 100)}%`,
                background: v == null ? 'var(--surface-4)' : h === NOW.hour ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 35%, var(--surface-3))',
              }}
            />
          )
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-fg-4">
        <span>12a</span>
        <span>12p</span>
        <span>11p</span>
      </div>
    </div>
  )
}

/** Bullet bar: value bar, last-Thursday marker and target line. */
function Bullet({ value, prev, target, max }: { value: number; prev: number; target: number; max: number }) {
  const p = (v: number) => `${(v / max) * 100}%`
  return (
    <div>
      <div className="relative h-[18px] overflow-hidden rounded-md bg-surface-3">
        <div className="hatch absolute inset-y-0 rounded-md" style={{ left: 0, width: p(target) }} />
        <div className="anim-grow-x absolute inset-y-[5px] left-0 rounded-r-sm bg-accent" style={{ width: p(value) }} />
        <span className="absolute inset-y-[3px] w-[2px] rounded-full bg-fg-3" style={{ left: p(prev) }} title="Last Thursday" />
        <span className="absolute inset-y-0 w-[2px] bg-fg" style={{ left: p(target) }} title="Target" />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-fg-3">
        <span className="flex items-center gap-1"><span className="h-2 w-[2px] rounded-full bg-fg-3" />last Thu {prev}%</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-[2px] bg-fg" />target {target}%</span>
      </div>
    </div>
  )
}

/** Distribution of order values in $20 buckets with the AOV bucket highlighted. */
function AovHistogram() {
  const buckets = [14, 31, 46, 52, 33, 18, 11, 6, 3]
  const max = Math.max(...buckets)
  return (
    <div>
      <div className="flex h-8 items-end gap-[3px]">
        {buckets.map((b, i) => (
          <span
            key={i}
            className="flex-1 rounded-t-[3px]"
            style={{ height: `${(b / max) * 100}%`, background: i === 4 ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 22%, var(--surface-3))' }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-fg-4">
        <span>$0</span>
        <span className="text-fg-2">AOV</span>
        <span>$180+</span>
      </div>
    </div>
  )
}

/** 20 customers as dots: 8.2 returning (41%). */
function ReturningDots() {
  return (
    <div>
      <div className="grid grid-cols-10 gap-[5px]">
        {Array.from({ length: 20 }, (_, i) => (
          <span
            key={i}
            className="aspect-square rounded-full"
            style={{ background: i < 8 ? 'var(--accent)' : i === 8 ? 'linear-gradient(90deg, var(--accent) 20%, var(--surface-4) 20%)' : 'var(--surface-4)' }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-fg-3">
        <span>88 returning</span>
        <span>126 new</span>
      </div>
    </div>
  )
}
