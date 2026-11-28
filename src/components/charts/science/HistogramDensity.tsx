import { useId, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, KeyMark, SciTip, SvgChip, Sym, sciFormat, stepKey, usePlotPointer } from './parts'
import { kde, linspace, niceDomain, normPdf, quantile, scaleLinear, silverman, summarize, ticks as niceTicks } from './util'

export interface HistogramDensityProps {
  /** Raw observations. */
  values: number[]
  height?: number
  /** Number of bins, or 'auto' for the Freedman–Diaconis rule. */
  bins?: number | 'auto'
  /** Value axis title with units, e.g. "Systolic BP (mmHg)". */
  axisLabel?: string
  /** Unit appended in readouts, e.g. "mmHg". */
  unit?: string
  format?: (v: number) => string
  domain?: [number, number]
  color?: string
  showKde?: boolean
  /** Overlay the normal distribution with the sample mean and SD. */
  showNormal?: boolean
  showRug?: boolean
  /** Quantile markers; tails beyond the outer two are shaded. */
  quantiles?: number[]
  showMean?: boolean
  showMedian?: boolean
  /** Summary statistics box in the top-right corner. */
  showStats?: boolean
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description of the histogram. */
  ariaLabel?: string
  className?: string
}

/** Bins `values` the way the chart does (Freedman–Diaconis when `bins` is 'auto'). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function histogramBins(values: number[], bins: number | 'auto' = 'auto', domain?: [number, number]) {
  const s = summarize(values)
  const [lo, hi] = domain ?? niceDomain(s.min, s.max, 8)
  const fd = 2 * s.iqr * Math.pow(s.n, -1 / 3)
  const k = bins === 'auto' ? Math.max(8, Math.min(80, Math.round((hi - lo) / (fd || 1)))) : bins
  const bw = (hi - lo) / k
  const counts = new Array(k).fill(0)
  for (const v of values) {
    const b = Math.floor((v - lo) / bw)
    if (b >= 0 && b < k) counts[b]++
    else if (v === hi) counts[k - 1]++
  }
  const cum: number[] = []
  counts.reduce((a, c, i) => (cum[i] = a + c), 0)
  return { s, lo, hi, k, bw, counts, cum }
}

/** One row per bin: range, count, share and cumulative share (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function histogramDensityToRows(values: number[], { bins = 'auto', domain }: { bins?: number | 'auto'; domain?: [number, number] } = {}) {
  const h = histogramBins(values, bins, domain)
  return h.counts.map((c, i) => ({
    from: +(h.lo + i * h.bw).toPrecision(12),
    to: +(h.lo + (i + 1) * h.bw).toPrecision(12),
    count: c,
    share: h.s.n ? c / h.s.n : 0,
    cumulative: h.s.n ? h.cum[i] / h.s.n : 0,
  }))
}

const PAD_L = 46
const PAD_R = 14
const TOP = 30
const AXIS_H = 44
const RUG = 9

/**
 * Histogram with a Gaussian KDE, optional fitted normal, mean/median and quantile markers,
 * a rug of raw observations and a summary box. Data: `values: number[]`.
 *
 * Pointer, touch and keyboard: hover, tap or drag over a bin for its readout; focus the chart
 * and use ←/→ (Home/End) to step through bins, Esc to clear.
 * Scale: comfortable to ~100k values (the KDE costs n × 220 evaluations); above 20k values the
 * rug is thinned to an even 20k-tick sample.
 */
export function HistogramDensity({
  values,
  height = 340,
  bins = 'auto',
  axisLabel,
  unit = '',
  format: formatProp,
  domain,
  color = 'var(--accent)',
  showKde = true,
  showNormal = true,
  showRug = true,
  quantiles = [0.05, 0.95],
  showMean = true,
  showMedian = true,
  showStats = true,
  locale,
  ariaLabel,
  className,
}: HistogramDensityProps) {
  const [ref, { width: W }] = useMeasure()
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const statsRef = useRef<HTMLDivElement>(null)
  const nf = sciFormat(locale)
  const format = formatProp ?? ((v: number) => nf.fixed(v, 1))

  const d = useMemo(() => {
    const { s, lo, hi, k, bw, counts, cum } = histogramBins(values, bins, domain)
    const xs = linspace(lo, hi, 220)
    const scale = s.n * bw // density → expected count per bin
    const dens = kde(values, xs, silverman(values)).map((v) => v * scale)
    const norm = xs.map((x) => normPdf(x, s.mean, s.sd) * scale)
    const qs = quantiles.map((p) => ({ p, v: quantile(s.sorted, p) }))
    const yMax = Math.max(...counts, ...(showKde ? dens : [0]), ...(showNormal ? norm : [0])) * 1.08
    return { s, lo, hi, k, bw, counts, cum, xs, dens, norm, qs, yMax }
  }, [values, bins, domain, quantiles, showKde, showNormal])

  const x0 = PAD_L
  const x1 = Math.max(x0 + 40, W - PAD_R)
  const yBase = height - AXIS_H - (showRug ? RUG + 4 : 0)
  const sx = useMemo(() => scaleLinear([d.lo, d.hi], [x0, x1]), [d.lo, d.hi, x0, x1])
  const yTicks = niceTicks(0, d.yMax, 4)
  const sy = scaleLinear([0, Math.max(yTicks[yTicks.length - 1], d.yMax)], [yBase, TOP])
  const xTicks = niceTicks(d.lo, d.hi, Math.max(4, Math.floor((x1 - x0) / 70)))
  const bwPx = (x1 - x0) / d.k
  const tailLo = d.qs.length >= 2 ? d.qs[0].v : -Infinity
  const tailHi = d.qs.length >= 2 ? d.qs[d.qs.length - 1].v : Infinity

  const pointer = usePlotPointer(
    (x, y) => {
      const b = Math.floor((x - x0) / bwPx)
      setHover(b >= 0 && b < d.k && y < yBase + RUG + 6 ? b : null)
    },
    () => setHover(null),
  )

  const line = (ys: number[]) => 'M' + d.xs.map((x, i) => `${sx(x).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join('L')
  const kdeArea = line(d.dens) + `L${x1},${yBase}L${x0},${yBase}Z`

  /* rug as a single path */
  const rug = useMemo(() => {
    if (!showRug || !W) return ''
    let p = ''
    const stride = values.length > 20000 ? values.length / 20000 : 1
    for (let i = 0; i < values.length; i += stride) {
      const x = sx(values[Math.floor(i)])
      if (x >= x0 && x <= x1) p += `M${x.toFixed(1)},${yBase + 4}v${RUG}`
    }
    return p
  }, [values, showRug, W, yBase, sx, x0, x1])

  const hb = hover != null && hover < d.k ? { lo: d.lo + hover * d.bw, hi: d.lo + (hover + 1) * d.bw, c: d.counts[hover], cum: d.cum[hover] } : null
  const u = unit ? ` ${unit}` : ''
  const label = ariaLabel ?? `Histogram with density of ${axisLabel ?? 'values'}, n = ${d.s.n}`

  /* Readout placement: beside the hovered bin (never over it), below the mean / median /
     quantile labels, and clear of the stats box in the top-right corner. */
  const TIP_W = 190
  const statsLeft = showStats ? W - 16 - 148 : W
  const tipRight = hb ? sx(hb.hi) + 14 + TIP_W <= statsLeft - 4 : true
  const tipLeft = hb ? sx(hb.lo) - 14 - TIP_W >= 0 : true
  const tipSide: 'left' | 'right' = tipRight ? 'right' : tipLeft ? 'left' : sx(hb?.lo ?? 0) > W / 2 ? 'left' : 'right'
  const tipTop = (showMean || showMedian ? TOP + 26 : TOP - 4) + 6

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        const n = stepKey(e, d.k, hover, { next: ['ArrowRight'], prev: ['ArrowLeft'] })
        if (n === undefined) return
        e.preventDefault()
        setHover(n)
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            <linearGradient id={`${uid}-kde`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.16} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
            <pattern id={`${uid}-tail`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="1.3" height="5" fill={color} opacity={0.4} />
            </pattern>
          </defs>

          <AxisY ticks={yTicks} scale={sy} x={x0} y0={TOP} y1={yBase} title="Count" grid={[x0, x1]} baseline={false} format={nf.str} />
          <AxisX ticks={xTicks} scale={sx} y={height - AXIS_H} x0={x0} x1={x1} format={nf.str} title={axisLabel} />

          {/* bars */}
          <g className="anim-grow-y" style={{ transformOrigin: `0 ${yBase}px` }}>
            {d.counts.map((c, i) => {
              const bx = sx(d.lo + i * d.bw)
              const mid = d.lo + (i + 0.5) * d.bw
              const tail = mid < tailLo || mid > tailHi
              const on = hover === i
              const h = yBase - sy(c)
              const w = Math.max(0.5, bwPx - (bwPx > 5 ? 1 : 0))
              return (
                <g key={i}>
                  <rect
                    x={bx + 0.5}
                    y={sy(c)}
                    width={w}
                    height={h}
                    rx={bwPx > 7 ? 1.5 : 0}
                    fill={on ? `color-mix(in oklab, ${color} 55%, var(--surface))` : `color-mix(in oklab, ${color} ${tail ? 10 : 24}%, var(--surface))`}
                  />
                  {tail && <rect x={bx + 0.5} y={sy(c)} width={w} height={h} fill={`url(#${uid}-tail)`} />}
                  {h > 1 && <line x1={bx + 0.5} x2={bx + 0.5 + w} y1={sy(c) + 0.5} y2={sy(c) + 0.5} stroke={color} strokeOpacity={on ? 1 : 0.55} strokeWidth={on ? 1.5 : 1} />}
                </g>
              )
            })}
          </g>
          <line x1={x0} x2={x1} y1={yBase + 0.5} y2={yBase + 0.5} stroke="var(--border-strong)" />

          {showKde && (
            <g pointerEvents="none" className="anim-fade">
              <path d={kdeArea} fill={`url(#${uid}-kde)`} />
              <path d={line(d.dens)} fill="none" stroke="var(--surface)" strokeWidth={4.5} strokeOpacity={0.85} />
              <path d={line(d.dens)} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
            </g>
          )}
          {showNormal && <path d={line(d.norm)} fill="none" stroke="var(--fg-2)" strokeWidth={1.25} strokeDasharray="5 4" pointerEvents="none" />}

          {/* quantiles */}
          {d.qs.map((q) => (
            <g key={q.p} pointerEvents="none">
              <line x1={sx(q.v)} x2={sx(q.v)} y1={TOP - 6} y2={yBase} stroke="var(--fg-3)" strokeDasharray="1.5 3" />
              <SvgChip x={sx(q.v)} y={TOP - 15} text={`P${Math.round(q.p * 100)} ${format(q.v)}`} color="var(--fg-2)" />
            </g>
          ))}
          {showMedian && (
            <g pointerEvents="none">
              <line x1={sx(d.s.median)} x2={sx(d.s.median)} y1={TOP + 4} y2={yBase} stroke="var(--fg)" strokeWidth={1.25} strokeDasharray="4 3" />
            </g>
          )}
          {showMean && (
            <g pointerEvents="none">
              <line x1={sx(d.s.mean)} x2={sx(d.s.mean)} y1={TOP + 4} y2={yBase} stroke="var(--fg)" strokeWidth={1.5} />
              <circle cx={sx(d.s.mean)} cy={TOP + 4} r={3} fill="var(--fg)" />
            </g>
          )}
          {(showMean || showMedian) && (
            <g pointerEvents="none">
              {showMedian && (
                <text
                  x={sx(d.s.median) + (d.s.median >= d.s.mean ? 6 : -6)}
                  y={TOP + 22}
                  textAnchor={d.s.median >= d.s.mean ? 'start' : 'end'}
                  className="num fill-fg-2 text-[10.5px] font-medium"
                  style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}
                >
                  Mdn {format(d.s.median)}
                </text>
              )}
              {showMean && (
                <text
                  x={sx(d.s.mean) + (d.s.median >= d.s.mean ? -6 : 6)}
                  y={TOP + 8}
                  textAnchor={d.s.median >= d.s.mean ? 'end' : 'start'}
                  className="num fill-fg text-[10.5px] font-semibold"
                  style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}
                >
                  Mean {format(d.s.mean)}
                </text>
              )}
            </g>
          )}

          {showRug && <path d={rug} stroke={color} strokeOpacity={Math.min(0.5, 40 / Math.sqrt(values.length))} strokeWidth={1} pointerEvents="none" />}

          {hb && (
            <g pointerEvents="none">
              <line x1={sx(hb.lo)} x2={sx(hb.lo)} y1={TOP} y2={yBase} stroke={color} strokeOpacity={0.5} />
              <line x1={sx(hb.hi)} x2={sx(hb.hi)} y1={TOP} y2={yBase} stroke={color} strokeOpacity={0.5} />
            </g>
          )}
        </svg>
      )}

      {W > 0 && showStats && (
        <div ref={statsRef} className="pointer-events-none absolute top-[38px] right-[16px] w-[148px] rounded-lg border border-border bg-surface/90 px-2.5 py-2 text-[11px] shadow-btn backdrop-blur-sm">
          {[
            [<Sym key="n">n</Sym>, nf.int(d.s.n)],
            ['Mean', format(d.s.mean)],
            ['SD', format(d.s.sd)],
            ['Median', format(d.s.median)],
            ['IQR', `${format(d.s.q1)}–${format(d.s.q3)}`],
            ['Skewness', nf.fixed(d.s.skew, 2)],
            ['Kurtosis', nf.fixed(d.s.kurtosis, 2)],
          ].map(([k, v], i) => (
            <div key={i} className="flex items-baseline justify-between gap-2 leading-[17px]">
              <span className="text-fg-3">{k}</span>
              <span className="num font-medium text-fg">{v}</span>
            </div>
          ))}
          <div className="mt-1.5 flex flex-col gap-1 border-t border-border pt-1.5 text-fg-3">
            {showKde && (
              <span className="flex items-center gap-1.5">
                <KeyMark color={color} kind="line" /> KDE (Gaussian)
              </span>
            )}
            {showNormal && (
              <span className="flex items-center gap-1.5">
                <KeyMark color="var(--fg-2)" kind="dash" /> Normal fit
              </span>
            )}
          </div>
        </div>
      )}

      {W > 0 && showStats && <ExportMirror target={statsRef} />}

      {W > 0 && hb && (
        <SciTip
          x={tipSide === 'right' ? sx(hb.hi) : sx(hb.lo)}
          y={tipTop}
          anchor="top"
          side={tipSide}
          W={W}
          width={TIP_W}
          title={`${format(hb.lo)}–${format(hb.hi)}${u}`}
          subtitle={`bin ${hover! + 1}/${d.k}`}
          rows={[
            { label: 'Count', value: nf.int(hb.c), color },
            { label: 'Share', value: nf.pct(hb.c / d.s.n, 1) },
            { label: 'Cumulative', value: nf.pct(hb.cum / d.s.n, 1) },
            { label: 'KDE (expected)', value: nf.fixed(d.dens[Math.round(((hover! + 0.5) / d.k) * (d.xs.length - 1))], 1) },
          ]}
        />
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'bin', label: `Bin${u}` },
          { key: 'count', label: 'Count', format: (v) => nf.int(v as number) },
          { key: 'share', label: 'Share', format: (v) => nf.pct(v as number, 1) },
          { key: 'cumulative', label: 'Cumulative', format: (v) => nf.pct(v as number, 1) },
        ]}
        rows={d.counts.map((c, i) => ({ bin: `${format(d.lo + i * d.bw)}–${format(d.lo + (i + 1) * d.bw)}`, count: c, share: c / (d.s.n || 1), cumulative: d.cum[i] / (d.s.n || 1) }))}
      />
    </figure>
  )
}
