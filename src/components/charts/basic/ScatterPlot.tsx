import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, extent, formatter } from './core'
import { FOCUS_RING, clamp, crisp, exportLegend, onFill, placePointLabels, sampleEvenly, spacedTicks, tableColumns, textW, useChartHover, useLegend, valueFormat, xScale, yScale, type ChartUnit } from './util-a'

export interface ScatterPlotPoint {
  x: number
  y: number
  /** Name shown in the readout and on labelled outliers. */
  label?: string
  /** Id of the group (colour) this point belongs to. */
  group?: string
}

export interface ScatterPlotGroup {
  id: string
  label: string
  color?: string
}

/** Reference lines that split the plot, e.g. at the medians or at a target. */
export interface ScatterPlotReference {
  x?: number
  y?: number
  xLabel?: string
  yLabel?: string
}

export interface ScatterPlotProps {
  data: ScatterPlotPoint[]
  groups?: ScatterPlotGroup[]
  xLabel?: string
  yLabel?: string
  reference?: ScatterPlotReference
  /** Corner captions when both reference lines are set: top-left, top-right, bottom-left, bottom-right. */
  quadrants?: [string, string, string, string]
  /** How many of the most unusual points (furthest from the centre of the cloud) get a name. */
  labelOutliers?: number
  radius?: number
  legend?: boolean
  height?: number
  /** Unit of the y values. */
  unit?: ChartUnit
  /** Unit of the x values. */
  xUnit?: ChartUnit
  locale?: string
  currency?: string
  /** Overrides y value labels. */
  format?: (v: number) => string
  /** Overrides x value labels. */
  xFormat?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Most points drawn; larger inputs are thinned to an even sample. */
const MAX_POINTS = 3000

/** Flat rows for CSV export or a data table. */
export function scatterPlotToRows(data: ScatterPlotPoint[], xLabel = 'x', yLabel = 'y', groups?: ScatterPlotGroup[]): Record<string, unknown>[] {
  const named = data.some((d) => d.label)
  const grouped = data.some((d) => d.group)
  return data.map((d) => ({
    ...(named ? { label: d.label ?? '' } : {}),
    ...(grouped ? { group: groups?.find((g) => g.id === d.group)?.label ?? d.group ?? '' } : {}),
    [xLabel]: d.x,
    [yLabel]: d.y,
  }))
}

/**
 * Scatter plot of two measures, coloured by group, with no fitted line. The
 * nearest point to the pointer (or finger) is read out and tied to both axes,
 * optional reference lines split the plot into named quadrants, and the most
 * unusual points are labelled where a label fits without covering anything.
 * Data: `{ x, y, label?, group? }[]` plus optional `groups: { id, label }[]`.
 * Scale: draws up to 3,000 points; larger inputs are thinned to an even sample
 * (aggregate or use a density chart such as `HexbinDensity` beyond that).
 */
export function ScatterPlot({
  data,
  groups,
  xLabel,
  yLabel,
  reference,
  quadrants,
  labelOutliers = 4,
  radius = 4.5,
  legend = true,
  height = 360,
  unit = 'number',
  xUnit = 'number',
  locale,
  currency,
  format,
  xFormat,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Scatter plot',
}: ScatterPlotProps) {
  const [ref, { width, height: h }] = useMeasure()
  const f = formatter(locale, currency)
  const gs = useMemo(() => {
    const ids = groups ?? [...new Set(data.map((d) => d.group).filter((g): g is string => !!g))].map((id) => ({ id, label: id }))
    return ids.map((g, i) => ({ ...g, color: (g as ScatterPlotGroup).color ?? PALETTE[i % PALETTE.length] }))
  }, [groups, data])
  const lg = useLegend(gs.map((g) => g.id))
  const colorOf = (g?: string) => gs.find((k) => k.id === g)?.color ?? (gs.length ? 'var(--fg-3)' : 'var(--accent)')

  const pts = useMemo(() => {
    const clean = data.filter((d) => isFinite(d.x) && isFinite(d.y) && !(d.group && lg.hidden.has(d.group)))
    return sampleEvenly(clean, MAX_POINTS).sort((a, b) => a.x - b.x)
  }, [data, lg.hidden])
  const n = pts.length
  const hover = useChartHover(n)
  const empty = n === 0
  const xs = pts.map((d) => d.x)
  const ys = pts.map((d) => d.y)
  const vy = valueFormat(f, unit, ys, format)
  const vx = valueFormat(f, xUnit, xs, xFormat)

  /* ---- geometry ---- */
  const pad = (e: [number, number], extra?: number): [number, number] => {
    const lo = Math.min(e[0], extra ?? e[0])
    const hi = Math.max(e[1], extra ?? e[1])
    const s = hi - lo || Math.abs(hi) || 1
    /* padding never invents negative values for data that has none */
    return [lo >= 0 ? Math.max(0, lo - s * 0.05) : lo - s * 0.05, hi <= 0 ? Math.min(0, hi + s * 0.05) : hi + s * 0.05]
  }
  const padT = yLabel ? 26 : 12
  const padB = xLabel ? 46 : 28
  const y = yScale(pad(extent(ys), reference?.y), padT, Math.max(padT + 20, h - padB))
  const tickY = vy.axis(y.ticks)
  const left = Math.max(26, ...y.ticks.map((t) => textW(tickY(t), 11))) + 12
  const x = xScale(pad(extent(xs), reference?.x), left, Math.max(left + 20, width - 12), { ticks: Math.max(2, Math.min(8, Math.floor((width - left) / 90))) })
  const tickX = vx.axis(x.ticks)
  const [x0, x1] = x.range
  const [bottom, top] = y.range
  const marks = pts.map((d) => ({ x: x(d.x), y: y(d.y), r: radius }))

  /* ---- outlier labels ---- */
  const labelled = useMemo(() => {
    if (empty || labelOutliers <= 0 || width === 0) return new Map<number, { x: number; y: number; anchor: 'start' | 'middle' | 'end' }>()
    const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
    const sd = (a: number[], mu: number) => Math.sqrt(a.reduce((s, v) => s + (v - mu) ** 2, 0) / a.length) || 1
    const mx = mean(xs)
    const my = mean(ys)
    const sx = sd(xs, mx)
    const sy = sd(ys, my)
    const order = pts
      .map((d, i) => ({ i, z: Math.hypot((d.x - mx) / sx, (d.y - my) / sy) }))
      .filter((d) => pts[d.i].label)
      .sort((a, b) => b.z - a.z)
      .slice(0, labelOutliers)
      .map((d) => d.i)
    const captions =
      reference?.x != null && reference?.y != null && quadrants
        ? quadrants.map((q, k) => {
            const w = textW(q.toUpperCase(), 10.5, 600) * 1.08
            return { x: k % 2 === 0 ? x0 + 10 : x1 - 10 - w, y: k < 2 ? top + 5 : bottom - 22, w, h: 15 }
          })
        : []
    return placePointLabels(marks, pts.map((d) => d.label), order, { x: x0 + 2, y: top, w: x1 - x0 - 4, h: bottom - top - 2 }, 11, 500, captions)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts, width, h, labelOutliers, radius, reference?.x, reference?.y, quadrants?.join('|')])

  /* ---- hover: nearest point, with a generous reach for fingers ---- */
  let idx: number | null = null
  if (!empty && hover.point) {
    let best = 44 ** 2
    marks.forEach((m, i) => {
      const d2 = (m.x - hover.point!.x) ** 2 + (m.y - hover.point!.y) ** 2
      if (d2 < best) {
        best = d2
        idx = i
      }
    })
  } else if (!empty && hover.key) idx = hover.key.i
  const hp = idx != null ? pts[idx] : null
  const hm = idx != null ? marks[idx] : null

  const tableRows = useMemo(() => scatterPlotToRows(data, xLabel ?? 'x', yLabel ?? 'y', gs).slice(0, 500), [data, xLabel, yLabel, gs])
  const summary = empty ? emptyLabel : `${n} points${gs.length ? ` in ${gs.length} groups` : ''}. ${xLabel ?? 'x'} from ${vx.value(Math.min(...xs))} to ${vx.value(Math.max(...xs))}; ${yLabel ?? 'y'} from ${vy.value(Math.min(...ys))} to ${vy.value(Math.max(...ys))}.`
  const legendOn = legend && gs.length > 1
  const rx = reference?.x != null ? crisp(x(reference.x)) : null
  const ry = reference?.y != null ? crisp(y(reference.y)) : null

  const tag = (text: string, cxp: number, cyp: number, anchor: 'end' | 'middle', color: string) => {
    const w = textW(text, 11, 600) + 12
    const tx = anchor === 'end' ? cxp - w : clamp(cxp - w / 2, x0, x1 - w)
    return (
      <g pointerEvents="none">
        <rect x={tx} y={cyp - 9} width={w} height={18} rx={5} fill={color} />
        <text x={tx + w / 2} y={cyp + 4} textAnchor="middle" className="num text-[11px] font-semibold" fill={onFill(color)}>
          {text}
        </text>
      </g>
    )
  }

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height }}>
      {legendOn && (
        <ChartLegend className="mb-3" items={gs.map((g) => ({ id: g.id, label: g.label, color: g.color, mark: 'dot' }))} active={lg.active} hidden={lg.hidden} onHover={lg.setActive} onToggle={lg.toggle} />
      )}
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to step through points.`} className={cn('relative min-h-0 flex-1', FOCUS_RING)} {...hover.bind}>
        {width > 0 && h > 0 && (
          <svg width={width} height={h} overflow="visible" className="block">
            {legendOn && exportLegend(gs.map((g) => ({ label: g.label, color: g.color })))}
            {yLabel && (
              <text x={0} y={11} className="fill-fg-3 text-[11px]">
                {yLabel}
              </text>
            )}
            <AxisY scale={y} x0={x0} x1={x1} format={(t) => (hm && Math.abs(y(t) - hm.y) < 17 ? '' : tickY(t))} />
            <g aria-hidden>
              {x.ticks.map((t, k) => (
                <line key={t} x1={x(t)} x2={x(t)} y1={top} y2={bottom + 4} stroke="var(--border)" strokeDasharray={k === 0 ? undefined : '3 4'} />
              ))}
            </g>
            <AxisX labels={spacedTicks(x.ticks, x, tickX).filter((t) => !hp || Math.abs(x(t) - hm!.x) > (textW(vx.short(hp.x), 11, 600) + textW(tickX(t), 11)) / 2 + 12).map((t) => ({ x: x(t), text: tickX(t) }))} y={bottom + 19} />
            {xLabel && (
              <text x={x1} y={bottom + 38} textAnchor="end" className="fill-fg-3 text-[11px]">
                {xLabel}
              </text>
            )}

            {/* reference lines and quadrant captions */}
            {rx != null && <line x1={rx} x2={rx} y1={top} y2={bottom} stroke="var(--fg-3)" strokeDasharray="5 4" />}
            {ry != null && <line x1={x0} x2={x1} y1={ry} y2={ry} stroke="var(--fg-3)" strokeDasharray="5 4" />}
            {rx != null && reference?.xLabel && (
              <text x={rx + 6} y={top + 11} className="fill-fg-3 text-[10.5px] font-medium" stroke="var(--surface)" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">
                {reference.xLabel}
              </text>
            )}
            {ry != null && reference?.yLabel && (
              <text x={x1 - 6} y={ry - 6} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium" stroke="var(--surface)" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">
                {reference.yLabel}
              </text>
            )}
            {rx != null &&
              ry != null &&
              quadrants?.map((q, k) => {
                const leftSide = k % 2 === 0
                const topSide = k < 2
                return (
                  <text
                    key={k}
                    x={leftSide ? x0 + 10 : x1 - 10}
                    y={topSide ? top + (reference?.xLabel && !leftSide ? 16 : 16) : bottom - 10}
                    textAnchor={leftSide ? 'start' : 'end'}
                    className="fill-fg-4 text-[10.5px] font-semibold tracking-[0.06em] uppercase"
                  >
                    {q}
                  </text>
                )
              })}

            {/* points */}
            <g className="anim-fade">
              {pts.map((d, i) => {
                const c = colorOf(d.group)
                const dim = (lg.active != null && lg.active !== d.group) || (idx != null && idx !== i)
                return (
                  <circle
                    key={i}
                    cx={marks[i].x}
                    cy={marks[i].y}
                    r={radius}
                    fill={c}
                    fillOpacity={lg.active != null && lg.active !== d.group ? 0.12 : dim ? 0.4 : 0.78}
                    stroke="var(--surface)"
                    strokeWidth={1}
                    style={{ transition: 'fill-opacity 160ms' }}
                  />
                )
              })}
            </g>

            {/* outlier names */}
            <g className="anim-fade" style={{ animationDelay: '300ms' }}>
              {[...labelled].map(([i, l]) =>
                i < n && pts[i].label && !(lg.active != null && lg.active !== pts[i].group) ? (
                  <text key={i} x={l.x} y={l.y} textAnchor={l.anchor} className={cn('text-[11px] font-medium', idx === i ? 'fill-fg' : 'fill-fg-2')} stroke="var(--surface)" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
                    {pts[i].label}
                  </text>
                ) : null,
              )}
            </g>

            {hp && hm && (
              <g pointerEvents="none">
                <path d={`M${x0},${crisp(hm.y)}H${hm.x}M${crisp(hm.x)},${bottom}V${hm.y}`} fill="none" stroke="var(--fg-3)" strokeDasharray="2 3" />
                <circle cx={hm.x} cy={hm.y} r={radius + 5} fill={colorOf(hp.group)} fillOpacity={0.18} />
                <circle cx={hm.x} cy={hm.y} r={radius + 1.5} fill={colorOf(hp.group)} stroke="var(--surface)" strokeWidth={2} />
                {tag(vy.short(hp.y), x0 - 3, hm.y, 'end', 'var(--invert)')}
                {tag(vx.short(hp.x), hm.x, bottom + 15, 'middle', 'var(--invert)')}
              </g>
            )}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {hp && hm && (
          <ChartTooltip
            x={hm.x + radius}
            y={clamp(hm.y, 50, Math.max(50, h - 50))}
            containerWidth={width}
            title={hp.label ?? gs.find((g) => g.id === hp.group)?.label}
            rows={[
              { label: <span className="whitespace-nowrap">{xLabel ?? 'x'}</span>, value: vx.value(hp.x) },
              { label: <span className="whitespace-nowrap">{yLabel ?? 'y'}</span>, value: vy.value(hp.y) },
            ]}
            footer={
              hp.label && hp.group ? (
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full" style={{ background: colorOf(hp.group) }} />
                  {gs.find((g) => g.id === hp.group)?.label ?? hp.group}
                </span>
              ) : undefined
            }
          />
        )}
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows)} rows={tableRows} />
    </figure>
  )
}
