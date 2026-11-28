import { useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, ringCircle, useChartNav } from './interaction'
import { biNumbers, dodge, niceDomain, niceTicks, signed, textW, trimTick } from './util'

export interface SlopeDatum {
  label: string
  before: number
  after: number
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Slope chart: each item's value at two points in time, joined by a line. Labels
 * on both sides are dodged so they never collide, risers and fallers are coloured,
 * a dashed median slope gives the baseline, and hovering isolates one line.
 * Data: `{ label, before, after }[]`.
 *
 * Interaction: hover, tap or drag across lines or labels; Tab to the chart, then ↑/↓
 * (Home/End) step through items from the top, Esc clears. Comfortable up to ~25
 * items at the default height (labels are dodged, so more need more height).
 */
export function SlopeChart({
  data,
  labels = ['Before', 'After'],
  height = 420,
  format: formatIn,
  deltaFormat,
  threshold = 0,
  lowerIsBetter = false,
  highlight = 'both',
  riseColor = 'var(--green)',
  fallColor = 'var(--red)',
  flatColor = 'var(--fg-4)',
  showMedian = true,
  locale,
  className,
  ariaLabel = 'Slope chart comparing two periods',
}: {
  data: SlopeDatum[]
  /** Column titles for the two sides. */
  labels?: [string, string]
  height?: number
  format?: (v: number) => string
  /** Formats the change; defaults to `format`. */
  deltaFormat?: (v: number) => string
  /** Changes within ±threshold count as flat. */
  threshold?: number
  /** Swap colours so a fall reads as good. */
  lowerIsBetter?: boolean
  /** Which movers keep their colour; the rest go neutral. */
  highlight?: 'both' | 'risers' | 'fallers'
  riseColor?: string
  fallColor?: string
  flatColor?: string
  showMedian?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => nums.fixed(v, 1))
  const df = deltaFormat ?? format

  const all = data.flatMap((d) => [d.before, d.after])
  const [lo, hi] = niceDomain(Math.min(...all), Math.max(...all), 5, 0.04)
  const legendH = 26
  const pad = { t: 46, b: 16 + legendH }
  const ih = height - pad.t - pad.b
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih

  const lw = Math.max(...data.map((d) => textW(d.label, 12) + textW(format(Math.max(d.before, d.after)), 12, 600) + 10))
  const LW = Math.min(Math.max(lw + 18, 120), width * 0.3)
  const rw = Math.max(...data.map((d) => textW(d.label, 12) + textW(format(d.after), 12, 600) + textW(df(Math.abs(d.after - d.before)) + '+', 10.5) + 22))
  const RW = Math.min(Math.max(rw + 18, 140), width * 0.34)
  const ax0 = LW
  const ax1 = width - RW

  const dir = (d: SlopeDatum) => {
    const c = d.after - d.before
    return Math.abs(c) <= threshold ? 0 : c > 0 ? 1 : -1
  }
  const colorOf = (d: SlopeDatum) => {
    const s = dir(d)
    if (s === 0) return flatColor
    const good = lowerIsBetter ? s < 0 : s > 0
    if (highlight === 'risers' && s < 0) return flatColor
    if (highlight === 'fallers' && s > 0) return flatColor
    return good ? riseColor : fallColor
  }

  const gap = 17
  const ly0 = dodge(data.map((d) => y(d.before)), gap, pad.t, pad.t + ih)
  const ly1 = dodge(data.map((d) => y(d.after)), gap, pad.t, pad.t + ih)
  const rankB = rankOf(data.map((d) => d.before))
  const rankA = rankOf(data.map((d) => d.after))
  const mB = median(data.map((d) => d.before))
  const mA = median(data.map((d) => d.after))
  const risers = data.filter((d) => dir(d) > 0).length
  const fallers = data.filter((d) => dir(d) < 0).length
  const flat = data.length - risers - fallers

  const hd = hover != null ? data[hover] : null
  /* Keyboard order: top to bottom by the later value. */
  const order = data.map((_, i) => i).sort((a, b) => data[b].after - data[a].after)
  const nav = useChartNav({
    count: data.length,
    axis: 'y',
    onMove: (p) => setHover(order[p.i]),
    onClear: () => setHover(null),
    start: hover != null ? { i: order.indexOf(hover), j: 0 } : null,
  })
  /* Readout box: the stretch of the hovered line under a centred card. */
  const RWD = 190
  const lineAt = (d: SlopeDatum, px: number) => y(d.before) + ((y(d.after) - y(d.before)) * (px - ax0)) / (ax1 - ax0 || 1)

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
        <svg width={width} height={height - legendH} className="overflow-visible">
          {/* column titles */}
          {[ax0, ax1].map((x, k) => (
            <g key={k}>
              <text x={x} y={14} textAnchor="middle" className="fill-fg text-[12.5px] font-semibold">
                {labels[k]}
              </text>
              {showMedian && (
                <text x={x} y={29} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                  median {format(k ? mA : mB)}
                </text>
              )}
            </g>
          ))}
          {/* gridlines + ticks in the gutter */}
          {niceTicks(lo, hi, 5).map((t) => (
            <g key={t}>
              <line x1={ax0} x2={ax1} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray="2 4" />
              <text
                x={(ax0 + ax1) / 2}
                y={y(t) + 3.5}
                textAnchor="middle"
                className="num fill-fg-4 text-[10px]"
                stroke="var(--surface)"
                strokeWidth={4}
                paintOrder="stroke"
              >
                {trimTick(format(t))}
              </text>
            </g>
          ))}
          {/* axes */}
          {[ax0, ax1].map((x) => (
            <line key={x} x1={x} x2={x} y1={pad.t - 6} y2={pad.t + ih + 6} stroke="var(--border-strong)" strokeWidth={1.5} strokeLinecap="round" />
          ))}
          {showMedian && (
            <g style={{ opacity: hover != null ? 0.25 : 1, transition: 'opacity .15s' }}>
              <line x1={ax0} x2={ax1} y1={y(mB)} y2={y(mA)} stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="5 4" />
              {[
                [ax0, mB],
                [ax1, mA],
              ].map(([x, v]) => (
                <rect key={x} x={x - 4} y={y(v) - 4} width={8} height={8} transform={`rotate(45 ${x} ${y(v)})`} fill="var(--accent)" stroke="var(--surface)" strokeWidth={1.5} />
              ))}
            </g>
          )}

          {/* lines */}
          {data.map((d, i) => {
            const c = colorOf(d)
            const on = hover === i
            const dim = hover != null && !on
            const y0 = y(d.before)
            const y1 = y(d.after)
            return (
              <g key={d.label} style={{ opacity: dim ? 0.13 : 1, transition: 'opacity .15s' }}>
                <line x1={ax0} x2={ax1} y1={y0} y2={y1} stroke={c} strokeWidth={on ? 3 : 2} strokeLinecap="round" className="anim-fade" style={{ animationDelay: `${i * 40}ms` }} />
                <circle cx={ax0} cy={y0} r={on ? 4.5 : 3.5} fill="var(--surface)" stroke={c} strokeWidth={2} />
                <circle cx={ax1} cy={y1} r={on ? 4.5 : 3.5} fill={c} stroke="var(--surface)" strokeWidth={1.5} />
              </g>
            )
          })}

          {/* labels, both sides */}
          {data.map((d, i) => {
            const c = colorOf(d)
            const on = hover === i
            const dim = hover != null && !on
            const ch = d.after - d.before
            return (
              <g key={d.label} style={{ opacity: dim ? 0.28 : 1, transition: 'opacity .15s' }} {...markHover(setHover, i, { leave: false })}>
                {Math.abs(ly0[i] - y(d.before)) > 1.5 && (
                  <path d={`M${ax0 - 5},${y(d.before)}L${ax0 - 9},${ly0[i]}`} stroke="var(--fg-4)" fill="none" />
                )}
                <text x={ax0 - 12} y={ly0[i] + 4} textAnchor="end" className="text-[12px]">
                  <tspan className={on ? 'fill-fg font-medium' : 'fill-fg-2'}>{d.label}</tspan>
                  <tspan dx={7} className="num fill-fg font-semibold">
                    {format(d.before)}
                  </tspan>
                </text>
                {Math.abs(ly1[i] - y(d.after)) > 1.5 && (
                  <path d={`M${ax1 + 5},${y(d.after)}L${ax1 + 9},${ly1[i]}`} stroke="var(--fg-4)" fill="none" />
                )}
                <text x={ax1 + 12} y={ly1[i] + 4} className="text-[12px]">
                  <tspan className="num fill-fg font-semibold">{format(d.after)}</tspan>
                  <tspan dx={7} className={on ? 'fill-fg font-medium' : 'fill-fg-2'}>
                    {d.label}
                  </tspan>
                  <tspan dx={6} className="num text-[10.5px] font-semibold" fill={c === flatColor ? 'var(--fg-3)' : c}>
                    {signed(ch, df)}
                  </tspan>
                </text>
              </g>
            )
          })}

          {/* wide hit targets along each line */}
          {data.map((d, i) => (
            <line
              key={d.label}
              x1={ax0}
              x2={ax1}
              y1={y(d.before)}
              y2={y(d.after)}
              stroke="transparent"
              strokeWidth={12}
              {...markHover(setHover, i, { leave: false })}
            />
          ))}

          {/* keyboard focus ring: both ends of the keyed line */}
          {nav.pos && hd && (
            <g>
              <circle {...ringCircle(ax0, y(hd.before), 4.5)} />
              <circle {...ringCircle(ax1, y(hd.after), 4.5)} />
            </g>
          )}

          {/* change chip on the hovered line */}
          {hd &&
            (() => {
              const ch = hd.after - hd.before
              const t = signed(ch, df)
              const cw = textW(t, 11.5, 600) + 14
              const mx = (ax0 + ax1) / 2
              const my = (y(hd.before) + y(hd.after)) / 2
              const c = colorOf(hd)
              return (
                <g pointerEvents="none">
                  <rect x={mx - cw / 2} y={my - 10} width={cw} height={20} rx={10} fill="var(--surface)" stroke={c} strokeWidth={1.5} />
                  <text x={mx} y={my + 4} textAnchor="middle" className="num fill-fg text-[11.5px] font-semibold">
                    {t}
                  </text>
                </g>
              )
            })()}
        </svg>
      )}

      {hd && hover != null && (
        <Readout
          x={(ax0 + ax1) / 2}
          y={(y(hd.before) + y(hd.after)) / 2 + ((y(hd.before) + y(hd.after)) / 2 < pad.t + ih / 2 ? 8 : -8)}
          containerWidth={width}
          containerHeight={height - legendH}
          place={(y(hd.before) + y(hd.after)) / 2 < pad.t + ih / 2 ? 'below' : 'above'}
          avoid={(() => {
            const mx = (ax0 + ax1) / 2
            const xa = Math.max(ax0, mx - RWD / 2 - 6)
            const xb = Math.min(ax1, mx + RWD / 2 + 6)
            const ya = lineAt(hd, xa)
            const yb = lineAt(hd, xb)
            return { x0: xa, x1: xb, y0: Math.min(ya, yb) - 4, y1: Math.max(ya, yb) + 4, vertical: true}
          })()}
          title={hd.label}
          rows={[
            { label: labels[0], value: format(hd.before), muted: true },
            { label: labels[1], value: format(hd.after) },
            { label: 'Change', value: signed(hd.after - hd.before, df), color: colorOf(hd) },
            {
              label: 'Relative',
              value: `${signed(((hd.after - hd.before) / Math.abs(hd.before || 1)) * 100, (v) => nums.fixed(v, 1))}%`,
              muted: true,
            },
            { label: 'Rank', value: `#${rankB[hover]} → #${rankA[hover]}`, muted: true },
          ]}
          width={RWD}
        />
      )}
      {nav.pos && hd && (
        <div className="sr-only" aria-live="polite">
          {`${hd.label}: ${labels[0]} ${format(hd.before)}, ${labels[1]} ${format(hd.after)}, change ${signed(hd.after - hd.before, df)}`}
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'label', label: 'Item' },
          { key: 'before', label: labels[0], format: (v) => format(v as number) },
          { key: 'after', label: labels[1], format: (v) => format(v as number) },
          { key: 'change', label: 'Change', format: (v) => signed(v as number, df) },
        ]}
        rows={slopeChartToRows(data)}
      />
      {width > 0 && (
        <ExportLegend
          width={width}
          height={22}
          items={[
            { label: `Risers ${risers}`, color: lowerIsBetter ? fallColor : riseColor, mark: 'line' },
            { label: `Fallers ${fallers}`, color: lowerIsBetter ? riseColor : fallColor, mark: 'line' },
            ...(flat > 0 ? [{ label: `Flat ${flat}`, color: flatColor, mark: 'line' as const }] : []),
            ...(showMedian ? [{ label: 'Median', color: 'var(--accent)', mark: 'line' as const }] : []),
          ]}
        />
      )}

      <div className="absolute inset-x-0 bottom-0 flex h-[22px] flex-wrap items-center gap-x-4 text-[11.5px] text-fg-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[2px] w-3.5 rounded-full" style={{ background: lowerIsBetter ? fallColor : riseColor }} />
          Risers <span className="num font-semibold text-fg-2">{risers}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[2px] w-3.5 rounded-full" style={{ background: lowerIsBetter ? riseColor : fallColor }} />
          Fallers <span className="num font-semibold text-fg-2">{fallers}</span>
        </span>
        {flat > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-full" style={{ background: flatColor }} />
            Flat {threshold > 0 && <>(±{df(threshold)})</>} <span className="num font-semibold text-fg-2">{flat}</span>
          </span>
        )}
        {showMedian && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 border-t-[1.5px] border-dashed border-accent" />
            Median
          </span>
        )}
      </div>
    </div>
  )
}

function rankOf(v: number[]) {
  const order = v.map((_, i) => i).sort((a, b) => v[b] - v[a])
  const r = new Array<number>(v.length)
  order.forEach((k, j) => (r[k] = j + 1))
  return r
}

/** Flat rows for CSV export: one per item, with the change. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function slopeChartToRows(data: SlopeDatum[]) {
  return data.map((d) => ({ label: d.label, before: d.before, after: d.after, change: d.after - d.before }))
}
