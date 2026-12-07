import { useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, ringRect, useChartNav } from './interaction'
import { biNumbers, niceDomain, niceTicks, signed, textW, trimTick } from './util'

export interface PyramidBand {
  /** Band label shown on the centre axis, e.g. "25–29" or "65+". */
  label: string
  /** Value on the left side (e.g. men). */
  left: number
  /** Value on the right side (e.g. women). */
  right: number
  /** Comparison value on the left (prior year or a reference population). */
  priorLeft?: number
  priorRight?: number
  /** Lower bound of the band (inclusive). Parsed from the label when omitted. */
  lo?: number
  /** Upper bound of the band (exclusive). Parsed from the label when omitted. */
  hi?: number
}

export interface GroupedClass {
  /** Lower class boundary. */
  lo: number
  /** Upper class boundary. */
  hi: number
  count: number
}

/**
 * Median of grouped data by linear interpolation inside the median class:
 * L + ((N/2 − F) / f) · w, with L the class's lower boundary, F the cumulative count
 * below it, f its count and w its width. Classes must be in ascending order. Returns
 * null for an empty or all-zero distribution.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function groupedMedian(classes: GroupedClass[]): number | null {
  const n = classes.reduce((s, c) => s + Math.max(0, c.count), 0)
  if (!(n > 0)) return null
  const half = n / 2
  let cum = 0
  for (const c of classes) {
    const f = Math.max(0, c.count)
    if (f > 0 && cum + f >= half) return c.lo + ((half - cum) / f) * (c.hi - c.lo)
    cum += f
  }
  return classes[classes.length - 1].hi
}

/**
 * Numeric bounds [lo, hi) parsed from band labels: "25–29" (integer bands, inclusive)
 * → [25, 30), "2.5-5" → [2.5, 5), "65+" → [65, 65 + width of the band before),
 * "<20" / "Under 20" → [20 − width of the band after, 20). Explicit `lo`/`hi` on a band
 * win. Returns null when any band cannot be resolved.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function bandBounds(bands: { label: string; lo?: number; hi?: number }[]): [number, number][] | null {
  const raw = bands.map((b): [number | null, number | null] => {
    if (b.lo != null && b.hi != null) return [b.lo, b.hi]
    const s = b.label.trim()
    const range = s.match(/^(\d+(?:\.\d+)?)\s*(?:–|—|-|to)\s*(\d+(?:\.\d+)?)/)
    if (range) {
      const a = +range[1]
      const z = +range[2]
      const ints = !range[1].includes('.') && !range[2].includes('.')
      return [a, ints ? z + 1 : z]
    }
    const plus = s.match(/^(\d+(?:\.\d+)?)\s*\+/)
    if (plus) return [+plus[1], null]
    const under = s.match(/^(?:<|under\s+|below\s+)(\d+(?:\.\d+)?)/i)
    if (under) return [null, +under[1]]
    return [null, null]
  })
  const width = (i: number) => {
    const r = raw[i]
    return r && r[0] != null && r[1] != null ? r[1] - r[0] : null
  }
  const out: [number, number][] = []
  for (let i = 0; i < raw.length; i++) {
    let [a, z] = raw[i]
    if (a != null && z == null) {
      const w = (i > 0 ? width(i - 1) : null) ?? (i < raw.length - 1 ? width(i + 1) : null)
      if (w == null) return null
      z = a + w
    } else if (a == null && z != null) {
      const w = (i < raw.length - 1 ? width(i + 1) : null) ?? (i > 0 ? width(i - 1) : null)
      if (w == null) return null
      a = z - w
    }
    if (a == null || z == null || !(z > a)) return null
    out.push([a, z])
  }
  return out
}

/** Grouped medians of each side (null when bands cannot be resolved or a side is empty). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function pyramidMedians(bands: PyramidBand[]): { left: number | null; right: number | null } {
  const b = bandBounds(bands)
  if (!b) return { left: null, right: null }
  return {
    left: groupedMedian(bands.map((d, i) => ({ lo: b[i][0], hi: b[i][1], count: d.left }))),
    right: groupedMedian(bands.map((d, i) => ({ lo: b[i][0], hi: b[i][1], count: d.right }))),
  }
}

/** Flat rows for CSV export: one per band, with shares of the grand total and the change from the comparison. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function populationPyramidToRows(bands: PyramidBand[]) {
  const total = bands.reduce((s, b) => s + b.left + b.right, 0)
  return bands.map((b) => ({
    band: b.label,
    left: b.left,
    right: b.right,
    leftShare: total > 0 ? b.left / total : 0,
    rightShare: total > 0 ? b.right / total : 0,
    surplus: b.right - b.left,
    priorLeft: b.priorLeft ?? null,
    priorRight: b.priorRight ?? null,
    changeLeft: b.priorLeft != null ? b.left - b.priorLeft : null,
    changeRight: b.priorRight != null ? b.right - b.priorRight : null,
  }))
}

/**
 * Population pyramid: two mirrored horizontal bar sides (e.g. men and women) by ordered
 * band (age band, tenure band, salary band), as counts or as % of the grand total. The
 * larger side's surplus over the other is drawn at full strength, the matched part
 * lighter; an optional comparison (prior year or a reference population) is a step
 * outline on each side; each side's grouped median is marked with a dashed line.
 *
 * Data: `bands` (`PyramidBand[]`), youngest/lowest first. Medians need numeric bands:
 * labels like "25–29", "65+" or explicit `lo`/`hi`.
 *
 * Interaction: hover, tap or drag over bands for a readout of both sides; Tab to the
 * chart, then ↑/↓ step through bands, Esc clears. Comfortable with 4–25 bands.
 */
export function PopulationPyramid({
  bands,
  mode = 'count',
  leftLabel = 'Men',
  rightLabel = 'Women',
  bandLabel = 'Age',
  unitLabel = 'people',
  priorLabel = 'Prior year',
  order = 'bottom-up',
  surplus = true,
  medians = true,
  leftColor = 'var(--teal)',
  rightColor = 'var(--violet)',
  height: heightIn,
  format: formatIn,
  legend = true,
  locale,
  className,
  ariaLabel,
}: {
  bands: PyramidBand[]
  /** Counts, or each bar as % of the grand total (both sides). */
  mode?: 'count' | 'share'
  leftLabel?: string
  rightLabel?: string
  /** Name of the banding, e.g. "Age" or "Tenure". */
  bandLabel?: string
  /** Unit of the counts, e.g. "employees". */
  unitLabel?: string
  /** Name of the comparison outline, e.g. "2025" or "Sweden". */
  priorLabel?: string
  /** `bottom-up` puts the first band at the bottom (the pyramid convention). */
  order?: 'bottom-up' | 'top-down'
  /** Draw each band's surplus side at full strength (default true). */
  surplus?: boolean
  /** Mark each side's grouped median (default true; needs numeric bands). */
  medians?: boolean
  leftColor?: string
  rightColor?: string
  /** Default: 96 + 24 px per band (+ legend). */
  height?: number
  /** Count values (default grouped integers). Shares always show as %. */
  format?: (v: number) => string
  legend?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const nums = biNumbers(locale)
  const fmtCount = formatIn ?? ((v: number) => nums.group(v, 0))
  const n = bands.length
  const share = mode === 'share'
  const total = bands.reduce((s, b) => s + b.left + b.right, 0)
  const priorTotal = bands.reduce((s, b) => s + (b.priorLeft ?? 0) + (b.priorRight ?? 0), 0)
  const hasPrior = (side: 'priorLeft' | 'priorRight') => bands.some((b) => b[side] != null)
  const anyPrior = hasPrior('priorLeft') || hasPrior('priorRight')
  const val = (v: number) => (share ? (total > 0 ? v / total : 0) : v)
  const pval = (v: number) => (share ? (priorTotal > 0 ? v / priorTotal : 0) : v)
  const pct = (v: number, d = 1) => `${nums.fixed(v * 100, d)}%`
  const fmtV = (v: number) => (share ? pct(v) : fmtCount(v))
  const sumL = bands.reduce((s, b) => s + b.left, 0)
  const sumR = bands.reduce((s, b) => s + b.right, 0)
  const med = medians ? pyramidMedians(bands) : { left: null, right: null }
  const label = ariaLabel ?? `Population pyramid of ${leftLabel.toLowerCase()} and ${rightLabel.toLowerCase()} across ${n} ${bandLabel.toLowerCase()} bands`

  // display rows, top to bottom
  const rows = order === 'bottom-up' ? bands.map((b, i) => ({ b, k: i })).reverse() : bands.map((b, i) => ({ b, k: i }))

  const legendH = legend ? 30 : 0
  const height = heightIn ?? 96 + Math.max(1, n) * 24 + legendH
  const H = height - legendH
  const top = 44
  const bottom = 30
  const nav = useChartNav({ count: n, axis: 'y', onMove: (p) => setHover(p.i), onClear: () => setHover(null), start: hover != null ? { i: hover, j: 0 } : null })

  const CW = Math.max(44, ...bands.map((b) => textW(b.label, 11.5, 500))) + 18
  const cx = width / 2
  const edge = width < 520 ? 34 : 46
  const S = Math.max(20, cx - CW / 2 - edge - 6)
  const maxV = Math.max(
    0,
    ...bands.flatMap((b) => [val(b.left), val(b.right), b.priorLeft != null ? pval(b.priorLeft) : 0, b.priorRight != null ? pval(b.priorRight) : 0]),
  )
  const hiV = maxV > 0 ? niceDomain(0, maxV, S > 220 ? 4 : 2, 0.02)[1] : 1
  const ticks = niceTicks(0, hiV, S > 220 ? 4 : 2)
  const lx0 = cx - CW / 2
  const rx0 = cx + CW / 2
  const XL = (v: number) => lx0 - (Math.max(0, v) / hiV) * S
  const XR = (v: number) => rx0 + (Math.max(0, v) / hiV) * S
  const rowH = (H - top - bottom) / Math.max(1, n)
  const yT = (r: number) => top + r * rowH
  const yC = (r: number) => yT(r) + rowH / 2
  const bh = Math.max(2, Math.min(26, rowH * 0.78))
  const tickTxt = (t: number) => (share ? `${trimTick(nums.fixed(t * 100, 1))}%` : trimTick(nums.short(t)))

  /** Step outline through the slot edges, broken where a band has no comparison value. */
  const stepPath = (side: 'priorLeft' | 'priorRight') => {
    const X = side === 'priorLeft' ? XL : XR
    let d = ''
    let open = false
    rows.forEach(({ b }, r) => {
      const v = b[side]
      if (v == null) {
        open = false
        return
      }
      const x = X(pval(v))
      d += open ? `H${x}V${yT(r + 1)}` : `M${x},${yT(r)}V${yT(r + 1)}`
      open = true
    })
    return d
  }

  /** Screen y of a median value (interpolated inside its band slot). */
  const bounds = bandBounds(bands)
  const medY = (m: number | null) => {
    if (m == null || !bounds) return null
    let k = bounds.findIndex(([a, z]) => m >= a && m <= z)
    if (k < 0) k = m < bounds[0][0] ? 0 : n - 1
    const [a, z] = bounds[k]
    const f = Math.max(0, Math.min(1, (m - a) / (z - a || 1)))
    const r = rows.findIndex((x) => x.k === k)
    return order === 'bottom-up' ? yT(r + 1) - f * rowH : yT(r) + f * rowH
  }
  const medTxt = (m: number) => nums.fixed(m, 1)
  const medPill = (m: number) => textW(`Median ${medTxt(m)}`, 10.5, 600) + 10
  /** A bar-end label would sit under that side's median pill. */
  const underPill = (left: boolean, xEnd: number, txt: string, y: number) => {
    const m = left ? med.left : med.right
    const my = medY(m)
    if (m == null || my == null || Math.abs(my - y) > 15) return false
    const w = textW(txt, 10.5) + 5
    const [a, z] = left ? [xEnd - w, xEnd] : [xEnd, xEnd + w]
    const [pa, pz] = left ? [XL(hiV), XL(hiV) + medPill(m)] : [XR(hiV) - medPill(m), XR(hiV)]
    return z > pa - 2 && a < pz + 2
  }

  const hr = hover != null ? rows[hover] : null
  const change = (v: number, p: number | undefined) => (p == null ? null : share ? signed((val(v) - pval(p)) * 100, (x) => nums.fixed(x, 1)) + ' pp' : signed(v - p, fmtCount))

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {width > 0 && (
        <svg width={width} height={H} className="overflow-visible">
          {/* side headers */}
          {[
            { x: 8, anchor: 'start' as const, name: leftLabel, sum: sumL, c: leftColor },
            { x: width - 8, anchor: 'end' as const, name: rightLabel, sum: sumR, c: rightColor },
          ].map((s) => {
            const t = `${s.name}  `
            const sub = share ? pct(total > 0 ? s.sum / total : 0) : fmtCount(s.sum)
            const tw = textW(t, 12.5, 600) + textW(sub, 12)
            const sx = s.anchor === 'start' ? s.x : s.x - tw - 14
            return (
              <g key={s.name}>
                <rect x={sx} y={11} width={9} height={9} rx={2} fill={s.c} />
                <text x={sx + 14} y={19.5} className="fill-fg text-[12.5px] font-semibold">
                  {t}
                  <tspan className="num fill-fg-3 font-normal">{sub}</tspan>
                </text>
              </g>
            )
          })}
          <text x={cx} y={top - 10} textAnchor="middle" className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
            {bandLabel}
          </text>

          {/* grid + axis */}
          {ticks.map((t) => (
            <g key={t}>
              {[XL(t), XR(t)].map((x, i) => (
                <g key={i}>
                  <line x1={x} x2={x} y1={top} y2={H - bottom} stroke={t === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={t === 0 ? undefined : '2 4'} />
                  <text x={x} y={H - bottom + 16} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                    {tickTxt(t)}
                  </text>
                </g>
              ))}
            </g>
          ))}

          {/* bands */}
          {rows.map(({ b }, r) => {
            const on = hover === r
            const dim = hover != null && !on
            const y = yC(r)
            const l = val(b.left)
            const rv = val(b.right)
            const m = Math.min(l, rv)
            const sides = [
              { v: l, c: leftColor, X: XL, o: lx0, left: true },
              { v: rv, c: rightColor, X: XR, o: rx0, left: false },
            ]
            return (
              <g key={b.label + r} style={{ opacity: dim ? 0.45 : 1, transition: 'opacity .15s' }}>
                {on && <rect x={4} y={yT(r) + 1} width={width - 8} height={rowH - 2} rx={6} fill="color-mix(in oklab, var(--accent) 7%, transparent)" />}
                {sides.map((s) => {
                  const base = surplus ? Math.min(s.v, m) : s.v
                  const xa = s.X(base)
                  const xb = s.X(s.v)
                  const ext = surplus && s.v > m + 1e-12
                  return (
                    <g key={String(s.left)} className="anim-grow-x" style={{ transformBox: 'view-box', transformOrigin: `${s.o}px 0`, animationDelay: `${(n - 1 - r) * 25}ms` }}>
                      <rect
                        x={Math.min(s.o, xa)}
                        y={y - bh / 2}
                        width={Math.max(0, Math.abs(xa - s.o))}
                        height={bh}
                        fill={surplus ? `color-mix(in oklab, ${s.c} 48%, var(--surface))` : s.c}
                      />
                      {ext && <rect x={Math.min(xa, xb)} y={y - bh / 2} width={Math.max(0, Math.abs(xb - xa))} height={bh} fill={s.c} />}
                    </g>
                  )
                })}
                <text x={cx} y={y + 4} textAnchor="middle" className={cn('num text-[11.5px]', on ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}>
                  {b.label}
                </text>
                {(on || rowH >= 15) && width >= 420 && (
                  <>
                    {!underPill(true, XL(l), share ? pct(l) : fmtCount(b.left), y) && (
                      <text x={XL(l) - 5} y={y + 3.5} textAnchor="end" className={cn('num text-[10.5px]', on ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                        {share ? pct(l) : fmtCount(b.left)}
                      </text>
                    )}
                    {!underPill(false, XR(rv), share ? pct(rv) : fmtCount(b.right), y) && (
                      <text x={XR(rv) + 5} y={y + 3.5} textAnchor="start" className={cn('num text-[10.5px]', on ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                        {share ? pct(rv) : fmtCount(b.right)}
                      </text>
                    )}
                  </>
                )}
                <rect x={0} y={yT(r)} width={width} height={rowH} fill="transparent" {...markHover(setHover, r, { leave: false })} />
              </g>
            )
          })}

          {/* comparison outline */}
          {(['priorLeft', 'priorRight'] as const).map((s) =>
            hasPrior(s) ? <path key={s} d={stepPath(s)} fill="none" stroke="var(--fg)" strokeOpacity={0.7} strokeWidth={1.5} strokeLinejoin="round" pointerEvents="none" className="anim-fade" /> : null,
          )}

          {/* medians */}
          {[
            { m: med.left, x0: lx0, x1: XL(hiV), c: leftColor, left: true },
            { m: med.right, x0: rx0, x1: XR(hiV), c: rightColor, left: false },
          ].map((s) => {
            const y = medY(s.m)
            if (y == null || s.m == null) return null
            const t = `Median ${medTxt(s.m)}`
            const tw = medPill(s.m)
            const bx = s.left ? s.x1 : s.x1 - tw
            return (
              <g key={String(s.left)} pointerEvents="none">
                <line x1={s.x0} x2={s.x1} y1={y} y2={y} stroke={`color-mix(in oklab, ${s.c} 70%, var(--fg))`} strokeWidth={1.25} strokeDasharray="5 3" />
                <rect x={bx} y={y - 8} width={tw} height={16} rx={8} fill="var(--surface)" stroke={`color-mix(in oklab, ${s.c} 60%, var(--fg))`} strokeOpacity={0.6} />
                <text x={bx + tw / 2} y={y + 3.5} textAnchor="middle" className="num text-[10.5px] font-semibold" fill={`color-mix(in oklab, ${s.c} 65%, var(--fg))`}>
                  {t}
                </text>
              </g>
            )
          })}
          {nav.pos && hover != null && <rect {...ringRect(6, yT(hover) + 2, width - 12, rowH - 4, { rx: 6, pad: 0 })} />}
        </svg>
      )}

      {hr && hover != null && width > 0 && (
        <Readout
          x={cx}
          y={yC(hover)}
          containerWidth={width}
          containerHeight={H}
          avoid={{ x0: 0, x1: width, y0: yT(hover), y1: yT(hover) + rowH, vertical: true }}
          eyebrow={`${bandLabel} ${hr.b.label}`}
          title={
            hr.b.left === hr.b.right
              ? 'Balanced'
              : `${hr.b.right > hr.b.left ? rightLabel : leftLabel} +${share ? nums.fixed(Math.abs(val(hr.b.right) - val(hr.b.left)) * 100, 1) + ' pp' : fmtCount(Math.abs(hr.b.right - hr.b.left))}`
          }
          rows={[
            { label: leftLabel, value: share ? pct(val(hr.b.left)) : `${fmtCount(hr.b.left)} · ${pct(total > 0 ? hr.b.left / total : 0)}`, color: leftColor },
            { label: rightLabel, value: share ? pct(val(hr.b.right)) : `${fmtCount(hr.b.right)} · ${pct(total > 0 ? hr.b.right / total : 0)}`, color: rightColor },
            ...(hr.b.priorLeft != null ? [{ label: `${priorLabel}, ${leftLabel.toLowerCase()}`, value: `${fmtV(pval(hr.b.priorLeft))} (${change(hr.b.left, hr.b.priorLeft)})`, muted: true }] : []),
            ...(hr.b.priorRight != null ? [{ label: `${priorLabel}, ${rightLabel.toLowerCase()}`, value: `${fmtV(pval(hr.b.priorRight))} (${change(hr.b.right, hr.b.priorRight)})`, muted: true }] : []),
          ]}
          foot={`${fmtCount(hr.b.left + hr.b.right)} ${unitLabel} in the band`}
          width={248}
        />
      )}
      {nav.pos && hr && (
        <div className="sr-only" aria-live="polite">
          {`${bandLabel} ${hr.b.label}: ${leftLabel} ${fmtV(val(hr.b.left))}, ${rightLabel} ${fmtV(val(hr.b.right))}`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'band', label: bandLabel },
          { key: 'left', label: leftLabel, format: (v) => fmtCount(v as number) },
          { key: 'right', label: rightLabel, format: (v) => fmtCount(v as number) },
          { key: 'leftShare', label: `${leftLabel}, % of total`, format: (v) => pct(v as number) },
          { key: 'rightShare', label: `${rightLabel}, % of total`, format: (v) => pct(v as number) },
          ...(anyPrior
            ? [
                { key: 'priorLeft', label: `${priorLabel}, ${leftLabel.toLowerCase()}`, format: (v: unknown) => (v == null ? '–' : fmtCount(v as number)) },
                { key: 'priorRight', label: `${priorLabel}, ${rightLabel.toLowerCase()}`, format: (v: unknown) => (v == null ? '–' : fmtCount(v as number)) },
              ]
            : []),
        ]}
        rows={populationPyramidToRows(bands)}
      />
      {legend && width > 0 && (
        <ExportLegend
          width={width}
          height={22}
          x={8}
          items={[
            { label: leftLabel, color: leftColor, mark: 'bar' },
            { label: rightLabel, color: rightColor, mark: 'bar' },
            ...(anyPrior ? [{ label: priorLabel, color: 'var(--fg)', mark: 'line' as const }] : []),
            ...(med.left != null || med.right != null ? [{ label: 'Median', color: 'var(--fg-3)', mark: 'line' as const }] : []),
          ]}
        />
      )}
      {legend && (
        <div className="absolute inset-x-0 bottom-0 flex h-[22px] flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[11.5px] text-fg-3">
          {[
            { l: leftLabel, c: leftColor },
            { l: rightLabel, c: rightColor },
          ].map((s) => (
            <span key={s.l} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-3.5 rounded-[2px]" style={{ background: s.c }} />
              {s.l}
            </span>
          ))}
          {anyPrior && (
            <span className="inline-flex items-center gap-1.5">
              <svg width={16} height={10} aria-hidden>
                <path d="M1,9V4H9V1H15" fill="none" stroke="var(--fg)" strokeOpacity={0.7} strokeWidth={1.5} />
              </svg>
              {priorLabel}
            </span>
          )}
          {(med.left != null || med.right != null) && (
            <span className="inline-flex items-center gap-1.5">
              <svg width={16} height={6} aria-hidden>
                <line x1={0} x2={16} y1={3} y2={3} stroke="var(--fg-3)" strokeWidth={1.25} strokeDasharray="5 3" />
              </svg>
              {`Median ${bandLabel.toLowerCase()}`}
            </span>
          )}
          {surplus && width >= 560 && <span className="ml-auto">Solid = surplus over the other side</span>}
        </div>
      )}
    </div>
  )
}
