import { useId, useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { normInv, tCdf } from '../science/util'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, extent, formatter, linearScale } from './core'
import { curvePath, exportLegend, fitTicks, ink, nearestIndex, runsOf, useLegend, valueFormat, xModel, xText, yScale, type ChartUnit, type Pt, type XValue } from './util-a'
import { PLOT_FOCUS, clamp, crisp, emptyState, fitLabel, gridX, textW, tint, tipRows, useActive, useFontsReady } from './util-b'

/** One estimate with its interval, e.g. a mean and its 95% confidence limits. */
export interface IntervalPoint {
  estimate: number
  low: number
  high: number
}

export interface IntervalSeries {
  id: string
  label: string
  /** One interval per x position; `null` leaves a gap (band) or an empty slot (error bars). */
  values: (IntervalPoint | null | undefined)[]
  color?: string
}

export interface IntervalPlotProps {
  /** Band mode: positions along the x axis (dates spaced by time). Error-bar mode: one category per row. */
  x: XValue[]
  series: IntervalSeries[]
  /** `band`: lines with a shaded interval over x. `errorbar`: a dot and capped whisker per row and series. */
  mode?: 'band' | 'errorbar'
  /** Band mode: total height. Error-bar mode: derived from `rowHeight` when omitted. */
  height?: number
  /** Error-bar mode: height of one category row. */
  rowHeight?: number
  /** Error-bar mode: offset the series of a row so their whiskers never overlap (default on). */
  dodge?: boolean
  curve?: 'linear' | 'smooth'
  /** A value marked across the plot: a target, a benchmark or zero. */
  reference?: { value: number; label?: string }
  /** Force the value axis to include zero. */
  zero?: boolean
  /** Name of the interval, e.g. "95% CI" or "80% PI". */
  intervalLabel?: string
  /** Name of the point estimate, e.g. "Mean" or "Forecast". */
  estimateLabel?: string
  /** Error-bar mode, one series: print "estimate [low, high]" at the end of each row. */
  showValues?: boolean
  legend?: boolean
  unit?: ChartUnit
  locale?: string
  currency?: string
  /** Overrides every value label. */
  format?: (v: number) => string
  dateFormat?: Intl.DateTimeFormatOptions
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/**
 * Quantile of Student's t distribution with `df` degrees of freedom: the `t` with
 * P(T ≤ t) = p. Bisection on the exact CDF (regularised incomplete beta); above
 * 1,000 degrees of freedom the Cornish–Fisher expansion around the normal quantile
 * is used instead (error below 1e-9 there). Returns NaN outside 0 < p < 1 or df ≤ 0.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function studentTQuantile(p: number, df: number): number {
  if (!(p > 0 && p < 1) || !(df > 0)) return NaN
  if (p === 0.5) return 0
  if (p < 0.5) return -studentTQuantile(1 - p, df)
  if (df > 1000) {
    const z = normInv(p)
    const z3 = z * z * z
    const z5 = z3 * z * z
    return z + (z3 + z) / (4 * df) + (5 * z5 + 16 * z3 + 3 * z) / (96 * df * df)
  }
  let lo = 0
  let hi = 1
  while (tCdf(hi, df) < p && hi < 1e9) {
    lo = hi
    hi *= 2
  }
  for (let i = 0; i < 200 && hi - lo > 1e-13 * hi; i++) {
    const mid = (lo + hi) / 2
    if (tCdf(mid, df) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** A sample's mean with its t-based confidence interval, and the pieces it is built from. */
export interface SampleInterval extends IntervalPoint {
  n: number
  mean: number
  /** Sample standard deviation (n − 1 denominator). */
  sd: number
  /** Standard error of the mean, sd / √n. */
  se: number
  df: number
  /** Critical value t(1 − α/2, n − 1). */
  t: number
}

/**
 * Mean ± t·s/√n: the classic two-sided confidence interval for a mean from raw
 * observations (non-finite values are ignored). `level` is the coverage, 0.95 by
 * default. Needs at least two observations; returns null otherwise.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function intervalFromSamples(samples: number[], level = 0.95): SampleInterval | null {
  const s = samples.filter((v) => Number.isFinite(v))
  const n = s.length
  if (n < 2 || !(level > 0 && level < 1)) return null
  const mean = s.reduce((a, b) => a + b, 0) / n
  const sd = Math.sqrt(s.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1))
  const se = sd / Math.sqrt(n)
  const df = n - 1
  const t = studentTQuantile(1 - (1 - level) / 2, df)
  return { n, mean, sd, se, df, t, estimate: mean, low: mean - t * se, high: mean + t * se }
}

/** Flat rows for CSV export or a data table: one per x position and series, with the interval width. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function intervalPlotToRows(x: XValue[], series: Pick<IntervalSeries, 'label' | 'values'>[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = []
  x.forEach((v, i) => {
    for (const s of series) {
      const p = s.values[i]
      const ok = p != null && Number.isFinite(p.estimate)
      out.push({
        x: xText(v),
        series: s.label,
        estimate: ok ? p.estimate : null,
        low: ok ? p.low : null,
        high: ok ? p.high : null,
        width: ok ? p.high - p.low : null,
      })
    }
  })
  return out
}

const valid = (p: IntervalPoint | null | undefined): p is IntervalPoint => p != null && Number.isFinite(p.estimate) && Number.isFinite(p.low) && Number.isFinite(p.high)

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

/**
 * Interval plot: estimates drawn with their uncertainty. In `band` mode each series
 * is a line over x inside a shaded band from its lower to its upper limit (a
 * forecast with its prediction interval, a weekly mean with its confidence
 * interval). In `errorbar` mode each category is a row with a dot at the estimate
 * and a capped whisker from low to high, the series of a row dodged apart; a
 * reference line marks a target or zero.
 *
 * Data: `x` (dates, numbers or category labels) and `series: { id, label, values:
 * ({ estimate, low, high } | null)[] }[]`, one value per x. `intervalFromSamples`
 * turns raw observations into a mean with its t-based confidence interval.
 *
 * Interaction: hover, tap or use the arrow keys to read the estimate, both limits
 * and the interval width of every series at one x (band) or one row (error bars);
 * Esc clears. The legend highlights and toggles series.
 * Comfortable size: up to a few hundred x positions in band mode, 30 rows of up to
 * three series as error bars.
 */
export function IntervalPlot({
  x,
  series,
  mode = 'band',
  height,
  rowHeight,
  dodge = true,
  curve = 'linear',
  reference,
  zero = false,
  intervalLabel = '95% CI',
  estimateLabel = 'Estimate',
  showValues,
  legend = true,
  unit = 'number',
  locale,
  currency,
  format,
  dateFormat,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Interval plot',
}: IntervalPlotProps) {
  useFontsReady()
  const uid = useId().replace(/:/g, '')
  const [ref, { width, height: mh }] = useMeasure()
  const f = formatter(locale, currency)
  const lg = useLegend(series.map((s) => s.id))
  const band = mode === 'band'
  const n = x.length

  const all = useMemo(() => series.map((s, i) => ({ ...s, color: s.color ?? (series.length === 1 ? 'var(--accent)' : PALETTE[i % PALETTE.length]) })), [series])
  const shown = all.filter((s) => !lg.hidden.has(s.id))
  const k = shown.length
  const pts = shown.flatMap((s) => s.values.slice(0, n).filter(valid))
  const nums = pts.flatMap((p) => [p.estimate, p.low, p.high])
  const vf = valueFormat(f, unit, nums, format)
  const empty = !n || !pts.length
  const showLegend = legend && all.length > 1
  const catText = (v: XValue) => (v instanceof Date ? f.date(v, dateFormat ?? { month: 'short', day: 'numeric', year: 'numeric' }) : String(v))
  const range = (p: IntervalPoint) => `${vf.value(p.low)} – ${vf.value(p.high)}`

  /* ---------- band geometry (plot height measured) ---------- */
  const bandH = height ?? 340
  const padT = 10
  const padB = 28
  const ys = yScale(extent([...nums, ...(reference ? [reference.value] : [])]), padT, Math.max(padT + 20, mh - padB), { zero })
  const ytick = vf.axis(ys.ticks)
  const padL = Math.max(26, ...ys.ticks.map((t) => textW(ytick(t), 11, 400, true))) + 12
  const bx0 = crisp(padL)
  const bx1 = Math.max(bx0 + 10, width - 10)
  const xm = xModel(x, bx0, bx1, f, { dateFormat, inset: n > 1 ? 6 : 0 })

  /* ---------- error-bar geometry (height derived) ---------- */
  const dodged = dodge && k > 1
  const rowH = rowHeight ?? (dodged ? 18 + 12 * k : 34)
  const topPad = reference?.label ? 24 : 8
  const axisH = 26
  const ebH = height ?? topPad + n * rowH + axisH
  const rowPitch = n ? (ebH - topPad - axisH) / n : 0
  const values = showValues ?? (k === 1 && width >= 460)
  const valText = (p: IntervalPoint) => `${vf.value(p.estimate)} [${vf.value(p.low)}, ${vf.value(p.high)}]`
  const valW = values ? Math.max(0, ...pts.map((p) => textW(valText(p), 11.5, 500, true))) + 16 : 10
  const labelW = Math.min(Math.min(180, width * 0.32), Math.max(0, ...x.map((v) => textW(catText(v), 12.5, 500))))
  const ex0 = labelW + 22
  const ex1 = Math.max(ex0 + 30, width - valW)
  const xs = linearScale(extent([...nums, ...(reference ? [reference.value] : [])]), [ex0, ex1], { zero, ticks: Math.max(2, Math.min(7, Math.floor((ex1 - ex0) / 84))) })
  const xtick = vf.axis(xs.ticks)
  const sub = dodged ? Math.min(13, (rowPitch * 0.72) / Math.max(1, k - 1)) : 0
  const off = (j: number) => (dodged ? (j - (k - 1) / 2) * sub : 0)

  const { active, pointer, keys } = useActive(ref, empty ? 0 : n, (p) => {
    if (band) return p.x < bx0 - 6 || p.x > bx1 + 6 ? null : nearestIndex(xm.pos, p.x)
    if (p.y < topPad || p.y >= topPad + rowPitch * n) return null
    return Math.floor((p.y - topPad) / rowPitch)
  })

  const tableRows = useMemo(() => intervalPlotToRows(x, series).slice(0, 600), [x, series])
  const table = (
    <ChartDataTable
      caption={ariaLabel}
      columns={[
        { key: 'x', label: band ? 'x' : 'Category' },
        { key: 'series', label: 'Series' },
        { key: 'estimate', label: estimateLabel, format: (v) => (v == null ? '–' : vf.value(v as number)) },
        { key: 'low', label: `${intervalLabel} low`, format: (v) => (v == null ? '–' : vf.value(v as number)) },
        { key: 'high', label: `${intervalLabel} high`, format: (v) => (v == null ? '–' : vf.value(v as number)) },
        { key: 'width', label: 'Width', format: (v) => (v == null ? '–' : vf.value(v as number)) },
      ]}
      rows={tableRows}
    />
  )

  if (empty && !band) return emptyState(emptyLabel, height ?? 200)

  /* ---------- readout ---------- */
  const label = (i: number) => (band ? xm.label(i) : catText(x[i]))
  const readRows =
    active != null
      ? shown.flatMap((s) => {
          const p = s.values[active]
          const strong = lg.active ? lg.active === s.id : true
          if (!valid(p)) return [{ label: s.label, value: '–', color: s.color, strong: false }]
          return [
            { label: k > 1 ? s.label : estimateLabel, value: vf.value(p.estimate), color: s.color, strong },
            { label: intervalLabel, value: range(p), strong: false },
            { label: 'Width', value: vf.value(p.high - p.low), strong: false },
          ]
        })
      : []
  const live =
    active != null
      ? `${label(active)}. ${shown
          .map((s) => {
            const p = s.values[active]
            return valid(p) ? `${k > 1 ? s.label + ' ' : ''}${vf.value(p.estimate)}, ${intervalLabel} ${vf.value(p.low)} to ${vf.value(p.high)}` : `${s.label} no value`
          })
          .join('; ')}.`
      : ''

  const legendRow = (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {showLegend && <ChartLegend items={all.map((s) => ({ id: s.id, label: s.label, color: s.color, mark: band ? 'line' : 'dot' }))} active={lg.active} hidden={lg.hidden} onHover={lg.setActive} onToggle={lg.toggle} />}
      <span className="inline-flex items-center gap-1.5 text-[12px] text-fg-3" aria-hidden>
        {band ? (
          <svg width={16} height={10} className="block">
            <rect x={0} y={1} width={16} height={8} rx={2} fill={tint(showLegend ? 'var(--fg-3)' : 'var(--accent)', 22)} />
            <line x1={0} x2={16} y1={5} y2={5} stroke={showLegend ? 'var(--fg-2)' : 'var(--accent)'} strokeWidth={2} />
          </svg>
        ) : (
          <svg width={18} height={10} className="block">
            <path d="M1 2V8M17 2V8M1 5H17" stroke="var(--fg-2)" strokeWidth={1.4} fill="none" />
            <circle cx={9} cy={5} r={3} fill="var(--fg-2)" />
          </svg>
        )}
        {estimateLabel} with {intervalLabel}
      </span>
    </div>
  )

  /* ---------- band mode ---------- */
  if (band) {
    const top = ys.range[1]
    const bottom = ys.range[0]
    const hx = active != null ? xm.pos[active] : 0
    const hoverYs = active != null ? shown.map((s) => s.values[active]).filter(valid).map((p) => ys(p.estimate)) : []
    const tipY = clamp(hoverYs.length ? hoverYs.reduce((a, b) => a + b, 0) / hoverYs.length : (top + bottom) / 2, 20 + readRows.length * 11, Math.max(20 + readRows.length * 11, mh - 20 - readRows.length * 11))
    const P = (i: number, v: number): Pt => [xm.pos[i], ys(v)]
    return (
      <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height: bandH }}>
        {legend && legendRow}
        <div
          ref={ref}
          {...pointer}
          {...keys}
          role="group"
          aria-label={`${ariaLabel}. ${empty ? emptyLabel : `${k} series over ${n} points, ${xm.label(0)} to ${xm.label(n - 1)}.`} Use the arrow keys to read each point.`}
          className={cn('relative min-h-0 w-full flex-1', PLOT_FOCUS)}
          style={pointer.style}
        >
          {width > 0 && mh > 0 && (
            <svg width={width} height={mh} overflow="visible" className="block" aria-hidden>
              <defs>
                <clipPath id={`${uid}-wipe`}>
                  <rect x={bx0 - 8} y={top - 10} width={bx1 - bx0 + 16} height={Math.max(0, bottom - top + 20)} className="anim-grow-x" style={{ transformBox: 'fill-box' }} />
                </clipPath>
              </defs>
              {showLegend && exportLegend(all.map((s) => ({ label: s.label, color: s.color })))}
              <AxisY scale={ys} x0={bx0} x1={bx1} format={ytick} />
              {reference && (
                <g>
                  <line x1={bx0} x2={bx1} y1={crisp(ys(reference.value))} y2={crisp(ys(reference.value))} stroke="var(--fg-3)" strokeDasharray="5 4" />
                  {reference.label && (
                    <text x={bx0 + 8} y={ys(reference.value) - 6} className="fill-fg-2 text-[10.5px] font-medium" stroke="var(--surface)" strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">
                      {reference.label}
                    </text>
                  )}
                </g>
              )}
              {active != null && <line x1={crisp(hx)} x2={crisp(hx)} y1={top} y2={bottom} stroke="var(--fg-3)" strokeOpacity={0.7} />}
              <g clipPath={`url(#${uid}-wipe)`}>
                {shown.map((s) => {
                  const runs = runsOf(s.values.slice(0, n), valid)
                  const dim = lg.active != null && lg.active !== s.id
                  return (
                    <g key={s.id} style={{ opacity: dim ? 0.2 : 1, transition: 'opacity 160ms' }}>
                      {runs.map((run, r) => {
                        const hiPts = run.map((p) => P(p.i, p.v.high))
                        const loPts = run.map((p) => P(p.i, p.v.low)).reverse()
                        const c = curve === 'smooth' ? 'smooth' : 'linear'
                        return (
                          <g key={r}>
                            {run.length > 1 ? (
                              <path d={`${curvePath(hiPts, c)}${curvePath(loPts, c, false)}Z`} fill={tint(s.color, k > 1 ? 14 : 18)} stroke="none" />
                            ) : (
                              <line x1={hiPts[0][0]} x2={hiPts[0][0]} y1={hiPts[0][1]} y2={loPts[0][1]} stroke={tint(s.color, 50)} strokeWidth={6} strokeLinecap="round" />
                            )}
                            {run.length > 1 && (
                              <>
                                <path d={curvePath(hiPts, c)} fill="none" stroke={tint(s.color, 45)} strokeWidth={1} />
                                <path d={curvePath(loPts, c)} fill="none" stroke={tint(s.color, 45)} strokeWidth={1} />
                                <path d={curvePath(run.map((p) => P(p.i, p.v.estimate)), c)} fill="none" stroke={s.color} strokeWidth={lg.active === s.id ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
                              </>
                            )}
                            {(run.length === 1 || n <= 16) &&
                              run.map((p) => <circle key={p.i} cx={xm.pos[p.i]} cy={ys(p.v.estimate)} r={run.length === 1 ? 3.5 : 2.75} fill="var(--surface)" stroke={s.color} strokeWidth={1.75} />)}
                          </g>
                        )
                      })}
                    </g>
                  )
                })}
              </g>
              {active != null &&
                shown.map((s) => {
                  const p = s.values[active]
                  if (!valid(p)) return null
                  const dim = lg.active != null && lg.active !== s.id
                  return (
                    <g key={s.id} opacity={dim ? 0.3 : 1}>
                      <line x1={hx} x2={hx} y1={ys(p.high)} y2={ys(p.low)} stroke={s.color} strokeWidth={2} strokeLinecap="round" />
                      <line x1={hx - 4} x2={hx + 4} y1={ys(p.high)} y2={ys(p.high)} stroke={s.color} strokeWidth={1.5} />
                      <line x1={hx - 4} x2={hx + 4} y1={ys(p.low)} y2={ys(p.low)} stroke={s.color} strokeWidth={1.5} />
                      <circle cx={hx} cy={ys(p.estimate)} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
                    </g>
                  )
                })}
              <AxisX labels={fitTicks(xm.ticks, 0, width)} y={bottom + 19} />
              {xm.time && xm.ticks.map((t, j) => <line key={j} x1={crisp(t.x)} x2={crisp(t.x)} y1={bottom} y2={bottom + 4} stroke="var(--border-strong)" />)}
            </svg>
          )}
          {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
          {active != null && width > 0 && <ChartTooltip x={hx} y={tipY} containerWidth={width} width={196} title={xm.label(active)} rows={tipRows(readRows)} />}
          <div className="sr-only" aria-live="polite">
            {live}
          </div>
        </div>
        {table}
      </figure>
    )
  }

  /* ---------- error-bar mode ---------- */
  const cap = Math.max(3, Math.min(6, (dodged ? sub : rowPitch) * 0.32))
  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      {legend && legendRow}
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. ${n} rows. Use the arrow keys to read each row.`}
        className={cn('relative w-full', PLOT_FOCUS)}
        style={{ height: ebH, ...pointer.style }}
      >
        {width > 0 && (
          <svg width={width} height={ebH} className="block overflow-visible" aria-hidden>
            {showLegend && exportLegend(all.map((s) => ({ label: s.label, color: s.color })))}
            {x.map((_, i) => (
              <rect key={i} x={0} y={topPad + rowPitch * i + 1} width={width} height={Math.max(0, rowPitch - 2)} rx={8} fill={active === i ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
            ))}
            {gridX(xs, topPad, topPad + rowPitch * n)}
            {reference && (
              <g>
                <line x1={crisp(xs(reference.value))} x2={crisp(xs(reference.value))} y1={topPad - 4} y2={topPad + rowPitch * n} stroke="var(--fg-3)" strokeDasharray="5 3" />
                {reference.label && (
                  <text x={xs(reference.value)} y={13} textAnchor={xs(reference.value) - ex0 < 50 ? 'start' : ex1 - xs(reference.value) < 50 ? 'end' : 'middle'} className="fill-fg-2 text-[11px] font-medium">
                    {reference.label}
                  </text>
                )}
              </g>
            )}
            {x.map((v, i) => {
              const cy = topPad + rowPitch * (i + 0.5)
              const on = active === i
              const one = k === 1 ? shown[0].values[i] : null
              return (
                <g key={i}>
                  <text x={ex0 - 14} y={cy + 4} textAnchor="end" className={cn('text-[12.5px]', on ? 'fill-fg font-medium' : 'fill-fg-2')}>
                    {fitLabel(catText(v), labelW + 1, 12.5, 500)}
                  </text>
                  {shown.map((s, j) => {
                    const p = s.values[i]
                    if (!valid(p)) return null
                    const y = Math.round(cy + off(j)) + 0.5
                    const dim = lg.active != null && lg.active !== s.id
                    const a = xs(p.low)
                    const b = xs(p.high)
                    return (
                      <g key={s.id} className="anim-fade" style={{ animationDelay: `${i * 30 + j * 60}ms`, opacity: dim ? 0.2 : 1, transition: 'opacity 160ms' }}>
                        <line x1={a} x2={b} y1={y} y2={y} stroke={s.color} strokeWidth={on ? 2 : 1.5} strokeLinecap="round" />
                        <line x1={a} x2={a} y1={y - cap} y2={y + cap} stroke={s.color} strokeWidth={1.5} strokeLinecap="round" />
                        <line x1={b} x2={b} y1={y - cap} y2={y + cap} stroke={s.color} strokeWidth={1.5} strokeLinecap="round" />
                        {on && <circle cx={xs(p.estimate)} cy={y} r={9} fill={tint(s.color, 16)} />}
                        <circle cx={xs(p.estimate)} cy={y} r={on ? 5 : 4.25} fill={s.color} stroke="var(--surface)" strokeWidth={1.5} />
                      </g>
                    )
                  })}
                  {values && valid(one) && (
                    <text x={width - 4} y={cy + 4} textAnchor="end" className="num text-[11.5px]">
                      <tspan className={on ? 'font-semibold' : 'font-medium'} fill={on ? ink(shown[0].color, 70) : 'var(--fg)'}>
                        {vf.value(one.estimate)}
                      </tspan>
                      <tspan fill="var(--fg-3)"> [{vf.value(one.low)}, {vf.value(one.high)}]</tspan>
                    </text>
                  )}
                </g>
              )
            })}
            <AxisX y={ebH - 7} labels={xs.ticks.map((t) => ({ x: xs(t), text: xtick(t) }))} minGap={14} />
          </svg>
        )}
        {active != null && width > 0 && (
          <ChartTooltip
            x={Math.max(...shown.map((s) => s.values[active]).filter(valid).map((p) => xs(p.high)), ex0) + 4}
            y={topPad + rowPitch * (active + 0.5)}
            containerWidth={width}
            width={196}
            title={catText(x[active])}
            rows={tipRows(readRows)}
          />
        )}
        <div className="sr-only" aria-live="polite">
          {live}
        </div>
      </div>
      {table}
    </figure>
  )
}
