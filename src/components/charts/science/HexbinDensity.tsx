import { useId, useMemo, useRef, useState } from 'react'
import { smoothPath } from '@/components/charts/lines'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, KeyMark, SciTip, sciFormat, usePlotPointer } from './parts'
import { niceDomain, quantile, rampCss, rampGradient, scaleLinear, ticks as niceTicks } from './util'

export interface HexbinDensityProps {
  /** Points as [x, y] pairs (thousands are fine). */
  points: [number, number][]
  height?: number
  /** Hexagon radius in px. */
  radius?: number
  xLabel?: string
  yLabel?: string
  /** Short variable names for the hover readout (default: axis label without units). */
  xName?: string
  yName?: string
  formatX?: (v: number) => string
  formatY?: (v: number) => string
  xDomain?: [number, number]
  yDomain?: [number, number]
  /** Flip the y axis (e.g. magnitudes, depth). */
  invertY?: boolean
  /** Colour scale for counts. */
  scale?: 'log' | 'linear'
  /** Highest-density-region contours, e.g. [0.5, 0.8, 0.95]. Empty to hide. */
  contours?: number[]
  /** Binned median of y across x. */
  trend?: boolean
  /** Text labels placed in data coordinates. */
  labels?: { x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end' }[]
  /** Legend title, e.g. "Stars per bin". */
  countLabel?: string
  /** Corner for the legend, or 'none'. */
  legend?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'none'
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description of the point cloud. */
  ariaLabel?: string
  className?: string
}

/** The raw points as rows for CSV export (bins depend on the drawn size, so export the data). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function hexbinDensityToRows(points: [number, number][]) {
  return points.map(([x, y]) => ({ x, y }))
}

const PAD_L = 44
const PAD_R = 12
const TOP = 22
const AXIS_H = 44
const SQ3 = Math.sqrt(3)

/* marching-squares segments per case, edges: 0 top, 1 right, 2 bottom, 3 left */
const MS: number[][][] = [[], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], [[0, 1], [3, 2]], [[0, 2]], [[3, 0]], [[3, 0]], [[0, 2]], [[3, 0], [2, 1]], [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], []]

function hexKey(x: number, y: number, r: number) {
  const dx = r * SQ3
  const dy = r * 1.5
  const py = y / dy
  let pj = Math.round(py)
  const px = x / dx - (pj & 1) / 2
  let pi = Math.round(px)
  const py1 = py - pj
  if (Math.abs(py1) * 3 > 1) {
    const px1 = px - pi
    const pi2 = pi + (px < pi ? -1 : 1) / 2
    const pj2 = pj + (py < pj ? -1 : 1)
    const px2 = px - pi2
    const py2 = py - pj2
    if (px1 * px1 + py1 * py1 > px2 * px2 + py2 * py2) {
      pi = pi2 + (pj & 1 ? 1 : -1) / 2
      pj = pj2
    }
  }
  return { i: pi, j: pj, cx: (pi + (pj & 1) / 2) * dx, cy: pj * dy }
}

const hexPath = (r: number) =>
  Array.from({ length: 6 }, (_, k) => {
    const a = (k * Math.PI) / 3
    return `${k ? 'L' : 'M'}${(Math.sin(a) * r).toFixed(2)},${(-Math.cos(a) * r).toFixed(2)}`
  }).join('') + 'Z'

/**
 * Hexagonal binning for dense scatter (5–10k points): sequential colour by count on the
 * collection ramp, optional HDR contours or a binned-median trend, legend and hover counts.
 * Data: `points: [x, y][]`.
 *
 * Pointer, touch and keyboard: hover or tap a hexagon for its count; focus the chart and use the
 * arrow keys to move between neighbouring hexagons (starting at the densest), Esc to clear.
 * Scale: comfortable to ~100k points (binning is linear; the HDR contour grid is fixed-size).
 */
export function HexbinDensity({
  points,
  height = 420,
  radius = 6.5,
  xLabel,
  yLabel,
  xName = xLabel?.split(' (')[0] ?? 'x',
  yName = yLabel?.split(' (')[0] ?? 'y',
  formatX: formatXProp,
  formatY: formatYProp,
  xDomain,
  yDomain,
  invertY = false,
  scale = 'log',
  contours = [0.5, 0.8, 0.95],
  trend = false,
  labels = [],
  countLabel = 'Points per bin',
  legend = 'top-right',
  locale,
  ariaLabel,
  className,
}: HexbinDensityProps) {
  const [ref, { width: W }] = useMeasure()
  const legendRef = useRef<HTMLDivElement>(null)
  const nf = sciFormat(locale)
  const formatX = formatXProp ?? ((v: number) => nf.fixed(v, 2))
  const formatY = formatYProp ?? ((v: number) => nf.fixed(v, 2))
  const uid = useId().replace(/:/g, '')
  const { theme } = useTheme()
  const [hover, setHover] = useState<string | null>(null)

  const dom = useMemo(() => {
    let xa = Infinity, xb = -Infinity, ya = Infinity, yb = -Infinity
    for (const [x, y] of points) {
      if (x < xa) xa = x
      if (x > xb) xb = x
      if (y < ya) ya = y
      if (y > yb) yb = y
    }
    return { x: xDomain ?? niceDomain(xa, xb, 6), y: yDomain ?? niceDomain(ya, yb, 6) }
  }, [points, xDomain, yDomain])

  const x0 = PAD_L
  const x1 = Math.max(x0 + 60, W - PAD_R)
  const y0 = TOP
  const y1 = height - AXIS_H
  const sx = useMemo(() => scaleLinear(dom.x, [x0, x1]), [dom, x0, x1])
  const sy = useMemo(() => (invertY ? scaleLinear(dom.y, [y0, y1]) : scaleLinear(dom.y, [y1, y0])), [dom, invertY, y0, y1])
  const contourKey = contours.join(',')

  const bins = useMemo(() => {
    if (!W) return { list: [], map: new Map<string, { cx: number; cy: number; n: number; key: string }>(), max: 1 }
    const map = new Map<string, { cx: number; cy: number; n: number; key: string }>()
    for (const [x, y] of points) {
      const px = sx(x) - x0
      const py = sy(y) - y0
      if (px < 0 || py < 0 || px > x1 - x0 || py > y1 - y0) continue
      const h = hexKey(px, py, radius)
      const key = `${h.i},${h.j}`
      const b = map.get(key)
      if (b) b.n++
      else map.set(key, { cx: h.cx + x0, cy: h.cy + y0, n: 1, key })
    }
    const list = [...map.values()]
    return { list, map, max: Math.max(1, ...list.map((b) => b.n)) }
  }, [points, W, radius, sx, sy, x0, x1, y0, y1])

  const tOf = (n: number) => (scale === 'log' ? Math.log(n) / Math.log(bins.max || 2) : n / bins.max)
  const LEVELS = 12
  const fillOf = (n: number) => rampCss(theme, 0.1 + 0.9 * (Math.min(LEVELS - 1, Math.floor(tOf(n) * LEVELS)) / (LEVELS - 1)))

  /* KDE grid + marching squares for HDR contours */
  const contourPaths = useMemo(() => {
    const levels = contourKey ? contourKey.split(',').map(Number) : []
    if (!W || !levels.length) return []
    const g = 4
    const cols = Math.ceil((x1 - x0) / g) + 1
    const rows = Math.ceil((y1 - y0) / g) + 1
    let grid = new Float32Array(cols * rows)
    for (const [x, y] of points) {
      const c = Math.round((sx(x) - x0) / g)
      const r = Math.round((sy(y) - y0) / g)
      if (c >= 0 && c < cols && r >= 0 && r < rows) grid[r * cols + c]++
    }
    const sigma = 2.6
    const rad = Math.ceil(sigma * 3)
    const ker = Array.from({ length: rad * 2 + 1 }, (_, k) => Math.exp(-((k - rad) ** 2) / (2 * sigma * sigma)))
    const blur = (src: Float32Array, horiz: boolean) => {
      const out = new Float32Array(src.length)
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          let s = 0
          for (let k = -rad; k <= rad; k++) {
            const rr = horiz ? r : r + k
            const cc = horiz ? c + k : c
            if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue
            s += src[rr * cols + cc] * ker[k + rad]
          }
          out[r * cols + c] = s
        }
      return out
    }
    grid = blur(blur(grid, true), false)
    const sorted = Array.from(grid).sort((a, b) => b - a)
    const total = sorted.reduce((a, b) => a + b, 0)
    const thresholds = levels.map((p) => {
      let acc = 0
      for (const v of sorted) {
        acc += v
        if (acc >= p * total) return v
      }
      return 0
    })
    return thresholds.map((t, li) => {
      let d = ''
      for (let r = 0; r < rows - 1; r++)
        for (let c = 0; c < cols - 1; c++) {
          const a = grid[r * cols + c]
          const b = grid[r * cols + c + 1]
          const cc = grid[(r + 1) * cols + c + 1]
          const dd = grid[(r + 1) * cols + c]
          const idx = (a > t ? 8 : 0) | (b > t ? 4 : 0) | (cc > t ? 2 : 0) | (dd > t ? 1 : 0)
          if (!idx || idx === 15) continue
          const X = x0 + c * g
          const Y = y0 + r * g
          const lerp = (p: number, q: number) => (t - p) / (q - p || 1e-9)
          const pt = (e: number) => {
            if (e === 0) return [X + g * lerp(a, b), Y]
            if (e === 1) return [X + g, Y + g * lerp(b, cc)]
            if (e === 2) return [X + g * lerp(dd, cc), Y + g]
            return [X, Y + g * lerp(a, dd)]
          }
          for (const [e1, e2] of MS[idx]) {
            const p = pt(e1)
            const q = pt(e2)
            d += `M${p[0].toFixed(1)},${p[1].toFixed(1)}L${q[0].toFixed(1)},${q[1].toFixed(1)}`
          }
        }
      return { p: levels[li], d }
    })
  }, [points, W, sx, sy, x0, x1, y0, y1, contourKey])

  const trendPath = useMemo(() => {
    if (!W || !trend) return ''
    const nb = 24
    const buckets: number[][] = Array.from({ length: nb }, () => [])
    for (const [x, y] of points) {
      const b = Math.floor(((x - dom.x[0]) / (dom.x[1] - dom.x[0])) * nb)
      if (b >= 0 && b < nb) buckets[b].push(y)
    }
    const pts: [number, number][] = []
    buckets.forEach((ys, b) => {
      if (ys.length < 12) return
      ys.sort((p, q) => p - q)
      pts.push([sx(dom.x[0] + ((b + 0.5) / nb) * (dom.x[1] - dom.x[0])), sy(quantile(ys, 0.5))])
    })
    return smoothPath(pts)
  }, [points, W, dom, trend, sx, sy])

  const hex = useMemo(() => hexPath(radius - 0.35), [radius])
  const pointer = usePlotPointer(
    (x, y) => {
      const h = hexKey(x - x0, y - y0, radius)
      const key = `${h.i},${h.j}`
      setHover(bins.map.has(key) ? key : null)
    },
    () => setHover(null),
  )
  /* Keyboard: ←/→ along a hex row, ↑/↓ to the nearest hexagon in the next rows. */
  const step = (key: string | null, dir: string): string | null => {
    if (!bins.list.length) return null
    if (!key) return bins.list.reduce((a, b) => (b.n > a.n ? b : a)).key
    const [i, j] = key.split(',').map(Number)
    const cur = bins.map.get(key)!
    if (dir === 'ArrowLeft' || dir === 'ArrowRight') {
      const d = dir === 'ArrowLeft' ? -1 : 1
      for (let k = 1; k < 400; k++) if (bins.map.has(`${i + d * k},${j}`)) return `${i + d * k},${j}`
      return key
    }
    const d = dir === 'ArrowUp' ? -1 : 1
    for (let k = 1; k < 200; k++) {
      let best: string | null = null
      let bd = Infinity
      for (let di = -3; di <= 3; di++) {
        const b = bins.map.get(`${i + di},${j + d * k}`)
        if (b && Math.abs(b.cx - cur.cx) < bd) {
          bd = Math.abs(b.cx - cur.cx)
          best = b.key
        }
      }
      if (best) return best
    }
    return key
  }
  const hb = hover ? bins.map.get(hover) : undefined
  const legendTicks = scale === 'log' ? [1, Math.round(Math.sqrt(bins.max)), bins.max] : [0, Math.round(bins.max / 2), bins.max]
  const label = ariaLabel ?? `Hexbin density of ${nf.int(points.length)} points, ${yLabel ?? 'y'} against ${xLabel ?? 'x'}`
  const topBins = useMemo(() => [...bins.list].sort((a, b) => b.n - a.n).slice(0, 50), [bins])

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && hover) {
          e.preventDefault()
          return setHover(null)
        }
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
        e.preventDefault()
        setHover(step(hover, e.key))
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} />
            </clipPath>
          </defs>
          <AxisY ticks={niceTicks(dom.y[0], dom.y[1], 6)} scale={sy} x={x0} y0={y0} y1={y1} title={yLabel} grid={[x0, x1]} format={nf.str} />
          <AxisX ticks={niceTicks(dom.x[0], dom.x[1], Math.max(4, Math.floor((x1 - x0) / 70)))} scale={sx} y={y1} x0={x0} x1={x1} title={xLabel} grid={[y0, y1]} format={nf.str} />

          <g clipPath={`url(#${uid}-clip)`} className="anim-fade">
            {bins.list.map((b) => (
              <path key={b.key} d={hex} transform={`translate(${b.cx.toFixed(1)},${b.cy.toFixed(1)})`} fill={fillOf(b.n)} />
            ))}
            {contourPaths.map((c, i) => (
              <path key={c.p} d={c.d} fill="none" stroke="var(--fg)" strokeOpacity={0.35 + i * 0.15} strokeWidth={i === 0 ? 1.4 : 1} strokeLinecap="round" strokeDasharray={i === contourPaths.length - 1 ? '2 2.5' : undefined} pointerEvents="none" />
            ))}
            {trendPath && (
              <g pointerEvents="none">
                <path d={trendPath} fill="none" stroke="var(--surface)" strokeWidth={4.5} strokeOpacity={0.8} />
                <path d={trendPath} fill="none" stroke="var(--fg)" strokeWidth={1.75} />
              </g>
            )}
            {hb && <path d={hexPath(radius + 1)} transform={`translate(${hb.cx},${hb.cy})`} fill="none" stroke="var(--fg)" strokeWidth={1.75} pointerEvents="none" />}
          </g>

          {labels.map((l) => (
            <text
              key={l.text}
              x={sx(l.x)}
              y={sy(l.y)}
              textAnchor={l.anchor ?? 'middle'}
              className="fill-fg text-[11px] font-semibold"
              pointerEvents="none"
              style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3.5, strokeLinejoin: 'round' }}
            >
              {l.text}
            </text>
          ))}
        </svg>
      )}

      {W > 0 && legend !== 'none' && (
        <div
          ref={legendRef}
          className="pointer-events-none absolute rounded-lg border border-border bg-surface/90 px-2.5 py-2 text-[10.5px] text-fg-3 shadow-btn backdrop-blur-sm"
          style={{
            width: 142,
            ...(legend.endsWith('right') ? { right: W - x1 + 8 } : { left: x0 + 8 }),
            ...(legend.startsWith('top') ? { top: y0 + 8 } : { bottom: height - y1 + 8 }),
          }}
        >
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-medium text-fg-2">{countLabel}</span>
            <span>{scale === 'log' ? 'log' : 'linear'}</span>
          </div>
          <div className="h-2 rounded-[3px]" style={{ background: rampGradient(theme) }} />
          <div className="num mt-1 flex justify-between">
            {legendTicks.map((t, i) => (
              <span key={i}>{nf.int(t)}</span>
            ))}
          </div>
          {(contourPaths.length > 0 || trend) && (
            <div className="mt-1.5 flex flex-col gap-0.5 border-t border-border pt-1.5">
              {contourPaths.length > 0 && (
                <span className="flex items-center gap-1.5">
                  <KeyMark color="var(--fg-2)" kind="line" /> HDR {contours.map((p) => Math.round(p * 100)).join(' / ')}%
                </span>
              )}
              {trend && (
                <span className="flex items-center gap-1.5">
                  <KeyMark color="var(--fg)" kind="line" /> Binned median
                </span>
              )}
            </div>
          )}
          <div className="num mt-1 text-right">{nf.int(points.length)} points</div>
        </div>
      )}

      {W > 0 && legend !== 'none' && <ExportMirror target={legendRef} />}

      {W > 0 && hb && (
        <SciTip
          x={hb.cx}
          y={hb.cy}
          W={W}
          width={176}
          title={`${nf.int(hb.n)} ${hb.n === 1 ? 'point' : 'points'}`}
          subtitle={nf.pct(hb.n / points.length, 2)}
          rows={[
            { label: xName, value: formatX(sx.invert(hb.cx)) },
            { label: yName, value: formatY(sy.invert(hb.cy)) },
            { label: 'Density rank', value: `${Math.round((bins.list.filter((b) => b.n <= hb.n).length / bins.list.length) * 100)}th pct` },
          ]}
          foot={<span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: fillOf(hb.n) }} /> Hex centre, radius {radius}px</span>}
        />
      )}

      <ChartDataTable
        caption={`${label}. The ${topBins.length} densest hexagons.`}
        columns={[
          { key: 'x', label: xName, format: (v) => formatX(v as number) },
          { key: 'y', label: yName, format: (v) => formatY(v as number) },
          { key: 'n', label: 'Points', format: (v) => nf.int(v as number) },
        ]}
        rows={topBins.map((b) => ({ x: sx.invert(b.cx), y: sy.invert(b.cy), n: b.n }))}
      />
    </figure>
  )
}
