import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { Readout } from './Readout'
import { markHover, useChartNav } from './interaction'
import { biNumbers, clamp, niceTicks, ramp, signed, textW, trimTick } from './util'
import { regionResolver, type GeoProjection } from './geo/geo'
import { mapRegions, useFittedRegions, useGeoMap, type GeoExtent, type MapSource } from './geo/maps'

export interface ChoroplethDatum {
  /** Region key: id (ISO numeric / FIPS), code (ISO alpha-3 / USPS) or name; see `regionResolver`. */
  id: string | number
  /** `null` (or a missing row) draws the region hatched as “no data”. */
  value: number | null
}

export type ChoroplethScaleMode = 'quantize' | 'quantile' | 'continuous'

export interface ChoroplethBin {
  lo: number
  hi: number
  count: number
}

export interface ChoroplethScale {
  mode: ChoroplethScaleMode
  diverging: boolean
  midpoint: number
  /** Domain of the colour scale (symmetric about the midpoint when diverging). */
  domain: [number, number]
  /** Inner class thresholds (n − 1 of them); a value equal to a threshold falls in the upper class. */
  breaks: number[]
  /** Classes with their value ranges and counts (for `continuous`, a histogram for the legend). */
  bins: ChoroplethBin[]
  /** Class index of a value. */
  bin: (v: number) => number
  /** Colour position: 0…1 sequential, −1…1 diverging (0 = midpoint). */
  t: (v: number) => number
  /** Colour position of a class (classed scales; for `continuous`, of the histogram bin’s centre). */
  tBin: (i: number) => number
}

/**
 * Sample quantile, R's default type 7 (as d3.quantileSorted): h = (n − 1)p,
 * q = x[⌊h⌋] + (h − ⌊h⌋)(x[⌊h⌋+1] − x[⌊h⌋]) on the sorted values.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function quantile(sorted: number[], p: number): number {
  const n = sorted.length
  if (!n) return NaN
  const h = (n - 1) * clamp(p, 0, 1)
  const lo = Math.floor(h)
  return lo + 1 < n ? sorted[lo] + (h - lo) * (sorted[lo + 1] - sorted[lo]) : sorted[n - 1]
}

/** n − 1 thresholds splitting the values into n classes of (near) equal counts. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function quantileBreaks(values: number[], n: number): number[] {
  const s = values.filter((v) => isFinite(v)).sort((a, b) => a - b)
  if (!s.length) return []
  return Array.from({ length: Math.max(0, n - 1) }, (_, k) => quantile(s, (k + 1) / n))
}

/** n − 1 thresholds splitting [min, max] into n equal intervals. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function quantizeBreaks(min: number, max: number, n: number): number[] {
  return Array.from({ length: Math.max(0, n - 1) }, (_, k) => min + ((max - min) * (k + 1)) / n)
}

/** Class of `v`: the number of thresholds at or below it (so 0 … breaks.length). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function binIndex(v: number, breaks: number[]): number {
  let lo = 0
  let hi = breaks.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (breaks[m] <= v) lo = m + 1
    else hi = m
  }
  return lo
}

/**
 * The choropleth's colour scale. Sequential: `quantile` (equal counts), `quantize` (equal
 * intervals of [min, max]) or `continuous`. With a `midpoint` it diverges: quantize splits
 * the range symmetric about the midpoint, quantile takes quantiles separately below and
 * above it (an even number of classes, half each side), continuous runs −1…1 with the
 * midpoint at 0.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function choroplethScale(values: number[], { mode = 'quantile', bins = 5, midpoint }: { mode?: ChoroplethScaleMode; bins?: number; midpoint?: number } = {}): ChoroplethScale {
  const vs = values.filter((v) => isFinite(v))
  const diverging = midpoint != null && isFinite(midpoint)
  const min = vs.length ? Math.min(...vs) : 0
  const max = vs.length ? Math.max(...vs) : 1
  const mid = diverging ? midpoint! : (min + max) / 2
  const m = Math.max(Math.abs(max - mid), Math.abs(mid - min)) || 1
  const domain: [number, number] = diverging ? [mid - m, mid + m] : [min, max]
  let n = Math.max(1, Math.round(bins))
  if (diverging && mode === 'quantile' && n % 2) n += 1
  // continuous: the classes are only the legend's histogram, so make it finer
  if (mode === 'continuous') n = Math.max(n * 2, 10)

  let breaks: number[]
  if (mode === 'quantile' && diverging) {
    const h = n / 2
    const below = vs.filter((v) => v < mid)
    const above = vs.filter((v) => v >= mid)
    const side = (xs: number[], dflt: number) => (xs.length ? quantileBreaks(xs, h) : Array.from({ length: h - 1 }, () => dflt))
    breaks = [...side(below, mid), mid, ...side(above, mid)]
  } else if (mode === 'quantile') breaks = quantileBreaks(vs, n)
  else if (mode === 'quantize') breaks = quantizeBreaks(domain[0], domain[1], n)
  else breaks = quantizeBreaks(domain[0], domain[1], n)

  const lows = [diverging && mode !== 'quantile' ? domain[0] : min, ...breaks]
  const highs = [...breaks, diverging && mode !== 'quantile' ? domain[1] : max]
  const counts = new Array<number>(n).fill(0)
  for (const v of vs) counts[Math.min(n - 1, binIndex(v, breaks))]++
  const binsOut = lows.map((lo, i) => ({ lo, hi: highs[i], count: counts[i] }))
  const bin = (v: number) => Math.min(n - 1, binIndex(v, breaks))

  const cont = (v: number) => (diverging ? clamp((v - mid) / m, -1, 1) : max > min ? clamp((v - min) / (max - min), 0, 1) : 1)
  const tBin = (i: number) => {
    if (mode === 'continuous') return cont((binsOut[i].lo + binsOut[i].hi) / 2)
    if (!diverging) return (i + 1) / n
    if (n % 2 === 0) {
      const hh = n / 2
      return i < hh ? -(hh - i) / hh : (i - hh + 1) / hh
    }
    const c = (n - 1) / 2
    return c > 0 ? (i - c) / c : 0
  }
  const t = (v: number) => (!isFinite(v) ? 0 : mode === 'continuous' ? cont(v) : tBin(bin(v)))
  return { mode, diverging, midpoint: mid, domain, breaks, bins: binsOut, bin, t, tBin }
}

/** Fill for a colour position (see `ChoroplethScale.t`). */
const tint = (t: number, color: string, low: string, high: string, diverging: boolean, floor: number) =>
  diverging ? (Math.abs(t) < 1e-9 ? 'color-mix(in oklab, var(--fg) 6%, var(--surface-3))' : ramp(t < 0 ? low : high, Math.abs(t), floor)) : ramp(color, t, floor)

/** Competition ranks (1, 2, 2, 4) of values, highest first. */
function ranks(values: number[]): number[] {
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v)
  const out = new Array<number>(values.length)
  order.forEach((o, k) => (out[o.i] = k > 0 && order[k - 1].v === o.v ? out[order[k - 1].i] : k + 1))
  return out
}

/**
 * Flat rows for CSV export: one per matched region, highest value first, with rank, class
 * range and difference from the average. Keys that match no region are left out.
 */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function choroplethToRows(
  data: ChoroplethDatum[],
  { map = 'world', scale = 'quantile', bins = 5, midpoint, average }: { map?: MapSource; scale?: ChoroplethScaleMode; bins?: number; midpoint?: number; average?: number } = {},
) {
  const resolve = regionResolver(mapRegions(map, { antarctica: true }))
  const seen = new Map<string, { region: string; id: string; code: string; value: number }>()
  for (const d of data) {
    const r = resolve(d.id)
    if (r && d.value != null && isFinite(d.value)) seen.set(r.id, { region: r.name, id: r.id, code: r.code, value: d.value })
  }
  const list = [...seen.values()].sort((a, b) => b.value - a.value)
  const vs = list.map((r) => r.value)
  const sc = choroplethScale(vs, { mode: scale, bins, midpoint })
  const avg = average ?? (vs.length ? vs.reduce((s, v) => s + v, 0) / vs.length : 0)
  const rk = ranks(vs)
  return list.map((r, i) => {
    const b = sc.bins[sc.bin(r.value)]
    return { ...r, rank: rk[i], class: sc.mode === 'continuous' ? '' : `${+b.lo.toPrecision(6)}–${+b.hi.toPrecision(6)}`, vsAverage: r.value - avg }
  })
}

const MODE_LABEL: Record<ChoroplethScaleMode, string> = { quantile: 'Quantiles', quantize: 'Equal intervals', continuous: 'Continuous' }

/**
 * Choropleth: regions of a map filled by a value, on the Equal Earth projection for the
 * world, Albers USA (Alaska and Hawaii inset) for US states, or an equal-area conic fitted
 * to your own regions. Classes are quantiles, equal intervals or a continuous ramp, either
 * sequential or diverging around a `midpoint`; the legend is a small histogram of the
 * classes with their counts and thresholds. Regions without data are hatched. An optional
 * ranked list of the top N sits beside the map.
 *
 * Data: `data` rows `{ id, value }` keyed by id, code or name (ISO numeric or alpha-3,
 * FIPS or USPS, or the region name; see `regionResolver`); `map` is `'world'`,
 * `'us-states'` or a GeoJSON-like FeatureCollection of Polygon / MultiPolygon features.
 *
 * Interaction: hover or tap a region (or a row of the list) for its value, rank and
 * difference from the average; Tab to the map, then ←/→ step through the regions with
 * data from highest to lowest, Home/End jump to the ends, Esc clears. Comfortable with
 * a few to ~250 regions.
 */
export function Choropleth({
  data,
  map = 'world',
  scale: mode = 'quantile',
  bins = 5,
  midpoint,
  color = 'var(--accent)',
  lowColor = 'var(--orange)',
  highColor = 'var(--blue)',
  topN = 0,
  average: averageIn,
  averageLabel = 'Average',
  valueLabel = 'Value',
  extent,
  projection,
  antarctica = false,
  height: heightIn,
  format: formatIn,
  legend = true,
  locale,
  className,
  ariaLabel,
}: {
  data: ChoroplethDatum[]
  /** `'world'` (default), `'us-states'` or your own regions as a FeatureCollection in lon/lat (keep it stable: module constant or memoised). */
  map?: MapSource
  /** Classes: `quantile` (equal counts, default), `quantize` (equal intervals) or `continuous`. */
  scale?: ChoroplethScaleMode
  /** Number of classes (default 5; diverging quantiles round up to even). */
  bins?: number
  /** Diverge around this value (e.g. 0, or a national average). */
  midpoint?: number
  /** Sequential hue (default accent). */
  color?: string
  /** Diverging hue below the midpoint. */
  lowColor?: string
  /** Diverging hue above the midpoint. */
  highColor?: string
  /** Show a ranked list of the N highest regions beside the map (from 700 px wide). */
  topN?: number
  /** Reference for “vs average” (default: the unweighted mean of the regions with data). */
  average?: number
  averageLabel?: string
  /** Name of the measure, e.g. “Renewable share”. */
  valueLabel?: string
  /** Zoom to a lon/lat box [[west, south], [east, north]]. */
  extent?: GeoExtent
  /** Override the projection (see `equalEarth`, `albers`, `albersUsa`). */
  projection?: GeoProjection
  /** Draw Antarctica on the world map (default false). */
  antarctica?: boolean
  /** Default: the map’s own aspect ratio plus the legend, 260–760 px. */
  height?: number
  /** Values (default grouped, one decimal). */
  format?: (v: number) => string
  legend?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const uid = useId().replace(/:/g, '')
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => nums.group(v, 1))
  const layout = useGeoMap(map, { extent, projection, antarctica })

  // values by region index
  const values = useMemo(() => {
    const out = new Map<number, number>()
    for (const d of data) {
      const r = layout.resolve(d.id)
      const i = r ? layout.index.get(r.id) : undefined
      if (i != null && d.value != null && isFinite(d.value)) out.set(i, d.value)
    }
    return out
  }, [data, layout])

  const listOn = topN > 0 && width >= 700
  const listW = listOn ? clamp(width * 0.25, 190, 250) : 0
  const gap = listOn ? 28 : 0
  const mapW = Math.max(0, width - listW - gap)
  const legendH = legend ? 68 : 0
  const height = heightIn ?? clamp(Math.round(mapW / layout.aspect) + legendH + 8, 260, 760)
  const mapH = Math.max(40, height - legendH)
  const { shapes } = useFittedRegions(layout, mapW, mapH, 4)

  const withData = shapes.filter((s) => values.has(s.i) && s.visible)
  const vs = withData.map((s) => values.get(s.i)!)
  const sc = choroplethScale(vs, { mode, bins, midpoint })
  const avg = averageIn ?? (vs.length ? vs.reduce((s, v) => s + v, 0) / vs.length : 0)
  const order = withData.map((s) => s.i).sort((a, b) => values.get(b)! - values.get(a)! || a - b)
  const rankOf = new Map<number, number>()
  {
    const rk = ranks(order.map((i) => values.get(i)!))
    order.forEach((i, k) => rankOf.set(i, rk[k]))
  }
  const missing = shapes.filter((s) => s.visible && !values.has(s.i)).length
  const tintOf = (t: number) => tint(t, color, lowColor, highColor, sc.diverging, mode === 'continuous' ? 10 : 14)
  const fillOf = (v: number) => tintOf(sc.t(v))
  const binFill = (i: number) => tintOf(sc.tBin(i))

  const nav = useChartNav({
    count: order.length,
    onMove: (p) => setHover(order[p.i]),
    onClear: () => setHover(null),
    start: hover != null && order.includes(hover) ? { i: order.indexOf(hover), j: 0 } : null,
  })
  const hs = hover != null ? shapes[hover] : null
  const hv = hover != null ? values.get(hover) : undefined
  const label = ariaLabel ?? `Choropleth map of ${valueLabel} for ${order.length} regions${sc.diverging ? `, diverging around ${format(sc.midpoint)}` : ''}`

  /* ---------------- legend ---------------- */
  const Lw = Math.max(120, Math.min(mapW - 8, 460))
  const nb = sc.bins.length
  const sw = Lw / Math.max(1, nb)
  const maxCount = Math.max(1, ...sc.bins.map((b) => b.count))
  const LX = (v: number) => {
    const [a, b] = sc.domain
    return b > a ? clamp(((v - a) / (b - a)) * Lw, 0, Lw) : Lw / 2
  }
  // for classed scales a value's marker sits inside its class, in proportion
  const markerX = (v: number) => {
    if (mode === 'continuous') return LX(v)
    const i = sc.bin(v)
    const b = sc.bins[i]
    const f = b && b.hi > b.lo ? clamp((v - b.lo) / (b.hi - b.lo), 0, 1) : 0.5
    return (i + f) * sw
  }
  const legendLabels: { x: number; s: string; anchor: 'start' | 'middle' | 'end'; strong?: boolean }[] = []
  if (mode === 'continuous') {
    for (const t of niceTicks(sc.domain[0], sc.domain[1], Math.max(2, Math.floor(Lw / 80)))) legendLabels.push({ x: LX(t), s: trimTick(format(t)), anchor: LX(t) < 14 ? 'start' : LX(t) > Lw - 14 ? 'end' : 'middle', strong: sc.diverging && Math.abs(t - sc.midpoint) < 1e-9 })
  } else if (nb > 0) {
    const all = [sc.bins[0].lo, ...sc.breaks, sc.bins[nb - 1].hi]
    const step = Math.max(1, Math.ceil(Math.max(...all.map((v) => textW(trimTick(format(v)), 10.5))) / Math.max(1, sw - 6)))
    all.forEach((v, k) => {
      const strong = sc.diverging && mode === 'quantize' ? Math.abs(v - sc.midpoint) < 1e-9 : sc.diverging && k === nb / 2
      if (k % step !== 0 && k !== all.length - 1 && !strong) return
      legendLabels.push({ x: k * sw, s: trimTick(format(v)), anchor: k === 0 ? 'start' : k === all.length - 1 ? 'end' : 'middle', strong })
    })
  }
  const missTxt = `No data · ${missing}`

  /* ---------------- side list ---------------- */
  const lx0 = mapW + gap
  const rowsAvail = Math.max(0, Math.floor((height - 30) / 22))
  const listN = listOn ? Math.min(topN, order.length, rowsAvail) : 0
  const rowH = listN ? clamp((height - 30) / listN, 22, 30) : 0
  const listIds = order.slice(0, listN)
  const listVals = listIds.map((i) => values.get(i)!)
  const lHi = Math.max(...listVals, 0)
  const lBase = Math.min(...listVals, 0)
  const barW = listW - 26
  const nameW = listW - 26 - 60

  const legendTitle = `${valueLabel} · ${sc.diverging ? `around ${format(sc.midpoint)}` : MODE_LABEL[mode]}`

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget || (e.target as Element).tagName === 'svg') setHover(null)
      }}
    >
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            <pattern id={`${uid}-na`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={5} height={5} fill="var(--surface-2)" />
              <line x1={0} x2={0} y1={0} y2={5} stroke="var(--fg-4)" strokeOpacity={0.55} strokeWidth={1.1} />
            </pattern>
            <clipPath id={`${uid}-clip`}>
              <rect x={0} y={0} width={mapW} height={mapH} />
            </clipPath>
            {mode === 'continuous' && (
              <linearGradient id={`${uid}-g`} x1={0} x2={1} y1={0} y2={0}>
                {Array.from({ length: 11 }, (_, k) => {
                  const v = sc.domain[0] + ((sc.domain[1] - sc.domain[0]) * k) / 10
                  return <stop key={k} offset={`${k * 10}%`} stopColor={fillOf(v)} />
                })}
              </linearGradient>
            )}
          </defs>

          {/* legend: class histogram, colour strip, thresholds */}
          {legend && (
            <g>
              <text x={0} y={11} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                {legendTitle}
              </text>
              {missing > 0 && (
                <g transform={mapW - Lw > textW(missTxt, 11) + 44 ? `translate(${Lw + 24} 39)` : `translate(${Math.min(Lw - textW(missTxt, 11) - 16, textW(legendTitle, 10.5) * 1.12 + 20)} 0)`}>
                  <rect x={0} y={2} width={11} height={11} rx={2} fill={`url(#${uid}-na)`} stroke="var(--border-strong)" strokeWidth={0.75} />
                  <text x={16} y={11.5} className="num fill-fg-3 text-[11px]">
                    {missTxt}
                  </text>
                </g>
              )}
              {mode === 'continuous'
                ? sc.bins.map((b, i) => {
                    const bw = Lw / Math.max(1, nb)
                    const h = b.count ? Math.max(2, (b.count / maxCount) * 18) : 0
                    const on = hv != null && sc.bin(hv) === i
                    return <rect key={i} x={i * bw + 1} y={44 - h} width={Math.max(0.5, bw - 2)} height={h} rx={1} fill={binFill(i)} opacity={hv == null || on ? 1 : 0.35} />
                  })
                : sc.bins.map((b, i) => {
                    const h = b.count ? Math.max(2, (b.count / maxCount) * 16) : 0
                    const on = hv != null && sc.bin(hv) === i
                    const fill = binFill(i)
                    return (
                      <g key={i} opacity={hv == null || on ? 1 : 0.35} style={{ transition: 'opacity .15s' }}>
                        <rect x={i * sw + 1.5} y={43 - h} width={Math.max(0.5, sw - 3)} height={h} rx={1.5} fill={fill} />
                        <text x={i * sw + sw / 2} y={43 - h - 4} textAnchor="middle" className={cn('num text-[10px]', on ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                          {b.count}
                        </text>
                      </g>
                    )
                  })}
              {mode === 'continuous' ? (
                <rect x={0} y={46} width={Lw} height={7} rx={2} fill={`url(#${uid}-g)`} />
              ) : (
                sc.bins.map((_, i) => <rect key={i} x={i * sw} y={46} width={sw} height={7} fill={binFill(i)} />)
              )}
              {sc.diverging && <line x1={markerX(sc.midpoint)} x2={markerX(sc.midpoint)} y1={24} y2={56} stroke="var(--fg-2)" strokeWidth={1} strokeDasharray="2 2" />}
              {legendLabels.map((l, k) => (
                <text key={k} x={l.x} y={66} textAnchor={l.anchor} className={cn('num text-[10.5px]', l.strong ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                  {l.s}
                </text>
              ))}
              {hv != null && (
                <path d={`M${markerX(hv)},${54}l-4.5,6h9z`} transform="translate(0 -1)" fill="var(--fg)" style={{ transition: 'transform .1s' }} />
              )}
            </g>
          )}

          {/* map */}
          <g transform={`translate(0 ${legendH})`}>
            <g clipPath={`url(#${uid}-clip)`} className="anim-fade">
              {shapes.map((s) => {
                if (!s.d) return null
                const v = values.get(s.i)
                return (
                  <path
                    key={s.region.id}
                    d={s.d}
                    fill={v != null ? fillOf(v) : `url(#${uid}-na)`}
                    stroke="var(--surface)"
                    strokeWidth={0.6}
                    strokeLinejoin="round"
                    fillRule="evenodd"
                    {...markHover(setHover, s.i)}
                  />
                )
              })}
              {hs?.d && <path d={hs.d} fill="none" stroke={nav.pos ? 'var(--accent)' : 'var(--fg)'} strokeWidth={nav.pos ? 2.25 : 1.5} strokeLinejoin="round" pointerEvents="none" data-focus-ring={nav.pos ? '' : undefined} />}
            </g>
          </g>

          {/* ranked list */}
          {listN > 0 && (
            <g>
              <text x={lx0} y={11} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                {`Top ${listN} · ${valueLabel}`}
              </text>
              {listIds.map((i, k) => {
                const y = 30 + k * rowH
                const v = values.get(i)!
                const on = hover === i
                const name = shapes[i].region.name
                let nm = name
                while (nm.length > 3 && textW(nm, 12, on ? 600 : 500) > nameW) nm = nm.slice(0, -2)
                if (nm !== name) nm = nm.replace(/\s+$/, '') + '…'
                const w0 = lHi > lBase ? ((v - lBase) / (lHi - lBase)) * barW : 0
                return (
                  <g key={i} {...markHover(setHover, i)}>
                    <rect x={lx0 - 6} y={y} width={listW + 12} height={rowH - 2} rx={6} fill={on ? 'color-mix(in oklab, var(--accent) 8%, transparent)' : 'transparent'} />
                    <text x={lx0 + 16} y={y + rowH / 2 + 1} textAnchor="end" className="num fill-fg-3 text-[11px]">
                      {rankOf.get(i)}
                    </text>
                    <text x={lx0 + 26} y={y + rowH / 2 + 1} className={cn('text-[12px]', on ? 'fill-fg font-semibold' : 'fill-fg font-medium')}>
                      {nm}
                    </text>
                    <text x={lx0 + listW} y={y + rowH / 2 + 1} textAnchor="end" className="num fill-fg text-[12px] font-semibold">
                      {format(v)}
                    </text>
                    <rect x={lx0 + 26} y={y + rowH / 2 + 5} width={listW - 26} height={2.5} rx={1.25} fill="color-mix(in oklab, var(--fg) 7%, transparent)" />
                    <rect x={lx0 + 26} y={y + rowH / 2 + 5} width={clamp(w0, 1.5, barW)} height={2.5} rx={1.25} fill={fillOf(v)} />
                  </g>
                )
              })}
            </g>
          )}
        </svg>
      )}

      {hs && (
        <Readout
          x={hs.c[0]}
          y={hs.c[1] + legendH}
          containerWidth={width}
          containerHeight={height}
          avoid={{ x0: hs.c[0] - 10, x1: hs.c[0] + 10, y0: hs.c[1] + legendH - 10, y1: hs.c[1] + legendH + 10 }}
          eyebrow={hv != null ? (mode === 'continuous' ? valueLabel : `${valueLabel} · class ${sc.bin(hv) + 1} of ${nb}`) : valueLabel}
          title={hs.region.name}
          headline={hv != null ? format(hv) : 'No data'}
          rows={
            hv != null
              ? [
                  { label: 'Rank', value: `${rankOf.get(hover!)} of ${order.length}`, color: fillOf(hv) },
                  { label: `vs ${averageLabel.toLowerCase()}`, value: `${signed(hv - avg, format)}${avg !== 0 ? ` (${signed(((hv - avg) / Math.abs(avg)) * 100, (x) => nums.fixed(x, 0))}%)` : ''}` },
                  ...(sc.diverging ? [{ label: `vs ${format(sc.midpoint)}`, value: hv >= sc.midpoint ? 'Above' : 'Below', muted: true }] : []),
                ]
              : []
          }
          foot={`${averageLabel} ${format(avg)} · ${hs.region.code}`}
          width={220}
        />
      )}
      {nav.pos && hs && (
        <div className="sr-only" aria-live="polite">
          {hv != null ? `${hs.region.name}: ${format(hv)}, rank ${rankOf.get(hover!)} of ${order.length}, ${signed(hv - avg, format)} vs ${averageLabel.toLowerCase()}` : `${hs.region.name}: no data`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'region', label: 'Region' },
          { key: 'code', label: 'Code' },
          { key: 'value', label: valueLabel, format: (v) => format(v as number) },
          { key: 'rank', label: 'Rank' },
          { key: 'vsAverage', label: `vs ${averageLabel.toLowerCase()}`, format: (v) => signed(v as number, format) },
        ]}
        rows={order.map((i) => ({ region: shapes[i].region.name, code: shapes[i].region.code, value: values.get(i)!, rank: rankOf.get(i)!, vsAverage: values.get(i)! - avg }))}
      />
    </div>
  )
}
