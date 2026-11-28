import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, extent, formatter } from './core'
import { FOCUS_RING, boxHitsCircle, boxesHit, clamp, crisp, dodge, exportLegend, ink, placePointLabels, sampleEvenly, spacedTicks, tableColumns, textW, tint, useChartHover, useLegend, valueFormat, xScale, yScale, type ChartUnit, type PlacedLabel } from './util-a'

export interface BubbleChartDatum {
  /** Stable key; falls back to the label. */
  id?: string
  label: string
  x: number
  y: number
  /** Drawn as the bubble's area, so twice the value is twice the ink. */
  size: number
  /** Id of the group (colour) this bubble belongs to. */
  group?: string
}

export interface BubbleChartGroup {
  id: string
  label: string
  color?: string
}

export interface BubbleChartProps {
  data: BubbleChartDatum[]
  groups?: BubbleChartGroup[]
  xLabel?: string
  yLabel?: string
  /** Name of the size measure, used in the size key and the readout. */
  sizeLabel?: string
  /** Radius of the largest bubble in px; chosen from the width when left out. */
  maxRadius?: number
  /** `auto` names every bubble that has room (largest first); `none` leaves names to the readout. */
  labels?: 'auto' | 'none'
  /** Nested-circle key explaining bubble size. */
  sizeLegend?: boolean
  legend?: boolean
  height?: number
  /** Unit of the y values. */
  unit?: ChartUnit
  xUnit?: ChartUnit
  sizeUnit?: ChartUnit
  locale?: string
  currency?: string
  /** Overrides y value labels. */
  format?: (v: number) => string
  xFormat?: (v: number) => string
  sizeFormat?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

const MAX_BUBBLES = 1500

/** Flat rows for CSV export or a data table. */
export function bubbleChartToRows(data: BubbleChartDatum[], xLabel = 'x', yLabel = 'y', sizeLabel = 'size', groups?: BubbleChartGroup[]): Record<string, unknown>[] {
  const grouped = data.some((d) => d.group)
  return data.map((d) => ({
    label: d.label,
    ...(grouped ? { group: groups?.find((g) => g.id === d.group)?.label ?? d.group ?? '' } : {}),
    [xLabel]: d.x,
    [yLabel]: d.y,
    [sizeLabel]: d.size,
  }))
}

/** A round number at or below v: 1, 2 or 5 times a power of ten. */
const roundDown = (v: number) => {
  if (!(v > 0)) return 0
  const mag = Math.pow(10, Math.floor(Math.log10(v)))
  const m = v / mag
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * mag
}

/**
 * Bubble chart: a scatter plot with a third measure drawn as bubble area and
 * an optional colour group. A nested-circle key explains the sizes, bubbles are
 * named inside or beside themselves wherever a name fits without covering
 * another mark, and the bubble under (or nearest to) the pointer is read out.
 * Small bubbles are drawn on top of large ones so none is hidden.
 * Data: `{ label, x, y, size, group?, id? }[]` plus optional `groups: { id, label }[]`.
 * Scale: draws up to 1,500 bubbles; larger inputs are thinned to an even sample.
 */
export function BubbleChart({
  data,
  groups,
  xLabel,
  yLabel,
  sizeLabel = 'Size',
  maxRadius,
  labels = 'auto',
  sizeLegend = true,
  legend = true,
  height = 380,
  unit = 'number',
  xUnit = 'number',
  sizeUnit = 'number',
  locale,
  currency,
  format,
  xFormat,
  sizeFormat,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Bubble chart',
}: BubbleChartProps) {
  const [ref, { width, height: h }] = useMeasure()
  const f = formatter(locale, currency)
  const gs = useMemo(() => {
    const ids = groups ?? [...new Set(data.map((d) => d.group).filter((g): g is string => !!g))].map((id) => ({ id, label: id }))
    return ids.map((g, i) => ({ ...g, color: (g as BubbleChartGroup).color ?? PALETTE[i % PALETTE.length] }))
  }, [groups, data])
  const lg = useLegend(gs.map((g) => g.id))
  const colorOf = (g?: string) => gs.find((k) => k.id === g)?.color ?? (gs.length ? 'var(--fg-3)' : 'var(--accent)')

  /* largest first, so small bubbles end up on top */
  const pts = useMemo(() => {
    const clean = data.filter((d) => isFinite(d.x) && isFinite(d.y) && d.size > 0 && isFinite(d.size) && !(d.group && lg.hidden.has(d.group)))
    return sampleEvenly(clean, MAX_BUBBLES).sort((a, b) => b.size - a.size)
  }, [data, lg.hidden])
  const n = pts.length
  const hover = useChartHover(n)
  const empty = n === 0
  const xs = pts.map((d) => d.x)
  const ys = pts.map((d) => d.y)
  /* the size scale stays put when a group is hidden, so bubbles keep their meaning */
  const maxSize = Math.max(1e-9, ...data.filter((d) => isFinite(d.size)).map((d) => d.size))
  const vy = valueFormat(f, unit, ys, format)
  const vx = valueFormat(f, xUnit, xs, xFormat)
  const vs = valueFormat(f, sizeUnit, data.map((d) => d.size), sizeFormat)

  /* ---- geometry ---- */
  const maxR = maxRadius ?? clamp(Math.min(width, h * 1.6) / 17, 14, 44)
  const rOf = (s: number) => Math.max(2.5, maxR * Math.sqrt(Math.max(0, s) / maxSize))
  const keyVals = [roundDown(maxSize), roundDown(maxSize / 4), roundDown(maxSize / 20)].filter((v, i, a) => v > 0 && a.indexOf(v) === i)
  const keyW = Math.ceil(maxR * 2 + 12 + Math.max(textW(sizeLabel, 10.5), ...keyVals.map((v) => textW(vs.short(v), 10.5))))
  const keyOn = sizeLegend && !empty && width >= 560
  const padT = yLabel ? 26 : 12
  const padB = xLabel ? 46 : 28
  const plotW = Math.max(60, width - 60 - (keyOn ? keyW + 22 : 12))
  const plotH = Math.max(40, h - padT - padB)
  /* widen the domains by the largest radius so no bubble spills over an axis */
  const pad = (e: [number, number], px: number): [number, number] => {
    const s = e[1] - e[0] || Math.abs(e[1]) || 1
    const k = (maxR * 0.9) / Math.max(40, px - maxR * 1.8)
    /* padding never invents negative values for data that has none */
    return [e[0] >= 0 ? Math.max(0, e[0] - s * k) : e[0] - s * k, e[1] + s * k]
  }
  const y = yScale(pad(extent(ys), plotH), padT, Math.max(padT + 20, h - padB))
  const tickY = vy.axis(y.ticks)
  const left = Math.max(26, ...y.ticks.map((t) => textW(tickY(t), 11))) + 12
  const x = xScale(pad(extent(xs), plotW), left, Math.max(left + 20, width - (keyOn ? keyW + 22 : 12)), { ticks: Math.max(2, Math.min(8, Math.floor(plotW / 90))) })
  const tickX = vx.axis(x.ticks)
  const [x0, x1] = x.range
  const [bottom, top] = y.range
  const marks = pts.map((d) => ({ x: x(d.x), y: y(d.y), r: rOf(d.size) }))

  /* ---- names: inside when they fit, otherwise the first free spot beside the bubble ---- */
  const names = useMemo(() => {
    const out = new Map<number, PlacedLabel & { inside?: boolean }>()
    if (labels === 'none' || empty || width === 0) return out
    const outside: number[] = []
    const inner: { x: number; y: number; w: number; h: number }[] = []
    marks.forEach((m, i) => {
      const w = textW(pts[i].label, 11, 600)
      const box = { x: m.x - w / 2, y: m.y - 7, w, h: 14 }
      /* a name sits inside its bubble when it fits and no smaller bubble or earlier name is in the way */
      const clear = !inner.some((b) => boxesHit(b, box, 2)) && !marks.some((o, k) => k > i && boxHitsCircle(box, o.x, o.y, o.r + 1))
      if (w <= m.r * 2 - 10 && clear) {
        inner.push(box)
        out.set(i, { x: m.x, y: m.y + 4, anchor: 'middle', inside: true })
      } else outside.push(i)
    })
    placePointLabels(marks, pts.map((d) => d.label), outside.slice(0, 60), { x: x0 + 2, y: top - 8, w: x1 - x0 - 4, h: bottom - top + 6 }, 11, 500, inner).forEach((v, k) => out.set(k, v))
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts, width, h, labels, maxR, keyOn])

  /* ---- hover: the smallest bubble under the pointer, else the nearest edge ---- */
  let idx: number | null = null
  if (!empty && hover.point) {
    let best = Infinity
    marks.forEach((m, i) => {
      const d = Math.hypot(m.x - hover.point!.x, m.y - hover.point!.y) - m.r
      const score = d <= 0 ? -1e6 + m.r : d
      if (score < best && d <= 28) {
        best = score
        idx = i
      }
    })
  } else if (!empty && hover.key) idx = hover.key.i
  const hp = idx != null ? pts[idx] : null
  const hm = idx != null ? marks[idx] : null

  const tableRows = useMemo(() => bubbleChartToRows(data, xLabel ?? 'x', yLabel ?? 'y', sizeLabel, gs).slice(0, 500), [data, xLabel, yLabel, sizeLabel, gs])
  const summary = empty ? emptyLabel : `${n} bubbles${gs.length ? ` in ${gs.length} groups` : ''}. Bubble area shows ${sizeLabel}; largest is ${pts[0].label} at ${vs.value(pts[0].size)}.`
  const legendOn = legend && gs.length > 1

  const tag = (text: string, cxp: number, cyp: number, anchor: 'end' | 'middle') => {
    const w = textW(text, 11, 600) + 12
    const tx = anchor === 'end' ? cxp - w : clamp(cxp - w / 2, x0, x1 - w)
    return (
      <g pointerEvents="none">
        <rect x={tx} y={cyp - 9} width={w} height={18} rx={5} fill="var(--invert)" />
        <text x={tx + w / 2} y={cyp + 4} textAnchor="middle" className="num text-[11px] font-semibold" fill="var(--invert-fg)">
          {text}
        </text>
      </g>
    )
  }
  const keyX = x1 + 22 + maxR
  const keyBase = bottom
  const keyLabelY = dodge(keyVals.map((v) => keyBase - rOf(v) * 2), 13, keyBase - maxR * 2 - 2, keyBase - 2)

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height }}>
      {legendOn && (
        <ChartLegend className="mb-3" items={gs.map((g) => ({ id: g.id, label: g.label, color: g.color, mark: 'dot' }))} active={lg.active} hidden={lg.hidden} onHover={lg.setActive} onToggle={lg.toggle} />
      )}
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to step through bubbles, largest first.`} className={cn('relative min-h-0 flex-1', FOCUS_RING)} {...hover.bind}>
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

            {/* bubbles */}
            {pts.map((d, i) => {
              const c = colorOf(d.group)
              const m = marks[i]
              const off = lg.active != null && lg.active !== d.group
              const on = idx === i
              return (
                <g key={d.id ?? d.label} className="anim-fade" style={{ animationDelay: `${Math.min(i, 30) * 18}ms` }}>
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r={m.r}
                    fill={tint(c, on ? 46 : 26)}
                    stroke={c}
                    strokeWidth={on ? 2 : 1.25}
                    style={{ opacity: off ? 0.18 : idx != null && !on ? 0.55 : 1, transition: 'opacity 160ms, fill 160ms, cx 320ms, cy 320ms, r 320ms' }}
                  />
                </g>
              )
            })}
            <g className="anim-fade" style={{ animationDelay: '380ms' }} pointerEvents="none">
              {[...names].map(([i, l]) => {
                if (i >= n) return null
                const d = pts[i]
                const off = lg.active != null && lg.active !== d.group
                return (
                  <text
                    key={d.id ?? d.label}
                    x={l.x}
                    y={l.y}
                    textAnchor={l.anchor}
                    className={cn('text-[11px]', l.inside ? 'font-semibold' : 'font-medium')}
                    fill={l.inside ? ink(colorOf(d.group), 62) : idx === i ? 'var(--fg)' : 'var(--fg-2)'}
                    stroke={l.inside ? undefined : 'var(--surface)'}
                    strokeWidth={l.inside ? undefined : 3}
                    paintOrder="stroke"
                    strokeLinejoin="round"
                    opacity={off ? 0.25 : 1}
                  >
                    {d.label}
                  </text>
                )
              })}
            </g>

            {/* size key: nested circles sharing a baseline */}
            {keyOn && (
              <g aria-hidden>
                <text x={keyX - rOf(keyVals[0] ?? 0)} y={keyBase - rOf(keyVals[0] ?? 0) * 2 - 12} className="fill-fg-3 text-[10.5px]">
                  {sizeLabel}
                </text>
                {keyVals.map((v, k) => {
                  const r = rOf(v)
                  const ty = keyBase - r * 2
                  const ly = keyLabelY[k]
                  return (
                    <g key={v}>
                      <circle cx={keyX} cy={keyBase - r} r={r} fill="none" stroke="var(--fg-3)" />
                      <path d={`M${keyX},${ty}L${keyX + maxR - 2},${ly}H${keyX + maxR + 6}`} fill="none" stroke="var(--fg-4)" />
                      <text x={keyX + maxR + 10} y={ly + 3.5} className="num fill-fg-3 text-[10.5px]">
                        {vs.short(v)}
                      </text>
                    </g>
                  )
                })}
              </g>
            )}

            {hp && hm && (
              <g pointerEvents="none">
                <path d={`M${x0},${crisp(hm.y)}H${hm.x - hm.r}M${crisp(hm.x)},${bottom}V${hm.y + hm.r}`} fill="none" stroke="var(--fg-3)" strokeDasharray="2 3" />
                {tag(vy.short(hp.y), x0 - 3, hm.y, 'end')}
                {tag(vx.short(hp.x), hm.x, bottom + 15, 'middle')}
              </g>
            )}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {hp && hm && (
          <ChartTooltip
            x={hm.x + hm.r - 4}
            y={clamp(hm.y, 62, Math.max(62, h - 62))}
            containerWidth={width}
            title={hp.label}
            rows={[
              { label: <span className="whitespace-nowrap">{xLabel ?? 'x'}</span>, value: vx.value(hp.x), strong: false },
              { label: <span className="whitespace-nowrap">{yLabel ?? 'y'}</span>, value: vy.value(hp.y), strong: false },
              { label: sizeLabel, value: vs.value(hp.size), color: colorOf(hp.group) },
            ]}
            footer={hp.group ? (gs.find((g) => g.id === hp.group)?.label ?? hp.group) : undefined}
          />
        )}
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows)} rows={tableRows} />
    </figure>
  )
}

