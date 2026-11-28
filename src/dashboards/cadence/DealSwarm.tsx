import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Tooltip } from '@/components/charts'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { Avatar } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { deals, stages, type Deal, type Risk } from './data'

// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export const riskColor: Record<Risk, string> = {
  healthy: 'var(--accent)',
  watch: 'var(--amber)',
  risk: 'var(--red)',
}
const riskLabel: Record<Risk, string> = { healthy: 'On track', watch: 'Watch', risk: 'At risk' }

const lanes = stages.filter((s) => s.key !== 'won')
const MAX_DAYS = 72
const STALE = 30
const maxAmount = Math.max(...deals.map((d) => d.amount))
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export const radius = (amount: number) => 2.5 + Math.sqrt(amount / maxAmount) * 10.5

/** Flat rows (one per open deal, amount in $K) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function dealSwarmToRows(data: Deal[] = deals) {
  return data
    .filter((d) => d.stage !== 'won')
    .map((d) => ({ account: d.account, deal: d.name, stage: stages.find((s) => s.key === d.stage)?.label ?? d.stage, amountK: d.amount, daysInStage: d.days, risk: riskLabel[d.risk], owner: d.owner }))
}

/**
 * Deal beeswarm: every open deal as a circle — x = days in current stage,
 * lane = stage, size = amount, colour = risk. Deterministic collision packing.
 *
 * Hover or tap a deal; focus + ←/→ walks deals in a lane, ↑/↓ changes lane.
 * Comfortable up to ~400 deals (packing is O(n²) per lane).
 */
export function DealSwarm({ className, ariaLabel = 'Open deals by stage and days in stage' }: { className?: string; ariaLabel?: string }) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const laneH = 68
  const padL = 128
  const padR = 14
  const axisH = 26
  const height = lanes.length * laneH + axisH
  const iw = Math.max(0, width - padL - padR)
  const x = (d: number) => padL + (Math.min(d, MAX_DAYS) / MAX_DAYS) * iw

  const placed = useMemo(() => {
    if (!width) return [] as (Deal & { cx: number; cy: number; r: number })[]
    const out: (Deal & { cx: number; cy: number; r: number })[] = []
    lanes.forEach((lane, li) => {
      const mid = li * laneH + laneH / 2
      const mine: { cx: number; cy: number; r: number }[] = []
      const list = deals.filter((d) => d.stage === lane.key).sort((a, b) => b.amount - a.amount || a.id - b.id)
      for (const d of list) {
        const r = radius(d.amount)
        const cx = x(d.days)
        const lim = laneH / 2 - r - 1
        let best = 0
        let bestOverlap = Infinity
        for (let s = 0; s <= lim * 2; s++) {
          const dy = s % 2 ? Math.ceil(s / 2) : -s / 2
          const overlap = mine.reduce((acc, o) => {
            const gap = Math.hypot(o.cx - cx, o.cy - (mid + dy)) - (o.r + r + 1.2)
            return gap < 0 ? acc - gap : acc
          }, 0)
          if (overlap === 0) {
            best = dy
            bestOverlap = 0
            break
          }
          if (overlap < bestOverlap) {
            bestOverlap = overlap
            best = dy
          }
        }
        const p = { cx, cy: mid + best, r }
        mine.push(p)
        out.push({ ...d, ...p })
      }
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width])

  const hd = hover != null ? placed.find((p) => p.id === hover) : null
  const byLane = useMemo(() => lanes.map((l) => placed.filter((p) => p.stage === l.key).sort((a, b) => a.cx - b.cx || a.id - b.id)), [placed])
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!placed.length) return
    const li = hd ? lanes.findIndex((l) => l.key === hd.stage) : -1
    const row = li >= 0 ? byLane[li] : []
    const at = hd ? row.findIndex((p) => p.id === hd.id) : -1
    const nearest = (lane: number) => {
      const list = byLane[lane]
      if (!list?.length) return hd?.id ?? null
      const cx = hd?.cx ?? 0
      return list.reduce((b, p) => (Math.abs(p.cx - cx) < Math.abs(b.cx - cx) ? p : b), list[0]).id
    }
    let next: number | null | undefined
    if (e.key === 'Escape') {
      if (hover == null) return // let the page handle Escape
      e.stopPropagation()
      next = null
    }
    else if (!hd && /^Arrow|Home|End/.test(e.key)) next = byLane.find((l) => l.length)?.[0]?.id ?? null
    else if (e.key === 'ArrowRight') next = row[Math.min(row.length - 1, at + 1)]?.id
    else if (e.key === 'ArrowLeft') next = row[Math.max(0, at - 1)]?.id
    else if (e.key === 'ArrowDown') next = nearest(Math.min(lanes.length - 1, li + 1))
    else if (e.key === 'ArrowUp') next = nearest(Math.max(0, li - 1))
    else if (e.key === 'Home') next = row[0]?.id
    else if (e.key === 'End') next = row[row.length - 1]?.id
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${placed.length || deals.length} open deals across ${lanes.length} stages; deals past ${STALE} days are stale. Use arrow keys to read deals.`}
      tabIndex={0}
      className={cn('relative w-full select-none', FOCUS_RING, className)}
      style={{ height, touchAction: 'pan-y' }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerDown={(e) => !(e.target instanceof SVGCircleElement) && setHover(null)}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'account', label: 'Account' },
          { key: 'stage', label: 'Stage', align: 'left' },
          { key: 'amountK', label: 'Amount', align: 'right', format: (v) => `$${v}K` },
          { key: 'daysInStage', label: 'Days in stage', align: 'right' },
          { key: 'risk', label: 'Risk', align: 'left' },
        ]}
        rows={dealSwarmToRows()}
      />
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            <pattern id={`${gid}-stale`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="7" stroke="var(--red)" strokeOpacity={0.12} strokeWidth="1.5" />
            </pattern>
          </defs>
          {/* lanes */}
          {lanes.map((l, i) => (
            <g key={l.key}>
              <rect x={padL - 8} y={i * laneH + 3} width={iw + 16} height={laneH - 6} rx={12} fill={i % 2 ? 'transparent' : 'var(--surface-2)'} />
              <line x1={padL} x2={padL + iw} y1={i * laneH + laneH / 2} y2={i * laneH + laneH / 2} stroke="var(--border)" strokeDasharray="1 5" strokeLinecap="round" />
            </g>
          ))}
          {/* stale zone */}
          <rect x={x(STALE)} y={0} width={padL + iw + 8 - x(STALE)} height={lanes.length * laneH} rx={12} fill={`url(#${gid}-stale)`} />
          <rect x={x(STALE)} y={0} width={padL + iw + 8 - x(STALE)} height={lanes.length * laneH} rx={12} fill="color-mix(in oklab, var(--red) 4%, transparent)" />
          <line x1={x(STALE)} x2={x(STALE)} y1={-6} y2={lanes.length * laneH + 4} stroke="var(--red)" strokeOpacity={0.55} strokeDasharray="4 4" />

          {/* axis */}
          {[0, 10, 20, 30, 40, 50, 60, 70].map((d) => (
            <text key={d} x={x(d)} y={height - 6} textAnchor={d === 0 ? 'start' : 'middle'} className={cn('num text-[11px]', d === STALE ? 'fill-red font-medium' : 'fill-fg-3')}>
              {d === 70 ? '70+ d' : `${d}d`}
            </text>
          ))}

          {/* deals */}
          {placed.map((d, i) => {
            const c = riskColor[d.risk]
            const on = hover === d.id
            const dim = hover != null && !on
            return (
              <circle
                key={d.id}
                cx={d.cx}
                cy={d.cy}
                r={on ? d.r + 2 : d.r}
                fill={`color-mix(in oklab, ${c} ${d.risk === 'healthy' ? 68 : 80}%, transparent)`}
                stroke={on ? 'var(--fg)' : `color-mix(in oklab, ${c} 90%, var(--fg))`}
                strokeOpacity={on ? 1 : 0.55}
                strokeWidth={on ? 2 : 1}
                className="anim-fade"
                style={{ opacity: dim ? 0.4 : 1, transition: 'opacity .15s, r .15s', animationDelay: `${(i % 40) * 12}ms` }}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(d.id)}
                onPointerDown={() => setHover(d.id)}
              />
            )
          })}

          {/* Lane labels and stale tag for exported SVG/PNG only (HTML shows on screen). */}
          <g className="hidden" aria-hidden>
            {lanes.map((l, i) => {
              const stale = deals.filter((d) => d.stage === l.key && d.days > STALE).length
              return (
                <text key={l.key} x={0} y={i * laneH + laneH / 2 - 3} fontSize={13} fontWeight={500} fill="var(--fg)">
                  {l.label}
                  <tspan x={0} dy={16} fontSize={11.5} fontWeight={400} fill="var(--fg-3)">
                    {l.deals} deals · {stale} stale
                  </tspan>
                </text>
              )
            })}
            <text x={x(STALE) + 16} y={-16} fontSize={11} fontWeight={500} fill="var(--red)">
              Stale &gt; 30 days
            </text>
          </g>
        </svg>
      )}

      {/* lane labels */}
      {width > 0 &&
        lanes.map((l, i) => {
          const stale = deals.filter((d) => d.stage === l.key && d.days > STALE).length
          return (
            <div key={l.key} className="pointer-events-none absolute left-0 flex flex-col justify-center" style={{ top: i * laneH, height: laneH, width: padL - 20 }}>
              <div className="text-[13px] font-medium">{l.label}</div>
              <div className="num mt-0.5 text-[11.5px] text-fg-3">
                {l.deals} deals · <span className={stale ? 'text-red' : ''}>{stale} stale</span>
              </div>
            </div>
          )
        })}

      {width > 0 && (
        <span
          className="pointer-events-none absolute flex h-[22px] -translate-y-full items-center gap-1.5 rounded-full border border-red/30 bg-surface px-2 text-[11px] font-medium text-red shadow-btn"
          style={{ left: x(STALE) + 8, top: -10 }}
        >
          Stale &gt; 30 days
        </span>
      )}

      {hd && width > 0 && (
        <Tooltip
          x={hd.cx + hd.r}
          y={hd.cy}
          containerWidth={width}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: riskColor[hd.risk] }} />
              {riskLabel[hd.risk]} · {stages.find((s) => s.key === hd.stage)!.label}
            </span>
          }
          rows={[
            { label: <span className="font-semibold text-fg">{hd.account}</span>, value: `$${hd.amount}K` },
            { label: hd.name, value: '' },
            {
              label: (
                <span className="flex items-center gap-1.5">
                  <Avatar name={hd.owner} size={16} single />
                  {hd.owner}
                </span>
              ),
              value: `${hd.days}d in stage`,
            },
          ]}
        />
      )}
    </div>
  )
}

export function SizeKey() {
  return (
    <span className="flex items-end gap-1.5 text-[11.5px] text-fg-3">
      {[50, 200, 500].map((a) => {
        const r = radius(a)
        return (
          <span key={a} className="flex flex-col items-center gap-0.5">
            <span className="rounded-full border border-fg-4" style={{ width: r * 2, height: r * 2 }} />
            <span className="num text-[10px]">${a}K</span>
          </span>
        )
      })}
    </span>
  )
}
