import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { SvgChip } from '../science/parts'
import { ExportMirror, Tip, TipRow, TipRule, TipTitle } from './ui'
import { clamp, FOCUS_RING, mix, stepIndex, techFormat, usePointer } from './util'
import { DAY_MS, dayNumber, isoOf, linearFit, niceMax, weekday } from './tech-b-util'

/** One end-of-day snapshot of the sprint or release. */
export interface BurnDay {
  /** Calendar date, `YYYY-MM-DD`. Days may be missing (e.g. weekends); the line joins the snapshots it has. */
  date: string
  /** Work left at the end of the day (points, hours, issues). */
  remaining: number
  /** Total scope at the end of the day; carried forward when omitted. A change from the day before is drawn as a scope step. */
  scope?: number
  /** Why the scope changed (shown on the step), or any other note for the day. */
  note?: string
}

export interface BurndownOptions {
  /** First day of the sprint, `YYYY-MM-DD` (default: the first snapshot's date). */
  start?: string
  /** Last day of the sprint, inclusive: the deadline. */
  end: string
  /** Committed scope when the sprint starts (default: the first snapshot's scope, else its remaining work). */
  startScope?: number
  /** Working weekdays, 0 = Sunday (default Monday to Friday). Other days are shaded and the ideal line stays flat over them. */
  workdays?: number[]
  /** Extra non-working days, `YYYY-MM-DD`. */
  holidays?: string[]
  /** Working days of recent history the velocity is fitted over (least squares). */
  window?: number
}

/** A snapshot placed on the day grid: boundary `b` is the end of day `b − 1` (b = 0 is the sprint's start). */
export interface BurnPoint {
  b: number
  date: string
  remaining: number
  completed: number
  scope: number
  working: boolean
  note?: string
}

export interface BurnScopeChange {
  b: number
  date: string
  /** Scope added (+) or removed (−) that day. */
  delta: number
  scope: number
  note?: string
}

export interface BurndownForecast {
  /** Fractional day boundary at which the remaining work reaches zero. */
  at: number
  /** Day the work completes on, `YYYY-MM-DD`. */
  date: string
  /** Working days after the deadline (negative: before it, 0: on the last day). */
  late: number
  /** Working days of work left at the fitted velocity. */
  workDaysLeft: number
}

export interface BurndownModel {
  /** Sprint start as a UTC day number. */
  start: number
  /** Calendar days in the sprint (start to end inclusive). */
  days: number
  startScope: number
  /** Working days in the sprint. */
  totalWork: number
  /** Ideal remaining work at each boundary 0..days. */
  ideal: number[]
  points: BurnPoint[]
  changes: BurnScopeChange[]
  /** Fitted work completed per working day over the window (≤ 0: no progress). */
  velocity: number
  forecast: BurndownForecast | null
  /** Projected remaining work, `[boundary, remaining]`, from the last snapshot to the forecast. */
  projection: [number, number][]
  /** Whether day offset `k` (0 = start) is a working day. */
  isWorking: (k: number) => boolean
  /** Working days completed by boundary `b` (fractional within a working day). */
  clock: (b: number) => number
}

/**
 * Burndown maths: the ideal line over working days only, snapshots on the day grid,
 * scope steps, velocity from a least-squares fit of work completed against working
 * days over the last `window` working days, and the forecast completion date.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function burndownModel(data: BurnDay[], { start, end, startScope, workdays = [1, 2, 3, 4, 5], holidays = [], window = 5 }: BurndownOptions): BurndownModel {
  const sorted = [...data].filter((d) => Number.isFinite(d.remaining)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const s0 = dayNumber(start ?? sorted[0]?.date ?? end)
  const e0 = Math.max(s0, dayNumber(end))
  const N = e0 - s0 + 1
  const hol = new Set(holidays.map(dayNumber))
  const isWorking = (k: number) => workdays.includes(weekday(s0 + k)) && !hol.has(s0 + k)
  const cache: number[] = [0]
  const whole = (b: number) => {
    const n = Math.max(0, Math.min(Math.floor(b), 20000))
    while (cache.length <= n) {
      const k = cache.length - 1
      cache.push(cache[k] + (isWorking(k) ? 1 : 0))
    }
    return cache[n]
  }
  const clock = (b: number) => {
    const f = Math.floor(b)
    return whole(f) + (b > f && isWorking(f) ? b - f : 0)
  }
  const S = Math.max(0, startScope ?? sorted[0]?.scope ?? sorted[0]?.remaining ?? 0)
  const totalWork = whole(N)
  const ideal = Array.from({ length: N + 1 }, (_, b) => (totalWork > 0 ? S * (1 - whole(b) / totalWork) : b >= N ? 0 : S))

  const points: BurnPoint[] = [{ b: 0, date: isoOf(s0), remaining: S, completed: 0, scope: S, working: true }]
  const changes: BurnScopeChange[] = []
  let scope = S
  for (const d of sorted) {
    const k = dayNumber(d.date) - s0
    if (k < 0) continue
    const sc = d.scope ?? scope
    if (Math.abs(sc - scope) > 1e-9) changes.push({ b: k + 1, date: d.date, delta: sc - scope, scope: sc, note: d.note })
    scope = sc
    const p: BurnPoint = { b: k + 1, date: d.date, remaining: d.remaining, completed: sc - d.remaining, scope: sc, working: isWorking(k), note: d.note }
    if (points[points.length - 1].b === p.b) points[points.length - 1] = p
    else points.push(p)
  }

  const last = points[points.length - 1]
  const from = clock(last.b) - Math.max(1, window)
  const fitPts = points.filter((p) => (p.b === 0 || p.working) && clock(p.b) >= from - 1e-9)
  const velocity = fitPts.length >= 2 ? linearFit(fitPts.map((p) => clock(p.b)), fitPts.map((p) => p.completed)).slope : 0

  let forecast: BurndownForecast | null = null
  const projection: [number, number][] = []
  const finish = (at: number, workDaysLeft: number): BurndownForecast => {
    const k = Math.max(0, Math.ceil(at - 1e-9) - 1)
    return { at, date: isoOf(s0 + k), late: whole(k + 1) - whole(N), workDaysLeft }
  }
  if (last.remaining <= 1e-9) forecast = finish(last.b, 0)
  else if (velocity > 1e-9) {
    const need = last.remaining / velocity
    let acc = 0
    let at = NaN
    for (let b = last.b, guard = 0; guard < 3660; b++, guard++) {
      if (!isWorking(b)) continue
      if (acc + 1 >= need - 1e-9) {
        at = b + (need - acc)
        break
      }
      acc += 1
    }
    if (Number.isFinite(at)) {
      forecast = finish(at, need)
      const c0 = clock(last.b)
      const rem = (b: number) => Math.max(0, last.remaining - velocity * (clock(b) - c0))
      projection.push([last.b, last.remaining])
      for (let b = last.b + 1; b < at; b++) projection.push([b, rem(b)])
      projection.push([at, 0])
    }
  }
  return { start: s0, days: N, startScope: S, totalWork, ideal, points, changes, velocity, forecast, projection, isWorking, clock }
}

/** One row per calendar day of the sprint (and any snapshots after it), for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function burndownToRows(data: BurnDay[], options: BurndownOptions) {
  const m = burndownModel(data, options)
  const byB = new Map(m.points.filter((p) => p.b > 0).map((p) => [p.b, p]))
  const lastB = m.points[m.points.length - 1].b
  return Array.from({ length: Math.max(m.days, lastB) }, (_, k) => {
    const p = byB.get(k + 1)
    return {
      date: isoOf(m.start + k),
      workingDay: m.isWorking(k),
      ideal: k + 1 <= m.days ? Math.round(m.ideal[k + 1] * 100) / 100 : 0,
      remaining: p ? p.remaining : null,
      completed: p ? p.completed : null,
      scope: p ? p.scope : null,
      note: p?.note ?? '',
    }
  })
}

function Stat({ label, children, tone }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[10.5px] font-medium tracking-[0.04em] whitespace-nowrap text-fg-3 uppercase">{label}</span>
      <span className="num text-[15px] leading-tight font-semibold whitespace-nowrap text-fg" style={tone ? { color: tone } : undefined}>
        {children}
      </span>
    </span>
  )
}

function Key({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] whitespace-nowrap text-fg-2">
      {swatch}
      {children}
    </span>
  )
}

/**
 * Sprint or release burndown: remaining work at the end of each day against the
 * ideal line, which falls only on working days (weekends and holidays are shaded and
 * stay flat), with scope added or removed marked as annotated steps. A projection
 * from recent velocity (least squares over the last `window` working days) runs on
 * to the forecast completion date, set against the deadline. `mode="burnup"` draws
 * work completed rising towards a stepped total-scope line instead.
 *
 * Data: `data` end-of-day snapshots (`{ date, remaining, scope?, note? }`), `end` (the
 * deadline), optional `start`, `startScope`, `workdays`, `holidays`. Comfortable from a
 * one-week sprint to a ~6-month release (one band per calendar day).
 *
 * Interaction: hover or tap a day for its remaining, ideal, gap and scope; drag to scrub.
 * Focus the chart and use ←/→ to step through days, Home/End, Esc to clear.
 */
export function Burndown({
  data,
  start,
  end,
  startScope,
  workdays,
  holidays,
  window = 5,
  mode = 'burndown',
  unit = 'pts',
  height = 420,
  stats = true,
  legend = true,
  format: formatProp,
  locale,
  ariaLabel,
  className,
}: {
  data: BurnDay[]
  /** First day, `YYYY-MM-DD` (default: the first snapshot). */
  start?: string
  /** Last day (deadline), inclusive, `YYYY-MM-DD`. */
  end: string
  /** Committed scope at the start (default: the first snapshot's scope). */
  startScope?: number
  /** Working weekdays, 0 = Sunday (default Monday–Friday). */
  workdays?: number[]
  /** Extra non-working days, `YYYY-MM-DD`. */
  holidays?: string[]
  /** Working days the velocity fit looks back over. */
  window?: number
  /** Remaining work falling (`burndown`) or work completed rising to the scope (`burnup`). */
  mode?: 'burndown' | 'burnup'
  /** Work unit, e.g. `pts`, `h`, `issues`. */
  unit?: string
  /** Total height including the statistics strip and legend. */
  height?: number
  /** Strip with remaining, velocity and forecast above the plot. */
  stats?: boolean
  legend?: boolean
  /** Work amounts (default: whole numbers, one decimal when fractional). */
  format?: (v: number) => string
  /** BCP 47 locale for numbers and dates. */
  locale?: string
  /** Accessible name; defaults to a summary of the forecast. */
  ariaLabel?: string
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const [hover, setHover] = useState<number | null>(null)
  const [keyed, setKeyed] = useState(false)
  const stripRef = useRef<HTMLDivElement>(null)
  const tf = techFormat(locale)
  const fmtV = formatProp ?? ((v: number) => (Math.abs(v - Math.round(v)) < 1e-9 ? tf.int(Math.round(v)) : tf.fixed(v, 1)))
  const u = unit ? ` ${unit}` : ''
  const wdName = useMemo(() => new Intl.DateTimeFormat(locale ?? 'en-US', { weekday: 'short', timeZone: 'UTC' }), [locale])
  const wdNarrow = useMemo(() => new Intl.DateTimeFormat(locale ?? 'en-US', { weekday: 'narrow', timeZone: 'UTC' }), [locale])
  const up = mode === 'burnup'

  const m = useMemo(() => burndownModel(data, { start, end, startScope, workdays, holidays, window }), [data, start, end, startScope, workdays, holidays, window])
  const N = m.days
  const last = m.points[m.points.length - 1]
  const fc = m.forecast
  const B = Math.max(N, last.b, fc ? Math.min(Math.ceil(fc.at), N + Math.max(3, Math.ceil(N * 0.5))) : N)
  const dayOf = (k: number) => (m.start + k) * DAY_MS
  const date = (k: number) => tf.day(dayOf(k))
  const lastScope = last.scope
  const idealAt = (b: number) => (b >= N ? 0 : m.ideal[Math.max(0, b)])
  const val = (p: { remaining: number; scope: number }) => (up ? p.scope - p.remaining : p.remaining)
  const idealVal = (b: number) => (up ? m.startScope - idealAt(b) : idealAt(b))

  const STRIP = stats ? 50 : 0
  const LEG = legend ? 30 : 0
  const plotBox = Math.max(160, height - STRIP - LEG - (stats ? 12 : 0))
  const padL = 46
  const padR = 20
  const padT = 32
  const plotW = Math.max(10, W - padL - padR)
  const ppd = plotW / Math.max(1, B)
  const narrow = ppd >= 20
  const padB = narrow ? 40 : 28
  const plotH = Math.max(40, plotBox - padT - padB)
  const X = (b: number) => padL + (b / Math.max(1, B)) * plotW
  const yRaw = Math.max(m.startScope, ...m.points.map((p) => (up ? p.scope : p.remaining)), 1)
  const { max: yMax, ticks: yTicks } = niceMax(yRaw * 1.04, 4)
  const Y = (v: number) => padT + plotH * (1 - clamp(v, 0, yMax) / yMax)
  const y0 = padT + plotH

  const actual = m.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.b).toFixed(1)},${Y(val(p)).toFixed(1)}`).join('')
  const ideal = Array.from({ length: N + 1 }, (_, b) => `${b ? 'L' : 'M'}${X(b).toFixed(1)},${Y(idealVal(b)).toFixed(1)}`).join('')
  const proj = m.projection.map(([b, r], i) => `${i ? 'L' : 'M'}${X(b).toFixed(1)},${Y(up ? lastScope - r : r).toFixed(1)}`).join('')
  let scopePath = `M${X(0)},${Y(m.startScope)}`
  {
    let prev = m.startScope
    for (const p of m.points.slice(1)) {
      scopePath += `L${X(p.b)},${Y(prev)}L${X(p.b)},${Y(p.scope)}`
      prev = p.scope
    }
  }
  const area = m.points.length > 1 ? `${actual}L${X(last.b)},${y0}L${X(0)},${y0}Z` : ''

  /* Day labels: every working day when roomy, else week starts, never closer than 46px. */
  const labels: number[] = []
  {
    let lastX = -Infinity
    for (let k = 0; k < B; k++) {
      const want = ppd >= 46 ? m.isWorking(k) : k === 0 || weekday(m.start + k) === 1
      const cx = X(k + 0.5)
      if (want && cx - lastX >= 46) {
        labels.push(k)
        lastX = cx
      }
    }
  }

  const byB = new Map(m.points.map((p) => [p.b, p]))
  const changeAt = new Map(m.changes.map((c) => [c.b, c]))
  const projAt = (b: number) => {
    if (!fc || b <= last.b) return null
    if (b >= fc.at) return 0
    const c0 = m.clock(last.b)
    return Math.max(0, last.remaining - m.velocity * (m.clock(b) - c0))
  }

  const pick = (px: number) => {
    if (px < padL - 4 || px > padL + plotW + 4) return null
    return clamp(Math.floor(((px - padL) / plotW) * B), 0, B - 1)
  }

  const h = hover != null && hover < B ? hover : null
  const hb = h != null ? h + 1 : 0
  const hp = h != null ? byB.get(hb) : undefined
  const hProj = h != null && !hp ? projAt(hb) : null
  const hVal = hp ? val(hp) : hProj != null ? (up ? lastScope - hProj : hProj) : null
  const hIdeal = h != null ? idealVal(hb) : 0
  const hChange = h != null ? changeAt.get(hb) : undefined
  const behind = hp ? hp.remaining - idealAt(hb) : null

  const lateTone = !fc ? 'var(--red)' : fc.late > 0 ? 'var(--red)' : 'var(--green)'
  const lateText = !fc
    ? 'No progress to project'
    : fc.late > 0
      ? `${fc.late} working day${fc.late === 1 ? '' : 's'} late`
      : fc.late < 0
        ? `${-fc.late} working day${fc.late === -1 ? '' : 's'} early`
        : 'On the deadline'
  const label =
    ariaLabel ??
    `${up ? 'Burnup' : 'Burndown'} from ${date(0)} to ${date(N - 1)}: ${fmtV(last.remaining)}${u} remaining${fc ? `, forecast to finish ${date(dayNumber(fc.date) - m.start)} (${lateText.toLowerCase()})` : ''}`

  const deadlineX = X(N)
  const fcX = fc && fc.at <= B ? X(fc.at) : null
  const fcLabel = fc ? `Forecast ${date(dayNumber(fc.date) - m.start)}` : ''

  return (
    <div className={cn('relative flex min-w-0 flex-col', className)} style={{ height }}>
      {stats && (
        <div ref={stripRef} className="flex h-[50px] shrink-0 items-start gap-x-6 overflow-hidden border-b border-border pb-2.5">
          <Stat label={up ? 'Completed' : 'Remaining'}>
            {fmtV(up ? last.completed : last.remaining)}
            <span className="ml-1 text-[12px] font-medium text-fg-3">
              {up ? `of ${fmtV(lastScope)}` : unit}
            </span>
          </Stat>
          <Stat label="Velocity">
            {tf.fixed(Math.max(0, m.velocity), 1)}
            <span className="ml-1 text-[12px] font-medium text-fg-3">{unit ? `${unit}/day` : '/day'}</span>
          </Stat>
          <Stat label="Scope change">
            {m.changes.length ? `${lastScope - m.startScope >= 0 ? '+' : '−'}${fmtV(Math.abs(lastScope - m.startScope))}` : '—'}
          </Stat>
          <Stat label="Forecast">{fc ? date(dayNumber(fc.date) - m.start) : '—'}</Stat>
          <Stat label="Deadline" tone={lateTone}>
            <span className="text-[13px]">{lateText}</span>
          </Stat>
        </div>
      )}

      <div
        ref={ref}
        role="figure"
        aria-label={label}
        tabIndex={0}
        className={cn('relative w-full rounded-lg select-none', FOCUS_RING, stats && 'mt-3')}
        style={{ height: plotBox, touchAction: 'pan-y', cursor: 'crosshair' }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' && !e.buttons) return
          onMove(e)
          setKeyed(false)
          const r = e.currentTarget.getBoundingClientRect()
          const s = r.width / (e.currentTarget.offsetWidth || r.width) || 1
          setHover(pick((e.clientX - r.left) / s))
        }}
        onPointerDown={(e) => {
          onMove(e)
          setKeyed(false)
          const r = e.currentTarget.getBoundingClientRect()
          const s = r.width / (e.currentTarget.offsetWidth || r.width) || 1
          setHover(pick((e.clientX - r.left) / s))
        }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          const k = stepIndex(e.key, B, h, { wrap: false })
          if (k === undefined) return
          e.preventDefault()
          setKeyed(k != null)
          setHover(k)
          if (k != null) {
            const p = byB.get(k + 1)
            const pv = p ? val(p) : idealVal(k + 1)
            setPos([X(k + 1), Y(pv)])
          }
        }}
        onBlur={() => {
          setHover(null)
          setKeyed(false)
        }}
      >
        {W > 0 && (
          <svg width={W} height={plotBox} className="absolute inset-0 overflow-visible">
            <defs>
              <linearGradient id={`${uid}-fill`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--accent)" stopOpacity={0.2} />
                <stop offset="1" stopColor="var(--accent)" stopOpacity={0.02} />
              </linearGradient>
              <pattern id={`${uid}-hatch`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} y1={0} x2={0} y2={6} stroke="var(--border-strong)" strokeWidth={2} />
              </pattern>
              <clipPath id={`${uid}-clip`}>
                <rect x={padL} y={padT - 6} width={plotW + 1} height={plotH + 12} />
              </clipPath>
            </defs>

            {/* non-working days and the overrun past the deadline */}
            {Array.from({ length: B }, (_, k) => k)
              .filter((k) => !m.isWorking(k))
              .map((k) => {
                const holiday = weekday(m.start + k) !== 0 && weekday(m.start + k) !== 6
                return (
                  <g key={'nw' + k}>
                    <rect x={X(k)} y={padT} width={Math.max(0, X(k + 1) - X(k))} height={plotH} fill={mix('var(--fg)', 4)} />
                    {holiday && <rect x={X(k)} y={padT} width={Math.max(0, X(k + 1) - X(k))} height={plotH} fill={`url(#${uid}-hatch)`} opacity={0.6} />}
                  </g>
                )
              })}
            {B > N && <rect x={deadlineX} y={padT} width={Math.max(0, X(B) - deadlineX)} height={plotH} fill={mix('var(--red)', 5)} />}

            {/* grid */}
            {yTicks.map((t) => (
              <g key={'y' + t}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(Y(t)) + 0.5} y2={Math.round(Y(t)) + 0.5} stroke={t === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={t === 0 ? undefined : '2 4'} />
                <text x={padL - 8} y={Y(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {fmtV(t)}
                </text>
              </g>
            ))}
            <text x={padL - 8} y={padT - 14} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
              {unit || 'work'}
            </text>

            {/* hovered day */}
            {h != null && <rect x={X(h)} y={padT} width={Math.max(1, X(h + 1) - X(h))} height={plotH} fill={mix('var(--accent)', 8)} pointerEvents="none" />}

            {/* day axis */}
            {narrow &&
              Array.from({ length: B }, (_, k) => k).map((k) => (
                <text key={'wd' + k} x={X(k + 0.5)} y={y0 + 14} textAnchor="middle" className={cn('text-[10px]', m.isWorking(k) ? 'fill-fg-3' : 'fill-fg-4', h === k && 'fill-fg font-semibold')}>
                  {wdNarrow.format(new Date(dayOf(k)))}
                </text>
              ))}
            {labels.map((k) => (
              <text key={'d' + k} x={X(k + 0.5)} y={y0 + (narrow ? 30 : 16)} textAnchor="middle" className="num fill-fg-2 text-[11px]">
                {date(k)}
              </text>
            ))}

            <g clipPath={`url(#${uid}-clip)`}>
              {/* ideal */}
              <path d={ideal} fill="none" stroke="var(--fg-3)" strokeWidth={1.25} strokeDasharray="5 4" strokeLinejoin="round" />
              {/* scope (burnup) */}
              {up && (
                <>
                  <path d={scopePath} fill="none" stroke="var(--fg-2)" strokeWidth={1.75} strokeLinejoin="round" />
                  <path d={`M${X(last.b)},${Y(lastScope)}L${X(B)},${Y(lastScope)}`} fill="none" stroke="var(--fg-3)" strokeWidth={1.25} strokeDasharray="2 3" />
                </>
              )}
              {/* actual */}
              {!up && area && <path d={area} fill={`url(#${uid}-fill)`} className="anim-fade" />}
              {proj && <path d={proj} fill="none" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="5 4" strokeLinejoin="round" opacity={0.85} />}
              <path d={actual} fill="none" stroke="var(--accent)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" className="anim-fade" />
              {m.points.slice(1).map((p) =>
                ppd >= 14 ? <circle key={'p' + p.b} cx={X(p.b)} cy={Y(val(p))} r={2.4} fill="var(--surface)" stroke="var(--accent)" strokeWidth={1.5} /> : null,
              )}
            </g>

            {/* scope changes */}
            {m.changes.map((c) => {
              const p = byB.get(c.b)!
              const color = c.delta > 0 ? 'var(--amber)' : 'var(--teal)'
              const yA = up ? Y(c.scope - c.delta) : Y(p.remaining - c.delta)
              const yB = up ? Y(c.scope) : Y(p.remaining)
              const top = Math.min(yA, yB)
              const txt = `${c.delta > 0 ? '+' : '−'}${fmtV(Math.abs(c.delta))}`
              const right = X(c.b) < padL + plotW - 90
              return (
                <g key={'c' + c.b} pointerEvents="none">
                  <line x1={X(c.b)} x2={X(c.b)} y1={yA} y2={yB} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
                  <SvgChip x={X(c.b)} y={Math.max(padT - 2, top - 15)} text={txt} color={color} strong />
                  {c.note && ppd * 3 > 60 && (
                    <text
                      x={X(c.b) + (right ? 8 : -8)}
                      y={Math.max(padT - 2, top - 15) + 3.6}
                      dx={right ? txt.length * 3 + 6 : -(txt.length * 3 + 6)}
                      textAnchor={right ? 'start' : 'end'}
                      paintOrder="stroke"
                      stroke="var(--surface)"
                      strokeWidth={3}
                      className="fill-fg-3 text-[10.5px]"
                    >
                      {c.note.length > 26 ? c.note.slice(0, 25) + '…' : c.note}
                    </text>
                  )}
                </g>
              )
            })}

            {/* deadline */}
            <g pointerEvents="none">
              <line x1={deadlineX} x2={deadlineX} y1={padT - 8} y2={y0} stroke="var(--fg-2)" strokeWidth={1.25} />
              <SvgChip x={clamp(deadlineX, padL + 40, padL + plotW - 40)} y={padT - 18} text={`Deadline ${date(N - 1)}`} color="var(--fg)" solid />
            </g>

            {/* forecast */}
            {fc && fcX != null && (
              <g pointerEvents="none">
                {Math.abs(fcX - deadlineX) > 1 && <line x1={fcX} x2={fcX} y1={padT} y2={y0} stroke={lateTone} strokeWidth={1.25} strokeDasharray="3 3" />}
                <circle cx={fcX} cy={Y(up ? lastScope : 0)} r={4} fill="var(--surface)" stroke={lateTone} strokeWidth={2} />
                <text
                  x={fcX + (fcX > padL + plotW - 120 ? -9 : 9)}
                  y={up ? Y(lastScope) + 18 : y0 - 10}
                  textAnchor={fcX > padL + plotW - 120 ? 'end' : 'start'}
                  paintOrder="stroke"
                  stroke="var(--surface)"
                  strokeWidth={3.5}
                  className="num text-[11px] font-semibold"
                  fill={lateTone}
                >
                  {fcLabel}
                </text>
              </g>
            )}
            {fc && fcX == null && (
              <text x={padL + plotW - 4} y={up ? Y(lastScope) + 18 : y0 - 10} textAnchor="end" paintOrder="stroke" stroke="var(--surface)" strokeWidth={3.5} className="num text-[11px] font-semibold" fill={lateTone}>
                {fcLabel} →
              </text>
            )}

            {/* today: the last snapshot */}
            {m.points.length > 1 && (
              <g pointerEvents="none">
                <circle cx={X(last.b)} cy={Y(val(last))} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
              </g>
            )}

            {/* crosshair */}
            {h != null && (
              <g pointerEvents="none">
                <line x1={X(hb)} x2={X(hb)} y1={padT} y2={y0} stroke="var(--fg-3)" strokeDasharray="3 3" />
                {hVal != null && <circle cx={X(hb)} cy={Y(hVal)} r={4} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2} />}
                <circle cx={X(hb)} cy={Y(hIdeal)} r={3} fill="var(--surface)" stroke="var(--fg-3)" strokeWidth={1.5} />
                {keyed && <rect x={X(h) + 1} y={padT + 1} width={Math.max(2, X(h + 1) - X(h) - 2)} height={plotH - 2} rx={3} fill="none" stroke="var(--accent)" strokeWidth={2} data-focus-ring="" />}
              </g>
            )}
          </svg>
        )}

        {h != null && W > 0 && (
          <Tip x={keyed ? X(hb) : pos[0]} y={keyed ? (hVal != null ? Y(hVal) : padT + 20) : pos[1]} width={W} height={plotBox} w={220} h={190}>
            <TipTitle sub={m.isWorking(h) ? (h < N ? `Day ${m.clock(h + 1)} of ${m.totalWork} · end of day` : 'After the deadline') : 'Non-working day · ideal stays flat'}>
              {wdName.format(new Date(dayOf(h)))} {date(h)}
            </TipTitle>
            {hp ? (
              <>
                <TipRow label={up ? 'Completed' : 'Remaining'} value={`${fmtV(val(hp))}${u}`} color="var(--accent)" strong />
                {up && <TipRow label="Scope" value={`${fmtV(hp.scope)}${u}`} color="var(--fg-2)" />}
                {!up && <TipRow label="Completed" value={`${fmtV(hp.completed)} of ${fmtV(hp.scope)}`} />}
              </>
            ) : hProj != null ? (
              <TipRow label={up ? 'Projected done' : 'Projected left'} value={`${fmtV(up ? lastScope - hProj : hProj)}${u}`} color="var(--accent)" />
            ) : (
              <TipRow label={up ? 'Completed' : 'Remaining'} value="No snapshot" />
            )}
            {hb <= N && <TipRow label="Ideal" value={`${fmtV(Math.round(hIdeal * 10) / 10)}${u}`} color="var(--fg-3)" />}
            {behind != null && hb <= N && (
              <TipRow
                label="Against ideal"
                value={
                  <span style={{ color: behind > 0.05 ? 'var(--red)' : 'var(--green)' }}>
                    {Math.abs(behind) < 0.05 ? 'On track' : `${fmtV(Math.round(Math.abs(behind) * 10) / 10)} ${behind > 0 ? 'behind' : 'ahead'}`}
                  </span>
                }
              />
            )}
            {hChange && (
              <>
                <TipRule />
                <div className="text-[11.5px] leading-[1.5]">
                  <span className="num font-semibold" style={{ color: hChange.delta > 0 ? 'var(--amber)' : 'var(--teal)' }}>
                    Scope {hChange.delta > 0 ? '+' : '−'}
                    {fmtV(Math.abs(hChange.delta))}
                  </span>
                  {hChange.note && <span className="text-fg-2"> · {hChange.note}</span>}
                </div>
              </>
            )}
            {!hChange && hp?.note && (
              <>
                <TipRule />
                <div className="text-[11.5px] leading-[1.5] text-fg-2">{hp.note}</div>
              </>
            )}
          </Tip>
        )}
      </div>

      {legend && W > 0 && (
        <div className="mt-auto flex h-[30px] shrink-0 flex-wrap items-end gap-x-5 gap-y-1 overflow-hidden">
          <Key swatch={<span className="h-[2.5px] w-4 rounded-full bg-accent" />}>{up ? 'Completed' : 'Remaining'}</Key>
          {up && <Key swatch={<span className="h-[2px] w-4 rounded-full bg-fg-2" />}>Total scope</Key>}
          <Key swatch={<span className="w-4 border-t-[1.5px] border-dashed border-fg-3" />}>Ideal</Key>
          <Key swatch={<span className="w-4 border-t-[1.5px] border-dashed border-accent" />}>Projected ({window}-day velocity)</Key>
          {m.changes.length > 0 && <Key swatch={<span className="h-3 w-[3px] rounded-full bg-amber" />}>Scope added</Key>}
          {m.changes.some((c) => c.delta < 0) && <Key swatch={<span className="h-3 w-[3px] rounded-full bg-teal" />}>Removed</Key>}
          <Key swatch={<span className="h-3 w-3 rounded-[2px] border border-border" style={{ background: mix('var(--fg)', 6) }} />}>Non-working</Key>
        </div>
      )}
      {stats && W > 0 && <ExportMirror target={stripRef} />}
      {legend && W > 0 && <LegendMirror up={up} window={window} added={m.changes.length > 0} removed={m.changes.some((c) => c.delta < 0)} width={W} />}

      {keyed && h != null && (
        <div className="sr-only" aria-live="polite">
          {`${date(h)}: ${hp ? `${fmtV(val(hp))}${u} ${up ? 'completed' : 'remaining'}` : hProj != null ? `projected ${fmtV(up ? lastScope - hProj : hProj)}${u}` : 'no snapshot'}${hb <= N ? `, ideal ${fmtV(Math.round(hIdeal * 10) / 10)}` : ''}${m.isWorking(h) ? '' : ', non-working day'}`}
        </div>
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'date', label: 'Date', format: (v) => tf.day(dayNumber(v as string) * DAY_MS) },
          { key: 'workingDay', label: 'Working day', format: (v) => (v ? 'Yes' : 'No') },
          { key: 'ideal', label: 'Ideal remaining', format: (v) => fmtV(v as number) },
          { key: 'remaining', label: 'Remaining', format: (v) => (v == null ? '' : fmtV(v as number)) },
          { key: 'completed', label: 'Completed', format: (v) => (v == null ? '' : fmtV(v as number)) },
          { key: 'scope', label: 'Scope', format: (v) => (v == null ? '' : fmtV(v as number)) },
          { key: 'note', label: 'Note' },
        ]}
        rows={burndownToRows(data, { start, end, startScope, workdays, holidays, window })}
      />
    </div>
  )
}

/* The HTML legend uses border-dashed swatches that ExportMirror draws as solid bars; this twin keeps the dashes in exports. */
function LegendMirror({ up, window, added, removed, width }: { up: boolean; window: number; added: boolean; removed: boolean; width: number }) {
  const items: { label: string; color: string; dash?: boolean; bar?: boolean }[] = [
    { label: up ? 'Completed' : 'Remaining', color: 'var(--accent)' },
    ...(up ? [{ label: 'Total scope', color: 'var(--fg-2)' }] : []),
    { label: 'Ideal', color: 'var(--fg-3)', dash: true },
    { label: `Projected (${window}-day velocity)`, color: 'var(--accent)', dash: true },
    ...(added ? [{ label: 'Scope added', color: 'var(--amber)', bar: true }] : []),
    ...(removed ? [{ label: 'Removed', color: 'var(--teal)', bar: true }] : []),
    { label: 'Non-working', color: mix('var(--fg)', 10), bar: true },
  ]
  let x = 0
  return (
    <svg width={width} height={20} aria-hidden className="pointer-events-none invisible absolute inset-x-0 bottom-0">
      {items.map((it) => {
        const x0 = x
        x += 22 + it.label.length * 6.4 + 20
        return (
          <g key={it.label}>
            {it.bar ? (
              <rect x={x0 + 4} y={4} width={it.label === 'Non-working' ? 12 : 3} height={12} rx={1.5} fill={it.color} />
            ) : (
              <line x1={x0} x2={x0 + 16} y1={10} y2={10} stroke={it.color} strokeWidth={2} strokeDasharray={it.dash ? '4 3' : undefined} />
            )}
            <text x={x0 + 22} y={14} fill="var(--fg-2)" style={{ fontSize: 11.5 }}>
              {it.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
