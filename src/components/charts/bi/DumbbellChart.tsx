import { useId, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, ringRect, useChartNav } from './interaction'
import { biNumbers, niceDomain, niceTicks, signed, textW, trimTick } from './util'

export interface DumbbellDatum {
  label: string
  /** Rows sharing a group are drawn together under a header with averages. */
  group?: string
  /** First value (e.g. last year, or plan). */
  a: number
  /** Second value (e.g. this year, or actual). */
  b: number
}

/**
 * Dumbbell chart: two values per row joined by a bar coloured by the direction
 * of change, sorted by gap within each group, with value labels on the outside
 * of each end, a change column, group-average markers and an optional reference
 * line. Data: `{ label, group?, a, b }[]`.
 *
 * Interaction: hover, tap or drag over rows; Tab to the chart, then ↑/↓ (Home/End)
 * step through rows, Esc clears. Height grows with the rows (`rowHeight` each);
 * comfortable up to ~60 rows.
 */
export function DumbbellChart({
  data,
  labels = ['Before', 'After'],
  rowHeight = 30,
  sort = 'gap',
  format: formatIn,
  deltaFormat,
  lowerIsBetter = false,
  upColor = 'var(--green)',
  downColor = 'var(--red)',
  colorA = 'var(--fg-3)',
  avgColor = 'var(--accent)',
  groupAverages = true,
  reference,
  referenceLabel,
  domain,
  locale,
  className,
  ariaLabel = 'Dumbbell chart comparing two values per row',
}: {
  data: DumbbellDatum[]
  /** Names of the two values, e.g. ['2025', '2026'] or ['Plan', 'Actual']. */
  labels?: [string, string]
  rowHeight?: number
  sort?: 'gap' | 'b' | 'a' | 'none'
  format?: (v: number) => string
  deltaFormat?: (v: number) => string
  /** A fall counts as good (costs, churn). */
  lowerIsBetter?: boolean
  upColor?: string
  downColor?: string
  colorA?: string
  avgColor?: string
  groupAverages?: boolean
  /** A value to mark across all rows, e.g. 100 for break-even. */
  reference?: number
  referenceLabel?: string
  domain?: [number, number]
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const uid = useId().replace(/:/g, '')
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => nums.fixed(v, 1))
  const df = deltaFormat ?? format

  const groupNames = [...new Set(data.map((d) => d.group ?? ''))]
  const groups = groupNames.map((g) => {
    const rows = data.filter((d) => (d.group ?? '') === g)
    const key = (d: DumbbellDatum) =>
      sort === 'gap' ? d.b - d.a : sort === 'b' ? d.b : sort === 'a' ? d.a : 0
    if (sort !== 'none') rows.sort((x, y) => key(y) - key(x))
    const avgA = rows.reduce((s, d) => s + d.a, 0) / rows.length
    const avgB = rows.reduce((s, d) => s + d.b, 0) / rows.length
    return { name: g, rows, avgA, avgB }
  })
  const showHeaders = groupNames.length > 1 || !!groupNames[0]

  const all = data.flatMap((d) => [d.a, d.b]).concat(reference != null ? [reference] : [])
  const [lo, hi] = domain ?? niceDomain(Math.min(...all), Math.max(...all), 9, 0.05)
  const LW = Math.min(170, Math.max(...data.map((d) => textW(d.label, 12.5))) + 24)
  const RW = 78
  const axisH = 30
  const headH = showHeaders ? 30 : 0
  const groupGap = 10
  const x0 = LW + 8
  const x1 = Math.max(x0 + 10, width - RW - 12)
  const x = (v: number) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0)

  // vertical layout
  let yy = axisH
  const layout: ((typeof groups)[number] & { top: number; bottom: number; rowsY: { d: DumbbellDatum; y: number }[] })[] = []
  for (const g of groups) {
    const top = yy
    yy += headH
    const rows: { d: DumbbellDatum; y: number }[] = []
    for (const d of g.rows) {
      rows.push({ d, y: yy + rowHeight / 2 })
      yy += rowHeight
    }
    const bottom = yy
    yy += groupGap
    layout.push({ ...g, top, bottom, rowsY: rows })
  }
  const height = yy - groupGap + 30
  const flat = layout.flatMap((g) => g.rowsY.map((r) => ({ ...r, g })))

  const good = (d: DumbbellDatum) => (lowerIsBetter ? d.b < d.a : d.b > d.a)
  const dirColor = (d: DumbbellDatum) => (d.b === d.a ? 'var(--fg-4)' : good(d) ? upColor : downColor)

  const hr = hover != null ? flat[hover] : null
  const nav = useChartNav({ count: flat.length, axis: 'y', onMove: (p) => setHover(p.i), onClear: () => setHover(null), start: hover != null ? { i: hover, j: 0 } : null })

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
        <svg width={width} height={height - 26} className="overflow-visible">
          <defs>
            {flat.map(({ d }, i) => (
              <linearGradient key={i} id={`${uid}-g${i}`} gradientUnits="userSpaceOnUse" x1={x(d.a)} x2={x(d.b)} y1={0} y2={0}>
                <stop offset="0" stopColor={dirColor(d)} stopOpacity={0.12} />
                <stop offset="1" stopColor={dirColor(d)} stopOpacity={0.85} />
              </linearGradient>
            ))}
          </defs>
          {/* axis */}
          {niceTicks(lo, hi, 6).map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={axisH - 6} y2={yy - groupGap} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={x(t)} y={axisH - 12} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                {trimTick(format(t))}
              </text>
            </g>
          ))}
          <text x={x1 + 22} y={axisH - 12} className="fill-fg-3 text-[10.5px] tracking-[0.04em] uppercase">
            Change
          </text>
          {reference != null && (
            <g>
              <line x1={x(reference)} x2={x(reference)} y1={axisH - 6} y2={yy - groupGap} stroke="var(--fg-3)" strokeWidth={1.25} />
            </g>
          )}

          {layout.map((g) => (
            <g key={g.name}>
              {showHeaders && (
                <g>
                  <text x={8} y={g.top + 19} className="fill-fg text-[11px] font-semibold tracking-[0.05em] uppercase">
                    {g.name}
                  </text>
                  <line x1={8} x2={width - 8} y1={g.top + 27} y2={g.top + 27} stroke="var(--border)" />
                  {groupAverages && (
                    <g>
                      <line x1={x(g.avgA)} x2={x(g.avgB)} y1={g.top + 15} y2={g.top + 15} stroke={avgColor} strokeWidth={1.5} strokeOpacity={0.6} />
                      <rect x={x(g.avgA) - 3.5} y={g.top + 11.5} width={7} height={7} transform={`rotate(45 ${x(g.avgA)} ${g.top + 15})`} fill="var(--surface)" stroke={avgColor} strokeWidth={1.5} />
                      <rect x={x(g.avgB) - 4} y={g.top + 11} width={8} height={8} transform={`rotate(45 ${x(g.avgB)} ${g.top + 15})`} fill={avgColor} stroke="var(--surface)" strokeWidth={1} />
                      <text
                        x={g.avgB >= g.avgA ? x(g.avgB) + 9 : x(g.avgB) - 9}
                        y={g.top + 19}
                        textAnchor={g.avgB >= g.avgA ? 'start' : 'end'}
                        className="num text-[11px] font-semibold"
                        fill={`color-mix(in oklab, ${avgColor} 70%, var(--fg))`}
                      >
                        avg {format(g.avgB)}
                      </text>
                      <line x1={x(g.avgB)} x2={x(g.avgB)} y1={g.top + headH} y2={g.bottom} stroke={avgColor} strokeOpacity={0.35} strokeDasharray="3 3" />
                    </g>
                  )}
                  <text x={width - 8} y={g.top + 19} textAnchor="end" className="num fill-fg-3 text-[11px]">
                    {signed(g.avgB - g.avgA, df)}
                  </text>
                </g>
              )}
            </g>
          ))}

          {flat.map(({ d, y }, i) => {
            const on = hover === i
            const dim = hover != null && !on
            const c = dirColor(d)
            const xa = x(d.a)
            const xb = x(d.b)
            const right = d.b >= d.a
            const t = signed(d.b - d.a, df)
            const cw = textW(t, 11, 600) + 12
            return (
              <g
                key={`${d.group}-${d.label}`}
                {...markHover(setHover, i, { leave: false })}
                style={{ opacity: dim ? 0.45 : 1, transition: 'opacity .15s' }}
              >
                <rect x={2} y={y - rowHeight / 2 + 1} width={width - 4} height={rowHeight - 2} rx={8} fill={on ? 'var(--surface-3)' : 'transparent'} />
                {on && nav.pos && <rect {...ringRect(2, y - rowHeight / 2 + 1, width - 4, rowHeight - 2, { pad: 0, rx: 8 })} />}
                <text x={8} y={y + 4} className={cn('text-[12.5px]', on ? 'fill-fg font-medium' : 'fill-fg-2')}>
                  {d.label}
                </text>
                <rect
                  x={Math.min(xa, xb)}
                  y={y - 3}
                  width={Math.max(1, Math.abs(xb - xa))}
                  height={6}
                  rx={3}
                  fill={`url(#${uid}-g${i})`}
                  className="anim-grow-x"
                  style={{ transformBox: 'fill-box', transformOrigin: right ? 'left' : 'right', animationDelay: `${i * 35}ms` }}
                />
                <circle cx={xa} cy={y} r={5} fill="var(--surface)" stroke={colorA} strokeWidth={2} />
                <circle cx={xb} cy={y} r={5.5} fill={c} stroke="var(--surface)" strokeWidth={1.5} />
                <text x={right ? xa - 10 : xa + 10} y={y + 3.8} textAnchor={right ? 'end' : 'start'} className="num fill-fg-3 text-[11px]">
                  {format(d.a)}
                </text>
                <text x={right ? xb + 10 : xb - 10} y={y + 3.8} textAnchor={right ? 'start' : 'end'} className="num fill-fg text-[11.5px] font-semibold">
                  {format(d.b)}
                </text>
                <rect x={width - 8 - cw} y={y - 9} width={cw} height={18} rx={5} fill={`color-mix(in oklab, ${c} 13%, transparent)`} />
                <text x={width - 8 - cw / 2} y={y + 3.8} textAnchor="middle" className="num text-[11px] font-semibold" fill={`color-mix(in oklab, ${c} 82%, var(--fg))`}>
                  {t}
                </text>
              </g>
            )
          })}
        </svg>
      )}

      {hr && hover != null && (
        <Readout
          x={Math.max(x(hr.d.a), x(hr.d.b)) + 50}
          y={hr.y}
          containerWidth={width - RW}
          containerHeight={height - 26}
          avoid={{
            x0: Math.min(x(hr.d.a), x(hr.d.b)) - 50,
            x1: Math.max(x(hr.d.a), x(hr.d.b)) + 50,
            y0: hr.y - rowHeight / 2,
            y1: hr.y + rowHeight / 2,
          }}
          eyebrow={hr.d.group}
          title={hr.d.label}
          rows={[
            { label: labels[0], value: format(hr.d.a), color: colorA, muted: true },
            { label: labels[1], value: format(hr.d.b), color: dirColor(hr.d) },
            { label: 'Change', value: signed(hr.d.b - hr.d.a, df) },
            {
              label: 'Relative',
              value: `${signed(((hr.d.b - hr.d.a) / Math.abs(hr.d.a || 1)) * 100, (v) => nums.fixed(v, 1))}%`,
              muted: true,
            },
            ...(showHeaders ? [{ label: `vs ${hr.g.name} avg`, value: signed(hr.d.b - hr.g.avgB, df), color: avgColor, muted: true }] : []),
          ]}
          width={196}
        />
      )}
      {nav.pos && hr && (
        <div className="sr-only" aria-live="polite">
          {`${hr.d.label}: ${labels[0]} ${format(hr.d.a)}, ${labels[1]} ${format(hr.d.b)}, change ${signed(hr.d.b - hr.d.a, df)}`}
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'label', label: 'Row' },
          ...(showHeaders ? [{ key: 'group', label: 'Group', align: 'left' as const }] : []),
          { key: 'a', label: labels[0], format: (v) => format(v as number) },
          { key: 'b', label: labels[1], format: (v) => format(v as number) },
          { key: 'change', label: 'Change', format: (v) => signed(v as number, df) },
        ]}
        rows={flat.map(({ d }) => ({ label: d.label, group: d.group ?? '', a: d.a, b: d.b, change: d.b - d.a }))}
      />

      {width > 0 && (
        <ExportLegend
          width={width}
          x={8}
          items={[
            { label: labels[0], color: colorA, mark: 'ring' },
            { label: `${labels[1]}, ${lowerIsBetter ? 'lower' : 'higher'} / ${lowerIsBetter ? 'higher' : 'lower'}`, color: upColor },
            ...(reference != null && referenceLabel ? [{ label: referenceLabel, color: 'var(--fg-3)', mark: 'tick' as const }] : []),
            ...(showHeaders && groupAverages ? [{ label: 'Group average', color: avgColor, mark: 'diamond' as const }] : []),
          ]}
        />
      )}
      <div className="absolute inset-x-0 bottom-0 flex h-[20px] flex-wrap items-center gap-x-4 px-2 text-[11.5px] text-fg-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border-2" style={{ borderColor: colorA }} />
          {labels[0]}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: upColor }} />
          <span className="-ml-1 size-2.5 rounded-full" style={{ background: downColor }} />
          {labels[1]}, {lowerIsBetter ? 'lower' : 'higher'} / {lowerIsBetter ? 'higher' : 'lower'}
        </span>
        {reference != null && referenceLabel && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-[1.5px] bg-fg-3" />
            {referenceLabel}
          </span>
        )}
        {showHeaders && groupAverages && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rotate-45" style={{ background: avgColor }} />
            Group average
          </span>
        )}
      </div>
    </div>
  )
}

/** Flat rows for CSV export: one per row, in data order, with the change. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function dumbbellChartToRows(data: DumbbellDatum[]) {
  return data.map((d) => ({ group: d.group ?? '', label: d.label, a: d.a, b: d.b, change: d.b - d.a }))
}
