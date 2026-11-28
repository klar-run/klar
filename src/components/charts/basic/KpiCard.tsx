import { useId, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ChartTooltip, extent, formatter } from './core'
import { PLOT_FOCUS, autoFormat, clamp, ink, monotonePath, signedPct, tint, useActive, tipRows } from './util-b'

export interface KpiCardProps {
  label: string
  value: number
  /** Value in the comparison period; the delta is computed from it. */
  previous?: number
  /** Relative change as a ratio (0.082 = +8.2%). Overrides the one computed from `previous`. */
  delta?: number
  /** Format the change yourself, e.g. in points: `(change) => change.toFixed(1) + ' pts'`. Receives value − previous and the ratio. */
  deltaFormat?: (change: number, ratio: number) => string
  /** A fall is good (costs, churn, response time). */
  invert?: boolean
  /** Text after the delta, e.g. "vs October". The previous value is appended when known. */
  comparison?: string
  /** Trend drawn as a sparkline or mini bars, oldest first. */
  series?: number[]
  /** One label per series point for the readout (dates, weeks). */
  seriesLabels?: string[]
  /** Goal for the `progress` variant (and a target line elsewhere when set). */
  target?: number
  targetLabel?: string
  /**
   * `spark`: figure over a sparkline. `bars`: figure over mini bars. `progress`:
   * figure over a progress track to `target`. `compact`: one row, figure left and
   * a small sparkline right.
   */
  variant?: 'spark' | 'bars' | 'progress' | 'compact'
  icon?: ReactNode
  color?: string
  /** Drop the card surface (border, padding) to place the KPI inside your own container. */
  bare?: boolean
  locale?: string
  currency?: string
  format?: (v: number) => string
  /** Format for series points when they differ from the headline figure. */
  seriesFormat?: (v: number) => string
  className?: string
  ariaLabel?: string
}

/** Rows for CSV export: the headline figures of one or more KPI cards. */
export function kpiCardToRows(cards: Pick<KpiCardProps, 'label' | 'value' | 'previous' | 'delta' | 'target'>[]) {
  return cards.map((c) => ({
    label: c.label,
    value: c.value,
    previous: c.previous ?? null,
    change: c.delta ?? (c.previous ? (c.value - c.previous) / Math.abs(c.previous) : null),
    target: c.target ?? null,
  }))
}

/**
 * KPI card: a label, a big figure, a delta chip that knows whether a rise is
 * good or bad (`invert`), comparison text, and a trend as a sparkline or mini
 * bars, or progress to a target. Four layouts: `spark`, `bars`, `progress` and
 * `compact`. The trend reads out each point on hover, tap or the arrow keys.
 * Data: `value`, optional `previous` / `delta`, `series: number[]`, `target`.
 */
export function KpiCard({
  label,
  value,
  previous,
  delta,
  deltaFormat,
  invert = false,
  comparison,
  series,
  seriesLabels,
  target,
  targetLabel = 'target',
  variant = 'spark',
  icon,
  color = 'var(--accent)',
  bare = false,
  locale,
  currency,
  format,
  seriesFormat,
  className,
  ariaLabel,
}: KpiCardProps) {
  const f = formatter(locale, currency)
  const fmt = format ?? autoFormat(f, [value], currency, locale)
  const sfmt = seriesFormat ?? fmt
  const ratio = delta ?? (previous ? (value - previous) / Math.abs(previous) : undefined)
  const change = previous != null ? value - previous : 0
  const dir = ratio == null ? 0 : Math.abs(ratio) < 0.0005 && Math.abs(change) < 1e-9 ? 0 : ratio > 0 ? 1 : ratio < 0 ? -1 : 0
  const good = dir === 0 ? null : invert ? dir < 0 : dir > 0
  const tone = good == null ? 'var(--fg-3)' : good ? 'var(--green)' : 'var(--red)'
  const deltaText = ratio == null ? null : deltaFormat ? deltaFormat(change, ratio) : signedPct(f, ratio)
  const Arrow = dir > 0 ? ArrowUpRight : dir < 0 ? ArrowDownRight : Minus
  const compText = [comparison, previous != null && variant !== 'compact' ? fmt(previous) : null].filter(Boolean).join(' · ')
  const prog = target ? value / target : 0
  const compact = variant === 'compact'
  const headingId = useId()

  const chip = deltaText != null && (
    <span className="num inline-flex h-[22px] shrink-0 items-center gap-0.5 rounded-md pr-1.5 pl-1 text-[12px] font-semibold" style={{ color: ink(tone, good == null ? 100 : 80), background: tint(tone, 13) }}>
      <Arrow size={13} strokeWidth={2.4} aria-hidden />
      <span className="sr-only">{dir > 0 ? 'Up' : dir < 0 ? 'Down' : 'No change'} </span>
      {deltaText}
      {good != null && <span className="sr-only">, {good ? 'favourable' : 'unfavourable'}</span>}
    </span>
  )

  const trend = series && series.length > 1 && (variant === 'spark' || variant === 'bars' || compact) && (
    <KpiTrend series={series} labels={seriesLabels} kind={variant === 'bars' ? 'bars' : 'line'} color={color} height={compact ? 44 : 56} fmt={sfmt} target={variant === 'bars' ? undefined : target} name={label} />
  )

  return (
    <article
      aria-labelledby={ariaLabel ? undefined : headingId}
      aria-label={ariaLabel}
      className={cn('relative flex min-w-0 flex-col', !bare && 'rounded-2xl border border-border bg-surface p-5 shadow-card', compact && 'flex-row items-center gap-4', className)}
    >
      <div className={cn('min-w-0', compact && 'flex-1')}>
        <div className="flex items-center justify-between gap-2">
          <h4 id={headingId} className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-fg-2">
            {icon && (
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md" style={{ color: ink(color, 85), background: tint(color, 12) }} aria-hidden>
                {icon}
              </span>
            )}
            <span className="truncate">{label}</span>
          </h4>
          {!compact && chip}
        </div>
        <div className={cn('flex items-baseline gap-2', compact ? 'mt-1' : 'mt-3')}>
          <span className={cn('num leading-none font-semibold tracking-tight text-fg', compact ? 'text-[22px]' : 'text-[30px]')}>{fmt(value)}</span>
        </div>
        {compact ? (
          (chip || compText) && (
            <div className="mt-2 flex min-w-0 items-center gap-2">
              {chip}
              {compText && <p className="truncate text-[12.5px] text-fg-3">{compText}</p>}
            </div>
          )
        ) : (
          compText && <p className="mt-2 truncate text-[12.5px] text-fg-3">{compText}</p>
        )}
      </div>

      {variant === 'progress' && target != null && (
        <div className="mt-auto pt-5">
          <div
            role="progressbar"
            aria-label={`${label}: progress to ${targetLabel}`}
            aria-valuenow={Math.round(prog * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={`${f.percent(prog)} of ${fmt(target)}`}
            className="relative h-2 w-full rounded-full bg-surface-3"
          >
            <div className="anim-grow-x h-full rounded-full" style={{ width: `${clamp(prog, 0, 1) * 100}%`, background: prog >= 1 ? 'var(--green)' : color }} />
            {[0.25, 0.5, 0.75].map((q) => (
              <span key={q} className="absolute top-0 h-full w-px bg-surface" style={{ left: `${q * 100}%` }} aria-hidden />
            ))}
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-3 text-[12px] text-fg-3">
            <span className="truncate">
              <span className="num font-semibold text-fg">{f.percent(prog)}</span> of {fmt(target)} {targetLabel}
            </span>
            <span className="num shrink-0">{prog >= 1 ? `+${fmt(value - target)} over` : `${fmt(target - value)} to go`}</span>
          </div>
        </div>
      )}

      {trend && <div className={compact ? 'w-[34%] max-w-[132px] shrink-0' : 'mt-auto pt-4'}>{trend}</div>}
    </article>
  )
}

/** Sparkline or mini bars with a pointer / keyboard readout. */
function KpiTrend({
  series,
  labels,
  kind,
  color,
  height,
  fmt,
  target,
  name,
}: {
  series: number[]
  labels?: string[]
  kind: 'line' | 'bars'
  color: string
  height: number
  fmt: (v: number) => string
  target?: number
  name: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const n = series.length
  const [lo0, hi0] = extent(target != null ? [...series, target] : series)
  const lo = kind === 'bars' ? Math.min(0, lo0) : lo0
  const hi = hi0 === lo ? lo + 1 : hi0
  const padY = kind === 'bars' ? 2 : 6
  const y = (v: number) => padY + (1 - (v - lo) / (hi - lo)) * (height - padY * 2)
  const inset = kind === 'line' ? 5 : 0
  const step = kind === 'line' ? (width - inset * 2) / Math.max(1, n - 1) : width / n
  const x = (i: number) => (kind === 'line' ? inset + i * step : i * step + step / 2)
  const { active, pointer, keys } = useActive(ref, n, (p) => clamp(kind === 'line' ? Math.round((p.x - inset) / (step || 1)) : Math.floor(p.x / (step || 1)), 0, n - 1))
  const pts = series.map((v, i) => [x(i), y(v)] as [number, number])
  const line = monotonePath(pts)
  const bw = Math.max(2, Math.min(14, Math.floor(step - (step > 7 ? 3 : 1))))
  const last = n - 1

  return (
    <div
      ref={ref}
      {...pointer}
      {...keys}
      role="group"
      aria-label={`${name} trend, ${n} points. Use the arrow keys to read each value.`}
      className={cn('relative w-full select-none', PLOT_FOCUS)}
      style={{ height, ...pointer.style }}
    >
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${uid}-a`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity={0.2} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          {kind === 'line' ? (
            <g>
              {target != null && <line x1={0} x2={width} y1={Math.round(y(target)) + 0.5} y2={Math.round(y(target)) + 0.5} stroke="var(--fg-4)" strokeDasharray="3 3" />}
              <path d={`${line}L${x(last)},${height}L${x(0)},${height}Z`} fill={`url(#${uid}-a)`} className="anim-fade" />
              <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="anim-fade" />
              {active != null && <line x1={Math.round(x(active)) + 0.5} x2={Math.round(x(active)) + 0.5} y1={0} y2={height} stroke="var(--border-strong)" />}
              {active == null && <circle cx={x(last)} cy={y(series[last])} r={7.5} fill={tint(color, 18)} />}
              <circle cx={x(active ?? last)} cy={y(series[active ?? last])} r={active != null ? 4 : 3.5} fill={color} stroke="var(--surface)" strokeWidth={2} />
            </g>
          ) : (
            <g>
              <line x1={0} x2={width} y1={height - 0.5} y2={height - 0.5} stroke="var(--border)" />
              {series.map((v, i) => {
                const top = Math.round(Math.min(y(v), y(0)))
                const h = Math.max(2, Math.round(Math.abs(y(v) - y(0))))
                const strong = active != null ? active === i : i === last
                return (
                  <rect
                    key={i}
                    x={Math.round(x(i) - bw / 2)}
                    y={top}
                    width={bw}
                    height={h}
                    rx={Math.min(2, bw / 2)}
                    fill={strong ? color : tint(color, 30)}
                    className="anim-grow-y"
                    style={{ transformBox: 'fill-box', transformOrigin: 'bottom', animationDelay: `${i * 18}ms`, transition: 'fill .12s' }}
                  />
                )
              })}
            </g>
          )}
        </svg>
      )}
      {active != null && width > 0 && (
        <ChartTooltip x={x(active)} y={kind === 'line' ? y(series[active]) : height / 2} containerWidth={width} width={150} title={labels?.[active] ?? `Point ${active + 1} of ${n}`} rows={tipRows([{ label: 'Value', value: fmt(series[active]), color }])} />
      )}
      <ChartDataTable
        caption={`${name} trend`}
        columns={[
          { key: 'period', label: 'Period' },
          { key: 'value', label: name, format: (v) => fmt(v as number) },
        ]}
        rows={series.map((v, i) => ({ period: labels?.[i] ?? String(i + 1), value: v }))}
      />
    </div>
  )
}
