import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, KeyMark, SCI_COLORS, SciTip, sciFormat, usePlotPointer } from './parts'
import { contourRings, gridAt, hdrThresholds, kde2d, massAbove, ringArea, scottBandwidth2d, type Grid2d } from './science-e-util'
import { clamp, kde, niceDomain, rampCss, scaleLinear, ticks as niceTicks } from './util'

// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export { contourRings, gridAt, hdrThresholds, kde2d, ringArea, scottBandwidth2d, type Grid2d }

export interface ContourGroup {
  id: string
  label: string
  /** Observations as [x, y]. */
  points: [number, number][]
  color?: string
}

export interface ContourDensityProps {
  /** One to three groups. One group is filled on the collection ramp; with more, the pooled density is shaded in ink and each group outlined in its colour. */
  groups: ContourGroup[]
  height?: number
  xLabel?: string
  yLabel?: string
  /** Short variable names for the readout (default: axis label without units). */
  xName?: string
  yName?: string
  formatX?: (v: number) => string
  formatY?: (v: number) => string
  xDomain?: [number, number]
  yDomain?: [number, number]
  /** Kernel bandwidths [hₓ, h_y] in data units; default Scott's rule per group. */
  bandwidth?: [number, number]
  /** Number of filled iso-bands, equally spaced in density (default 8). */
  bands?: number
  /** Highest-density-region outlines per group, as probability mass (default [0.5, 0.9]). Empty to hide. */
  outlines?: number[]
  /** Draw the observations on top (default off). */
  showPoints?: boolean
  /** Marginal density strips on the top and right (default on). */
  marginals?: boolean
  /** Legend row above the plot (default on). */
  legend?: boolean
  locale?: string
  ariaLabel?: string
  className?: string
}

/** The raw observations as rows (x, y, group) for CSV export; densities depend on the drawn grid, so export the data. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function contourDensityToRows(groups: ContourGroup[]) {
  return groups.slice(0, 3).flatMap((g) => g.points.map(([x, y]) => ({ group: g.label, x, y })))
}

const PAD_L = 50
const PAD_R = 10
const LEGEND_H = 26
const AXIS_H = 44
const MARG = 44
const MAX_DOTS = 3000

/** Rings in grid coordinates → an SVG path in the plot box (grid row 0 at the bottom). */
function ringsToPath(rings: [number, number][][], b: { x0: number; x1: number; y0: number; y1: number; nx: number; ny: number }) {
  const gx = (i: number) => b.x0 + (i / (b.nx - 1)) * (b.x1 - b.x0)
  const gy = (j: number) => b.y1 - (j / (b.ny - 1)) * (b.y1 - b.y0)
  return rings.map((r) => 'M' + r.map(([i, j]) => `${gx(i).toFixed(1)},${gy(j).toFixed(1)}`).join('L') + 'Z').join('')
}

/**
 * Two-dimensional kernel density as filled contour bands: a Gaussian product-kernel KDE (Scott's
 * rule, or a given bandwidth) evaluated on a grid and cut into iso-bands with marching squares. With
 * two or three groups the pooled density is shaded in ink and each group is outlined at its 50% and
 * 90% highest-density regions in its own colour; marginal density strips run along the top and right,
 * and the observations can be overlaid.
 * Data: `groups: { id, label, points: [x, y][] }[]` (one to three).
 *
 * Interaction: hover or tap the plot for the density at that spot (relative to the peak), the HDR it
 * sits on, and the most likely group (the posterior from each group's density and size); the marginals
 * follow the crosshair. Keyboard: focus the chart, arrows move the probe (from the densest point),
 * Shift for bigger steps, Esc clears. Comfortable to ~20k points (the grid is ~100 × 80).
 */
export function ContourDensity({
  groups: groupsProp,
  height = 460,
  xLabel,
  yLabel,
  xName = xLabel?.split(' (')[0] ?? 'x',
  yName = yLabel?.split(' (')[0] ?? 'y',
  formatX: formatXProp,
  formatY: formatYProp,
  xDomain,
  yDomain,
  bandwidth,
  bands = 8,
  outlines = [0.5, 0.9],
  showPoints = false,
  marginals = true,
  legend = true,
  locale,
  ariaLabel,
  className,
}: ContourDensityProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const legendRef = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const { theme } = useTheme()
  const nf = sciFormat(locale)
  const formatX = formatXProp ?? ((v: number) => nf.fixed(v, 2))
  const formatY = formatYProp ?? ((v: number) => nf.fixed(v, 2))
  const [probe, setProbe] = useState<[number, number] | null>(null)

  const gs = useMemo(
    () =>
      groupsProp.slice(0, 3).map((g, i) => ({
        ...g,
        points: g.points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])),
        color: g.color ?? SCI_COLORS[i % SCI_COLORS.length],
      })),
    [groupsProp],
  )
  const multi = gs.length > 1
  const N = gs.reduce((s, g) => s + g.points.length, 0)
  const bws = useMemo(() => gs.map((g) => bandwidth ?? scottBandwidth2d(g.points)), [gs, bandwidth])

  const dom = useMemo(() => {
    let xa = Infinity
    let xb = -Infinity
    let ya = Infinity
    let yb = -Infinity
    for (const g of gs)
      for (const [x, y] of g.points) {
        if (x < xa) xa = x
        if (x > xb) xb = x
        if (y < ya) ya = y
        if (y > yb) yb = y
      }
    if (!Number.isFinite(xa)) return { x: xDomain ?? ([0, 1] as [number, number]), y: yDomain ?? ([0, 1] as [number, number]) }
    const hx = Math.max(0, ...bws.map((b) => b[0]))
    const hy = Math.max(0, ...bws.map((b) => b[1]))
    const px = (xb - xa || 1) * 0.02 + hx * 0.6
    const py = (yb - ya || 1) * 0.02 + hy * 0.6
    return { x: xDomain ?? niceDomain(xa - px, xb + px, 10), y: yDomain ?? niceDomain(ya - py, yb + py, 8) }
  }, [gs, bws, xDomain, yDomain])

  /* ---------------- geometry ---------------- */
  const top = legend ? LEGEND_H + 8 : 10
  const mg = marginals ? MARG : 0
  const x0 = PAD_L
  const x1 = Math.max(x0 + 60, W - PAD_R - (marginals ? MARG + 8 : 0))
  const y0 = top + (marginals ? MARG + 8 : 0) + 10
  const y1 = Math.max(y0 + 60, height - AXIS_H)
  const sx = scaleLinear(dom.x, [x0, x1])
  const sy = scaleLinear(dom.y, [y1, y0])

  /* density grids sized to the plot (about 6 px a cell) */
  const nx = clamp(Math.round((x1 - x0) / 6), 24, 110)
  const ny = clamp(Math.round((y1 - y0) / 6), 24, 90)
  const grids = useMemo(() => (W ? gs.map((g, i) => kde2d(g.points, { x: dom.x, y: dom.y, nx, ny, bandwidth: bws[i] })) : []), [gs, dom, nx, ny, bws, W])
  const pooled = useMemo<Grid2d | null>(() => {
    if (!grids.length || !N) return null
    const values = new Float64Array(nx * ny)
    let max = 0
    grids.forEach((g, gi) => {
      const w = gs[gi].points.length / N
      for (let k = 0; k < values.length; k++) values[k] += g.values[k] * w
    })
    for (const v of values) if (v > max) max = v
    return { values, nx, ny, x: dom.x, y: dom.y, max }
  }, [grids, gs, N, nx, ny, dom])
  const hdrIndex = useMemo(() => {
    if (!pooled) return null
    const sorted = Float64Array.from(pooled.values).sort().reverse()
    const cum = new Float64Array(sorted.length)
    let acc = 0
    for (let k = 0; k < sorted.length; k++) {
      acc += sorted[k]
      cum[k] = acc
    }
    return { sorted, cum }
  }, [pooled])

  const box = useMemo(() => ({ x0, x1, y0, y1, nx, ny }), [x0, x1, y0, y1, nx, ny])

  const nb = Math.max(1, Math.round(bands))
  const fills = useMemo(() => {
    if (!pooled || !pooled.max) return []
    return Array.from({ length: nb }, (_, k) => {
      const level = (pooled.max * (k + 1)) / (nb + 1)
      return { level, t: (k + 1) / nb, d: ringsToPath(contourRings(pooled.values, box.nx, box.ny, level), box) }
    })
  }, [pooled, nb, box])
  const outlineKey = outlines.join(',')
  const lines = useMemo(() => {
    const probs = outlineKey ? outlineKey.split(',').map(Number) : []
    if (!probs.length) return []
    return grids.map((g) => {
      const th = hdrThresholds(g.values, probs)
      return th.map((level, k) => ({ p: probs[k], d: level > 0 ? ringsToPath(contourRings(g.values, box.nx, box.ny, level), box) : '' }))
    })
  }, [grids, outlineKey, box])

  /* marginal densities (1-D KDE with each group's own bandwidth) */
  const margs = useMemo(() => {
    if (!marginals || !W || !N) return null
    const xs = Array.from({ length: 80 }, (_, k) => dom.x[0] + ((dom.x[1] - dom.x[0]) * k) / 79)
    const ys = Array.from({ length: 80 }, (_, k) => dom.y[0] + ((dom.y[1] - dom.y[0]) * k) / 79)
    const per = gs.map((g, i) => {
      if (!g.points.length) return { x: xs.map(() => 0), y: ys.map(() => 0) }
      const w = g.points.length / N
      return {
        x: kde(g.points.map((p) => p[0]), xs, bws[i][0]).map((v) => v * w),
        y: kde(g.points.map((p) => p[1]), ys, bws[i][1]).map((v) => v * w),
      }
    })
    const mx = Math.max(1e-12, ...per.flatMap((p) => p.x))
    const my = Math.max(1e-12, ...per.flatMap((p) => p.y))
    return { xs, ys, per, mx, my }
  }, [marginals, W, N, gs, bws, dom])

  /* ---------------- probe ---------------- */
  const pointer = usePlotPointer(
    (mx, my) => {
      if (mx < x0 || mx > x1 || my < y0 || my > y1) return setProbe(null)
      setProbe([sx.invert(mx), sy.invert(my)])
    },
    () => setProbe(null),
  )
  const modeXY = (): [number, number] => {
    if (!pooled) return [(dom.x[0] + dom.x[1]) / 2, (dom.y[0] + dom.y[1]) / 2]
    let k = 0
    for (let q = 1; q < pooled.values.length; q++) if (pooled.values[q] > pooled.values[k]) k = q
    const i = k % nx
    const j = Math.floor(k / nx)
    return [dom.x[0] + ((dom.x[1] - dom.x[0]) * i) / (nx - 1), dom.y[0] + ((dom.y[1] - dom.y[0]) * j) / (ny - 1)]
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (probe) {
        e.preventDefault()
        setProbe(null)
      }
      return
    }
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
    if (!d[e.key]) return
    e.preventDefault()
    if (!probe) return setProbe(modeXY())
    const k = e.shiftKey ? 1 / 8 : 1 / 40
    setProbe([clamp(probe[0] + d[e.key][0] * (dom.x[1] - dom.x[0]) * k, dom.x[0], dom.x[1]), clamp(probe[1] + d[e.key][1] * (dom.y[1] - dom.y[0]) * k, dom.y[0], dom.y[1])])
  }

  const read = useMemo(() => {
    if (!probe || !pooled) return null
    const dens = gridAt(pooled, probe[0], probe[1])
    const gd = grids.map((g, i) => gridAt(g, probe[0], probe[1]) * (N ? gs[i].points.length / N : 0))
    const tot = gd.reduce((a, b) => a + b, 0)
    const post = gd.map((v) => (tot > 0 ? v / tot : 0))
    let best = 0
    post.forEach((p, i) => {
      if (p > post[best]) best = i
    })
    const hdr = hdrIndex ? massAbove(hdrIndex.sorted, hdrIndex.cum, dens) : 0
    return { dens, rel: pooled.max ? dens / pooled.max : 0, post, best, hdr }
  }, [probe, pooled, grids, gs, N, hdrIndex])

  const fillColor = (t: number) => (multi ? `color-mix(in oklab, var(--fg) ${(5 + 33 * t).toFixed(0)}%, var(--surface))` : rampCss(theme, 0.08 + 0.86 * t))
  const dots = useMemo(() => {
    if (!showPoints) return []
    const stride = N > MAX_DOTS ? Math.ceil(N / MAX_DOTS) : 1
    return gs.flatMap((g, gi) => g.points.filter((_, k) => k % stride === 0).map((p) => ({ p, gi })))
  }, [showPoints, gs, N])
  const sig = (v: number) => (v === 0 ? '0' : Math.abs(v) >= 0.01 && Math.abs(v) < 1000 ? nf.str(+v.toPrecision(3)) : v.toExponential(2).replace('-', '−'))
  const label = ariaLabel ?? `Contour density of ${nf.int(N)} points${multi ? ` in ${gs.length} groups (${gs.map((g) => g.label).join(', ')})` : ''}, ${yLabel ?? 'y'} against ${xLabel ?? 'x'}`
  const tableRows = useMemo(() => contourDensityToRows(gs).slice(0, 2000), [gs])
  const xt = niceTicks(dom.x[0], dom.x[1], Math.max(4, Math.floor((x1 - x0) / 72)))
  const yt = niceTicks(dom.y[0], dom.y[1], Math.max(3, Math.floor((y1 - y0) / 56)))

  const margPath = (vals: number[], max: number, axis: 'x' | 'y', fill: boolean) => {
    if (!margs) return ''
    if (axis === 'x') {
      const base = y0 - 10
      const pts = vals.map((v, k) => `${sx(margs.xs[k]).toFixed(1)},${(base - (v / max) * (mg - 6)).toFixed(1)}`)
      return 'M' + pts.join('L') + (fill ? `L${x1},${base}L${x0},${base}Z` : '')
    }
    const base = x1 + 8
    const pts = vals.map((v, k) => `${(base + (v / max) * (mg - 6)).toFixed(1)},${sy(margs.ys[k]).toFixed(1)}`)
    return 'M' + pts.join('L') + (fill ? `L${base},${y0}L${base},${y1}Z` : '')
  }

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setProbe(null)}
    >
      {W > 0 && legend && (
        <div ref={legendRef} className="absolute top-0 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-fg-2" style={{ left: x0, right: PAD_R }}>
          {multi ? (
            gs.map((g) => (
              <span key={g.id} className="flex items-center gap-1.5">
                <KeyMark color={g.color} kind="line" />
                <span className="font-medium text-fg">{g.label}</span>
                <span className="num text-fg-3">{nf.int(g.points.length)}</span>
              </span>
            ))
          ) : (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-14 rounded-[3px]" style={{ background: `linear-gradient(to right, ${fillColor(0.05)}, ${fillColor(0.5)}, ${fillColor(1)})` }} />
              <span className="text-fg-3">Density, low → high</span>
            </span>
          )}
          {multi && (
            <span className="flex items-center gap-1.5 text-fg-3">
              <span className="inline-block h-2 w-10 rounded-[3px]" style={{ background: `linear-gradient(to right, ${fillColor(0.05)}, ${fillColor(1)})` }} />
              Pooled density
            </span>
          )}
          {outlines.length > 0 && (
            <span className="text-fg-3">
              {multi ? 'Lines' : 'Outlines'}: {outlines.map((p) => nf.pct(p, 0)).join(' / ')} HDR
            </span>
          )}
          {W >= 560 && (
            <span className="num ml-auto text-[10.5px] text-fg-4">
              {bandwidth ? 'h' : 'Scott h'} = {sig(bws[0]?.[0] ?? 0)} × {sig(bws[0]?.[1] ?? 0)}
              {multi && !bandwidth ? ' (first group)' : ''}
            </span>
          )}
        </div>
      )}
      {W > 0 && legend && <ExportMirror target={legendRef} />}

      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} />
            </clipPath>
          </defs>
          <AxisY ticks={yt} scale={sy} x={x0} y0={y0} y1={y1} grid={[x0, x1]} format={nf.str} />
          <text x={12} y={(y0 + y1) / 2} transform={`rotate(-90 12 ${(y0 + y1) / 2})`} textAnchor="middle" className="fill-fg-3 text-[11px] font-medium">
            {yLabel}
          </text>
          <AxisX ticks={xt} scale={sx} y={y1} x0={x0} x1={x1} title={xLabel} grid={[y0, y1]} format={nf.str} />

          <g clipPath={`url(#${uid}-clip)`} pointerEvents="none">
            <g className="anim-fade">
              {fills.map((f) => (
                <path key={f.level} d={f.d} fill={fillColor(f.t)} fillRule="evenodd" stroke={multi ? 'none' : fillColor(Math.min(1, f.t + 0.12))} strokeOpacity={0.6} strokeWidth={0.6} />
              ))}
            </g>
            {lines.map((ls, gi) =>
              ls.map((l, k) => (
                <path
                  key={`${gi}-${k}`}
                  d={l.d}
                  fill="none"
                  stroke={multi ? gs[gi].color : 'var(--fg)'}
                  strokeOpacity={multi ? (read && read.best !== gi ? 0.5 : 1) : 0.55}
                  strokeWidth={k === 0 ? 1.9 : 1.2}
                  strokeDasharray={k === ls.length - 1 && ls.length > 1 ? '4 3' : undefined}
                  strokeLinejoin="round"
                  className="anim-fade"
                  style={{ transition: 'stroke-opacity 160ms' }}
                />
              )),
            )}
            {dots.map(({ p, gi }, k) => (
              <circle key={k} cx={sx(p[0])} cy={sy(p[1])} r={1.7} fill={multi ? gs[gi].color : 'var(--fg)'} fillOpacity={multi ? 0.6 : 0.45} />
            ))}
          </g>

          {/* marginals */}
          {margs && (
            <g pointerEvents="none" className="anim-fade">
              <line x1={x0} x2={x1} y1={y0 - 10 + 0.5} y2={y0 - 10 + 0.5} stroke="var(--border-strong)" />
              <line x1={x1 + 8 - 0.5} x2={x1 + 8 - 0.5} y1={y0} y2={y1} stroke="var(--border-strong)" />
              {margs.per.map((p, gi) => {
                const c = multi ? gs[gi].color : 'var(--accent)'
                return (
                  <g key={gi}>
                    <path d={margPath(p.x, margs.mx, 'x', true)} fill={c} fillOpacity={0.14} />
                    <path d={margPath(p.x, margs.mx, 'x', false)} fill="none" stroke={c} strokeWidth={1.4} />
                    <path d={margPath(p.y, margs.my, 'y', true)} fill={c} fillOpacity={0.14} />
                    <path d={margPath(p.y, margs.my, 'y', false)} fill="none" stroke={c} strokeWidth={1.4} />
                  </g>
                )
              })}
              {probe && (
                <>
                  <line x1={sx(probe[0])} x2={sx(probe[0])} y1={y0 - 10} y2={y0 - 10 - mg} stroke="var(--fg-2)" strokeDasharray="2 2" />
                  <line x1={x1 + 8} x2={x1 + 8 + mg} y1={sy(probe[1])} y2={sy(probe[1])} stroke="var(--fg-2)" strokeDasharray="2 2" />
                </>
              )}
            </g>
          )}

          {/* probe */}
          {probe && read && (
            <g pointerEvents="none">
              <line x1={sx(probe[0])} x2={sx(probe[0])} y1={y0} y2={y1} stroke="var(--fg-3)" strokeDasharray="1 3" />
              <line x1={x0} x2={x1} y1={sy(probe[1])} y2={sy(probe[1])} stroke="var(--fg-3)" strokeDasharray="1 3" />
              <circle cx={sx(probe[0])} cy={sy(probe[1])} r={4.5} fill={multi ? gs[read.best].color : 'var(--fg)'} stroke="var(--surface)" strokeWidth={2} />
              <circle cx={sx(probe[0])} cy={sy(probe[1])} r={9} fill="none" stroke={multi ? gs[read.best].color : 'var(--fg)'} strokeOpacity={0.45} />
            </g>
          )}
        </svg>
      )}

      {W > 0 && probe && read && (
        <SciTip
          x={sx(probe[0])}
          y={sy(probe[1])}
          W={W}
          width={220}
          title={`${formatX(probe[0])}, ${formatY(probe[1])}`}
          subtitle={`${xName} · ${yName}`}
          rows={[
            { label: 'Density', value: sig(read.dens), sub: `${nf.pct(read.rel, 0)} of peak` },
            { label: 'HDR level', value: read.dens > 0 ? nf.pct(read.hdr, 0) : '—' },
            ...(multi ? gs.map((g, i) => ({ label: g.label, color: g.color, value: nf.pct(read.post[i], 0) })) : []),
          ]}
          foot={
            multi
              ? read.dens > 0
                ? `Most likely ${gs[read.best].label} (posterior from group densities × sizes)`
                : 'Outside all groups'
              : read.dens > 0
                ? `This contour encloses the densest ${nf.pct(read.hdr, 0)} of the data`
                : 'Outside the data'
          }
        />
      )}

      <div className="sr-only" aria-live="polite">
        {probe && read
          ? `${xName} ${formatX(probe[0])}, ${yName} ${formatY(probe[1])}: density ${nf.pct(read.rel, 0)} of peak, inside the ${nf.pct(read.hdr, 0)} highest-density region` +
            (multi && read.dens > 0 ? `, most likely ${gs[read.best].label} (${nf.pct(read.post[read.best], 0)})` : '')
          : ''}
      </div>

      <ChartDataTable
        caption={`${label}. The observations${N > 2000 ? ' (first 2,000)' : ''}.`}
        columns={[
          { key: 'group', label: 'Group' },
          { key: 'x', label: xName, format: (v) => formatX(v as number) },
          { key: 'y', label: yName, format: (v) => formatY(v as number) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
