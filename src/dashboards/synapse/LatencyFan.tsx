import { useId } from 'react'
import { smoothPath } from '@/components/charts'
import { useMeasure } from '@/lib/use-measure'
import { cn } from '@/lib/cn'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { INCIDENT, LAT_N, MONO, SLO, latLabel, latency } from './data'

type Pt = [number, number]
const KEYS = ['p50', 'p75', 'p90', 'p99'] as const
type LatPoint = Record<(typeof KEYS)[number], number>

/** Flat rows (one per bucket) for CSV export. Seconds. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function latencyFanToRows(data: readonly LatPoint[] = latency): Record<string, unknown>[] {
  return data.map((d, i) => ({ time: latLabel(i), p50: d.p50, p75: d.p75, p90: d.p90, p99: d.p99 }))
}

/**
 * Latency percentile fan: p50 line with nested p75 / p90 / p99 bands,
 * SLO threshold, incident window and a crosshair readout.
 *
 * Mouse/touch/pen: hover, tap or drag to scrub (a tap sticks). Keyboard: focus
 * the plot, ←/→ step buckets, Home/End, Esc clears. Comfortable up to ~1,000 buckets.
 */
export function LatencyFan({
  height = 250,
  locale,
  ariaLabel = 'Latency percentiles p50, p75, p90 and p99 with SLO threshold and incident window',
}: {
  height?: number
  /** BCP 47 locale for the seconds readout (default keeps `1.23s`). */
  locale?: string
  ariaLabel?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const nav = useChartHover(LAT_N)
  const secs = (v: number) => (locale ? formatter(locale).number(v, 2) : v.toFixed(2)) + 's'

  const padL = 34
  const padR = 8
  const padT = 14
  const padB = 24
  const W = Math.max(0, width - padL - padR)
  const H = height - padT - padB
  const MAX = 5
  const x = (i: number) => padL + (i / (LAT_N - 1)) * W
  const y = (v: number) => padT + H - (Math.min(v, MAX) / MAX) * H

  const line = (k: (typeof KEYS)[number]) => latency.map((d, i) => [x(i), y(d[k])] as Pt)
  const band = (lo: (typeof KEYS)[number], hi: (typeof KEYS)[number]) => {
    const top = line(hi)
    const bot = line(lo).reverse()
    return smoothPath(top) + smoothPath(bot).replace(/^M/, 'L') + 'Z'
  }

  const C = 'var(--accent)'
  const incX0 = x(INCIDENT.from)
  const incX1 = x(INCIDENT.to)
  const peak = latency.slice(INCIDENT.from, INCIDENT.to + 1).reduce((a, d) => Math.max(a, d.p99), 0)

  const hover = nav.point && W > 0 ? Math.max(0, Math.min(LAT_N - 1, Math.round(((nav.point.x - padL) / W) * (LAT_N - 1)))) : (nav.key?.i ?? null)

  return (
    <div
      ref={ref}
      role="img"
      aria-label={`${ariaLabel}. Use arrow keys to read values.`}
      {...nav.bind}
      onKeyDown={(e) => {
        // Escape clears an active readout without triggering the page's own Escape handler.
        if (e.key === 'Escape' && hover != null) e.stopPropagation()
        nav.bind.onKeyDown(e)
      }}
      className={cn('relative w-full', FOCUS_RING)}
      style={{ height, ...nav.bind.style }}
    >
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible">
          <defs>
            <pattern id={`${uid}-inc`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" x2="0" y1="0" y2="6" stroke="var(--red)" strokeOpacity={0.35} strokeWidth={1.5} />
            </pattern>
          </defs>

          {[0, 1, 2, 3, 4, 5].map((v) => (
            <g key={v}>
              <line x1={padL} x2={padL + W} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray={v === 0 ? undefined : '1 4'} />
              <text x={padL - 8} y={y(v) + 3.5} textAnchor="end" className="fill-fg-3 text-[10px]" style={{ fontFamily: MONO }}>
                {v}s
              </text>
            </g>
          ))}

          {/* incident window */}
          <rect x={incX0} y={padT} width={incX1 - incX0} height={H} fill={`url(#${uid}-inc)`} />
          <line x1={incX0} x2={incX0} y1={padT} y2={padT + H} stroke="var(--red)" strokeOpacity={0.6} />
          <line x1={incX1} x2={incX1} y1={padT} y2={padT + H} stroke="var(--red)" strokeOpacity={0.6} />

          <path d={band('p90', 'p99')} fill={C} fillOpacity={0.2} className="anim-fade" />
          <path d={band('p75', 'p90')} fill={C} fillOpacity={0.38} className="anim-fade" />
          <path d={band('p50', 'p75')} fill={C} fillOpacity={0.62} className="anim-fade" />
          <path d={smoothPath(line('p99'))} fill="none" stroke={C} strokeOpacity={0.8} strokeWidth={1} />
          <path d={smoothPath(line('p90'))} fill="none" stroke={C} strokeOpacity={0.5} strokeWidth={0.75} />
          <path d={smoothPath(line('p50'))} fill="none" stroke="var(--fg)" strokeWidth={1.6} />

          {/* SLO */}
          <line x1={padL} x2={padL + W} y1={y(SLO)} y2={y(SLO)} stroke="var(--amber)" strokeDasharray="5 4" strokeWidth={1.25} />

          {/* x ticks */}
          {[0, 16, 32, 48, 64, 80, 95].map((i) => (
            <text
              key={i}
              x={x(i)}
              y={height - 6}
              textAnchor={i === 0 ? 'start' : i === 95 ? 'end' : 'middle'}
              className="fill-fg-3 text-[10.5px]"
              style={{ fontFamily: MONO }}
            >
              {i === 95 ? 'now' : latLabel(i)}
            </text>
          ))}

          {/* Export-only copies of the HTML SLO tag and incident pill. */}
          <g className="hidden" aria-hidden style={{ fontFamily: MONO }}>
            <text x={padL + W - 4} y={y(SLO) - 7} textAnchor="end" fontSize={10} fontWeight={600} fill="var(--amber)">
              SLO p95 ≤ {SLO}s
            </text>
            <text x={(incX0 + incX1) / 2} y={Math.max(2, y(peak) - 30) + 12} textAnchor="middle" fontSize={10.5} fontWeight={500} fill="var(--fg)">
              {INCIDENT.label} {INCIDENT.detail}
            </text>
          </g>

          {hover != null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + H} stroke="var(--fg)" strokeOpacity={0.6} />
              {KEYS.map((k) => (
                <circle
                  key={k}
                  cx={x(hover)}
                  cy={y(latency[hover][k])}
                  r={k === 'p50' ? 3.2 : 2.4}
                  fill={k === 'p50' ? 'var(--fg)' : 'var(--surface)'}
                  stroke={k === 'p50' ? 'var(--surface)' : C}
                  strokeWidth={1.5}
                />
              ))}
            </g>
          )}
        </svg>
      )}

      {width > 0 && (
        <>
          <span
            className="pointer-events-none absolute inline-flex h-[18px] -translate-y-1/2 items-center rounded-[5px] bg-[color-mix(in_oklab,var(--amber)_18%,var(--surface))] px-1.5 text-[10px] font-semibold text-amber"
            style={{ right: padR + 2, top: y(SLO) - 11, fontFamily: MONO }}
          >
            SLO p95 ≤ {SLO}s
          </span>
          <span
            className="pointer-events-none absolute inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[color-mix(in_oklab,var(--red)_45%,transparent)] bg-[color-mix(in_oklab,var(--red)_14%,var(--surface))] py-0.5 pr-2 pl-1 text-[10.5px] font-medium whitespace-nowrap text-fg shadow-pop"
            style={{ left: (incX0 + incX1) / 2, top: Math.max(2, y(peak) - 30) }}
          >
            <span className="rounded-full bg-red px-1.5 text-[9.5px] font-bold text-white" style={{ fontFamily: MONO }}>
              {INCIDENT.label}
            </span>
            {INCIDENT.detail}
          </span>
        </>
      )}

      {hover != null && width > 0 && (
        <div
          className="pointer-events-none absolute z-30 w-[170px] rounded-xl border border-border bg-surface p-3 shadow-pop"
          style={{
            left: x(hover),
            top: padT + 8,
            transform: `translateX(${x(hover) > width - 200 ? 'calc(-100% - 12px)' : '12px'})`,
          }}
        >
          <div className="text-[11px] text-fg-3" style={{ fontFamily: MONO }}>
            {latLabel(hover)}
          </div>
          <div className="mt-1.5 flex flex-col gap-1">
            {[...KEYS].reverse().map((k) => {
              const v = latency[hover][k]
              return (
                <div key={k} className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-1.5 text-fg-2" style={{ fontFamily: MONO }}>
                    <span
                      className="size-2 rounded-[2px]"
                      style={{
                        background: k === 'p50' ? 'var(--fg)' : `color-mix(in oklab, var(--accent) ${k === 'p75' ? 70 : k === 'p90' ? 45 : 25}%, transparent)`,
                      }}
                    />
                    {k}
                  </span>
                  <span className={`num font-semibold ${v > SLO && k !== 'p99' ? 'text-red' : 'text-fg'}`}>{secs(v)}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'time', label: 'Time' },
          ...KEYS.map((k) => ({ key: k, label: k, align: 'right' as const, format: (v: unknown) => secs(v as number) })),
        ]}
        rows={latencyFanToRows()}
      />
    </div>
  )
}
