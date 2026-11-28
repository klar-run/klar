import { useId, useState, type KeyboardEvent } from 'react'
import { polar } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { MONO, evalAxes, evalNext, evalPrev } from './data'

const TAU = Math.PI * 2
const NEXT = 'var(--accent)'
const PREV = '#22b8dc'

/** Flat rows (one per eval axis) for CSV export. Scores 0–100. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function evalRadarToRows(axes: readonly string[] = evalAxes, next: readonly number[] = evalNext, prev: readonly number[] = evalPrev): Record<string, unknown>[] {
  return axes.map((a, i) => ({ axis: a, candidate: Math.round(next[i] * 100), baseline: Math.round(prev[i] * 100), delta: Math.round((next[i] - prev[i]) * 100) }))
}

/**
 * Eval radar: circular instrument face with degree ticks, a filled
 * candidate polygon (v3.2) over a dashed baseline (v3.1), and per-axis
 * score + delta readouts.
 *
 * Hover or tap an axis label to highlight its vertex; focus the chart and use
 * ←/→ to step axes, Esc clears. Comfortable with 3–12 axes.
 */
export function EvalRadar({ size = 264, ariaLabel = 'Eval radar: candidate v3.2 against baseline v3.1 per eval axis' }: { size?: number; ariaLabel?: string }) {
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const cx = size / 2
  const cy = size / 2
  const R = size / 2 - 46
  const n = evalAxes.length
  const ang = (i: number) => -Math.PI / 2 + (i / n) * TAU
  const pts = (vals: number[]) => vals.map((v, i) => polar(cx, cy, R * v, ang(i)).join(',')).join(' ')
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (hover == null ? 0 : (hover + 1) % n)
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (hover == null ? n - 1 : (hover - 1 + n) % n)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : e.key === 'Escape' ? null
      : undefined
    if (next === undefined) return
    if (e.key === 'Escape' && hover == null) return
    e.preventDefault()
    if (e.key === 'Escape') e.stopPropagation()
    setHover(next)
  }

  return (
    <>
    <svg
      width={size}
      height={size}
      className="overflow-visible rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent/60"
      role="img"
      aria-label={`${ariaLabel}. Use arrow keys to read each axis.${hover != null ? ` ${evalAxes[hover]}: ${Math.round(evalNext[hover] * 100)}, baseline ${Math.round(evalPrev[hover] * 100)}.` : ''}`}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
      style={{ touchAction: 'pan-y' }}
    >
      <defs>
        <radialGradient id={`${uid}-fill`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={NEXT} stopOpacity={0.08} />
          <stop offset="100%" stopColor={NEXT} stopOpacity={0.42} />
        </radialGradient>
      </defs>

      {/* rings */}
      {[0.25, 0.5, 0.75, 1].map((t) => (
        <circle
          key={t}
          cx={cx}
          cy={cy}
          r={R * t}
          fill={t === 1 ? 'var(--surface-2)' : 'none'}
          stroke="var(--border-strong)"
          strokeDasharray={t === 1 ? undefined : '1 3'}
        />
      ))}
      {/* tick bezel */}
      {Array.from({ length: 72 }, (_, k) => {
        const a = (k / 72) * TAU
        const [x0, y0] = polar(cx, cy, R + 4, a)
        const [x1, y1] = polar(cx, cy, R + (k % 6 === 0 ? 10 : 7), a)
        return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--fg-4)" strokeOpacity={k % 6 === 0 ? 0.9 : 0.45} />
      })}
      {evalAxes.map((_, i) => {
        const [x, y] = polar(cx, cy, R, ang(i))
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border-strong)" />
      })}
      {[0.5, 1].map((t) => (
        <text key={t} x={cx + 3} y={cy - R * t + 10} className="fill-fg-4 text-[9px]" style={{ fontFamily: MONO }}>
          {t * 100}
        </text>
      ))}

      <polygon points={pts(evalPrev)} fill="none" stroke={PREV} strokeWidth={1.4} strokeDasharray="4 3" strokeLinejoin="round" />
      <polygon points={pts(evalNext)} fill={`url(#${uid}-fill)`} stroke={NEXT} strokeWidth={1.8} strokeLinejoin="round" className="anim-fade" />
      {evalNext.map((v, i) => {
        const [x, y] = polar(cx, cy, R * v, ang(i))
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={hover === i ? 4.5 : 3}
            fill="var(--surface)"
            stroke={NEXT}
            strokeWidth={1.8}
          />
        )
      })}

      {evalAxes.map((a, i) => {
        const [x, y] = polar(cx, cy, R + 26, ang(i))
        const cos = Math.cos(ang(i))
        const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end'
        const d = Math.round((evalNext[i] - evalPrev[i]) * 100)
        const sin = Math.sin(ang(i))
        const dy = sin < -0.5 ? -8 : sin > 0.5 ? 6 : -2
        return (
          <g
            key={a}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
            onPointerDown={() => setHover(i)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
            style={{ cursor: 'default' }}
          >
            <text x={x} y={y + dy} textAnchor={anchor} className="fill-fg-2 text-[11px] font-medium">
              {a}
            </text>
            <text x={x} y={y + dy + 13} textAnchor={anchor} className="text-[10.5px]" style={{ fontFamily: MONO }}>
              <tspan className="fill-fg font-semibold">{Math.round(evalNext[i] * 100)}</tspan>
              <tspan dx={4} fill={d >= 0 ? 'var(--green)' : 'var(--red)'}>
                {d >= 0 ? `+${d}` : `−${Math.abs(d)}`}
              </tspan>
            </text>
          </g>
        )
      })}
    </svg>
    <ChartDataTable
      caption={ariaLabel}
      columns={[
        { key: 'axis', label: 'Axis' },
        { key: 'candidate', label: 'v3.2' },
        { key: 'baseline', label: 'v3.1' },
        { key: 'delta', label: 'Delta' },
      ]}
      rows={evalRadarToRows()}
    />
    </>
  )
}

// oxlint-disable-next-line react/only-export-components -- colour constants shared with the legend
export const radarColors = { NEXT, PREV }
