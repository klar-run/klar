import { useId, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, pValue, SciTip, sciFormat, stepKey, Sym, usePlotPointer } from './parts'
import { nctInv, spread } from './science-b-util'
import { linspace, mean, niceDomain, normPdf, ols, scaleLinear, sd, tInv, ticks as niceTicks, type OlsFit } from './util'

export interface BlandAltmanPair {
  /** Method A (the new / test method). */
  a: number
  /** Method B (the reference). */
  b: number
  /** Shown in the readout and on labelled outliers, e.g. a patient code. */
  id?: string
}

/** `difference`: A − B. `percent`: 100·(A − B) / mean. `ratio`: A / B, analysed on the log scale. */
export type BlandAltmanScale = 'difference' | 'percent' | 'ratio'

export interface BlandAltmanProps {
  pairs: BlandAltmanPair[]
  scale?: BlandAltmanScale
  height?: number
  /** Method names, for titles and the readout. */
  methodA?: string
  methodB?: string
  /** Unit of the measurement, e.g. "%" or "mmol/mol". */
  unit?: string
  /** Formats a measurement (method A, B, their mean). */
  format?: (v: number) => string
  /** Multiplier of the SD for the limits of agreement (default 1.96). */
  z?: number
  /** Confidence bands for the bias and both limits (default on). */
  showCI?: boolean
  /** `exact`: non-central t (Carkeet 2015). `approx`: Bland & Altman (1999) standard errors. */
  ciMethod?: 'exact' | 'approx'
  /** Regression of the difference on the mean, with its slope p-value (proportional bias). */
  regression?: boolean
  /** Histogram of the differences on the right edge (default on). */
  marginal?: boolean
  /** Clinically acceptable limits on the plotted scale (e.g. [−0.5, 0.5] or, for ratios, [0.94, 1.06]). */
  tolerance?: [number, number]
  toleranceLabel?: string
  /** Label points outside the limits of agreement with their id (default 4, 0 to hide). */
  labelOutliers?: number
  locale?: string
  ariaLabel?: string
  className?: string
}

export interface BlandAltmanStats {
  n: number
  scale: BlandAltmanScale
  z: number
  /** All on the plotted scale (ratios back-transformed from the log scale). */
  bias: number
  biasCI: [number, number]
  lower: number
  upper: number
  lowerCI: [number, number]
  upperCI: [number, number]
  /** On the analysis scale (log ratio for `ratio`). */
  meanDiff: number
  sdDiff: number
  /** x: mean of the two methods; y: difference on the plotted scale; t: on the analysis scale. */
  points: { x: number; y: number; t: number; a: number; b: number; id?: string }[]
  /** Difference (analysis scale) regressed on the mean. */
  fit: OlsFit
  outside: number
}

/**
 * Bland–Altman agreement statistics: bias, limits of agreement (bias ± z·SD) and their 95%
 * confidence intervals, either exact (non-central t, Carkeet 2015) or from the Bland & Altman (1999)
 * standard errors SE(bias) = s/√n, SE(limit) = s·√(1/n + z²/(2(n − 1))) with t on n − 1 df; plus the
 * OLS regression of the difference on the mean (proportional bias). Ratios are analysed as logs.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function blandAltman(pairs: BlandAltmanPair[], opts: { scale?: BlandAltmanScale; z?: number; ciMethod?: 'exact' | 'approx'; level?: number } = {}): BlandAltmanStats {
  const scale = opts.scale ?? 'difference'
  const z = opts.z ?? 1.96
  const level = opts.level ?? 0.95
  const ok = pairs.filter((p) => Number.isFinite(p.a) && Number.isFinite(p.b) && (scale !== 'ratio' || (p.a > 0 && p.b > 0)))
  const tOf = (p: BlandAltmanPair) => (scale === 'ratio' ? Math.log(p.a / p.b) : scale === 'percent' ? (100 * (p.a - p.b)) / ((p.a + p.b) / 2) : p.a - p.b)
  const back = (t: number) => (scale === 'ratio' ? Math.exp(t) : t)
  const ts = ok.map(tOf)
  const n = ts.length
  const m = mean(ts)
  const s = sd(ts)
  const df = Math.max(1, n - 1)
  const tc = tInv(1 - (1 - level) / 2, df)
  const seB = s / Math.sqrt(n)
  let lowCI: [number, number]
  let upCI: [number, number]
  if (opts.ciMethod === 'approx') {
    const seL = s * Math.sqrt(1 / n + (z * z) / (2 * df))
    lowCI = [m - z * s - tc * seL, m - z * s + tc * seL]
    upCI = [m + z * s - tc * seL, m + z * s + tc * seL]
  } else {
    const a = (1 - level) / 2
    const d = z * Math.sqrt(n)
    const qa = nctInv(a, df, d)
    const qb = nctInv(1 - a, df, d)
    upCI = [m + (s * qa) / Math.sqrt(n), m + (s * qb) / Math.sqrt(n)]
    lowCI = [m - (s * qb) / Math.sqrt(n), m - (s * qa) / Math.sqrt(n)]
  }
  const points = ok.map((p, i) => ({ x: (p.a + p.b) / 2, y: back(ts[i]), t: ts[i], a: p.a, b: p.b, id: p.id }))
  const fit = ols(
    points.map((p) => p.x),
    ts,
  )
  const lo = m - z * s
  const hi = m + z * s
  return {
    n,
    scale,
    z,
    bias: back(m),
    biasCI: [back(m - tc * seB), back(m + tc * seB)],
    lower: back(lo),
    upper: back(hi),
    lowerCI: [back(lowCI[0]), back(lowCI[1])],
    upperCI: [back(upCI[0]), back(upCI[1])],
    meanDiff: m,
    sdDiff: s,
    points,
    fit,
    outside: ts.filter((t) => t < lo || t > hi).length,
  }
}

/** One row per pair: methods, their mean, the difference on the chosen scale and whether it lies outside the limits (for CSV). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function blandAltmanToRows(pairs: BlandAltmanPair[], opts: { scale?: BlandAltmanScale; z?: number } = {}) {
  const st = blandAltman(pairs, { ...opts, ciMethod: 'approx' })
  return st.points.map((p, i) => ({
    id: p.id ?? i + 1,
    a: p.a,
    b: p.b,
    mean: p.x,
    difference: p.y,
    outsideLoA: p.y < st.lower || p.y > st.upper ? 'yes' : 'no',
  }))
}

const PAD_L = 58
const AXIS_H = 46
const HEAD = 70
const HIST_W = 64
const LABEL_W = 92

/**
 * Bland–Altman agreement plot: the difference between two methods (or the % difference, or the
 * ratio on a log axis) against their mean, with the bias and the limits of agreement, each with its
 * own 95% confidence band, an optional proportional-bias regression line with its slope p-value, a
 * clinically acceptable tolerance zone, and a marginal histogram of the differences with the fitted
 * normal. Points outside the limits are emphasised and labelled. Data: `pairs[]` of `{ a, b, id? }`.
 *
 * Pointer, touch and keyboard: hover or tap near a point; focus the chart and use ←/→ to step
 * through the pairs in order of their mean, Esc to clear. Scale: comfortable to ~3,000 pairs.
 */
export function BlandAltman({
  pairs,
  scale = 'difference',
  height = 440,
  methodA = 'Method A',
  methodB = 'Method B',
  unit,
  format: formatProp,
  z = 1.96,
  showCI = true,
  ciMethod = 'exact',
  regression = false,
  marginal = true,
  tolerance,
  toleranceLabel,
  labelOutliers = 4,
  locale,
  ariaLabel,
  className,
}: BlandAltmanProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const headRef = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const nf = sciFormat(locale)
  const [hover, setHover] = useState<number | null>(null)
  const st = useMemo(() => blandAltman(pairs, { scale, z, ciMethod }), [pairs, scale, z, ciMethod])
  const isRatio = scale === 'ratio'
  const u = unit ? ` ${unit}` : ''

  /* number formats */
  const span = Math.max(...st.points.map((p) => p.x)) - Math.min(...st.points.map((p) => p.x))
  const format = formatProp ?? ((v: number) => nf.fixed(v, span >= 100 ? 0 : span >= 10 ? 1 : 2))
  const dSpan = Math.abs(st.upper - st.lower) || 1
  const dDig = isRatio ? 3 : dSpan >= 100 ? 0 : dSpan >= 10 ? 1 : 2
  const fd = (v: number) => (isRatio ? nf.fixed(v, dDig) : (v > 0 ? '+' : '') + nf.fixed(v, dDig))
  const dUnit = scale === 'percent' ? '%' : isRatio ? '' : u
  const yName = scale === 'percent' ? `Difference, ${methodA} − ${methodB} (% of mean)` : isRatio ? `Ratio ${methodA} / ${methodB}` : `Difference, ${methodA} − ${methodB}${unit ? ` (${unit})` : ''}`

  /* geometry: plot | histogram | labels */
  const right = (marginal ? HIST_W + 10 : 0) + LABEL_W
  const x0 = PAD_L
  const x1 = Math.max(x0 + 100, W - right)
  const top = HEAD
  const y1 = height - AXIS_H
  const T = (v: number) => (isRatio ? Math.log(v) : v) // plotted value → axis space

  const xs = st.points.map((p) => p.x)
  const xmin = Math.min(...xs)
  const xmax = Math.max(...xs)
  const xd = niceDomain(xmin - (xmax - xmin) * 0.03, xmax + (xmax - xmin) * 0.03, 6)
  const tVals = st.points.map((p) => p.t)
  const ext = [...tVals, T(st.lowerCI[0]), T(st.upperCI[1]), ...(tolerance ? tolerance.map(T) : [])]
  const tmin = Math.min(...ext)
  const tmax = Math.max(...ext)
  const pad = (tmax - tmin) * 0.06
  const yd: [number, number] = isRatio ? [tmin - pad, tmax + pad] : niceDomain(tmin - pad, tmax + pad, 6)
  const sx = scaleLinear(xd, [x0, x1])
  const sy = scaleLinear(yd, [y1, top])
  const xt = niceTicks(xd[0], xd[1], Math.max(4, Math.floor((x1 - x0) / 72)))
  const yt = isRatio ? niceTicks(Math.exp(yd[0]), Math.exp(yd[1]), 6).map(Math.log) : niceTicks(yd[0], yd[1], 6)
  const yFmt = (t: number) => (isRatio ? nf.str(+Math.exp(t).toPrecision(3)) : nf.str(t))
  const py = (v: number) => sy(T(v))

  /* marginal histogram of the analysis-scale differences */
  const hist = (() => {
    const n = tVals.length
    const k = Math.max(8, Math.min(30, Math.round(Math.sqrt(n) * 1.6)))
    const w = (yd[1] - yd[0]) / k
    const counts = new Array<number>(k).fill(0)
    for (const t of tVals) counts[Math.min(k - 1, Math.max(0, Math.floor((t - yd[0]) / w)))]++
    return { k, w, counts, max: Math.max(...counts) }
  })()
  const hx0 = x1 + 10
  const densMax = normPdf(st.meanDiff, st.meanDiff, st.sdDiff) * st.n * hist.w
  const hScale = (c: number) => (c / Math.max(1, hist.max, densMax)) * (HIST_W - 6)

  /* line labels in the right gutter */
  const lines = [
    { key: 'upper', v: st.upper, ci: st.upperCI, name: `+${nf.fixed(z, 2)} SD`, color: 'var(--fg-2)' },
    { key: 'bias', v: st.bias, ci: st.biasCI, name: isRatio ? 'Mean ratio' : 'Bias', color: 'var(--accent)' },
    { key: 'lower', v: st.lower, ci: st.lowerCI, name: `−${nf.fixed(z, 2)} SD`, color: 'var(--fg-2)' },
  ]
  const labY = spread(
    lines.map((l) => py(l.v)),
    30,
    top + 12,
    y1 - 12,
  )

  const band = (ci: [number, number]) => ({ y: py(ci[1]), h: Math.max(1, py(ci[0]) - py(ci[1])) })

  /* proportional bias line + CI */
  const f = st.fit
  const regPath = () => {
    const g = linspace(xmin, xmax, 50)
    const up = g.map((x) => `${sx(x).toFixed(1)},${sy(f.predict(x) + f.ci(x)).toFixed(1)}`)
    const dn = g.map((x) => `${sx(x).toFixed(1)},${sy(f.predict(x) - f.ci(x)).toFixed(1)}`).reverse()
    return `M${up.join('L')}L${dn.join('L')}Z`
  }

  const order = useMemo(() => st.points.map((_, i) => i).sort((a, b) => st.points[a].x - st.points[b].x), [st])
  const isOut = (t: number) => t < T(st.lower) || t > T(st.upper)
  const outliers = useMemo(() => {
    const lo = st.meanDiff - st.z * st.sdDiff
    const hi = st.meanDiff + st.z * st.sdDiff
    return st.points
      .map((p, i) => ({ i, t: p.t, dev: Math.abs(p.t - st.meanDiff) }))
      .filter((o) => o.t < lo || o.t > hi)
      .sort((a, b) => b.dev - a.dev)
      .slice(0, labelOutliers)
      .map((o) => o.i)
  }, [st, labelOutliers])

  const pointer = usePlotPointer(
    (mx, my) => {
      let best = -1
      let bd = 24 * 24
      st.points.forEach((p, i) => {
        const d = (sx(p.x) - mx) ** 2 + (sy(p.t) - my) ** 2
        if (d < bd) {
          bd = d
          best = i
        }
      })
      setHover(best >= 0 ? best : null)
    },
    () => setHover(null),
  )

  const hp = hover != null ? st.points[hover] : null
  const inTol = tolerance ? st.lowerCI[0] >= tolerance[0] && st.upperCI[1] <= tolerance[1] : null
  const loaInTol = tolerance ? st.lower >= tolerance[0] && st.upper <= tolerance[1] : null
  const label =
    ariaLabel ??
    `Bland–Altman plot of ${methodA} against ${methodB}: ${isRatio ? 'mean ratio' : 'bias'} ${fd(st.bias)}${dUnit}, limits of agreement ${fd(st.lower)} to ${fd(st.upper)}${dUnit}, n = ${st.n}`

  const rows = useMemo(() => blandAltmanToRows(pairs, { scale, z }), [pairs, scale, z])

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        const cur = hover != null ? order.indexOf(hover) : null
        const n = stepKey(e, order.length, cur, { next: ['ArrowRight', 'ArrowUp'], prev: ['ArrowLeft', 'ArrowDown'] })
        if (n === undefined) return
        e.preventDefault()
        setHover(n == null ? null : order[n])
      }}
      onBlur={() => setHover(null)}
    >
      {/* header strip */}
      {W > 0 && (
        <div ref={headRef} className="num pointer-events-none absolute flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-[11.5px] text-fg-2" style={{ left: x0, top: 0, right: 0 }}>
          <span>
            <Sym>n</Sym> = {nf.int(st.n)}
          </span>
          <span>
            {isRatio ? 'Mean ratio' : 'Bias'} <span className="font-semibold text-fg">{fd(st.bias)}{dUnit}</span>{' '}
            <span className="text-fg-3">
              [{fd(st.biasCI[0])}, {fd(st.biasCI[1])}]
            </span>
          </span>
          <span>
            <Sym>SD</Sym> {nf.fixed(st.sdDiff, isRatio ? 4 : dDig + 1)}
            {isRatio ? ' (log)' : ''}
          </span>
          <span>
            LoA {fd(st.lower)} to {fd(st.upper)}
            {dUnit}
          </span>
          {regression && (
            <span>
              Slope {nf.fixed(f.slope, Math.abs(f.slope) < 0.01 ? 4 : 3)}, <Sym>p</Sym> {pValue(f.p, nf, locale)}
            </span>
          )}
          {tolerance && (
            <span className="font-medium" style={{ color: inTol ? 'var(--green)' : loaInTol ? 'var(--amber)' : 'var(--red)' }}>
              {inTol ? 'Limits and their CIs within' : loaInTol ? 'Limits within, CIs cross' : 'Limits exceed'} {toleranceLabel ?? `tolerance ${fd(tolerance[0])} to ${fd(tolerance[1])}${dUnit}`}
            </span>
          )}
        </div>
      )}
      {W > 0 && <ExportMirror target={headRef} />}

      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0} y={top} width={x1 - x0} height={y1 - top} />
            </clipPath>
            <pattern id={`${uid}-tol`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} x2={0} y1={0} y2={6} stroke="var(--green)" strokeOpacity={0.22} strokeWidth={1.2} />
            </pattern>
          </defs>

          {/* tolerance zone */}
          {tolerance && (
            <g pointerEvents="none">
              <rect x={x0} width={x1 - x0} y={py(tolerance[1])} height={py(tolerance[0]) - py(tolerance[1])} fill="color-mix(in oklab, var(--green) 7%, transparent)" />
              <rect x={x0} width={x1 - x0} y={py(tolerance[1])} height={py(tolerance[0]) - py(tolerance[1])} fill={`url(#${uid}-tol)`} />
              {tolerance.map((t, i) => (
                <line key={i} x1={x0} x2={x1} y1={py(t)} y2={py(t)} stroke="var(--green)" strokeOpacity={0.55} strokeDasharray="1 3" />
              ))}
            </g>
          )}

          <AxisY ticks={yt} scale={sy} x={x0} y0={top} y1={y1} grid={[x0, x1]} format={yFmt} title={yName} />
          <AxisX ticks={xt} scale={sx} y={y1} x0={x0} x1={x1} grid={[top, y1]} format={nf.str} title={`Mean of ${methodA} and ${methodB}${unit ? ` (${unit})` : ''}`} />
          {yd[0] < 0 && yd[1] > 0 && <line x1={x0} x2={x1} y1={sy(0)} y2={sy(0)} stroke="var(--fg-4)" strokeOpacity={0.7} />}

          {/* CI bands */}
          {showCI && (
            <g pointerEvents="none" className="anim-fade">
              {lines.map((l) => {
                const b = band(l.ci)
                return <rect key={l.key} x={x0} width={(marginal ? hx0 + HIST_W : x1) - x0} y={b.y} height={b.h} fill={l.key === 'bias' ? 'color-mix(in oklab, var(--accent) 16%, transparent)' : 'color-mix(in oklab, var(--fg) 7%, transparent)'} />
              })}
            </g>
          )}

          {/* marginal histogram */}
          {marginal && (
            <g pointerEvents="none" className="anim-fade">
              <line x1={hx0 - 0.5} x2={hx0 - 0.5} y1={top} y2={y1} stroke="var(--border)" />
              {hist.counts.map((c, k) =>
                c ? (
                  <rect
                    key={k}
                    x={hx0}
                    y={sy(yd[0] + (k + 1) * hist.w) + 0.5}
                    width={hScale(c)}
                    height={Math.max(0.5, sy(yd[0] + k * hist.w) - sy(yd[0] + (k + 1) * hist.w) - 1)}
                    rx={1}
                    fill="color-mix(in oklab, var(--accent) 34%, var(--surface))"
                  />
                ) : null,
              )}
              <path
                d={'M' + linspace(Math.max(yd[0], st.meanDiff - 3.5 * st.sdDiff), Math.min(yd[1], st.meanDiff + 3.5 * st.sdDiff), 80).map((t) => `${(hx0 + hScale(normPdf(t, st.meanDiff, st.sdDiff) * st.n * hist.w)).toFixed(1)},${sy(t).toFixed(1)}`).join('L')}
                fill="none"
                stroke="var(--fg-2)"
                strokeWidth={1.2}
              />
              {hp && <line x1={hx0} x2={hx0 + HIST_W - 4} y1={sy(hp.t)} y2={sy(hp.t)} stroke="var(--fg)" strokeWidth={1.5} />}
            </g>
          )}

          <g clipPath={`url(#${uid}-clip)`}>
            {regression && (
              <g pointerEvents="none">
                <path d={regPath()} fill="color-mix(in oklab, var(--orange) 12%, transparent)" />
                <line x1={sx(xmin)} x2={sx(xmax)} y1={sy(f.predict(xmin))} y2={sy(f.predict(xmax))} stroke="var(--orange)" strokeWidth={1.5} strokeDasharray="6 3" />
              </g>
            )}

            {st.points.map((p, i) => {
              const out = isOut(p.t)
              const on = hover === i
              return (
                <circle
                  key={i}
                  cx={sx(p.x)}
                  cy={sy(p.t)}
                  r={on ? 5 : out ? 3.6 : 3.2}
                  fill={out ? 'var(--red)' : 'var(--accent)'}
                  fillOpacity={hover == null || on ? (out ? 0.9 : 0.62) : 0.35}
                  stroke="var(--surface)"
                  strokeWidth={on ? 2 : 0.9}
                  pointerEvents="none"
                />
              )
            })}
          </g>

          {/* reference lines over the plot and histogram */}
          <g pointerEvents="none">
            {lines.map((l) => (
              <line
                key={l.key}
                x1={x0}
                x2={marginal ? hx0 + HIST_W : x1}
                y1={py(l.v)}
                y2={py(l.v)}
                stroke={l.key === 'bias' ? 'var(--accent)' : 'var(--fg-2)'}
                strokeWidth={l.key === 'bias' ? 1.75 : 1.25}
                strokeDasharray={l.key === 'bias' ? undefined : '6 4'}
              />
            ))}
            {lines.map((l, i) => {
              const lx = (marginal ? hx0 + HIST_W : x1) + 8
              return (
                <g key={l.key}>
                  {Math.abs(labY[i] - py(l.v)) > 2 && <path d={`M${lx - 7},${py(l.v)}L${lx - 2},${labY[i]}`} stroke="var(--fg-4)" fill="none" />}
                  <text x={lx} y={labY[i] - 3} className="fill-fg-3 text-[10.5px]">
                    {l.name}
                  </text>
                  <text x={lx} y={labY[i] + 10} className="num text-[12px] font-semibold" fill={l.key === 'bias' ? 'var(--accent)' : 'var(--fg)'}>
                    {fd(l.v)}
                    {dUnit && <tspan className="fill-fg-3 text-[10.5px] font-normal">{dUnit.trim() === '%' ? '%' : ''}</tspan>}
                  </text>
                  {showCI && (
                    <text x={lx} y={labY[i] + 22} className="num fill-fg-3 text-[10px]">
                      {fd(l.ci[0])} to {fd(l.ci[1])}
                    </text>
                  )}
                </g>
              )
            })}
          </g>

          {/* labelled outliers */}
          <g pointerEvents="none">
            {(() => {
              const want = outliers.map((i) => sy(st.points[i].t) + (st.points[i].t > st.meanDiff ? -6 : 13))
              const ys = spread(want, 13, top + 8, y1 - 4)
              return outliers.map((i, k) => {
                const p = st.points[i]
                const tx = sx(p.x)
                const nearRight = tx > x1 - 60
                return (
                  <text
                    key={i}
                    x={tx + (nearRight ? -7 : 7)}
                    y={ys[k]}
                    textAnchor={nearRight ? 'end' : 'start'}
                    className="num fill-fg-2 text-[10.5px] font-medium"
                    style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}
                  >
                    {p.id ?? `#${i + 1}`}
                  </text>
                )
              })
            })()}
          </g>

          {hp && (
            <g pointerEvents="none">
              <line x1={sx(hp.x)} x2={sx(hp.x)} y1={sy(hp.t)} y2={py(st.bias)} stroke="var(--fg-3)" strokeDasharray="2 2" strokeWidth={1.25} />
              <line x1={sx(hp.x)} x2={sx(hp.x)} y1={sy(hp.t)} y2={y1} stroke="var(--fg-4)" strokeDasharray="1 3" />
              <circle cx={sx(hp.x)} cy={sy(hp.t)} r={9} fill="none" stroke={isOut(hp.t) ? 'var(--red)' : 'var(--accent)'} strokeOpacity={0.55} />
            </g>
          )}
        </svg>
      )}

      {W > 0 && hp && (
        <SciTip
          x={sx(hp.x)}
          y={sy(hp.t)}
          W={W}
          width={244}
          title={hp.id ?? `Pair ${hover! + 1}`}
          subtitle={isOut(hp.t) ? <span style={{ color: 'var(--red)' }}>outside LoA</span> : 'within LoA'}
          rows={[
            { label: methodA, value: format(hp.a) + u },
            { label: methodB, value: format(hp.b) + u },
            { label: 'Mean', value: format(hp.x) + u },
            { label: isRatio ? 'Ratio' : scale === 'percent' ? '% diff.' : 'Diff.', value: fd(hp.y) + dUnit, sub: `${nf.fixed((hp.t - st.meanDiff) / st.sdDiff, 2)} SD` },
            ...(regression ? [{ label: 'Trend line', value: fd(isRatio ? Math.exp(f.predict(hp.x)) : f.predict(hp.x)) + dUnit }] : []),
            ...(tolerance ? [{ label: 'Tolerance', value: hp.y >= tolerance[0] && hp.y <= tolerance[1] ? 'Within' : <span style={{ color: 'var(--red)' }}>Outside</span> }] : []),
          ]}
        />
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'id', label: 'Pair' },
          { key: 'a', label: methodA, format: (v) => format(v as number) },
          { key: 'b', label: methodB, format: (v) => format(v as number) },
          { key: 'mean', label: 'Mean', format: (v) => format(v as number) },
          { key: 'difference', label: isRatio ? 'Ratio' : 'Difference', format: (v) => fd(v as number) },
          { key: 'outsideLoA', label: 'Outside limits' },
        ]}
        rows={rows}
      />
    </figure>
  )
}
