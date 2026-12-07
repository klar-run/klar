import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { Readout } from './Readout'
import { markHover, ringCircle, useChartNav } from './interaction'
import { biNumbers, clamp, niceTicks, ramp, signed, textW, trimTick } from './util'
import { applyFit, projectPoint, regionResolver, type GeoProjection, type Position } from './geo/geo'
import { mapRegions, useFittedRegions, useGeoMap, type GeoExtent, type MapSource } from './geo/maps'

export interface SymbolDatum {
  /** Region key (id, code or name) to place the symbol at the region’s centroid… */
  id?: string | number
  /** …or an explicit position in degrees (wins over `id`). */
  lon?: number
  lat?: number
  /** Display name (default: the region’s name). */
  label?: string
  /** Sized measure; the circle’s area is proportional to it. */
  value: number
  /** Optional second measure for the colour. */
  color?: number
  /** Optional category key for the colour (see `categories`). */
  category?: string
  /** Optional context shown in the readout, e.g. the country of a city. */
  note?: string
}

export interface SymbolCategory {
  key: string
  label: string
  color: string
}

/**
 * Round values for a nested-circle size legend: the largest “nice” value at or below the
 * maximum (1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 × 10ᵏ), then nice values near ¼ and ¹⁄₁₆ of it,
 * whose circles have about ½ and ¼ of the largest radius.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function sizeLegendValues(max: number): number[] {
  if (!(max > 0) || !isFinite(max)) return []
  const nice = (v: number) => {
    const e = Math.pow(10, Math.floor(Math.log10(v)))
    const f = v / e
    const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    let best = 1
    for (const s of steps) if (s <= f + 1e-9) best = s
    return +(best * e).toPrecision(6)
  }
  const top = nice(max)
  const out = [top, nice(top / 4), nice(top / 16)]
  return out.filter((v, i) => v > 0 && out.indexOf(v) === i)
}

/** Area-true radius: r = rMax · √(|v| / max). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export const symbolRadius = (v: number, max: number, rMax: number) => (max > 0 && isFinite(v) ? Math.sqrt(Math.abs(v) / max) * rMax : 0)

/** Flat rows for CSV export: one per symbol, largest first, with its share of the total and rank. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function symbolMapToRows(data: SymbolDatum[], { map = 'world' }: { map?: MapSource } = {}) {
  const resolve = regionResolver(mapRegions(map, { antarctica: true }))
  const total = data.reduce((s, d) => s + (isFinite(d.value) ? Math.max(0, d.value) : 0), 0)
  return [...data]
    .sort((a, b) => b.value - a.value)
    .map((d, k) => {
      const r = d.id != null ? resolve(d.id) : undefined
      return {
        label: d.label ?? r?.name ?? String(d.id ?? ''),
        region: r?.name ?? d.note ?? '',
        lon: d.lon ?? null,
        lat: d.lat ?? null,
        value: d.value,
        share: total > 0 ? Math.max(0, d.value) / total : 0,
        rank: k + 1,
        color: d.color ?? null,
        category: d.category ?? '',
      }
    })
}

const PALETTE = ['var(--accent)', 'var(--teal)', 'var(--violet)', 'var(--pink)', 'var(--orange)', 'var(--sky)']

interface Placed {
  k: number
  x: number
  y: number
  r: number
  d: SymbolDatum
  name: string
  c: string
}

/**
 * Proportional symbol map: a circle per place, its area proportional to the value, over a
 * muted base map (world on Equal Earth, US states on Albers USA, your own regions, or a
 * zoomed lon/lat extent on a fitted equal-area conic). Symbols sit at explicit lon/lat
 * points (cities, sites) or at the area-weighted centroid of a region; they can be
 * coloured by a second measure (sequential, or diverging around `colorMidpoint`) or by
 * category. The largest are drawn first so small ones stay visible, the biggest few are
 * labelled, and a nested-circle legend gives the scale.
 *
 * Data: `data` rows `{ value, lon, lat }` or `{ value, id }` (region id, code or name),
 * with optional `label`, `color` (number) or `category`.
 *
 * Interaction: hover or tap a circle for its value, share and rank; Tab to the map, then
 * ←/→ step through the symbols from largest to smallest, Home/End jump, Esc clears.
 * Comfortable with 5–300 symbols.
 */
export function SymbolMap({
  data,
  map = 'world',
  extent,
  projection,
  antarctica = false,
  categories,
  colorMidpoint,
  color = 'var(--accent)',
  lowColor = 'var(--orange)',
  highColor = 'var(--blue)',
  sizeLabel = 'Value',
  colorLabel = 'Colour',
  maxRadius,
  labels = 6,
  topN = 0,
  height: heightIn,
  format: formatIn,
  colorFormat: colorFormatIn,
  legend = true,
  locale,
  className,
  ariaLabel,
}: {
  data: SymbolDatum[]
  /** Base map: `'world'` (default), `'us-states'` or your own regions as a FeatureCollection (keep it stable: module constant or memoised). */
  map?: MapSource
  /** Zoom to a lon/lat box [[west, south], [east, north]], e.g. [[-12, 35], [33, 71]] for Europe. */
  extent?: GeoExtent
  /** Override the projection (see `equalEarth`, `albers`, `albersUsa`). */
  projection?: GeoProjection
  antarctica?: boolean
  /** Colour by `category` with these keys, labels and colours. */
  categories?: SymbolCategory[]
  /** Colour by `color` diverging around this value (else sequential). */
  colorMidpoint?: number
  /** Symbol colour without a colour measure; sequential hue with one. */
  color?: string
  lowColor?: string
  highColor?: string
  /** Name of the sized measure, e.g. “Revenue”. */
  sizeLabel?: string
  /** Name of the colour measure, e.g. “Growth”. */
  colorLabel?: string
  /** Radius of the largest symbol in px (default about 7% of the map’s shorter side, 12–44). */
  maxRadius?: number
  /** Label this many of the largest symbols (default 6). */
  labels?: number
  /** Show a ranked list of the N largest beside the map (from 700 px wide). */
  topN?: number
  /** Default: the map’s aspect ratio plus the legend, 260–760 px. */
  height?: number
  /** Sized values (default compact). */
  format?: (v: number) => string
  /** Colour values (default grouped, one decimal). */
  colorFormat?: (v: number) => string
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
  const format = formatIn ?? nums.short
  const cf = colorFormatIn ?? ((v: number) => nums.group(v, 1))
  const layout = useGeoMap(map, { extent, projection, antarctica })

  const max = Math.max(0, ...data.map((d) => (isFinite(d.value) ? Math.abs(d.value) : 0)))
  const legendVals = sizeLegendValues(max)
  const listOn = topN > 0 && width >= 700
  const listW = listOn ? clamp(width * 0.24, 190, 240) : 0
  const gap = listOn ? 28 : 0
  const mapW = Math.max(0, width - listW - gap)
  const autoMapH = Math.round(mapW / layout.aspect)
  const rMax0 = maxRadius ?? clamp(Math.min(mapW, autoMapH) * 0.07, 12, 44)
  const sizeLegendH = legendVals.length ? 2 * symbolRadius(legendVals[0], max, rMax0) + 10 : 0
  const legendH = legend ? Math.max(40, sizeLegendH + 8) : 0
  const height = heightIn ?? clamp(autoMapH + legendH + 8, 260, 760)
  const mapH = Math.max(40, height - legendH)
  // with a fixed height the map may come out smaller than its width suggests
  const rMax = maxRadius ?? Math.min(rMax0, clamp(Math.min(mapW, mapH) * 0.07, 10, 44))
  const { fit, shapes } = useFittedRegions(layout, mapW, mapH, 6)

  const byCat = new Map((categories ?? []).map((c) => [c.key, c]))
  const colorVals = data.map((d) => d.color).filter((v): v is number => v != null && isFinite(v))
  const useMeasureColour = !categories?.length && colorVals.length > 0
  const cMin = colorVals.length ? Math.min(...colorVals) : 0
  const cMax = colorVals.length ? Math.max(...colorVals) : 1
  const diverging = colorMidpoint != null && isFinite(colorMidpoint)
  const cm = diverging ? Math.max(Math.abs(cMax - colorMidpoint!), Math.abs(colorMidpoint! - cMin)) || 1 : 1
  const colourOf = (d: SymbolDatum, k: number) => {
    if (categories?.length) return byCat.get(d.category ?? '')?.color ?? PALETTE[k % PALETTE.length]
    if (!useMeasureColour || d.color == null || !isFinite(d.color)) return color
    if (diverging) {
      const t = clamp((d.color - colorMidpoint!) / cm, -1, 1)
      return ramp(t < 0 ? lowColor : highColor, Math.abs(t), 30)
    }
    return ramp(color, cMax > cMin ? (d.color - cMin) / (cMax - cMin) : 1, 25)
  }

  // positions: explicit points win; else the region's centroid
  const placed: Placed[] = useMemo(() => {
    const out: Placed[] = []
    data.forEach((d, k) => {
      let p: Position | null = null
      let name = d.label ?? ''
      if (d.lon != null && d.lat != null) {
        const q = projectPoint(layout.proj, d.lon, d.lat)
        if (q) p = applyFit(fit, q)
      } else if (d.id != null) {
        const r = layout.resolve(d.id)
        const i = r ? layout.index.get(r.id) : undefined
        if (i != null) {
          p = shapes[i].c
          if (!name) name = shapes[i].region.name
        }
      }
      if (!p || !isFinite(p[0]) || !isFinite(p[1])) return
      out.push({ k, x: p[0], y: p[1], r: symbolRadius(d.value, max, rMax), d, name: name || String(d.id ?? ''), c: '' })
    })
    return out
    // colours are applied below; positions depend on geometry only
  }, [data, layout, fit, shapes, max, rMax])
  const syms = placed.map((p) => ({ ...p, c: colourOf(p.d, p.k) }))
  const order = syms.map((_, i) => i).sort((a, b) => syms[b].d.value - syms[a].d.value || a - b)
  const total = data.reduce((s, d) => s + (isFinite(d.value) ? Math.max(0, d.value) : 0), 0)
  const rankOf = new Map(order.map((i, k) => [i, k + 1]))

  // region fill: stronger where a symbol sits on it
  const hosts = useMemo(() => {
    const s = new Set<number>()
    for (const d of data) {
      if (d.id == null || (d.lon != null && d.lat != null)) continue
      const r = layout.resolve(d.id)
      const i = r ? layout.index.get(r.id) : undefined
      if (i != null) s.add(i)
    }
    return s
  }, [data, layout])

  // labels for the largest symbols: greedy, never over another label, as little over other circles as possible
  const labelled: { i: number; x: number; y: number; anchor: 'start' | 'end' | 'middle' }[] = []
  {
    type Box = [number, number, number, number]
    const boxes: Box[] = []
    const over = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
    const circles = syms.map((s): Box => [s.x - s.r * 0.85, s.y - s.r * 0.85, s.x + s.r * 0.85, s.y + s.r * 0.85])
    for (const i of order.slice(0, Math.max(0, labels))) {
      const s = syms[i]
      if (s.r <= 0) continue
      const w = textW(s.name, 11, 600)
      const g = s.r + 4
      const cands: [number, number, 'start' | 'end' | 'middle'][] = [
        [s.x + g, s.y + 4, 'start'],
        [s.x - g, s.y + 4, 'end'],
        [s.x, s.y - g - 2, 'middle'],
        [s.x, s.y + g + 10, 'middle'],
        [s.x + g * 0.72, s.y - g * 0.72, 'start'],
        [s.x - g * 0.72, s.y - g * 0.72, 'end'],
        [s.x + g * 0.72, s.y + g * 0.72 + 8, 'start'],
        [s.x - g * 0.72, s.y + g * 0.72 + 8, 'end'],
      ]
      let best: { x: number; y: number; anchor: 'start' | 'end' | 'middle'; b: Box } | null = null
      let bestScore = Infinity
      for (const [x, y, anchor] of cands) {
        const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2
        const b: Box = [x0, y - 10, x0 + w, y + 3]
        if (b[0] < 2 || b[2] > mapW - 2 || b[1] < 2 || b[3] > mapH - 2) continue
        if (boxes.some((o) => over(b, o) > 0)) continue
        let score = 0
        circles.forEach((c, k) => {
          if (k !== i) score += over(b, c)
        })
        if (score < bestScore) {
          bestScore = score
          best = { x, y, anchor, b }
          if (score === 0) break
        }
      }
      if (best && bestScore <= w * 13 * 0.35) {
        boxes.push(best.b)
        labelled.push({ i, x: best.x, y: best.y, anchor: best.anchor })
      }
    }
  }

  const nav = useChartNav({
    count: order.length,
    onMove: (p) => setHover(order[p.i]),
    onClear: () => setHover(null),
    start: hover != null ? { i: order.indexOf(hover), j: 0 } : null,
  })
  const hs = hover != null ? syms[hover] : null
  const label = ariaLabel ?? `Proportional symbol map of ${sizeLabel} at ${syms.length} places${useMeasureColour ? `, coloured by ${colorLabel}` : ''}`

  /* ranked list geometry */
  const lx0 = mapW + gap
  const listN = listOn ? Math.min(topN, order.length, Math.max(0, Math.floor((height - 30) / 22))) : 0
  const rowH = listN ? clamp((height - 30) / listN, 22, 30) : 0
  const listMax = listN ? Math.max(0, syms[order[0]].d.value) : 0

  /* legend geometry */
  const lr = legendVals.map((v) => symbolRadius(v, max, rMax))
  const lcx = (lr[0] ?? 0) + 2
  const lBase = mapH + legendH - 4
  const sizeLegendW = lr.length ? lr[0] * 2 + 12 + Math.max(...legendVals.map((v) => textW(format(v), 10.5))) + 4 : 0
  const colX = sizeLegendW + 32
  const gradW = clamp(mapW - colX - 8, 80, 220)
  const ticks = useMeasureColour ? niceTicks(diverging ? colorMidpoint! - cm : cMin, diverging ? colorMidpoint! + cm : cMax, 4) : []
  const GX = (v: number) => {
    const a = diverging ? colorMidpoint! - cm : cMin
    const b = diverging ? colorMidpoint! + cm : cMax
    return b > a ? colX + clamp((v - a) / (b - a), 0, 1) * gradW : colX + gradW / 2
  }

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
        if (e.target === e.currentTarget || (e.target as Element).tagName === 'svg' || (e.target as Element).tagName === 'path') setHover(null)
      }}
    >
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={0} y={0} width={mapW} height={mapH} />
            </clipPath>
            {useMeasureColour && (
              <linearGradient id={`${uid}-g`} x1={0} x2={1} y1={0} y2={0}>
                {Array.from({ length: 11 }, (_, k) => {
                  const a = diverging ? colorMidpoint! - cm : cMin
                  const b = diverging ? colorMidpoint! + cm : cMax
                  return <stop key={k} offset={`${k * 10}%`} stopColor={colourOf({ value: 1, color: a + ((b - a) * k) / 10 }, 0)} />
                })}
              </linearGradient>
            )}
          </defs>

          {/* base map */}
          <g clipPath={`url(#${uid}-clip)`}>
            {shapes.map((s) =>
              s.d ? (
                <path
                  key={s.region.id}
                  d={s.d}
                  fill={hosts.has(s.i) ? 'color-mix(in oklab, var(--fg) 9%, var(--surface-2))' : 'color-mix(in oklab, var(--fg) 5%, var(--surface-2))'}
                  stroke="var(--surface)"
                  strokeWidth={0.6}
                  strokeLinejoin="round"
                  fillRule="evenodd"
                />
              ) : null,
            )}

            {/* symbols, largest first so the small ones stay on top */}
            {[...order].map((i) => {
              const s = syms[i]
              if (s.r <= 0) return null
              const on = hover === i
              const dim = hover != null && !on
              return (
                <circle
                  key={s.k}
                  cx={s.x}
                  cy={s.y}
                  r={Math.max(1.5, s.r)}
                  fill={`color-mix(in oklab, ${s.c} ${on ? 92 : 74}%, transparent)`}
                  stroke={on ? 'var(--fg)' : 'var(--surface)'}
                  strokeWidth={on ? 1.75 : 1}
                  opacity={dim ? 0.45 : 1}
                  className="anim-fade"
                  style={{ transition: 'opacity .15s', animationDelay: `${Math.min(order.indexOf(i), 40) * 12}ms` }}
                  {...markHover(setHover, i)}
                />
              )
            })}
            {labelled.map((l) => {
              const on = hover === l.i
              return (
                <text
                  key={`l${l.i}`}
                  x={l.x}
                  y={l.y}
                  textAnchor={l.anchor}
                  className={cn('text-[11px]', on ? 'fill-fg font-semibold' : 'fill-fg-2 font-semibold')}
                  stroke="var(--surface)"
                  strokeWidth={3}
                  paintOrder="stroke"
                  opacity={hover != null && !on ? 0.4 : 1}
                  pointerEvents="none"
                >
                  {syms[l.i].name}
                </text>
              )
            })}
            {nav.pos && hs && <circle {...ringCircle(hs.x, hs.y, Math.max(1.5, hs.r))} />}
          </g>

          {/* ranked list */}
          {listN > 0 && (
            <g>
              <text x={lx0} y={11} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                {`Top ${listN} · ${sizeLabel}`}
              </text>
              {order.slice(0, listN).map((i, k) => {
                const s = syms[i]
                const y = 30 + k * rowH
                const on = hover === i
                let nm = s.name
                while (nm.length > 3 && textW(nm, 12, on ? 600 : 500) > listW - 26 - 64) nm = nm.slice(0, -2)
                if (nm !== s.name) nm = nm.replace(/\s+$/, '') + '…'
                const bw = listMax > 0 ? (Math.max(0, s.d.value) / listMax) * (listW - 26) : 0
                return (
                  <g key={s.k} {...markHover(setHover, i)}>
                    <rect x={lx0 - 6} y={y} width={listW + 12} height={rowH - 2} rx={6} fill={on ? 'color-mix(in oklab, var(--accent) 8%, transparent)' : 'transparent'} />
                    <text x={lx0 + 16} y={y + rowH / 2 + 1} textAnchor="end" className="num fill-fg-3 text-[11px]">
                      {k + 1}
                    </text>
                    <text x={lx0 + 26} y={y + rowH / 2 + 1} className={cn('text-[12px]', on ? 'fill-fg font-semibold' : 'fill-fg font-medium')}>
                      {nm}
                    </text>
                    <text x={lx0 + listW} y={y + rowH / 2 + 1} textAnchor="end" className="num fill-fg text-[12px] font-semibold">
                      {format(s.d.value)}
                    </text>
                    <rect x={lx0 + 26} y={y + rowH / 2 + 5} width={listW - 26} height={2.5} rx={1.25} fill="color-mix(in oklab, var(--fg) 7%, transparent)" />
                    <rect x={lx0 + 26} y={y + rowH / 2 + 5} width={clamp(bw, 1.5, listW - 26)} height={2.5} rx={1.25} fill={s.c} />
                  </g>
                )
              })}
            </g>
          )}

          {/* legend: nested circles, then the colour key */}
          {legend && (
            <g>
              {lr.map((r, k) => (
                <g key={k}>
                  <circle cx={lcx} cy={lBase - r} r={r} fill="none" stroke="var(--fg-3)" strokeWidth={1} />
                  <line x1={lcx} x2={lcx + lr[0] + 8} y1={lBase - 2 * r} y2={lBase - 2 * r} stroke="var(--fg-4)" strokeDasharray="2 2" />
                  <text x={lcx + lr[0] + 11} y={lBase - 2 * r + 3.5} className="num fill-fg-3 text-[10.5px]">
                    {trimTick(format(legendVals[k]))}
                  </text>
                </g>
              ))}
              {lr.length > 0 && (
                <text x={0} y={lBase - 2 * lr[0] - 8} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                  {`Area = ${sizeLabel}`}
                </text>
              )}
              {categories?.length ? (
                <g transform={`translate(${colX} ${lBase - 10})`}>
                  {(() => {
                    let x = 0
                    return categories.map((c) => {
                      const x0 = x
                      x += 18 + textW(c.label, 11.5) + 14
                      return (
                        <g key={c.key} transform={`translate(${x0} 0)`}>
                          <circle cx={5} cy={0} r={5} fill={`color-mix(in oklab, ${c.color} 74%, transparent)`} />
                          <text x={15} y={4} className="fill-fg-2 text-[11.5px]">
                            {c.label}
                          </text>
                        </g>
                      )
                    })
                  })()}
                </g>
              ) : useMeasureColour ? (
                <g>
                  <text x={colX} y={lBase - 30} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                    {diverging ? `${colorLabel} · around ${cf(colorMidpoint!)}` : colorLabel}
                  </text>
                  <rect x={colX} y={lBase - 22} width={gradW} height={7} rx={2} fill={`url(#${uid}-g)`} />
                  {ticks.map((t) => (
                    <text key={t} x={GX(t)} y={lBase - 2} textAnchor="middle" className={cn('num text-[10.5px]', diverging && Math.abs(t - colorMidpoint!) < 1e-9 ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                      {trimTick(cf(t))}
                    </text>
                  ))}
                  {hs?.d.color != null && <path d={`M${GX(hs.d.color)},${lBase - 15}l-4.5,6h9z`} fill="var(--fg)" />}
                </g>
              ) : null}
            </g>
          )}
        </svg>
      )}

      {hs && (
        <Readout
          x={hs.x}
          y={hs.y}
          containerWidth={width}
          containerHeight={height}
          avoid={{ x0: hs.x - Math.max(6, hs.r) - 2, x1: hs.x + Math.max(6, hs.r) + 2, y0: hs.y - Math.max(6, hs.r) - 2, y1: hs.y + Math.max(6, hs.r) + 2 }}
          eyebrow={[byCat.get(hs.d.category ?? '')?.label, hs.d.note].filter(Boolean).join(' · ') || sizeLabel}
          title={hs.name}
          headline={format(hs.d.value)}
          rows={[
            { label: 'Share of total', value: total > 0 ? `${nums.fixed((Math.max(0, hs.d.value) / total) * 100, 1)}%` : '–', color: hs.c },
            { label: 'Rank', value: `${rankOf.get(hover!)} of ${syms.length}` },
            ...(hs.d.color != null && isFinite(hs.d.color) ? [{ label: colorLabel, value: diverging ? `${cf(hs.d.color)} (${signed(hs.d.color - colorMidpoint!, cf)})` : cf(hs.d.color) }] : []),
          ]}
          width={212}
        />
      )}
      {nav.pos && hs && (
        <div className="sr-only" aria-live="polite">
          {`${hs.name}: ${sizeLabel} ${format(hs.d.value)}, rank ${rankOf.get(hover!)} of ${syms.length}${hs.d.color != null ? `, ${colorLabel} ${cf(hs.d.color)}` : ''}`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'label', label: 'Place' },
          { key: 'region', label: 'Region' },
          { key: 'value', label: sizeLabel, format: (v) => format(v as number) },
          { key: 'share', label: 'Share', format: (v) => `${nums.fixed((v as number) * 100, 1)}%` },
          ...(colorVals.length ? [{ key: 'color', label: colorLabel, format: (v: unknown) => (v == null ? '–' : cf(v as number)) }] : []),
          ...(categories?.length ? [{ key: 'category', label: 'Category', format: (v: unknown) => byCat.get(v as string)?.label ?? String(v) }] : []),
        ]}
        rows={symbolMapToRows(data, { map })}
      />
    </div>
  )
}
