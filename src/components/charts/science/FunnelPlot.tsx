import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, KeyMark, pValue, SciTip, sciFormat, Sym, usePlotPointer } from './parts'
import { clamp, logTicks, normCdf, scaleLinear, tTwoSided, ticks as niceTicks } from './util'

export interface FunnelStudy {
  label: string
  /** Second line in the readout, e.g. "2019 · Bergen". */
  detail?: string
  n?: number
  /** Effect in display units (a ratio for log measures). */
  estimate: number
  /** Standard error on the analysis scale (log scale for ratio measures). Give this, or `lo` and `hi`. */
  se?: number
  /** 95% confidence limits, used to derive the standard error when `se` is missing. */
  lo?: number
  hi?: number
}

export type FunnelModel = 'fixed' | 'random'

export interface FunnelPlotProps {
  studies: FunnelStudy[]
  /** Effect measure for headers, e.g. "SMD", "log OR", "RR". */
  measure?: string
  /** Ratio measures: pooled and drawn on the log scale, labelled in ratio units. */
  log?: boolean
  /** The funnel is centred on this pooled estimate (default fixed effect, as in most funnel plots). */
  model?: FunnelModel
  /** `pseudo`: pseudo 95% / 99% limits around the pooled effect. `contours`: contour-enhanced, significance regions around the null. */
  view?: 'pseudo' | 'contours'
  /** Draw Egger's regression line and report its test (default on). */
  egger?: boolean
  /** Duval & Tweedie trim and fill: impute the missing studies (open circles) and show the adjusted estimate. */
  trimFill?: boolean
  /** Labels under the axis either side of the null. */
  favours?: [string, string]
  /** Axis domain in display units. */
  domain?: [number, number]
  format?: (v: number) => string
  height?: number
  locale?: string
  ariaLabel?: string
  className?: string
}

const Z95 = 1.959964
const Z99 = 2.575829
const Z90 = 1.644854

/** Effects and standard errors on the analysis scale. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function funnelPoints(studies: FunnelStudy[], log = false) {
  const tf = (v: number) => (log ? Math.log(v) : v)
  return studies
    .map((s, i) => {
      const y = tf(s.estimate)
      const se = s.se ?? (s.lo != null && s.hi != null ? (tf(s.hi) - tf(s.lo)) / (2 * Z95) : NaN)
      return { i, y, se }
    })
    .filter((p) => Number.isFinite(p.y) && p.se > 0)
}

export interface PooledEffect {
  estimate: number
  se: number
  lo: number
  hi: number
  z: number
  p: number
  /** DerSimonian–Laird between-study variance (0 for the fixed effect). */
  tau2: number
  Q: number
  df: number
  I2: number
  /** Normalised weights of the studies. */
  weights: number[]
}

/** Inverse-variance pooling; `random` adds the DerSimonian–Laird τ². */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function pooledEffect(ys: number[], ses: number[], model: FunnelModel = 'fixed'): PooledEffect {
  const w = ses.map((s) => 1 / (s * s))
  const sw = w.reduce((a, b) => a + b, 0)
  const fixed = w.reduce((a, wi, i) => a + wi * ys[i], 0) / sw
  const Q = w.reduce((a, wi, i) => a + wi * (ys[i] - fixed) ** 2, 0)
  const df = ys.length - 1
  const c = sw - w.reduce((a, wi) => a + wi * wi, 0) / sw
  const tau2 = model === 'random' && df > 0 ? Math.max(0, (Q - df) / (c || 1)) : 0
  const wr = ses.map((s) => 1 / (s * s + tau2))
  const swr = wr.reduce((a, b) => a + b, 0)
  const estimate = wr.reduce((a, wi, i) => a + wi * ys[i], 0) / swr
  const se = Math.sqrt(1 / swr)
  const z = estimate / se
  return {
    estimate,
    se,
    lo: estimate - Z95 * se,
    hi: estimate + Z95 * se,
    z,
    p: 2 * (1 - normCdf(Math.abs(z))),
    tau2,
    Q,
    df,
    I2: Q > 0 ? Math.max(0, (Q - df) / Q) : 0,
    weights: wr.map((x) => x / swr),
  }
}

export interface EggerTest {
  /** Intercept of z = y/SE on precision 1/SE: the asymmetry. */
  intercept: number
  se: number
  lo: number
  hi: number
  t: number
  df: number
  p: number
  /** Slope: the effect estimate corrected for small-study effects. */
  slope: number
}

/** Egger's regression test for funnel asymmetry (Egger et al., 1997). Needs three or more studies. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function eggerTest(ys: number[], ses: number[]): EggerTest | null {
  const n = ys.length
  if (n < 3) return null
  const x = ses.map((s) => 1 / s)
  const z = ys.map((y, i) => y / ses[i])
  const xbar = x.reduce((a, b) => a + b, 0) / n
  const zbar = z.reduce((a, b) => a + b, 0) / n
  let sxx = 0
  let sxz = 0
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - xbar) ** 2
    sxz += (x[i] - xbar) * (z[i] - zbar)
  }
  if (!(sxx > 0)) return null
  const slope = sxz / sxx
  const intercept = zbar - slope * xbar
  let sse = 0
  for (let i = 0; i < n; i++) sse += (z[i] - intercept - slope * x[i]) ** 2
  const df = n - 2
  const s2 = sse / df
  const se = Math.sqrt(s2 * (1 / n + (xbar * xbar) / sxx))
  const t = intercept / (se || 1e-12)
  const tc = tCrit(df)
  return { intercept, se, lo: intercept - tc * se, hi: intercept + tc * se, t, df, p: tTwoSided(t, df), slope }
}

/** Two-sided 95% t critical value (bisection on the CDF; df ≥ 1). */
function tCrit(df: number) {
  let lo = 0
  let hi = 100
  for (let k = 0; k < 80; k++) {
    const m = (lo + hi) / 2
    if (tTwoSided(m, df) > 0.05) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}

/** Ranks of |d| (1 = smallest), ties sharing the mean rank. */
function absRanks(d: number[]) {
  const idx = d.map((v, i) => [Math.abs(v), i] as const).sort((a, b) => a[0] - b[0])
  const r = new Array<number>(d.length)
  for (let k = 0; k < idx.length; ) {
    let j = k
    while (j + 1 < idx.length && Math.abs(idx[j + 1][0] - idx[k][0]) < 1e-12) j++
    for (let q = k; q <= j; q++) r[idx[q][1]] = (k + j) / 2 + 1
    k = j + 1
  }
  return r
}

/** Duval & Tweedie's L0 estimator of the number of missing studies from deviations y − θ (excess on the positive side). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function l0Estimator(deviations: number[]) {
  const n = deviations.length
  const r = absRanks(deviations)
  const Sr = deviations.reduce((s, d, i) => s + (d > 0 ? r[i] : 0), 0)
  return (4 * Sr - n * (n + 1)) / (2 * n - 1)
}

export interface TrimFillResult {
  /** Estimated number of missing studies. */
  k0: number
  /** The side the missing studies are imputed on. */
  side: 'left' | 'right'
  /** Imputed studies on the analysis scale (mirror images of the trimmed ones). */
  filled: { y: number; se: number; mirrorOf: number }[]
  /** Pooled effect with the imputed studies added. */
  adjusted: PooledEffect
  iterations: number
}

/**
 * Trim and fill (Duval & Tweedie, 2000) with the L0 estimator. The side follows the sign of a
 * weighted regression of the effects on their standard errors (as in metafor), unless given.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function trimAndFill(ys: number[], ses: number[], { model = 'fixed', side: sideProp, maxIter = 100 }: { model?: FunnelModel; side?: 'left' | 'right'; maxIter?: number } = {}): TrimFillResult {
  const n = ys.length
  let side = sideProp
  if (!side) {
    const w = ses.map((s) => 1 / (s * s))
    const sw = w.reduce((a, b) => a + b, 0)
    const xb = w.reduce((a, wi, i) => a + wi * ses[i], 0) / sw
    const yb = w.reduce((a, wi, i) => a + wi * ys[i], 0) / sw
    let num = 0
    let den = 0
    for (let i = 0; i < n; i++) {
      num += w[i] * (ses[i] - xb) * (ys[i] - yb)
      den += w[i] * (ses[i] - xb) ** 2
    }
    side = den > 0 && num / den < 0 ? 'right' : 'left'
  }
  // Work as if studies are missing on the left: flip for the right.
  const sgn = side === 'left' ? 1 : -1
  const y = ys.map((v) => v * sgn)
  const order = y.map((_, i) => i).sort((a, b) => y[a] - y[b])
  let k0 = 0
  let theta = 0
  let it = 0
  for (; it < maxIter; it++) {
    const keep = order.slice(0, n - k0)
    theta = pooledEffect(
      keep.map((i) => y[i]),
      keep.map((i) => ses[i]),
      model,
    ).estimate
    const next = clamp(Math.round(l0Estimator(y.map((v) => v - theta))), 0, Math.max(0, n - 2))
    if (next === k0) break
    k0 = next
  }
  if (k0 === 0) theta = pooledEffect(y, ses, model).estimate
  const trimmed = order.slice(n - k0)
  const filled = trimmed.map((i) => ({ y: (2 * theta - y[i]) * sgn, se: ses[i], mirrorOf: i }))
  const adjusted = pooledEffect([...ys, ...filled.map((f) => f.y)], [...ses, ...filled.map((f) => f.se)], model)
  return { k0, side, filled, adjusted, iterations: it + 1 }
}

/** One row per study (effect, SE, 95% CI, weight) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function funnelPlotToRows(studies: FunnelStudy[], { log = false, model = 'fixed' }: { log?: boolean; model?: FunnelModel } = {}) {
  const pts = funnelPoints(studies, log)
  const pe = pooledEffect(
    pts.map((p) => p.y),
    pts.map((p) => p.se),
    model,
  )
  const inv = (v: number) => (log ? Math.exp(v) : v)
  return pts.map((p, k) => ({
    study: studies[p.i].label,
    n: studies[p.i].n ?? null,
    estimate: studies[p.i].estimate,
    se: +p.se.toFixed(6),
    lower95: +inv(p.y - Z95 * p.se).toFixed(6),
    upper95: +inv(p.y + Z95 * p.se).toFixed(6),
    weight: +pe.weights[k].toFixed(6),
  }))
}

const LEGEND_H = 26
const PAD_L = 52
const PAD_R = 12
const FOOT_H = 40
const AXIS_H = 52

/**
 * Funnel plot for a meta-analysis: each study's effect against its standard error (precise studies
 * at the top), inside pseudo 95% and 99% confidence limits around the pooled effect, so that small
 * studies missing from one side show up as asymmetry. The contour-enhanced view shades the
 * significance regions around the null instead (p < 0.01, < 0.05, < 0.10), which tells publication
 * bias apart from other small-study effects. Egger's regression line and test, and Duval & Tweedie
 * trim and fill (imputed studies as open circles, the adjusted estimate dashed) are built in.
 * Data: `studies[]` of `{ label, estimate, se }` or `{ label, estimate, lo, hi }`; `log` for ratios.
 *
 * Hover or tap a study for its estimate, CI, weight and distance from the pooled effect. Keyboard:
 * focus the chart, ←/→ step through studies from most to least precise, Esc clears. Comfortable to
 * a few hundred studies.
 */
export function FunnelPlot({
  studies,
  measure = 'SMD',
  log = false,
  model = 'fixed',
  view = 'pseudo',
  egger: showEgger = true,
  trimFill = false,
  favours,
  domain,
  format: formatProp,
  height = 520,
  locale,
  ariaLabel,
  className,
}: FunnelPlotProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const legendRef = useRef<HTMLDivElement>(null)
  const footRef = useRef<HTMLDivElement>(null)
  const nf = sciFormat(locale)
  const format = formatProp ?? ((v: number) => nf.fixed(v, 2))
  const fP = (p: number) => pValue(p, nf, locale)
  const [hover, setHover] = useState<number | null>(null)

  const pts = useMemo(() => funnelPoints(studies, log), [studies, log])
  const ys = useMemo(() => pts.map((p) => p.y), [pts])
  const ses = useMemo(() => pts.map((p) => p.se), [pts])
  const pe = useMemo(() => pooledEffect(ys, ses, model), [ys, ses, model])
  const eg = useMemo(() => (showEgger ? eggerTest(ys, ses) : null), [showEgger, ys, ses])
  const tf = useMemo(() => (trimFill && pts.length >= 3 ? trimAndFill(ys, ses, { model }) : null), [trimFill, pts.length, ys, ses, model])
  const inv = (v: number) => (log ? Math.exp(v) : v)
  const nullV = 0

  const seMax = useMemo(() => {
    const m = Math.max(0, ...ses)
    const step = m > 1 ? 0.25 : m > 0.4 ? 0.1 : m > 0.2 ? 0.05 : 0.02
    return Math.ceil((m * 1.06) / step) * step || 1
  }, [ses])

  /* x domain on the analysis scale */
  const [d0, d1] = useMemo(() => {
    if (domain) return [log ? Math.log(domain[0]) : domain[0], log ? Math.log(domain[1]) : domain[1]] as [number, number]
    const xs = [...ys, ...(tf?.filled.map((f) => f.y) ?? [])]
    const centre = view === 'contours' ? nullV : pe.estimate
    const lo = Math.min(...xs, centre - Z99 * seMax, nullV)
    const hi = Math.max(...xs, centre + Z99 * seMax, nullV)
    const pad = (hi - lo) * 0.04
    return [lo - pad, hi + pad] as [number, number]
  }, [domain, log, ys, tf, view, pe.estimate, seMax])

  const top = LEGEND_H + 14
  const x0 = PAD_L
  const x1 = Math.max(x0 + 80, W - PAD_R)
  const y0 = top
  const y1 = Math.max(y0 + 80, height - AXIS_H - FOOT_H)
  const sx = scaleLinear([d0, d1], [x0, x1])
  const sy = scaleLinear([0, seMax], [y0, y1])

  const xt = useMemo(() => {
    if (!log) return niceTicks(d0, d1, Math.max(4, Math.floor((x1 - x0) / 80)))
    const nice = [0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 4, 5, 10, 20, 50]
    const t = logTicks(Math.exp(d0), Math.exp(d1)).filter((v) => nice.includes(v))
    return t.map(Math.log)
  }, [log, d0, d1, x0, x1])
  const yt = useMemo(() => niceTicks(0, seMax, Math.max(3, Math.floor((y1 - y0) / 52))), [seMax, y0, y1])

  /* precision order for keyboard stepping */
  const order = useMemo(() => pts.map((_, k) => k).sort((a, b) => pts[a].se - pts[b].se), [pts])
  const wMax = Math.max(...pe.weights, 1e-9)
  const radius = (k: number) => 3.2 + 5.2 * Math.sqrt(pe.weights[k] / wMax)

  const pointer = usePlotPointer(
    (mx, my) => {
      let best = -1
      let bd = 22 * 22
      pts.forEach((p, k) => {
        const d = (sx(p.y) - mx) ** 2 + (sy(p.se) - my) ** 2
        if (d < bd) {
          bd = d
          best = k
        }
      })
      setHover(best < 0 ? null : best)
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    if (!pts.length) return
    const pos = hover == null ? -1 : order.indexOf(hover)
    let next: number | null | undefined
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = order[Math.min(order.length - 1, pos + 1)]
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = order[pos < 0 ? order.length - 1 : Math.max(0, pos - 1)]
    else if (e.key === 'Home') next = order[0]
    else if (e.key === 'End') next = order[order.length - 1]
    else if (e.key === 'Escape' && hover != null) next = null
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }

  /* funnel geometry */
  const funnel = (c: number, z: number) => `M${sx(c)},${sy(0)}L${sx(c - z * seMax)},${sy(seMax)}L${sx(c + z * seMax)},${sy(seMax)}Z`
  const fmtX = (v: number) => format(inv(v))
  const ciText = (y: number, se: number) => `${fmtX(y)} [${fmtX(y - Z95 * se)}, ${fmtX(y + Z95 * se)}]`

  const hp = hover != null ? pts[hover] : null
  const hs = hp ? studies[hp.i] : null
  const label =
    ariaLabel ??
    `Funnel plot of ${pts.length} studies, ${model === 'random' ? 'random-effects' : 'fixed-effect'} ${measure} ${ciText(pe.estimate, pe.se)}` +
      (eg ? `; Egger's test p ${fP(eg.p)}` : '') +
      (tf ? `; trim and fill imputes ${tf.k0} ${tf.k0 === 1 ? 'study' : 'studies'}, adjusted ${measure} ${ciText(tf.adjusted.estimate, tf.adjusted.se)}` : '')
  const tableRows = useMemo(() => funnelPlotToRows(studies, { log, model }), [studies, log, model])

  const c = view === 'contours' ? nullV : pe.estimate
  const shade = (pct: number) => `color-mix(in oklab, var(--fg) ${pct}%, var(--surface))`

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <div ref={legendRef} className="absolute top-0 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-fg-2" style={{ left: x0, right: PAD_R }}>
          {view === 'contours' ? (
            <>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-[2px] ring-1 ring-border" style={{ background: 'var(--surface)' }} />
                <Sym>p</Sym> ≥ 0.10
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-[2px]" style={{ background: shade(12) }} />
                0.05–0.10
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-[2px]" style={{ background: shade(7) }} />
                0.01–0.05
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-[2px]" style={{ background: shade(3) }} />
                &lt; 0.01
              </span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1.5">
                <KeyMark color="var(--accent)" kind="band" />
                Pseudo 95% limits
              </span>
              <span className="flex items-center gap-1.5">
                <KeyMark color="var(--fg-3)" kind="dash" />
                99%
              </span>
            </>
          )}
          <span className="flex items-center gap-1.5">
            <KeyMark color="var(--accent)" kind="line" />
            {model === 'random' ? 'Random effects' : 'Fixed effect'}
          </span>
          {eg && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3.5 border-t-[1.5px] border-dotted" style={{ borderColor: 'var(--fg-2)' }} />
              Egger line
            </span>
          )}
          {tf && tf.k0 > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full border-[1.5px] border-dashed" style={{ borderColor: 'var(--orange)' }} />
              Imputed ({tf.k0})
            </span>
          )}
        </div>
      )}
      {W > 0 && <ExportMirror target={legendRef} />}

      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            <clipPath id={`funnel-clip-${pts.length}-${Math.round(W)}`}>
              <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} />
            </clipPath>
          </defs>

          <g clipPath={`url(#funnel-clip-${pts.length}-${Math.round(W)})`}>
            {view === 'contours' ? (
              <>
                <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={shade(3)} />
                <path d={funnel(c, Z99)} fill={shade(7)} />
                <path d={funnel(c, Z95)} fill={shade(12)} />
                <path d={funnel(c, Z90)} fill="var(--surface)" />
              </>
            ) : (
              <>
                <path d={funnel(c, Z95)} fill="color-mix(in oklab, var(--accent) 8%, transparent)" stroke="color-mix(in oklab, var(--accent) 55%, var(--surface))" strokeWidth={1.25} strokeLinejoin="round" />
                <path d={`M${sx(c - Z99 * seMax)},${sy(seMax)}L${sx(c)},${sy(0)}L${sx(c + Z99 * seMax)},${sy(seMax)}`} fill="none" stroke="var(--fg-3)" strokeDasharray="4 3" strokeWidth={1} />
              </>
            )}
          </g>

          <AxisY ticks={yt} scale={sy} x={x0} y0={y0} y1={y1} grid={view === 'contours' ? undefined : [x0, x1]} format={(v) => nf.str(+v.toFixed(4))} />
          <text x={14} y={(y0 + y1) / 2} transform={`rotate(-90 14 ${(y0 + y1) / 2})`} textAnchor="middle" className="fill-fg-3 text-[11px] font-medium">
            Standard error{log ? ' (log scale)' : ''}
          </text>
          <AxisX ticks={xt} scale={sx} y={y1} x0={x0} x1={x1} format={(v) => nf.str(+inv(v).toPrecision(3))} />
          <text x={(x0 + x1) / 2} y={y1 + 34} textAnchor="middle" className="fill-fg-3 text-[11px] font-medium">
            {measure}
            {log ? ' (log scale)' : ''}
          </text>
          {favours && (
            <g className="text-[11px] font-medium">
              <text x={sx(nullV) - 8} y={y1 + 50} textAnchor="end" className="fill-fg-2">
                ← {favours[0]}
              </text>
              <text x={sx(nullV) + 8} y={y1 + 50} className="fill-fg-2">
                {favours[1]} →
              </text>
            </g>
          )}

          {/* null line */}
          {nullV > d0 && nullV < d1 && <line x1={sx(nullV)} x2={sx(nullV)} y1={y0} y2={y1} stroke="var(--fg-2)" strokeWidth={1.1} />}
          {/* pooled */}
          <line x1={sx(pe.estimate)} x2={sx(pe.estimate)} y1={y0} y2={y1} stroke="var(--accent)" strokeWidth={1.6} />
          {/* Egger line: y = slope + intercept · SE */}
          {eg && (
            <line
              x1={sx(eg.slope)}
              y1={sy(0)}
              x2={sx(eg.slope + eg.intercept * seMax)}
              y2={sy(seMax)}
              stroke="var(--fg-2)"
              strokeWidth={1.4}
              strokeDasharray="1.5 3"
              strokeLinecap="round"
            />
          )}
          {/* adjusted estimate */}
          {tf && tf.k0 > 0 && <line x1={sx(tf.adjusted.estimate)} x2={sx(tf.adjusted.estimate)} y1={y0} y2={y1} stroke="var(--orange)" strokeWidth={1.5} strokeDasharray="5 3" />}

          {/* imputed studies */}
          {tf?.filled.map((f, k) => (
            <circle key={`f${k}`} cx={sx(f.y)} cy={sy(f.se)} r={4.2} fill="var(--surface)" stroke="var(--orange)" strokeWidth={1.5} strokeDasharray="2.2 1.6" className="anim-fade" />
          ))}

          {/* studies, largest weight drawn first */}
          {order
            .slice()
            .reverse()
            .map((k) => {
              const p = pts[k]
              const on = hover === k
              return (
                <circle
                  key={k}
                  cx={sx(p.y)}
                  cy={sy(p.se)}
                  r={radius(k) + (on ? 1.5 : 0)}
                  fill={on ? 'var(--fg)' : 'var(--accent)'}
                  fillOpacity={on ? 1 : hover == null ? 0.78 : 0.5}
                  stroke="var(--surface)"
                  strokeWidth={1.25}
                  style={{ transition: 'fill-opacity 140ms' }}
                />
              )
            })}

          {/* chips at the top of the pooled lines */}
          <g pointerEvents="none">
            <rect x={sx(pe.estimate) - 3.5} y={y0 - 3.5} width={7} height={7} transform={`rotate(45 ${sx(pe.estimate)} ${y0})`} fill="var(--accent)" />
            {tf && tf.k0 > 0 && <rect x={sx(tf.adjusted.estimate) - 3.5} y={y0 - 3.5} width={7} height={7} transform={`rotate(45 ${sx(tf.adjusted.estimate)} ${y0})`} fill="var(--surface)" stroke="var(--orange)" strokeWidth={1.5} />}
          </g>
        </svg>
      )}

      {W > 0 && (
        <div ref={footRef} className="num absolute bottom-0 left-0 text-[11px] leading-[16px] text-fg-3" style={{ left: x0 }}>
          <div>
            {model === 'random' ? 'Random effects' : 'Fixed effect'}: {measure} <span className="font-semibold text-fg-2">{ciText(pe.estimate, pe.se)}</span>; <Sym>I</Sym>² = {Math.round(pe.I2 * 100)}%
            {tf && (
              <>
                {' '}· Trim and fill: {tf.k0} imputed {tf.k0 ? `on the ${tf.side}` : ''}
                {tf.k0 > 0 && (
                  <>
                    , adjusted <span className="font-semibold text-fg-2">{ciText(tf.adjusted.estimate, tf.adjusted.se)}</span>
                  </>
                )}
              </>
            )}
          </div>
          {eg && (
            <div>
              Egger’s test: intercept {nf.fixed(eg.intercept, 2)} [{nf.fixed(eg.lo, 2)}, {nf.fixed(eg.hi, 2)}], <Sym>t</Sym> = {nf.fixed(eg.t, 2)}, df = {eg.df}, <Sym>p</Sym>{' '}
              <span className="font-semibold text-fg-2">{fP(eg.p)}</span>
              {eg.p < 0.1 ? ' · funnel asymmetric' : ' · no evidence of asymmetry'}
            </div>
          )}
        </div>
      )}
      {W > 0 && <ExportMirror target={footRef} />}

      {W > 0 && hp && hs && hover != null && (
        <SciTip
          x={sx(hp.y)}
          y={sy(hp.se)}
          W={W}
          width={222}
          title={hs.label}
          subtitle={hs.detail ?? (hs.n != null ? `n = ${nf.int(hs.n)}` : undefined)}
          rows={[
            { label: measure, value: fmtX(hp.y), sub: `[${fmtX(hp.y - Z95 * hp.se)}, ${fmtX(hp.y + Z95 * hp.se)}]` },
            { label: log ? 'SE (log)' : 'SE', value: nf.fixed(hp.se, 3) },
            { label: 'Weight', value: nf.pct(pe.weights[hover], 1) },
            { label: <>vs pooled (<Sym>z</Sym>)</>, value: nf.fixed((hp.y - pe.estimate) / Math.sqrt(hp.se * hp.se + pe.tau2), 2) },
            { label: <>vs null (<Sym>p</Sym>)</>, value: fP(2 * (1 - normCdf(Math.abs(hp.y / hp.se)))).replace('= ', '') },
          ]}
          foot={
            Math.abs(hp.y - pe.estimate) > Z95 * Math.sqrt(hp.se * hp.se + pe.tau2) ? 'Outside the pseudo 95% limits' : undefined
          }
        />
      )}

      <div className="sr-only" aria-live="polite">
        {hp && hs ? `${hs.label}: ${measure} ${ciText(hp.y, hp.se)}, standard error ${nf.fixed(hp.se, 3)}` : ''}
      </div>

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'study', label: 'Study' },
          { key: 'n', label: 'n', format: (v) => (v == null ? '' : nf.int(v as number)) },
          { key: 'estimate', label: measure, format: (v) => format(v as number) },
          { key: 'se', label: 'SE', format: (v) => nf.fixed(v as number, 3) },
          { key: 'ci', label: '95% CI', format: (_, r) => `${format(r.lower95 as number)}, ${format(r.upper95 as number)}` },
          { key: 'weight', label: 'Weight', format: (v) => nf.pct(v as number, 1) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
