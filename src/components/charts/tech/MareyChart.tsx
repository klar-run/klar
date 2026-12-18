import { useId, useMemo, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend } from '../bi/Readout'
import { SvgChip } from '../science/parts'
import { Tip, TipRow, TipRule, TipTitle } from './ui'
import { CATEGORICAL, FOCUS_RING, clamp, mix, stepIndex, techFormat, usePointer } from './util'

export interface MareyStation {
  id: string
  name: string
  /** Distance along the line (km, or any unit); sets the vertical spacing. */
  km: number
  /** Drawn with a stronger rule and a bold name (interchanges, termini). */
  major?: boolean
}

export interface MareyStop {
  /** Station id. */
  station: string
  /** Arrival, minutes after midnight (fractions are seconds). Omit at the origin. */
  arr?: number
  /** Departure, minutes after midnight. Omit at the destination. */
  dep?: number
  /** Timing point the trip runs through without stopping. */
  pass?: boolean
  /** A note at this call (a delay, a platform change); marked on the line. */
  note?: string
}

export interface MareyTrip {
  id: string
  /** Train number, run or build id shown in the readout. */
  label?: string
  /** Service pattern id (see `services`). */
  service?: string
  /** Calls in running order: the trip's direction follows the stations' km. */
  stops: MareyStop[]
}

export interface MareyService {
  id: string
  label: string
  color?: string
  /** SVG dash array, e.g. "5 3" for empty or freight runs. */
  dash?: string
  /** Line weight (default 1.6). */
  weight?: number
}

export interface MareyPoint {
  /** Minutes after midnight. */
  t: number
  km: number
  /** Index of the stop in `trip.stops`. */
  stop: number
}

export interface MareyTripStats {
  start: number
  end: number
  /** Minutes from first departure to last arrival. */
  duration: number
  /** Distance covered (absolute km). */
  distance: number
  /** Average speed in km/h over the whole run, dwell included. */
  speed: number
  /** Minutes standing at calls. */
  dwell: number
  /** Calls where the trip stops (timing points it passes are not counted). */
  calls: number
  /** +1 towards higher km, −1 towards lower km, 0 when it does not move. */
  direction: 1 | -1 | 0
}

export interface MareyCrossing {
  /** Trip ids: `a` is the earlier one in the list. */
  a: string
  b: string
  t: number
  km: number
  /** `overtake`: same direction; `meet`: opposite directions. */
  kind: 'overtake' | 'meet'
}

/** Minutes after midnight → "07:05" (wraps past 24 h). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function clockTime(min: number, seconds = false) {
  const total = Math.round(((min % 1440) + 1440) % 1440 * (seconds ? 60 : 1))
  if (seconds) {
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  const h = Math.floor(total / 60) % 24
  return `${String(h).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/**
 * The trip as a polyline in (time, km): one point at each arrival and, when the train stands,
 * a second at departure, so dwell reads as a flat run. Stops at unknown stations are skipped.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function mareyPoints(trip: MareyTrip, kmOf: (id: string) => number | undefined): MareyPoint[] {
  const out: MareyPoint[] = []
  trip.stops.forEach((s, i) => {
    const km = kmOf(s.station)
    if (km == null) return
    const a = s.arr ?? s.dep
    const d = s.dep ?? s.arr
    if (a == null || d == null) return
    out.push({ t: a, km, stop: i })
    if (d > a) out.push({ t: d, km, stop: i })
  })
  return out
}

/** Duration, distance, average speed, dwell and calls for one trip. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function mareyTripStats(trip: MareyTrip, kmOf: (id: string) => number | undefined): MareyTripStats {
  const pts = mareyPoints(trip, kmOf)
  if (!pts.length) return { start: NaN, end: NaN, duration: 0, distance: 0, speed: 0, dwell: 0, calls: 0, direction: 0 }
  const start = pts[0].t
  const end = pts[pts.length - 1].t
  let distance = 0
  let dwell = 0
  for (let i = 1; i < pts.length; i++) {
    distance += Math.abs(pts[i].km - pts[i - 1].km)
    if (pts[i].km === pts[i - 1].km) dwell += pts[i].t - pts[i - 1].t
  }
  const duration = end - start
  const dk = pts[pts.length - 1].km - pts[0].km
  const calls = trip.stops.filter((s) => !s.pass && kmOf(s.station) != null).length
  return { start, end, duration, distance, speed: duration > 0 ? distance / (duration / 60) : 0, dwell, calls, direction: dk > 0 ? 1 : dk < 0 ? -1 : 0 }
}

/** Where the trip is at time t (km), by linear interpolation; null outside its run. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function mareyPositionAt(pts: MareyPoint[], t: number): number | null {
  if (!pts.length || t < pts[0].t || t > pts[pts.length - 1].t) return null
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1]
    const q = pts[i]
    if (t <= q.t) return q.t === p.t ? q.km : p.km + ((t - p.t) / (q.t - p.t)) * (q.km - p.km)
  }
  return pts[pts.length - 1].km
}

/** When the trip first reaches `km` (minutes), interpolated between calls; null if it never does. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function mareyTimeAt(pts: MareyPoint[], km: number): number | null {
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].km === km) return pts[i].t
    if (i > 0) {
      const p = pts[i - 1]
      const q = pts[i]
      if ((km - p.km) * (km - q.km) < 0) return p.t + ((km - p.km) / (q.km - p.km)) * (q.t - p.t)
    }
  }
  return null
}

/**
 * Every place two trips' lines cross between calls: an overtake when both run the same way,
 * a meet when they run towards each other. Touching at a shared point (both standing at a
 * station at the same minute) is not a crossing.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function mareyCrossings(trips: MareyTrip[], kmOf: (id: string) => number | undefined, kinds: MareyCrossing['kind'][] = ['overtake', 'meet']): MareyCrossing[] {
  const P = trips.map((t) => mareyPoints(t, kmOf))
  const dir = trips.map((t) => mareyTripStats(t, kmOf).direction)
  const out: MareyCrossing[] = []
  const eps = 1e-9
  for (let i = 0; i < trips.length; i++)
    for (let j = i + 1; j < trips.length; j++) {
      const kind = dir[i] !== 0 && dir[i] === dir[j] ? 'overtake' : 'meet'
      if (!kinds.includes(kind)) continue
      const a = P[i]
      const b = P[j]
      if (a.length < 2 || b.length < 2 || a[a.length - 1].t < b[0].t || b[b.length - 1].t < a[0].t) continue
      for (let p = 1; p < a.length; p++)
        for (let q = 1; q < b.length; q++) {
          const x1 = a[p - 1].t, y1 = a[p - 1].km, x2 = a[p].t, y2 = a[p].km
          const x3 = b[q - 1].t, y3 = b[q - 1].km, x4 = b[q].t, y4 = b[q].km
          const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
          if (Math.abs(den) < eps) continue
          const u = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
          const v = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den
          if (u <= eps || u >= 1 - eps || v <= eps || v >= 1 - eps) continue
          out.push({ a: trips[i].id, b: trips[j].id, t: x1 + u * (x2 - x1), km: y1 + u * (y2 - y1), kind })
        }
    }
  return out.sort((x, y) => x.t - y.t)
}

/** One row per call: trip, service, station, km, arrival and departure ("HH:MM"), pass and note, for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function mareyToRows(stations: MareyStation[], trips: MareyTrip[]) {
  const byId = new Map(stations.map((s) => [s.id, s]))
  return trips.flatMap((t) =>
    t.stops.map((s) => ({
      trip: t.label ?? t.id,
      service: t.service ?? '',
      station: byId.get(s.station)?.name ?? s.station,
      km: byId.get(s.station)?.km ?? null,
      arrival: s.arr != null ? clockTime(s.arr, s.arr % 1 !== 0) : '',
      departure: s.dep != null ? clockTime(s.dep, s.dep % 1 !== 0) : '',
      pass: s.pass ? 'yes' : '',
      note: s.note ?? '',
    })),
  )
}

/** Nice grid step in minutes for a span shown over `px` pixels. */
function minuteStep(span: number, px: number) {
  const per = span / Math.max(1, px / 64)
  return [1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 360].find((s) => s >= per) ?? 360
}

/** Squared distance from p to segment ab, in pixels. */
function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax
  const dy = by - ay
  const l = dx * dx + dy * dy
  const k = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0
  const x = ax + k * dx - px
  const y = ay + k * dy - py
  return x * x + y * y
}

/**
 * Marey chart (the graphical timetable after Étienne-Jules Marey): stations down the side,
 * spaced by their distance along the line, time across, and one line per trip. Steep lines
 * are fast, flat runs are dwell, and where two lines cross one train overtakes or meets
 * another. Service patterns (local, express, long-distance) take their own colour and
 * weight; overtakes are ringed. Works for anything that moves through ordered stages on a
 * clock: trains and buses, a deploy pipeline, a request through its hops.
 *
 * Data: `stations` (`{ id, name, km }`) and `trips` (`{ id, service, stops: [{ station, arr,
 * dep }] }`, times in minutes after midnight). A trip runs whichever way its stops go.
 *
 * Interaction: hover or tap near a line to isolate the trip, with its call times, speed and
 * notes; ←/→ step through trips, Esc clears. Legend items toggle service patterns.
 */
export function MareyChart({
  stations,
  trips,
  services = [],
  from,
  to,
  now,
  nowLabel = 'Now',
  crossings = true,
  unit = 'km',
  height = 560,
  legend = true,
  locale,
  timeFormat = (m: number) => clockTime(m),
  ariaLabel,
  className,
}: {
  stations: MareyStation[]
  trips: MareyTrip[]
  /** Service patterns: label, colour, dash and weight per `trip.service`. */
  services?: MareyService[]
  /** Start of the time window (minutes after midnight); defaults to the first departure. */
  from?: number
  /** End of the time window; defaults to the last arrival. */
  to?: number
  /** A "now" line, minutes after midnight. */
  now?: number
  nowLabel?: string
  /** Ring the places where one trip overtakes another (same direction). */
  crossings?: boolean
  /** Distance unit for the right-hand scale and readouts. */
  unit?: string
  height?: number
  legend?: boolean
  /** BCP 47 locale for numbers. */
  locale?: string
  /** Time labels (minutes after midnight → text). */
  timeFormat?: (min: number) => string
  ariaLabel?: string
  className?: string
}) {
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const [hover, setHover] = useState<number | null>(null)
  const [key, setKey] = useState<number | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [pinY, setPinY] = useState<number | null>(null)
  const tf = techFormat(locale)
  const clip = `marey-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  const kmOf = useMemo(() => {
    const m = new Map(stations.map((s) => [s.id, s.km]))
    return (id: string) => m.get(id)
  }, [stations])
  const svc = useMemo(() => {
    const ids = [...new Set([...services.map((s) => s.id), ...trips.map((t) => t.service ?? '')])].filter(Boolean)
    return new Map(
      ids.map((id, i) => {
        const s = services.find((x) => x.id === id)
        return [id, { id, label: s?.label ?? id, color: s?.color ?? CATEGORICAL[i % CATEGORICAL.length], dash: s?.dash, weight: s?.weight ?? 1.6 }]
      }),
    )
  }, [services, trips])
  const fallback = { id: '', label: 'Trip', color: 'var(--fg-2)', dash: undefined as string | undefined, weight: 1.6 }
  const styleOf = (t: MareyTrip) => (t.service ? svc.get(t.service) ?? fallback : fallback)

  const model = useMemo(() => {
    const pts = trips.map((t) => mareyPoints(t, kmOf))
    const stats = trips.map((t) => mareyTripStats(t, kmOf))
    const cross = crossings ? mareyCrossings(trips, kmOf, ['overtake']) : []
    return { pts, stats, cross }
  }, [trips, kmOf, crossings])
  const visible = trips.map((t) => !hidden.has(t.service ?? ''))

  const allT = model.pts.flat().map((p) => p.t)
  const t0 = from ?? (allT.length ? Math.min(...allT) : 0)
  const t1 = to ?? (allT.length ? Math.max(...allT) : 60)
  const kms = stations.map((s) => s.km)
  const k0 = kms.length ? Math.min(...kms) : 0
  const k1 = kms.length ? Math.max(...kms) : 1

  /* layout */
  const LEG = legend ? 34 : 0
  const svgH = Math.max(220, height - LEG)
  const longest = Math.max(0, ...stations.map((s) => s.name.length * (s.major ? 6.9 : 6.4)))
  const padL = Math.min(150, Math.max(70, longest + 22))
  const padR = 52
  const padT = 34
  const padB = 30
  const plotW = Math.max(10, W - padL - padR)
  const plotH = Math.max(40, svgH - padT - padB)
  const X = (t: number) => padL + ((t - t0) / Math.max(1e-9, t1 - t0)) * plotW
  const Y = (km: number) => padT + ((km - k0) / Math.max(1e-9, k1 - k0)) * plotH
  const invY = (py: number) => k0 + ((py - padT) / plotH) * (k1 - k0)

  const step = minuteStep(t1 - t0, plotW)
  const ticks: number[] = []
  for (let t = Math.ceil(t0 / step) * step; t <= t1 + 1e-9; t += step) ticks.push(t)
  const anchorOf = (t: number) => (X(t) > padL + plotW - 18 ? 'end' : X(t) < padL + 18 ? 'start' : 'middle')
  const hours: number[] = []
  for (let t = Math.ceil(t0 / 60) * 60; t <= t1; t += 60) hours.push(t)

  const paths = model.pts.map((pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.km).toFixed(1)}`).join(''))

  const order = trips.map((_, i) => i).filter((i) => visible[i] && model.pts[i].length > 1).sort((a, b) => model.stats[a].start - model.stats[b].start)
  const active = key != null ? order[key] ?? null : hover

  const pick = (px: number, py: number) => {
    let best: number | null = null
    let bd = 14 * 14
    for (const i of order) {
      const pts = model.pts[i]
      for (let k = 1; k < pts.length; k++) {
        const d = segDist2(px, py, X(pts[k - 1].t), Y(pts[k - 1].km), X(pts[k].t), Y(pts[k].km))
        if (d < bd) {
          bd = d
          best = i
        }
      }
    }
    return best
  }

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    onMove(e)
    setKey(null)
    const r = e.currentTarget.getBoundingClientRect()
    const s = r.width / (e.currentTarget.offsetWidth || r.width) || 1
    const px = (e.clientX - r.left) / s
    const py = (e.clientY - r.top) / s
    setPinY(py)
    setHover(pick(px, py))
  }

  /* keyboard: anchor the readout at the trip's midpoint */
  const keyTo = (k: number | null) => {
    setKey(k)
    setHover(null)
    if (k == null) return
    const i = order[k]
    const pts = model.pts[i]
    const mid = pts[Math.floor(pts.length / 2)]
    setPos([X(mid.t), Y(mid.km)])
    setPinY(Y(mid.km))
  }

  const fmtDur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${tf.fixed(m, m % 1 ? 1 : 0)} min`)
  const nameOf = new Map(stations.map((s) => [s.id, s.name]))
  const label =
    ariaLabel ??
    `Marey chart: ${trips.length} trips over ${stations.length} stations between ${timeFormat(t0)} and ${timeFormat(t1)}${model.cross.length ? `, ${model.cross.length} overtakes` : ''}`

  const a = active != null ? trips[active] : null
  const aStats = active != null ? model.stats[active] : null
  const aStyle = a ? styleOf(a) : fallback
  /* the readout's "at" row: where the trip is at the pointer's height */
  const atKm = pinY != null ? clamp(invY(pinY), k0, k1) : null
  const nearStation = atKm != null ? stations.reduce((b, s) => (Math.abs(s.km - atKm) < Math.abs(b.km - atKm) ? s : b), stations[0]) : null
  const atT = active != null && nearStation ? mareyTimeAt(model.pts[active], nearStation.km) : null

  return (
    <div ref={ref} className={cn('relative flex min-w-0 flex-col', className)} style={{ minHeight: height }}>
      <div
        role="figure"
        aria-label={label}
        tabIndex={0}
        className={cn('relative min-w-0 rounded-lg select-none', FOCUS_RING)}
        style={{ height: svgH, touchAction: 'pan-y', cursor: active != null ? 'pointer' : 'crosshair' }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons ? fromPointer(e) : undefined)}
        onPointerDown={fromPointer}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          const nk = stepIndex(e.key, order.length, key)
          if (nk === undefined) return
          e.preventDefault()
          keyTo(nk)
        }}
        onBlur={() => {
          setKey(null)
          setHover(null)
        }}
      >
        {W > 0 && (
          <svg width={W} height={svgH} className="absolute inset-0 overflow-visible">
            {/* hour bands */}
            {hours.map((h, i) =>
              i % 2 === 0 ? <rect key={'hb' + h} x={X(h)} y={padT} width={Math.max(0, Math.min(X(h + 60), padL + plotW) - X(h))} height={plotH} fill="var(--fg)" fillOpacity={0.018} /> : null,
            )}
            {/* time grid */}
            {ticks.map((t) => {
              const hour = t % 60 === 0
              return (
                <g key={'t' + t}>
                  <line x1={X(t)} x2={X(t)} y1={padT - 4} y2={padT + plotH} stroke={hour ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={hour ? undefined : '2 4'} />
                  <text x={X(t)} y={padT - 11} textAnchor={anchorOf(t)} className={cn('num text-[11px]', hour ? 'fill-fg-2 font-medium' : 'fill-fg-3')}>
                    {timeFormat(t)}
                  </text>
                  {(now == null || Math.abs(X(t) - X(now)) > 52) && (
                    <text x={X(t)} y={padT + plotH + 18} textAnchor={anchorOf(t)} className="num fill-fg-4 text-[10.5px]">
                      {timeFormat(t)}
                    </text>
                  )}
                </g>
              )
            })}
            {/* stations */}
            {stations.map((s) => {
              const y = Math.round(Y(s.km)) + 0.5
              const hot = a && nearStation?.id === s.id
              return (
                <g key={s.id}>
                  <line x1={padL} x2={padL + plotW} y1={y} y2={y} stroke={s.major ? 'var(--border-strong)' : 'var(--border)'} strokeWidth={s.major ? 1 : 0.75} />
                  <text x={padL - 10} y={y + 3.8} textAnchor="end" className={cn('text-[11.5px]', s.major ? 'fill-fg font-semibold' : hot ? 'fill-fg' : 'fill-fg-2')}>
                    {s.name}
                  </text>
                  <text x={padL + plotW + 8} y={y + 3.6} className="num fill-fg-4 text-[10.5px]">
                    {tf.fixed(s.km, s.km % 1 ? 1 : 0)}
                  </text>
                </g>
              )
            })}
            <text x={padL + plotW + 8} y={padT + plotH + 18} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
              {unit}
            </text>

            <defs>
              <clipPath id={clip}>
                <rect x={padL} y={padT - 6} width={plotW} height={plotH + 12} />
              </clipPath>
            </defs>

            {/* trips */}
            <g className="anim-fade" clipPath={`url(#${clip})`}>
              {order.map((i) => {
                const st = styleOf(trips[i])
                const dim = active != null && active !== i
                return (
                  <path
                    key={trips[i].id}
                    d={paths[i]}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={active === i ? st.weight + 1.1 : st.weight}
                    strokeDasharray={st.dash}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={dim ? 0.14 : 0.92}
                    style={{ transition: 'opacity .18s' }}
                  />
                )
              })}
              {/* dwell: a thicker stroke where the train stands */}
              {order.map((i) =>
                model.pts[i].map((p, k) => {
                  const q = model.pts[i][k + 1]
                  if (!q || q.km !== p.km || active === i) return null
                  return <line key={trips[i].id + 'd' + k} x1={X(p.t)} x2={X(q.t)} y1={Y(p.km)} y2={Y(p.km)} stroke={styleOf(trips[i]).color} strokeWidth={styleOf(trips[i]).weight + 1.8} strokeLinecap="round" opacity={active != null ? 0.14 : 0.9} />
                }),
              )}
            </g>

            {/* overtakes */}
            <g clipPath={`url(#${clip})`}>
            {model.cross.map((c, n) => {
              const ia = trips.findIndex((t) => t.id === c.a)
              const ib = trips.findIndex((t) => t.id === c.b)
              if (!visible[ia] || !visible[ib]) return null
              const on = active == null || active === ia || active === ib
              return <circle key={'x' + n} cx={X(c.t)} cy={Y(c.km)} r={4.5} fill="none" stroke="var(--fg)" strokeWidth={1.1} opacity={on ? 0.7 : 0.1} pointerEvents="none" />
            })}

            {/* notes: marked on every trip, called out on the isolated one */}
            {order.map((i) =>
              trips[i].stops.map((s, k) => {
                if (!s.note) return null
                const km = kmOf(s.station)
                const t = s.dep ?? s.arr
                if (km == null || t == null) return null
                return <circle key={trips[i].id + 'n' + k} cx={X(t)} cy={Y(km)} r={3.2} fill="var(--red)" stroke="var(--surface)" strokeWidth={1.2} opacity={active != null && active !== i ? 0.2 : 1} pointerEvents="none" />
              }),
            )}

            {/* isolated trip: call times */}
            {a && (
              <g pointerEvents="none">
                {a.stops.map((s, k) => {
                  const km = kmOf(s.station)
                  const t = s.dep ?? s.arr
                  if (km == null || t == null) return null
                  const up = aStats?.direction === 1
                  return (
                    <g key={'c' + k}>
                      <circle cx={X(t)} cy={Y(km)} r={s.pass ? 2 : 3.2} fill={s.pass ? 'var(--surface)' : aStyle.color} stroke={aStyle.color} strokeWidth={1.4} />
                      {!s.pass && <SvgChip x={X(t) + (up ? -7 : 7)} y={Y(km)} anchor={up ? 'end' : 'start'} text={timeFormat(t)} color={s.note ? 'var(--red)' : aStyle.color} strong={!!s.note} />}
                    </g>
                  )
                })}
              </g>
            )}

            </g>

            {/* now */}
            {now != null && now >= t0 && now <= t1 && (
              <g pointerEvents="none">
                <line x1={X(now)} x2={X(now)} y1={padT - 4} y2={padT + plotH} stroke="var(--red)" strokeWidth={1.25} strokeDasharray="4 3" />
                <SvgChip x={X(now)} y={padT + plotH + 16} text={`${nowLabel} ${timeFormat(now)}`} color="var(--red)" solid strong />
                {order.map((i) => {
                  const km = mareyPositionAt(model.pts[i], now)
                  return km == null ? null : <circle key={'now' + i} cx={X(now)} cy={Y(km)} r={2.6} fill={styleOf(trips[i]).color} stroke="var(--surface)" strokeWidth={1.2} opacity={active != null && active !== i ? 0.2 : 1} />
                })}
              </g>
            )}
          </svg>
        )}

        {a && aStats && W > 0 && (
          <Tip x={pos[0]} y={pos[1]} width={W} height={svgH} w={236} h={230}>
            <TipTitle color={aStyle.color} sub={`${aStyle.label} · ${nameOf.get(a.stops[0]?.station) ?? ''} → ${nameOf.get(a.stops[a.stops.length - 1]?.station) ?? ''}`}>
              {a.label ?? a.id}
            </TipTitle>
            <TipRow label="Departs" value={timeFormat(aStats.start)} />
            <TipRow label="Arrives" value={timeFormat(aStats.end)} />
            <TipRow label="Running time" value={fmtDur(aStats.duration)} strong />
            <TipRow label="Average speed" value={`${tf.fixed(aStats.speed, 0)} ${unit}/h`} />
            <TipRow label="Calls · dwell" value={`${aStats.calls} · ${fmtDur(aStats.dwell)}`} />
            {nearStation && atT != null && (
              <>
                <TipRule />
                <TipRow label={nearStation.name} value={timeFormat(atT)} color={aStyle.color} />
              </>
            )}
            {a.stops
              .filter((s) => s.note)
              .map((s, n) => (
                <div key={n} className="mt-1 flex gap-1.5 text-[11.5px] leading-snug text-fg-2">
                  <span className="mt-[5px] size-1.5 shrink-0 rounded-full bg-red" />
                  <span>
                    <span className="font-medium text-fg">{nameOf.get(s.station)}</span> · {s.note}
                  </span>
                </div>
              ))}
          </Tip>
        )}
      </div>

      {legend && W > 0 && (
        <div className="relative mt-auto flex h-[34px] shrink-0 flex-wrap items-end gap-x-4 gap-y-1 overflow-hidden">
          {[...svc.values()].map((s) => {
            const off = hidden.has(s.id)
            const n = trips.filter((t) => t.service === s.id).length
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={!off}
                onClick={() =>
                  setHidden((prev) => {
                    const next = new Set(prev)
                    if (next.has(s.id)) next.delete(s.id)
                    else if (next.size < svc.size - 1) next.add(s.id)
                    return next
                  })
                }
                className={cn('inline-flex items-center gap-1.5 rounded-md text-[11.5px] whitespace-nowrap text-fg-2 transition-opacity', off && 'opacity-40')}
              >
                <svg width={18} height={6} aria-hidden>
                  <line x1={1} x2={17} y1={3} y2={3} stroke={s.color} strokeWidth={s.weight + 0.4} strokeDasharray={s.dash} strokeLinecap="round" />
                </svg>
                <span className={off ? 'line-through' : undefined}>{s.label}</span>
                <span className="num text-fg-3">{n}</span>
              </button>
            )
          })}
          <span className="ml-auto flex items-center gap-3 text-[11px] text-fg-3">
            {crossings && model.cross.length > 0 && (
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full border-[1.1px] border-fg-2" />
                {model.cross.length} overtakes
              </span>
            )}
            {trips.some((t) => t.stops.some((s) => s.note)) && (
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-red" />
                Note
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="h-[3.5px] w-3 rounded-full" style={{ background: mix('var(--fg-2)', 80) }} />
              Dwell
            </span>
          </span>
          <ExportLegend width={W} height={20} items={[...svc.values()].filter((s) => !hidden.has(s.id)).map((s) => ({ label: s.label, color: s.color, mark: 'line' as const }))} />
        </div>
      )}

      {a && (
        <div className="sr-only" aria-live="polite">
          {`${a.label ?? a.id}, ${aStyle.label}: departs ${timeFormat(aStats!.start)}, arrives ${timeFormat(aStats!.end)}, ${fmtDur(aStats!.duration)}`}
        </div>
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'trip', label: 'Trip' },
          { key: 'service', label: 'Service', format: (v) => svc.get(v as string)?.label ?? (v as string) },
          { key: 'station', label: 'Station' },
          { key: 'km', label: unit, align: 'right' },
          { key: 'arrival', label: 'Arrival', align: 'right' },
          { key: 'departure', label: 'Departure', align: 'right' },
          { key: 'pass', label: 'Passes' },
          { key: 'note', label: 'Note' },
        ]}
        rows={mareyToRows(stations, trips)}
      />
    </div>
  )
}
