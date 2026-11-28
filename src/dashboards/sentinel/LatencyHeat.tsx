import { memo, useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Rocket, Siren } from 'lucide-react'
import { smoothPath } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { fmt } from '@/lib/format'
import { useMeasure } from '@/lib/use-measure'
import { BUCKETS, bucketEdge, COLS, colTime, DEPLOYS_AT, heat, INCIDENT, LAT_MAX, LAT_MIN, type HeatCol } from './data'

const LEVELS = 14
const ramp = Array.from({ length: LEVELS }, (_, k) => {
  const t = (k + 1) / LEVELS
  if (t <= 0.5) {
    const m = Math.round((t / 0.5) * 100)
    return { fill: `color-mix(in oklab, var(--amber) ${m}%, var(--accent))`, opacity: 0.3 + t * 1.4 }
  }
  const m = Math.round(((t - 0.5) / 0.5) * 100)
  return { fill: `color-mix(in oklab, var(--red) ${m}%, var(--amber))`, opacity: 1 }
})
const intensity = (v: number) => Math.pow(v / heat.max, 0.62)
const level = (v: number) => Math.max(0, Math.min(LEVELS - 1, Math.floor(intensity(v) * LEVELS)))

const PAD_L = 56
const PAD_R = 12
const TOP = 30
const HEAT_H = 252
const VOL_H = 34
const GAP = 10
const AXIS = 22
export const HEAT_TOTAL = TOP + HEAT_H + GAP + VOL_H + AXIS

const yOf = (ms: number) => TOP + HEAT_H * (1 - Math.log(ms / LAT_MIN) / Math.log(LAT_MAX / LAT_MIN))

const Cells = memo(function Cells({ W }: { W: number }) {
  const inner = W - PAD_L - PAD_R
  const cw = inner / COLS
  const ch = HEAT_H / BUCKETS
  const out: React.ReactNode[] = []
  heat.cols.forEach((col, c) => {
    col.counts.forEach((v, b) => {
      if (!v || intensity(v) < 0.05) return
      const r = ramp[level(v)]
      out.push(
        <rect
          key={c * BUCKETS + b}
          x={PAD_L + c * cw}
          y={TOP + HEAT_H - (b + 1) * ch}
          width={Math.max(1, cw - (cw > 4 ? 1 : 0.4))}
          height={ch - 1}
          rx={cw > 5 ? 1.2 : 0.5}
          fill={r.fill}
          opacity={r.opacity}
        />,
      )
    })
  })
  return <g className="anim-fade">{out}</g>
})

/** Number formatting: today's en-US output when no locale is given, otherwise Intl. */
function numFmt(locale?: string) {
  if (!locale) return { short: fmt.short, ms: fmtMs }
  const f = formatter(locale)
  return { short: f.compact, ms: (ms: number) => (ms >= 1000 ? `${f.number(ms / 1000, 2)} s` : `${f.number(ms)} ms`) }
}
type NumFmt = ReturnType<typeof numFmt>

const bucketLabel = (b: number) => `${Math.round(bucketEdge(b))}–${Math.round(bucketEdge(b + 1))} ms`

/**
 * Flat rows (one per 2-minute column) for CSV export: time, percentiles, volume and
 * the request count in every latency bucket.
 */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function latencyHeatToRows(data: { cols: HeatCol[] } = heat): Record<string, unknown>[] {
  return data.cols.map((c, i) => {
    const row: Record<string, unknown> = { time: colTime(i), p50Ms: Math.round(c.p50), p99Ms: Math.round(c.p99), requests: c.volume }
    c.counts.forEach((v, b) => (row[bucketLabel(b)] = v))
    return row
  })
}

/**
 * Latency heatmap (log y, 2-minute columns) with p50/p99 overlays, deploy markers and
 * a volume strip. Hover, tap/drag or use arrow keys (←→ time, ↑↓ latency bucket).
 * Comfortable up to ~400 columns × 40 buckets (cells are memoised SVG rects).
 */
export function LatencyHeat({ locale, ariaLabel = 'Request latency heatmap' }: { locale?: string; ariaLabel?: string } = {}) {
  const [ref, { width: W }] = useMeasure()
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<{ c: number; b: number } | null>(null)
  const nf = numFmt(locale)
  const inner = W - PAD_L - PAD_R
  const cw = inner / COLS
  const ch = HEAT_H / BUCKETS
  const xc = (c: number) => PAD_L + c * cw
  const volMax = Math.max(...heat.cols.map((c) => c.volume))

  const locate = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const sx = (e.clientX - r.left) * (W / r.width)
    const sy = (e.clientY - r.top) * (HEAT_TOTAL / r.height)
    const c = Math.floor((sx - PAD_L) / cw)
    const b = BUCKETS - 1 - Math.floor((sy - TOP) / ch)
    if (c < 0 || c >= COLS || sy < TOP || sy > TOP + HEAT_H + GAP + VOL_H) return setHover(null)
    setHover({ c, b: Math.max(0, Math.min(BUCKETS - 1, b)) })
  }
  const busiest = (c: number) => heat.cols[c].counts.reduce((bi, v, b, a) => (v > a[bi] ? b : bi), 0)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cur = hover
    let next: { c: number; b: number } | null | undefined
    if (e.key === 'Escape' && cur) e.stopPropagation()
    if (e.key === 'Escape') next = null
    else if (!cur && /^Arrow|^Home$|^End$/.test(e.key)) next = { c: COLS - 1, b: busiest(COLS - 1) }
    else if (!cur) return
    else if (e.key === 'ArrowRight') next = { ...cur, c: Math.min(COLS - 1, cur.c + 1) }
    else if (e.key === 'ArrowLeft') next = { ...cur, c: Math.max(0, cur.c - 1) }
    else if (e.key === 'ArrowUp') next = { ...cur, b: Math.min(BUCKETS - 1, cur.b + 1) }
    else if (e.key === 'ArrowDown') next = { ...cur, b: Math.max(0, cur.b - 1) }
    else if (e.key === 'Home') next = { ...cur, c: 0 }
    else if (e.key === 'End') next = { ...cur, c: COLS - 1 }
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }
  const last = heat.cols[COLS - 1]

  const p50 = W ? smoothPath(heat.cols.map((c, i) => [xc(i) + cw / 2, yOf(c.p50)])) : ''
  const p99 = W ? smoothPath(heat.cols.map((c, i) => [xc(i) + cw / 2, yOf(c.p99)])) : ''
  const ticks = [10, 30, 100, 300, 1000, 3000]

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${COLS} two-minute columns from ${colTime(0)} to ${colTime(COLS)} UTC. Latest p50 ${nf.ms(last.p50)}, p99 ${nf.ms(last.p99)}. Use arrow keys to read cells.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={() => setHover(null)}
      className={cn('relative w-full', FOCUS_RING)}
      style={{ height: HEAT_TOTAL }}
    >
      {W > 0 && (
        <svg
          width={W}
          height={HEAT_TOTAL}
          aria-hidden
          onPointerDown={locate}
          onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons > 0) && locate(e)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
          className="overflow-visible"
          style={{ touchAction: 'pan-y' }}
        >
          <defs>
            <pattern id={`${uid}-inc`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <rect width="1.6" height="7" fill="var(--red)" opacity={0.35} />
            </pattern>
          </defs>

          {/* plot ground */}
          <rect x={PAD_L} y={TOP} width={inner} height={HEAT_H} rx={6} className="fill-surface-2" />

          {/* y grid + labels (log) */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD_L} x2={W - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={PAD_L - 10} y={yOf(t) + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {t >= 1000 ? `${t / 1000}s` : `${t}ms`}
              </text>
            </g>
          ))}

          {/* incident band */}
          <rect x={xc(INCIDENT.from)} y={TOP - 4} width={xc(INCIDENT.to) - xc(INCIDENT.from)} height={HEAT_H + 8} fill="color-mix(in oklab, var(--red) 7%, transparent)" />
          <rect x={xc(INCIDENT.from)} y={TOP - 4} width={xc(INCIDENT.to) - xc(INCIDENT.from)} height={HEAT_H + 8} fill={`url(#${uid}-inc)`} opacity={0.5} />
          <line x1={xc(INCIDENT.from)} x2={xc(INCIDENT.from)} y1={TOP - 4} y2={TOP + HEAT_H + 4} stroke="var(--red)" strokeWidth={1.5} />

          <Cells W={W} />

          {/* SLO 800ms threshold */}
          <line x1={PAD_L} x2={W - PAD_R} y1={yOf(800)} y2={yOf(800)} stroke="var(--red)" strokeOpacity={0.6} strokeDasharray="5 4" />
          <g transform={`translate(${PAD_L + 8},${yOf(800)})`}>
            <rect x={0} y={-9} width={92} height={18} rx={5} fill="var(--surface)" stroke="var(--red)" strokeOpacity={0.5} />
            <text x={46} y={4} textAnchor="middle" className="num fill-red text-[10.5px] font-semibold">p99 SLO 800 ms</text>
          </g>

          {/* percentile overlays */}
          <path d={p99} fill="none" stroke="var(--panel)" strokeWidth={4.5} strokeOpacity={0.7} />
          <path d={p99} fill="none" stroke="var(--fg)" strokeWidth={1.8} />
          <path d={p50} fill="none" stroke="var(--panel)" strokeWidth={4} strokeOpacity={0.6} />
          <path d={p50} fill="none" stroke="var(--fg)" strokeWidth={1.4} strokeDasharray="4 3" />

          {/* deploys */}
          {DEPLOYS_AT.map((d) => (
            <g key={d.col}>
              <line x1={xc(d.col)} x2={xc(d.col)} y1={TOP - 6} y2={TOP + HEAT_H + GAP + VOL_H} stroke="var(--violet)" strokeWidth={1.5} strokeDasharray="3 3" />
              <circle cx={xc(d.col)} cy={TOP - 6} r={3} fill="var(--violet)" />
            </g>
          ))}

          {/* volume strip */}
          {heat.cols.map((c, i) => {
            const h = (c.volume / volMax) * VOL_H
            return (
              <rect
                key={i}
                x={xc(i)}
                y={TOP + HEAT_H + GAP + VOL_H - h}
                width={Math.max(1, cw - 1)}
                height={h}
                rx={1}
                fill={i >= INCIDENT.from ? 'color-mix(in oklab, var(--red) 55%, var(--fg-4))' : 'var(--fg-4)'}
                opacity={hover && hover.c === i ? 1 : 0.55}
              />
            )
          })}

          {/* x axis */}
          {Array.from({ length: 7 }, (_, h) => {
            const c = h * 30
            return (
              <text key={h} x={Math.min(xc(c), W - PAD_R - 14)} y={HEAT_TOTAL - 4} textAnchor={h === 0 ? 'start' : h === 6 ? 'end' : 'middle'} className="num fill-fg-3 text-[11px]">
                {h === 6 ? 'now' : colTime(c)}
              </text>
            )
          })}
          <text x={PAD_L - 10} y={TOP + HEAT_H + GAP + VOL_H - 2} textAnchor="end" className="fill-fg-3 text-[10.5px]">req/s</text>

          {/* marker labels for exported images (HTML chips show on screen) */}
          <g className="hidden">
            {DEPLOYS_AT.map((d) => (
              <text key={d.col} x={xc(d.col)} y={9} textAnchor="middle" className="text-[10.5px] font-medium" fill="var(--fg-2)">
                {d.time} · {d.label.split(' ')[0]}
              </text>
            ))}
            <text x={xc(INCIDENT.from) + 8} y={TOP + 17} className="text-[10.5px] font-semibold" fill="var(--red)">
              INC-2291
            </text>
          </g>

          {/* hover crosshair */}
          {hover && (
            <g pointerEvents="none">
              <rect x={xc(hover.c) - 0.5} y={TOP} width={cw} height={HEAT_H} fill="none" stroke="var(--fg)" strokeOpacity={0.35} />
              <rect x={xc(hover.c) - 1.5} y={TOP + HEAT_H - (hover.b + 1) * ch - 1.5} width={cw + 2} height={ch + 2} rx={2} fill="none" stroke="var(--fg)" strokeWidth={1.5} />
            </g>
          )}
        </svg>
      )}

      {/* marker chips (HTML for crisp pills) */}
      {W > 0 &&
        DEPLOYS_AT.map((d) => (
          <span
            key={d.col}
            className="absolute flex -translate-x-1/2 items-center gap-1 rounded-md border border-border bg-surface px-1.5 py-[1px] text-[10.5px] font-medium whitespace-nowrap text-fg-2 shadow-btn"
            style={{ left: xc(d.col), top: 0 }}
          >
            <Rocket size={10} className="text-violet" /> {d.time} · {d.label.split(' ')[0]}
          </span>
        ))}
      {W > 0 && (
        <span
          className="absolute flex items-center gap-1 rounded-md px-1.5 py-[1px] text-[10.5px] font-semibold whitespace-nowrap text-white shadow-btn"
          style={{ left: xc(INCIDENT.from) + 6, top: TOP + 6, background: 'var(--red)' }}
        >
          <Siren size={10} /> INC-2291
        </span>
      )}

      {hover && W > 0 && <HeatTip c={hover.c} b={hover.b} x={xc(hover.c) + cw / 2} y={TOP + HEAT_H - (hover.b + 0.5) * ch} W={W} nf={nf} />}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'time', label: 'Time (UTC)' },
          { key: 'p50Ms', label: 'p50', format: (v) => nf.ms(v as number) },
          { key: 'p99Ms', label: 'p99', format: (v) => nf.ms(v as number) },
          { key: 'requests', label: 'Requests', format: (v) => nf.short(v as number) },
        ]}
        rows={latencyHeatToRows()}
      />
    </div>
  )
}

function fmtMs(ms: number) {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`
}

function HeatTip({ c, b, x, y, W, nf }: { c: number; b: number; x: number; y: number; W: number; nf: NumFmt }) {
  const col = heat.cols[c]
  const flip = x > W - 230
  const inc = c >= INCIDENT.from
  return (
    <div
      className="pointer-events-none absolute z-30 w-[210px] rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
      style={{ left: x, top: Math.max(30, Math.min(y, 220)), transform: `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)` }}
    >
      <div className="flex items-center justify-between text-[11.5px] font-medium text-fg-3">
        <span className="num">
          {colTime(c)}–{colTime(c + 1)} UTC
        </span>
        {inc && <span className="rounded bg-red/15 px-1 text-[10px] font-semibold text-red">INC</span>}
      </div>
      <div className="mt-1.5 flex flex-col gap-1 text-[12.5px]">
        <Row label={`${nf.ms(bucketEdge(b))} – ${nf.ms(bucketEdge(b + 1))}`} value={`${nf.short(col.counts[b])} req`} swatch={col.counts[b] ? ramp[level(col.counts[b])].fill : 'var(--surface-4)'} />
        <Row label="p50" value={nf.ms(col.p50)} />
        <Row label="p99" value={nf.ms(col.p99)} strong={col.p99 > 800} />
        <Row label="Throughput" value={`${nf.short(col.volume / 120)}/s`} />
      </div>
    </div>
  )
}

function Row({ label, value, swatch, strong }: { label: string; value: string; swatch?: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5 text-fg-2">
        {swatch && <span className="size-2 rounded-[2px]" style={{ background: swatch }} />}
        {label}
      </span>
      <span className={strong ? 'num font-semibold text-red' : 'num font-semibold text-fg'}>{value}</span>
    </div>
  )
}

/** Gradient key used in the card header. */
export function HeatLegend() {
  return (
    <div className="flex items-center gap-4 text-[11.5px] text-fg-3">
      <span className="flex items-center gap-2">
        fewer
        <span className="flex h-2 w-24 overflow-hidden rounded-full">
          {ramp.map((r, i) => (
            <span key={i} className="flex-1" style={{ background: r.fill, opacity: Math.max(0.35, r.opacity) }} />
          ))}
        </span>
        more requests
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="18" height="6"><line x1="0" x2="18" y1="3" y2="3" stroke="var(--fg)" strokeWidth="1.4" strokeDasharray="4 3" /></svg>p50
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="18" height="6"><line x1="0" x2="18" y1="3" y2="3" stroke="var(--fg)" strokeWidth="1.8" /></svg>p99
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="10" height="12"><line x1="5" x2="5" y1="0" y2="12" stroke="var(--violet)" strokeWidth="1.5" strokeDasharray="3 2" /></svg>deploy
      </span>
    </div>
  )
}
