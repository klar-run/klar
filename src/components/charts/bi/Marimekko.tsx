import { useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { Readout } from './Readout'
import { markHover, ringRect, useChartNav } from './interaction'
import { biNumbers, dodge, textW } from './util'

export interface MekkoSeries {
  key: string
  label: string
  color: string
}

export interface MekkoColumn {
  label: string
  /** Absolute value per series key; the column's width is the sum. */
  values: Record<string, number>
}

/**
 * Marimekko (variable-width 100% stacked columns). Column width is the column's
 * share of the grand total, each cell's height its share within the column, so
 * cell area is proportional to value. Data: `columns[].values[series.key]`.
 *
 * Interaction: hover, tap or drag over cells; Tab to the chart, then ←/→ move between
 * columns and ↑/↓ between series, Esc clears. Comfortable up to ~12 columns × 8
 * series; thinner cells drop their labels but always render.
 */
export function Marimekko({
  columns,
  series,
  height = 380,
  format: formatIn,
  gap = 3,
  tint = 30,
  sort = true,
  seriesLabels = true,
  focus,
  columnNoun = 'Column',
  locale,
  className,
  ariaLabel = 'Marimekko chart of share by column and series',
}: {
  columns: MekkoColumn[]
  series: MekkoSeries[]
  height?: number
  format?: (v: number) => string
  /** Gap between columns in px. */
  gap?: number
  /** Cell fill strength (% of the series colour over the surface). */
  tint?: number
  /** Sort columns widest first. */
  sort?: boolean
  /** Direct labels for each series to the right of the last column. */
  seriesLabels?: boolean
  /** Series key drawn at full strength, e.g. your own brand. */
  focus?: string
  /** What a column is, for the readout ("Region", "Segment"). */
  columnNoun?: string
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<{ c: number; s: number } | null>(null)
  const nums = biNumbers(locale)
  const format = formatIn ?? nums.short

  const cols = (sort ? [...columns].sort((a, b) => tot(b) - tot(a)) : columns).map((c) => ({ ...c, total: tot(c) }))
  function tot(c: MekkoColumn) {
    return series.reduce((a, s) => a + (c.values[s.key] ?? 0), 0)
  }
  const grand = cols.reduce((a, c) => a + c.total, 0) || 1
  const seriesTotal = series.map((s) => cols.reduce((a, c) => a + (c.values[s.key] ?? 0), 0))

  const pad = { l: 40, r: seriesLabels ? 128 : 8, t: 44, b: 26 }
  const iw = Math.max(0, width - pad.l - pad.r)
  const ih = height - pad.t - pad.b
  const usable = iw - gap * (cols.length - 1)

  const geo: (MekkoColumn & { total: number; x: number; w: number; cells: { x: number; y: number; w: number; h: number; v: number; share: number }[] })[] = []
  let acc = 0
  for (let ci = 0; ci < cols.length; ci++) {
    const c = cols[ci]
    const w = (c.total / grand) * usable
    const x = pad.l + acc + ci * gap
    acc += w
    let yAcc = 0
    const cells = []
    for (const s of series) {
      const v = c.values[s.key] ?? 0
      const h = (v / (c.total || 1)) * ih
      cells.push({ x, y: pad.t + yAcc, w, h, v, share: v / (c.total || 1) })
      yAcc += h
    }
    geo.push({ ...c, x, w, cells })
  }

  const last = geo[geo.length - 1]
  const labelY = last ? dodge(last.cells.map((c) => c.y + c.h / 2), 26, pad.t + 8, pad.t + ih - 8) : []

  const hc = hover ? geo[hover.c] : null
  const hcell = hover && hc ? hc.cells[hover.s] : null
  const nav = useChartNav({
    count: geo.length,
    cross: series.length,
    crossDown: true,
    onMove: (p) => setHover({ c: p.i, s: p.j }),
    onClear: () => setHover(null),
    start: hover ? { i: hover.c, j: hover.s } : null,
  })

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={ariaLabel}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          {/* y axis: share within column */}
          {[0, 25, 50, 75, 100].map((t) => {
            const y = pad.t + ih - (t / 100) * ih
            return (
              <g key={t}>
                <line x1={pad.l - 6} x2={pad.l - 2} y1={y} y2={y} stroke="var(--fg-4)" />
                <text x={pad.l - 10} y={y + 3.5} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {t}%
                </text>
              </g>
            )
          })}

          {/* columns */}
          {geo.map((c, ci) => {
            const fits = textW(c.label, 12, 500) < c.w - 4
            const sub = `${format(c.total)} · ${Math.round((c.total / grand) * 100)}%`
            const subFits = textW(sub, 11) < c.w - 4
            const colOn = hover?.c === ci
            return (
              <g key={c.label}>
                {fits && (
                  <text x={c.x + 2} y={pad.t - 24} className={cn('text-[12px] font-medium', colOn ? 'fill-fg' : 'fill-fg-2')}>
                    {c.label}
                  </text>
                )}
                <text x={c.x + 2} y={pad.t - 10} className="num fill-fg-3 text-[11px]">
                  {subFits ? sub : textW(`${Math.round((c.total / grand) * 100)}%`, 11) < c.w ? `${Math.round((c.total / grand) * 100)}%` : ''}
                </text>
                {c.cells.map((cell, si) => {
                  const s = series[si]
                  const on = hover?.c === ci && hover?.s === si
                  const related = hover && (hover.s === si || hover.c === ci)
                  const strong = focus === s.key
                  const k = on ? Math.min(100, tint + 34) : strong ? Math.min(100, tint + 46) : tint
                  const showPct = cell.w >= 34 && cell.h >= 20
                  const showVal = cell.w >= 52 && cell.h >= 38
                  const ink = strong ? 'var(--fg)' : 'var(--fg)'
                  return (
                    <g
                      key={s.key}
                      {...markHover(setHover, { c: ci, s: si }, { leave: false })}
                      style={{ opacity: hover && !related ? 0.42 : 1, transition: 'opacity .15s' }}
                    >
                      <rect
                        x={cell.x}
                        y={cell.y + 1}
                        width={Math.max(0, cell.w)}
                        height={Math.max(0, cell.h - 2)}
                        rx={3}
                        fill={`color-mix(in oklab, ${s.color} ${k}%, var(--surface))`}
                        className="anim-fade"
                        style={{ animationDelay: `${ci * 70 + si * 30}ms`, transition: 'fill .15s' }}
                      />
                      {cell.h > 3 && <rect x={cell.x} y={cell.y + 1} width={Math.max(0, cell.w)} height={2} rx={1} fill={s.color} />}
                      {showPct && (
                        <text x={cell.x + 7} y={cell.y + 17} className="num text-[12px] font-semibold" fill={ink}>
                          {Math.round(cell.share * 100)}%
                        </text>
                      )}
                      {showVal && (
                        <text x={cell.x + 7} y={cell.y + 31} className="num text-[11px]" fill="var(--fg-2)">
                          {format(cell.v)}
                        </text>
                      )}
                      {on && (
                        <rect
                          x={cell.x - 1}
                          y={cell.y}
                          width={cell.w + 2}
                          height={Math.max(0, cell.h)}
                          rx={4}
                          fill="none"
                          stroke="var(--fg)"
                          strokeWidth={1.5}
                        />
                      )}
                      {on && nav.pos && <rect {...ringRect(cell.x, cell.y, cell.w, cell.h, { pad: 3, rx: 5 })} />}
                    </g>
                  )
                })}
              </g>
            )
          })}

          {/* x axis: cumulative share of the total */}
          <line x1={pad.l} x2={pad.l + iw} y1={pad.t + ih + 6} y2={pad.t + ih + 6} stroke="var(--border-strong)" />
          {[0, 20, 40, 60, 80, 100].map((t) => {
            const x = pad.l + (t / 100) * iw
            return (
              <g key={t}>
                <line x1={x} x2={x} y1={pad.t + ih + 6} y2={pad.t + ih + 10} stroke="var(--fg-4)" />
                <text x={x} y={pad.t + ih + 22} textAnchor={t === 0 ? 'start' : t === 100 ? 'end' : 'middle'} className="num fill-fg-3 text-[11px]">
                  {t}%
                </text>
              </g>
            )
          })}

          {/* direct series labels */}
          {seriesLabels &&
            last &&
            series.map((s, si) => {
              const cy = last.cells[si].y + last.cells[si].h / 2
              const ly = labelY[si]
              const x0 = last.x + last.w + 4
              const on = hover?.s === si
              return (
                <g key={s.key} style={{ opacity: hover && !on ? 0.45 : 1, transition: 'opacity .15s' }}>
                  <path d={`M${x0},${cy}C${x0 + 8},${cy} ${x0 + 6},${ly} ${x0 + 14},${ly}`} fill="none" stroke="var(--fg-4)" />
                  <circle cx={x0 + 20} cy={ly} r={3.5} fill={s.color} />
                  <text x={x0 + 28} y={ly - 1} className={cn('text-[12px] font-medium', on ? 'fill-fg' : 'fill-fg-2')}>
                    {s.label}
                  </text>
                  <text x={x0 + 28} y={ly + 12} className="num fill-fg-3 text-[10.5px]">
                    {nums.group(Math.round((seriesTotal[si] / grand) * 1000) / 10, 1)}% overall
                  </text>
                </g>
              )
            })}
        </svg>
      )}
      {hcell && hc && hover && (
        <Readout
          x={hcell.x + hcell.w}
          y={hcell.y + hcell.h / 2}
          containerWidth={width - (seriesLabels ? 120 : 0)}
          containerHeight={height}
          avoid={{ x0: hc.x - 2, x1: hc.x + hc.w + 2, y0: pad.t, y1: pad.t + ih, cy: hcell.y + hcell.h / 2 }}
          eyebrow={hc.label}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-[2px]" style={{ background: series[hover.s].color }} />
              {series[hover.s].label}
            </span>
          }
          headline={format(hcell.v)}
          rows={[
            { label: `Share of ${hc.label}`, value: `${nums.fixed(hcell.share * 100, 1)}%` },
            { label: 'Share of total', value: `${nums.fixed((hcell.v / grand) * 100, 1)}%` },
            { label: `${columnNoun} total`, value: `${format(hc.total)} · ${nums.fixed((hc.total / grand) * 100, 0)}%`, muted: true },
            {
              label: 'Index vs overall',
              value: Math.round((hcell.share / (seriesTotal[hover.s] / grand || 1)) * 100),
              muted: true,
            },
          ]}
          foot="Index 100 = the series’ share of the whole market."
          width={214}
        />
      )}
      {nav.pos && hcell && hc && hover && (
        <div className="sr-only" aria-live="polite">
          {`${hc.label}, ${series[hover.s].label}: ${format(hcell.v)}, ${nums.fixed(hcell.share * 100, 1)}% of ${hc.label}`}
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'column', label: columnNoun },
          { key: 'series', label: 'Series' },
          { key: 'value', label: 'Value', format: (v) => format(v as number) },
          { key: 'shareOfColumn', label: `Share of ${columnNoun.toLowerCase()}`, format: (v) => `${nums.fixed((v as number) * 100, 1)}%` },
          { key: 'shareOfTotal', label: 'Share of total', format: (v) => `${nums.fixed((v as number) * 100, 1)}%` },
        ]}
        rows={marimekkoToRows(columns, series)}
      />
    </div>
  )
}

/** Flat rows for CSV export: one per column × series, with shares (0–1). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function marimekkoToRows(columns: MekkoColumn[], series: MekkoSeries[]) {
  const totals = columns.map((c) => series.reduce((a, s) => a + (c.values[s.key] ?? 0), 0))
  const grand = totals.reduce((a, t) => a + t, 0) || 1
  return columns.flatMap((c, ci) =>
    series.map((s) => {
      const value = c.values[s.key] ?? 0
      return { column: c.label, series: s.label, value, shareOfColumn: value / (totals[ci] || 1), shareOfTotal: value / grand }
    }),
  )
}
