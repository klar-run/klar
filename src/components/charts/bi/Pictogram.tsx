import { useId, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, ringRect, useChartNav } from './interaction'
import { biNumbers, textW } from './util'

/* ------------------------------------------------------------------ */
/*  Icons (24 × 24, filled, even-odd cut-outs)                        */
/* ------------------------------------------------------------------ */

/** Built-in isotype icons, drawn on a 24 × 24 field (fill-rule even-odd). */
// oxlint-disable-next-line react/only-export-components -- icon set exported with its chart (public API)
export const pictogramIcons = {
  person: 'M12 1.8a4.3 4.3 0 1 1 0 8.6a4.3 4.3 0 1 1 0-8.6ZM3.6 22.2c0-5.3 3.8-9.4 8.4-9.4s8.4 4.1 8.4 9.4Z',
  box: 'M12 1.6 21.4 6.3V17.7L12 22.4 2.6 17.7V6.3ZM4.6 7.6 11.3 11V20l1.4 0V11l6.7-3.4-.7-1.2L12 9.8 5.3 6.4Z',
  house: 'M12 2.2 22.4 11.4l-1.2 1.4-1.4-1.2V21.8h-5.6v-6.4h-4.4v6.4H4.2V11.6l-1.4 1.2-1.2-1.4Z',
  car: 'M4.4 10.2 6.6 5.3A2.2 2.2 0 0 1 8.6 4h6.8a2.2 2.2 0 0 1 2 1.3l2.2 4.9h.4a2.2 2.2 0 0 1 2.2 2.2V18h-2.4v1.6a1.6 1.6 0 0 1-3.2 0V18H7.4v1.6a1.6 1.6 0 0 1-3.2 0V18H1.8v-5.6a2.2 2.2 0 0 1 2.2-2.2ZM7 10.2h10l-1.6-3.6a.9.9 0 0 0-.8-.6H9.4a.9.9 0 0 0-.8.6ZM5.8 12.4a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8ZM18.2 12.4a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8Z',
  coin: 'M12 1.8a10.2 10.2 0 1 1 0 20.4a10.2 10.2 0 1 1 0-20.4ZM12 4.4a7.6 7.6 0 1 0 0 15.2a7.6 7.6 0 1 0 0-15.2ZM12 6.2a5.8 5.8 0 1 1 0 11.6a5.8 5.8 0 1 1 0-11.6Z',
  leaf: 'M21.2 2.8C11.6 2.6 4.4 6.8 4.4 14.6c0 1.6.4 3 1.1 4.2L2.8 21.5l1.2 1.2 2.7-2.7c1.2.8 2.6 1.2 4.2 1.2 7.8 0 10.6-8.6 10.3-18.4ZM7.6 18.6c2.4-4 5.6-7.4 9.8-10.2l-.8-1.2c-4.4 2.9-7.6 6.4-10.2 10.6Z',
  drop: 'M12 1.6C9.2 5.8 4.6 10.4 4.6 15.2a7.4 7.4 0 0 0 14.8 0C19.4 10.4 14.8 5.8 12 1.6ZM8.2 15a.9.9 0 0 0-1.8 0a5.6 5.6 0 0 0 4.4 5.5a.9.9 0 0 0 .4-1.8A3.8 3.8 0 0 1 8.2 15Z',
} as const

export type PictogramIconName = keyof typeof pictogramIcons
/** A built-in icon name or a custom path on a `viewBox`-sized square field (default 24). */
export type PictogramIcon = PictogramIconName | { path: string; viewBox?: number }

export interface PictogramDatum {
  key?: string
  label: string
  value: number
  color?: string
  /** Icon for this category (default: the chart's `icon`). */
  icon?: PictogramIcon
}

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/**
 * Icons for a value at `per` units each: `full` whole icons, the `partial` fraction
 * (0 ≤ partial < 1) of the last one, and `icons` drawn in all. Floating error just
 * below a whole number counts as whole (2.9999999 → 3 icons, no sliver).
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function pictogramUnits(value: number, per: number): { exact: number; full: number; partial: number; icons: number } {
  const exact = per > 0 && value > 0 && isFinite(value) ? value / per : 0
  const snapped = Math.abs(exact - Math.round(exact)) < 1e-9 ? Math.round(exact) : exact
  const full = Math.floor(snapped)
  const partial = snapped - full
  return { exact, full, partial, icons: full + (partial > 0 ? 1 : 0) }
}

/**
 * Largest-remainder (Hamilton) apportionment: integers proportional to `values` that sum
 * to `total` exactly. Each gets the floor of its quota; the seats left go to the largest
 * remainders (ties: larger value, then earlier index). Negative values count as zero; an
 * all-zero input gets all zeros.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function largestRemainder(values: number[], total = 100): number[] {
  const v = values.map((x) => (x > 0 && isFinite(x) ? x : 0))
  const sum = v.reduce((s, x) => s + x, 0)
  if (!(sum > 0) || total <= 0) return v.map(() => 0)
  const quota = v.map((x) => (x / sum) * total)
  const out = quota.map((q) => Math.floor(q + 1e-9))
  let left = total - out.reduce((s, x) => s + x, 0)
  const order = quota
    .map((q, i) => ({ i, rem: q - out[i] }))
    .filter((o) => v[o.i] > 0)
    .sort((a, b) => b.rem - a.rem || v[b.i] - v[a.i] || a.i - b.i)
  for (let j = 0; left > 0 && order.length; j = (j + 1) % order.length, left--) out[order[j].i]++
  return out
}

/** A round number of units per icon (1, 2, 2.5, 5 × 10ⁿ) so the largest value takes at most `target` icons. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function pictogramPer(max: number, target = 20): number {
  if (!(max > 0) || !isFinite(max)) return 1
  const raw = max / Math.max(1, target)
  const exp = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / exp
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp
}

/** Flat rows for CSV export: per category the value, icons at `per` each, share and cells of a 100-icon grid. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function pictogramToRows(data: PictogramDatum[], per?: number) {
  const p = per ?? pictogramPer(Math.max(0, ...data.map((d) => d.value)))
  const sum = data.reduce((s, d) => s + Math.max(0, d.value), 0)
  const cells = largestRemainder(data.map((d) => d.value), 100)
  return data.map((d, i) => {
    const u = pictogramUnits(d.value, p)
    return { category: d.label, value: d.value, icons: u.exact, fullIcons: u.full, partialIcon: u.partial, share: sum > 0 ? Math.max(0, d.value) / sum : 0, gridCells: cells[i] }
  })
}

const PALETTE = ['var(--blue)', 'var(--teal)', 'var(--violet)', 'var(--pink)', 'var(--amber)', 'var(--sky)', 'var(--green)', 'var(--orange)']
const iconOf = (i: PictogramIcon) => (typeof i === 'string' ? { path: pictogramIcons[i] ?? pictogramIcons.person, viewBox: 24 } : { path: i.path, viewBox: i.viewBox ?? 24 })

/**
 * Pictogram (isotype): values drawn as repeated icons, each worth `per` units, the last
 * one clipped to its fraction. `layout="rows"` gives one row per category to compare
 * counts (rows wrap when they run out of width); `layout="grid"` fills a 10 × 10 grid
 * where each icon is 1% of the total, coloured by category (largest-remainder rounding
 * so the grid always holds exactly 100). Built-in icons: person, box, house, car, coin,
 * leaf, drop, or a custom path per category.
 *
 * Data: `PictogramDatum[]` ({ label, value, color?, icon? }).
 *
 * Interaction: hover or tap an icon to highlight its category and read its value, icons
 * and share; Tab to the chart, then ↑/↓ step through categories, Esc clears.
 * Comfortable with 2–8 categories and up to ~60 icons per row.
 */
export function Pictogram({
  data,
  layout = 'rows',
  per: perIn,
  icon = 'person',
  unitLabel = 'units',
  iconSize: iconSizeIn,
  height: heightIn,
  format: formatIn,
  legend = true,
  locale,
  className,
  ariaLabel,
}: {
  data: PictogramDatum[]
  layout?: 'rows' | 'grid'
  /** Units per icon in `rows` (default: a round number giving ≤ 20 icons for the largest value). */
  per?: number
  /** Default icon for every category. */
  icon?: PictogramIcon
  /** What the values count, e.g. "employees" (used in the key: "each icon = 50 employees"). */
  unitLabel?: string
  /** Icon size in px (default: fits the width, 14–30 px in rows, the grid fills the height). */
  iconSize?: number
  /** Default: from the layout (rows) or 360 (grid). */
  height?: number
  format?: (v: number) => string
  legend?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => nums.group(v, 1))
  const n = data.length
  const max = Math.max(0, ...data.map((d) => d.value))
  const per = perIn != null && perIn > 0 ? perIn : pictogramPer(max)
  const sum = data.reduce((s, d) => s + Math.max(0, d.value), 0)
  const shareOf = (d: PictogramDatum) => (sum > 0 ? Math.max(0, d.value) / sum : 0)
  const colorOf = (d: PictogramDatum, i: number) => d.color ?? PALETTE[i % PALETTE.length]
  const grid = layout === 'grid'
  const units = data.map((d) => pictogramUnits(d.value, per))
  const cells = largestRemainder(
    data.map((d) => d.value),
    100,
  )
  const label = ariaLabel ?? (grid ? `Pictogram grid of 100 icons, each 1% of ${format(sum)} ${unitLabel}, across ${n} categories` : `Pictogram of ${n} categories, each icon ${format(per)} ${unitLabel}`)
  const legendH = legend ? 30 : 0
  const pct = (v: number) => `${nums.fixed(v * 100, 1)}%`

  /* ---------- rows layout ---------- */
  const keyH = 30
  const labW = Math.min(Math.max(90, ...data.map((d) => textW(d.label, 12.5, 500))) + 14, Math.max(90, width * 0.32))
  const valW = Math.max(56, ...data.map((d) => textW(format(d.value), 12, 600))) + 12
  const avail = Math.max(40, width - labW - valW - 8)
  const maxIcons = Math.max(1, ...units.map((u) => u.icons))
  const gapF = 0.22
  const autoS = Math.max(14, Math.min(30, avail / (maxIcons * (1 + gapF))))
  const s = iconSizeIn ?? autoS
  const step = s * (1 + gapF)
  const perLine = Math.max(1, Math.floor((avail + s * gapF) / step))
  const lines = units.map((u) => Math.max(1, Math.ceil(u.icons / perLine)))
  const rowPad = 12
  const rowHs = lines.map((l) => l * step - s * gapF + rowPad * 2)
  const rowY: number[] = []
  rowHs.reduce((y, h, i) => ((rowY[i] = y), y + h), keyH + 4)
  const rowsH = keyH + 4 + rowHs.reduce((a, b) => a + b, 0) + 6

  const height = heightIn ?? (grid ? 360 + legendH : width > 0 ? rowsH + legendH : 80 + n * 44 + legendH)
  const H = height - legendH

  /* ---------- grid layout ---------- */
  const side = width < 560
  const legW = side ? 0 : Math.min(260, Math.max(170, ...data.map((d) => textW(d.label, 12.5, 500) + 90)))
  const gTop = keyH + 4
  const gAvailW = side ? width - 8 : width - legW - 24
  const gLegendRowsH = side ? Math.ceil(n / 2) * 20 + 10 : 0
  const gSize = Math.max(60, Math.min(gAvailW, H - gTop - 6 - gLegendRowsH))
  const gStep = gSize / 10
  const gS = iconSizeIn ?? gStep * 0.8
  const gX0 = side ? (width - gSize) / 2 : 4
  const cellCat: number[] = []
  cells.forEach((c, i) => {
    for (let j = 0; j < c; j++) cellCat.push(i)
  })

  const nav = useChartNav({ count: n, axis: 'y', onMove: (p) => setHover(p.i), onClear: () => setHover(null), start: hover != null ? { i: hover, j: 0 } : null })
  const hd = hover != null ? data[hover] : null

  const keyIcon = iconOf(icon)
  const mixed = data.some((d) => d.icon != null && iconOf(d.icon).path !== keyIcon.path)
  const drawIcon = ({ ic, x, y, size, fill, opacity, clip }: { ic: PictogramIcon; x: number; y: number; size: number; fill: string; opacity?: number; clip?: string }) => {
    const g = iconOf(ic)
    const sc = size / g.viewBox
    // the clip is in chart space, so it goes on an untransformed wrapper
    const p = <path d={g.path} transform={`translate(${x} ${y}) scale(${sc})`} fill={fill} fillRule="evenodd" opacity={opacity} />
    return clip ? <g clipPath={clip}>{p}</g> : p
  }

  // readout anchor for the hovered category
  const anchor = (() => {
    if (hover == null || !width) return null
    if (!grid) {
      const y0 = rowY[hover]
      return { x: labW, y: y0 + rowHs[hover] / 2, box: { x0: 0, x1: width, y0, y1: y0 + rowHs[hover], vertical: true } }
    }
    const idx = cellCat.map((c, k) => (c === hover ? k : -1)).filter((k) => k >= 0)
    const ys = idx.map((k) => gTop + Math.floor(k / 10) * gStep)
    const y0 = ys.length ? Math.min(...ys) : gTop
    const y1 = ys.length ? Math.max(...ys) + gStep : gTop + gStep
    return { x: gX0 + gSize, y: (y0 + y1) / 2, box: { x0: gX0, x1: gX0 + gSize, y0, y1 } }
  })()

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
          {/* key: what one icon is worth */}
          <g>
            {mixed ? null : <path d={keyIcon.path} transform={`translate(8 6) scale(${16 / keyIcon.viewBox})`} fill="var(--fg-2)" fillRule="evenodd" />}
            <text x={mixed ? 8 : 30} y={18.5} className="fill-fg-2 text-[12px]">
              {mixed ? 'Each icon = ' : '= '}
              <tspan className="num fill-fg font-semibold">{grid ? '1%' : format(per)}</tspan>
              {grid ? ` of ${format(sum)} ${unitLabel}` : ` ${unitLabel}`}
            </text>
            {!grid && width >= 480 && (
              <text x={width - 8} y={18.5} textAnchor="end" className="fill-fg-3 text-[11px]">
                Last icon clipped to its fraction
              </text>
            )}
          </g>

          {!grid &&
            data.map((d, i) => {
              const u = units[i]
              const on = hover === i
              const dim = hover != null && !on
              const c = colorOf(d, i)
              const y0 = rowY[i]
              const ic = d.icon ?? icon
              const clipW = u.partial * s
              return (
                <g key={d.key ?? d.label + i} style={{ opacity: dim ? 0.4 : 1, transition: 'opacity .15s' }}>
                  {on && <rect x={2} y={y0 + 2} width={width - 4} height={rowHs[i] - 4} rx={8} fill="color-mix(in oklab, var(--accent) 7%, transparent)" />}
                  <text x={8} y={y0 + rowPad + Math.min(s, step) / 2 + 4.5} className={cn('text-[12.5px]', on ? 'fill-fg font-semibold' : 'fill-fg font-medium')}>
                    {d.label.length > 28 ? d.label.slice(0, 27) + '…' : d.label}
                  </text>
                  {i > 0 && <line x1={8} x2={width - 8} y1={y0} y2={y0} stroke="var(--border)" />}
                  {Array.from({ length: u.icons }, (_, j) => {
                    const x = labW + (j % perLine) * step
                    const y = y0 + rowPad + Math.floor(j / perLine) * step
                    const last = j === u.icons - 1 && u.partial > 0
                    return (
                      <g key={j} className="anim-fade" style={{ animationDelay: `${Math.min(j, 40) * 12 + i * 40}ms` }} {...markHover(setHover, i)}>
                        {last && (
                          <>
                            <clipPath id={`${uid}-p${i}`}>
                              <rect x={x} y={y - 1} width={Math.max(0, clipW)} height={s + 2} />
                            </clipPath>
                            {drawIcon({ ic, x, y, size: s, fill: 'var(--fg-4)', opacity: 0.28 })}
                          </>
                        )}
                        {drawIcon({ ic, x, y, size: s, fill: c, clip: last ? `url(#${uid}-p${i})` : undefined })}
                        <rect x={x - step * 0.1} y={y - step * 0.1} width={step} height={step} fill="transparent" />
                      </g>
                    )
                  })}
                  {u.icons === 0 && (
                    <text x={labW} y={y0 + rowPad + s / 2 + 4} className="fill-fg-4 text-[11px]">
                      none
                    </text>
                  )}
                  <text x={width - 8} y={y0 + rowPad + Math.min(s, step) / 2 + 4.5} textAnchor="end" className="num fill-fg text-[12.5px] font-semibold">
                    {format(d.value)}
                  </text>
                  <rect x={0} y={y0} width={labW - 4} height={rowHs[i]} fill="transparent" {...markHover(setHover, i)} />
                </g>
              )
            })}
          {!grid && nav.pos && hover != null && <rect {...ringRect(4, rowY[hover] + 3, width - 8, rowHs[hover] - 6, { rx: 8, pad: 0 })} />}

          {grid && (
            <g>
              {Array.from({ length: 100 }, (_, k) => {
                const ci = cellCat[k]
                const d = ci != null ? data[ci] : null
                const x = gX0 + (k % 10) * gStep + (gStep - gS) / 2
                const y = gTop + Math.floor(k / 10) * gStep + (gStep - gS) / 2
                const on = ci != null && hover === ci
                const dim = hover != null && !on
                return (
                  <g key={k} className="anim-fade" style={{ animationDelay: `${k * 6}ms`, opacity: dim ? 0.25 : 1, transition: 'opacity .15s' }} {...(ci != null ? markHover(setHover, ci) : {})}>
                    {drawIcon({ ic: d?.icon ?? icon, x, y, size: gS, fill: d ? colorOf(d, ci) : 'var(--fg-4)', opacity: d ? 1 : 0.3 })}
                    <rect x={gX0 + (k % 10) * gStep} y={gTop + Math.floor(k / 10) * gStep} width={gStep} height={gStep} fill="transparent" />
                  </g>
                )
              })}
              {/* legend beside (wide) or below (narrow) */}
              {data.map((d, i) => {
                const lx = side ? 8 + (i % 2) * ((width - 16) / 2) : gX0 + gSize + 24
                const ly = side ? gTop + gSize + 16 + Math.floor(i / 2) * 20 : gTop + 8 + i * 40
                const on = hover === i
                const dim = hover != null && !on
                return (
                  <g key={d.key ?? d.label + i} opacity={dim ? 0.45 : 1} {...markHover(setHover, i)} style={{ transition: 'opacity .15s' }}>
                    <rect x={lx - 4} y={ly - 6} width={side ? (width - 16) / 2 - 4 : legW} height={side ? 20 : 36} fill="transparent" />
                    <rect x={lx} y={ly} width={10} height={10} rx={2.5} fill={colorOf(d, i)} />
                    <text x={lx + 16} y={ly + 9} className={cn('text-[12.5px]', on ? 'fill-fg font-semibold' : 'fill-fg font-medium')}>
                      {d.label.length > 24 ? d.label.slice(0, 23) + '…' : d.label}
                      {side && <tspan className="num fill-fg-3 font-normal">{`  ${cells[i]}%`}</tspan>}
                    </text>
                    {!side && (
                      <text x={lx + 16} y={ly + 25} className="num fill-fg-3 text-[11.5px]">
                        <tspan className="fill-fg font-semibold">{`${cells[i]} icons`}</tspan>
                        {`  ·  ${format(d.value)}  ·  ${pct(shareOf(d))}`}
                      </text>
                    )}
                    {nav.pos && on && <rect {...ringRect(lx - 4, ly - 5, side ? (width - 16) / 2 - 4 : legW, side ? 19 : 36, { rx: 6, pad: 0 })} />}
                  </g>
                )
              })}
            </g>
          )}
        </svg>
      )}

      {hd && hover != null && anchor && (
        <Readout
          x={anchor.x}
          y={anchor.y}
          containerWidth={width}
          containerHeight={H}
          avoid={anchor.box}
          eyebrow={grid ? `${cells[hover]} of 100 icons` : `${nums.group(units[hover].exact, 2)} icons`}
          title={hd.label}
          headline={format(hd.value)}
          rows={[
            { label: 'Share of total', value: pct(shareOf(hd)), color: colorOf(hd, hover) },
            ...(grid ? [{ label: 'Grid icons', value: `${cells[hover]}%`, muted: true }] : [{ label: `Icons at ${format(per)} each`, value: `${units[hover].full}${units[hover].partial > 0 ? ` + ${nums.fixed(units[hover].partial, 2)}` : ''}`, muted: true }]),
          ]}
          foot={grid && Math.abs(cells[hover] - shareOf(hd) * 100) >= 0.05 ? 'Rounded by largest remainder so the grid holds exactly 100' : undefined}
          width={220}
        />
      )}
      {nav.pos && hd && hover != null && (
        <div className="sr-only" aria-live="polite">
          {`${hd.label}: ${format(hd.value)} ${unitLabel}, ${pct(shareOf(hd))} of total, ${grid ? `${cells[hover]} of 100 icons` : `${nums.group(units[hover].exact, 2)} icons`}`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'category', label: 'Category' },
          { key: 'value', label: 'Value', format: (v) => format(v as number) },
          { key: 'icons', label: `Icons at ${format(per)}`, format: (v) => nums.group(v as number, 2) },
          { key: 'share', label: 'Share', format: (v) => pct(v as number) },
          { key: 'gridCells', label: 'Grid icons (of 100)' },
        ]}
        rows={pictogramToRows(data, per)}
      />
      {legend && width > 0 && (
        <ExportLegend width={width} height={22} x={8} items={data.map((d, i) => ({ label: d.label, color: colorOf(d, i) }))} />
      )}
      {legend && (
        <div className="absolute inset-x-0 bottom-0 flex h-[22px] items-center gap-x-4 overflow-hidden px-2 text-[11.5px] whitespace-nowrap text-fg-3">
          {data.map((d, i) => (
            <span key={d.key ?? d.label + i} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px]" style={{ background: colorOf(d, i) }} />
              {d.label}
            </span>
          ))}
          {width >= 640 && <span className="ml-auto">{grid ? 'Each icon = 1% · largest-remainder rounding' : `Each icon = ${format(per)} ${unitLabel}`}</span>}
        </div>
      )}
    </div>
  )
}
