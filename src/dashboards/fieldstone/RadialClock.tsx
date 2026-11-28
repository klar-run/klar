import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Card, CardHeader, Legend, Segmented, StatusDot } from '@/components/ui'
import { polar } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { useMeasure } from '@/lib/use-measure'
import { cn } from '@/lib/cn'
import { NOW, ordersAvg, ordersToday, REVENUE, TOTAL_ORDERS } from './data'

const TAU = Math.PI * 2
const ang = (h: number) => -Math.PI / 2 + (h / 24) * TAU

/** Closed Catmull-Rom curve through points. */
function closedCurve(pts: [number, number][]) {
  const n = pts.length
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    d += `C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`
  }
  return d + 'Z'
}

/** One row per hour: orders today (empty for hours still to come) and the 4-week average. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function radialClockToRows(data: { today: (number | null)[]; avg: number[] } = { today: ordersToday, avg: ordersAvg }) {
  return data.avg.map((avg, h) => ({ hour: `${fmtHour(h)}–${fmtHour(h + 1)}`, today: data.today[h] ?? null, average: avg }))
}

/**
 * 24-hour radial bar clock: today's orders per hour against a 4-week average
 * outline, with a live needle. Hover, tap or use the arrow keys to read an hour.
 * Built for exactly 24 hourly values.
 */
export function RadialClock({ ariaLabel = 'Orders by hour, today vs. 4-week average' }: { ariaLabel?: string } = {}) {
  const [ref, { width, height }] = useMeasure()
  const gid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const touch = useRef(false)
  // A tap keeps the readout until the next tap elsewhere.
  useEffect(() => {
    if (hover == null || !touch.current) return
    const off = (e: globalThis.PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setHover(null)
    }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [hover, ref])
  const onKey = (e: KeyboardEvent) => {
    let next: number | null | undefined
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = hover == null ? 0 : (hover + 1) % 24
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = hover == null ? 23 : (hover + 23) % 24
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = 23
    else if (e.key === 'Escape') {
      // Only consume Escape when it clears something; otherwise the page handles it.
      if (hover == null) return
      e.stopPropagation()
      next = null
    }
    if (next === undefined) return
    e.preventDefault()
    touch.current = false
    setHover(next)
  }
  const size = Math.max(0, Math.min(width, height || width, 470))
  const c = size / 2
  const r0 = size * 0.21
  const rMax = size / 2 - 34
  const max = 32
  const rv = (v: number) => r0 + 6 + (v / max) * (rMax - r0 - 6)
  const barW = (TAU / 24) * 0.62
  const nowH = NOW.hour + NOW.minute / 60
  const avgToNow = ordersAvg.slice(0, NOW.hour).reduce((a, b) => a + b, 0) + ordersAvg[NOW.hour] * (NOW.minute / 60)
  const lift = Math.round((TOTAL_ORDERS / avgToNow - 1) * 100)

  const bar = (h: number, v: number) => {
    const a0 = ang(h + 0.5) - barW / 2
    const a1 = ang(h + 0.5) + barW / 2
    const r1 = rv(v)
    const [x0, y0] = polar(c, c, r0 + 4, a0)
    const [x1, y1] = polar(c, c, r1, a0)
    const [x2, y2] = polar(c, c, r1, a1)
    const [x3, y3] = polar(c, c, r0 + 4, a1)
    return `M${x0},${y0}L${x1},${y1}A${r1},${r1} 0 0 1 ${x2},${y2}L${x3},${y3}A${r0 + 4},${r0 + 4} 0 0 0 ${x0},${y0}Z`
  }

  const avgPts = ordersAvg.map((v, h) => polar(c, c, rv(v), ang(h + 0.5)) as [number, number])
  const [nx, ny] = polar(c, c, rMax + 10, ang(nowH))
  const [nx0, ny0] = polar(c, c, r0 - 2, ang(nowH))
  const hv = hover

  return (
    <Card className="flex flex-col p-6">
      <CardHeader
        title="Orders by hour"
        subtitle="Today vs. 4-week Thursday average"
        action={<Segmented size="xs" items={['Orders', 'Revenue']} />}
      />
      <div
        ref={ref}
        role="group"
        aria-label={`${ariaLabel}. Use arrow keys to read each hour.`}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
        style={{ touchAction: 'pan-y' }}
        className={cn('relative mt-3 flex min-h-[340px] flex-1 items-center justify-center', FOCUS_RING)}
      >
        {size > 0 && (
          <svg
            width={size}
            height={size}
            role="img"
            aria-label={`${ariaLabel}. ${TOTAL_ORDERS} orders so far today.`}
            className="anim-fade absolute overflow-visible"
            style={{ left: (width - size) / 2, top: (height - size) / 2 }}
            onPointerLeave={(e: PointerEvent) => e.pointerType === 'mouse' && setHover(null)}
          >
            <defs>
              <linearGradient id={`${gid}-bar`} x1="0" x2="1" y1="1" y2="0">
                <stop offset="0%" stopColor="color-mix(in oklab, var(--accent) 70%, var(--surface))" />
                <stop offset="100%" stopColor="var(--accent)" />
              </linearGradient>
              <radialGradient id={`${gid}-core`}>
                <stop offset="0%" stopColor="color-mix(in oklab, var(--accent) 10%, var(--surface))" />
                <stop offset="100%" stopColor="var(--surface)" />
              </radialGradient>
            </defs>
            {/* scale rings */}
            {[10, 20, 30].map((v) => (
              <circle key={v} cx={c} cy={c} r={rv(v)} fill="none" stroke="var(--border)" strokeDasharray="2 4" />
            ))}
            {/* minute ticks around the dial */}
            {Array.from({ length: 96 }, (_, i) => {
              const a = ang(i / 4)
              const major = i % 4 === 0
              const [x0, y0] = polar(c, c, rMax + 14, a)
              const [x1, y1] = polar(c, c, rMax + (major ? 20 : 17), a)
              return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={i / 4 <= nowH ? 'var(--fg-3)' : 'var(--fg-4)'} strokeOpacity={major ? 0.9 : 0.45} />
            })}
            {[0, 6, 12, 18].map((h) => {
              const [x, y] = polar(c, c, rMax + 30, ang(h))
              return (
                <text key={h} x={x} y={y} textAnchor="middle" dominantBaseline="central" className="num fill-fg-2 text-[11px] font-semibold">
                  {h === 0 ? '12a' : h === 12 ? '12p' : h === 6 ? '6a' : '6p'}
                </text>
              )
            })}
            {/* bars */}
            {ordersAvg.map((avg, h) => {
              const today = ordersToday[h]
              const future = today == null
              const live = h === NOW.hour
              return (
                <g
                  key={h}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(h)}
                  onPointerDown={(e) => {
                    touch.current = e.pointerType !== 'mouse'
                    setHover(h)
                  }}
                  style={{ cursor: 'default' }}
                >
                  <path d={bar(h, Math.max(avg, today ?? 0) + 3)} fill="transparent" />
                  {future ? (
                    <path d={bar(h, avg)} fill={hv === h ? 'var(--surface-3)' : 'transparent'} stroke="var(--fg-4)" strokeOpacity={0.7} strokeDasharray="2 2.5" />
                  ) : (
                    <path
                      d={bar(h, today)}
                      fill={live ? 'var(--accent)' : `url(#${gid}-bar)`}
                      opacity={hv == null || hv === h ? 1 : 0.45}
                      style={{ transition: 'opacity .15s' }}
                    />
                  )}
                </g>
              )
            })}
            {/* 4-week average outline */}
            <path d={closedCurve(avgPts)} fill="color-mix(in oklab, var(--accent) 5%, transparent)" stroke="var(--fg)" strokeWidth={1.5} strokeOpacity={0.75} pointerEvents="none" />
            {avgPts.map(([x, y], h) => (
              <circle key={h} cx={x} cy={y} r={h === hv ? 3.5 : 1.8} fill="var(--surface)" stroke="var(--fg)" strokeOpacity={0.75} strokeWidth={1.25} pointerEvents="none" />
            ))}
            {/* core */}
            <circle cx={c} cy={c} r={r0} fill={`url(#${gid}-core)`} stroke="var(--border-strong)" />
            {/* needle */}
            <line x1={nx0} y1={ny0} x2={nx} y2={ny} stroke="var(--fg)" strokeWidth={1.75} strokeLinecap="round" />
            <circle cx={nx} cy={ny} r={4} fill="var(--fg)" stroke="var(--surface)" strokeWidth={2} />
            <g transform={`translate(${nx},${ny})`}>
              <rect x={6} y={-24} width={46} height={18} rx={6} fill="var(--invert)" />
              <text x={29} y={-15} textAnchor="middle" dominantBaseline="central" className="num fill-invert-fg text-[10.5px] font-semibold">
                3:42 PM
              </text>
            </g>
            {/* Centre readout for exported images; on screen the HTML block below draws it. */}
            <g className="hidden" aria-hidden>
              <text x={c} y={c - 26} textAnchor="middle" fontSize={11.5} fill="var(--fg-3)">
                {hv == null ? 'Live' : `${fmtHour(hv)}–${fmtHour(hv + 1)}`}
              </text>
              <text x={c} y={c + 12} textAnchor="middle" fontSize={36} fill="var(--fg)">
                {hv == null ? TOTAL_ORDERS : (ordersToday[hv] ?? '—')}
              </text>
              <text x={c} y={c + 32} textAnchor="middle" fontSize={11.5} fill="var(--fg-3)">
                {hv == null ? `orders · $${(REVENUE / 1000).toFixed(1)}K` : `avg ${ordersAvg[hv]} orders`}
              </text>
            </g>
          </svg>
        )}
        <span className="sr-only" aria-live="polite">
          {hv != null ? `${fmtHour(hv)} to ${fmtHour(hv + 1)}: ${ordersToday[hv] ?? 'not yet'} orders today, average ${ordersAvg[hv]}` : ''}
        </span>
        <ChartDataTable
          caption={ariaLabel}
          columns={[
            { key: 'hour', label: 'Hour' },
            { key: 'today', label: 'Orders today', format: (v) => (v == null ? '—' : String(v)) },
            { key: 'average', label: '4-week average' },
          ]}
          rows={radialClockToRows()}
        />
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center text-center">
            {hv == null ? (
              <>
                <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-fg-3">
                  <StatusDot tone="green" pulse /> Live
                </span>
                <span className="num mt-1 text-[36px] leading-none font-medium tracking-[-0.04em]">{TOTAL_ORDERS}</span>
                <span className="mt-1 text-[11.5px] text-fg-3">orders · ${(REVENUE / 1000).toFixed(1)}K</span>
              </>
            ) : (
              <>
                <span className="num text-[11.5px] font-medium text-fg-3">{fmtHour(hv)}–{fmtHour(hv + 1)}</span>
                <span className="num mt-1 text-[36px] leading-none font-medium tracking-[-0.04em]">{ordersToday[hv] ?? '—'}</span>
                <span className="mt-1 text-[11.5px] text-fg-3">avg {ordersAvg[hv]} orders</span>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
        <Fact k="vs. average so far" v={`+${lift}%`} tone="text-green" />
        <Fact k="Peak hour" v="2–3 PM · 31" />
        <Fact k="Usual evening peak" v="7 PM" />
      </div>
      <Legend
        className="mt-3"
        items={[
          { label: 'Today', color: 'var(--accent)' },
          { label: '4-week average', color: 'var(--fg-2)' },
          { label: 'Still to come', color: 'var(--fg-4)' },
        ]}
      />
    </Card>
  )
}

const fmtHour = (h: number) => {
  const x = h % 24
  return x === 0 ? '12a' : x < 12 ? `${x}a` : x === 12 ? '12p' : `${x - 12}p`
}

function Fact({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-[11.5px] text-fg-3">{k}</div>
      <div className={cn('num mt-0.5 truncate text-[15px] font-semibold', tone ?? 'text-fg')}>{v}</div>
    </div>
  )
}
