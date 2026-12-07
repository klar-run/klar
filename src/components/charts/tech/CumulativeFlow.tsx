import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend } from '../bi/Readout'
import { SvgChip } from '../science/parts'
import { ExportMirror, Tip, TipRow, TipRule, TipTitle } from './ui'
import { clamp, FOCUS_RING, mix, stepIndex, techFormat, usePointer } from './util'
import { DAY_MS, dayNumber, niceMax, weekday } from './tech-b-util'

/** A workflow state, in board order (first: backlog, last: done). */
export interface FlowState {
  id: string
  label: string
  color?: string
}

/** Items in each state at the end of a day, in the order of `states`. */
export interface FlowDay {
  /** `YYYY-MM-DD` */
  date: string
  counts: number[]
}

export interface FlowCurves {
  /** Cumulative arrivals at the commitment point: items in `from` or any later state. */
  arrivals: number[]
  /** Cumulative departures: items in `done` or any later state. */
  departures: number[]
  /** Work in progress: arrivals − departures. */
  wip: number[]
}

/** Arrival and departure curves of a cumulative flow diagram (states `fromIdx` and `doneIdx` are indices into the board order). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function flowCurves(data: FlowDay[], fromIdx: number, doneIdx: number): FlowCurves {
  const sumFrom = (c: number[], k: number) => c.reduce((a, v, j) => a + (j >= k && Number.isFinite(v) ? v : 0), 0)
  const arrivals = data.map((d) => sumFrom(d.counts, fromIdx))
  const departures = data.map((d) => sumFrom(d.counts, doneIdx))
  return { arrivals, departures, wip: arrivals.map((a, i) => a - departures[i]) }
}

/**
 * Horizontal distance on a CFD at index `i`: how long before `t[i]` the arrivals curve
 * reached today's departures, interpolating linearly between days. That is roughly
 * the time the items finishing now spent in the system. `null` when the arrivals
 * already stood at that level on the first day (the entry happened before the data).
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function flowLag(arrivals: number[], departures: number[], i: number, t: number[] = arrivals.map((_, k) => k)): number | null {
  if (i < 0 || i >= departures.length || !arrivals.length) return null
  const target = departures[i]
  if (arrivals[0] >= target) return null
  for (let j = 1; j <= i && j < arrivals.length; j++) {
    if (arrivals[j] >= target) {
      const a0 = arrivals[j - 1]
      const a1 = arrivals[j]
      const x = t[j - 1] + (a1 > a0 ? (target - a0) / (a1 - a0) : 1) * (t[j] - t[j - 1])
      return t[i] - x
    }
  }
  return null
}

export interface LittlesLaw {
  /** Mean work in progress over the window. */
  avgWip: number
  /** Departures per day. */
  throughput: number
  /** Arrivals per day. */
  arrivalRate: number
  /** Average time in the system by Little's law, avgWip / throughput (days); null with no throughput. */
  cycleTime: number | null
}

/** Little's law over indices `from..to` (inclusive) of the curves; `t` gives each index's day. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function littlesLaw(c: FlowCurves, t: number[], from = 0, to = c.wip.length - 1): LittlesLaw {
  const n = c.wip.length
  if (!n) return { avgWip: 0, throughput: 0, arrivalRate: 0, cycleTime: null }
  const a = clamp(Math.min(from, to), 0, n - 1)
  const b = clamp(Math.max(from, to), 0, n - 1)
  let s = 0
  for (let i = a; i <= b; i++) s += c.wip[i]
  const avgWip = s / (b - a + 1)
  const span = t[b] - t[a]
  const throughput = span > 0 ? (c.departures[b] - c.departures[a]) / span : 0
  const arrivalRate = span > 0 ? (c.arrivals[b] - c.arrivals[a]) / span : 0
  return { avgWip, throughput, arrivalRate, cycleTime: throughput > 1e-12 ? avgWip / throughput : null }
}

/** Default state colours: a neutral backlog, categorical active states, green done. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function flowColors(n: number): string[] {
  const mid = ['var(--accent)', 'var(--violet)', 'var(--amber)', 'var(--pink)', 'var(--sky)', 'var(--orange)', 'var(--lime)']
  return Array.from({ length: n }, (_, i) => (i === 0 && n > 2 ? mix('var(--fg)', 30, 'var(--surface)') : i === n - 1 && n > 1 ? 'var(--green)' : mid[(i - (n > 2 ? 1 : 0)) % mid.length]))
}

/** One row per day: each state's count, then WIP, arrivals and departures, for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function cumulativeFlowToRows(states: FlowState[], data: FlowDay[], from?: string, done?: string) {
  const { fromIdx, doneIdx } = commitIdx(states, from, done)
  const c = flowCurves(data, fromIdx, doneIdx)
  return data.map((d, i) => {
    const row: Record<string, string | number> = { date: d.date }
    states.forEach((s, j) => (row[s.label] = d.counts[j] ?? 0))
    row.wip = c.wip[i]
    row.arrivals = c.arrivals[i]
    row.departures = c.departures[i]
    return row
  })
}

function commitIdx(states: FlowState[], from?: string, done?: string) {
  const n = states.length
  const f = from != null ? states.findIndex((s) => s.id === from) : -1
  const d = done != null ? states.findIndex((s) => s.id === done) : -1
  const doneIdx = d >= 0 ? d : Math.max(0, n - 1)
  const fromIdx = Math.min(doneIdx, f >= 0 ? f : n > 2 ? 1 : 0)
  return { fromIdx, doneIdx }
}

function Stat({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[10.5px] font-medium tracking-[0.04em] whitespace-nowrap text-fg-3 uppercase">{label}</span>
      <span className="num text-[15px] leading-tight font-semibold whitespace-nowrap text-fg">
        {children}
        {sub && <span className="ml-1 text-[12px] font-medium text-fg-3">{sub}</span>}
      </span>
    </span>
  )
}

/**
 * Cumulative flow diagram: stacked areas of how many items sit in each workflow
 * state day by day (done at the bottom, backlog on top). The band between the
 * arrivals curve (top of the first committed state) and the departures curve (top of
 * done) is work in progress; its vertical height is WIP and its horizontal width is
 * roughly the time in the system. A strip reports average WIP, throughput and the
 * average cycle time by Little's law (WIP ÷ throughput).
 *
 * Data: `states` in board order and `data` (`{ date, counts }`, counts per state at the
 * end of each day). `from` sets the commitment point (default: the second state),
 * `done` the finished state (default: the last). Comfortable to ~10 states and ~2 years of days.
 *
 * Interaction: hover or tap a day for every state's count, WIP and the horizontal
 * lead-time measure, drawn on the chart; drag to scrub. Legend items toggle states.
 * Focus the chart and use ←/→ to step days, Home/End, Esc to clear.
 */
export function CumulativeFlow({
  states,
  data,
  from,
  done,
  window,
  height = 440,
  stats = true,
  legend = true,
  unit = 'items',
  locale,
  ariaLabel,
  className,
}: {
  states: FlowState[]
  data: FlowDay[]
  /** Id of the state where work counts as started (commitment point). */
  from?: string
  /** Id of the finished state. */
  done?: string
  /** Days at the end of the data the Little's-law strip averages over (default: all). */
  window?: number
  /** Total height including the strip and legend. */
  height?: number
  stats?: boolean
  legend?: boolean
  /** What is counted, e.g. `items`, `tickets`. */
  unit?: string
  /** BCP 47 locale for numbers and dates. */
  locale?: string
  /** Accessible name; defaults to a summary of WIP and cycle time. */
  ariaLabel?: string
  className?: string
}) {
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const [hover, setHover] = useState<number | null>(null)
  const [keyed, setKeyed] = useState(false)
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [focusState, setFocusState] = useState<string | null>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const tf = techFormat(locale)
  const wdName = useMemo(() => new Intl.DateTimeFormat(locale ?? 'en-US', { weekday: 'short', timeZone: 'UTC' }), [locale])
  const n = data.length
  const S = states.length
  const colors = flowColors(S)
  const colorOf = (j: number) => states[j].color ?? colors[j]

  const model = useMemo(() => {
    const sorted = [...data].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    const t = sorted.map((d) => dayNumber(d.date))
    const { fromIdx, doneIdx } = commitIdx(states, from, done)
    const c = flowCurves(sorted, fromIdx, doneIdx)
    const a = window ? Math.max(0, sorted.length - 1 - window) : 0
    const law = littlesLaw(c, t, a, sorted.length - 1)
    return { sorted, t, fromIdx, doneIdx, c, law, winFrom: a }
  }, [data, states, from, done, window])
  const { sorted, t, fromIdx, doneIdx, c, law } = model

  const STRIP = stats ? 50 : 0
  const LEG = legend ? 30 : 0
  const plotBox = Math.max(160, height - STRIP - LEG - (stats ? 12 : 0))
  const padL = 44
  const padR = 18
  const padT = 14
  const padB = 28
  const plotW = Math.max(10, W - padL - padR)
  const plotH = Math.max(40, plotBox - padT - padB)
  const t0 = t[0] ?? 0
  const t1 = t[n - 1] ?? 1
  const span = Math.max(1, t1 - t0)
  const X = (d: number) => padL + ((d - t0) / span) * plotW
  const visible = states.map((s) => !hidden.has(s.id))
  const totals = sorted.map((d) => d.counts.reduce((a, v, j) => a + (visible[j] && Number.isFinite(v) ? Math.max(0, v) : 0), 0))
  const { max: yMax, ticks: yTicks } = niceMax(Math.max(1, ...totals) * 1.02, 4)
  const Y = (v: number) => padT + plotH * (1 - clamp(v, 0, yMax) / yMax)
  const y0 = padT + plotH

  /* Stack from the last state (bottom) up to the first. tops[j][i] is the top of band j at day i. */
  const stack = useMemo(() => {
    const tops: number[][] = states.map(() => [])
    const bots: number[][] = states.map(() => [])
    sorted.forEach((d, i) => {
      let acc = 0
      for (let j = states.length - 1; j >= 0; j--) {
        bots[j][i] = acc
        if (!hidden.has(states[j].id)) acc += Math.max(0, Number.isFinite(d.counts[j]) ? d.counts[j] : 0)
        tops[j][i] = acc
      }
    })
    return { tops, bots }
  }, [sorted, states, hidden])

  const line = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${X(t[i]).toFixed(1)},${Y(v).toFixed(1)}`).join('')
  const band = (j: number) => {
    if (!n) return ''
    const top = line(stack.tops[j])
    const back = stack.bots[j]
      .map((v, i) => [X(t[i]), Y(v)] as const)
      .reverse()
      .map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`)
      .join('')
    return `${top}${back}Z`
  }

  const weekTicks: number[] = []
  {
    let lastX = -Infinity
    const spacing = 58
    for (let i = 0; i < n; i++) {
      const isMon = weekday(t[i]) === 1
      const x = X(t[i])
      if ((i === 0 || isMon) && x - lastX >= spacing && x <= padL + plotW - 20) {
        weekTicks.push(i)
        lastX = x
      }
    }
  }

  const h = hover != null && hover < n ? hover : null
  const lag = h != null ? flowLag(c.arrivals, c.departures, h, t) : null
  // Lag is drawn only when the arrivals and departures curves are the visible band edges.
  const drawable = visible.every((v, j) => v || j < fromIdx)
  const pick = (px: number) => {
    if (!n || px < padL - 6 || px > padL + plotW + 6) return null
    const d = t0 + ((px - padL) / plotW) * span
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(t[i] - d) < Math.abs(t[best] - d)) best = i
    return best
  }
  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    onMove(e)
    setKeyed(false)
    const r = e.currentTarget.getBoundingClientRect()
    const s = r.width / (e.currentTarget.offsetWidth || r.width) || 1
    setHover(pick((e.clientX - r.left) / s))
  }

  const fmtN = (v: number) => tf.int(Math.round(v))
  const fmt1 = (v: number) => tf.fixed(v, 1)
  const date = (d: number) => tf.day(d * DAY_MS)
  const lastI = n - 1
  const label =
    ariaLabel ??
    (n
      ? `Cumulative flow of ${S} states over ${n} days; average WIP ${fmt1(law.avgWip)} ${unit}, throughput ${fmt1(law.throughput * 7)} a week${law.cycleTime != null ? `, cycle time about ${fmt1(law.cycleTime)} days` : ''}`
      : 'Cumulative flow diagram with no data')

  const toggle = (id: string) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (next.size < S - 1) next.add(id)
      return next
    })

  return (
    <div className={cn('relative flex min-w-0 flex-col', className)} style={{ height }}>
      {stats && (
        <div ref={stripRef} className="mb-3 flex h-[50px] shrink-0 items-start gap-x-6 overflow-hidden border-b border-border pb-2.5">
          <Stat label="Avg WIP" sub={unit}>
            {fmt1(law.avgWip)}
          </Stat>
          <Stat label="Throughput" sub="/ week">
            {fmt1(law.throughput * 7)}
          </Stat>
          <Stat label="Cycle time ≈" sub="days">
            {law.cycleTime != null ? fmt1(law.cycleTime) : '—'}
          </Stat>
          <Stat label="Arrivals" sub="/ week">
            {fmt1(law.arrivalRate * 7)}
          </Stat>
          <Stat label="WIP now">{n ? fmtN(c.wip[lastI]) : '—'}</Stat>
          <span className="ml-auto hidden self-center text-right text-[11px] leading-snug text-fg-3 sm:block">
            Little’s law · WIP ÷ throughput
            <br />
            {n ? `${date(t[model.winFrom])} – ${date(t[lastI])}` : ''}
          </span>
        </div>
      )}

      <div
        ref={ref}
        role="figure"
        aria-label={label}
        tabIndex={0}
        className={cn('relative w-full rounded-lg select-none', FOCUS_RING)}
        style={{ height: plotBox, touchAction: 'pan-y', cursor: 'crosshair' }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons ? fromPointer(e) : undefined)}
        onPointerDown={fromPointer}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          const k = stepIndex(e.key, n, h, { wrap: false })
          if (k === undefined) return
          e.preventDefault()
          setKeyed(k != null)
          setHover(k)
          if (k != null) setPos([X(t[k]), Y(totals[k]) + 10])
        }}
        onBlur={() => {
          setHover(null)
          setKeyed(false)
        }}
      >
        {W > 0 && (
          <svg width={W} height={plotBox} className="absolute inset-0 overflow-visible">
            {yTicks.map((v) => (
              <g key={'y' + v}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(Y(v)) + 0.5} y2={Math.round(Y(v)) + 0.5} stroke={v === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={v === 0 ? undefined : '2 4'} />
                <text x={padL - 8} y={Y(v) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {fmtN(v)}
                </text>
              </g>
            ))}

            {/* bands */}
            <g className="anim-fade">
              {states.map((s, j) =>
                visible[j] && n > 0 ? (
                  <g key={s.id} style={{ opacity: focusState && focusState !== s.id ? 0.3 : 1, transition: 'opacity .18s' }}>
                    <path d={band(j)} fill={mix(colorOf(j), j === 0 && !s.color && S > 2 ? 100 : 62, 'var(--surface)')} />
                    <path d={line(stack.tops[j])} fill="none" stroke={colorOf(j)} strokeWidth={j === fromIdx || j === doneIdx ? 1.6 : 1} strokeLinejoin="round" />
                  </g>
                ) : null,
              )}
            </g>

            {/* week ticks */}
            {weekTicks.map((i) => (
              <g key={'w' + i}>
                <line x1={X(t[i])} x2={X(t[i])} y1={y0} y2={y0 + 4} stroke="var(--fg-4)" />
                <text x={X(t[i])} y={y0 + 17} textAnchor={i === 0 ? 'start' : 'middle'} className="num fill-fg-3 text-[11px]">
                  {date(t[i])}
                </text>
              </g>
            ))}

            {/* hovered day */}
            {h != null && (
              <g pointerEvents="none">
                <line x1={X(t[h])} x2={X(t[h])} y1={padT} y2={y0} stroke="var(--fg)" strokeOpacity={0.55} strokeDasharray="3 3" />
                {states.map((s, j) => (visible[j] ? <circle key={s.id} cx={X(t[h])} cy={Y(stack.tops[j][h])} r={2.6} fill="var(--surface)" stroke={colorOf(j)} strokeWidth={1.5} /> : null))}
                {drawable && c.wip[h] > 0 && (
                  <g>
                    <line x1={X(t[h]) + 6} x2={X(t[h]) + 6} y1={Y(c.arrivals[h])} y2={Y(c.departures[h])} stroke="var(--fg)" strokeWidth={1.5} />
                    <line x1={X(t[h]) + 3} x2={X(t[h]) + 9} y1={Y(c.arrivals[h])} y2={Y(c.arrivals[h])} stroke="var(--fg)" strokeWidth={1.5} />
                    <line x1={X(t[h]) + 3} x2={X(t[h]) + 9} y1={Y(c.departures[h])} y2={Y(c.departures[h])} stroke="var(--fg)" strokeWidth={1.5} />
                    {Math.abs(Y(c.arrivals[h]) - Y(c.departures[h])) > 22 && (
                      <SvgChip
                        x={X(t[h]) + (X(t[h]) > padL + plotW - 80 ? -12 : 12)}
                        y={(Y(c.arrivals[h]) + Y(c.departures[h])) / 2}
                        anchor={X(t[h]) > padL + plotW - 80 ? 'end' : 'start'}
                        text={`WIP ${fmtN(c.wip[h])}`}
                        color="var(--fg)"
                      />
                    )}
                  </g>
                )}
                {drawable && lag != null && lag > 0 && (
                  <g>
                    <line x1={X(t[h] - lag)} x2={X(t[h])} y1={Y(c.departures[h])} y2={Y(c.departures[h])} stroke="var(--fg)" strokeWidth={1.5} />
                    <circle cx={X(t[h] - lag)} cy={Y(c.departures[h])} r={3} fill="var(--fg)" />
                    {X(t[h]) - X(t[h] - lag) > 64 && (
                      <SvgChip x={(X(t[h] - lag) + X(t[h])) / 2} y={Y(c.departures[h]) - 13} text={`≈ ${fmt1(lag)} d`} color="var(--fg)" solid strong />
                    )}
                  </g>
                )}
                {keyed && <circle cx={X(t[h])} cy={Y(totals[h])} r={6} fill="none" stroke="var(--accent)" strokeWidth={2} data-focus-ring="" />}
              </g>
            )}
          </svg>
        )}

        {h != null && W > 0 && (
          <Tip x={keyed ? X(t[h]) : pos[0]} y={keyed ? padT + 10 : pos[1]} width={W} height={plotBox} w={220} h={260}>
            <TipTitle sub={`Day ${t[h] - t0 + 1} of ${span + 1}`}>
              {wdName.format(new Date(t[h] * DAY_MS))} {date(t[h])}
            </TipTitle>
            {states.map((s, j) => (
              <div key={s.id} className={cn(!visible[j] && 'opacity-40')}>
                <TipRow label={s.label} value={fmtN(sorted[h].counts[j] ?? 0)} color={colorOf(j)} strong={j === doneIdx} />
              </div>
            ))}
            <TipRule />
            <TipRow label="WIP" value={fmtN(c.wip[h])} strong />
            <TipRow label="Arrived · departed" value={`${fmtN(c.arrivals[h])} · ${fmtN(c.departures[h])}`} />
            <TipRow label="Time in system ≈" value={lag != null ? `${fmt1(lag)} days` : '—'} />
          </Tip>
        )}
      </div>

      {legend && W > 0 && (
        <div className="relative mt-auto flex h-[30px] shrink-0 flex-wrap items-end gap-x-4 gap-y-1 overflow-hidden" onPointerLeave={() => setFocusState(null)}>
          {states.map((s, j) => {
            const off = hidden.has(s.id)
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={!off}
                onClick={() => toggle(s.id)}
                onPointerEnter={() => setFocusState(off ? null : s.id)}
                onFocus={() => setFocusState(off ? null : s.id)}
                onBlur={() => setFocusState(null)}
                className={cn('inline-flex items-center gap-1.5 rounded-md text-[11.5px] whitespace-nowrap text-fg-2 transition-opacity', off && 'opacity-40', focusState && focusState !== s.id && 'opacity-50')}
              >
                <span className="size-2.5 rounded-[3px]" style={{ background: colorOf(j) }} />
                <span className={off ? 'line-through' : undefined}>{s.label}</span>
                {j === fromIdx && <span className="text-[10.5px] text-fg-4">start</span>}
              </button>
            )
          })}
          <span className="ml-auto text-[11px] text-fg-3">Vertical gap = WIP · horizontal gap ≈ time in system</span>
          <ExportLegend width={W} height={20} items={states.filter((s) => !hidden.has(s.id)).map((s) => ({ label: s.label, color: colorOf(states.indexOf(s)), mark: 'bar' as const }))} />
        </div>
      )}
      {stats && W > 0 && <ExportMirror target={stripRef} />}

      {keyed && h != null && (
        <div className="sr-only" aria-live="polite">
          {`${date(t[h])}: ${states.map((s, j) => `${s.label} ${fmtN(sorted[h].counts[j] ?? 0)}`).join(', ')}; WIP ${fmtN(c.wip[h])}${lag != null ? `, time in system about ${fmt1(lag)} days` : ''}`}
        </div>
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'date', label: 'Date', format: (v) => tf.day(dayNumber(v as string) * DAY_MS) },
          ...states.map((s) => ({ key: s.label, label: s.label, format: (v: unknown) => fmtN(v as number) })),
          { key: 'wip', label: 'WIP', format: (v) => fmtN(v as number) },
          { key: 'arrivals', label: 'Arrived (cumulative)', format: (v) => fmtN(v as number) },
          { key: 'departures', label: 'Departed (cumulative)', format: (v) => fmtN(v as number) },
        ]}
        rows={cumulativeFlowToRows(states, sorted, from, done)}
      />
    </div>
  )
}
