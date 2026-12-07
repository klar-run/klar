import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend } from '../bi/Readout'
import { dodge } from '../bi/util'
import { SvgChip } from '../science/parts'
import { quantile } from '../science/util'
import { ExportMirror, Tip, TipRow, TipRule, TipTitle } from './ui'
import { clamp, FOCUS_RING, mix, stepIndex, techFormat, usePointer } from './util'
import { linearTicks } from './tech-b-util'

export interface LatencySeries {
  /** Region, version, endpoint… */
  label: string
  /** Raw latency samples, any order. */
  values: number[]
  color?: string
}

/** Default series colours, in order. */
// oxlint-disable-next-line react/only-export-components -- public constant exported with its chart
export const LATENCY_COLORS = ['var(--accent)', 'var(--violet)', 'var(--amber)', 'var(--pink)']

/** Standard tail percentiles. */
// oxlint-disable-next-line react/only-export-components -- public constant exported with its chart
export const TAIL_PERCENTILES = [0.5, 0.9, 0.95, 0.99, 0.999]

/** Finite samples sorted ascending (non-positive ones dropped when `positive`). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function sortSamples(values: number[], positive = false) {
  return values.filter((v) => Number.isFinite(v) && (!positive || v > 0)).sort((a, b) => a - b)
}

/**
 * Quantiles of the samples by linear interpolation between order statistics (R type 7,
 * the definition used across the kit: science/util `quantile`, basic BoxPlot).
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function latencyQuantiles(values: number[], ps: number[] = TAIL_PERCENTILES): number[] {
  const s = sortSamples(values)
  return ps.map((p) => quantile(s, p))
}

/** Empirical CDF of ascending samples at x: the share of samples ≤ x (0 when empty). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function ecdf(sorted: ArrayLike<number>, x: number): number {
  const n = sorted.length
  if (!n) return 0
  let lo = 0
  let hi = n
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (sorted[mid] <= x) lo = mid + 1
    else hi = mid
  }
  return lo / n
}

/** `p99.9`-style name of a percentile given as a fraction. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export const percentileName = (p: number) => `p${+(p * 100).toFixed(3)}`

/** One row per series: sample count, mean, each percentile and the share at or under the SLO, for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function latencyCdfToRows(series: LatencySeries[], percentiles: number[] = TAIL_PERCENTILES, slo?: number) {
  return series.map((s) => {
    const sorted = sortSamples(s.values)
    const row: Record<string, string | number | null> = {
      series: s.label,
      samples: sorted.length,
      mean: sorted.length ? Math.round((sorted.reduce((a, v) => a + v, 0) / sorted.length) * 100) / 100 : null,
    }
    for (const p of percentiles) row[percentileName(p)] = sorted.length ? Math.round(quantile(sorted, p) * 100) / 100 : null
    if (slo != null) row.underSlo = sorted.length ? ecdf(sorted, slo) : null
    return row
  })
}

/** Log ticks at 1, 2, 5 × 10ⁿ inside [lo, hi], thinned to decades when crowded. */
function logTicks(lo: number, hi: number, px: number) {
  const out: number[] = []
  const e0 = Math.floor(Math.log10(lo))
  const e1 = Math.ceil(Math.log10(hi))
  const decades = Math.max(1, e1 - e0)
  const mult = px / decades > 150 ? [1, 2, 5] : px / decades > 60 ? [1, 3] : [1]
  for (let e = e0; e <= e1; e++) for (const m of mult) {
    const v = +(m * 10 ** e).toPrecision(6)
    if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v)
  }
  return out
}

/**
 * Latency distribution as an empirical CDF, one stepped curve per series (1–4:
 * regions, versions, endpoints), or as the complementary CDF on a log scale to read
 * the tail (share of requests slower than x). Markers sit at p50, p90, p95, p99 and
 * p99.9 with a side table of the values and the change between two series; an SLO
 * line reports the share of requests at or under the threshold for each series.
 *
 * Data: `series` (`{ label, values }`, raw samples). Quantiles are R type 7 (linear
 * interpolation), as everywhere in the kit. Comfortable to ~100k samples per series
 * (curves are sampled per pixel column).
 *
 * Interaction: hover or tap to read both ways: the percentile each series reaches at
 * the pointer's latency, and each series' latency at the pointer's percentile. Focus the
 * chart and use ←/→ to step through the percentile markers, Esc to clear. Legend items
 * toggle series.
 */
export function LatencyCDF({
  series,
  mode = 'cdf',
  logX = true,
  percentiles = TAIL_PERCENTILES,
  slo,
  sloLabel = 'SLO',
  unit = 'ms',
  format: formatProp,
  height = 460,
  table = true,
  legend = true,
  locale,
  ariaLabel,
  className,
}: {
  series: LatencySeries[]
  /** `cdf`: share of requests ≤ x on a linear axis; `ccdf`: share slower than x on a log axis (tail view). */
  mode?: 'cdf' | 'ccdf'
  /** Logarithmic latency axis (default). Non-positive samples are dropped on a log axis. */
  logX?: boolean
  /** Percentile markers as fractions (default p50, p90, p95, p99, p99.9). */
  percentiles?: number[]
  /** Latency objective: a vertical line with each series' share at or under it. */
  slo?: number
  sloLabel?: string
  /** Latency unit; `ms` switches to seconds from 1,000. */
  unit?: string
  /** Latency values (overrides the unit-based default). */
  format?: (v: number) => string
  height?: number
  /** Percentile table beside (wide) or under (narrow) the plot. */
  table?: boolean
  legend?: boolean
  /** BCP 47 locale for numbers. */
  locale?: string
  /** Accessible name; defaults to a summary of p50 and p99 per series. */
  ariaLabel?: string
  className?: string
}) {
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove] = usePointer()
  const [hover, setHover] = useState<{ v: number; p: number } | null>(null)
  const [key, setKey] = useState<number | null>(null)
  const [hidden, setHidden] = useState<Set<number>>(() => new Set())
  const tableRef = useRef<HTMLDivElement>(null)
  const tf = techFormat(locale)
  const ccdf = mode === 'ccdf'

  const fmtV =
    formatProp ??
    ((v: number) => {
      if (unit === 'ms' && v >= 1000) return `${tf.fixed(v / 1000, v >= 10000 ? 1 : 2)} s`
      const d = v >= 100 ? 0 : v >= 10 ? 1 : 2
      return `${tf.fixed(v, d)}${unit ? ` ${unit}` : ''}`
    })
  const tick = (v: number) => (unit === 'ms' && v >= 1000 ? `${+(v / 1000).toPrecision(3)} s` : tf.fixed(v, v < 1 ? (v < 0.1 ? 2 : 1) : 0))
  const pctOf = (f: number) => tf.pct(f, f > 0.99 && f < 1 ? 2 : 1)
  /* Percentile reached, e.g. p97.3 or p99.62 (never rounds up to p100 below the maximum). */
  const pLabel = (f: number) => (f >= 1 ? 'p100' : `p${tf.fixed(Math.floor(f * (f > 0.99 ? 10000 : 1000)) / (f > 0.99 ? 100 : 10), f > 0.99 ? 2 : 1)}`)

  const model = useMemo(() => {
    const positive = logX && series.some((s) => s.values.some((v) => v > 0))
    const sorted = series.map((s) => sortSamples(s.values, positive))
    const all = sorted.filter((s, i) => s.length && !hidden.has(i))
    const lo = all.length ? Math.min(...all.map((s) => s[0])) : 1
    const hi = all.length ? Math.max(...all.map((s) => s[s.length - 1])) : 10
    const nMax = Math.max(1, ...sorted.map((s) => s.length))
    return { positive, sorted, lo, hi, nMax }
  }, [series, logX, hidden])
  const { sorted, positive } = model
  const useLog = logX && positive
  const qs = useMemo(() => sorted.map((s) => percentiles.map((p) => (s.length ? quantile(s, p) : NaN))), [sorted, percentiles])

  /* layout: side table when wide, else under the plot */
  const side = table && W >= 760
  const TABLE_W = side ? 248 : 0
  const LEG = legend ? 30 : 0
  const tableRows = percentiles.length + (slo != null ? 1 : 0) + 2
  const UNDER = table && !side ? 24 + tableRows * 22 : 0
  const svgW = Math.max(0, W - (side ? TABLE_W + 24 : 0))
  const svgH = Math.max(180, height - LEG - UNDER)
  const padL = ccdf ? 52 : 46
  const padR = 46
  const padT = 26
  const padB = 40
  const plotW = Math.max(10, svgW - padL - padR)
  const plotH = Math.max(40, svgH - padT - padB)
  const y0 = padT + plotH

  // x scale
  let xLo = useLog ? model.lo / 1.25 : 0
  let xHi = useLog ? model.hi * 1.25 : model.hi * 1.04
  if (!(xHi > xLo)) {
    xLo = useLog ? Math.max(1e-9, model.lo / 2) : 0
    xHi = useLog ? Math.max(xLo * 4, model.hi * 2) : Math.max(1, model.hi * 2)
  }
  const linTicks = useLog ? [] : linearTicks(xLo, xHi, Math.max(3, Math.floor(plotW / 90)))
  if (!useLog && linTicks.length) xHi = Math.max(xHi, linTicks[linTicks.length - 1])
  const X = useLog ? (v: number) => padL + ((Math.log10(Math.max(v, 1e-12)) - Math.log10(xLo)) / (Math.log10(xHi) - Math.log10(xLo))) * plotW : (v: number) => padL + ((v - xLo) / (xHi - xLo)) * plotW
  const invX = useLog ? (px: number) => 10 ** (Math.log10(xLo) + ((px - padL) / plotW) * (Math.log10(xHi) - Math.log10(xLo))) : (px: number) => xLo + ((px - padL) / plotW) * (xHi - xLo)
  const xTicks = useLog ? logTicks(xLo, xHi, plotW) : linTicks.filter((v) => v <= xHi + 1e-9)

  // y scale: CDF linear 0..1; CCDF log10 of the share slower, down to 1/n
  const k = clamp(Math.ceil(Math.log10(model.nMax) - 1e-9), 1, 6)
  const floor = 10 ** -k
  const Y = ccdf ? (s: number) => padT + plotH * (-Math.log10(clamp(s, floor, 1)) / k) : (f: number) => padT + plotH * (1 - clamp(f, 0, 1))
  const yOfP = (p: number) => (ccdf ? Y(1 - p) : Y(p))
  const pAtY = (py: number) => {
    const r = clamp((py - padT) / plotH, 0, 1)
    return ccdf ? 1 - 10 ** (-k * r) : 1 - r
  }
  const yTicks = ccdf ? Array.from({ length: k + 1 }, (_, i) => 10 ** -i) : [0, 0.25, 0.5, 0.75, 1]

  const colorOf = (i: number) => series[i].color ?? LATENCY_COLORS[i % LATENCY_COLORS.length]
  const shown = series.map((_, i) => !hidden.has(i) && sorted[i].length > 0)

  /* Curves sampled once per pixel column (exact at pixel resolution, cheap for any n). */
  const curves = sorted.map((s) => {
    if (!s.length || !(plotW > 0)) return ''
    let d = ''
    for (let px = 0; px <= plotW; px += 1) {
      const x = padL + px
      const F = ecdf(s, invX(x))
      if (ccdf && 1 - F <= 0) {
        d += `${d ? 'L' : 'M'}${x.toFixed(1)},${Y(floor).toFixed(1)}`
        break
      }
      d += `${d ? 'L' : 'M'}${x.toFixed(1)},${(ccdf ? Y(1 - F) : Y(F)).toFixed(1)}`
    }
    return d
  })

  const sloShares = slo != null ? sorted.map((s) => (s.length ? ecdf(s, slo) : NaN)) : []
  const sloIn = slo != null && X(slo) >= padL && X(slo) <= padL + plotW
  const sloY = sloIn ? dodge(series.map((_, i) => (shown[i] ? Y(ccdf ? 1 - sloShares[i] : sloShares[i]) : 0)), 20, padT + 10, y0 - 10) : []

  const pIdx = key
  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    onMove(e)
    setKey(null)
    const r = e.currentTarget.getBoundingClientRect()
    const s = r.width / (e.currentTarget.offsetWidth || r.width) || 1
    const px = (e.clientX - r.left) / s
    const py = (e.clientY - r.top) / s
    if (px < padL || px > padL + plotW || py < padT - 4 || py > y0 + 4) return setHover(null)
    setHover({ v: invX(px), p: pAtY(py) })
  }

  const any = shown.some(Boolean)
  const label =
    ariaLabel ??
    (any
      ? `Latency ${ccdf ? 'tail (complementary CDF)' : 'CDF'} for ${series.length} series: ${series
          .map((s, i) => (sorted[i].length ? `${s.label} p50 ${fmtV(quantile(sorted[i], 0.5))}, p99 ${fmtV(quantile(sorted[i], 0.99))}` : `${s.label} no samples`))
          .join('; ')}`
      : 'Latency distribution with no samples')
  const two = series.length === 2 && sorted[0].length > 0 && sorted[1].length > 0
  const delta = (a: number, b: number) => {
    const d = b - a
    const rel = a > 0 ? d / a : 0
    return { d, rel }
  }

  const tableEl = table && (
    <div ref={tableRef} className={cn('min-w-0', side ? 'w-[248px] shrink-0 self-start pt-1' : 'mt-2 w-full')}>
      <div className="grid items-baseline gap-x-3 text-[12px]" style={{ gridTemplateColumns: `minmax(64px,1fr) repeat(${series.length}, minmax(0,auto))${two ? ' auto' : ''}` }}>
        <span className="self-end pb-1.5 text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">Percentile</span>
        {series.map((s, i) => (
          <span key={s.label + i} className={cn('flex items-start justify-end gap-1 self-end pb-1.5 text-right text-[11px] leading-tight font-medium text-fg-2', !shown[i] && 'opacity-40')}>
            <span className="mt-[4px] size-1.5 shrink-0 rounded-full" style={{ background: colorOf(i) }} />
            <span className="max-w-[76px] break-words">{s.label}</span>
          </span>
        ))}
        {two && <span className="self-end pb-1.5 text-right text-[11px] font-medium text-fg-3">Δ</span>}
        {percentiles.map((p, j) => {
          const on = pIdx === j
          const dd = two ? delta(qs[0][j], qs[1][j]) : null
          return (
            <div key={p} className={cn('contents', on && '[&>*]:bg-[color-mix(in_oklab,var(--accent)_9%,transparent)]')}>
              <span className={cn('rounded-l-md border-t border-border py-[3px] pl-1 font-medium', on ? 'text-fg' : 'text-fg-2')}>{percentileName(p)}</span>
              {series.map((s, i) => (
                <span key={s.label + i} className={cn('num border-t border-border py-[3px] text-right text-fg', !shown[i] && 'opacity-40')}>
                  {Number.isFinite(qs[i][j]) ? fmtV(qs[i][j]) : '—'}
                </span>
              ))}
              {dd && (
                <span className="num rounded-r-md border-t border-border py-[3px] pr-1 text-right font-medium" style={{ color: dd.d > 0 ? 'var(--red)' : dd.d < 0 ? 'var(--green)' : 'var(--fg-3)' }}>
                  {dd.d > 0 ? '+' : dd.d < 0 ? '−' : ''}
                  {tf.fixed(Math.abs(dd.rel) * 100, 0)}%
                </span>
              )}
            </div>
          )
        })}
        {slo != null && (
          <>
            <span className="border-t border-border-strong py-[3px] pl-1 font-medium text-fg-2">≤ {fmtV(slo)}</span>
            {series.map((s, i) => (
              <span key={s.label + i} className={cn('num border-t border-border-strong py-[3px] text-right font-semibold text-fg', !shown[i] && 'opacity-40')}>
                {Number.isFinite(sloShares[i]) ? pctOf(sloShares[i]) : '—'}
              </span>
            ))}
            {two && (
              <span className="num border-t border-border-strong py-[3px] pr-1 text-right text-fg-3">
                {Number.isFinite(sloShares[0]) && Number.isFinite(sloShares[1]) ? `${sloShares[1] >= sloShares[0] ? '+' : '−'}${tf.fixed(Math.abs(sloShares[1] - sloShares[0]) * 100, 1)} pt` : ''}
              </span>
            )}
          </>
        )}
        <span className="border-t border-border py-[3px] pl-1 text-fg-3">Samples</span>
        {series.map((s, i) => (
          <span key={s.label + i} className="num border-t border-border py-[3px] text-right text-fg-3">
            {tf.int(sorted[i].length)}
          </span>
        ))}
        {two && <span className="border-t border-border" />}
      </div>
    </div>
  )

  return (
    <div ref={ref} className={cn('relative flex min-w-0 flex-col', className)} style={{ minHeight: height }}>
      <div className={cn('flex min-w-0', side ? 'items-start gap-6' : 'flex-col')}>
        <div
          role="figure"
          aria-label={label}
          tabIndex={0}
          className={cn('relative min-w-0 shrink-0 rounded-lg select-none', FOCUS_RING)}
          style={{ width: svgW || '100%', height: svgH, touchAction: 'pan-y', cursor: 'crosshair' }}
          onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons ? fromPointer(e) : undefined)}
          onPointerDown={fromPointer}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
          onKeyDown={(e) => {
            const nk = stepIndex(e.key, percentiles.length, key, { wrap: false })
            if (nk === undefined) return
            e.preventDefault()
            setHover(null)
            setKey(nk)
          }}
          onBlur={() => {
            setKey(null)
            setHover(null)
          }}
        >
          {svgW > 0 && (
            <svg width={svgW} height={svgH} className="absolute inset-0 overflow-visible">
              {/* y grid */}
              {yTicks.map((v) => (
                <g key={'y' + v}>
                  <line x1={padL} x2={padL + plotW} y1={Math.round(Y(v)) + 0.5} y2={Math.round(Y(v)) + 0.5} stroke={(ccdf ? v === floor : v === 0) ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={(ccdf ? v === floor : v === 0) ? undefined : '2 4'} />
                  <text x={padL - 8} y={Y(v) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                    {ccdf ? tf.pct(v, Math.max(0, -Math.round(Math.log10(v)) - 2)) : tf.pct(v, 0)}
                  </text>
                </g>
              ))}
              <text x={4} y={padT - 13} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                {ccdf ? 'Slower than x' : 'At or under x'}
              </text>

              {/* x axis */}
              {xTicks.map((v) => (
                <g key={'x' + v}>
                  <line x1={X(v)} x2={X(v)} y1={padT} y2={y0} stroke="var(--border)" strokeDasharray="2 4" />
                  <line x1={X(v)} x2={X(v)} y1={y0} y2={y0 + 4} stroke="var(--fg-4)" />
                  <text x={X(v)} y={y0 + 16} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                    {tick(v)}
                  </text>
                </g>
              ))}
              <text x={padL + plotW} y={y0 + 33} textAnchor="end" className="fill-fg-3 text-[11px] font-medium">
                Latency{unit ? `, ${unit}` : ''}
                {useLog ? ' (log)' : ''}
              </text>

              {/* percentile guides */}
              {percentiles.map((p, j) => {
                if (ccdf && 1 - p < floor * 0.999) return null
                const y = yOfP(p)
                return <line key={'g' + p} x1={padL} x2={padL + plotW} y1={y} y2={y} stroke={pIdx === j ? 'var(--fg-2)' : 'var(--fg-4)'} strokeOpacity={pIdx === j ? 0.8 : 0.45} strokeDasharray="1 3" />
              })}
              {(() => {
                const vis = percentiles.map((p, j) => ({ p, j })).filter(({ p }) => !(ccdf && 1 - p < floor * 0.999))
                const ys = dodge(
                  vis.map(({ p }) => yOfP(p)),
                  13,
                  padT - 6,
                  y0 + 4,
                )
                return vis.map(({ p, j }, q) => (
                  <text key={'gl' + p} x={padL + plotW + 6} y={ys[q] + 3.6} className={cn('num text-[10.5px]', pIdx === j ? 'fill-fg font-semibold' : 'fill-fg-3 font-medium')}>
                    {percentileName(p)}
                  </text>
                ))
              })()}

              {/* SLO */}
              {slo != null && sloIn && (
                <g pointerEvents="none">
                  <rect x={X(slo)} y={padT} width={Math.max(0, padL + plotW - X(slo))} height={plotH} fill={mix('var(--red)', 4)} />
                  <line x1={X(slo)} x2={X(slo)} y1={padT - 6} y2={y0} stroke="var(--red)" strokeWidth={1.25} strokeDasharray="4 3" />
                  <SvgChip x={clamp(X(slo), padL + 40, padL + plotW - 40)} y={padT - 14} text={`${sloLabel} ${fmtV(slo)}`} color="var(--red)" strong />
                </g>
              )}

              {/* curves */}
              <g className="anim-fade">
                {series.map((s, i) =>
                  shown[i] ? <path key={s.label + i} d={curves[i]} fill="none" stroke={colorOf(i)} strokeWidth={2} strokeLinejoin="round" style={{ transition: 'opacity .18s' }} /> : null,
                )}
              </g>

              {/* percentile markers */}
              {series.map((s, i) =>
                shown[i]
                  ? percentiles.map((p, j) => {
                      const q = qs[i][j]
                      if (!Number.isFinite(q) || (ccdf && 1 - p < floor * 0.999)) return null
                      const on = pIdx === j
                      return <circle key={s.label + i + p} cx={X(q)} cy={yOfP(p)} r={on ? 4.5 : 3} fill={on ? colorOf(i) : 'var(--surface)'} stroke={colorOf(i)} strokeWidth={1.75} pointerEvents="none" />
                    })
                  : null,
              )}

              {/* SLO crossings */}
              {slo != null &&
                sloIn &&
                series.map((_, i) => {
                  if (!shown[i] || !Number.isFinite(sloShares[i])) return null
                  const cy = Y(ccdf ? 1 - sloShares[i] : sloShares[i])
                  const right = X(slo) < padL + plotW - 70
                  return (
                    <g key={'slo' + i} pointerEvents="none">
                      <circle cx={X(slo)} cy={cy} r={3.5} fill={colorOf(i)} stroke="var(--surface)" strokeWidth={1.5} />
                      <SvgChip x={X(slo) + (right ? 8 : -8)} y={sloY[i]} anchor={right ? 'start' : 'end'} text={`${pctOf(sloShares[i])} ≤`} color={colorOf(i)} strong />
                    </g>
                  )
                })}

              {/* keyed percentile: value chips */}
              {pIdx != null &&
                (() => {
                  const p = percentiles[pIdx]
                  if (ccdf && 1 - p < floor * 0.999) return null
                  const idx = series.map((_, i) => i).filter((i) => shown[i] && Number.isFinite(qs[i][pIdx]))
                  const xs = dodge(
                    idx.map((i) => X(qs[i][pIdx])),
                    76,
                    padL + 36,
                    padL + plotW - 36,
                  )
                  return idx.map((i, q) => <SvgChip key={'kc' + i} x={xs[q]} y={yOfP(p) - 16} text={fmtV(qs[i][pIdx])} color={colorOf(i)} solid strong />)
                })()}

              {/* hover crosshair */}
              {hover && (
                <g pointerEvents="none">
                  <line x1={X(hover.v)} x2={X(hover.v)} y1={padT} y2={y0} stroke="var(--fg)" strokeOpacity={0.5} strokeDasharray="3 3" />
                  <line x1={padL} x2={padL + plotW} y1={yOfP(hover.p)} y2={yOfP(hover.p)} stroke="var(--fg)" strokeOpacity={0.3} strokeDasharray="3 3" />
                  {series.map((_, i) => {
                    if (!shown[i]) return null
                    const F = ecdf(sorted[i], hover.v)
                    const q = quantile(sorted[i], hover.p)
                    return (
                      <g key={'h' + i}>
                        <circle cx={X(hover.v)} cy={ccdf ? Y(1 - F) : Y(F)} r={3.5} fill="var(--surface)" stroke={colorOf(i)} strokeWidth={2} />
                        {Number.isFinite(q) && X(q) >= padL && X(q) <= padL + plotW && <circle cx={X(q)} cy={yOfP(hover.p)} r={2.5} fill={colorOf(i)} />}
                      </g>
                    )
                  })}
                </g>
              )}

              {!any && (
                <text x={padL + plotW / 2} y={padT + plotH / 2} textAnchor="middle" className="fill-fg-3 text-[12px]">
                  No samples
                </text>
              )}
            </svg>
          )}

          {hover && svgW > 0 && (
            <Tip x={pos[0]} y={pos[1]} width={svgW} height={svgH} w={230} h={210}>
              <TipTitle sub={ccdf ? 'Share slower, and latency at the pointer’s percentile' : 'Share at or under, and latency at the pointer’s percentile'}>At {fmtV(hover.v)}</TipTitle>
              {series.map((s, i) => {
                if (!shown[i]) return null
                const F = ecdf(sorted[i], hover.v)
                return (
                  <TipRow
                    key={'a' + i}
                    label={s.label}
                    value={ccdf ? (F >= 1 ? 'none slower' : `${pctOf(1 - F)} slower`) : pLabel(F)}
                    color={colorOf(i)}
                    strong
                  />
                )
              })}
              <TipRule />
              <div className="mb-0.5 text-[11px] text-fg-3">At {pLabel(hover.p)}</div>
              {series.map((s, i) => (shown[i] ? <TipRow key={'b' + i} label={s.label} value={fmtV(quantile(sorted[i], hover.p))} color={colorOf(i)} /> : null))}
            </Tip>
          )}
        </div>
        {tableEl}
      </div>

      {legend && W > 0 && (
        <div className="relative mt-auto flex h-[30px] shrink-0 flex-wrap items-end gap-x-4 gap-y-1 overflow-hidden">
          {series.map((s, i) => {
            const off = hidden.has(i)
            return (
              <button
                key={s.label + i}
                type="button"
                aria-pressed={!off}
                onClick={() =>
                  setHidden((prev) => {
                    const next = new Set(prev)
                    if (next.has(i)) next.delete(i)
                    else if (next.size < series.length - 1) next.add(i)
                    return next
                  })
                }
                className={cn('inline-flex items-center gap-1.5 rounded-md text-[11.5px] whitespace-nowrap text-fg-2 transition-opacity', off && 'opacity-40')}
              >
                <span className="h-[2.5px] w-4 rounded-full" style={{ background: colorOf(i) }} />
                <span className={off ? 'line-through' : undefined}>{s.label}</span>
                <span className="num text-fg-3">{tf.int(sorted[i].length)}</span>
              </button>
            )
          })}
          <span className="ml-auto flex items-center gap-1.5 text-[11px] text-fg-3">
            <span className="size-2 rounded-full border-[1.75px] border-fg-3 bg-surface" />
            {percentiles.map(percentileName).join(' · ')}
          </span>
          <ExportLegend
            width={W}
            height={20}
            items={[
              ...series.filter((_, i) => !hidden.has(i)).map((s) => ({ label: s.label, color: colorOf(series.indexOf(s)), mark: 'line' as const })),
              ...(slo != null ? [{ label: `${sloLabel} ${fmtV(slo)}`, color: 'var(--red)', mark: 'tick' as const }] : []),
            ]}
          />
        </div>
      )}
      {table && W > 0 && <ExportMirror target={tableRef} />}

      {pIdx != null && (
        <div className="sr-only" aria-live="polite">
          {`${percentileName(percentiles[pIdx])}: ${series
            .map((s, i) => (sorted[i].length ? `${s.label} ${fmtV(qs[i][pIdx])}` : `${s.label} no samples`))
            .join(', ')}`}
        </div>
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'series', label: 'Series' },
          { key: 'samples', label: 'Samples', format: (v) => tf.int(v as number) },
          { key: 'mean', label: 'Mean', format: (v) => (v == null ? '' : fmtV(v as number)) },
          ...percentiles.map((p) => ({ key: percentileName(p), label: percentileName(p), format: (v: unknown) => (v == null ? '' : fmtV(v as number)) })),
          ...(slo != null ? [{ key: 'underSlo', label: `At or under ${fmtV(slo)}`, format: (v: unknown) => (v == null ? '' : pctOf(v as number)) }] : []),
        ]}
        rows={latencyCdfToRows(series, percentiles, slo)}
      />
    </div>
  )
}
