import { useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, ChartLegend, ChartTooltip, formatter, linearScale } from './core'
import { PLOT_FOCUS, autoFormat, crisp, emptyState, fitLabel, gridX, ink, over, signed, textW, useActive, useFontsReady, tipRows } from './util-b'

export interface DivergingCategory {
  id: string
  label: string
  color?: string
}

export interface DivergingRow {
  label: string
  /**
   * One value per category, ordered from the most negative category to the most
   * positive. Without categories: a single signed value.
   */
  values: number[]
}

export interface DivergingBarProps {
  rows: DivergingRow[]
  /**
   * Ordered negative → positive (e.g. Strongly disagree … Strongly agree). Omit for
   * plain signed bars centred on zero.
   */
  categories?: DivergingCategory[]
  /** Whether the middle category is neutral and straddles the centre. Defaults to true for an odd count. */
  neutral?: boolean
  /** Show each row as shares of its total (default when categories are given). */
  normalize?: boolean
  sort?: 'none' | 'positive' | 'negative' | 'net'
  rowHeight?: number
  barSize?: number
  /** Labels inside segments (stacked) or at bar ends (signed). */
  showValues?: boolean
  /** Negative and positive totals at the two ends of each row. */
  showTotals?: boolean
  legend?: boolean
  /** Captions for the two sides, e.g. ['Disagree', 'Agree']. */
  sideLabels?: [string, string]
  positiveColor?: string
  negativeColor?: string
  neutralColor?: string
  /** Name of the net figure in the readout (positive minus negative). */
  netLabel?: string
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Rows for CSV export: one per row with a column per category (or `value` for signed data). */
export function divergingBarToRows(rows: DivergingRow[], categories?: DivergingCategory[]) {
  return rows.map((r) => {
    const out: Record<string, unknown> = { label: r.label }
    if (categories && categories.length > 1) categories.forEach((c, i) => (out[c.id] = r.values[i] ?? 0))
    else out.value = r.values[0] ?? 0
    return out
  })
}

interface Seg {
  k: number
  v0: number
  v1: number
  value: number
  share: number
  side: -1 | 0 | 1
}

/**
 * Diverging bar chart. With `categories` it stacks each row's answers around a
 * centre line, negative categories to the left and positive to the right, with a
 * neutral middle category straddling the centre (Likert scales, sentiment,
 * detractors vs promoters). Without categories it draws one signed bar per row
 * around zero. Row labels, in-bar shares, side totals, a legend that highlights a
 * category, and a per-row readout.
 * Data: `rows: { label, values[] }[]`, `categories: { id, label, color? }[]`.
 */
export function DivergingBar({
  rows,
  categories,
  neutral,
  normalize,
  sort = 'none',
  rowHeight = 36,
  barSize = 20,
  showValues = true,
  showTotals = true,
  legend = true,
  sideLabels,
  positiveColor = 'var(--blue)',
  negativeColor = 'var(--red)',
  neutralColor = 'var(--surface-4)',
  netLabel = 'Net',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Diverging bar chart',
}: DivergingBarProps) {
  useFontsReady()
  const [ref, { width }] = useMeasure()
  const [legendCat, setLegendCat] = useState<string | null>(null)
  const f = formatter(locale, currency)

  const stacked = !!categories && categories.length > 1
  const k = stacked ? categories!.length : 1
  const hasNeutral = stacked && (neutral ?? k % 2 === 1)
  const negCount = stacked ? Math.floor(k / 2) : 0
  const norm = stacked && (normalize ?? true)
  const fmtRaw = format ?? autoFormat(f, rows.flatMap((r) => r.values), currency, locale)
  const fmt = norm ? (v: number) => f.percent(v, 0) : fmtRaw

  const catColor = (i: number) => {
    if (!stacked) return positiveColor
    const c = categories![i]
    if (c.color) return c.color
    if (hasNeutral && i === negCount) return neutralColor
    const posStart = negCount + (hasNeutral ? 1 : 0)
    const posCount = k - posStart
    if (i < negCount) return over(negativeColor, negCount === 1 ? 100 : 46 + (54 * (negCount - 1 - i)) / (negCount - 1))
    return over(positiveColor, posCount === 1 ? 100 : 46 + (54 * (i - posStart)) / (posCount - 1))
  }
  const catInk = (i: number) => {
    if (!stacked) return 'var(--accent-fg)'
    if (hasNeutral && i === negCount) return 'var(--fg-2)'
    const posStart = negCount + (hasNeutral ? 1 : 0)
    const strength = i < negCount ? (negCount === 1 ? 1 : (negCount - 1 - i) / (negCount - 1)) : k - posStart === 1 ? 1 : (i - posStart) / (k - posStart - 1)
    return strength > 0.6 ? 'var(--accent-fg)' : ink(i < negCount ? negativeColor : positiveColor, 45)
  }

  const built = rows.map((r) => {
    const total = stacked ? r.values.reduce((s, v) => s + Math.max(0, v || 0), 0) || 1 : 1
    const val = (i: number) => Math.max(0, r.values[i] || 0) / (norm ? total : 1)
    const segs: Seg[] = []
    let neg = 0
    let pos = 0
    if (!stacked) {
      const v = r.values[0] || 0
      segs.push({ k: 0, v0: Math.min(0, v), v1: Math.max(0, v), value: v, share: 1, side: v < 0 ? -1 : 1 })
      if (v < 0) neg = -v
      else pos = v
    } else {
      const mid = hasNeutral ? val(negCount) : 0
      let cur = -mid / 2
      for (let i = negCount - 1; i >= 0; i--) {
        const v = val(i)
        segs.push({ k: i, v0: cur - v, v1: cur, value: r.values[i] || 0, share: (r.values[i] || 0) / total, side: -1 })
        cur -= v
        neg += v
      }
      if (hasNeutral) segs.push({ k: negCount, v0: -mid / 2, v1: mid / 2, value: r.values[negCount] || 0, share: (r.values[negCount] || 0) / total, side: 0 })
      cur = mid / 2
      for (let i = negCount + (hasNeutral ? 1 : 0); i < k; i++) {
        const v = val(i)
        segs.push({ k: i, v0: cur, v1: cur + v, value: r.values[i] || 0, share: (r.values[i] || 0) / total, side: 1 })
        cur += v
        pos += v
      }
    }
    const left = Math.min(0, ...segs.map((s) => s.v0))
    const right = Math.max(0, ...segs.map((s) => s.v1))
    return { r, segs, neg, pos, left, right, total }
  })
  if (sort !== 'none') built.sort((a, b) => (sort === 'positive' ? b.pos - a.pos : sort === 'negative' ? b.neg - a.neg : b.pos - b.neg - (a.pos - a.neg)))

  const n = built.length
  const maxSide = Math.max(1e-9, ...built.map((b) => Math.max(-b.left, b.right)))
  const totW = showTotals || !stacked ? Math.max(0, ...built.flatMap((b) => [textW(fmt(b.neg), 11.5, 600, true), textW(fmt(b.pos), 11.5, 600, true)])) + 12 : 4

  const topPad = sideLabels ? 24 : 6
  const axisH = 26
  const H = topPad + n * rowHeight + axisH
  const labelW = Math.min(Math.min(220, width * 0.36), Math.max(0, ...built.map((b) => textW(b.r.label, 12.5, 500))))
  const x0 = labelW + 16 + totW
  const x1 = Math.max(x0 + 40, width - totW - 2)
  const dom: [number, number] = stacked ? [-maxSide, maxSide] : [Math.min(0, ...built.map((b) => b.left)), Math.max(0, ...built.map((b) => b.right))]
  const xs = linearScale(dom, [x0, x1], { zero: true, ticks: Math.max(2, Math.min(8, Math.floor((x1 - x0) / 70))) })
  // Keep a stacked axis symmetric after rounding to nice ticks.
  const sym = Math.min(Math.max(-xs.domain[0], xs.domain[1]), maxSide * 1.06)
  const x = stacked ? linearScale([-sym, sym], [x0, x1], { nice: false, ticks: Math.max(2, Math.min(8, Math.floor((x1 - x0) / 70))) }) : xs
  const cx = x(0)

  const { active, point, pointer, keys } = useActive(ref, n, (p) => {
    if (p.y < topPad || p.y >= topPad + rowHeight * n) return null
    return Math.floor((p.y - topPad) / rowHeight)
  })
  const hoverSeg = active != null && point ? built[active].segs.find((s) => point.x >= x(s.v0) && point.x <= x(s.v1)) : undefined
  const focusCat = legendCat ?? (hoverSeg && stacked ? categories![hoverSeg.k].id : null)

  if (!n) return emptyState(emptyLabel, 200)

  const a = active != null ? built[active] : null
  const net = (b: (typeof built)[number]) => b.pos - b.neg
  const pts = (v: number) => (norm ? signed(v * 100, (q) => f.number(q, 0)) + ' pts' : signed(v, fmtRaw))

  return (
    <div role="figure" aria-label={ariaLabel} className={cn('w-full', className)}>
      {legend && stacked && (
        <ChartLegend
          className="mb-3"
          items={categories!.map((c, i) => ({ id: c.id, label: c.label, color: catColor(i), mark: 'bar' as const }))}
          active={focusCat}
          onHover={setLegendCat}
        />
      )}
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. Use the arrow keys to read each row.`}
        className={cn('relative w-full select-none', PLOT_FOCUS)}
        style={{ height: H, ...pointer.style }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {gridX(x, topPad, topPad + rowHeight * n + 4)}
            {sideLabels && (
              <g className="text-[11px] font-medium">
                <text x={cx - 10} y={11} textAnchor="end" className="fill-fg-3">
                  ‹ {sideLabels[0]}
                </text>
                <text x={cx + 10} y={11} className="fill-fg-3">
                  {sideLabels[1]} ›
                </text>
              </g>
            )}
            {built.map((b, i) => {
              const cy = topPad + rowHeight * (i + 0.5)
              const on = active === i
              return (
                <g key={b.r.label + i}>
                  <rect x={0} y={cy - rowHeight / 2 + 1} width={width} height={rowHeight - 2} rx={8} fill={on ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
                  <text x={labelW} y={cy + 4} textAnchor="end" className={cn('text-[12.5px]', on ? 'fill-fg font-medium' : 'fill-fg-2')}>
                    {fitLabel(b.r.label, labelW + 1, 12.5, 500)}
                  </text>
                  {b.segs.map((s) => {
                    const xa = x(s.v0)
                    const xb = x(s.v1)
                    const w = Math.max(0, xb - xa)
                    if (w <= 0) return null
                    const id = stacked ? categories![s.k].id : 'v'
                    const dim = legendCat != null && legendCat !== id
                    const fill = stacked ? catColor(s.k) : s.value < 0 ? negativeColor : positiveColor
                    const label = fmt(norm ? s.share : Math.abs(s.value))
                    const lw = textW(label, 11, 600, true)
                    // 1px seams between segments; rounded ends on the outside only
                    const gapL = s.side === 1 ? 1 : 0
                    const gapR = s.side === -1 ? 1 : 0
                    return (
                      <g key={s.k} opacity={dim ? 0.25 : 1} style={{ transition: 'opacity .15s' }}>
                        <rect
                          x={xa + gapL}
                          y={cy - barSize / 2}
                          width={Math.max(0.5, w - gapL - gapR)}
                          height={barSize}
                          rx={stacked ? 2 : 3}
                          fill={fill}
                          className="anim-grow-x"
                          style={{ transformOrigin: `${cx}px 0px`, animationDelay: `${i * 30}ms` }}
                        />
                        {showValues && stacked && w >= lw + 8 && (
                          <text x={xa + w / 2} y={cy + 4} textAnchor="middle" className="num anim-fade text-[11px] font-semibold" fill={catInk(s.k)} style={{ animationDelay: `${380 + i * 30}ms` }}>
                            {label}
                          </text>
                        )}
                      </g>
                    )
                  })}
                  {(showTotals || !stacked) && (
                    <g className="num anim-fade text-[11.5px] font-semibold" style={{ animationDelay: `${380 + i * 30}ms` }}>
                      {(stacked ? b.neg > 0 : b.left < 0) && (
                        <text x={x(b.left) - 7} y={cy + 4} textAnchor="end" fill={stacked ? 'var(--fg-2)' : 'var(--fg)'}>
                          {stacked ? fmt(b.neg) : signed(b.left, fmtRaw)}
                        </text>
                      )}
                      {(stacked ? b.pos > 0 : b.right > 0) && (
                        <text x={x(b.right) + 7} y={cy + 4} fill={stacked ? 'var(--fg-2)' : 'var(--fg)'}>
                          {stacked ? fmt(b.pos) : signed(b.right, fmtRaw)}
                        </text>
                      )}
                    </g>
                  )}
                </g>
              )
            })}
            <line x1={crisp(cx)} x2={crisp(cx)} y1={topPad - 4} y2={topPad + rowHeight * n + 4} stroke="var(--fg-3)" />
            <AxisX y={H - 7} labels={x.ticks.map((t) => ({ x: x(t), text: stacked ? fmt(Math.abs(t)) : fmtRaw(t) }))} minGap={12} />
          </svg>
        )}

        {a && active != null && width > 0 && (
          <ChartTooltip
            x={point ? clampTip(point.x, x0, x1) : x(a.right)}
            y={topPad + rowHeight * (active + 0.5)}
            containerWidth={width}
            width={stacked ? 210 : 170}
            title={a.r.label}
            rows={tipRows(
              stacked
                ? categories!.map((c, i) => {
                    const s = a.segs.find((q) => q.k === i)!
                    return {
                      label: c.label,
                      value: norm ? `${f.percent(s.share, 1)} · ${f.number(s.value)}` : fmtRaw(s.value),
                      color: catColor(i),
                      strong: hoverSeg ? hoverSeg.k === i : true,
                    }
                  })
                : [{ label: 'Value', value: signed(a.r.values[0] || 0, fmtRaw), color: (a.r.values[0] || 0) < 0 ? negativeColor : positiveColor }]
            )}
            footer={stacked ? `${netLabel} ${pts(net(a))}` : undefined}
          />
        )}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'label', label: 'Row' },
          ...(stacked ? categories!.map((c) => ({ key: c.id, label: c.label, format: (v: unknown) => f.number(v as number) })) : [{ key: 'value', label: 'Value', format: (v: unknown) => fmtRaw(v as number) }]),
        ]}
        rows={divergingBarToRows(built.map((b) => b.r), categories)}
      />
    </div>
  )
}

const clampTip = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
