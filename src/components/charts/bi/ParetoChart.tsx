import { useId, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { niceMax } from '../bars'
import { linePath } from '../lines'
import { ChartDataTable } from '../a11y'
import { Readout } from './Readout'
import { markHover, ringRect, useChartNav } from './interaction'
import { biNumbers, niceTicks, textW, wrap2 } from './util'

const clip = (s: string, max: number) => {
  if (textW(s, 11) <= max) return s
  while (s.length > 1 && textW(s + '…', 11) > max) s = s.slice(0, -1)
  return s + '…'
}

export interface ParetoDatum {
  label: string
  value: number
}

/**
 * Pareto chart: categories sorted largest first as bars, with the cumulative
 * share as a line on a second (0–100%) axis, a threshold line (80% by default)
 * and the "vital few" categories that reach it shaded and called out.
 * Data: `{ label, value }[]` (sorted for you unless `sort` is false).
 *
 * Interaction: hover, tap or drag across bars; Tab to the chart, then ←/→ (Home/End)
 * step through categories, Esc clears. Comfortable up to ~40 categories (labels
 * angle, then thin out); any count renders without stalling.
 */
export function ParetoChart({
  data,
  height = 380,
  threshold = 0.8,
  sort = true,
  format: formatIn,
  unit = '',
  barColor = 'var(--accent)',
  restColor = 'color-mix(in oklab, var(--fg) 16%, var(--surface))',
  lineColor = 'var(--fg)',
  valueLabels = true,
  locale,
  className,
  ariaLabel = 'Pareto chart of categories with cumulative share',
}: {
  data: ParetoDatum[]
  height?: number
  /** Cumulative share (0–1) that defines the vital few. */
  threshold?: number
  sort?: boolean
  format?: (v: number) => string
  /** Plural noun for the measure, e.g. "failures". */
  unit?: string
  barColor?: string
  restColor?: string
  lineColor?: string
  valueLabels?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const uid = useId().replace(/:/g, '')
  const nums = biNumbers(locale)
  const format = formatIn ?? nums.int
  const pctTxt = (v: number) => nums.fixed(v * 100, 1)

  const rows = sort ? [...data].sort((a, b) => b.value - a.value) : data
  const total = rows.reduce((a, d) => a + d.value, 0) || 1
  const cum = cumulativeShare(rows, total)
  const vital = Math.max(1, cum.findIndex((c) => c >= threshold - 1e-9) + 1)

  const n = rows.length
  const iw = Math.max(0, width - 92)
  const slot = iw / n
  /* Labels that won't fit in two lines under their bar are set at an angle instead. */
  const angled = rows.some((d) => wrap2(d.label, slot - 6, 11).some((l) => l.endsWith('…')))
  const longest = Math.min(110, Math.max(...rows.map((d) => textW(d.label, 11))))
  const pad = { l: 46, r: 46, t: 40, b: angled ? Math.round(18 + longest * 0.64) : 42 }
  const ih = height - pad.t - pad.b
  const bw = Math.min(56, slot * 0.66)
  const max = niceMax(Math.max(...rows.map((d) => d.value), 1))
  const yL = (v: number) => pad.t + ih - (v / max) * ih
  const yR = (p: number) => pad.t + ih - p * ih
  const cx = (i: number) => pad.l + slot * i + slot / 2
  const vitalX = pad.l + slot * vital

  // where the cumulative line crosses the threshold
  const k = cum.findIndex((c) => c >= threshold)
  const crossX =
    k <= 0 ? cx(0) : cx(k - 1) + ((threshold - cum[k - 1]) / (cum[k] - cum[k - 1])) * (cx(k) - cx(k - 1))

  const pts = rows.map((_, i) => [cx(i), yR(cum[i])] as [number, number])
  const hd = hover != null ? rows[hover] : null
  const callout = `Vital few · ${vital} of ${n} · ${pctTxt(cum[vital - 1])}% of ${unit || 'total'}`
  const nav = useChartNav({ count: n, onMove: (p) => setHover(p.i), onClear: () => setHover(null), start: hover != null ? { i: hover, j: 0 } : null })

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
          <defs>
            <pattern id={`${uid}-h`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1={0} x2={0} y1={0} y2={7} stroke={barColor} strokeOpacity={0.16} strokeWidth={2} />
            </pattern>
          </defs>

          {/* vital few region */}
          <rect x={pad.l} y={pad.t - 26} width={vitalX - pad.l} height={ih + 26} rx={8} fill={`color-mix(in oklab, ${barColor} 6%, transparent)`} />
          <rect x={pad.l} y={pad.t - 26} width={vitalX - pad.l} height={ih + 26} rx={8} fill={`url(#${uid}-h)`} opacity={0.6} />
          <text x={pad.l + 10} y={pad.t - 9} className="text-[11.5px] font-semibold" fill={`color-mix(in oklab, ${barColor} 70%, var(--fg))`}>
            {textW(callout, 11.5, 600) < vitalX - pad.l - 16 ? callout : `Vital few · ${vital}`}
          </text>
          <text x={vitalX + 10} y={pad.t - 9} className="fill-fg-3 text-[11.5px]">
            Trivial many · {n - vital}
          </text>
          <line x1={vitalX} x2={vitalX} y1={pad.t - 26} y2={pad.t + ih} stroke={barColor} strokeOpacity={0.55} strokeDasharray="3 3" />

          {/* left axis + grid */}
          {niceTicks(0, max, 4).map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={yL(t)} y2={yL(t)} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : '2 4'} />
              <text x={pad.l - 10} y={yL(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {nums.short(t)}
              </text>
            </g>
          ))}
          {/* right axis */}
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => (
            <text key={p} x={pad.l + iw + 10} y={yR(p) + 3.5} className="num fill-fg-3 text-[11px]">
              {Math.round(p * 100)}%
            </text>
          ))}

          {/* hover band */}
          {hover != null && (
            <line x1={cx(hover)} x2={cx(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--fg-3)" strokeDasharray="2 3" />
          )}

          {/* bars */}
          {rows.map((d, i) => {
            const x = cx(i) - bw / 2
            const y = yL(d.value)
            const h = pad.t + ih - y
            const r = Math.min(4, bw / 2, h)
            const isV = i < vital
            const dim = hover != null && hover !== i
            return (
              <g key={d.label} style={{ opacity: dim ? 0.6 : 1, transition: 'opacity .15s' }}>
                <path
                  d={`M${x},${pad.t + ih}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${pad.t + ih}Z`}
                  fill={isV ? barColor : restColor}
                  className="anim-grow-y"
                  style={{ transformBox: 'fill-box', animationDelay: `${i * 45}ms` }}
                />
                {valueLabels && bw >= 24 && (
                  <text x={cx(i)} y={y - 6} textAnchor="middle" className={cn('num text-[10.5px]', isV ? 'fill-fg-2 font-medium' : 'fill-fg-3')}>
                    {d.value >= 1e4 ? nums.short(d.value) : format(d.value)}
                  </text>
                )}
                {angled ? (
                  <text
                    x={cx(i) + 4}
                    y={pad.t + ih + 14}
                    textAnchor="end"
                    transform={`rotate(-40 ${cx(i) + 4} ${pad.t + ih + 14})`}
                    className={cn('text-[11px]', hover === i ? 'fill-fg font-medium' : isV ? 'fill-fg-2' : 'fill-fg-3')}
                  >
                    {clip(d.label, 110)}
                  </text>
                ) : (
                  wrap2(d.label, slot - 6, 11).map((line, li) => (
                    <text
                      key={li}
                      x={cx(i)}
                      y={pad.t + ih + 16 + li * 13}
                      textAnchor="middle"
                      className={cn('text-[11px]', hover === i ? 'fill-fg font-medium' : isV ? 'fill-fg-2' : 'fill-fg-3')}
                    >
                      {line}
                    </text>
                  ))
                )}
              </g>
            )
          })}

          {/* threshold */}
          <line x1={pad.l} x2={pad.l + iw} y1={yR(threshold)} y2={yR(threshold)} stroke="var(--red)" strokeOpacity={0.75} strokeWidth={1.25} strokeDasharray="5 4" />
          <rect x={pad.l + iw + 4} y={yR(threshold) - 9} width={40} height={18} rx={9} fill="var(--red)" />
          <text x={pad.l + iw + 24} y={yR(threshold) + 4} textAnchor="middle" className="num text-[10.5px] font-semibold" fill="var(--surface)">
            {Math.round(threshold * 100)}%
          </text>

          {/* cumulative line */}
          <path d={linePath(pts)} fill="none" stroke={lineColor} strokeWidth={1.75} strokeLinejoin="round" className="anim-fade" />
          {pts.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={hover === i ? 5 : 3.25} fill="var(--surface)" stroke={lineColor} strokeWidth={hover === i ? 2.25 : 1.75} />
          ))}
          <circle cx={crossX} cy={yR(threshold)} r={4.5} fill="var(--red)" stroke="var(--surface)" strokeWidth={2} />
          {/* cumulative share at the vital-few boundary */}
          <text
            x={pts[vital - 1][0] - 9}
            y={pts[vital - 1][1] - 9}
            textAnchor="end"
            className="num fill-fg text-[11.5px] font-semibold"
            stroke="var(--surface)"
            strokeWidth={4}
            paintOrder="stroke"
          >
            {pctTxt(cum[vital - 1])}%
          </text>

          {/* hit slots */}
          {rows.map((d, i) => (
            <rect key={d.label} x={pad.l + slot * i} y={pad.t} width={slot} height={ih + pad.b} fill="transparent" {...markHover(setHover, i, { leave: false })} />
          ))}

          {/* keyboard focus ring */}
          {nav.pos && hover != null && (
            <rect {...ringRect(cx(hover) - bw / 2, Math.min(yL(rows[hover].value), yR(cum[hover])) - 4, bw, pad.t + ih - Math.min(yL(rows[hover].value), yR(cum[hover])) + 4, { pad: 4, rx: 6 })} />
          )}
        </svg>
      )}

      {hd && hover != null && (
        <Readout
          x={cx(hover) + bw / 2}
          y={Math.min(yL(hd.value), yR(cum[hover])) + 40}
          containerWidth={width}
          containerHeight={height}
          avoid={{
            x0: cx(Math.max(0, hover - 1)) - bw / 2 - 2,
            x1: cx(Math.min(n - 1, hover + 1)) + bw / 2 + 2,
            y0: Math.min(...[hover - 1, hover, hover + 1].filter((k) => k >= 0 && k < n).map((k) => yL(rows[k].value))) - 18,
            y1: pad.t + ih,
            top: pad.t + 4,
            vertical: true,
          }}
          eyebrow={`#${hover + 1} · ${hover < vital ? 'vital few' : 'trivial many'}`}
          title={hd.label}
          headline={
            <span className="flex items-baseline gap-1.5">
              {format(hd.value)}
              <span className="text-[11.5px] font-medium text-fg-3">{unit}</span>
            </span>
          }
          rows={[
            { label: 'Share of total', value: `${pctTxt(hd.value / total)}%`, color: hover < vital ? barColor : restColor },
            { label: 'Cumulative', value: `${pctTxt(cum[hover])}%`, color: lineColor, line: true },
            {
              label: `To ${Math.round(threshold * 100)}% line`,
              value: cum[hover] >= threshold ? 'reached' : `${pctTxt(threshold - cum[hover])} pts`,
              muted: true,
            },
          ]}
          width={200}
        />
      )}
      {nav.pos && hd && (
        <div className="sr-only" aria-live="polite">
          {`${hd.label}: ${format(hd.value)}, cumulative ${pctTxt(cum[hover!])}%`}
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'label', label: 'Category' },
          { key: 'value', label: unit || 'Value', format: (v) => format(v as number) },
          { key: 'share', label: 'Share', format: (v) => `${pctTxt(v as number)}%` },
          { key: 'cumulative', label: 'Cumulative', format: (v) => `${pctTxt(v as number)}%` },
        ]}
        rows={paretoChartToRows(data, sort)}
      />
    </div>
  )
}

function cumulativeShare(rows: ParetoDatum[], total: number) {
  const out: number[] = []
  let run = 0
  for (const d of rows) {
    run += d.value
    out.push(run / total)
  }
  return out
}

/** Flat rows for CSV export: sorted like the chart, with share and cumulative share (0–1). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function paretoChartToRows(data: ParetoDatum[], sort = true) {
  const rows = sort ? [...data].sort((a, b) => b.value - a.value) : data
  const total = rows.reduce((a, d) => a + d.value, 0) || 1
  const cum = cumulativeShare(rows, total)
  return rows.map((d, i) => ({ label: d.label, value: d.value, share: d.value / total, cumulative: cum[i] }))
}
