import { useId } from 'react'
import { smoothPath, Tooltip } from '@/components/charts'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { history } from './data'

/** Flat rows (one per month, $K) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function mrrGrowthToRows(data: typeof history = history) {
  return data.map((d) => ({ month: `${d.month} ${d.year}`, mrrK: d.mrr, gainedK: d.gained, lostK: d.lost, netK: d.net }))
}

/**
 * MRR line (top band) over a diverging movement strip (bottom band):
 * gained MRR rises above the zero line, lost MRR hangs below it.
 *
 * Hover, tap or drag to scrub; focus + arrow keys step through months.
 * Comfortable up to ~36 months.
 */
export function MrrGrowth({ height = 290, className, ariaLabel = 'MRR and monthly movement' }: { height?: number; className?: string; ariaLabel?: string }) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const nav = useChartHover(history.length)

  const padL = 44
  const padR = 12
  const padT = 14
  const xAxis = 22
  const gapMid = 22
  const innerW = Math.max(0, width - padL - padR)
  const topH = (height - padT - xAxis - gapMid) * 0.6
  const botH = height - padT - xAxis - gapMid - topH
  const n = history.length
  const step = innerW / n
  const x = (i: number) => padL + step * i + step / 2

  const lo = 300
  const hi = 500
  const yT = (v: number) => padT + topH - ((v - lo) / (hi - lo)) * topH
  const botTop = padT + topH + gapMid
  const upMax = 52
  const dnMax = 22
  const zero = botTop + (botH * upMax) / (upMax + dnMax)
  const yB = (v: number) => (v >= 0 ? zero - (v / upMax) * (zero - botTop) : zero + (-v / dnMax) * (botTop + botH - zero))
  const bw = Math.min(16, step * 0.34)

  const pts = history.map((d, i) => [x(i), yT(d.mrr)] as [number, number])
  const line = smoothPath(pts)
  const last = pts[n - 1]
  const hover = nav.point ? Math.max(0, Math.min(n - 1, Math.floor((nav.point.x - padL) / step))) : (nav.key?.i ?? null)

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${history[0].month} ${history[0].year} to ${history[n - 1].month} ${history[n - 1].year}, ending at $${history[n - 1].mrr.toFixed(1)}K. Use arrow keys to read months.`}
      className={cn('relative w-full select-none', FOCUS_RING, className)}
      {...nav.bind}
      onKeyDown={(e) => {
        // Escape clears the readout first; with nothing selected it reaches the page.
        if (e.key === 'Escape' && hover != null) e.stopPropagation()
        nav.bind.onKeyDown(e)
      }}
      style={{ ...nav.bind.style, height }}
    >
      <ChartDataTable
        caption={`${ariaLabel} ($K)`}
        columns={[
          { key: 'month', label: 'Month' },
          { key: 'mrrK', label: 'MRR', align: 'right' },
          { key: 'gainedK', label: 'Gained', align: 'right' },
          { key: 'lostK', label: 'Lost', align: 'right' },
          { key: 'netK', label: 'Net new', align: 'right' },
        ]}
        rows={mrrGrowthToRows()}
      />
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            <linearGradient id={`${gid}-a`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity={0.26} />
              <stop offset="1" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
            <clipPath id={`${gid}-r`}>
              <rect x={0} y={0} width={width} height={height} className="anim-grow-x" />
            </clipPath>
          </defs>

          {[300, 400, 500].map((t) => (
            <g key={t}>
              <line x1={padL} x2={width - padR} y1={yT(t)} y2={yT(t)} stroke="var(--border)" strokeDasharray={t === lo ? undefined : '3 4'} />
              <text x={padL - 10} y={yT(t) + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                ${t}K
              </text>
            </g>
          ))}
          {/* lower band frame */}
          <rect x={padL} y={botTop - 6} width={innerW} height={botH + 12} rx={10} fill="var(--surface-2)" />
          <line x1={padL + 6} x2={width - padR - 6} y1={zero} y2={zero} stroke="var(--border-strong)" />
          <text x={padL - 10} y={yB(40) + 4} textAnchor="end" className="num fill-fg-3 text-[10.5px]">+40</text>
          <text x={padL - 10} y={yB(-20) + 4} textAnchor="end" className="num fill-fg-3 text-[10.5px]">−20</text>
          <text x={padL - 10} y={zero + 4} textAnchor="end" className="num fill-fg-3 text-[10.5px]">0</text>

          {hover != null && (
            <rect x={x(hover) - step / 2 + 2} y={padT - 4} width={step - 4} height={height - padT - xAxis + 6} rx={8} fill="color-mix(in oklab, var(--fg) 4%, transparent)" />
          )}

          <g clipPath={`url(#${gid}-r)`}>
            <path d={`${line}L${last[0]},${yT(lo)}L${pts[0][0]},${yT(lo)}Z`} fill={`url(#${gid}-a)`} />
            <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.4} strokeLinecap="round" />
          </g>

          {history.map((d, i) => (
            <g key={i} style={{ opacity: hover != null && hover !== i ? 0.45 : 1, transition: 'opacity .15s' }}>
              <rect
                x={x(i) - bw / 2}
                y={yB(d.gained)}
                width={bw}
                height={zero - yB(d.gained) - 1}
                rx={Math.min(4, bw / 2)}
                fill="color-mix(in oklab, var(--accent) 78%, var(--surface))"
                className="anim-grow-y"
                style={{ transformBox: 'fill-box', transformOrigin: 'bottom', animationDelay: `${i * 30}ms` }}
              />
              <rect
                x={x(i) - bw / 2}
                y={zero + 1}
                width={bw}
                height={yB(-d.lost) - zero - 1}
                rx={Math.min(4, bw / 2)}
                fill="color-mix(in oklab, var(--red) 70%, var(--surface))"
                className="anim-grow-y"
                style={{ transformBox: 'fill-box', transformOrigin: 'top', animationDelay: `${i * 30}ms` }}
              />
              <text
                x={x(i)}
                y={height - 5}
                textAnchor="middle"
                className={cn('text-[11px]', hover === i || i === n - 1 ? 'fill-fg font-medium' : 'fill-fg-3')}
              >
                {d.month}
              </text>
            </g>
          ))}

          {/* points */}
          {pts.map((p, i) =>
            i === n - 1 || hover === i ? (
              <circle key={i} cx={p[0]} cy={p[1]} r={4.5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2.2} />
            ) : (
              <circle key={i} cx={p[0]} cy={p[1]} r={2} fill="var(--accent)" opacity={0.5} />
            ),
          )}
          {/* End-value pill for exported SVG/PNG only (HTML pill shows on screen). */}
          <text className="hidden" aria-hidden x={last[0] - 10} y={last[1] - 12} textAnchor="end" fontSize={11} fontWeight={600} fill="var(--accent)">
            ${history[n - 1].mrr.toFixed(1)}K
          </text>
        </svg>
      )}
      {width > 0 && (
        <span
          className="num pointer-events-none absolute -translate-x-full -translate-y-1/2 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-fg shadow-btn"
          style={{ left: last[0] - 10, top: last[1] - 16 }}
        >
          $482.6K
        </span>
      )}
      {hover != null && width > 0 && (
        <Tooltip
          x={x(hover)}
          y={yT(history[hover].mrr) + 30}
          containerWidth={width}
          title={`${history[hover].month} ${history[hover].year}`}
          rows={[
            { label: 'MRR', value: `$${history[hover].mrr.toFixed(1)}K`, color: 'var(--accent)' },
            { label: 'Gained', value: `+$${history[hover].gained.toFixed(1)}K`, color: 'color-mix(in oklab, var(--accent) 78%, var(--surface))' },
            { label: 'Lost', value: `−$${history[hover].lost.toFixed(1)}K`, color: 'var(--red)' },
            { label: 'Net new', value: `+$${history[hover].net.toFixed(1)}K` },
          ]}
        />
      )}
    </div>
  )
}
