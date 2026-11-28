import { useId, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, KeyMark, pValue, SCI_COLORS, SciTip, sciFormat, stepKey, Sym, usePlotPointer } from './parts'
import { kde, linspace, niceDomain, ols, scaleLinear, silverman, ticks as niceTicks } from './util'

export interface RegressionPoint {
  x: number
  y: number
  /** Group id, matched against `groups`. */
  group?: string
  /** Shown in the hover readout, e.g. a specimen or site code. */
  label?: string
}

export interface RegressionGroup {
  id: string
  label: string
  color?: string
}

export interface RegressionScatterProps {
  points: RegressionPoint[]
  groups?: RegressionGroup[]
  height?: number
  xLabel?: string
  yLabel?: string
  formatX?: (v: number) => string
  formatY?: (v: number) => string
  /** Symbols used in the fitted equation. */
  xSymbol?: string
  ySymbol?: string
  /** 95% confidence band of the mean. */
  showCI?: boolean
  /** 95% prediction band for new observations. */
  showPI?: boolean
  /** Marginal densities on the top and right edges. */
  marginals?: boolean
  /** Thin dashed OLS line per group, in addition to the pooled fit. */
  groupFits?: boolean
  showStats?: boolean
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description with r. */
  ariaLabel?: string
  className?: string
}

/** One row per point with its group, fitted value and residual from the pooled OLS fit (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function regressionScatterToRows(points: RegressionPoint[], groups?: RegressionGroup[]) {
  const f = ols(
    points.map((p) => p.x),
    points.map((p) => p.y),
  )
  return points.map((p, i) => {
    const fit = f.predict(p.x)
    return { point: p.label ?? i + 1, group: groups?.find((g) => g.id === p.group)?.label ?? p.group ?? '', x: p.x, y: p.y, fitted: fit, residual: p.y - fit }
  })
}

const PAD_L = 54
const PAD_R = 12
const MARG = 40
const AXIS_H = 44

/**
 * Scatter with an ordinary-least-squares fit, 95% confidence (and optional prediction) band,
 * marginal densities, r / R² / p / equation annotation and per-group colours.
 * Data: `points[]` of `{ x, y, group? }`; hover shows the point and its residual.
 *
 * Pointer, touch and keyboard: hover or tap near a point; focus the chart and use ←/→ to step
 * through the points in x order, Esc to clear. Scale: comfortable to ~5,000 points (one circle each).
 */
export function RegressionScatter({
  points,
  groups,
  height = 400,
  xLabel,
  yLabel,
  formatX: formatXProp,
  formatY: formatYProp,
  xSymbol = 'x',
  ySymbol = 'y',
  showCI = true,
  showPI = false,
  marginals = true,
  groupFits = false,
  showStats = true,
  locale,
  ariaLabel,
  className,
}: RegressionScatterProps) {
  const [ref, { width: W }] = useMeasure()
  const statsRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const nf = sciFormat(locale)
  const formatX = formatXProp ?? ((v: number) => nf.fixed(v, 2))
  const formatY = formatYProp ?? ((v: number) => nf.fixed(v, 1))
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)

  const gs = useMemo(
    () => (groups?.length ? groups : [{ id: '_', label: 'All' }]).map((g, i) => ({ ...g, color: g.color ?? SCI_COLORS[i % SCI_COLORS.length] })),
    [groups],
  )
  const gIndex = (p: RegressionPoint) => Math.max(0, gs.findIndex((g) => g.id === (p.group ?? '_')))

  const m = useMemo(() => {
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const fit = ols(xs, ys)
    const xmin = Math.min(...xs)
    const xmax = Math.max(...xs)
    const ymin = Math.min(...ys)
    const ymax = Math.max(...ys)
    const xd = niceDomain(xmin - (xmax - xmin) * 0.04, xmax + (xmax - xmin) * 0.04, 6)
    const yd = niceDomain(ymin - (ymax - ymin) * 0.06, ymax + (ymax - ymin) * 0.06, 5)
    const per = gs.map((g) => {
      const sel = points.filter((p) => (p.group ?? '_') === g.id)
      const gx = sel.map((p) => p.x)
      const gy = sel.map((p) => p.y)
      const mx = linspace(xd[0], xd[1], 90)
      const my = linspace(yd[0], yd[1], 90)
      return {
        n: sel.length,
        fit: sel.length > 2 ? ols(gx, gy) : null,
        xr: [Math.min(...gx), Math.max(...gx)] as const,
        mx,
        dx: sel.length > 2 ? kde(gx, mx, silverman(gx)) : mx.map(() => 0),
        my,
        dy: sel.length > 2 ? kde(gy, my, silverman(gy)) : my.map(() => 0),
      }
    })
    const dxMax = Math.max(...per.flatMap((p) => p.dx))
    const dyMax = Math.max(...per.flatMap((p) => p.dy))
    return { fit, xmin, xmax, xd, yd, per, dxMax, dyMax }
  }, [points, gs])

  const mt = marginals ? MARG : 0
  const top = 18 + mt
  const x0 = PAD_L
  const x1 = Math.max(x0 + 60, W - PAD_R - mt)
  const y1 = height - AXIS_H
  const sx = scaleLinear(m.xd, [x0, x1])
  const sy = scaleLinear(m.yd, [y1, top])
  const xt = niceTicks(m.xd[0], m.xd[1], Math.max(4, Math.floor((x1 - x0) / 70)))
  const yt = niceTicks(m.yd[0], m.yd[1], 5)
  const f = m.fit

  const band = (half: (x: number) => number) => {
    const xs = linspace(m.xmin, m.xmax, 60)
    const up = xs.map((x) => `${sx(x).toFixed(1)},${sy(f.predict(x) + half(x)).toFixed(1)}`)
    const dn = xs.map((x) => `${sx(x).toFixed(1)},${sy(f.predict(x) - half(x)).toFixed(1)}`).reverse()
    return `M${up.join('L')}L${dn.join('L')}Z`
  }

  const pointer = usePlotPointer((mx, my) => {
    let best = -1
    let bd = 26 * 26
    points.forEach((p, i) => {
      const dd = (sx(p.x) - mx) ** 2 + (sy(p.y) - my) ** 2
      if (dd < bd) {
        bd = dd
        best = i
      }
    })
    setHover(best >= 0 ? best : null)
  }, () => setHover(null))

  const hp = hover != null && hover < points.length ? points[hover] : null
  const resid = hp ? hp.y - f.predict(hp.x) : 0
  const stdResid = resid / f.s
  const sign = (v: number) => (v >= 0 ? '+ ' : '− ') + nf.fixed(Math.abs(v), 2)
  const order = useMemo(() => points.map((_, i) => i), [points])
  const byX = useMemo(() => points.map((_, i) => i).sort((a, b) => points[a].x - points[b].x || points[a].y - points[b].y), [points])
  const label = ariaLabel ?? `Scatter of ${yLabel ?? 'y'} against ${xLabel ?? 'x'} with least-squares fit, r = ${nf.fixed(f.r, 2)}`

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        const cur = hover != null ? byX.indexOf(hover) : null
        const n = stepKey(e, byX.length, cur, { next: ['ArrowRight', 'ArrowUp'], prev: ['ArrowLeft', 'ArrowDown'] })
        if (n === undefined) return
        e.preventDefault()
        setHover(n == null ? null : byX[n])
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0} y={top} width={x1 - x0} height={y1 - top} />
            </clipPath>
          </defs>

          <AxisY ticks={yt} scale={sy} x={x0} y0={top} y1={y1} grid={[x0, x1]} format={nf.str} />
          {yLabel && (
            <text x={6} y={(top + y1) / 2} transform={`rotate(-90 6 ${(top + y1) / 2})`} textAnchor="middle" dominantBaseline="hanging" className="fill-fg-3 text-[11px] font-medium">
              {yLabel}
            </text>
          )}
          <AxisX ticks={xt} scale={sx} y={y1} x0={x0} x1={x1} title={xLabel} grid={[top, y1]} format={nf.str} />

          {/* marginals */}
          {marginals && (
            <g pointerEvents="none">
              <line x1={x0} x2={x1} y1={top - 6.5} y2={top - 6.5} stroke="var(--border)" />
              <line x1={x1 + 6.5} x2={x1 + 6.5} y1={top} y2={y1} stroke="var(--border)" />
              {m.per.map((p, gi) => {
                const c = gs[gi].color
                const hx = 'M' + p.mx.map((x, i) => `${sx(x).toFixed(1)},${(top - 7 - (p.dx[i] / m.dxMax) * (mt - 12)).toFixed(1)}`).join('L')
                const hy = 'M' + p.my.map((y, i) => `${(x1 + 7 + (p.dy[i] / m.dyMax) * (mt - 12)).toFixed(1)},${sy(y).toFixed(1)}`).join('L')
                return (
                  <g key={gi} className="anim-fade">
                    <path d={`${hx}L${x1},${top - 7}L${x0},${top - 7}Z`} fill={c} fillOpacity={0.14} />
                    <path d={hx} fill="none" stroke={c} strokeWidth={1.25} />
                    <path d={`${hy}L${x1 + 7},${y1}L${x1 + 7},${top}Z`} fill={c} fillOpacity={0.14} />
                    <path d={hy} fill="none" stroke={c} strokeWidth={1.25} />
                  </g>
                )
              })}
              {hp && (
                <g>
                  <line x1={sx(hp.x)} x2={sx(hp.x)} y1={top - 6} y2={top - mt + 4} stroke="var(--fg)" strokeWidth={1.5} />
                  <line x1={x1 + 6} x2={x1 + mt - 4} y1={sy(hp.y)} y2={sy(hp.y)} stroke="var(--fg)" strokeWidth={1.5} />
                </g>
              )}
            </g>
          )}

          <g clipPath={`url(#${uid}-clip)`}>
            {showPI && (
              <g pointerEvents="none">
                <path d={band(f.pi)} fill="color-mix(in oklab, var(--fg) 4%, transparent)" stroke="var(--fg-4)" strokeDasharray="3 3" strokeWidth={1} />
              </g>
            )}
            {showCI && <path d={band(f.ci)} fill="color-mix(in oklab, var(--fg) 9%, transparent)" pointerEvents="none" />}

            {groupFits &&
              m.per.map((p, gi) =>
                p.fit ? (
                  <line
                    key={gi}
                    x1={sx(p.xr[0])}
                    x2={sx(p.xr[1])}
                    y1={sy(p.fit.predict(p.xr[0]))}
                    y2={sy(p.fit.predict(p.xr[1]))}
                    stroke={gs[gi].color}
                    strokeWidth={1.25}
                    strokeDasharray="5 4"
                  />
                ) : null,
              )}

            {/* residual */}
            {hp && (
              <g pointerEvents="none">
                <line x1={sx(hp.x)} x2={sx(hp.x)} y1={sy(hp.y)} y2={sy(f.predict(hp.x))} stroke={resid >= 0 ? 'var(--green)' : 'var(--red)'} strokeWidth={1.5} strokeDasharray="2 2" />
                <line x1={sx(hp.x)} x2={x0} y1={sy(hp.y)} y2={sy(hp.y)} stroke="var(--fg-4)" strokeDasharray="1 3" />
                <line x1={sx(hp.x)} x2={sx(hp.x)} y1={sy(hp.y)} y2={y1} stroke="var(--fg-4)" strokeDasharray="1 3" />
              </g>
            )}

            {order.map((i) => {
              const p = points[i]
              const gi = gIndex(p)
              const on = hover === i
              return (
                <circle
                  key={i}
                  cx={sx(p.x)}
                  cy={sy(p.y)}
                  r={on ? 5 : 3.5}
                  fill={gs[gi].color}
                  fillOpacity={hover == null || on ? 0.78 : 0.45}
                  stroke="var(--surface)"
                  strokeWidth={on ? 2 : 0.9}
                  style={{ transition: 'r 120ms' }}
                />
              )
            })}

            {/* fit line */}
            <line x1={sx(m.xmin)} x2={sx(m.xmax)} y1={sy(f.predict(m.xmin))} y2={sy(f.predict(m.xmax))} stroke="var(--surface)" strokeWidth={5} strokeOpacity={0.8} pointerEvents="none" />
            <line x1={sx(m.xmin)} x2={sx(m.xmax)} y1={sy(f.predict(m.xmin))} y2={sy(f.predict(m.xmax))} stroke="var(--fg)" strokeWidth={1.75} pointerEvents="none" />
            {hp && <circle cx={sx(hp.x)} cy={sy(f.predict(hp.x))} r={3} fill="var(--fg)" pointerEvents="none" />}
            {hp && <circle cx={sx(hp.x)} cy={sy(hp.y)} r={9} fill="none" stroke={gs[gIndex(hp)].color} strokeOpacity={0.5} pointerEvents="none" />}
          </g>
        </svg>
      )}

      {W > 0 && showStats && (
        <div ref={statsRef} className="pointer-events-none absolute rounded-lg border border-border bg-surface/90 px-2.5 py-2 text-[11.5px] leading-[18px] shadow-btn backdrop-blur-sm" style={{ left: x0 + 10, top: top + 10 }}>
          <div className="num font-medium text-fg">
            <Sym>{ySymbol}</Sym> = {locale ? nf.fixed(f.slope, 2) : f.slope.toFixed(2)}
            <Sym>{xSymbol}</Sym> {sign(f.intercept)}
          </div>
          <div className="num flex gap-3 text-fg-2">
            <span>
              <Sym>r</Sym> = {nf.fixed(f.r, 2)}
            </span>
            <span>
              <Sym>R</Sym>² = {nf.fixed(f.r2, 2)}
            </span>
          </div>
          <div className="num flex gap-3 text-fg-2">
            <span>
              <Sym>p</Sym> {pValue(f.p, nf, locale)}
            </span>
            <span>
              <Sym>n</Sym> = {f.n}
            </span>
          </div>
          <div className="mt-1 flex flex-col gap-0.5 border-t border-border pt-1 text-[10.5px] text-fg-3">
            <span className="flex items-center gap-1.5">
              <KeyMark color="var(--fg)" kind="line" /> OLS fit
            </span>
            {showCI && (
              <span className="flex items-center gap-1.5">
                <KeyMark color="var(--fg-2)" kind="band" /> 95% CI of mean
              </span>
            )}
            {showPI && (
              <span className="flex items-center gap-1.5">
                <KeyMark color="var(--fg-4)" kind="dash" /> 95% prediction
              </span>
            )}
          </div>
        </div>
      )}

      {W > 0 && gs.length > 1 && (
        <div ref={legendRef} className="pointer-events-none absolute flex flex-col items-end gap-1 text-[11px] text-fg-2" style={{ right: PAD_R + mt + 10, bottom: AXIS_H + 10 }}>
          {gs.map((g, i) => (
            <span key={g.id} className="flex items-center gap-1.5 rounded-md bg-surface/80 px-1.5 py-[1px]">
              <KeyMark color={g.color} kind="dot" />
              {g.label}
              <span className="num text-fg-3">{m.per[i].n}</span>
            </span>
          ))}
        </div>
      )}

      {W > 0 && showStats && <ExportMirror target={statsRef} />}
      {W > 0 && gs.length > 1 && <ExportMirror target={legendRef} />}

      {W > 0 && hp && (
        <SciTip
          x={sx(hp.x)}
          y={sy(hp.y)}
          W={W}
          width={200}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: gs[gIndex(hp)].color }} />
              {hp.label ?? gs[gIndex(hp)].label}
            </span>
          }
          subtitle={gs.length > 1 ? gs[gIndex(hp)].label : undefined}
          rows={[
            { label: xLabel?.split(' (')[0] ?? 'x', value: formatX(hp.x) },
            { label: yLabel?.split(' (')[0] ?? 'y', value: formatY(hp.y) },
            { label: 'Fitted ŷ', value: formatY(f.predict(hp.x)) },
            { label: 'Residual', value: <span style={{ color: resid >= 0 ? 'var(--green)' : 'var(--red)' }}>{(resid >= 0 ? '+' : '−') + formatY(Math.abs(resid))}</span>, sub: `${nf.fixed(stdResid, 2)}σ` },
          ]}
        />
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'point', label: 'Point' },
          ...(gs.length > 1 ? [{ key: 'group', label: 'Group' }] : []),
          { key: 'x', label: xLabel ?? 'x', format: (v) => formatX(v as number) },
          { key: 'y', label: yLabel ?? 'y', format: (v) => formatY(v as number) },
          { key: 'fitted', label: 'Fitted', format: (v) => formatY(v as number) },
          { key: 'residual', label: 'Residual', format: (v) => formatY(v as number) },
        ]}
        rows={regressionScatterToRows(points, groups)}
      />
    </figure>
  )
}
