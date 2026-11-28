import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Tooltip } from '@/components/charts'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { flows, planColor, plans, type FlowTarget, type PlanKey } from './data'

const left: PlanKey[] = ['starter', 'growth', 'scale', 'enterprise']
const right: FlowTarget[] = ['starter', 'growth', 'scale', 'enterprise', 'churned']
const label = (k: FlowTarget) => (k === 'churned' ? 'Churned' : plans.find((p) => p.key === k)!.label)
const rank = (k: FlowTarget) => right.indexOf(k)
const kindOf = (f: { from: PlanKey; to: FlowTarget }) =>
  f.to === 'churned' ? 'churn' : f.from === f.to ? 'stay' : rank(f.to) > rank(f.from) ? 'up' : 'down'

type Hover = { type: 'link'; i: number } | { type: 'node'; side: 'l' | 'r'; key: FlowTarget } | null

const moveName: Record<string, string> = { up: 'Upgrade', down: 'Downgrade', churn: 'Churned', stay: 'Retained' }

/** Flat rows (one per flow, MRR in $K) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function planFlowToRows(data: { from: PlanKey; to: FlowTarget; value: number; accounts: number }[] = flows) {
  return data.map((f) => ({ from: label(f.from), to: label(f.to), octMrrK: f.value, accounts: f.accounts, movement: moveName[kindOf(f)] }))
}

/** mouse: hover; touch/pen: tap sets (sticky until the next tap). */
const pick = (set: () => void) => ({
  onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && set(),
  onPointerDown: (e: PointerEvent) => {
    e.stopPropagation()
    set()
  },
})

/**
 * Plan flow ribbons: October plan → November plan, ribbons sized by the
 * account's October MRR. Stay-put flows are quiet; moves and churn are loud.
 *
 * Hover or tap a ribbon or plan; focus + arrow keys step through the flows.
 * Comfortable up to ~6 plans per side (~30 ribbons).
 */
export function PlanFlow({
  height = 300,
  className,
  locale,
  currency,
  ariaLabel = 'Plan flow, October to November',
}: {
  height?: number
  className?: string
  /** Number locale, e.g. 'de-DE'. Default output is en-US. */
  locale?: string
  currency?: string
  ariaLabel?: string
}) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<Hover>(null)
  const lf = locale || currency ? formatter(locale, currency) : null
  const k1 = (v: number) => (lf ? lf.currencyCompact(v * 1000) : `$${v.toFixed(1)}K`)

  const lw = 92
  const rw = 152
  const nw = 9
  const gap = 12
  const xL = lw
  const xR = width - rw - nw
  const total = flows.reduce((a, f) => a + f.value, 0)
  const padT = 4
  const usable = height - padT * 2 - gap * (right.length - 1) - 6
  const k = usable / total

  // node positions
  const lNodes = new Map<PlanKey, { y: number; h: number; v: number }>()
  let yy = padT + (gap * (right.length - left.length)) / 2
  for (const key of left) {
    const v = flows.filter((f) => f.from === key).reduce((a, f) => a + f.value, 0)
    lNodes.set(key, { y: yy, h: v * k, v })
    yy += v * k + gap
  }
  const rNodes = new Map<FlowTarget, { y: number; h: number; v: number }>()
  yy = padT
  for (const key of right) {
    const v = flows.filter((f) => f.to === key).reduce((a, f) => a + f.value, 0)
    if (key === 'churned') yy += 6
    rNodes.set(key, { y: yy, h: v * k, v })
    yy += v * k + gap
  }

  // link offsets
  const sOff = new Map<PlanKey, number>()
  const tOff = new Map<FlowTarget, number>()
  const links = flows.map((f, i) => {
    const s = lNodes.get(f.from)!
    const t = rNodes.get(f.to)!
    const so = sOff.get(f.from) ?? 0
    const to = flows
      .filter((g) => g.to === f.to && left.indexOf(g.from) < left.indexOf(f.from))
      .reduce((a, g) => a + g.value, 0)
    sOff.set(f.from, so + f.value)
    tOff.set(f.to, to + f.value)
    const h = f.value * k
    const sy0 = s.y + so * k
    const ty0 = t.y + to * k
    const x0 = xL + nw
    const x1 = xR
    const xm = (x0 + x1) / 2
    const d = `M${x0},${sy0}C${xm},${sy0} ${xm},${ty0} ${x1},${ty0}L${x1},${ty0 + h}C${xm},${ty0 + h} ${xm},${sy0 + h} ${x0},${sy0 + h}Z`
    return { ...f, i, d, mid: [xm, (sy0 + ty0 + h) / 2] as const, kind: kindOf(f) }
  })

  const active = (l: (typeof links)[number]) => {
    if (!hover) return null
    if (hover.type === 'link') return hover.i === l.i
    return hover.side === 'l' ? l.from === hover.key : l.to === hover.key
  }

  const hl = hover?.type === 'link' ? links[hover.i] : null
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const m = links.length
    const cur = hover?.type === 'link' ? hover.i : null
    let next: number | null | undefined
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = cur == null ? 0 : Math.min(m - 1, cur + 1)
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = cur == null ? m - 1 : Math.max(0, cur - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = m - 1
    else if (e.key === 'Escape') {
      if (!hover) return // let the page handle Escape
      e.stopPropagation()
      next = null
    }
    if (next === undefined) return
    e.preventDefault()
    setHover(next == null ? null : { type: 'link', i: next })
  }

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${links.length} flows from ${left.length} plans. Use arrow keys to read each flow.`}
      tabIndex={0}
      className={cn('relative w-full select-none', FOCUS_RING, className)}
      style={{ height, touchAction: 'pan-y' }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerDown={() => setHover(null)}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'from', label: 'October plan' },
          { key: 'to', label: 'November plan', align: 'left' },
          { key: 'octMrrK', label: 'Oct MRR', align: 'right', format: (v) => k1(v as number) },
          { key: 'accounts', label: 'Accounts', align: 'right' },
          { key: 'movement', label: 'Movement', align: 'left' },
        ]}
        rows={planFlowToRows()}
      />
      {width > 0 && (
        <svg width={width} height={height}>
          <defs>
            {links.map((l) => (
              <linearGradient key={l.i} id={`${gid}-${l.i}`} x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor={planColor[l.from]} />
                <stop offset="1" stopColor={planColor[l.to]} />
              </linearGradient>
            ))}
          </defs>
          {links.map((l) => {
            const a = active(l)
            const base = l.kind === 'stay' ? 0.16 : l.kind === 'churn' ? 0.7 : 0.62
            const op = a == null ? base : a ? 0.85 : 0.06
            return (
              <path
                key={l.i}
                d={l.d}
                fill={`url(#${gid}-${l.i})`}
                fillOpacity={op}
                className="anim-fade"
                style={{ transition: 'fill-opacity .2s', animationDelay: `${l.i * 30}ms` }}
                {...pick(() => setHover({ type: 'link', i: l.i }))}
              />
            )
          })}
          {/* nodes */}
          {left.map((key) => {
            const n = lNodes.get(key)!
            return (
              <rect
                key={key}
                x={xL}
                y={n.y}
                width={nw}
                height={n.h}
                rx={3}
                fill={planColor[key]}
                {...pick(() => setHover({ type: 'node', side: 'l', key }))}
              />
            )
          })}
          {right.map((key) => {
            const n = rNodes.get(key)!
            return (
              <rect
                key={key}
                x={xR}
                y={n.y}
                width={nw}
                height={Math.max(3, n.h)}
                rx={3}
                fill={planColor[key]}
                {...pick(() => setHover({ type: 'node', side: 'r', key }))}
              />
            )
          })}

          {/* Node labels for exported SVG/PNG only (HTML labels show on screen). */}
          <g className="hidden" aria-hidden>
            {left.map((key) => {
              const n = lNodes.get(key)!
              return (
                <text key={key} x={xL - 10} y={n.y + n.h / 2} textAnchor="end" fontSize={12.5} fontWeight={500} fill="var(--fg)">
                  {label(key)}
                  <tspan x={xL - 10} dy={15} fontSize={11.5} fontWeight={400} fill="var(--fg-3)">
                    {k1(n.v)}
                  </tspan>
                </text>
              )
            })}
            {right.map((key) => {
              const n = rNodes.get(key)!
              return (
                <text key={key} x={xR + nw + 10} y={n.y + Math.max(3, n.h) / 2} fontSize={12.5} fontWeight={500} fill={key === 'churned' ? 'var(--red)' : 'var(--fg)'}>
                  {label(key)}
                  <tspan x={xR + nw + 10} dy={15} fontSize={11.5} fontWeight={400} fill="var(--fg-3)">
                    {k1(n.v)}
                  </tspan>
                </text>
              )
            })}
          </g>
        </svg>
      )}

      {/* labels */}
      {width > 0 &&
        left.map((key) => {
          const n = lNodes.get(key)!
          return (
            <NodeLabel
              key={key}
              side="l"
              style={{ right: width - xL + 10, top: n.y + n.h / 2 }}
              name={label(key)}
              value={n.v}
              format={lf ? k1 : undefined}
              dim={hover?.type === 'node' && !(hover.side === 'l' && hover.key === key)}
              onEnter={() => setHover({ type: 'node', side: 'l', key })}
            />
          )
        })}
      {width > 0 &&
        right.map((key) => {
          const n = rNodes.get(key)!
          const now = key === 'churned' ? null : plans.find((p) => p.key === key)!.mrr
          return (
            <NodeLabel
              key={key}
              side="r"
              style={{ left: xR + nw + 10, top: n.y + Math.max(3, n.h) / 2 }}
              name={label(key)}
              value={n.v}
              format={lf ? k1 : undefined}
              sub={now != null ? `now ${k1(now)}` : '7 accounts'}
              danger={key === 'churned'}
              dim={hover?.type === 'node' && !(hover.side === 'r' && hover.key === key)}
              onEnter={() => setHover({ type: 'node', side: 'r', key })}
            />
          )
        })}

      {hl && (
        <Tooltip
          x={hl.mid[0]}
          y={hl.mid[1]}
          containerWidth={width}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: planColor[hl.from] }} />
              {label(hl.from)} → {label(hl.to)}
            </span>
          }
          rows={[
            { label: 'Oct MRR', value: k1(hl.value) },
            { label: 'Accounts', value: hl.accounts },
            {
              label: 'Movement',
              value: (
                <span
                  style={{
                    color:
                      hl.kind === 'up' ? 'var(--green)' : hl.kind === 'stay' ? 'var(--fg-2)' : 'var(--red)',
                  }}
                >
                  {moveName[hl.kind]}
                </span>
              ),
            },
          ]}
        />
      )}
    </div>
  )
}

function NodeLabel({
  side,
  style,
  name,
  value,
  format,
  sub,
  danger,
  dim,
  onEnter,
}: {
  side: 'l' | 'r'
  style: React.CSSProperties
  name: string
  value: number
  /** Value formatter when a locale is set; default renders `$12.3K`. */
  format?: (v: number) => string
  sub?: string
  danger?: boolean
  dim?: boolean
  onEnter: () => void
}) {
  return (
    <div
      className={cn(
        'absolute -translate-y-1/2 leading-tight transition-opacity',
        side === 'l' ? 'text-right' : 'text-left',
        dim && 'opacity-40',
      )}
      style={style}
      {...pick(onEnter)}
    >
      <div className={cn('text-[12.5px] font-medium whitespace-nowrap', danger ? 'text-red' : 'text-fg')}>{name}</div>
      <div className="num text-[11.5px] whitespace-nowrap text-fg-3">
        {format ? format(value) : <>${value.toFixed(1)}K</>}{sub && side === 'r' ? <span className="text-fg-4"> · {sub}</span> : null}
      </div>
    </div>
  )
}
