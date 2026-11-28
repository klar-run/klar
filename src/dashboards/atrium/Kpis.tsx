import { useId, type ReactNode } from 'react'
import { useMeasure } from '@/lib/use-measure'
import { Briefcase, Clock3, HeartHandshake, LogOut, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Card, Delta } from '@/components/ui'
import { arcPath, polar, smoothPath } from '@/components/charts'
import { depts, enps, flow } from './data'

function Kpi({ label, icon: Icon, value, unit, foot, children }: { label: string; icon: LucideIcon; value: ReactNode; unit?: ReactNode; foot: ReactNode; children: ReactNode }) {
  return (
    <Card padded={false} className="group overflow-hidden">
      <div className="flex h-full flex-col p-[18px]">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[13px] text-fg-2">{label}</span>
          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-surface-3 text-fg-3 transition-colors group-hover:text-accent">
            <Icon size={13.5} strokeWidth={2} />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="num text-[32px] leading-none font-medium tracking-[-0.04em] text-fg">{value}</span>
          {unit && <span className="text-[13px] text-fg-3">{unit}</span>}
        </div>
        <div className="mt-2 min-h-5">{foot}</div>
        <div className="mt-auto pt-4">{children}</div>
      </div>
    </Card>
  )
}

export function KpiRow() {
  return (
    <div className="grid grid-cols-2 gap-4 @4xl/app:grid-cols-3 @6xl/app:grid-cols-5">
      <Kpi label="Headcount" icon={Users} value="412" foot={<Delta value={18}>this quarter</Delta>}>
        <HeadcountBars />
      </Kpi>
      <Kpi label="Open roles" icon={Briefcase} value="23" unit="across 6 depts" foot={<span className="text-[12.5px] text-fg-3"><b className="font-semibold text-fg">5</b> with offers out</span>}>
        <RoleTicks />
      </Kpi>
      <Kpi label="Attrition, 12-mo" icon={LogOut} value="8.4" unit="%" foot={<Delta value="-1.2 pts" invert>vs. last year</Delta>}>
        <AttritionLine />
      </Kpi>
      <Kpi label="Employee NPS" icon={HeartHandshake} value="+42" foot={<Delta value={4}>since Q3 pulse</Delta>}>
        <EnpsArc />
      </Kpi>
      <Kpi label="Time to hire" icon={Clock3} value="31" unit="days" foot={<Delta value="-3d" invert>vs. 34d target</Delta>}>
        <HireTimeline />
      </Kpi>
    </div>
  )
}

/** 12 monthly columns, height = headcount above a 370 floor. */
function HeadcountBars() {
  const lo = 371
  const hi = Math.max(...flow.map((f) => f.hc))
  return (
    <div className="flex h-9 items-end gap-[3px]">
      {flow.map((f, i) => (
        <span
          key={i}
          title={`${f.m}: ${f.hc}`}
          className="anim-grow-y flex-1 rounded-[3px]"
          style={{
            height: `${((f.hc - lo) / (hi - lo)) * 100}%`,
            background: i >= flow.length - 3 ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 22%, var(--surface-3))',
            animationDelay: `${i * 25}ms`,
          }}
        />
      ))}
    </div>
  )
}

/** One tick per open role, coloured by department. */
const openByDept: [string, number][] = [['eng', 9], ['sales', 5], ['design', 2], ['cs', 3], ['prod', 2], ['people', 2]]
function RoleTicks() {
  const map = Object.fromEntries(depts.map((d) => [d.id, d]))
  return (
    <div>
      <div className="flex h-6 items-stretch gap-[3px]">
        {openByDept.flatMap(([id, n]) =>
          Array.from({ length: n }, (_, i) => (
            <span key={id + i} title={map[id].name} className="flex-1 rounded-full" style={{ background: map[id].color }} />
          )),
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] text-fg-3">
        <span>Eng 9</span>
        <span>Sales 5</span>
        <span>Other 9</span>
      </div>
    </div>
  )
}

/** Rolling attrition vs. an 11% industry benchmark. */
function AttritionLine() {
  const [ref, { width: W }] = useMeasure()
  const v = [10.1, 9.9, 9.8, 9.6, 9.7, 9.4, 9.2, 9.0, 8.9, 8.7, 8.6, 8.4]
  const gid = useId().replace(/:/g, '')
  const H = 36
  const y = (x: number) => H - 3 - ((x - 7.5) / (11.5 - 7.5)) * (H - 6)
  const pts = v.map((x, i) => [(i / (v.length - 1)) * W, y(x)] as [number, number])
  return (
    <div ref={ref} className="h-9 w-full">
      {W > 0 && (
        <svg width={W} height={H} className="block overflow-visible">
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--green)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--green)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <line x1={0} x2={W} y1={y(11)} y2={y(11)} stroke="var(--fg-4)" strokeDasharray="3 3" />
          <text x={W} y={y(11) - 5} textAnchor="end" className="fill-fg-3 text-[10px]">Industry 11%</text>
          <path d={`${smoothPath(pts)}L${W},${H}L0,${H}Z`} fill={`url(#${gid})`} />
          <path d={smoothPath(pts)} fill="none" stroke="var(--green)" strokeWidth={1.75} />
          <circle cx={W} cy={y(8.4)} r={3.5} fill="var(--green)" stroke="var(--surface)" strokeWidth={1.5} />
        </svg>
      )}
    </div>
  )
}

/** −100…+100 arc with promoters/detractors split and a marker at +42. */
function EnpsArc() {
  const W = 120
  const cx = W / 2
  const cy = 46
  const r = 40
  const a = (v: number) => Math.PI + ((v + 100) / 200) * Math.PI
  const [mx, my] = polar(cx, cy, r, a(42))
  return (
    <div className="flex items-end justify-between gap-2">
      <svg width={W} height={50} className="shrink-0 overflow-visible">
        <path d={arcPath(cx, cy, r, Math.PI, Math.PI * 2)} fill="none" stroke="var(--surface-4)" strokeWidth={7} strokeLinecap="round" />
        <path d={arcPath(cx, cy, r, Math.PI, a(42))} fill="none" stroke="var(--accent)" strokeWidth={7} strokeLinecap="round" />
        <circle cx={mx} cy={my} r={5.5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2.5} />
        <text x={cx - r} y={cy + 10} textAnchor="middle" className="num fill-fg-4 text-[9px]">−100</text>
        <text x={cx + r} y={cy + 10} textAnchor="middle" className="num fill-fg-4 text-[9px]">100</text>
      </svg>
      <div className="flex flex-col items-end text-[10.5px] leading-[1.45] text-fg-3">
        <span><b className="num font-semibold text-green">{enps.promoters}%</b> promoters</span>
        <span><b className="num font-semibold text-red">{enps.detractors}%</b> detractors</span>
      </div>
    </div>
  )
}

/** Average days per hiring stage, laid end to end (5 + 7 + 12 + 7 = 31). */
function HireTimeline() {
  const parts = [
    { k: 'Screen', d: 5, c: 'color-mix(in oklab, var(--accent) 30%, var(--surface-3))' },
    { k: 'Interviews', d: 12, c: 'color-mix(in oklab, var(--accent) 60%, var(--surface-3))' },
    { k: 'Onsite', d: 7, c: 'color-mix(in oklab, var(--accent) 85%, var(--surface-3))' },
    { k: 'Offer', d: 7, c: 'var(--accent)' },
  ]
  return (
    <div>
      <div className="flex h-6 gap-[3px]">
        {parts.map((p) => (
          <span key={p.k} title={`${p.k} · ${p.d} days`} className="anim-grow-x grid place-items-center rounded-md" style={{ flex: p.d, background: p.c }}>
            <span className="num text-[10px] font-semibold text-fg mix-blend-normal">{p.d}</span>
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] text-fg-3">
        <span>Screen</span>
        <span>→ days per stage →</span>
        <span>Offer</span>
      </div>
    </div>
  )
}
