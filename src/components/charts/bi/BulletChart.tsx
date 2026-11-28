import { useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, ringRect, useChartNav } from './interaction'
import { biNumbers, niceTicks, signed, textW, trimTick as tick } from './util'

export interface BulletKpi {
  label: string
  /** Unit or scope line under the label, e.g. "$M, quarter to date". */
  sublabel?: string
  value: number
  target: number
  /** Same measure one period earlier; drawn as a small marker. */
  prior?: number
  /** Upper bounds of the poor / satisfactory / good bands; the last one ends the scale. */
  bands: [number, number, number]
  /** Scale start (default 0). */
  min?: number
  /** Lower is better (cost, churn, payback): flips band order and % of target. */
  lowerIsBetter?: boolean
  format?: (v: number) => string
}

const BAND = [24, 14, 6.5] // % of --fg over the surface: poor → good

/** % of target, where 100% means on target regardless of direction. */
const attain = (d: BulletKpi) => (d.lowerIsBetter ? d.target / d.value : d.value / d.target)
const statusColor = (a: number) => (a >= 1 ? 'var(--green)' : a >= 0.95 ? 'var(--amber)' : 'var(--red)')

/**
 * Stephen Few bullet graphs: one row (or column) per KPI with qualitative bands
 * (poor / satisfactory / good), the actual as a dark bar, the target as a tick and
 * the prior period as a small marker, plus value, % of target and change labels.
 * Data: `BulletKpi[]`, each with its own scale (`bands[2]` is the scale end).
 *
 * Interaction: hover, tap or drag over KPIs; Tab to the chart, then arrows (Home/End)
 * step through them, Esc clears. Comfortable up to ~8 KPIs per chart at the default
 * height; more simply get thinner rows.
 */
export function BulletChart({
  data,
  orientation = 'horizontal',
  height = 340,
  color = 'var(--fg)',
  format: formatIn,
  bandLabels = ['Poor', 'Satisfactory', 'Good'],
  priorLabel = 'Prior period',
  showTicks = true,
  legend = true,
  locale,
  className,
  ariaLabel = 'Bullet graphs comparing each KPI with its target and prior period',
}: {
  data: BulletKpi[]
  orientation?: 'horizontal' | 'vertical'
  height?: number
  /** Colour of the actual bar. */
  color?: string
  format?: (v: number) => string
  bandLabels?: [string, string, string]
  priorLabel?: string
  showTicks?: boolean
  legend?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => nums.group(v, 1))
  const nav = useChartNav({
    count: data.length,
    axis: orientation === 'horizontal' ? 'y' : 'x',
    onMove: (p) => setHover(p.i),
    onClear: () => setHover(null),
    start: hover != null ? { i: hover, j: 0 } : null,
  })
  const legendH = legend ? 30 : 0
  const H = height - legendH
  const n = data.length
  const f = (d: BulletKpi) => d.format ?? format

  const bandFill = (d: BulletKpi, i: number) =>
    `color-mix(in oklab, var(--fg) ${BAND[d.lowerIsBetter ? 2 - i : i]}%, var(--surface))`

  /* ---------------- horizontal ---------------- */
  const renderH = () => {
    const LW = Math.min(212, Math.max(130, width * 0.22))
    const RW = Math.min(196, Math.max(150, width * 0.19))
    const x0 = LW
    const x1 = width - RW
    const rowH = H / n
    const bh = Math.min(24, rowH * 0.4)
    return data.map((d, i) => {
      const lo = d.min ?? 0
      const hi = d.bands[2]
      const sx = (v: number) => x0 + ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (x1 - x0)
      const cy = rowH * i + rowH / 2 - (showTicks ? 6 : 0)
      const top = cy - bh / 2
      const a = attain(d)
      const on = hover === i
      const dim = hover != null && !on
      const fv = f(d)
      const delta = d.prior != null ? (d.value - d.prior) / Math.abs(d.prior) : null
      const good = delta != null && (d.lowerIsBetter ? delta < 0 : delta > 0)
      const bands = [lo, ...d.bands]
      return (
        <g
          key={d.label}
          tabIndex={0}
          role="listitem"
          aria-label={`${d.label}: ${fv(d.value)} against target ${fv(d.target)}, ${Math.round(a * 100)}% of target`}
          {...markHover(setHover, i, { leave: false })}
          className="outline-none"
          style={{ opacity: dim ? 0.5 : 1, transition: 'opacity .15s' }}
        >
          <rect x={0} y={rowH * i} width={width} height={rowH} rx={10} fill={on ? 'var(--surface-3)' : 'transparent'} />
          {on && nav.pos && <rect {...ringRect(0, rowH * i, width, rowH, { pad: 0, rx: 10 })} />}
          <text x={12} y={cy - 2} className="fill-fg text-[13px] font-medium">
            {d.label}
          </text>
          {d.sublabel && (
            <text x={12} y={cy + 13} className="fill-fg-3 text-[11.5px]">
              {d.sublabel}
            </text>
          )}
          {bands.slice(0, 3).map((b, k) => (
            <rect key={k} x={sx(b)} y={top} width={Math.max(0, sx(bands[k + 1]) - sx(b))} height={bh} fill={bandFill(d, k)} rx={k === 0 ? 0 : 0} />
          ))}
          {/* band boundaries */}
          {[d.bands[0], d.bands[1]].map((b, k) => (
            <line key={k} x1={sx(b)} x2={sx(b)} y1={top} y2={top + bh} stroke="var(--surface)" strokeOpacity={0.9} strokeWidth={1} />
          ))}
          <rect
            x={sx(lo)}
            y={cy - bh * 0.19}
            width={Math.max(1, sx(d.value) - sx(lo))}
            height={bh * 0.38}
            rx={1.5}
            fill={color}
            className="anim-grow-x"
            style={{ transformBox: 'fill-box', animationDelay: `${i * 60}ms` }}
          />
          {d.prior != null && (
            <path
              d={`M${sx(d.prior) - 4.5},${top - 1.5}L${sx(d.prior) + 4.5},${top - 1.5}L${sx(d.prior)},${top + 5}Z`}
              fill="var(--fg-2)"
              stroke="var(--surface)"
              strokeWidth={1}
              strokeLinejoin="round"
            />
          )}
          <rect x={sx(d.target) - 1.25} y={cy - bh * 0.4} width={2.5} height={bh * 0.8} rx={1} fill="var(--fg)" />
          {showTicks &&
            niceTicks(lo, hi, 5).map((t) => (
              <g key={t}>
                <line x1={sx(t)} x2={sx(t)} y1={top + bh} y2={top + bh + 3} stroke="var(--fg-4)" />
                <text x={sx(t)} y={top + bh + 14} textAnchor={sx(t) > x1 - 8 ? 'end' : 'middle'} className="num fill-fg-3 text-[10.5px]">
                  {tick(fv(t))}
                </text>
              </g>
            ))}
          {/* value column */}
          <text x={x1 + 18} y={cy + 1} className="num fill-fg text-[15px] font-semibold">
            {fv(d.value)}
          </text>
          {(() => {
            const vx = x1 + 18 + textW(fv(d.value), 15, 600) + 8
            const pct = `${Math.round(a * 100)}%`
            const cw = textW(pct, 11, 600) + 12
            const c = statusColor(a)
            return (
              <g>
                <rect x={vx} y={cy - 12} width={cw} height={17} rx={5} fill={`color-mix(in oklab, ${c} 14%, transparent)`} />
                <text x={vx + cw / 2} y={cy + 0.5} textAnchor="middle" className="num text-[11px] font-semibold" fill={`color-mix(in oklab, ${c} 82%, var(--fg))`}>
                  {pct}
                </text>
              </g>
            )
          })()}
          <text x={x1 + 18} y={cy + 16} className="num fill-fg-3 text-[11px]">
            of {fv(d.target)} target
            {delta != null && (
              <tspan dx={6} fill={good ? 'var(--green)' : 'var(--red)'} className="font-medium">
                {signed(delta * 100, (v) => nums.fixed(v, 1))}%
              </tspan>
            )}
          </text>
        </g>
      )
    })
  }

  /* ---------------- vertical ---------------- */
  const renderV = () => {
    const colW = width / n
    const topH = 56
    const botH = 44
    const y0 = topH
    const y1 = H - botH
    const bw = Math.min(34, colW * 0.2)
    return data.map((d, i) => {
      const lo = d.min ?? 0
      const hi = d.bands[2]
      const sy = (v: number) => y1 - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (y1 - y0)
      const cx = colW * i + colW / 2 + (showTicks ? 8 : 0)
      const left = cx - bw / 2
      const a = attain(d)
      const on = hover === i
      const dim = hover != null && !on
      const fv = f(d)
      const bands = [lo, ...d.bands]
      const pct = `${Math.round(a * 100)}%`
      const c = statusColor(a)
      const cw = textW(pct, 11, 600) + 12
      return (
        <g
          key={d.label}
          tabIndex={0}
          role="listitem"
          aria-label={`${d.label}: ${fv(d.value)} against target ${fv(d.target)}`}
          {...markHover(setHover, i, { leave: false })}
          className="outline-none"
          style={{ opacity: dim ? 0.5 : 1, transition: 'opacity .15s' }}
        >
          <rect x={colW * i} y={0} width={colW} height={H} rx={12} fill={on ? 'var(--surface-3)' : 'transparent'} />
          {on && nav.pos && <rect {...ringRect(colW * i, 0, colW, H, { pad: 0, rx: 12 })} />}
          <text x={colW * i + colW / 2} y={20} textAnchor="middle" className="num fill-fg text-[15px] font-semibold">
            {fv(d.value)}
          </text>
          <rect x={colW * i + colW / 2 - cw / 2} y={28} width={cw} height={17} rx={5} fill={`color-mix(in oklab, ${c} 14%, transparent)`} />
          <text x={colW * i + colW / 2} y={40.5} textAnchor="middle" className="num text-[11px] font-semibold" fill={`color-mix(in oklab, ${c} 82%, var(--fg))`}>
            {pct}
          </text>
          {bands.slice(0, 3).map((b, k) => (
            <rect key={k} x={left} y={sy(bands[k + 1])} width={bw} height={Math.max(0, sy(b) - sy(bands[k + 1]))} fill={bandFill(d, k)} />
          ))}
          {[d.bands[0], d.bands[1]].map((b, k) => (
            <line key={k} x1={left} x2={left + bw} y1={sy(b)} y2={sy(b)} stroke="var(--surface)" strokeOpacity={0.9} />
          ))}
          <rect
            x={cx - bw * 0.19}
            y={sy(d.value)}
            width={bw * 0.38}
            height={Math.max(1, sy(lo) - sy(d.value))}
            rx={1.5}
            fill={color}
            className="anim-grow-y"
            style={{ transformBox: 'fill-box', animationDelay: `${i * 60}ms` }}
          />
          {d.prior != null && (
            <path
              d={`M${left + bw + 1.5},${sy(d.prior) - 4.5}L${left + bw + 1.5},${sy(d.prior) + 4.5}L${left + bw - 5},${sy(d.prior)}Z`}
              fill="var(--fg-2)"
              stroke="var(--surface)"
              strokeLinejoin="round"
            />
          )}
          <rect x={cx - bw * 0.4} y={sy(d.target) - 1.25} width={bw * 0.8} height={2.5} rx={1} fill="var(--fg)" />
          {showTicks &&
            niceTicks(lo, hi, 4).map((t) => (
              <g key={t}>
                <line x1={left - 3} x2={left} y1={sy(t)} y2={sy(t)} stroke="var(--fg-4)" />
                <text x={left - 6} y={sy(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[10px]">
                  {tick(fv(t))}
                </text>
              </g>
            ))}
          <text x={colW * i + colW / 2} y={y1 + 20} textAnchor="middle" className="fill-fg text-[12.5px] font-medium">
            {d.label}
          </text>
          {d.sublabel && (
            <text x={colW * i + colW / 2} y={y1 + 35} textAnchor="middle" className="fill-fg-3 text-[11px]">
              {d.sublabel}
            </text>
          )}
        </g>
      )
    })
  }

  const hd = hover != null ? data[hover] : null
  let tip = null
  if (hd && width > 0) {
    const fv = f(hd)
    const a = attain(hd)
    const lo = hd.min ?? 0
    const delta = hd.prior != null ? hd.value - hd.prior : null
    const band = hd.value <= hd.bands[0] ? 0 : hd.value <= hd.bands[1] ? 1 : 2
    const bandName = bandLabels[hd.lowerIsBetter ? 2 - band : band]
    const rows = [
      { label: 'Actual', value: fv(hd.value), color },
      { label: 'Target', value: fv(hd.target), color: 'var(--fg)', line: true },
      { label: hd.lowerIsBetter ? 'Over target' : 'Gap to target', value: signed(hd.value - hd.target, fv), muted: true },
      ...(hd.prior != null && delta != null
        ? [{ label: priorLabel, value: `${fv(hd.prior)}  (${signed(delta, fv)})`, color: 'var(--fg-2)', muted: true }]
        : []),
    ]
    let x: number
    let y: number
    let avoid: { x0: number; x1: number; y0: number; y1: number; cy?: number }
    if (orientation === 'horizontal') {
      const LW = Math.min(212, Math.max(130, width * 0.22))
      const RW = Math.min(196, Math.max(150, width * 0.19))
      const toX = (v: number) => LW + ((Math.max(lo, Math.min(hd.bands[2], v)) - lo) / (hd.bands[2] - lo)) * (width - RW - LW)
      const sx = LW + ((Math.max(hd.value, hd.target) - lo) / (hd.bands[2] - lo)) * (width - RW - LW)
      x = Math.min(sx, width - RW - 10)
      y = (H / n) * hover! + H / n / 2
      // Keep the hovered row's measure (bands up to the furthest of actual, target, prior) clear.
      const far = Math.max(toX(hd.value), toX(hd.target), hd.prior != null ? toX(hd.prior) : 0)
      const rowH = H / n
      avoid = { x0: LW - 4, x1: Math.min(width - RW - 4, far + 8), y0: rowH * hover! + 4, y1: rowH * (hover! + 1) - 4, cy: y }
    } else {
      const colW = width / n
      x = colW * hover! + colW / 2 + 22
      y = H / 2
      avoid = { x0: colW * hover! + 2, x1: colW * (hover! + 1) - 2, y0: 0, y1: H, cy: y }
    }
    tip = (
      <Readout
        x={x}
        y={y}
        containerWidth={orientation === 'horizontal' ? width - Math.min(196, Math.max(150, width * 0.19)) : width}
        containerHeight={H}
        avoid={avoid}
        eyebrow={hd.sublabel}
        title={hd.label}
        headline={
          <span className="flex items-baseline gap-2">
            {Math.round(a * 100)}%
            <span className="text-[11.5px] font-medium text-fg-3">of target · {bandName.toLowerCase()}</span>
          </span>
        }
        rows={rows}
        foot={
          hd.lowerIsBetter
            ? `Lower is better. Good below ${fv(hd.bands[0])}, poor above ${fv(hd.bands[1])}.`
            : `Poor below ${fv(hd.bands[0])}, good above ${fv(hd.bands[1])}.`
        }
        width={212}
      />
    )
  }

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
        <svg width={width} height={H} className="overflow-visible" role="list">
          {orientation === 'horizontal' ? renderH() : renderV()}
        </svg>
      )}
      {tip}
      {nav.pos && hd && (
        <div className="sr-only" aria-live="polite">
          {`${hd.label}: ${f(hd)(hd.value)} against target ${f(hd)(hd.target)}, ${Math.round(attain(hd) * 100)}% of target`}
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'label', label: 'KPI' },
          { key: 'value', label: 'Actual', format: (v, r) => (data.find((d) => d.label === r.label)?.format ?? format)(v as number) },
          { key: 'target', label: 'Target', format: (v, r) => (data.find((d) => d.label === r.label)?.format ?? format)(v as number) },
          { key: 'prior', label: priorLabel, format: (v, r) => (v == null ? '–' : (data.find((d) => d.label === r.label)?.format ?? format)(v as number)) },
          { key: 'attainment', label: '% of target', format: (v) => `${Math.round((v as number) * 100)}%` },
        ]}
        rows={bulletChartToRows(data)}
      />
      {legend && width > 0 && (
        <ExportLegend
          width={width}
          height={22}
          x={12}
          items={[
            { label: bandLabels.join(' / '), color: 'color-mix(in oklab, var(--fg) 14%, var(--surface))', mark: 'bar' },
            { label: 'Actual', color, mark: 'bar' },
            { label: 'Target', color: 'var(--fg)', mark: 'tick' },
            { label: priorLabel, color: 'var(--fg-2)', mark: 'diamond' },
          ]}
        />
      )}
      {legend && (
        <div className="absolute inset-x-0 bottom-0 flex h-[22px] flex-wrap items-center gap-x-4 gap-y-1 px-3 text-[11.5px] text-fg-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="flex">
              {BAND.map((b, i) => (
                <span key={i} className="h-2.5 w-3.5" style={{ background: `color-mix(in oklab, var(--fg) ${b}%, var(--surface))` }} />
              ))}
            </span>
            {bandLabels.join(' / ')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1 w-4 rounded-[1px]" style={{ background: color }} />
            Actual
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-[2.5px] rounded-[1px] bg-fg" />
            Target
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width={9} height={7} className="overflow-visible">
              <path d="M0,0L9,0L4.5,6.5Z" fill="var(--fg-2)" />
            </svg>
            {priorLabel}
          </span>
          <span className="ml-auto inline-flex items-center gap-2">
            <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-green" />≥ 100%</span>
            <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-amber" />95–99%</span>
            <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-red" />&lt; 95% of target</span>
          </span>
        </div>
      )}
    </div>
  )
}

/** Flat rows for CSV export: one per KPI with its target, prior, bands and attainment (1 = on target). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function bulletChartToRows(data: BulletKpi[]) {
  return data.map((d) => ({
    label: d.label,
    value: d.value,
    target: d.target,
    prior: d.prior ?? null,
    attainment: attain(d),
    min: d.min ?? 0,
    poorTo: d.bands[0],
    satisfactoryTo: d.bands[1],
    goodTo: d.bands[2],
    lowerIsBetter: !!d.lowerIsBetter,
  }))
}
