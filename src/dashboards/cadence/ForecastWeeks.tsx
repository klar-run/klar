import { useId, useState, type PointerEvent } from 'react'
import { Tooltip } from '@/components/charts'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { forecast, QUOTA } from './data'

// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export const fcColors = {
  closed: 'var(--green)',
  commit: 'var(--accent)',
  best: 'color-mix(in oklab, var(--accent) 42%, var(--surface))',
  pipeline: 'var(--surface-4)',
}

/** Flat rows (one per week, cumulative $M) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function forecastWeeksToRows(data: typeof forecast = forecast) {
  return data.map((f) => ({ week: f.label, weekEnding: f.date, closedM: f.closed, commitM: f.commit, bestM: f.best, pipelineM: f.pipeline, targetM: f.target }))
}

/**
 * Cumulative bookings by week, stacked by forecast category, against a stepped quota line.
 * Hover, tap (drag to scrub) or focus + arrow keys reads a week. Comfortable up to ~26 weeks.
 */
export function ForecastWeeks({ height = 260, className, ariaLabel = 'Forecast by week' }: { height?: number; className?: string; ariaLabel?: string }) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [pointer, setHover] = useState<number | null>(null)
  const nav = useChartHover(forecast.length)
  const hover = pointer ?? nav.key?.i ?? null
  const padL = 40
  const padR = 64
  const padT = 26
  const padB = 24
  const iw = Math.max(0, width - padL - padR)
  const ih = height - padT - padB
  const n = forecast.length
  const step = iw / n
  const bw = Math.min(26, step * 0.56)
  const max = 6
  const y = (v: number) => padT + ih - (v / max) * ih
  const x = (i: number) => padL + step * i + step / 2

  let target = ''
  forecast.forEach((f, i) => {
    const x0 = padL + step * i
    const x1 = x0 + step
    target += `${i ? 'L' : 'M'}${x0},${y(f.target)}L${x1},${y(f.target)}`
  })
  const cur = forecast.findIndex((f) => f.current)
  const colAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const sx = e.currentTarget.offsetWidth ? r.width / e.currentTarget.offsetWidth : 1
    return Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / (sx || 1) - padL) / (step || 1))))
  }

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${n} weeks against a $${QUOTA.toFixed(1)}M quota; $${forecast[cur]?.closed.toFixed(2)}M closed to date. Use arrow keys to read weeks.`}
      tabIndex={0}
      className={cn('relative w-full select-none', FOCUS_RING, className)}
      style={{ height, touchAction: 'pan-y' }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerDown={(e) => e.pointerType !== 'mouse' && setHover(colAt(e))}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' && e.buttons > 0) setHover(colAt(e))
        else if (e.pointerType === 'mouse' && nav.key) nav.bind.onBlur()
      }}
      onKeyDown={(e) => {
        // Escape clears the readout first; with nothing selected it reaches the page.
        if (e.key === 'Escape' && hover != null) e.stopPropagation()
        setHover(null)
        nav.bind.onKeyDown(e)
      }}
      onBlur={() => {
        setHover(null)
        nav.bind.onBlur()
      }}
    >
      <ChartDataTable
        caption={`${ariaLabel} (cumulative $M)`}
        columns={[
          { key: 'week', label: 'Week' },
          { key: 'closedM', label: 'Closed won', align: 'right' },
          { key: 'commitM', label: 'Commit', align: 'right' },
          { key: 'bestM', label: 'Best case', align: 'right' },
          { key: 'pipelineM', label: 'Pipeline', align: 'right' },
          { key: 'targetM', label: 'Target to date', align: 'right' },
        ]}
        rows={forecastWeeksToRows()}
      />
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            <pattern id={`${gid}-h`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill="var(--surface-3)" />
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--fg-4)" strokeOpacity={0.6} strokeWidth="1.4" />
            </pattern>
          </defs>
          {[0, 2, 4, 6].map((t) => (
            <g key={t}>
              <line x1={padL} x2={padL + iw} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t ? '3 4' : undefined} />
              <text x={padL - 10} y={y(t) + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                ${t}M
              </text>
            </g>
          ))}
          {/* future shade */}
          <rect x={padL + step * (cur + 1)} y={padT - 8} width={step * (n - cur - 1)} height={ih + 8} rx={10} fill="color-mix(in oklab, var(--accent) 4%, transparent)" />

          {forecast.map((f, i) => {
            const segs = [
              { v: f.closed, c: fcColors.closed },
              { v: f.commit, c: fcColors.commit },
              { v: f.best, c: fcColors.best },
              { v: f.pipeline, c: `url(#${gid}-h)` },
            ]
            let acc = 0
            const dim = hover != null && hover !== i
            return (
              <g key={i} style={{ opacity: dim ? 0.45 : 1, transition: 'opacity .15s', transformBox: 'fill-box', animationDelay: `${i * 35}ms` }} className="anim-grow-y">
                {segs.map((s, j) => {
                  if (!s.v) return null
                  const y0 = y(acc + s.v)
                  const h = y(acc) - y0
                  acc += s.v
                  return <rect key={j} x={x(i) - bw / 2} y={y0 + (j ? 1 : 0)} width={bw} height={Math.max(1, h - (j ? 1 : 0))} rx={j === segs.filter((q) => q.v).length - 1 ? 5 : 2} fill={s.c} />
                })}
              </g>
            )
          })}

          <path d={target} fill="none" stroke="var(--fg)" strokeWidth={1.5} strokeDasharray="5 4" strokeLinejoin="round" />
          <line x1={padL} x2={padL + iw + 6} y1={y(QUOTA)} y2={y(QUOTA)} stroke="var(--fg)" strokeOpacity={0.25} />

          {forecast.map((f, i) => (
            <text key={i} x={x(i)} y={height - 6} textAnchor="middle" className={cn('num text-[11px]', i === cur ? 'fill-fg font-semibold' : 'fill-fg-3')}>
              {f.label}
            </text>
          ))}
          {forecast.map((_, i) => (
            <rect key={`h${i}`} x={padL + step * i} y={0} width={step} height={height} fill="transparent" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)} />
          ))}
          {/* Quota and Today tags for exported SVG/PNG only (HTML shows on screen). */}
          <g className="hidden" aria-hidden>
            <text x={padL + iw + 12} y={y(QUOTA) + 4} fontSize={10.5} fontWeight={600} fill="var(--fg)">
              Quota ${QUOTA.toFixed(1)}M
            </text>
            {cur >= 0 && (
              <text x={x(cur)} y={y(forecast[cur].closed) - 18} textAnchor="middle" fontSize={10.5} fontWeight={500} fill="var(--fg-2)">
                Today
              </text>
            )}
          </g>
        </svg>
      )}
      {width > 0 && (
        <>
          <span className="num pointer-events-none absolute -translate-y-1/2 rounded-md whitespace-nowrap bg-invert px-1.5 py-0.5 text-[10.5px] font-semibold text-invert-fg" style={{ left: padL + iw + 10, top: y(QUOTA) }}>
            Quota $5.0M
          </span>
          <span className="pointer-events-none absolute -translate-x-1/2 rounded-full border border-border bg-surface px-2 py-0.5 text-[10.5px] font-medium text-fg-2 shadow-btn" style={{ left: x(cur), top: y(forecast[cur].closed) - 30 }}>
            Today
          </span>
        </>
      )}
      {hover != null && width > 0 && (
        <Tooltip
          x={x(hover) + bw / 2}
          y={y(forecast[hover].closed + forecast[hover].commit) + 10}
          containerWidth={width}
          title={`${forecast[hover].label} · week ending ${forecast[hover].date}`}
          rows={[
            { label: 'Closed won', value: `$${forecast[hover].closed.toFixed(2)}M`, color: fcColors.closed },
            ...(forecast[hover].past
              ? []
              : [
                  { label: '+ Commit', value: `$${forecast[hover].commit.toFixed(2)}M`, color: fcColors.commit },
                  { label: '+ Best case', value: `$${forecast[hover].best.toFixed(2)}M`, color: fcColors.best },
                  { label: '+ Pipeline', value: `$${forecast[hover].pipeline.toFixed(2)}M`, color: 'var(--fg-4)' },
                ]),
            { label: 'Target to date', value: `$${forecast[hover].target.toFixed(2)}M` },
          ]}
        />
      )}
    </div>
  )
}
