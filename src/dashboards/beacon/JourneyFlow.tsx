import { useId, useState, type KeyboardEvent } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { useMeasure } from '@/lib/use-measure'
import { fmt } from '@/lib/format'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { MONO, journey as journeyData } from './data'

export interface JourneyStep {
  id: string
  label: string
  users: number
  /** Why users left before reaching this step (empty for the first step). */
  reason: string
}

/** Flat rows (one per step) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function journeyFlowToRows(steps: JourneyStep[] = journeyData) {
  const base = steps[0]?.users || 1
  return steps.map((s, i) => ({
    step: i + 1,
    label: s.label,
    users: s.users,
    pctOfStart: +((s.users / base) * 100).toFixed(2),
    conversionFromPrev: i ? +((s.users / steps[i - 1].users) * 100).toFixed(2) : null,
    lost: i ? steps[i - 1].users - s.users : 0,
    reason: s.reason,
  }))
}

/**
 * Activation journey: a top-aligned flow where ribbon thickness = users.
 * At each step the users who leave peel downward as red ribbons that
 * dissolve into a labelled sink; conversion chips sit on the main stream.
 *
 * Hover, tap or focus + arrow keys highlight one transition. Comfortable with
 * 3–8 steps (labels need ~140px per step).
 */
export function JourneyFlow({
  height = 340,
  steps = journeyData,
  locale,
  currency,
  ariaLabel = 'Activation journey',
}: {
  height?: number
  /** Funnel steps, first = entry. Defaults to the Beacon example data. */
  steps?: JourneyStep[]
  /** Number locale, e.g. 'de-DE'. Default output is en-US. */
  locale?: string
  currency?: string
  ariaLabel?: string
}) {
  const journey = steps
  const gid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const lf = locale || currency ? formatter(locale, currency) : null
  const int = (v: number) => (lf ? lf.number(v) : fmt.int(v))
  const p1 = (v: number) => (lf ? lf.number(v, 1) : v.toFixed(1))

  const n = journey.length
  const top = 86
  const maxT = 128
  const k = maxT / journey[0].users
  const bw = 6
  const goalW = 172
  const span = (width - goalW - bw) / (n - 1)
  const xs = journey.map((_, i) => i * span)
  const hs = journey.map((s) => s.users * k)
  const sinkY = height - 62
  const base = journey[0].users

  const segs = journey.slice(0, -1).map((s, i) => {
    const next = journey[i + 1]
    const xa = xs[i] + bw
    const xb = xs[i + 1]
    const L = xb - xa
    const y1 = top + hs[i + 1]
    const y2 = top + hs[i]
    const d = y2 - y1
    const sx = xa + L * 0.36
    const outer = sx + d / 2
    const inner = sx - d / 2
    const drop =
      `M${xa},${y1}` +
      `C${xa + (outer - xa) * 0.6},${y1} ${outer},${y1 + (sinkY - y1) * 0.4} ${outer},${sinkY}` +
      `L${inner},${sinkY}` +
      `C${inner},${y2 + (sinkY - y2) * 0.4} ${xa + (inner - xa) * 0.6},${y2} ${xa},${y2}Z`
    return {
      i,
      xa,
      xb,
      L,
      y1,
      y2,
      sx,
      drop,
      lost: s.users - next.users,
      conv: (next.users / s.users) * 100,
      reason: next.reason,
    }
  })

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const m = segs.length
    if (!m) return
    let next: number | null | undefined
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = hover == null ? 0 : Math.min(m - 1, hover + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = hover == null ? m - 1 : Math.max(0, hover - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = m - 1
    else if (e.key === 'Escape') {
      if (hover == null) return // let the page handle Escape
      e.stopPropagation()
      next = null
    }
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }
  const cur = hover != null ? segs[hover] : null
  const summary = `${journey.length} steps from ${int(journey[0]?.users ?? 0)} ${journey[0]?.label ?? ''} to ${int(journey[n - 1]?.users ?? 0)} ${journey[n - 1]?.label ?? ''}.`

  return (
    <div
      ref={ref}
      role="figure"
      tabIndex={0}
      aria-label={`${ariaLabel}. ${summary} Use arrow keys to step through transitions.`}
      className={`relative w-full ${FOCUS_RING}`}
      style={{ height, touchAction: 'pan-y' }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerDown={(e) => e.target === e.currentTarget && setHover(null)}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      <span className="sr-only" aria-live="polite">
        {cur ? `${journey[cur.i].label} to ${journey[cur.i + 1].label}: ${p1(cur.conv)}% convert, ${int(cur.lost)} lost (${cur.reason}).` : ''}
      </span>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'label', label: 'Step' },
          { key: 'users', label: 'Users', align: 'right', format: (v) => int(v as number) },
          { key: 'pctOfStart', label: '% of start', align: 'right', format: (v) => `${p1(v as number)}%` },
          { key: 'lost', label: 'Lost', align: 'right', format: (v) => int(v as number) },
          { key: 'reason', label: 'Reason', align: 'left' },
        ]}
        rows={journeyFlowToRows(journey)}
      />
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible">
          <defs>
            <linearGradient id={`${gid}-main`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.42} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.2} />
            </linearGradient>
            <linearGradient id={`${gid}-drop`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--red)" stopOpacity={0.6} />
              <stop offset="55%" stopColor="var(--red)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--red)" stopOpacity={0.04} />
            </linearGradient>
            <linearGradient id={`${gid}-win`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--green)" />
              <stop offset="100%" stopColor="color-mix(in oklab, var(--green) 60%, var(--lime))" />
            </linearGradient>
            <pattern id={`${gid}-lines`} width="8" height="5" patternUnits="userSpaceOnUse">
              <line x1="0" x2="8" y1="0.5" y2="0.5" stroke="var(--fg)" strokeOpacity={0.07} />
            </pattern>
          </defs>

          {/* guide rails */}
          {xs.map((x, i) => (
            <line
              key={i}
              x1={x + bw / 2}
              x2={x + bw / 2}
              y1={top - 8}
              y2={sinkY + 6}
              stroke="var(--border-strong)"
              strokeDasharray="2 4"
            />
          ))}

          {segs.map((s) => {
            const dim = hover != null && hover !== s.i
            return (
              <g
                key={s.i}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(s.i)}
                onPointerDown={() => setHover(s.i)}
                style={{ opacity: dim ? 0.35 : 1, transition: 'opacity 150ms' }}
              >
                <rect x={s.xa} y={top} width={s.L} height={hs[s.i + 1]} fill={`url(#${gid}-main)`} />
                <rect x={s.xa} y={top} width={s.L} height={hs[s.i + 1]} fill={`url(#${gid}-lines)`} />
                <line x1={s.xa} x2={s.xb} y1={top + 0.5} y2={top + 0.5} stroke="var(--accent)" strokeOpacity={0.9} />
                <path d={s.drop} fill={`url(#${gid}-drop)`} />
                <path d={s.drop} fill="none" stroke="var(--red)" strokeOpacity={0.35} strokeWidth={0.75} />
                <rect x={s.sx - (s.y2 - s.y1) / 2 - 4} y={sinkY} width={s.y2 - s.y1 + 8} height={2.5} rx={1.25} fill="var(--red)" />
              </g>
            )
          })}

          {/* nodes */}
          {journey.map((s, i) => {
            const last = i === n - 1
            return (
              <g key={s.id}>
                {last && (
                  <rect
                    x={xs[i] - 6}
                    y={top - 6}
                    width={bw + 12}
                    height={hs[i] + 12}
                    rx={8}
                    fill="color-mix(in oklab, var(--green) 16%, transparent)"
                  />
                )}
                <rect
                  x={xs[i]}
                  y={top}
                  width={bw}
                  height={hs[i]}
                  rx={3}
                  fill={last ? `url(#${gid}-win)` : 'var(--accent)'}
                  className="anim-grow-y"
                  style={{ transformBox: 'fill-box', transformOrigin: 'top', animationDelay: `${i * 80}ms` }}
                />
              </g>
            )
          })}

          {/* Labels for exported SVG/PNG only (HTML labels show on screen). */}
          <g className="hidden" aria-hidden>
            {journey.map((s, i) => {
              const last = i === n - 1
              const x = last ? xs[i] + bw + 18 : xs[i]
              const y0 = last ? top + hs[i] / 2 - 30 : 0
              return (
                <g key={s.id}>
                  <text x={x} y={y0 + 11} fontSize={10.5} fill="var(--fg-3)" fontFamily={MONO} letterSpacing="0.08em">
                    {last ? `STEP ${String(i + 1).padStart(2, '0')} · GOAL` : `STEP ${String(i + 1).padStart(2, '0')}`}
                  </text>
                  <text x={x} y={y0 + 31} fontSize={13.5} fontWeight={500} fill="var(--fg)">
                    {s.label}
                  </text>
                  <text x={x} y={y0 + (last ? 62 : 54)} fontSize={last ? 30 : 21} fontWeight={500} fill="var(--fg)">
                    {int(s.users)}
                    <tspan fontSize={11.5} fontWeight={400} fill="var(--fg-3)" dx={6}>
                      {i === 0 ? 'trials' : `${p1((s.users / base) * 100)}%`}
                    </tspan>
                  </text>
                </g>
              )
            })}
            {segs.map((s) => (
              <g key={s.i}>
                <text x={s.xa + s.L * 0.66} y={top + hs[s.i + 1] / 2 + 4} fontSize={11.5} fontWeight={600} fill="var(--fg)" textAnchor="middle">
                  → {p1(s.conv)}%
                </text>
                <text x={s.sx} y={sinkY + 26} fontSize={13} fontWeight={600} fill="var(--red)" textAnchor="middle">
                  −{int(s.lost)}
                </text>
                <text x={s.sx} y={sinkY + 41} fontSize={11.5} fill="var(--fg-3)" textAnchor="middle">
                  {s.reason}
                </text>
              </g>
            ))}
          </g>
        </svg>
      )}

      {/* step labels */}
      {width > 0 &&
        journey.slice(0, -1).map((s, i) => {
          const pct = (s.users / base) * 100
          return (
            <div key={s.id} className="absolute top-0 flex flex-col" style={{ left: xs[i], width: span - 14 }}>
              <span className="text-[10.5px] tracking-[0.08em] text-fg-3 uppercase" style={{ fontFamily: MONO }}>
                Step {String(i + 1).padStart(2, '0')}
              </span>
              <span className="mt-1 truncate text-[13.5px] font-medium text-fg">{s.label}</span>
              <span className="mt-1 flex items-baseline gap-1.5">
                <span className="num text-[21px] leading-none font-medium tracking-[-0.03em] text-fg">
                  {int(s.users)}
                </span>
                <span className="num text-[11.5px] text-fg-3">{i === 0 ? 'trials' : `${p1(pct)}%`}</span>
              </span>
            </div>
          )
        })}

      {/* goal node label */}
      {width > 0 && (
        <div
          className="absolute flex -translate-y-1/2 flex-col"
          style={{ left: xs[n - 1] + bw + 18, top: top + hs[n - 1] / 2, width: goalW - 22 }}
        >
          <span className="text-[10.5px] tracking-[0.08em] text-fg-3 uppercase" style={{ fontFamily: MONO }}>
            Step 05 · Goal
          </span>
          <span className="mt-1.5 flex items-center gap-1.5 text-[13.5px] font-medium text-fg">
            <span className="grid size-4 place-items-center rounded-full bg-green text-white">
              <Check size={10} strokeWidth={3} />
            </span>
            {journey[n - 1].label}
          </span>
          <span className="num mt-1.5 text-[30px] leading-none font-medium tracking-[-0.04em] text-fg">
            {int(journey[n - 1].users)}
          </span>
          <span className="num mt-1.5 text-[12px] font-medium text-green">
            {p1((journey[n - 1].users / base) * 100)}% of trials
          </span>
          <div className="mt-4 w-full">
            <div className="flex justify-between text-[10.5px] text-fg-3">
              <span>Target</span>
              <span className="num">70%</span>
            </div>
            <div className="relative mt-1.5 h-1.5 rounded-full bg-surface-3">
              <span
                className="anim-grow-x absolute inset-y-0 left-0 rounded-full bg-green"
                style={{ width: `${(journey[n - 1].users / base) * 100}%` }}
              />
              <span className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-fg" style={{ left: '70%' }} />
            </div>
            <div className="num mt-1.5 text-[10.5px] text-fg-3">
              {int(Math.ceil(base * 0.7) - journey[n - 1].users)} users to target
            </div>
          </div>
        </div>
      )}

      {/* conversion chips + sinks */}
      {width > 0 &&
        segs.map((s) => {
          const dim = hover != null && hover !== s.i
          return (
            <div key={s.i} style={{ opacity: dim ? 0.35 : 1, transition: 'opacity 150ms' }}>
              <span
                className="pointer-events-none absolute inline-flex h-6 -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-border-strong bg-surface px-2 text-[11.5px] font-semibold text-fg shadow-pop"
                style={{ left: s.xa + s.L * 0.66, top: top + hs[s.i + 1] / 2 }}
              >
                <ArrowRight size={11} strokeWidth={2.6} className="text-accent" />
                <span className="num">{p1(s.conv)}%</span>
              </span>
              <div
                className="pointer-events-none absolute flex w-[150px] -translate-x-1/2 flex-col items-center text-center"
                style={{ left: s.sx, top: sinkY + 12 }}
              >
                <span className="num text-[13px] font-semibold text-red">−{int(s.lost)}</span>
                <span className="mt-0.5 text-[11.5px] leading-tight text-fg-3">{s.reason}</span>
              </div>
            </div>
          )
        })}
    </div>
  )
}
