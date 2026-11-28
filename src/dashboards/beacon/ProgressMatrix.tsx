import { useState, type PointerEvent } from 'react'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { Flag, Target } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { fmt } from '@/lib/format'
import { DAYS, GOAL, LAUNCH, MONO, dayLabel, dayLong, impact, total } from './data'

const MAX = 300_000
const ROWS = 16
const GAP = 3
const TOTAL_C = 'var(--accent)'
export const IMPACT_C = 'color-mix(in oklab, var(--teal) 55%, var(--lime))'

/** Flat rows (one per day) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function progressMatrixToRows() {
  return Array.from({ length: DAYS }, (_, i) => ({
    day: dayLabel(i),
    total: total[i],
    impact: impact[i],
    influencedPct: +((impact[i] / total[i]) * 100).toFixed(2),
    goalMet: total[i] >= GOAL,
    release: i >= LAUNCH ? 'v2' : 'v1',
  }))
}

/**
 * Bespoke dot-matrix: each day is a column of square cells filled to
 * revenue. The influenced share sits at the base in a second hue, with
 * a dashed daily goal and a launch annotation.
 *
 * Hover or tap a day (drag to scrub on touch); focus + ←/→ steps through days.
 * Comfortable up to ~90 day columns at full width.
 */
export function ProgressMatrix({
  showTotal,
  showImpact,
  height = 268,
  ariaLabel = 'Daily revenue matrix',
}: {
  showTotal: boolean
  showImpact: boolean
  height?: number
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [pointer, setHover] = useState<number | null>(null)
  const nav = useChartHover(DAYS)
  const hover = pointer ?? nav.key?.i ?? null

  const padL = 50
  const padT = 34
  const padB = 26
  const innerW = Math.max(0, width - padL - 4)
  const gridH = height - padT - padB
  const size = Math.max(
    3,
    Math.min((innerW - GAP * (DAYS - 1)) / DAYS, (gridH - GAP * (ROWS - 1)) / ROWS),
  )
  const stepX = (innerW - size) / (DAYS - 1)
  const stepY = (gridH - size) / (ROWS - 1)
  const colX = (c: number) => padL + c * stepX
  const rowY = (k: number) => padT + gridH - size - k * stepY
  const valY = (v: number) => padT + gridH - (v / MAX) * gridH
  const rx = Math.min(2.2, size / 4)

  const goalY = valY(GOAL)
  const launchX = colX(LAUNCH) + size / 2
  const labels = [0, 7, 14, 21, 28, 35, 42, 49, DAYS - 1]
  const colAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const sx = e.currentTarget.offsetWidth ? r.width / e.currentTarget.offsetWidth : 1
    const x = (e.clientX - r.left) / (sx || 1)
    return Math.max(0, Math.min(DAYS - 1, Math.round((x - padL - size / 2) / (stepX || 1))))
  }

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${DAYS} days, ${dayLabel(0)} to ${dayLabel(DAYS - 1)}. Goal ${fmt.usdShort(GOAL)} a day. Use arrow keys to read days.`}
      tabIndex={0}
      className={cn('relative w-full select-none', FOCUS_RING)}
      style={{ height, touchAction: 'pan-y' }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse') setHover(colAt(e))
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' && e.buttons > 0) setHover(colAt(e))
        else if (e.pointerType === 'mouse' && nav.key) nav.bind.onBlur()
      }}
      onKeyDown={(e) => {
        // Escape clears the readout first; with nothing selected it reaches the page.
        if (e.key === 'Escape' && hover != null) e.stopPropagation()
        setHover(null)
        nav.bind.onKeyDown(e)
      }}
      onBlur={() => {
        setHover(null)
        nav.bind.onBlur()
      }}
    >
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'day', label: 'Day' },
          { key: 'total', label: 'Total', align: 'right', format: (v) => fmt.usd(v as number) },
          { key: 'impact', label: 'Impact', align: 'right', format: (v) => fmt.usd(v as number) },
          { key: 'influencedPct', label: 'Influenced', align: 'right', format: (v) => `${(v as number).toFixed(1)}%` },
        ]}
        rows={progressMatrixToRows()}
      />
      {width > 0 && (
        <svg width={width} height={height} className="block">
          {/* y axis */}
          {[0, 100_000, ...(showTotal ? [] : [200_000]), 300_000].map((v) => (
            <text
              key={v}
              x={padL - 14}
              y={v === 0 ? rowY(0) + size / 2 + 3.5 : valY(v) + 3.5}
              textAnchor="end"
              className="num fill-fg-3 text-[11px]"
              style={{ fontFamily: MONO }}
            >
              {v === 0 ? '$0' : `$${v / 1000}K`}
            </text>
          ))}

          {/* launch band */}
          <rect
            x={colX(LAUNCH) - GAP}
            y={padT - 6}
            width={size + GAP * 2}
            height={gridH + 6}
            rx={4}
            fill="color-mix(in oklab, var(--accent) 12%, transparent)"
            stroke="color-mix(in oklab, var(--accent) 55%, transparent)"
            strokeDasharray="2 3"
          />
          {/* post-launch tint */}
          <rect
            x={colX(LAUNCH) + size + GAP}
            y={padT - 6}
            width={colX(DAYS - 1) + size - colX(LAUNCH) - size - GAP + 2}
            height={gridH + 6}
            rx={4}
            fill="color-mix(in oklab, var(--accent) 3.5%, transparent)"
          />

          {Array.from({ length: DAYS }, (_, c) => {
            const t = showTotal ? (total[c] / MAX) * ROWS : 0
            const im = showImpact ? Math.max(1, Math.round((impact[c] / MAX) * ROWS)) : 0
            const full = Math.floor(t)
            const frac = t - full
            const dim = hover != null && hover !== c
            const x = colX(c)
            return (
              <g
                key={c}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(c)}
                style={{ opacity: dim ? 0.42 : 1, transition: 'opacity 120ms' }}
              >
                <rect x={x - GAP / 2} y={padT - 6} width={size + GAP} height={gridH + 6} fill="transparent" />
                {Array.from({ length: ROWS }, (_, k) => {
                  const isImpact = k < im
                  const on = k < full || (k === full && frac > 0.12)
                  let fill = 'var(--surface-3)'
                  let opacity = 1
                  if (isImpact) fill = IMPACT_C
                  else if (on) {
                    fill = TOTAL_C
                    if (k === full) opacity = 0.35 + frac * 0.5
                  }
                  return (
                    <rect
                      key={k}
                      x={x}
                      y={rowY(k)}
                      width={size}
                      height={size}
                      rx={rx}
                      fill={fill}
                      opacity={opacity}
                      className={isImpact || on ? 'anim-fade' : undefined}
                      style={isImpact || on ? { animationDelay: `${c * 9 + k * 14}ms` } : undefined}
                    />
                  )
                })}
              </g>
            )
          })}

          {/* goal line */}
          {showTotal && (
            <g pointerEvents="none">
              <line
                x1={padL - 4}
                x2={colX(DAYS - 1) + size}
                y1={goalY}
                y2={goalY}
                stroke="var(--fg-2)"
                strokeOpacity={0.75}
                strokeDasharray="5 4"
                strokeWidth={1.25}
              />
            </g>
          )}

          {/* x labels */}
          {labels.map((i) => (
            <text
              key={i}
              x={colX(i) + size / 2}
              y={height - 6}
              textAnchor={i === DAYS - 1 ? 'end' : i === 0 ? 'start' : 'middle'}
              className={cn('num text-[11px]', i === LAUNCH ? 'fill-fg' : 'fill-fg-3')}
              style={{ fontFamily: MONO }}
              dx={i === DAYS - 1 ? size / 2 : i === 0 ? -size / 2 : 0}
            >
              {dayLabel(i)}
            </text>
          ))}

          {/* Annotations for exported SVG/PNG only (HTML pins show on screen). */}
          <g className="hidden" aria-hidden>
            <text x={launchX} y={16} textAnchor="middle" fontSize={11.5} fontWeight={500} fill="var(--fg)">
              Welcome flow v2 launched · {dayLabel(LAUNCH)}
            </text>
            {showTotal && (
              <text x={padL - 10} y={goalY + 3.5} textAnchor="end" fontSize={10} fontWeight={600} fill="var(--fg)">
                {GOAL / 1000}K
              </text>
            )}
          </g>
        </svg>
      )}

      {/* Launch annotation pin */}
      {width > 0 && (
        <div
          className="pointer-events-none absolute top-0 flex -translate-x-1/2 flex-col items-center"
          style={{ left: launchX }}
        >
          <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-[color-mix(in_oklab,var(--accent)_45%,transparent)] bg-[color-mix(in_oklab,var(--accent)_16%,var(--surface))] pr-2.5 pl-1 text-[11.5px] font-medium whitespace-nowrap text-fg shadow-pop">
            <span className="grid size-4 place-items-center rounded-full bg-accent text-white">
              <Flag size={9} strokeWidth={2.6} />
            </span>
            Welcome flow v2 launched
            <span className="num text-fg-3" style={{ fontFamily: MONO }}>
              {dayLabel(LAUNCH)}
            </span>
          </span>
        </div>
      )}

      {/* Goal tag */}
      {width > 0 && showTotal && (
        <span
          className="pointer-events-none absolute inline-flex h-[18px] -translate-y-1/2 items-center gap-1 rounded-[5px] border border-border-strong bg-surface px-1 text-[10px] font-semibold text-fg shadow-btn"
          style={{ top: goalY, right: width - padL + 6, fontFamily: MONO }}
        >
          <Target size={9} strokeWidth={2.6} />
          {GOAL / 1000}K
        </span>
      )}

      {hover != null && width > 0 && (
        <MatrixTip
          x={colX(hover) + size / 2}
          y={Math.max(padT + 40, valY(total[hover]))}
          width={width}
          i={hover}
        />
      )}
    </div>
  )
}

function MatrixTip({ x, y, width, i }: { x: number; y: number; width: number; i: number }) {
  const flip = x > width - 210
  const share = (impact[i] / total[i]) * 100
  const hitGoal = total[i] >= GOAL
  return (
    <div
      className="pointer-events-none absolute z-30 w-[200px] rounded-xl border border-border bg-surface p-3 shadow-pop"
      style={{ left: x, top: y, transform: `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)` }}
    >
      <div className="flex items-center justify-between text-[11.5px]">
        <span className="font-medium text-fg-2">{dayLong(i)}</span>
        {i >= LAUNCH ? (
          <span className="rounded bg-[color-mix(in_oklab,var(--accent)_14%,transparent)] px-1 text-[10px] font-semibold text-accent">v2</span>
        ) : (
          <span className="rounded bg-surface-3 px-1 text-[10px] font-semibold text-fg-3">v1</span>
        )}
      </div>
      <div className="mt-2 flex flex-col gap-1.5 text-[12.5px]">
        <Row color={TOTAL_C} label="Total" value={fmt.usd(total[i])} />
        <Row color={IMPACT_C} label="Impact" value={fmt.usd(impact[i])} />
      </div>
      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full" style={{ width: `${share}%`, background: IMPACT_C }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-fg-3">
        <span>{share.toFixed(1)}% influenced</span>
        <span className={hitGoal ? 'text-green' : ''}>{hitGoal ? 'Goal met' : `${fmt.usdShort(GOAL - total[i])} to goal`}</span>
      </div>
    </div>
  )
}

function Row({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-1.5 text-fg-2">
        <span className="size-2 rounded-[2px]" style={{ background: color }} />
        {label}
      </span>
      <span className="num font-semibold text-fg">{value}</span>
    </div>
  )
}
