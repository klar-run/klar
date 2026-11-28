import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { Card, CardHeader, IconButton, Segmented } from '@/components/ui'
import { polar, sectorPath } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { useMeasure } from '@/lib/use-measure'
import { cn } from '@/lib/cn'
import { depts, deptTotal, HEADCOUNT } from './data'

type Hover = { d: number; t?: number } | null

const START = -Math.PI / 2
const TAU = Math.PI * 2

/** Team tint: lighter the further into the department you go. */
// oxlint-disable-next-line react/only-export-components -- colour helper shared with the legend bars
export const teamColor = (deptColor: string, i: number, n: number) => {
  const t = i / Math.max(1, n - 1)
  return `oklch(from ${deptColor} calc(l + ${(0.06 + t * 0.16).toFixed(3)}) calc(c * ${(0.92 - t * 0.42).toFixed(3)}) h)`
}

/* Pre-computed angles for both rings. */
const layout = (() => {
  let a = START
  return depts.map((d) => {
    const total = deptTotal(d)
    const a0 = a
    const span = (total / HEADCOUNT) * TAU
    let ta = a0
    const teams = d.teams.map((t) => {
      const s = (t.n / HEADCOUNT) * TAU
      const seg = { ...t, a0: ta, a1: ta + s }
      ta += s
      return seg
    })
    a += span
    return { d, total, a0, a1: a0 + span, teams }
  })
})()

/** Department, then its teams, in drawing order: the path the arrow keys walk. */
const FLAT: { d: number; t?: number }[] = layout.flatMap((L, d) => [{ d }, ...L.teams.map((_, t) => ({ d, t }))])

/** One row per team with its department, headcount and shares. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function orgSunburstToRows(data: { name: string; teams: { name: string; n: number }[] }[] = depts) {
  const total = data.reduce((a, d) => a + d.teams.reduce((b, t) => b + t.n, 0), 0)
  return data.flatMap((d) => {
    const dt = d.teams.reduce((b, t) => b + t.n, 0)
    return d.teams.map((t) => ({ department: d.name, team: t.name, people: t.n, shareOfDepartment: Math.round((t.n / dt) * 1000) / 10, shareOfTotal: Math.round((t.n / total) * 1000) / 10 }))
  })
}

/** Pointer + keyboard wiring shared by the burst and its legend. Taps stick until the next tap elsewhere. */
function useBurstHover() {
  const [hover, setHover] = useState<Hover>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const touch = useRef(false)
  useEffect(() => {
    if (!hover || !touch.current) return
    const off = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setHover(null)
    }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [hover])
  const mark = (h: { d: number; t?: number }) => ({
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setHover(h)
    },
    onPointerDown: (e: PointerEvent) => {
      touch.current = e.pointerType !== 'mouse'
      setHover(h)
    },
  })
  const leave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') setHover(null)
  }
  const onKey = (e: KeyboardEvent) => {
    const i = hover ? FLAT.findIndex((f) => f.d === hover.d && f.t === hover.t) : -1
    let next: number | null | undefined
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = i < 0 ? 0 : Math.min(FLAT.length - 1, i + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = i < 0 ? FLAT.length - 1 : Math.max(0, i - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = FLAT.length - 1
    else if (e.key === 'Escape') {
      // Only consume Escape when it clears something; otherwise the page handles it.
      if (hover == null) return
      e.stopPropagation()
      next = null
    }
    if (next === undefined) return
    e.preventDefault()
    touch.current = false
    setHover(next == null ? null : FLAT[next])
  }
  return { hover, setHover, rootRef, mark, leave, onKey }
}

/**
 * Two-ring sunburst: departments inside, their teams outside, with a legend
 * that drives the same highlight. Hover, tap or use the arrow keys.
 * Comfortable up to ~10 departments and ~60 teams.
 */
export function OrgSunburst({ ariaLabel = 'Headcount by department and team' }: { ariaLabel?: string } = {}) {
  const h = useBurstHover()
  return (
    <Card className="p-6">
      <CardHeader
        title="Organisation"
        subtitle="Headcount by department and team"
        action={
          <>
            <Segmented size="xs" items={['Department', 'Location']} />
            <IconButton icon={MoreHorizontal} label="More" size="xs" />
          </>
        }
      />
      <div ref={h.rootRef} className="relative mt-5 grid items-center gap-6 @5xl/app:grid-cols-[minmax(0,1fr)_244px]">
        <Burst h={h} ariaLabel={ariaLabel} />
        <DeptLegend h={h} />
        <ChartDataTable
          caption={ariaLabel}
          columns={[
            { key: 'department', label: 'Department' },
            { key: 'team', label: 'Team', align: 'left' },
            { key: 'people', label: 'People' },
            { key: 'shareOfDepartment', label: '% of department', format: (v) => `${v}%` },
            { key: 'shareOfTotal', label: '% of company', format: (v) => `${v}%` },
          ]}
          rows={orgSunburstToRows()}
        />
      </div>
    </Card>
  )
}

type BurstHover = ReturnType<typeof useBurstHover>

function Burst({ h, ariaLabel }: { h: BurstHover; ariaLabel: string }) {
  const { hover } = h
  const [ref, { width }] = useMeasure()
  const size = Math.min(width, 400)
  const cx = size / 2
  const R = size / 2 - 14
  const r0 = R * 0.43
  const r1 = R * 0.7
  const r2 = R * 0.725
  const r3 = R

  const active = (d: number, t?: number) => {
    if (!hover) return true
    if (hover.d !== d) return false
    if (hover.t == null || t == null) return true
    return hover.t === t
  }

  const centre = (() => {
    if (!hover) return { k: 'Northloop', v: HEADCOUNT, s: 'people' }
    const L = layout[hover.d]
    if (hover.t == null) return { k: L.d.name, v: L.total, s: `${((L.total / HEADCOUNT) * 100).toFixed(1)}% of total` }
    const t = L.teams[hover.t]
    return { k: t.name, v: t.n, s: `${((t.n / L.total) * 100).toFixed(0)}% of ${L.d.short}` }
  })()

  return (
    <div
      ref={ref}
      role="group"
      aria-label={`${ariaLabel}. ${HEADCOUNT} people in ${layout.length} departments. Use arrow keys to read each department and team.`}
      tabIndex={0}
      onKeyDown={h.onKey}
      onBlur={() => h.setHover(null)}
      style={{ touchAction: 'pan-y' }}
      className={cn('relative mx-auto aspect-square w-full max-w-[400px]', FOCUS_RING)}
    >
      {size > 0 && (
        <svg width={size} height={size} className="anim-fade overflow-visible" role="img" aria-label={ariaLabel} onPointerLeave={h.leave}>
          {/* outer guide ticks every 10 people */}
          {Array.from({ length: Math.round(HEADCOUNT / 4) }, (_, i) => {
            const a = START + (i / (HEADCOUNT / 4)) * TAU
            const major = i % 10 === 0
            const [x0, y0] = polar(cx, cx, r3 + 5, a)
            const [x1, y1] = polar(cx, cx, r3 + (major ? 11 : 8), a)
            return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--fg-4)" strokeOpacity={major ? 0.9 : 0.4} strokeWidth={1} />
          })}
          <circle cx={cx} cy={cx} r={r0 - 7} fill="none" stroke="var(--border-strong)" strokeDasharray="2 4" />

          {layout.map((L, di) => (
            <g key={L.d.id}>
              <path
                d={sectorPath(cx, cx, r0, r1, L.a0, L.a1)}
                fill={L.d.color}
                stroke="var(--surface)"
                strokeWidth={2.5}
                strokeLinejoin="round"
                opacity={active(di) ? 1 : 0.18}
                style={{ transition: 'opacity .2s' }}
                {...h.mark({ d: di })}
              />
              {L.teams.map((t, ti) => (
                <path
                  key={t.name}
                  d={sectorPath(cx, cx, r2, active(di, ti) && hover?.t === ti && hover.d === di ? r3 + 4 : r3, t.a0, t.a1)}
                  fill={teamColor(L.d.color, ti, L.teams.length)}
                  stroke="var(--surface)"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  opacity={active(di, ti) ? 1 : 0.18}
                  style={{ transition: 'opacity .2s' }}
                  {...h.mark({ d: di, t: ti })}
                />
              ))}
              {/* share label on wide department segments */}
              {L.a1 - L.a0 > 0.36 && (() => {
                const [x, y] = polar(cx, cx, (r0 + r1) / 2, (L.a0 + L.a1) / 2)
                return (
                  <text
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="num pointer-events-none fill-white text-[11.5px] font-semibold"
                    opacity={active(di) ? 0.95 : 0.3}
                  >
                    {Math.round((L.total / HEADCOUNT) * 100)}%
                  </text>
                )
              })()}
            </g>
          ))}
          {/* Centre readout for exported images; on screen the HTML block below draws it. */}
          <g className="hidden" aria-hidden>
            <text x={cx} y={cx - 30} textAnchor="middle" fontSize={12} fill="var(--fg-3)">
              {centre.k}
            </text>
            <text x={cx} y={cx + 12} textAnchor="middle" fontSize={38} fill="var(--fg)">
              {centre.v}
            </text>
            <text x={cx} y={cx + 34} textAnchor="middle" fontSize={11.5} fill="var(--fg-3)">
              {centre.s}
            </text>
          </g>
        </svg>
      )}
      <span className="sr-only" aria-live="polite">
        {hover ? `${centre.k}: ${centre.v} people, ${centre.s}` : ''}
      </span>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="flex max-w-[36%] flex-col items-center text-center">
          <span className="truncate text-[12px] font-medium text-fg-3">{centre.k}</span>
          <span className="num mt-0.5 text-[38px] leading-none font-medium tracking-[-0.04em] text-fg">{centre.v}</span>
          <span className="mt-1.5 text-[11.5px] leading-tight text-fg-3">{centre.s}</span>
        </div>
      </div>
    </div>
  )
}

function DeptLegend({ h }: { h: BurstHover }) {
  const { hover } = h
  const max = Math.max(...layout.map((l) => l.total))
  return (
    <div className="flex flex-col" onPointerLeave={h.leave}>
      <div className="mb-1.5 grid grid-cols-[1fr_auto_34px] gap-2.5 px-2 text-[11.5px] font-medium text-fg-3">
        <span>Department</span>
        <span className="text-right">People</span>
        <span className="text-right">QoQ</span>
      </div>
      {layout.map((L, i) => {
        const on = hover?.d === i
        const dim = hover && !on
        return (
          <button
            key={L.d.id}
            type="button"
            {...h.mark({ d: i })}
            onFocus={() => h.setHover({ d: i })}
            onBlur={() => h.setHover(null)}
            className={cn(
              'grid grid-cols-[1fr_auto_44px] items-center gap-3 rounded-lg px-2 py-[7px] text-left transition-[background,opacity]',
              on && 'bg-surface-3',
              dim && 'opacity-45',
            )}
          >
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-[13px] text-fg">
                <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: L.d.color }} />
                <span className="truncate">{L.d.name}</span>
              </span>
              <span className="mt-1.5 ml-[18px] flex h-[3px] gap-px overflow-hidden rounded-full">
                {L.teams.map((t, ti) => (
                  <span
                    key={t.name}
                    className="h-full"
                    style={{ width: `${(t.n / max) * 100}%`, background: teamColor(L.d.color, ti, L.teams.length) }}
                  />
                ))}
              </span>
            </span>
            <span className="num text-right text-[13px] font-semibold text-fg">{L.total}</span>
            <span
              className={cn('num text-right text-[12px] font-medium', L.d.delta > 0 ? 'text-green' : 'text-fg-4')}
            >
              {L.d.delta > 0 ? `+${L.d.delta}` : '—'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
