import { useId } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisY, ChartTooltip, bandScale, formatter, linearScale } from './core'
import { PLOT_FOCUS, tickFormat, autoFormat, crisp, emptyState, ink, signed, signedPct, textW, tint, useActive, useFontsReady, wrapLabel, tipRows } from './util-b'

export interface WaterfallStep {
  label: string
  /**
   * `start`: the opening total (needs `value`; the default for the first step).
   * `delta` (default elsewhere): a signed change.
   * `subtotal` / `total`: the running total so far; `value` is ignored.
   */
  type?: 'start' | 'delta' | 'subtotal' | 'total'
  value?: number
}

export interface WaterfallBar {
  label: string
  type: 'start' | 'delta' | 'subtotal' | 'total'
  /** Level the bar starts from and ends at. Totals start from 0. */
  from: number
  to: number
  /** Signed change (0 for totals). */
  delta: number
  /** Running total after this step. */
  running: number
}

/** Resolve steps into bars with running totals. Also the rows for CSV export. */
export function waterfallToRows(steps: WaterfallStep[]): WaterfallBar[] {
  let run = 0
  return steps.map((s, i) => {
    const type = s.type ?? (i === 0 ? 'start' : 'delta')
    if (type === 'start') {
      run = s.value ?? 0
      return { label: s.label, type, from: 0, to: run, delta: 0, running: run }
    }
    if (type === 'subtotal' || type === 'total') return { label: s.label, type, from: 0, to: run, delta: 0, running: run }
    const from = run
    run += s.value ?? 0
    return { label: s.label, type, from, to: run, delta: s.value ?? 0, running: run }
  })
}

export interface WaterfallProps {
  steps: WaterfallStep[]
  height?: number
  /**
   * `zero` starts the axis at zero. `auto` zooms on the changes when they are small
   * next to the totals, and marks the total bars with an axis break.
   */
  baseline?: 'zero' | 'auto'
  positiveColor?: string
  negativeColor?: string
  totalColor?: string
  /** Signed value pins on each step. */
  showValues?: boolean
  /** Readout strip above the plot with the running total and the change since the start. */
  readout?: boolean
  /** Caption for the running total in the readout strip. */
  runningLabel?: string
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/**
 * Waterfall (bridge) chart: an opening total, positive and negative steps that
 * float from the running total, optional subtotals and a closing total. Dashed
 * connectors carry the level from bar to bar, each step has a signed value pin,
 * totals are hatched, and hovering (or tapping, or the arrow keys) reads out the
 * running total at that step against the axis.
 * Data: `{ label, type?: 'start' | 'delta' | 'subtotal' | 'total', value? }[]`.
 */
export function Waterfall({
  steps,
  height = 360,
  baseline = 'zero',
  positiveColor = 'var(--green)',
  negativeColor = 'var(--red)',
  totalColor = 'var(--fg-2)',
  showValues = true,
  readout = true,
  runningLabel = 'Running total',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Waterfall chart',
}: WaterfallProps) {
  useFontsReady()
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const bars = waterfallToRows(steps)
  const n = bars.length
  const levels = bars.flatMap((b) => [b.from, b.to])
  const fmt = format ?? autoFormat(f, levels, currency, locale)
  const isTotal = (b: WaterfallBar) => b.type !== 'delta'
  const tfmt = tickFormat(f, fmt)

  const stripH = readout ? 46 : 0
  const H = height - stripH
  const padT = 24
  const padB = 40
  const floats = bars.flatMap((b) => (isTotal(b) ? [b.to] : [b.from, b.to]))
  const fMin = Math.min(...floats, Infinity)
  const fMax = Math.max(...floats, -Infinity)
  const zoom = baseline === 'auto' && n > 0 && fMin > 0 && fMin / fMax > 0.45
  const lo = zoom ? Math.max(0, fMin - (fMax - fMin) * 0.45) : Math.min(0, fMin)
  const hi = Math.max(zoom ? fMax : 0, fMax)
  const ys = linearScale([lo, hi + (hi - lo) * 0.04], [H - padB, padT], { zero: !zoom, ticks: Math.max(2, Math.min(6, Math.floor((H - padB - padT) / 48))) })
  const padL = Math.max(...ys.ticks.map((t) => textW(tfmt(t), 11, 400, true)), 20) + 14
  const band = bandScale(n, [padL + 6, Math.max(padL + 30, width - 4)], 0)
  const bw = Math.max(6, Math.min(58, Math.round(band.step * 0.62)))
  const bx = (i: number) => Math.round(band(i) + (band.step - bw) / 2)
  const base = ys.domain[0]

  const { active, pointer, keys } = useActive(ref, n, (p) => (p.x < padL || p.y < stripH ? null : band.indexAt(p.x)))

  if (!n) return emptyState(emptyLabel, height)

  const start = bars[0].running
  const shown = active != null ? bars[active] : bars[n - 1]
  const change = shown.running - start
  const colorOf = (b: WaterfallBar) => (isTotal(b) ? totalColor : b.delta >= 0 ? positiveColor : negativeColor)
  const a = active != null ? bars[active] : null

  return (
    <div role="figure" aria-label={ariaLabel} className={cn('w-full', className)}>
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. Use the arrow keys to read each step.`}
        className={cn('relative w-full select-none', PLOT_FOCUS)}
        style={{ height, ...pointer.style }}
      >
        {readout && (
          <div className="flex h-[38px] items-end justify-between gap-4" aria-hidden>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-medium text-fg-3">{active != null && !isTotal(shown) ? `${runningLabel} after ${shown.label}` : active != null ? shown.label : runningLabel}</div>
              <div className="num text-[20px] leading-6 font-semibold tracking-tight text-fg">{fmt(shown.running)}</div>
            </div>
            {change !== 0 && (
              <div className="flex shrink-0 items-center gap-2 pb-0.5 text-[12px] text-fg-3">
                <span
                  className="num inline-flex h-[22px] items-center rounded-md px-1.5 text-[12px] font-semibold"
                  style={{ color: ink(change > 0 ? positiveColor : negativeColor), background: tint(change > 0 ? positiveColor : negativeColor, 13) }}
                >
                  {signed(change, fmt)}
                  {start ? ` · ${signedPct(f, change / Math.abs(start))}` : ''}
                </span>
                <span className="truncate">vs {bars[0].label}</span>
              </div>
            )}
          </div>
        )}
        {width > 0 && (
          <svg width={width} height={H} className="absolute bottom-0 left-0 block overflow-visible" aria-hidden>
            <defs>
              <pattern id={`${uid}-h`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} y1={0} x2={0} y2={6} stroke={totalColor} strokeWidth={1.4} strokeOpacity={0.55} />
              </pattern>
            </defs>
            {bars.map((_, i) => (
              <rect key={i} x={band(i) + 2} y={4} width={Math.max(0, band.step - 4)} height={H - 6} rx={8} fill={active === i ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
            ))}
            <AxisY scale={ys} x0={padL} x1={width} format={tfmt} />

            {/* connectors */}
            {bars.slice(0, -1).map((b, i) => (
              <line key={i} x1={bx(i) + bw} x2={bx(i + 1)} y1={crisp(ys(b.running))} y2={crisp(ys(b.running))} stroke="var(--fg-4)" strokeDasharray="2 3" className="anim-fade" style={{ animationDelay: `${200 + i * 60}ms` }} />
            ))}

            {bars.map((b, i) => {
              const total = isTotal(b)
              const yA = ys(total ? (zoom ? base : 0) : b.from)
              const yB = ys(b.to)
              const top = Math.round(Math.min(yA, yB))
              const h = Math.max(2, Math.round(Math.abs(yB - yA)))
              const c = colorOf(b)
              const up = total ? b.to >= 0 : b.delta >= 0
              const dim = active != null && active !== i
              const pin = total ? fmt(b.to) : signed(b.delta, fmt)
              const pinFits = textW(pin, 11.5, 600, true) <= band.step - 2
              const lines = wrapLabel(b.label, band.step - 6, 11, 2, total ? 500 : 400)
              return (
                <g key={b.label + i} opacity={dim ? 0.55 : 1} style={{ transition: 'opacity .15s' }}>
                  <g className="anim-grow-y" style={{ transformBox: 'fill-box', transformOrigin: up ? 'bottom' : 'top', animationDelay: `${i * 60}ms` }}>
                    {total ? (
                      <>
                        <rect x={bx(i)} y={top} width={bw} height={h} rx={3} fill={tint(totalColor, 9)} />
                        <rect x={bx(i)} y={top} width={bw} height={h} rx={3} fill={`url(#${uid}-h)`} />
                        <rect x={bx(i) + 0.5} y={top + 0.5} width={bw - 1} height={Math.max(1, h - 1)} rx={2.5} fill="none" stroke={totalColor} strokeOpacity={0.5} />
                        <rect x={bx(i)} y={up ? top : top + h - 2.5} width={bw} height={2.5} rx={1.25} fill={b.type === 'subtotal' ? totalColor : 'var(--fg)'} />
                        {zoom && h > 26 && <path d={`M${bx(i) - 2},${top + h - 9}l${bw + 4},-6`} stroke="var(--surface)" strokeWidth={3.5} />}
                      </>
                    ) : (
                      <rect x={bx(i)} y={top} width={bw} height={h} rx={3} fill={c} />
                    )}
                  </g>
                  {showValues && (pinFits || total || active === i) && (
                    <text
                      x={bx(i) + bw / 2}
                      y={up ? top - 7 : top + h + 15}
                      textAnchor="middle"
                      className="num anim-fade text-[11.5px] font-semibold"
                      fill={total ? 'var(--fg)' : ink(c, 82)}
                      stroke="var(--surface)"
                      strokeWidth={active === i ? 0 : 3}
                      paintOrder="stroke"
                      style={{ animationDelay: `${300 + i * 60}ms` }}
                    >
                      {pin}
                    </text>
                  )}
                  {lines.map((l, j) => (
                    <text key={j} x={band(i) + band.step / 2} y={H - padB + 17 + j * 13} textAnchor="middle" className={cn('text-[11px]', total ? 'fill-fg-2 font-medium' : 'fill-fg-3')}>
                      {l}
                    </text>
                  ))}
                </g>
              )
            })}

            {/* running-total guide */}
            {a && active != null && (
              <g>
                <line x1={padL} x2={width} y1={crisp(ys(a.running))} y2={crisp(ys(a.running))} stroke="var(--fg-2)" strokeDasharray="1 3" />
                {(() => {
                  const t = fmt(a.running)
                  const w = textW(t, 11, 600, true) + 12
                  const y = Math.round(ys(a.running))
                  return (
                    <g>
                      <rect x={padL - 6 - w} y={y - 9} width={w} height={18} rx={5} fill="var(--invert)" />
                      <text x={padL - 6 - w / 2} y={y + 4} textAnchor="middle" className="num text-[11px] font-semibold" fill="var(--invert-fg)">
                        {t}
                      </text>
                    </g>
                  )
                })()}
              </g>
            )}
          </svg>
        )}

        {a && active != null && width > 0 && (
          <ChartTooltip
            x={bx(active) + bw}
            y={stripH + Math.max(70, Math.min(H - 70, (ys(a.from) + ys(a.to)) / 2))}
            containerWidth={width}
            width={190}
            title={a.label}
            rows={tipRows(
              isTotal(a)
                ? [
                    { label: a.type === 'start' ? 'Opening' : a.type === 'subtotal' ? 'Subtotal' : 'Total', value: fmt(a.running), color: totalColor },
                    ...(a.type !== 'start' ? [{ label: `vs ${bars[0].label}`, value: signed(a.running - start, fmt), strong: false }] : []),
                  ]
                : [
                    { label: 'Change', value: signed(a.delta, fmt), color: colorOf(a) },
                    ...(start ? [{ label: `Share of ${bars[0].label.toLowerCase()}`, value: signedPct(f, a.delta / Math.abs(start)), strong: false }] : []),
                    { label: 'Before', value: fmt(a.from), strong: false },
                    { label: runningLabel, value: fmt(a.running), strong: false },
                  ]
            )}
          />
        )}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'label', label: 'Step' },
          { key: 'type', label: 'Type', align: 'left' },
          { key: 'delta', label: 'Change', format: (v, r) => (r.type === 'delta' ? signed(v as number, fmt) : '–') },
          { key: 'running', label: runningLabel, format: (v) => fmt(v as number) },
        ]}
        rows={bars as unknown as Record<string, unknown>[]}
      />
    </div>
  )
}
