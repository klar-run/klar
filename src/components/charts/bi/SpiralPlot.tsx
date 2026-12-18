import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { Readout } from './Readout'
import { releaseTouch, useChartNav } from './interaction'
import { biNumbers, calendarNames, signed } from './util'

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

export interface SpiralDatum {
  /** ISO date, `YYYY-MM-DD`. */
  date: string
  value: number
}

export interface SpiralDay {
  date: string
  value: number
  /** Turn of the spiral: 0 for the first year drawn. */
  turn: number
  year: number
  /** Day of the year, 0-based. */
  doy: number
  /** Days in that year (365 or 366). */
  days: number
  /** Position along the year, `doy / days` ∈ [0, 1). */
  frac: number
}

const DAY = 86_400_000
const parse = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))

/** 366 in leap years, else 365. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export const daysInYear = (y: number) => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365)

/** 0-based day of the year of an ISO date. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export const dayOfYear = (date: string) => Math.round((parse(date) - Date.UTC(+date.slice(0, 4), 0, 1)) / DAY)

/**
 * Places daily values on the spiral: one turn per calendar year, so the same date sits
 * at the same angle on every turn. Sorted by date; non-finite values dropped; the first
 * year present is turn 0.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function spiralDays(data: SpiralDatum[]): SpiralDay[] {
  const rows = data.filter((d) => Number.isFinite(d.value) && d.date.length >= 10).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  if (!rows.length) return []
  const y0 = +rows[0].date.slice(0, 4)
  return rows.map((d) => {
    const year = +d.date.slice(0, 4)
    const days = daysInYear(year)
    const doy = dayOfYear(d.date)
    return { date: d.date, value: d.value, turn: year - y0, year, doy, days, frac: doy / days }
  })
}

export interface SpiralGeometry {
  cx: number
  cy: number
  /** Radius where turn 0 starts (the empty centre). */
  r0: number
  /** Radial distance between consecutive turns. */
  pitch: number
}

/**
 * Point at spiral position `s` (turns, e.g. 2.25 = a quarter into the third year) and
 * radial offset `off` (px outward from the spiral line). Angle 0 is 12 o'clock, clockwise.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function spiralPoint(g: SpiralGeometry, s: number, off = 0): [number, number] {
  const a = (s % 1) * Math.PI * 2
  const r = g.r0 + s * g.pitch + off
  return [g.cx + Math.sin(a) * r, g.cy - Math.cos(a) * r]
}

/**
 * Inverse of the layout: which (turn, fraction of year) a pixel falls on, given the band
 * drawn from the spiral line outward by `band` px. Returns null outside every turn.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function spiralHit(g: SpiralGeometry, x: number, y: number, turns: number, band = g.pitch): { turn: number; frac: number } | null {
  const dx = x - g.cx
  const dy = y - g.cy
  const r = Math.hypot(dx, dy)
  let a = Math.atan2(dx, -dy) / (Math.PI * 2)
  if (a < 0) a += 1
  // the band of turn k at angle a spans [r0 + (k + a)·pitch, … + band]; take the turn whose band centre is nearest
  const k = Math.round((r - g.r0 - band / 2) / g.pitch - a)
  if (k < 0 || k >= turns) return null
  const inner = g.r0 + (k + a) * g.pitch
  if (r < inner - g.pitch * 0.15 || r > inner + band + g.pitch * 0.15) return null
  return { turn: k, frac: a }
}

/** Mean of each calendar day across all years (by day of year), for "normal for the date". */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function dayNormals(days: SpiralDay[], window = 3): Map<number, number> {
  const out = new Map<number, number>()
  const byDoy = new Map<number, number[]>()
  for (const d of days) byDoy.set(d.doy, [...(byDoy.get(d.doy) ?? []), d.value])
  for (let doy = 0; doy < 366; doy++) {
    let s = 0
    let n = 0
    for (let k = -window; k <= window; k++) for (const v of byDoy.get((doy + k + 366) % 366) ?? []) {
        s += v
        n++
      }
    if (n) out.set(doy, s / n)
  }
  return out
}

/** Flat rows for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function spiralPlotToRows(data: SpiralDatum[]) {
  return spiralDays(data).map((d) => ({ date: d.date, year: d.year, dayOfYear: d.doy + 1, value: d.value }))
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

export type SpiralEncoding = 'color' | 'height'
export type SpiralScale = 'sequential' | 'diverging'

const LONG_DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH_STARTS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
const quantile = (s: number[], q: number) => {
  if (!s.length) return 0
  const p = (s.length - 1) * q
  const i = Math.floor(p)
  return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (p - i)
}

/**
 * Spiral time plot: years of daily values wound on an Archimedean spiral, one turn per
 * year, so every 1 March sits on the same spoke and seasons line up from the centre
 * outward. Each day is a short segment of the band, coloured by value (sequential, or
 * diverging around `center`) or, with `encoding="height"`, a bar rising off the spiral.
 * Month spokes and year labels are drawn on the spiral itself.
 *
 * Data: `{ date: 'YYYY-MM-DD', value }[]`, one value per day (gaps are left empty).
 *
 * Interaction: hover, tap or drag along the band to read a day; the same date is marked
 * on every turn. Tab to the chart, then ←/→ step a day, ↑/↓ a year (same date),
 * Home/End jump to the ends, Esc clears. Comfortable with 2–15 years (≤ 5,500 days).
 */
export function SpiralPlot({
  data,
  encoding = 'color',
  scale = 'sequential',
  center,
  height = 640,
  color = 'var(--accent)',
  colors = ['var(--blue)', 'var(--red)'],
  format: formatIn,
  unit = '',
  valueLabel = 'Value',
  locale,
  className,
  ariaLabel,
}: {
  data: SpiralDatum[]
  /** Colour each day's segment, or raise a bar off the spiral (default colour). */
  encoding?: SpiralEncoding
  /** Colour scale for `encoding="color"`: light → dark, or two hues either side of `center`. */
  scale?: SpiralScale
  /** Midpoint of the diverging scale (default the median). */
  center?: number
  height?: number
  /** Hue of the sequential scale and of the bars. */
  color?: string
  /** Low and high hues of the diverging scale. */
  colors?: [string, string]
  format?: (v: number) => string
  unit?: string
  valueLabel?: string
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => nums.group(v, 1))
  const { months: MONTHS } = calendarNames(locale)
  const days = useMemo(() => spiralDays(data), [data])
  const normals = useMemo(() => dayNormals(days), [days])
  const byKey = useMemo(() => new Map(days.map((d, i) => [`${d.turn}|${d.doy}`, i])), [days])
  const turns = days.length ? days[days.length - 1].turn + 1 : 0
  const y0 = days[0]?.year ?? 0

  const sorted = useMemo(() => days.map((d) => d.value).sort((a, b) => a - b), [days])
  const vmin = sorted[0] ?? 0
  const vmax = sorted[sorted.length - 1] ?? 1
  // clip the colour domain to the 1st–99th percentile so a few extremes don't wash the rest out
  const lo = quantile(sorted, 0.01)
  const hi = quantile(sorted, 0.99)
  const mid = center ?? quantile(sorted, 0.5)
  const label = ariaLabel ?? `Spiral plot of daily ${valueLabel.toLowerCase()}, ${turns} years from ${y0}, one turn per year`

  const legendH = 34
  const H = height - legendH
  const R = Math.max(40, Math.min(width / 2 - 34, H / 2 - 24))
  const r0 = R * 0.2
  const pitch = turns > 0 ? (R - r0) / (turns + 1) : 1
  const band = pitch * (encoding === 'color' ? 0.9 : 0.94)
  const g: SpiralGeometry = { cx: width / 2, cy: H / 2, r0, pitch }

  const fill = (v: number) => {
    if (scale === 'diverging') {
      const t = v >= mid ? (hi > mid ? (v - mid) / (hi - mid) : 0) : mid > lo ? (mid - v) / (mid - lo) : 0
      const c = Math.max(0, Math.min(1, t))
      return `color-mix(in oklab, ${v >= mid ? colors[1] : colors[0]} ${Math.round(6 + c * 88)}%, var(--surface-3))`
    }
    const t = Math.max(0, Math.min(1, hi > lo ? (v - lo) / (hi - lo) : 0.5))
    return t > 0.85 ? `color-mix(in oklab, ${color} ${Math.round(100 - (t - 0.85) * 180)}%, var(--fg))` : `color-mix(in oklab, ${color} ${Math.round(8 + (t / 0.85) * 92)}%, var(--surface-3))`
  }
  const barLen = (v: number) => Math.max(0.6, ((v - Math.min(0, vmin)) / ((vmax - Math.min(0, vmin)) || 1)) * band)

  /** Path of one day's segment: the band (or bar) between its start and end along the spiral. */
  const seg = (d: SpiralDay, off0: number, off1: number) => {
    const s0 = d.turn + d.doy / d.days
    const s1 = d.turn + (d.doy + 1.04) / d.days
    const [ax, ay] = spiralPoint(g, s0, off0)
    const [bx, by] = spiralPoint(g, s1, off0)
    const [cx2, cy2] = spiralPoint(g, s1, off1)
    const [dx, dy] = spiralPoint(g, s0, off1)
    return `M${ax.toFixed(2)},${ay.toFixed(2)}L${bx.toFixed(2)},${by.toFixed(2)}L${cx2.toFixed(2)},${cy2.toFixed(2)}L${dx.toFixed(2)},${dy.toFixed(2)}Z`
  }
  const paths = useMemo(
    () =>
      width > 0
        ? days.map((d) => (encoding === 'color' ? { d: seg(d, 0, band), fill: fill(d.value) } : { d: seg(d, 0, barLen(d.value)), fill: '' }))
        : [],
    // eslint-style deps: everything the geometry and colour read
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [days, width, H, encoding, scale, lo, hi, mid, color, colors[0], colors[1], band],
  )

  /** Guide line of the spiral itself from the start of turn 0 to the end of the last turn. */
  const guide = useMemo(() => {
    if (!turns || width <= 0) return ''
    const steps = turns * 180
    let p = ''
    for (let k = 0; k <= steps; k++) {
      const [x, y] = spiralPoint(g, (k / steps) * turns, 0)
      p += `${k ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
    }
    return p
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [turns, width, H])

  const [hover, setHover] = useState<number | null>(null)
  const nav = useChartNav({
    count: days.length,
    onMove: (p) => setHover(p.i),
    onClear: () => setHover(null),
    start: hover != null ? { i: hover, j: 0 } : null,
  })
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && days.length) {
      e.preventDefault()
      const cur = days[hover ?? days.length - 1]
      const turn = cur.turn + (e.key === 'ArrowUp' ? 1 : -1)
      const k = byKey.get(`${turn}|${Math.min(cur.doy, daysInYear(y0 + turn) - 1)}`)
      if (k != null) setHover(k)
      return
    }
    nav.root.onKeyDown(e)
  }
  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    releaseTouch(e)
    const r = e.currentTarget.getBoundingClientRect()
    const hit = spiralHit(g, e.clientX - r.left, e.clientY - r.top, turns, band)
    if (!hit) return setHover(null)
    const year = y0 + hit.turn
    const k = byKey.get(`${hit.turn}|${Math.min(daysInYear(year) - 1, Math.floor(hit.frac * daysInYear(year)))}`)
    setHover(k ?? null)
  }

  const hd = hover != null ? days[hover] : null
  const normal = hd ? normals.get(hd.doy) : undefined
  const lastYear = hd ? byKey.get(`${hd.turn - 1}|${Math.min(hd.doy, daysInYear(hd.year - 1) - 1)}`) : undefined
  const hp = hd ? spiralPoint(g, hd.turn + (hd.doy + 0.5) / hd.days, band / 2) : null
  const hAngle = hd ? (hd.doy + 0.5) / hd.days : 0
  const sameDate = hd
    ? Array.from({ length: turns }, (_, t) => byKey.get(`${t}|${Math.min(hd.doy, daysInYear(y0 + t) - 1)}`)).filter((k): k is number => k != null)
    : []

  const dateLabel = (d: SpiralDay) => {
    const t = new Date(parse(d.date))
    return `${LONG_DAY[t.getUTCDay()].slice(0, 3)} ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${d.year}`
  }
  const ink = scale === 'diverging' && encoding === 'color' ? 'var(--fg)' : `color-mix(in oklab, ${color} 70%, var(--fg))`
  const R1 = r0 + turns * pitch + band

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      onKeyDown={onKeyDown}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {width > 0 && turns > 0 && (
        <svg width={width} height={H} className="overflow-visible" onPointerMove={onPointer} onPointerDown={onPointer}>
          {/* month spokes and labels */}
          <g pointerEvents="none">
            {MONTH_STARTS.map((d0, m) => {
              const a = (d0 / 365) * Math.PI * 2
              const am = ((d0 + (m === 11 ? 31 : MONTH_STARTS[m + 1] - d0) / 2) / 365) * Math.PI * 2
              const ri = r0 * 0.72
              const rl = R1 + 16
              return (
                <g key={m}>
                  <line
                    x1={g.cx + Math.sin(a) * ri}
                    y1={g.cy - Math.cos(a) * ri}
                    x2={g.cx + Math.sin(a) * (R1 + 6)}
                    y2={g.cy - Math.cos(a) * (R1 + 6)}
                    stroke="var(--fg)"
                    strokeOpacity={m === 0 ? 0.28 : 0.09}
                    strokeDasharray={m === 0 ? undefined : '2 3'}
                  />
                  <text
                    x={g.cx + Math.sin(am) * rl}
                    y={g.cy - Math.cos(am) * rl + 4}
                    textAnchor="middle"
                    className={cn('text-[11px] font-medium', hd && Math.floor(hAngle * 12) === m ? 'fill-fg' : 'fill-fg-3')}
                  >
                    {MONTHS[m]}
                  </text>
                </g>
              )
            })}
          </g>

          <path d={guide} fill="none" stroke="var(--fg)" strokeOpacity={encoding === 'height' ? 0.22 : 0.06} strokeWidth={1} pointerEvents="none" />

          <g pointerEvents="none" opacity={hd ? 0.82 : 1} style={{ transition: 'opacity .15s' }}>
            {paths.map((p, i) => (
              <path
                key={days[i].date}
                d={p.d}
                fill={p.fill || (hd && days[i].turn === hd.turn ? `color-mix(in oklab, ${color} 92%, var(--fg))` : `color-mix(in oklab, ${color} ${Math.round(38 + (days[i].turn / Math.max(1, turns - 1)) * 50)}%, var(--surface))`)}
                stroke={p.fill || undefined}
                strokeWidth={p.fill ? 0.35 : undefined}
              />
            ))}
          </g>

          {/* year labels on the 1 January spoke */}
          <g pointerEvents="none">
            {Array.from({ length: turns }, (_, t) => {
              const [x, y] = spiralPoint(g, t, band / 2)
              const on = hd?.turn === t
              const show = on || pitch >= 13 || t === 0 || t === turns - 1
              if (!show) return null
              const s = String(y0 + t)
              return (
                <g key={t}>
                  <rect x={x - 17} y={y - 7.5} width={34} height={15} rx={7.5} fill={on ? 'var(--fg)' : 'var(--surface)'} fillOpacity={on ? 1 : 0.9} />
                  <text x={x} y={y + 3.6} textAnchor="middle" className={cn('num text-[10px] font-semibold', on ? 'fill-surface' : 'fill-fg-2')}>
                    {s}
                  </text>
                </g>
              )
            })}
          </g>

          {/* the same date on every turn */}
          {hd && (
            <g pointerEvents="none">
              {sameDate.map((k) => {
                const d = days[k]
                const [x, y] = spiralPoint(g, d.turn + (d.doy + 0.5) / d.days, encoding === 'color' ? band / 2 : barLen(d.value))
                const me = k === hover
                return <circle key={k} cx={x} cy={y} r={me ? 5 : 2.4} fill={me ? 'var(--surface)' : ink} stroke={me ? 'var(--fg)' : 'var(--surface)'} strokeWidth={me ? 2.25 : 1} />
              })}
            </g>
          )}

          {/* centre */}
          <g pointerEvents="none">
            {hd ? (
              <>
                <text x={g.cx} y={g.cy - 10} textAnchor="middle" className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                  {dateLabel(hd).slice(4)}
                </text>
                <text x={g.cx} y={g.cy + 12} textAnchor="middle" className="num fill-fg text-[19px] font-semibold tracking-tight">
                  {format(hd.value)}
                </text>
              </>
            ) : (
              <>
                <text x={g.cx} y={g.cy - 3} textAnchor="middle" className="num fill-fg text-[15px] font-semibold tracking-tight">
                  {`${y0}–${String(y0 + turns - 1).slice(2)}`}
                </text>
                <text x={g.cx} y={g.cy + 13} textAnchor="middle" className="fill-fg-3 text-[10.5px]">
                  {`${turns} turns`}
                </text>
              </>
            )}
          </g>
        </svg>
      )}

      {hd && hp && width > 0 && (
        <Readout
          x={hp[0]}
          y={hp[1]}
          containerWidth={width}
          containerHeight={H}
          avoid={{ x0: hp[0] - 10, x1: hp[0] + 10, y0: hp[1] - 10, y1: hp[1] + 10 }}
          eyebrow={dateLabel(hd)}
          headline={
            <>
              {format(hd.value)}
              {unit && <span className="ml-1 text-[12px] font-medium text-fg-3">{unit}</span>}
            </>
          }
          rows={[
            ...(normal != null ? [{ label: `Normal for ${new Date(parse(hd.date)).getUTCDate()} ${MONTHS[new Date(parse(hd.date)).getUTCMonth()]}`, value: format(normal) }] : []),
            ...(normal != null ? [{ label: 'vs normal', value: signed(hd.value - normal, format), color: hd.value >= normal ? colors[1] : colors[0] }] : []),
            ...(lastYear != null ? [{ label: `Same date ${hd.year - 1}`, value: format(days[lastYear].value), muted: true }] : []),
          ]}
          width={214}
        />
      )}
      {nav.pos && hd && (
        <div className="sr-only" aria-live="polite">
          {`${dateLabel(hd)}: ${format(hd.value)}${unit ? ' ' + unit : ''}${normal != null ? `, normal ${format(normal)}` : ''}`}
        </div>
      )}

      {/* legend */}
      <div className="absolute inset-x-0 bottom-0 flex h-[34px] items-center justify-center gap-3 text-[11.5px] text-fg-3">
        {encoding === 'color' ? (
          <>
            <span className="num">{format(lo)}</span>
            <span
              className="h-2 w-40 rounded-full"
              style={{
                background:
                  scale === 'diverging'
                    ? `linear-gradient(90deg, ${fill(lo)}, ${fill(mid)} 50%, ${fill(hi)})`
                    : `linear-gradient(90deg, ${fill(lo)}, ${fill(lo + (hi - lo) * 0.5)}, ${fill(hi)})`,
              }}
            />
            <span className="num">{format(hi)}</span>
            <span className="ml-2">{`${valueLabel}${scale === 'diverging' ? ` · centred on ${format(mid)}` : ''}`}</span>
          </>
        ) : (
          <>
            <svg width={30} height={14} aria-hidden>
              <path d="M2 12H28" stroke="var(--fg-3)" />
              {[3, 6, 9, 5, 11, 7, 4].map((h, i) => (
                <rect key={i} x={4 + i * 3.4} y={12 - h} width={2.4} height={h} fill={color} />
              ))}
            </svg>
            <span>{`Bar height = ${valueLabel.toLowerCase()}, 0 – ${format(vmax)}`}</span>
          </>
        )}
        <span className="ml-3 hidden items-center gap-1.5 sm:inline-flex">
          <svg width={14} height={14} aria-hidden>
            <path d="M7 7m-1.5 0a1.5 1.5 0 1 1 3 0a3 3 0 1 1 -6 0a4.5 4.5 0 1 1 9 0" fill="none" stroke="var(--fg-3)" strokeWidth={1.1} />
          </svg>
          One turn per year, Jan at the top
        </span>
      </div>

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'date', label: 'Date' },
          { key: 'value', label: valueLabel, format: (v) => format(v as number) },
        ]}
        rows={spiralPlotToRows(data).slice(-400)}
      />
    </div>
  )
}

