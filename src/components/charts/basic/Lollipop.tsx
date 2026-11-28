import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartTooltip, bandScale, extent, formatter, linearScale } from './core'
import { PLOT_FOCUS, tickFormat, autoFormat, crisp, emptyState, fitLabel, gridX, ink, signed, textW, tint, useActive, useFontsReady, tipRows } from './util-b'

export interface LollipopDatum {
  label: string
  value: number
  /** Overrides the chart colour for this item. */
  color?: string
}

export interface LollipopProps {
  data: LollipopDatum[]
  /** `horizontal` (default) lists categories as rows; `vertical` as columns. */
  orientation?: 'horizontal' | 'vertical'
  sort?: 'desc' | 'asc' | 'none'
  /** Value the stems grow from. Anything other than 0 turns the chart into a deviation plot. */
  baseline?: number
  /** Caption for the baseline, e.g. "SLA 8 h" or "Company average". */
  baselineLabel?: string
  /** Label(s) to emphasise; the rest recede to neutral. */
  highlight?: string | string[]
  color?: string
  /** Colour for values below the baseline (defaults to `color`). */
  belowColor?: string
  showValues?: boolean
  /** Show the rank before each label (horizontal only). */
  rank?: boolean
  /** Total height. Horizontal charts derive it from `rowHeight` when omitted. */
  height?: number
  rowHeight?: number
  /** Name of the measure, used in the readout and the data table. */
  valueLabel?: string
  locale?: string
  /** ISO currency code; when set, values are formatted as money. */
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Rows for CSV export or a data table: one per item, in the order given. */
export function lollipopToRows(data: LollipopDatum[], baseline = 0) {
  return data.map((d) => ({ label: d.label, value: d.value, ...(baseline !== 0 ? { vsBaseline: d.value - baseline } : {}) }))
}

/**
 * Lollipop chart: a thin stem and a dot per category, a lighter alternative to
 * bars for ranked values. Sorted, with direct value labels, optional rank,
 * highlighted items and a baseline other than zero (stems then show the
 * deviation, coloured by side). Horizontal or vertical.
 * Data: `{ label, value, color? }[]`.
 */
export function Lollipop({
  data,
  orientation = 'horizontal',
  sort = 'desc',
  baseline = 0,
  baselineLabel,
  highlight,
  color = 'var(--accent)',
  belowColor,
  showValues = true,
  rank = false,
  height,
  rowHeight = 30,
  valueLabel = 'Value',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Lollipop chart',
}: LollipopProps) {
  useFontsReady()
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const fmt = format ?? autoFormat(f, data.map((d) => d.value), currency, locale)
  const horizontal = orientation === 'horizontal'
  const tfmt = tickFormat(f, fmt)

  const rows = sort === 'none' ? data : [...data].sort((a, b) => (sort === 'desc' ? b.value - a.value : a.value - b.value))
  const n = rows.length
  const hl = highlight == null ? null : new Set(Array.isArray(highlight) ? highlight : [highlight])
  const colorOf = (d: LollipopDatum) => d.color ?? (d.value < baseline ? (belowColor ?? color) : color)
  const [lo, hi] = extent([...rows.map((d) => d.value), baseline])
  const anyBelow = rows.some((d) => d.value < baseline)
  const anyAbove = rows.some((d) => d.value >= baseline)
  const valW = showValues ? Math.max(0, ...rows.map((d) => textW(fmt(d.value), 11.5, 600, true))) + 14 : 10

  /* ---------- geometry ---------- */
  const topPad = horizontal ? (baselineLabel ? 24 : 6) : 24
  const axisH = horizontal ? 26 : 30
  const H = horizontal ? (height ?? topPad + n * rowHeight + axisH) : (height ?? 320)
  const rowH = horizontal ? (H - topPad - axisH) / Math.max(1, n) : 0

  // horizontal
  const rankW = rank ? textW(String(n), 11, 400, true) + 12 : 0
  const labelMax = Math.min(190, width * 0.34)
  const labelW = Math.min(labelMax, Math.max(0, ...rows.map((d) => textW(d.label, 12.5, 500))))
  const gutter = rankW + labelW + 16
  const hx0 = gutter + (anyBelow && baseline !== 0 ? valW : 0)
  const hx1 = Math.max(hx0 + 20, width - (anyAbove ? valW : 8) - 2)
  const xs = linearScale([lo, hi], [hx0, hx1], { zero: baseline === 0, ticks: Math.max(2, Math.min(6, Math.floor((hx1 - hx0) / 84))) })

  // vertical
  const ys = linearScale([lo, hi], [H - axisH - (!horizontal && anyBelow && showValues ? 18 : 0), topPad], { zero: baseline === 0, ticks: Math.max(2, Math.min(6, Math.floor((H - axisH - topPad) / 52))) })
  const padL = Math.max(...ys.ticks.map((t) => textW(tfmt(t), 11, 400, true))) + 14
  const band = bandScale(n, [padL + 6, Math.max(padL + 26, width - 6)], 0)

  const { active, pointer, keys } = useActive(ref, n, (p) => {
    if (horizontal) {
      if (p.y < topPad || p.y >= topPad + rowH * n) return null
      return Math.floor((p.y - topPad) / rowH)
    }
    if (p.x < padL || p.y > H) return null
    return band.indexAt(p.x)
  })

  if (!n) return emptyState(emptyLabel, height ?? 200)

  const rowsOut = lollipopToRows(rows, baseline)
  const table = (
    <ChartDataTable
      caption={ariaLabel}
      columns={[
        { key: 'label', label: 'Category' },
        { key: 'value', label: valueLabel, format: (v) => fmt(v as number) },
        ...(baseline !== 0 ? [{ key: 'vsBaseline', label: `vs ${baselineLabel ?? fmt(baseline)}`, format: (v: unknown) => signed(v as number, fmt) }] : []),
      ]}
      rows={rowsOut}
    />
  )

  const a = active != null ? rows[active] : null
  const readout = a
    ? [
        { label: valueLabel, value: fmt(a.value), color: colorOf(a) },
        ...(baseline !== 0 ? [{ label: `vs ${baselineLabel ?? fmt(baseline)}`, value: signed(a.value - baseline, fmt), strong: false }] : []),
        ...(sort !== 'none' ? [{ label: 'Rank', value: `${active! + 1} / ${n}`, strong: false }] : []),
      ]
    : []

  const muted = (d: LollipopDatum) => hl != null && !hl.has(d.label)

  return (
    <div role="figure" aria-label={ariaLabel} className={cn('w-full', className)}>
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. Use the arrow keys to read each value.`}
        className={cn('relative w-full select-none', PLOT_FOCUS)}
        style={{ height: H, ...pointer.style }}
      >
        {width > 0 && horizontal && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {gridX(xs, topPad, topPad + rowH * n + 4)}
            {/* baseline */}
            {baseline !== 0 && <line x1={crisp(xs(baseline))} x2={crisp(xs(baseline))} y1={topPad - 4} y2={topPad + rowH * n + 4} stroke="var(--fg-3)" />}
            {baselineLabel && (
              <text x={xs(baseline)} y={11} textAnchor={xs(baseline) - hx0 < 40 ? 'start' : 'middle'} className="fill-fg-2 text-[11px] font-medium">
                {baselineLabel}
              </text>
            )}
            {rows.map((d, i) => {
              const cy = topPad + rowH * (i + 0.5)
              const c = colorOf(d)
              const on = active === i
              const dim = muted(d) && !on
              const strong = on || (hl != null && hl.has(d.label))
              const xb = xs(baseline)
              const xv = xs(d.value)
              const right = d.value >= baseline
              const mark = dim ? 'var(--fg-4)' : c
              return (
                <g key={d.label + i}>
                  <rect x={0} y={cy - rowH / 2 + 1} width={width} height={Math.max(0, rowH - 2)} rx={8} fill={on ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
                  {rank && (
                    <text x={6} y={cy + 4} className="num fill-fg-4 text-[11px]">
                      {i + 1}
                    </text>
                  )}
                  <text x={gutter - 16} y={cy + 4} textAnchor="end" className={cn('text-[12.5px]', strong ? 'fill-fg font-medium' : 'fill-fg-2')}>
                    {fitLabel(d.label, labelW + 1, 12.5, 500)}
                  </text>
                  <rect
                    x={Math.min(xb, xv)}
                    y={cy - 1}
                    width={Math.max(0, Math.abs(xv - xb))}
                    height={2}
                    rx={1}
                    fill={mark}
                    opacity={dim ? 0.7 : 1}
                    className="anim-grow-x"
                    style={{ transformBox: 'fill-box', transformOrigin: right ? 'left' : 'right', animationDelay: `${i * 28}ms` }}
                  />
                  <g className="anim-fade" style={{ animationDelay: `${320 + i * 28}ms` }}>
                    {strong && <circle cx={xv} cy={cy} r={10.5} fill={tint(c, 16)} />}
                    <circle cx={xv} cy={cy} r={strong ? 6 : 5} fill={mark} stroke="var(--surface)" strokeWidth={on ? 0 : 1.5} />
                    {showValues && (
                      <text
                        x={right ? xv + 12 : xv - 12}
                        y={cy + 4}
                        textAnchor={right ? 'start' : 'end'}
                        className={cn('num text-[11.5px]', strong ? 'font-semibold' : 'font-medium')}
                        fill={dim ? 'var(--fg-3)' : hl != null && strong ? ink(c, 70) : 'var(--fg)'}
                      >
                        {fmt(d.value)}
                      </text>
                    )}
                  </g>
                </g>
              )
            })}
            <AxisX y={H - 7} labels={xs.ticks.map((t) => ({ x: xs(t), text: tfmt(t) }))} minGap={14} />
          </svg>
        )}

        {width > 0 && !horizontal && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            <AxisY scale={ys} x0={padL} x1={width} format={tfmt} />
            {baseline !== 0 && (
              <g>
                <line x1={padL} x2={width} y1={crisp(ys(baseline))} y2={crisp(ys(baseline))} stroke="var(--fg-3)" />
                {baselineLabel && (
                  <text x={width - 2} y={ys(baseline) - 6} textAnchor="end" className="fill-fg-2 text-[11px] font-medium" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
                    {baselineLabel}
                  </text>
                )}
              </g>
            )}
            {rows.map((d, i) => {
              const cx = Math.round(band(i) + band.bandwidth / 2)
              const c = colorOf(d)
              const on = active === i
              const dim = muted(d) && !on
              const strong = on || (hl != null && hl.has(d.label))
              const yb = ys(baseline)
              const yv = ys(d.value)
              const up = d.value >= baseline
              const mark = dim ? 'var(--fg-4)' : c
              const text = fmt(d.value)
              const fits = textW(text, 11.5, 600, true) + 6 <= band.step
              return (
                <g key={d.label + i}>
                  <rect x={band(i) + 2} y={topPad - 20} width={Math.max(0, band.step - 4)} height={H - axisH - topPad + 24} rx={8} fill={on ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
                  <rect
                    x={cx - 1}
                    y={Math.min(yb, yv)}
                    width={2}
                    height={Math.max(0, Math.abs(yv - yb))}
                    rx={1}
                    fill={mark}
                    opacity={dim ? 0.7 : 1}
                    className="anim-grow-y"
                    style={{ transformBox: 'fill-box', transformOrigin: up ? 'bottom' : 'top', animationDelay: `${i * 28}ms` }}
                  />
                  <g className="anim-fade" style={{ animationDelay: `${320 + i * 28}ms` }}>
                    {strong && <circle cx={cx} cy={yv} r={10.5} fill={tint(c, 16)} />}
                    <circle cx={cx} cy={yv} r={strong ? 6 : 5} fill={mark} stroke="var(--surface)" strokeWidth={on ? 0 : 1.5} />
                    {showValues && (fits || strong) && (
                      <text
                        x={cx}
                        y={up ? yv - 12 : yv + 20}
                        textAnchor="middle"
                        className={cn('num text-[11.5px]', strong ? 'font-semibold' : 'font-medium')}
                        fill={dim ? 'var(--fg-3)' : hl != null && strong ? ink(c, 70) : 'var(--fg)'}
                        stroke="var(--surface)"
                        strokeWidth={on ? 0 : 3}
                        paintOrder="stroke"
                      >
                        {text}
                      </text>
                    )}
                  </g>
                </g>
              )
            })}
            <AxisX y={H - 9} labels={rows.map((d, i) => ({ x: band(i) + band.bandwidth / 2, text: fitLabel(d.label, band.step - 8, 11) }))} minGap={4} charWidth={5.6} />
          </svg>
        )}

        {a && active != null && width > 0 && (
          <ChartTooltip
            x={horizontal ? Math.max(xs(a.value), xs(baseline)) + 2 : band(active) + band.bandwidth / 2 + 4}
            y={horizontal ? topPad + rowH * (active + 0.5) : Math.max(60, ys(a.value))}
            containerWidth={width}
            title={a.label}
            rows={tipRows(readout)}
          />
        )}
      </div>
      {table}
    </div>
  )
}
