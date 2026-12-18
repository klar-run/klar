import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisY, ExportMirror, FOCUS_RING, SciTip, sciFormat, usePlotPointer } from './parts'
import { divergingCss } from './science-c-util'
import { clamp, ols, scaleLinear, ticks as niceTicks } from './util'

export interface StripeDatum {
  year: number
  /** The measured value (e.g. annual mean temperature), or the anomaly itself when no `baseline` is given. */
  value: number
}

export interface StripeRow {
  year: number
  value: number
  /** Departure from the reference-period mean (equal to `value` without a baseline). */
  anomaly: number
}

export interface ClimateStripesProps {
  data: StripeDatum[]
  /** Reference period [from, to] (inclusive years). Anomalies are taken against its mean; without it the values are read as anomalies. */
  baseline?: [number, number]
  /** Full-height stripes, or bars that rise and fall from the baseline (default stripes). */
  variant?: 'stripes' | 'bars'
  /** `classic`: the 16-step blue → red sequence of the original warming stripes; `klar`: the collection's blue ↔ surface ↔ red ramp. */
  palette?: 'classic' | 'klar'
  /** Symmetric colour limit in anomaly units; colours saturate beyond ±limit (default: 2.6 SD of the reference period, else the largest |anomaly|). */
  limit?: number
  /** Axis, scale and summary around the stripes. Off gives the bare stripes, e.g. for a banner. */
  labels?: boolean
  /** Running mean (years) drawn on the bars variant; 0 hides it (default 10). */
  smooth?: number
  /** Year from which the linear trend in the summary is fitted (default: 1980 or the first year). */
  trendFrom?: number
  height?: number
  /** Unit after numbers, e.g. "°C". */
  unit?: string
  /** What the values are, for the readout and table (default "Value"). */
  valueLabel?: string
  locale?: string
  ariaLabel?: string
  className?: string
}

/** The 16 colours of the original warming stripes (ColorBrewer RdBu, 8 blues and 8 reds), coldest first. */
// oxlint-disable-next-line react/only-export-components -- public constant exported with its chart
export const CLASSIC_STRIPES = [
  '#08306b', '#08519c', '#2171b5', '#4292c6', '#6baed6', '#9ecae1', '#c6dbef', '#deebf7',
  '#fee0d2', '#fcbba1', '#fc9272', '#fb6a4a', '#ef3b2c', '#cb181d', '#a50f15', '#67000d',
]

/** Sorted rows with anomalies against the mean of the reference period (or the values as given). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function stripeAnomalies(data: StripeDatum[], baseline?: [number, number]): { rows: StripeRow[]; mean: number } {
  const rows = data.filter((d) => Number.isFinite(d.year) && Number.isFinite(d.value)).sort((a, b) => a.year - b.year)
  let mean = 0
  if (baseline) {
    const ref = rows.filter((d) => d.year >= baseline[0] && d.year <= baseline[1])
    mean = ref.length ? ref.reduce((s, d) => s + d.value, 0) / ref.length : 0
  }
  return { rows: rows.map((d) => ({ year: d.year, value: d.value, anomaly: d.value - mean })), mean }
}

/** The colour bin of an anomaly on `bins` equal steps across [−limit, +limit] (0 = coldest). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function stripeBin(anomaly: number, limit: number, bins = 16) {
  if (!(limit > 0)) return anomaly > 0 ? bins - 1 : anomaly < 0 ? 0 : Math.floor(bins / 2)
  return clamp(Math.floor(((anomaly / limit + 1) / 2) * bins), 0, bins - 1)
}

/**
 * Default colour limit, as in the original stripes: ±2.6 standard deviations of the annual values in
 * the reference period (at least five years), else the largest |anomaly|.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function stripeLimit(rows: StripeRow[], baseline?: [number, number]) {
  const ref = baseline ? rows.filter((r) => r.year >= baseline[0] && r.year <= baseline[1]) : []
  if (ref.length >= 5) {
    const m = ref.reduce((s, r) => s + r.anomaly, 0) / ref.length
    const sd = Math.sqrt(ref.reduce((s, r) => s + (r.anomaly - m) ** 2, 0) / (ref.length - 1))
    if (sd > 0) return 2.6 * sd
  }
  return Math.max(0, ...rows.map((r) => Math.abs(r.anomaly))) || 1
}

/** Mean anomaly per calendar decade (1990 = 1990–1999). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function decadeMeans(rows: StripeRow[]) {
  const by = new Map<number, number[]>()
  for (const r of rows) {
    const d = Math.floor(r.year / 10) * 10
    let a = by.get(d)
    if (!a) by.set(d, (a = []))
    a.push(r.anomaly)
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([decade, a]) => ({ decade, mean: a.reduce((s, v) => s + v, 0) / a.length, n: a.length }))
}

/** Centred running mean of the anomalies over `window` years (shrinks at the ends). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function runningMean(values: number[], window: number) {
  const h = Math.floor(window / 2)
  const even = window % 2 === 0
  return values.map((_, i) => {
    const a = Math.max(0, i - h)
    const b = Math.min(values.length - 1, even ? i + h - 1 : i + h)
    let s = 0
    for (let k = a; k <= b; k++) s += values[k]
    return s / (b - a + 1)
  })
}

/** Least-squares trend of the anomaly per decade from `from` on (inclusive), with its 95% half-width. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function decadalTrend(rows: StripeRow[], from = -Infinity) {
  const r = rows.filter((d) => d.year >= from)
  if (r.length < 3) return null
  const f = ols(
    r.map((d) => d.year),
    r.map((d) => d.anomaly),
  )
  return { perDecade: f.slope * 10, ci: f.tcrit * f.seSlope * 10, p: f.p, n: r.length, from: r[0].year }
}

/** 1 = the warmest (largest anomaly) year. Ties share the better rank. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function warmRank(rows: StripeRow[], i: number) {
  const a = rows[i].anomaly
  return 1 + rows.reduce((n, r) => n + (r.anomaly > a ? 1 : 0), 0)
}

/** One row per year (value and anomaly) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function climateStripesToRows(data: StripeDatum[], baseline?: [number, number]) {
  return stripeAnomalies(data, baseline).rows.map((r) => ({ year: r.year, value: r.value, anomaly: +r.anomaly.toFixed(6) }))
}

const LEGEND_H = 30
const AXIS_H = 26
const PAD_L_BARS = 46

/**
 * Warming stripes: one vertical band per year, coloured by its departure from a reference period
 * on a diverging scale (cold blue → warm red), after Ed Hawkins' climate stripes. The `bars`
 * variant lets the bands rise and fall from the baseline on a value axis with a running mean; with
 * `labels` off the stripes stand alone, which also makes a slim banner or a row of small multiples.
 * Data: `{ year, value }[]` with an optional `baseline: [from, to]`.
 *
 * Above the stripes: the colour scale, the warmest year, the latest decade against the baseline and
 * the linear trend per decade since `trendFrom`. Hover or tap a year for its value, anomaly, rank
 * and decade mean. Keyboard: focus the chart, ←/→ step through the years (Shift: ten), Home/End,
 * Esc clears. Scale: about one stripe per pixel and up, so a few hundred years on a wide card.
 */
export function ClimateStripes({
  data,
  baseline,
  variant = 'stripes',
  palette = 'classic',
  limit: limitProp,
  labels = true,
  smooth = 10,
  trendFrom,
  height = 320,
  unit = '',
  valueLabel = 'Value',
  locale,
  ariaLabel,
  className,
}: ClimateStripesProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const legendRef = useRef<HTMLDivElement>(null)
  const nf = sciFormat(locale)
  const [hover, setHover] = useState<number | null>(null)

  const { rows, mean } = useMemo(() => stripeAnomalies(data, baseline), [data, baseline])
  const n = rows.length
  const limit = useMemo(() => limitProp ?? stripeLimit(rows, baseline), [limitProp, rows, baseline])
  const decades = useMemo(() => decadeMeans(rows), [rows])
  const decadeOf = useMemo(() => new Map(decades.map((d) => [d.decade, d])), [decades])
  const smoothed = useMemo(() => (smooth > 1 ? runningMean(rows.map((r) => r.anomaly), smooth) : null), [rows, smooth])
  const y0Year = rows[0]?.year ?? 0
  const y1Year = rows[n - 1]?.year ?? 0
  const trend = useMemo(() => decadalTrend(rows, trendFrom ?? (y0Year < 1980 && y1Year > 1995 ? 1980 : y0Year)), [rows, trendFrom, y0Year, y1Year])
  const warmest = useMemo(() => rows.reduce<number>((b, r, i) => (b < 0 || r.anomaly > rows[b].anomaly ? i : b), -1), [rows])
  const lastDecade = useMemo(() => {
    const r = rows.slice(-10)
    return r.length ? { from: r[0].year, to: r[r.length - 1].year, mean: r.reduce((s, d) => s + d.anomaly, 0) / r.length } : null
  }, [rows])

  const color = (a: number) => (palette === 'classic' ? CLASSIC_STRIPES[stripeBin(a, limit, CLASSIC_STRIPES.length)] : divergingCss(clamp(a / limit, -1, 1)))
  const signed = (v: number, d = 1) => (v > 0 ? '+' : '') + nf.fixed(v, d)
  const u = unit ? (unit.startsWith('°') ? unit : ` ${unit}`) : ''
  const dec = Math.max(1, Math.min(3, -Math.floor(Math.log10(limit / 20 || 1))))

  /* geometry */
  const bars = variant === 'bars'
  const top = labels ? LEGEND_H + 10 : 0
  const x0 = labels && bars ? PAD_L_BARS : 0
  const x1 = Math.max(x0 + 10, W)
  const yTop = top
  const yBot = Math.max(yTop + 10, height - (labels ? AXIS_H : 0))
  const step = n ? (x1 - x0) / n : 1
  const xAt = (i: number) => x0 + i * step

  const aMax = useMemo(() => Math.max(limit, ...rows.map((r) => Math.abs(r.anomaly))), [limit, rows])
  const ya = useMemo(() => {
    const lo = Math.min(0, ...rows.map((r) => r.anomaly))
    const hi = Math.max(0, ...rows.map((r) => r.anomaly))
    const pad = (hi - lo || 1) * 0.08
    return [lo - pad, hi + pad] as [number, number]
  }, [rows])
  const sy = scaleLinear(bars ? ya : [-aMax, aMax], [yBot, yTop])
  const yt = bars ? niceTicks(ya[0], ya[1], Math.max(3, Math.floor((yBot - yTop) / 44))) : []

  const yearTickStep = useMemo(() => {
    const span = y1Year - y0Year || 1
    const fit = Math.max(2, Math.floor((x1 - x0) / 64))
    return [1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => span / s <= fit) ?? 500
  }, [y0Year, y1Year, x0, x1])
  const yearTicks = useMemo(() => {
    const out: number[] = []
    for (let y = Math.ceil(y0Year / yearTickStep) * yearTickStep; y <= y1Year; y += yearTickStep) out.push(y)
    return out
  }, [y0Year, y1Year, yearTickStep])
  const idxOf = (year: number) => rows.findIndex((r) => r.year === year)

  const pointer = usePlotPointer(
    (mx) => {
      if (!n || mx < x0 || mx > x1) return setHover(null)
      setHover(clamp(Math.floor((mx - x0) / step), 0, n - 1))
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    if (!n) return
    const big = e.shiftKey ? 10 : 1
    let next: number | null | undefined
    if (e.key === 'ArrowRight') next = hover == null ? n - 1 : Math.min(n - 1, hover + big)
    else if (e.key === 'ArrowLeft') next = hover == null ? n - 1 : Math.max(0, hover - big)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = n - 1
    else if (e.key === 'Escape' && hover != null) next = null
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }

  const h = hover != null ? rows[hover] : null
  const label =
    ariaLabel ??
    `Climate stripes, ${y0Year}–${y1Year}${baseline ? `, anomalies against ${baseline[0]}–${baseline[1]}` : ''}` +
      (warmest >= 0 ? `; warmest ${rows[warmest].year} at ${signed(rows[warmest].anomaly, dec)}${u}` : '') +
      (trend ? `; trend ${signed(trend.perDecade, 2)}${u} per decade since ${trend.from}` : '')
  const gradient =
    palette === 'classic'
      ? `linear-gradient(to right, ${CLASSIC_STRIPES.map((c, i) => `${c} ${((i / 16) * 100).toFixed(2)}% ${(((i + 1) / 16) * 100).toFixed(2)}%`).join(', ')})`
      : `linear-gradient(to right, ${Array.from({ length: 11 }, (_, i) => divergingCss(-1 + i / 5)).join(', ')})`
  const tableRows = useMemo(() => rows.map((r) => ({ year: r.year, value: r.value, anomaly: r.anomaly })), [rows])

  const smoothPath = bars && smoothed && W ? 'M' + smoothed.map((v, i) => `${(xAt(i) + step / 2).toFixed(1)},${sy(v).toFixed(1)}`).join('L') : ''

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, labels ? 'rounded-lg' : 'rounded-[10px]', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      {W > 0 && labels && (
        <div ref={legendRef} className="absolute top-0 right-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fg-3" style={{ left: x0 }}>
          <span className="flex items-center gap-2">
            <span className="num text-fg-3">−{nf.fixed(limit, dec)}</span>
            <span className="inline-block h-2.5 w-28 rounded-[3px] ring-1 ring-border" style={{ background: gradient }} />
            <span className="num text-fg-3">
              +{nf.fixed(limit, dec)}
              {u}
            </span>
            {baseline && (
              <span className="text-fg-3">
                vs {baseline[0]}–{baseline[1]}
                {mean ? ` (${nf.fixed(mean, dec)}${u})` : ''}
              </span>
            )}
          </span>
          <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
            {warmest >= 0 && (
              <span>
                Warmest <span className="num font-semibold text-fg">{rows[warmest].year}</span>{' '}
                <span className="num text-fg-2">
                  {signed(rows[warmest].anomaly, dec)}
                  {u}
                </span>
              </span>
            )}
            {lastDecade && W >= 520 && (
              <span>
                {lastDecade.from}–{lastDecade.to}{' '}
                <span className="num font-semibold text-fg">
                  {signed(lastDecade.mean, dec)}
                  {u}
                </span>
              </span>
            )}
            {trend && W >= 640 && (
              <span>
                Trend since {trend.from}{' '}
                <span className="num font-semibold text-fg">
                  {signed(trend.perDecade, 2)}
                  {u}
                </span>
                <span className="num text-fg-3"> ± {nf.fixed(trend.ci, 2)} / decade</span>
              </span>
            )}
          </span>
        </div>
      )}
      {W > 0 && labels && <ExportMirror target={legendRef} />}

      {W > 0 && n > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            <clipPath id={`stripes-${y0Year}-${n}-${Math.round(W)}`}>
              <rect x={x0} y={yTop} width={x1 - x0} height={yBot - yTop} rx={bars ? 0 : labels ? 6 : 10} />
            </clipPath>
          </defs>

          {bars && labels && <AxisY ticks={yt} scale={sy} x={x0} y0={yTop} y1={yBot} grid={[x0, x1]} format={(v) => (v > 0 ? '+' : '') + nf.str(v)} />}

          <g clipPath={`url(#stripes-${y0Year}-${n}-${Math.round(W)})`}>
            {bars ? (
              <>
                {/* the stripes, faint, behind the bars */}
                <g opacity={0.16}>
                  {rows.map((r, i) => (
                    <rect key={r.year} x={xAt(i)} y={yTop} width={step + 0.6} height={yBot - yTop} fill={color(r.anomaly)} shapeRendering="crispEdges" />
                  ))}
                </g>
                {rows.map((r, i) => {
                  const ya0 = sy(0)
                  const yv = sy(r.anomaly)
                  const gap = step > 5 ? 1 : step > 2.5 ? 0.5 : 0
                  return (
                    <rect
                      key={r.year}
                      x={xAt(i) + gap / 2}
                      y={Math.min(ya0, yv)}
                      width={Math.max(0.6, step - gap)}
                      height={Math.max(0.5, Math.abs(yv - ya0))}
                      fill={color(r.anomaly)}
                      opacity={hover == null || hover === i ? 1 : 0.55}
                      style={{ transition: 'opacity 140ms' }}
                    />
                  )
                })}
                <line x1={x0} x2={x1} y1={sy(0) + 0.5} y2={sy(0) + 0.5} stroke="var(--fg-2)" strokeOpacity={0.7} />
                {smoothPath && (
                  <>
                    <path d={smoothPath} fill="none" stroke="var(--surface)" strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" opacity={0.85} />
                    <path d={smoothPath} fill="none" stroke="var(--fg)" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
                  </>
                )}
              </>
            ) : (
              rows.map((r, i) => <rect key={r.year} x={xAt(i)} y={yTop} width={step + 0.6} height={yBot - yTop} fill={color(r.anomaly)} shapeRendering="crispEdges" />)
            )}
          </g>

          {/* reference period bracket */}
          {labels && baseline && (() => {
            const a = idxOf(Math.max(baseline[0], y0Year))
            const b = idxOf(Math.min(baseline[1], y1Year))
            if (a < 0 || b < 0) return null
            const xa = xAt(a)
            const xb = xAt(b + 1)
            const y = yBot + 3.5
            return (
              <g pointerEvents="none">
                <path d={`M${xa},${y - 2}V${y}H${xb}V${y - 2}`} fill="none" stroke="var(--fg-3)" strokeWidth={1} />
              </g>
            )
          })()}

          {/* year axis */}
          {labels &&
            yearTicks.map((y) => {
              const i = idxOf(y)
              if (i < 0) return null
              const x = xAt(i) + step / 2
              return (
                <g key={y} transform={`translate(${x},${yBot})`}>
                  <line y1={0} y2={4} stroke="var(--fg-4)" />
                  <text y={17} textAnchor={x < x0 + 14 ? 'start' : x > x1 - 14 ? 'end' : 'middle'} className="num fill-fg-3 text-[11px]">
                    {y}
                  </text>
                </g>
              )
            })}

          {/* hover */}
          {h && hover != null && (
            <g pointerEvents="none">
              <rect
                x={xAt(hover) - 1}
                y={yTop - 1}
                width={step + 2}
                height={yBot - yTop + 2}
                fill="none"
                stroke="var(--fg)"
                strokeWidth={1.25}
                rx={1}
              />
              <path d={`M${xAt(hover) + step / 2 - 4},${yTop - 7}L${xAt(hover) + step / 2 + 4},${yTop - 7}L${xAt(hover) + step / 2},${yTop - 2.5}Z`} fill="var(--fg)" />
            </g>
          )}
        </svg>
      )}

      {W > 0 && h && hover != null && (
        <SciTip
          x={xAt(hover) + step / 2}
          y={labels ? yTop + 8 : Math.min(height, 40)}
          anchor="top"
          W={W}
          width={212}
          title={String(h.year)}
          subtitle={`#${warmRank(rows, hover)} warmest of ${n}`}
          rows={[
            ...(baseline ? [{ label: valueLabel, value: `${nf.fixed(h.value, dec)}${u}` }] : []),
            { label: baseline ? `vs ${baseline[0]}–${baseline[1]}` : 'Anomaly', value: `${signed(h.anomaly, dec)}${u}`, color: color(h.anomaly) },
            ...(decadeOf.get(Math.floor(h.year / 10) * 10)
              ? [{ label: `${Math.floor(h.year / 10) * 10}s mean`, value: `${signed(decadeOf.get(Math.floor(h.year / 10) * 10)!.mean, dec)}${u}` }]
              : []),
            ...(smoothed ? [{ label: `${smooth}-yr mean`, value: `${signed(smoothed[hover], dec)}${u}` }] : []),
          ]}
        />
      )}

      <div className="sr-only" aria-live="polite">
        {h && hover != null ? `${h.year}: ${signed(h.anomaly, dec)}${u}, number ${warmRank(rows, hover)} warmest of ${n}` : ''}
      </div>

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'year', label: 'Year' },
          { key: 'value', label: valueLabel, format: (v) => `${nf.fixed(v as number, dec)}${u}` },
          { key: 'anomaly', label: 'Anomaly', format: (v) => `${signed(v as number, dec)}${u}` },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
