import { useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, ringCircle, useChartNav } from './interaction'
import { biNumbers, clamp, niceDomain, niceTicks, signed, textW, trimTick } from './util'

export interface QuadrantItem {
  id: string
  label: string
  x: number
  y: number
  /** Third variable: bubble area (e.g. revenue). */
  size?: number
  /** Category key (see `categories`) for the colour. */
  category?: string
  /** Position one period earlier: drawn as a trail arrow into the bubble. */
  prior?: { x: number; y: number }
}

export interface QuadrantCategory {
  key: string
  label: string
  color: string
}

export type QuadrantTone = 'good' | 'bad' | 'watch' | 'neutral'
export interface QuadrantZone {
  label: string
  tone?: QuadrantTone
  /** One line under the label, e.g. "invest to hold". */
  hint?: string
}
/** Zones by data side: `hiHi` = high x and high y (wherever the axes put it on screen). */
export interface QuadrantZones {
  hiHi: QuadrantZone
  loHi: QuadrantZone
  hiLo: QuadrantZone
  loLo: QuadrantZone
}

/** BCG growth-share matrix (x = relative market share, y = market growth). */
// oxlint-disable-next-line react/only-export-components -- preset exported with its chart (public API)
export const bcgLabels: QuadrantZones = {
  hiHi: { label: 'Stars', tone: 'good', hint: 'invest to hold share' },
  loHi: { label: 'Question marks', tone: 'watch', hint: 'build or divest' },
  hiLo: { label: 'Cash cows', tone: 'neutral', hint: 'harvest cash' },
  loLo: { label: 'Dogs', tone: 'bad', hint: 'reposition or exit' },
}

/** Effort–impact prioritisation (x = effort, y = impact). */
// oxlint-disable-next-line react/only-export-components -- preset exported with its chart (public API)
export const effortImpact: QuadrantZones = {
  loHi: { label: 'Quick wins', tone: 'good', hint: 'do first' },
  hiHi: { label: 'Major projects', tone: 'neutral', hint: 'plan and staff' },
  loLo: { label: 'Fill-ins', tone: 'neutral', hint: 'when there is slack' },
  hiLo: { label: 'Thankless tasks', tone: 'bad', hint: 'avoid' },
}

export type QuadrantThreshold = 'median' | 'mean' | number

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0
}

/**
 * The split value for one axis: the median, the mean (geometric mean on a log axis)
 * or a given number.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function quadrantThreshold(values: number[], t: QuadrantThreshold, log = false): number {
  if (typeof t === 'number') return t
  const v = log ? values.filter((x) => x > 0).map(Math.log) : values
  const c = t === 'median' ? median(v) : v.reduce((a, b) => a + b, 0) / (v.length || 1)
  return log ? Math.exp(c) : c
}

/** The zone key of a point: ties (exactly on the threshold) count as high. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export const quadrantOf = (x: number, y: number, tx: number, ty: number): keyof QuadrantZones =>
  `${x >= tx ? 'hi' : 'lo'}${y >= ty ? 'Hi' : 'Lo'}` as keyof QuadrantZones

/** Flat rows for CSV export: one per item with its zone, prior position and size share. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function quadrantMatrixToRows(
  data: QuadrantItem[],
  { xThreshold = 'median', yThreshold = 'median', xLog = false, zones = bcgLabels }: { xThreshold?: QuadrantThreshold; yThreshold?: QuadrantThreshold; xLog?: boolean; zones?: QuadrantZones } = {},
) {
  const tx = quadrantThreshold(data.map((d) => d.x), xThreshold, xLog)
  const ty = quadrantThreshold(data.map((d) => d.y), yThreshold)
  const total = data.reduce((s, d) => s + (d.size ?? 0), 0) || 1
  return data.map((d) => ({
    label: d.label,
    category: d.category ?? '',
    x: d.x,
    y: d.y,
    size: d.size ?? null,
    sizeShare: d.size != null ? d.size / total : null,
    zone: zones[quadrantOf(d.x, d.y, tx, ty)].label,
    priorX: d.prior?.x ?? null,
    priorY: d.prior?.y ?? null,
  }))
}

type Box = { x0: number; y0: number; x1: number; y1: number }
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
const circleBox = (cx: number, cy: number, r: number): Box => ({ x0: cx - r * 0.86, y0: cy - r * 0.86, x1: cx + r * 0.86, y1: cy + r * 0.86 })

const TONE: Record<QuadrantTone, string> = { good: 'var(--green)', bad: 'var(--red)', watch: 'var(--amber)', neutral: 'var(--fg)' }
const PALETTE = ['var(--accent)', 'var(--blue)', 'var(--teal)', 'var(--violet)', 'var(--pink)', 'var(--sky)']

/** A padded domain never dips below zero for data that does not. */
const floor0 = (d: [number, number], v: number[]): [number, number] => (d[0] < 0 && Math.min(...v) >= 0 ? [0, d[1]] : d)

/** Log-axis ticks: 1-2-5 per decade inside [lo, hi]. */
function logTicks(lo: number, hi: number) {
  const out: number[] = []
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++)
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push(+v.toPrecision(6))
    }
  return out
}

/**
 * Quadrant matrix: items on two axes split into four labelled zones at a threshold per
 * axis (median, mean or a given value), bubbles sized by a third variable and coloured
 * by category, labels placed around their bubble without colliding, optional trail
 * arrows from the prior period, and each zone's count and share of the total size in
 * its corner. Presets: `bcgLabels` (growth-share, use `xLog` and `xReverse`) and
 * `effortImpact`.
 *
 * Data: `QuadrantItem[]` ({ id, label, x, y, size?, category?, prior? }).
 *
 * Interaction: hover or tap a bubble for its readout; Tab to the chart, then ←/→
 * step through bubbles left to right, Esc clears. Comfortable up to ~40 items with
 * labels; more still render (labels that cannot be placed cleanly are hidden).
 */
export function QuadrantMatrix({
  data,
  categories: catIn,
  zones = bcgLabels,
  xThreshold = 'median',
  yThreshold = 'median',
  xLabel = 'x',
  yLabel = 'y',
  sizeLabel = 'Size',
  xFormat: xfIn,
  yFormat: yfIn,
  sizeFormat: sfIn,
  xLog = false,
  xReverse = false,
  xDomain,
  yDomain,
  trails = true,
  priorLabel = 'Prior period',
  height = 500,
  legend = true,
  locale,
  className,
  ariaLabel,
}: {
  data: QuadrantItem[]
  categories?: QuadrantCategory[]
  zones?: QuadrantZones
  xThreshold?: QuadrantThreshold
  yThreshold?: QuadrantThreshold
  xLabel?: string
  yLabel?: string
  sizeLabel?: string
  xFormat?: (v: number) => string
  yFormat?: (v: number) => string
  sizeFormat?: (v: number) => string
  /** Logarithmic x axis (relative market share). */
  xLog?: boolean
  /** High x on the left (the BCG convention). */
  xReverse?: boolean
  xDomain?: [number, number]
  yDomain?: [number, number]
  /** Draw arrows from each item's prior position. */
  trails?: boolean
  priorLabel?: string
  height?: number
  legend?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const nums = biNumbers(locale)
  const xf = xfIn ?? ((v: number) => nums.group(v, 2))
  const yf = yfIn ?? ((v: number) => nums.group(v, 1))
  const sf = sfIn ?? nums.short
  const label = ariaLabel ?? `Quadrant matrix of ${data.length} items by ${xLabel} and ${yLabel}`

  const keys = [...new Set(data.map((d) => d.category ?? ''))]
  const categories = catIn ?? keys.map((k, i) => ({ key: k, label: k || 'Items', color: PALETTE[i % PALETTE.length] }))
  const colorOf = (d: QuadrantItem) => categories.find((c) => c.key === (d.category ?? ''))?.color ?? 'var(--fg-3)'

  const tx = quadrantThreshold(data.map((d) => d.x), xThreshold, xLog)
  const ty = quadrantThreshold(data.map((d) => d.y), yThreshold)

  const legendH = legend ? 30 : 0
  const H = height - legendH
  const pad = { l: 58, r: 18, t: 14, b: 46 }
  const iw = Math.max(10, width - pad.l - pad.r)
  const ih = Math.max(10, H - pad.t - pad.b)

  const allX = data.flatMap((d) => [d.x, ...(trails && d.prior ? [d.prior.x] : [])]).concat(tx)
  const allY = data.flatMap((d) => [d.y, ...(trails && d.prior ? [d.prior.y] : [])]).concat(ty)
  let xd: [number, number]
  if (xDomain) xd = xDomain
  else if (xLog) {
    const lo = Math.min(...allX.filter((v) => v > 0))
    const hi = Math.max(...allX)
    xd = [lo / 1.45, hi * 1.45]
  } else xd = floor0(niceDomain(Math.min(...allX), Math.max(...allX), 8, 0.08), allX)
  const yd = yDomain ?? floor0(niceDomain(Math.min(...allY), Math.max(...allY), 8, 0.08), allY)
  const tX = (v: number) => (xLog ? Math.log(Math.max(v, 1e-12)) : v)
  const X = (v: number) => {
    const f = (tX(v) - tX(xd[0])) / (tX(xd[1]) - tX(xd[0]) || 1)
    return pad.l + (xReverse ? 1 - f : f) * iw
  }
  const Y = (v: number) => pad.t + ih - ((v - yd[0]) / (yd[1] - yd[0] || 1)) * ih
  const xTicks = xLog ? logTicks(xd[0], xd[1]) : niceTicks(xd[0], xd[1], 6)
  const yTicks = niceTicks(yd[0], yd[1], 5)

  const maxS = Math.max(1e-9, ...data.map((d) => d.size ?? 0))
  const rMax = clamp(Math.min(iw, ih) * 0.075, 14, 34)
  const R = (d: QuadrantItem) => (d.size != null ? Math.max(4, Math.sqrt(d.size / maxS) * rMax) : 7)
  const total = data.reduce((s, d) => s + (d.size ?? 0), 0)

  const pts = data.map((d, i) => ({ d, i, cx: X(d.x), cy: Y(d.y), r: R(d), z: quadrantOf(d.x, d.y, tx, ty) }))
  const order = [...pts].sort((a, b) => a.cx - b.cx || a.cy - b.cy)
  const sx = clamp(X(tx), pad.l, pad.l + iw)
  const sy = clamp(Y(ty), pad.t, pad.t + ih)

  // zone corners in screen space
  const zoneKeys = ['hiHi', 'loHi', 'hiLo', 'loLo'] as const
  const corners = zoneKeys.map((z) => {
    const hiX = z.startsWith('hi')
    const hiY = z.endsWith('Hi')
    const left = hiX === xReverse
    const top = hiY
    const zone = zones[z]
    const inZone = pts.filter((p) => p.z === z)
    const share = total > 0 ? inZone.reduce((s, p) => s + (p.d.size ?? 0), 0) / total : null
    const stat = `${inZone.length} ${inZone.length === 1 ? 'item' : 'items'}${share != null ? ` · ${Math.round(share * 100)}% of ${sizeLabel.toLowerCase()}` : ''}`
    const w = Math.max(textW(zone.label, 12.5, 600), textW(stat, 11)) + 4
    const x = left ? pad.l + 12 : pad.l + iw - 12
    const y = top ? pad.t + 20 : pad.t + ih - 26
    const box: Box = { x0: left ? x - 2 : x - w, x1: left ? x + w : x + 2, y0: y - 14, y1: y + 18 }
    const rect = {
      x: left ? pad.l : sx,
      y: top ? pad.t : sy,
      width: left ? sx - pad.l : pad.l + iw - sx,
      height: top ? sy - pad.t : pad.t + ih - sy,
    }
    return { z, zone, left, top, x, y, stat, box, rect }
  })

  // label placement: largest bubbles first, eight candidate positions, no overlaps
  const placed: (Box & { i: number; x: number; y: number; anchor: 'start' | 'middle' | 'end' })[] = []
  {
    const obstacles: Box[] = [...corners.map((c) => c.box)]
    // trail lines are soft obstacles: a few small boxes along each
    if (trails)
      for (const p of pts) {
        if (!p.d.prior) continue
        const px = X(p.d.prior.x)
        const py = Y(p.d.prior.y)
        for (let k = 0; k <= 6; k++) {
          const t = k / 6
          const x = px + (p.cx - px) * t
          const y = py + (p.cy - py) * t
          obstacles.push({ x0: x - 2.5, x1: x + 2.5, y0: y - 2.5, y1: y + 2.5 })
        }
      }
    const bubbleBoxes = pts.map((p) => circleBox(p.cx, p.cy, p.r))
    for (const p of [...pts].sort((a, b) => b.r - a.r)) {
      const w = textW(p.d.label, 11, 500)
      const h = 12
      const g = p.r + 4
      const cands: [number, number, 'start' | 'middle' | 'end'][] = [
        [p.cx + g, p.cy + 4, 'start'],
        [p.cx - g, p.cy + 4, 'end'],
        [p.cx, p.cy - g - 2, 'middle'],
        [p.cx, p.cy + g + 10, 'middle'],
        [p.cx + g * 0.75, p.cy - g * 0.75, 'start'],
        [p.cx + g * 0.75, p.cy + g * 0.75 + 8, 'start'],
        [p.cx - g * 0.75, p.cy - g * 0.75, 'end'],
        [p.cx - g * 0.75, p.cy + g * 0.75 + 8, 'end'],
      ]
      let best: (typeof placed)[number] | null = null
      let bestScore = Infinity
      for (const [x, y, anchor] of cands) {
        const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2
        const b: Box = { x0, x1: x0 + w, y0: y - h + 2, y1: y + 2 }
        if (b.x0 < pad.l + 2 || b.x1 > pad.l + iw - 2 || b.y0 < pad.t + 2 || b.y1 > pad.t + ih - 2) continue
        let score = 0
        for (const o of obstacles) score += overlap(b, o) * 3
        bubbleBoxes.forEach((o, k) => {
          if (k !== p.i) score += overlap(b, o)
        })
        if (score < bestScore) {
          bestScore = score
          best = { ...b, i: p.i, x, y, anchor }
          if (score === 0) break
        }
      }
      if (best && bestScore < 24) {
        placed.push(best)
        obstacles.push(best)
      }
    }
  }
  const labelOf = new Map(placed.map((p) => [p.i, p]))

  const nav = useChartNav({
    count: order.length,
    onMove: (p) => setHover(order[p.i].i),
    onClear: () => setHover(null),
    start: hover != null ? { i: order.findIndex((o) => o.i === hover), j: 0 } : null,
  })
  const hp = hover != null ? pts[hover] : null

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
        <svg width={width} height={H} className="overflow-visible">
          {/* zone tints */}
          {corners.map((c) => (
            <rect key={c.z} {...c.rect} fill={c.zone.tone && c.zone.tone !== 'neutral' ? `color-mix(in oklab, ${TONE[c.zone.tone]} 4.5%, transparent)` : 'transparent'} />
          ))}
          {/* grid */}
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(t)} y2={Y(t)} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={pad.l - 10} y={Y(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {trimTick(yf(t))}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <g key={`x${t}`}>
              <line x1={X(t)} x2={X(t)} y1={pad.t} y2={pad.t + ih} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={X(t)} y={pad.t + ih + 17} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                {trimTick(xf(t))}
              </text>
            </g>
          ))}
          <rect x={pad.l} y={pad.t} width={iw} height={ih} fill="none" stroke="var(--border-strong)" />
          {/* axis titles */}
          <text x={pad.l + iw / 2} y={pad.t + ih + 38} textAnchor="middle" className="fill-fg-2 text-[11.5px] font-medium">
            {xReverse ? `← ${xLabel}: high to low` : `${xLabel} →`}
            {xLog && <tspan className="fill-fg-3 font-normal"> · log scale</tspan>}
          </text>
          <text transform={`translate(14 ${pad.t + ih / 2}) rotate(-90)`} textAnchor="middle" className="fill-fg-2 text-[11.5px] font-medium">
            {`${yLabel} →`}
          </text>

          {/* thresholds */}
          <line x1={sx} x2={sx} y1={pad.t} y2={pad.t + ih} stroke="var(--fg-2)" strokeWidth={1.25} strokeDasharray="5 4" />
          <line x1={pad.l} x2={pad.l + iw} y1={sy} y2={sy} stroke="var(--fg-2)" strokeWidth={1.25} strokeDasharray="5 4" />
          <g className="num text-[10.5px] font-semibold">
            <rect x={sx - (textW(xf(tx), 10.5, 600) + 12) / 2} y={pad.t + ih - 9} width={textW(xf(tx), 10.5, 600) + 12} height={18} rx={9} fill="var(--fg-2)" />
            <text x={sx} y={pad.t + ih + 4} textAnchor="middle" fill="var(--surface)">
              {xf(tx)}
            </text>
            <rect x={pad.l - 4 - (textW(yf(ty), 10.5, 600) + 12)} y={sy - 9} width={textW(yf(ty), 10.5, 600) + 12} height={18} rx={9} fill="var(--fg-2)" />
            <text x={pad.l - 4 - (textW(yf(ty), 10.5, 600) + 12) / 2} y={sy + 4} textAnchor="middle" fill="var(--surface)">
              {yf(ty)}
            </text>
          </g>

          {/* zone corner labels */}
          {corners.map((c) => (
            <g key={`c${c.z}`} pointerEvents="none">
              <text x={c.x} y={c.y} textAnchor={c.left ? 'start' : 'end'} className="text-[12.5px] font-semibold" fill={c.zone.tone && c.zone.tone !== 'neutral' ? `color-mix(in oklab, ${TONE[c.zone.tone]} 72%, var(--fg))` : 'var(--fg)'}>
                {c.zone.label}
              </text>
              <text x={c.x} y={c.y + 15} textAnchor={c.left ? 'start' : 'end'} className="num fill-fg-3 text-[11px]">
                {c.stat}
              </text>
            </g>
          ))}

          {/* trails */}
          {trails &&
            pts.map((p) => {
              if (!p.d.prior) return null
              const px = X(p.d.prior.x)
              const py = Y(p.d.prior.y)
              const dx = p.cx - px
              const dy = p.cy - py
              const len = Math.hypot(dx, dy)
              if (len < p.r + 6) return null
              const ux = dx / len
              const uy = dy / len
              const ex = p.cx - ux * (p.r + 2)
              const ey = p.cy - uy * (p.r + 2)
              const c = colorOf(p.d)
              const dim = hover != null && hover !== p.i
              const ah = 6
              return (
                <g key={`t${p.i}`} opacity={dim ? 0.25 : hover === p.i ? 1 : 0.75} style={{ transition: 'opacity .15s' }} pointerEvents="none">
                  <line x1={px} y1={py} x2={ex - ux * 2} y2={ey - uy * 2} stroke={c} strokeWidth={1.4} strokeDasharray={hover === p.i ? undefined : '3 2.5'} />
                  <path d={`M${ex},${ey}L${ex - ux * ah - uy * ah * 0.55},${ey - uy * ah + ux * ah * 0.55}L${ex - ux * ah + uy * ah * 0.55},${ey - uy * ah - ux * ah * 0.55}Z`} fill={c} />
                  <circle cx={px} cy={py} r={2.75} fill="var(--surface)" stroke={c} strokeWidth={1.25} />
                </g>
              )
            })}

          {/* bubbles, largest first so small ones stay on top */}
          {[...pts]
            .sort((a, b) => b.r - a.r)
            .map((p) => {
              const c = colorOf(p.d)
              const on = hover === p.i
              const dim = hover != null && !on
              return (
                <g key={p.d.id} style={{ opacity: dim ? 0.35 : 1, transition: 'opacity .15s' }}>
                  <circle
                    cx={p.cx}
                    cy={p.cy}
                    r={p.r}
                    fill={`color-mix(in oklab, ${c} ${on ? 55 : 32}%, var(--surface))`}
                    stroke={c}
                    strokeWidth={on ? 2 : 1.25}
                    className="anim-fade"
                    style={{ animationDelay: `${p.i * 25}ms` }}
                    {...markHover(setHover, p.i, { leave: true })}
                  />
                </g>
              )
            })}
          {/* labels */}
          {pts.map((p) => {
            const l = labelOf.get(p.i)
            const on = hover === p.i
            if (!l && !on) return null
            const pos = l ?? { x: p.cx + p.r + 4, y: p.cy + 4, anchor: 'start' as const }
            return (
              <text
                key={`l${p.i}`}
                x={pos.x}
                y={pos.y}
                textAnchor={pos.anchor}
                className={cn('text-[11px]', on ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}
                stroke="var(--surface)"
                strokeWidth={3}
                paintOrder="stroke"
                opacity={hover != null && !on ? 0.4 : 1}
                pointerEvents="none"
              >
                {p.d.label}
              </text>
            )
          })}
          {nav.pos && hp && <circle {...ringCircle(hp.cx, hp.cy, hp.r)} />}
        </svg>
      )}

      {hp && (
        <Readout
          x={hp.cx}
          y={hp.cy}
          containerWidth={width}
          containerHeight={H}
          avoid={{ x0: hp.cx - hp.r - 4, x1: hp.cx + hp.r + 4, y0: hp.cy - hp.r - 4, y1: hp.cy + hp.r + 4 }}
          eyebrow={`${categories.find((c) => c.key === (hp.d.category ?? ''))?.label ?? ''} · ${zones[hp.z].label}`}
          title={hp.d.label}
          rows={[
            { label: xLabel, value: `${xf(hp.d.x)}${hp.d.prior ? `  (${signed(hp.d.x - hp.d.prior.x, xf)})` : ''}` },
            { label: yLabel, value: `${yf(hp.d.y)}${hp.d.prior ? `  (${signed(hp.d.y - hp.d.prior.y, yf)})` : ''}` },
            ...(hp.d.size != null ? [{ label: sizeLabel, value: `${sf(hp.d.size)}${total > 0 ? ` · ${Math.round((hp.d.size / total) * 100)}%` : ''}`, color: colorOf(hp.d) }] : []),
          ]}
          foot={
            hp.d.prior
              ? `${priorLabel}: ${xf(hp.d.prior.x)} · ${yf(hp.d.prior.y)}${zones[quadrantOf(hp.d.prior.x, hp.d.prior.y, tx, ty)].label !== zones[hp.z].label ? ` · moved from ${zones[quadrantOf(hp.d.prior.x, hp.d.prior.y, tx, ty)].label}` : ''}`
              : zones[hp.z].hint
          }
          width={252}
        />
      )}
      {nav.pos && hp && (
        <div className="sr-only" aria-live="polite">
          {`${hp.d.label}, ${zones[hp.z].label}: ${xLabel} ${xf(hp.d.x)}, ${yLabel} ${yf(hp.d.y)}${hp.d.size != null ? `, ${sizeLabel} ${sf(hp.d.size)}` : ''}`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'label', label: 'Item' },
          { key: 'category', label: 'Category' },
          { key: 'x', label: xLabel, format: (v) => xf(v as number) },
          { key: 'y', label: yLabel, format: (v) => yf(v as number) },
          { key: 'size', label: sizeLabel, format: (v) => (v == null ? '–' : sf(v as number)) },
          { key: 'zone', label: 'Zone' },
        ]}
        rows={quadrantMatrixToRows(data, { xThreshold, yThreshold, xLog, zones })}
      />
      {legend && width > 0 && (
        <ExportLegend
          width={width}
          height={22}
          x={8}
          items={[
            ...categories.map((c) => ({ label: c.label, color: c.color })),
            { label: `Bubble area = ${sizeLabel.toLowerCase()}`, color: 'var(--fg-3)', mark: 'ring' as const },
            ...(trails && data.some((d) => d.prior) ? [{ label: `Trail from ${priorLabel.toLowerCase()}`, color: 'var(--fg-3)', mark: 'line' as const }] : []),
          ]}
        />
      )}
      {legend && (
        <div className="absolute inset-x-0 bottom-0 flex h-[22px] flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[11.5px] text-fg-3">
          {categories.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border-[1.25px]" style={{ borderColor: c.color, background: `color-mix(in oklab, ${c.color} 32%, var(--surface))` }} />
              {c.label}
            </span>
          ))}
          <span className="ml-auto inline-flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <svg width={22} height={12}>
                <circle cx={4} cy={8} r={3} fill="none" stroke="var(--fg-3)" />
                <circle cx={15} cy={6} r={5.5} fill="none" stroke="var(--fg-3)" />
              </svg>
              {`Area = ${sizeLabel.toLowerCase()}`}
            </span>
            {trails && data.some((d) => d.prior) && (
              <span className="inline-flex items-center gap-1.5">
                <svg width={26} height={10}>
                  <circle cx={3.5} cy={5} r={2.5} fill="var(--surface)" stroke="var(--fg-3)" />
                  <line x1={6} x2={19} y1={5} y2={5} stroke="var(--fg-3)" strokeDasharray="3 2.5" />
                  <path d="M25,5L19,2L19,8Z" fill="var(--fg-3)" />
                </svg>
                {`From ${priorLabel.toLowerCase()}`}
              </span>
            )}
          </span>
        </div>
      )}
    </div>
  )
}
