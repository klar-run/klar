import { isValidElement, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from './a11y'
import { formatter } from './basic/core'
import { niceMax, Tooltip } from './bars'
import { markHover, ringRect, useChartNav } from './bi/interaction'

/** Max without spreading (spread throws on very large arrays). */
function maxOf(values: number[], floor = -Infinity) {
  let m = floor
  for (const v of values) if (v > m) m = v
  return m
}

/** Plain text of a ReactNode label (for aria-labels, tables and CSV). */
function textOf(n: ReactNode): string {
  if (n == null || typeof n === 'boolean') return ''
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  if (Array.isArray(n)) return n.map(textOf).join('')
  if (isValidElement<{ children?: ReactNode }>(n)) return textOf(n.props.children)
  return ''
}

/* ------------------------------------------------------------------ */
/*  DotMatrix: each x is a column of cells; cells fill to the value.  */
/*  (Fulcrum "Progress", Fintrack "Balance overview")                 */
/* ------------------------------------------------------------------ */

/**
 * Comfortable to ~90 columns × 24 rows (one SVG node per cell, so ~2k nodes).
 * With `formatY`, hover or tap a column for the readout; focus the chart and use ←/→, Home/End, Esc.
 */
export function DotMatrix({
  values,
  rows = 16,
  height = 220,
  color = 'var(--blue)',
  secondary,
  shape = 'square',
  cell,
  gap = 3,
  labels,
  formatY,
  highlight,
  className,
  ariaLabel,
  periodLabel = (i: number) => `Day ${i + 1}`,
}: {
  values: number[]
  /** Optional second layer drawn on top of the primary fill (e.g. impact). */
  secondary?: { values: number[]; color: string }
  rows?: number
  height?: number
  color?: string
  shape?: 'square' | 'circle'
  cell?: number
  gap?: number
  /** x labels: [index, text] pairs. */
  labels?: [number, string][]
  formatY?: (v: number) => string
  /** [from, to] index range rendered in colour; others muted. */
  highlight?: [number, number]
  className?: string
  ariaLabel?: string
  /** Readout / table title for a column (default "Day n", as today). */
  periodLabel?: (i: number) => string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const nav = useChartNav({ count: values.length, onMove: (p) => setHover(p.i), onClear: () => setHover(null), start: hover != null ? { i: hover, j: 0 } : null })
  const max = niceMax(maxOf(values, 1))
  const padL = formatY ? 48 : 0
  const padB = labels ? 24 : 0
  const innerW = Math.max(0, width - padL)
  const innerH = height - padB
  const cols = values.length
  const size = cell ?? Math.max(3, Math.min((innerW - gap * (cols - 1)) / cols, (innerH - gap * (rows - 1)) / rows))
  const stepX = cols > 1 ? (innerW - size) / (cols - 1) : 0
  const stepY = (innerH - size) / (rows - 1)
  const r = shape === 'circle' ? size / 2 : Math.min(2.5, size / 4)
  const fv = formatY ?? ((v: number) => String(v))
  const label = ariaLabel ?? `Dot matrix of ${values.length} periods, peak ${fv(maxOf(values, 0))}`
  const tableRows = dotMatrixToRows(values, secondary).map((row) => ({ ...row, period: periodLabel(row.index) }))

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      className={cn('relative w-full', className)}
      {...(formatY ? nav.root : {})}
      style={{ height, ...(formatY ? nav.root.style : {}) }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setHover(null)
      }}
    >
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'period', label: 'Period' },
          { key: 'value', label: 'Total', format: (v) => fv(Number(v)) },
          ...(secondary ? [{ key: 'secondary', label: 'Impact', format: (v: unknown) => fv(Number(v)) }] : []),
        ]}
        rows={tableRows}
      />
      {width > 0 && (
        <svg width={width} height={height} aria-hidden>
          {formatY &&
            [0, 1 / 3, 2 / 3, 1].map((t) => (
              <text key={t} x={padL - 12} y={innerH - t * (innerH - size) - size / 2 + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {formatY(max * t)}
              </text>
            ))}
          {values.map((v, c) => {
            const filled = Math.round((v / max) * rows)
            const sec = secondary ? Math.round((secondary.values[c] / max) * rows) : 0
            const muted = highlight && (c < highlight[0] || c > highlight[1])
            return (
              <g key={c} {...markHover(setHover, c, { leave: false })} style={{ opacity: hover != null && hover !== c ? 0.55 : 1 }}>
                <rect x={padL + c * stepX - gap / 2} y={0} width={size + gap} height={innerH} fill="transparent" />
                {Array.from({ length: rows }, (_, k) => {
                  const on = k < filled
                  const isSec = k < sec
                  const fill = isSec
                    ? secondary!.color
                    : on
                      ? muted
                        ? 'var(--fg-4)'
                        : color
                      : 'var(--surface-3)'
                  const x = padL + c * stepX
                  const y = innerH - size - k * stepY
                  return shape === 'circle' ? (
                    <circle key={k} cx={x + size / 2} cy={y + size / 2} r={on ? r : r * 0.7} fill={fill} />
                  ) : (
                    <rect key={k} x={x} y={y} width={size} height={size} rx={r} fill={fill} />
                  )
                })}
              </g>
            )
          })}
          {labels?.map(([i, t]) => (
            <text key={i} x={padL + i * stepX + size / 2} y={height - 4} textAnchor="middle" className="fill-fg-3 text-[11.5px]">
              {t}
            </text>
          ))}
          {nav.pos && <rect {...ringRect(padL + nav.pos.i * stepX, 0, size, innerH, { rx: 4, pad: 3 })} />}
        </svg>
      )}
      {hover != null && width > 0 && formatY && (
        <Tooltip
          x={padL + hover * stepX + size / 2}
          y={innerH - (values[hover] / max) * innerH}
          containerWidth={width}
          title={periodLabel(hover)}
          rows={[
            { label: 'Total', value: formatY(values[hover]), color },
            ...(secondary ? [{ label: 'Impact', value: formatY(secondary.values[hover]), color: secondary.color }] : []),
          ]}
        />
      )}
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function dotMatrixToRows(values: number[], secondary?: { values: number[] }) {
  return values.map((value, index) => ({ index, value, ...(secondary ? { secondary: secondary.values[index] } : {}) })) as {
    index: number
    value: number
    secondary?: number
  }[]
}

/* ------------------------------------------------------------------ */
/*  TickBars: thin vertical hairlines, the tail drawn in colour.      */
/*  (Fintrack "Monthly income")                                       */
/* ------------------------------------------------------------------ */

/** Micro-chart, comfortable to ~120 ticks. Read out via `aria-label`. */
export function TickBars({
  values,
  height = 56,
  color = 'var(--blue)',
  activeFrom,
  tickWidth = 2,
  className,
  ariaLabel,
}: {
  values: number[]
  height?: number
  color?: string
  /** Index from which ticks are coloured (defaults to last 40%). */
  activeFrom?: number
  tickWidth?: number
  className?: string
  ariaLabel?: string
}) {
  const max = maxOf(values, 1)
  const from = activeFrom ?? Math.floor(values.length * 0.6)
  return (
    <div role="img" aria-label={ariaLabel ?? seriesLabel(values)} className={cn('flex items-end justify-between', className)} style={{ height }}>
      {values.map((v, i) => (
        <span
          key={i}
          className="anim-grow-y rounded-full"
          style={{
            width: tickWidth,
            height: `${Math.max(12, (v / max) * 100)}%`,
            background: i >= from ? color : 'var(--fg-4)',
            opacity: i >= from ? 0.35 + 0.65 * (v / max) : 0.5,
            animationDelay: `${i * 12}ms`,
          }}
        />
      ))}
    </div>
  )
}

/** "24 values, first 3, last 9, high 12" for micro-chart aria-labels. */
function seriesLabel(values: number[]) {
  if (!values.length) return 'No data'
  return `${values.length} values, first ${values[0]}, last ${values[values.length - 1]}, high ${maxOf(values)}`
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function tickBarsToRows(values: number[]) {
  return values.map((value, index) => ({ index, value }))
}

/* ------------------------------------------------------------------ */
/*  DotColumns: stacked dots per column; a band of columns coloured.  */
/*  (Fintrack "Balance overview")                                     */
/* ------------------------------------------------------------------ */

/** Micro-chart, comfortable to ~60 columns. Read out via `aria-label`. */
export function DotColumns({
  values,
  height = 48,
  color = 'var(--orange)',
  band,
  dot = 3.2,
  className,
  ariaLabel,
}: {
  values: number[]
  height?: number
  color?: string
  band: [number, number]
  dot?: number
  className?: string
  ariaLabel?: string
}) {
  const max = maxOf(values, 1)
  const rows = Math.floor(height / (dot * 2.1))
  return (
    <div role="img" aria-label={ariaLabel ?? seriesLabel(values)} className={cn('flex items-end justify-between', className)} style={{ height }}>
      {values.map((v, i) => {
        const n = Math.max(1, Math.round((v / max) * rows))
        const on = i >= band[0] && i <= band[1]
        return (
          <span key={i} className="flex flex-col-reverse" style={{ gap: dot * 1.1 }}>
            {Array.from({ length: n }, (_, k) => (
              <span
                key={k}
                className="rounded-full"
                style={{ width: dot, height: dot, background: on ? color : 'var(--fg-4)', opacity: on ? 1 - k * 0.06 : 0.55 }}
              />
            ))}
          </span>
        )
      })}
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function dotColumnsToRows(values: number[], band?: [number, number]) {
  return values.map((value, index) => ({ index, value, ...(band ? { inBand: index >= band[0] && index <= band[1] } : {}) }))
}

/* ------------------------------------------------------------------ */
/*  Heatmap: rows × cols with rounded cells and a sequential ramp.    */
/* ------------------------------------------------------------------ */

/**
 * Comfortable to ~30 rows × 50 columns (HTML grid, one element per cell).
 * Hover or tap a cell for its value; focus the grid and use the arrow keys, Home/End, Esc.
 * HTML, not SVG: PNG/SVG export does not capture it; use `heatmapToRows` for CSV.
 */
export function Heatmap({
  data,
  rowLabels,
  colLabels,
  color = 'var(--accent)',
  cellGap = 3,
  cellHeight = 26,
  showValues = false,
  format: formatProp,
  max: maxProp,
  className,
  locale,
  currency,
  ariaLabel,
}: {
  data: (number | null)[][]
  rowLabels?: ReactNode[]
  colLabels?: ReactNode[]
  color?: string
  cellGap?: number
  cellHeight?: number
  showValues?: boolean
 format?: (v: number) => string
  max?: number
  className?: string
  /** Locale for the default value format (default: rounded integers, as today). */
  locale?: string
  currency?: string
  ariaLabel?: string
}) {
  const format = formatProp ?? (locale ? (v: number) => formatter(locale, currency).number(v) : (v: number) => String(Math.round(v)))
  const max = maxProp ?? maxOf(data.flat().map((v) => v ?? 0), 1)
  const cols = data[0]?.length ?? 0
  const box = useRef<HTMLDivElement>(null)
  type Cell = { r: number; c: number }
  const [hover, setHoverState] = useState<(Cell & { tip: { x: number; y: number; w: number; h: number; cw: number } | null }) | null>(null)
  // Readout position is measured from the cell element (the grid lays itself out), in the handler.
  const setHover = (v: Cell | null) => {
    if (!v) return setHoverState(null)
    const el = box.current?.querySelector<HTMLElement>(`[data-cell="${v.r}-${v.c}"]`)
    setHoverState({ ...v, tip: el ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, cw: box.current?.offsetWidth ?? 0 } : null })
  }
  const nav = useChartNav({
    count: data.length,
    cross: cols,
    axis: 'y',
    onMove: (p) => setHover({ r: p.i, c: p.j }),
    onClear: () => setHover(null),
    start: hover ? { i: hover.r, j: hover.c } : null,
  })
  const rowName = (r: number) => textOf(rowLabels?.[r]) || `Row ${r + 1}`
  const colName = (c: number) => textOf(colLabels?.[c]) || `Column ${c + 1}`
  const label = ariaLabel ?? `Heatmap, ${data.length} rows by ${cols} columns`
  const hv = hover ? data[hover.r]?.[hover.c] : undefined
  const tip = hover?.tip
  return (
    <div
      ref={box}
      role="figure"
      aria-label={label}
      className={cn('relative w-full', className)}
      {...nav.root}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setHover(null)
      }}
    >
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'row', label: 'Row' },
          { key: 'column', label: 'Column' },
          { key: 'value', label: 'Value', format: (v) => (v == null ? '' : format(Number(v))) },
        ]}
        rows={heatmapToRows(data, rowLabels, colLabels)}
      />
      <div className="grid items-center" style={{ gridTemplateColumns: `${rowLabels ? 'auto ' : ''}repeat(${data[0]?.length ?? 0}, minmax(0,1fr))`, gap: cellGap }}>
        {colLabels && (
          <>
            {rowLabels && <span />}
            {colLabels.map((c, i) => (
              <span key={i} className="pb-1 text-center text-[11px] text-fg-3">
                {c}
              </span>
            ))}
          </>
        )}
        {data.map((row, ri) => (
          <Row key={ri}>
            {rowLabels && <span className="pr-3 text-[12px] whitespace-nowrap text-fg-2">{rowLabels[ri]}</span>}
            {row.map((v, ci) => {
              const t = v == null ? 0 : v / max
              return (
                <span
                  key={ci}
                  data-cell={`${ri}-${ci}`}
                  onPointerEnter={() => setHover({ r: ri, c: ci })}
                  onPointerDown={() => setHover({ r: ri, c: ci })}
                  className={cn(
                    'num flex items-center justify-center rounded-[6px] text-[11px] font-medium transition-transform hover:scale-[1.06]',
                    nav.pos && nav.pos.i === ri && nav.pos.j === ci && 'scale-[1.06] outline-2 outline-offset-2 outline-accent',
                  )}
                  style={{
                    height: cellHeight,
                    background: v == null ? 'transparent' : `color-mix(in oklab, ${color} ${8 + t * 88}%, var(--surface-2))`,
                    color: t > 0.55 ? '#fff' : 'var(--fg-2)',
                    border: v == null ? '1px dashed var(--border)' : undefined,
                  }}
                >
                  {showValues && v != null ? format(v) : ''}
                </span>
              )
            })}
          </Row>
        ))}
      </div>
      {tip && hover && hv != null && (
        <Tooltip
          x={tip.x + tip.w > tip.cw - 170 ? tip.x : tip.x + tip.w}
          y={tip.y + tip.h / 2}
          containerWidth={tip.cw}
          title={`${rowName(hover.r)} · ${colName(hover.c)}`}
          rows={[{ label: 'Value', value: format(hv), color: `color-mix(in oklab, ${color} ${8 + (hv / max) * 88}%, var(--surface-2))` }]}
        />
      )}
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function heatmapToRows(data: (number | null)[][], rowLabels?: ReactNode[], colLabels?: ReactNode[]) {
  return data.flatMap((row, r) =>
    row.map((value, c) => ({
      row: textOf(rowLabels?.[r]) || `Row ${r + 1}`,
      column: textOf(colLabels?.[c]) || `Column ${c + 1}`,
      value,
    })),
  )
}
const Row = ({ children }: { children: ReactNode }) => <>{children}</>

/* ------------------------------------------------------------------ */
/*  StatusStrip: uptime-style row of thin bars.                       */
/* ------------------------------------------------------------------ */

/** Micro-chart, comfortable to ~120 bars. Read out as counts per state via `aria-label`. */
export function StatusStrip({
  states,
  height = 28,
  className,
  ariaLabel,
}: {
  states: ('ok' | 'warn' | 'down' | 'none')[]
  height?: number
  className?: string
  ariaLabel?: string
}) {
  const color = { ok: 'var(--green)', warn: 'var(--amber)', down: 'var(--red)', none: 'var(--surface-4)' }
  const counts = { ok: 0, warn: 0, down: 0, none: 0 }
  for (const st of states) counts[st]++
  const label =
    ariaLabel ??
    `Status over ${states.length} periods: ${counts.ok} ok, ${counts.warn} degraded, ${counts.down} down${counts.none ? `, ${counts.none} no data` : ''}`
  return (
    <div role="img" aria-label={label} className={cn('flex items-stretch gap-[2px]', className)} style={{ height }}>
      {states.map((s, i) => (
        <span key={i} className="flex-1 rounded-[2px] transition-opacity hover:opacity-70" style={{ background: color[s], opacity: s === 'ok' ? 0.85 : 1 }} />
      ))}
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function statusStripToRows(states: ('ok' | 'warn' | 'down' | 'none')[]) {
  return states.map((state, index) => ({ index, state }))
}

/* ------------------------------------------------------------------ */
/*  Waffle: 10×10 (or n) grid of squares coloured by category.        */
/* ------------------------------------------------------------------ */

/**
 * `total` cells (default 100); comfortable to ~400. Segment values are cell counts and
 * stop filling at `total`, so a huge value cannot freeze the page.
 */
export function Waffle({
  segments,
  cols = 10,
  total = 100,
  cell = 14,
  gap = 3,
  className,
  ariaLabel,
}: {
  segments: { value: number; color: string; label?: string }[]
  cols?: number
  total?: number
  cell?: number
  gap?: number
  className?: string
  ariaLabel?: string
}) {
  const cells: string[] = []
  segments.forEach((s) => {
    // Cells past `total` are sliced off below anyway; stop there instead of looping on.
    for (let i = 0; i < Math.round(s.value) && cells.length < total; i++) cells.push(s.color)
  })
  while (cells.length < total) cells.push('var(--surface-3)')
  const label = ariaLabel ?? `${waffleToRows(segments).map((r) => `${r.label}: ${r.value}`).join(', ')} of ${total}`
  return (
    <div role="img" aria-label={label} className={cn('grid', className)} style={{ gridTemplateColumns: `repeat(${cols}, ${cell}px)`, gap }}>
      {cells.slice(0, total).map((c, i) => (
        <span key={i} className="rounded-[3px]" style={{ width: cell, height: cell, background: c }} />
      ))}
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function waffleToRows(segments: { value: number; label?: string }[]) {
  return segments.map((s, i) => ({ label: s.label ?? `Segment ${i + 1}`, value: s.value }))
}
