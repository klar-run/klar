import { useId, useState, type PointerEvent } from 'react'
import { Tooltip } from '@/components/charts'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { bridge, START_MRR, type BridgeStep } from './data'

const LO = 420
const HI = 510
const TICKS = [420, 450, 480, 510]

const tone = {
  total: 'var(--accent)',
  up: 'var(--green)',
  down: 'var(--red)',
}

const baseMoney = (v: number) => `$${Math.abs(v).toFixed(1)}K`

/** Flat rows (one per step, values in $K MRR) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function mrrBridgeToRows(steps: BridgeStep[] = bridge) {
  let level = 0
  return steps.map((s) => {
    level = s.kind === 'total' ? s.value : +(level + s.value).toFixed(1)
    return { step: s.label, kind: s.kind, valueK: s.value, accounts: s.accounts, runningMrrK: level, note: s.note }
  })
}

/**
 * MRR bridge: floating waterfall on a broken axis (420K → 510K) so that
 * $2K movements stay legible next to a $450K base. Totals are hatched and
 * carry a zig-zag break mark; steps float between dashed connectors.
 *
 * Hover, tap (drag to scrub) or focus + arrow keys reads a step. Comfortable
 * with 4–12 steps; the axis range is fixed to the example data.
 */
export function MrrBridge({
  height = 300,
  className,
  locale,
  currency,
  ariaLabel = 'MRR bridge, October to November',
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
  const [pointer, setHover] = useState<number | null>(null)
  const nav = useChartHover(bridge.length)
  const hover = pointer ?? nav.key?.i ?? null
  const lf = locale || currency ? formatter(locale, currency) : null
  const money = (v: number) => (lf ? lf.currencyCompact(Math.abs(v) * 1000) : baseMoney(v))
  const tick = (t: number) => (lf ? lf.currencyCompact(t * 1000) : <>${t}K</>)

  const padL = 46
  const padR = 6
  const padT = 40
  const padB = 46
  const innerW = Math.max(0, width - padL - padR)
  const innerH = height - padT - padB
  const n = bridge.length
  const slot = innerW / n
  const bw = Math.min(68, slot * 0.58)
  const y = (v: number) => padT + innerH - ((v - LO) / (HI - LO)) * innerH
  const cx = (i: number) => padL + slot * i + slot / 2

  // running levels
  const bars: Array<(typeof bridge)[number] & { from: number; to: number; top: number; bottom: number }> = []
  for (let i = 0, level = 0; i < bridge.length; i++) {
    const s = bridge[i]
    if (s.kind === 'total') {
      level = s.value
      bars.push({ ...s, from: LO, to: s.value, top: s.value, bottom: LO })
      continue
    }
    const from = level
    level = +(level + s.value).toFixed(1)
    bars.push({ ...s, from, to: level, top: Math.max(from, level), bottom: Math.min(from, level) })
  }

  const h = hover != null ? bars[hover] : null
  const slotAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const sx = e.currentTarget.offsetWidth ? r.width / e.currentTarget.offsetWidth : 1
    return Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / (sx || 1) - padL) / (slot || 1))))
  }
  const signed = (b: { kind: string; value: number }) => (b.kind === 'total' ? money(b.value) : `${b.value > 0 ? '+' : '−'}${money(b.value)}`)

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${money(bars[0]?.value ?? 0)} to ${money(bars[n - 1]?.value ?? 0)}. Use arrow keys to read each step.`}
      tabIndex={0}
      className={cn('relative w-full select-none', FOCUS_RING, className)}
      style={{ height, touchAction: 'pan-y' }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerDown={(e) => e.pointerType !== 'mouse' && setHover(slotAt(e))}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' && e.buttons > 0) setHover(slotAt(e))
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
          { key: 'step', label: 'Step' },
          { key: 'valueK', label: 'Change', align: 'right', format: (v, r) => signed({ kind: r.kind as string, value: v as number }) },
          { key: 'accounts', label: 'Accounts', align: 'right' },
          { key: 'runningMrrK', label: 'Running MRR', align: 'right', format: (v) => money(v as number) },
        ]}
        rows={mrrBridgeToRows()}
      />
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            <pattern id={`${gid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="color-mix(in oklab, var(--accent) 16%, var(--surface))" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="color-mix(in oklab, var(--accent) 55%, transparent)" strokeWidth="2" />
            </pattern>
            <linearGradient id={`${gid}-up`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--green)" />
              <stop offset="1" stopColor="color-mix(in oklab, var(--green) 72%, var(--surface))" />
            </linearGradient>
            <linearGradient id={`${gid}-down`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="color-mix(in oklab, var(--red) 72%, var(--surface))" />
              <stop offset="1" stopColor="var(--red)" />
            </linearGradient>
          </defs>

          {/* grid + axis */}
          {TICKS.map((t, i) => (
            <g key={t}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--border)"
                strokeDasharray={i === 0 ? undefined : '3 4'}
              />
              <text x={padL - 10} y={y(t) + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {tick(t)}
              </text>
            </g>
          ))}
          {/* axis break mark */}
          <g transform={`translate(${padL - 4}, ${y(LO) - 14})`} stroke="var(--fg-4)" strokeWidth="1.3" strokeLinecap="round">
            <path d="M-6,3 L2,-1" />
            <path d="M-6,7 L2,3" />
          </g>

          {/* start-level reference */}
          <line
            x1={cx(0)}
            x2={cx(n - 1)}
            y1={y(START_MRR)}
            y2={y(START_MRR)}
            stroke="var(--accent)"
            strokeOpacity={0.35}
            strokeDasharray="1 4"
            strokeLinecap="round"
            strokeWidth={1.5}
          />

          {/* connectors */}
          {bars.slice(0, -1).map((b, i) => {
            const lvl = b.kind === 'total' ? b.to : b.to
            return (
              <line
                key={`c${i}`}
                x1={cx(i) + bw / 2}
                x2={cx(i + 1) - bw / 2}
                y1={y(lvl)}
                y2={y(lvl)}
                stroke="var(--fg-3)"
                strokeOpacity={0.7}
                strokeDasharray="3 3"
              />
            )
          })}

          {/* bars */}
          {bars.map((b, i) => {
            const x = cx(i) - bw / 2
            const top = y(b.top)
            const hgt = Math.max(3, y(b.bottom) - top)
            const dim = hover != null && hover !== i
            const fill =
              b.kind === 'total' ? `url(#${gid}-hatch)` : b.kind === 'up' ? `url(#${gid}-up)` : `url(#${gid}-down)`
            return (
              <g
                key={b.key}
                style={{ opacity: dim ? 0.32 : 1, transition: 'opacity .2s' }}
              >
                <rect
                  x={x}
                  y={top}
                  width={bw}
                  height={hgt}
                  rx={b.kind === 'total' ? 8 : 6}
                  fill={fill}
                  stroke={b.kind === 'total' ? 'color-mix(in oklab, var(--accent) 45%, transparent)' : 'none'}
                  className="anim-grow-y"
                  style={{
                    transformBox: 'fill-box',
                    transformOrigin: b.kind === 'down' ? 'top' : 'bottom',
                    animationDelay: `${i * 70}ms`,
                  }}
                />
                {b.kind === 'total' && (
                  <>
                    <rect x={x} y={top} width={bw} height={4} rx={2} fill="var(--accent)" />
                    {/* zig-zag axis break across the total bar */}
                    <path
                      d={zigzag(x - 2, x + bw + 2, y(LO) - 12)}
                      fill="none"
                      stroke="var(--surface)"
                      strokeWidth={4}
                      strokeLinejoin="round"
                    />
                  </>
                )}
              </g>
            )
          })}

          {/* hover hit areas */}
          {bars.map((b, i) => (
            <rect
              key={`h${b.key}`}
              x={padL + slot * i}
              y={padT - 30}
              width={slot}
              height={innerH + 30}
              fill={hover === i ? 'color-mix(in oklab, var(--fg) 3%, transparent)' : 'transparent'}
              rx={10}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
            />
          ))}

          {/* Value pins and step labels for exported SVG/PNG only (HTML shows on screen). */}
          <g className="hidden" aria-hidden>
            {bars.map((b, i) => (
              <g key={`x${b.key}`}>
                <text x={cx(i)} y={y(b.top) - 14} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={b.kind === 'total' ? 'var(--fg)' : tone[b.kind]}>
                  {signed(b)}
                </text>
                <text x={cx(i)} y={padT + innerH + 24} textAnchor="middle" fontSize={12.5} fontWeight={500} fill="var(--fg-2)">
                  {b.label}
                </text>
                <text x={cx(i)} y={padT + innerH + 39} textAnchor="middle" fontSize={11} fill="var(--fg-3)">
                  {b.accounts} {b.accounts === 1 && b.kind !== 'total' ? 'acct' : 'accts'}
                </text>
              </g>
            ))}
          </g>
        </svg>
      )}

      {/* value pins */}
      {width > 0 &&
        bars.map((b, i) => {
          const isTotal = b.kind === 'total'
          const c = tone[b.kind]
          return (
            <div
              key={`p${b.key}`}
              className="anim-fade pointer-events-none absolute -translate-x-1/2 -translate-y-full"
              style={{ left: cx(i), top: y(b.top) - 8, animationDelay: `${300 + i * 70}ms` }}
            >
              <span
                className={cn(
                  'num relative flex h-[22px] items-center rounded-full px-2 text-[11.5px] font-semibold whitespace-nowrap',
                  isTotal ? 'bg-invert text-invert-fg shadow-btn' : 'border border-border bg-surface shadow-btn',
                )}
                style={isTotal ? undefined : { color: `color-mix(in oklab, ${c} 85%, var(--fg))` }}
              >
                {signed(b)}
              </span>
              <span
                className="absolute top-full left-1/2 h-1.5 w-px -translate-x-1/2"
                style={{ background: isTotal ? 'var(--invert)' : 'var(--border-strong)' }}
              />
            </div>
          )
        })}

      {/* x labels */}
      {width > 0 &&
        bars.map((b, i) => (
          <div
            key={`l${b.key}`}
            className="pointer-events-none absolute -translate-x-1/2 text-center"
            style={{ left: cx(i), top: padT + innerH + 10, width: slot }}
          >
            <div className={cn('truncate text-[12.5px] font-medium', hover === i ? 'text-fg' : 'text-fg-2')}>{b.label}</div>
            <div className="num truncate text-[11px] text-fg-3">
              {b.accounts} {b.kind === 'total' ? 'accts' : b.accounts === 1 ? 'acct' : 'accts'}
            </div>
          </div>
        ))}

      {h && hover != null && width > 0 && (
        <Tooltip
          x={cx(hover) + bw / 2 - 4}
          y={y((h.top + h.bottom) / 2)}
          containerWidth={width}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-[3px]" style={{ background: tone[h.kind] }} />
              {h.label} · Nov 2026
            </span>
          }
          rows={[
            { label: h.kind === 'total' ? 'MRR' : 'Movement', value: signed(h) },
            { label: 'Accounts', value: h.accounts },
            ...(h.kind === 'total'
              ? [{ label: 'ARPA', value: lf ? lf.currency(Math.round((h.value * 1000) / h.accounts)) : `$${Math.round((h.value * 1000) / h.accounts).toLocaleString('en-US')}` }]
              : [
                  { label: 'Of Oct MRR', value: lf ? lf.percent(Math.abs(h.value) / START_MRR, 1) : `${((Math.abs(h.value) / START_MRR) * 100).toFixed(1)}%` },
                  { label: 'Running MRR', value: money(h.to) },
                ]),
            { label: <span className="text-fg-3">{h.note}</span>, value: '' },
          ]}
        />
      )}
    </div>
  )
}

function zigzag(x0: number, x1: number, yy: number) {
  const step = 6
  let d = `M${x0},${yy}`
  let up = true
  for (let x = x0 + step; x <= x1 + step; x += step) {
    d += `L${Math.min(x, x1)},${yy + (up ? -3 : 3)}`
    up = !up
  }
  return d
}
