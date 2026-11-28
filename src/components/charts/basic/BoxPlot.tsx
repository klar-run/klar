import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartTooltip, PALETTE, bandScale, extent, formatter, linearScale } from './core'
import { PLOT_FOCUS, tickFormat, autoFormat, crisp, emptyState, fitLabel, gridX, quantileSorted, textW, tint, useActive, useFontsReady, tipRows } from './util-b'

export interface BoxPlotGroup {
  label: string
  /** Raw observations; the chart computes the statistics. */
  values: number[]
  color?: string
}

export interface BoxPlotStats {
  n: number
  min: number
  max: number
  q1: number
  median: number
  q3: number
  iqr: number
  mean: number
  /** Whisker ends: the furthest observations within `k` × IQR of the box. */
  whiskerLow: number
  whiskerHigh: number
  outliers: number[]
}

/** Five-number summary with Tukey whiskers (default 1.5 × IQR) and outliers. Quartiles use linear interpolation (R type 7). */
export function boxPlotStats(values: number[], k = 1.5): BoxPlotStats | null {
  const s = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (!s.length) return null
  const q1 = quantileSorted(s, 0.25)
  const median = quantileSorted(s, 0.5)
  const q3 = quantileSorted(s, 0.75)
  const iqr = q3 - q1
  const loFence = q1 - k * iqr
  const hiFence = q3 + k * iqr
  let whiskerLow = q1
  let whiskerHigh = q3
  const outliers: number[] = []
  for (const v of s) {
    if (v < loFence || v > hiFence) outliers.push(v)
    else {
      if (v < whiskerLow) whiskerLow = v
      if (v > whiskerHigh) whiskerHigh = v
    }
  }
  return { n: s.length, min: s[0], max: s[s.length - 1], q1, median, q3, iqr, mean: s.reduce((a, b) => a + b, 0) / s.length, whiskerLow, whiskerHigh, outliers }
}

/** Rows for CSV export: the computed statistics per group. */
export function boxPlotToRows(groups: BoxPlotGroup[], whisker = 1.5) {
  return groups.map((g) => {
    const s = boxPlotStats(g.values, whisker)
    return {
      group: g.label,
      n: s?.n ?? 0,
      whiskerLow: s?.whiskerLow ?? null,
      q1: s?.q1 ?? null,
      median: s?.median ?? null,
      mean: s?.mean ?? null,
      q3: s?.q3 ?? null,
      whiskerHigh: s?.whiskerHigh ?? null,
      outliers: s?.outliers.length ?? 0,
    }
  })
}

export interface BoxPlotProps {
  groups: BoxPlotGroup[]
  orientation?: 'vertical' | 'horizontal'
  /** Whisker reach as a multiple of the IQR. */
  whisker?: number
  showMean?: boolean
  showOutliers?: boolean
  /** Sample size under each group label. */
  showN?: boolean
  /** Median value printed for each group. */
  showMedian?: boolean
  /** One colour for every box; otherwise each group uses its own or the palette's first colour. */
  color?: string
  /** Colour each group from the categorical palette. */
  colorByGroup?: boolean
  /** A value to mark across all groups (a target, a limit). */
  reference?: number
  referenceLabel?: string
  /** Unit appended in the readout, e.g. "ms". */
  unit?: string
  /** Vertical: total height. Horizontal: derived from `rowHeight` when omitted. */
  height?: number
  rowHeight?: number
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/**
 * Box plot: one box per group showing the median, the interquartile range and
 * Tukey whiskers (1.5 × IQR), with outliers as dots, an optional mean marker,
 * sample sizes and the median printed per group. Statistics are computed from
 * the raw values. Vertical or horizontal.
 * Data: `{ label, values: number[], color? }[]`.
 *
 * Each outlier is one SVG mark; past ~1,500 outliers in total the chart draws an
 * evenly spaced sample per group so it stays responsive.
 */
export function BoxPlot({
  groups,
  orientation = 'vertical',
  whisker = 1.5,
  showMean = true,
  showOutliers = true,
  showN = true,
  showMedian = true,
  color,
  colorByGroup = false,
  reference,
  referenceLabel,
  unit,
  height,
  rowHeight = 46,
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Box plot',
}: BoxPlotProps) {
  useFontsReady()
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const vertical = orientation === 'vertical'

  const stats = useMemo(() => groups.map((g) => boxPlotStats(g.values, whisker)), [groups, whisker])
  const n = groups.length
  const all = stats.flatMap((s) => (s ? [s.min, s.max] : []))
  const fmt = format ?? autoFormat(f, [...all.map((v) => Math.round(v * 10) / 10)], currency, locale)
  const tfmt = tickFormat(f, fmt)
  const withUnit = (v: number) => (unit ? `${fmt(v)} ${unit}` : fmt(v))
  const colorOf = (i: number) => groups[i].color ?? (colorByGroup ? PALETTE[i % PALETTE.length] : (color ?? 'var(--accent)'))
  const [lo, hi] = extent(reference != null ? [...all, reference] : all)
  const padV = (hi - lo) * 0.04 || 1

  const totalOut = stats.reduce((s, q) => s + (q?.outliers.length ?? 0), 0)
  const outCap = totalOut > 1500 ? Math.max(20, Math.floor(1500 / Math.max(1, n))) : Infinity
  const sample = (xs: number[]) => (xs.length <= outCap ? xs : xs.filter((_, i) => i % Math.ceil(xs.length / outCap) === 0))

  /* ---------- geometry ---------- */
  const headH = showMedian ? 26 : 10
  const axisH = vertical ? (showN ? 42 : 28) : 26
  const H = vertical ? (height ?? 360) : (height ?? headH + n * rowHeight + axisH)
  const rowH = vertical ? 0 : (H - headH - axisH) / Math.max(1, n)

  const ys = linearScale([lo - padV, hi + padV], [H - axisH, headH], { ticks: Math.max(2, Math.min(7, Math.floor((H - axisH - headH) / 50))) })
  const padL = Math.max(textW('Median', 10.5), ...ys.ticks.map((t) => textW(tfmt(t), 11, 400, true))) + 14
  const band = bandScale(n, [padL + 4, Math.max(padL + 30, width - 4)], 0)

  const labelW = Math.min(Math.min(180, width * 0.3), Math.max(0, ...groups.map((g) => textW(g.label, 12.5, 500))))
  const medW = showMedian ? Math.max(textW('Median', 10.5), ...stats.map((s) => (s ? textW(fmt(s.median), 11.5, 600, true) : 0))) + 14 : 4
  const hx0 = labelW + 18
  const hx1 = Math.max(hx0 + 30, width - medW)
  const xs = linearScale([lo - padV, hi + padV], [hx0, hx1], { ticks: Math.max(2, Math.min(7, Math.floor((hx1 - hx0) / 80))) })

  const { active, pointer, keys } = useActive(ref, n, (p) => {
    if (vertical) return p.x < padL ? null : band.indexAt(p.x)
    if (p.y < headH || p.y >= headH + rowH * n) return null
    return Math.floor((p.y - headH) / rowH)
  })

  if (!n || !all.length) return emptyState(emptyLabel, height ?? 220)

  const v = vertical ? ys : xs
  const bw = vertical ? Math.max(10, Math.min(64, Math.round(band.step * 0.4))) : Math.max(10, Math.min(22, rowH * 0.5))

  /** Draws one box in "along / across" coordinates so both orientations share the geometry. */
  const box = (i: number) => {
    const s = stats[i]
    const c = colorOf(i)
    const on = active === i
    const dim = active != null && !on
    const mid = vertical ? Math.round(band(i) + band.step / 2) : Math.round(headH + rowH * (i + 0.5))
    const P = (along: number, across: number): [number, number] => (vertical ? [across, along] : [along, across])
    const ln = (a0: number, c0: number, a1: number, c1: number, key: string, sw = 1.25, col = c) => {
      const [x1, y1] = P(a0, c0)
      const [x2, y2] = P(a1, c1)
      return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={sw} strokeLinecap="round" />
    }
    if (!s) {
      const [tx, ty] = P((v.range[0] + v.range[1]) / 2, mid)
      return (
        <text key={i} x={tx} y={ty + 4} textAnchor="middle" className="fill-fg-4 text-[11px]">
          –
        </text>
      )
    }
    const aQ1 = v(s.q1)
    const aQ3 = v(s.q3)
    const [bx, by] = P(Math.min(aQ1, aQ3), mid - bw / 2)
    const bLen = Math.max(1, Math.abs(aQ3 - aQ1))
    const cm = mid + 0.5
    const [mx, my] = P(v(s.mean), cm)
    return (
      <g key={i} opacity={dim ? 0.45 : 1} style={{ transition: 'opacity .15s' }}>
        <g className="anim-fade" style={{ animationDelay: `${i * 50}ms` }}>
          {ln(v(s.whiskerLow), cm, aQ1, cm, 'wl')}
          {ln(aQ3, cm, v(s.whiskerHigh), cm, 'wh')}
          {ln(v(s.whiskerLow), mid - bw * 0.22, v(s.whiskerLow), mid + bw * 0.22, 'cl')}
          {ln(v(s.whiskerHigh), mid - bw * 0.22, v(s.whiskerHigh), mid + bw * 0.22, 'ch')}
          <rect
            x={bx}
            y={by}
            width={vertical ? bw : bLen}
            height={vertical ? bLen : bw}
            rx={3}
            fill={tint(c, on ? 26 : 16)}
            stroke={c}
            strokeWidth={1.5}
            style={{ transition: 'fill .15s' }}
          />
          {ln(v(s.median), mid - bw / 2, v(s.median), mid + bw / 2, 'md', 2.5)}
          {showOutliers &&
            sample(s.outliers).map((o, j) => {
              const [ox, oy] = P(v(o), cm)
              return <circle key={j} cx={ox} cy={oy} r={2.6} fill={tint(c, 22)} stroke={c} strokeWidth={1} />
            })}
          {showMean && <rect x={mx - 2.8} y={my - 2.8} width={5.6} height={5.6} transform={`rotate(45 ${mx} ${my})`} fill="var(--surface)" stroke="var(--fg)" strokeWidth={1.3} />}
        </g>
      </g>
    )
  }

  const a = active != null ? stats[active] : null

  return (
    <div role="figure" aria-label={ariaLabel} className={cn('w-full', className)}>
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. Use the arrow keys to read each group.`}
        className={cn('relative w-full select-none', PLOT_FOCUS)}
        style={{ height: H, ...pointer.style }}
      >
        {width > 0 && vertical && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {groups.map((g, i) => (
              <rect key={g.label + i} x={band(i) + 3} y={0} width={Math.max(0, band.step - 6)} height={H} rx={8} fill={active === i ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
            ))}
            <AxisY scale={ys} x0={padL} x1={width} format={tfmt} />
            {showMedian && (
              <text x={padL - 10} y={13} textAnchor="end" className="fill-fg-4 text-[10.5px]">
                Median
              </text>
            )}
            {reference != null && (
              <g>
                <line x1={padL} x2={width} y1={crisp(ys(reference))} y2={crisp(ys(reference))} stroke="var(--fg-3)" strokeDasharray="5 3" />
                {referenceLabel && (
                  <text x={width - 2} y={ys(reference) - 6} textAnchor="end" className="fill-fg-2 text-[11px] font-medium" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
                    {referenceLabel}
                  </text>
                )}
              </g>
            )}
            {groups.map((_, i) => box(i))}
            {showMedian &&
              stats.map((s, i) =>
                s ? (
                  <text key={i} x={band(i) + band.step / 2} y={13} textAnchor="middle" className={cn('num text-[11.5px] font-semibold', active === i ? 'fill-fg' : 'fill-fg-2')}>
                    {fmt(s.median)}
                  </text>
                ) : null,
              )}
            <AxisX y={H - axisH + 18} labels={groups.map((g, i) => ({ x: band(i) + band.step / 2, text: fitLabel(g.label, band.step - 8, 11) }))} minGap={4} charWidth={5.6} />
            {showN &&
              stats.map((s, i) => (
                <text key={i} x={band(i) + band.step / 2} y={H - axisH + 33} textAnchor="middle" className="num fill-fg-4 text-[10.5px]">
                  n = {f.number(s?.n ?? 0)}
                </text>
              ))}
          </svg>
        )}

        {width > 0 && !vertical && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {groups.map((g, i) => (
              <rect key={g.label + i} x={0} y={headH + rowH * i + 1} width={width} height={Math.max(0, rowH - 2)} rx={8} fill={active === i ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
            ))}
            {gridX(xs, headH, headH + rowH * n, { solidFirst: false })}
            {showMedian && (
              <text x={width - 4} y={13} textAnchor="end" className="fill-fg-4 text-[10.5px]">
                Median
              </text>
            )}
            {reference != null && (
              <g>
                <line x1={crisp(xs(reference))} x2={crisp(xs(reference))} y1={headH - 4} y2={headH + rowH * n} stroke="var(--fg-3)" strokeDasharray="5 3" />
                {referenceLabel && (
                  <text x={xs(reference)} y={13} textAnchor="middle" className="fill-fg-2 text-[11px] font-medium">
                    {referenceLabel}
                  </text>
                )}
              </g>
            )}
            {groups.map((g, i) => {
              const cy = headH + rowH * (i + 0.5)
              return (
                <g key={g.label + i}>
                  <text x={8} y={cy + (showN ? -1 : 4)} className={cn('text-[12.5px]', active === i ? 'fill-fg font-medium' : 'fill-fg-2')}>
                    {fitLabel(g.label, labelW + 1, 12.5, 500)}
                  </text>
                  {showN && (
                    <text x={8} y={cy + 13} className="num fill-fg-4 text-[10.5px]">
                      n = {f.number(stats[i]?.n ?? 0)}
                    </text>
                  )}
                  {showMedian && stats[i] && (
                    <text x={width - 4} y={cy + 4} textAnchor="end" className={cn('num text-[11.5px] font-semibold', active === i ? 'fill-fg' : 'fill-fg-2')}>
                      {fmt(stats[i]!.median)}
                    </text>
                  )}
                </g>
              )
            })}
            {groups.map((_, i) => box(i))}
            <AxisX y={H - 7} labels={xs.ticks.map((t) => ({ x: xs(t), text: tfmt(t) }))} minGap={14} />
          </svg>
        )}

        {a && active != null && width > 0 && (
          <ChartTooltip
            x={vertical ? band(active) + band.step / 2 + bw / 2 : xs(a.q3)}
            y={vertical ? Math.max(110, Math.min(H - 110, ys(a.median))) : headH + rowH * (active + 0.5)}
            containerWidth={width}
            width={184}
            title={`${groups[active].label} · n = ${f.number(a.n)}`}
            rows={tipRows([
              { label: 'Upper whisker', value: withUnit(a.whiskerHigh), strong: false },
              { label: 'Upper quartile', value: withUnit(a.q3), strong: false },
              { label: 'Median', value: withUnit(a.median), color: colorOf(active) },
              { label: 'Lower quartile', value: withUnit(a.q1), strong: false },
              { label: 'Lower whisker', value: withUnit(a.whiskerLow), strong: false },
              ...(showMean ? [{ label: 'Mean', value: withUnit(a.mean), strong: false }] : []),
            ])}
            footer={a.outliers.length ? `${f.number(a.outliers.length)} outlier${a.outliers.length === 1 ? '' : 's'}, up to ${withUnit(a.max)}` : 'No outliers'}
          />
        )}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'group', label: 'Group' },
          { key: 'n', label: 'n' },
          ...(['whiskerLow', 'q1', 'median', 'mean', 'q3', 'whiskerHigh'] as const).map((k) => ({
            key: k,
            label: { whiskerLow: 'Lower whisker', q1: 'Lower quartile', median: 'Median', mean: 'Mean', q3: 'Upper quartile', whiskerHigh: 'Upper whisker' }[k],
            format: (x: unknown) => (x == null ? '–' : withUnit(x as number)),
          })),
          { key: 'outliers', label: 'Outliers' },
        ]}
        rows={boxPlotToRows(groups, whisker)}
      />
    </div>
  )
}
