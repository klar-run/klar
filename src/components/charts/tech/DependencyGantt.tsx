import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { Tip, TipRow, TipRule, TipTitle } from './ui'
import { CATEGORICAL, fitText, FOCUS_RING, mix, stepIndex, techFormat, usePointer } from './util'

export interface GanttTask {
  id: string
  name: string
  /** Workstream id; tasks are grouped and coloured by it. */
  stream: string
  /** First day, `YYYY-MM-DD`. */
  start: string
  /** Last day (inclusive), `YYYY-MM-DD`. Ignored for milestones. */
  end?: string
  /** 0..1 */
  progress?: number
  /** Ids of tasks that must finish before this one starts (finish → start). */
  deps?: string[]
  milestone?: boolean
  owner?: string
}

export interface GanttStream {
  id: string
  label: string
  color?: string
}

/** A stretch of non-working days, e.g. a change freeze or holidays. */
export interface GanttBlackout {
  start: string
  end: string
  label?: string
}

const DAY = 86400000
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const toDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / DAY)
}
const dateOf = (n: number) => new Date(n * DAY)
const dow = (n: number) => dateOf(n).getUTCDay()
const short = (n: number) => `${MON[dateOf(n).getUTCMonth()]} ${dateOf(n).getUTCDate()}`

/** Rounded orthogonal polyline. */
function elbow(pts: [number, number][], r = 4) {
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const [x2, y2] = pts[i + 1]
    const l1 = Math.hypot(x1 - x0, y1 - y0)
    const l2 = Math.hypot(x2 - x1, y2 - y1)
    const rr = Math.min(r, l1 / 2, l2 / 2)
    const ax = x1 - ((x1 - x0) / (l1 || 1)) * rr
    const ay = y1 - ((y1 - y0) / (l1 || 1)) * rr
    const bx = x1 + ((x2 - x1) / (l2 || 1)) * rr
    const by = y1 + ((y2 - y1) / (l2 || 1)) * rr
    d += `L${ax},${ay}Q${x1},${y1} ${bx},${by}`
  }
  const last = pts[pts.length - 1]
  return d + `L${last[0]},${last[1]}`
}

/** One row per task (dates, stream, progress, dependencies) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function dependencyGanttToRows(tasks: GanttTask[], streams?: GanttStream[]) {
  return tasks.map((t) => ({
    task: t.name,
    stream: streams?.find((s) => s.id === t.stream)?.label ?? t.stream,
    start: t.start,
    end: t.milestone ? t.start : (t.end ?? t.start),
    milestone: !!t.milestone,
    progress: t.progress ?? 0,
    dependsOn: (t.deps ?? []).map((d) => tasks.find((q) => q.id === d)?.name ?? d).join('; '),
    owner: t.owner ?? '',
  }))
}

/**
 * Project plan as a Gantt chart: tasks grouped by workstream, finish→start
 * dependency arrows routed with elbows, the critical path computed (backward
 * pass over working days) and highlighted, milestone diamonds, a today line,
 * per-task progress and weekend / blackout shading. Hover a task for its dates,
 * slack and dependencies.
 *
 * Data: `tasks` ({ id, name, stream, start, end, progress, deps, milestone }),
 * optional `streams` for labels and colours.
 *
 * Pointer, touch and keyboard: hover or tap a task; focus the chart and use ↑/↓ (or ←/→) to
 * step through tasks, Esc to clear. Scale: comfortable to ~200 tasks over ~1 year (one row per task;
 * working-day maths walks each day).
 */
export function DependencyGantt({
  tasks,
  streams,
  today,
  blackouts = [],
  rowHeight = 28,
  labelWidth,
  critical: showCritical = true,
  weekends = true,
  locale,
  ariaLabel,
  className,
}: {
  tasks: GanttTask[]
  streams?: GanttStream[]
  /** `YYYY-MM-DD` */
  today?: string
  blackouts?: GanttBlackout[]
  rowHeight?: number
  labelWidth?: number
  /** Highlight the critical path. */
  critical?: boolean
  /** Shade Saturdays and Sundays. */
  weekends?: boolean
  /** BCP 47 locale for dates and numbers (default: English short months). */
  locale?: string
  /** Accessible name; defaults to a description of the plan. */
  ariaLabel?: string
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const tf = techFormat(locale)
  const day = (n: number) => tf.day(n * DAY)
  const monthYear = useMemo(() => (locale ? new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }) : null), [locale])
  const [hover, setHover] = useState<string | null>(null)

  const model = useMemo(() => {
    const black = blackouts.map((b) => [toDay(b.start), toDay(b.end)] as const)
    const working = (d: number) => dow(d) !== 0 && dow(d) !== 6 && !black.some(([a, b]) => d >= a && d <= b)
    const workBetween = (a: number, b: number) => {
      let n = 0
      for (let d = a; d < b; d++) if (working(d)) n++
      return n
    }
    const T = tasks.map((t) => {
      const s = toDay(t.start)
      const e = t.milestone ? s : toDay(t.end ?? t.start) + 1 // exclusive
      return { ...t, s, e, dur: e - s }
    })
    const byId = new Map(T.map((t) => [t.id, t]))
    const succ = new Map<string, string[]>(T.map((t) => [t.id, []]))
    for (const t of T) for (const d of t.deps ?? []) succ.get(d)?.push(t.id)
    const projEnd = Math.max(...T.map((t) => t.e))
    // Backward pass in reverse topological order.
    const order: string[] = []
    const seen = new Set<string>()
    const visit = (id: string) => {
      if (seen.has(id)) return
      seen.add(id)
      for (const n of succ.get(id) ?? []) visit(n)
      order.push(id)
    }
    for (const t of T) visit(t.id)
    // Step back over `n` working days from an exclusive finish.
    const backWork = (lf: number, n: number) => {
      let d = lf
      for (let c = 0; c < n; ) if (working(--d)) c++
      return d
    }
    const LF = new Map<string, number>()
    const LS = new Map<string, number>()
    for (const id of order) {
      const t = byId.get(id)!
      const ss = succ.get(id)!
      const lf = ss.length ? Math.min(...ss.map((n) => LS.get(n)!)) : projEnd
      LF.set(id, lf)
      LS.set(id, t.dur ? backWork(lf, workBetween(t.s, t.e)) : lf)
    }
    const slack = new Map(T.map((t) => [t.id, workBetween(t.e, LF.get(t.id)!)]))
    const crit = new Set(T.filter((t) => slack.get(t.id)! <= 0).map((t) => t.id))
    const start = Math.min(...T.map((t) => t.s))
    // Pad to whole weeks (Monday to Sunday).
    const d0 = start - ((dow(start) + 6) % 7)
    const d1 = projEnd + ((7 - ((dow(projEnd) + 6) % 7)) % 7) + 3
    const streamIds = streams?.map((s) => s.id) ?? [...new Set(T.map((t) => t.stream))]
    const rows: ({ kind: 'stream'; id: string } | { kind: 'task'; id: string })[] = []
    for (const sid of streamIds) {
      const ts = T.filter((t) => t.stream === sid)
      if (!ts.length) continue
      rows.push({ kind: 'stream', id: sid })
      for (const t of ts) rows.push({ kind: 'task', id: t.id })
    }
    const critDays = workBetween(start, projEnd)
    return { T, byId, succ, slack, crit, d0, d1, rows, streamIds, working, workBetween, black, projEnd, start, critDays }
  }, [tasks, streams, blackouts])

  const streamMeta = (id: string) => {
    const i = model.streamIds.indexOf(id)
    const s = streams?.find((q) => q.id === id)
    return { label: s?.label ?? id, color: s?.color ?? CATEGORICAL[i % CATEGORICAL.length] }
  }

  const LW = labelWidth ?? (W < 900 ? 190 : 248)
  const HEAD = 46
  const STREAM_H = 30
  const plotW = Math.max(200, W - LW)
  const days = model.d1 - model.d0
  const ppd = plotW / days
  const X = (d: number) => LW + (d - model.d0) * ppd

  const rowY = new Map<string, number>()
  const rowList: ((typeof model.rows)[number] & { y: number; h: number })[] = []
  let yEnd = HEAD
  for (const r of model.rows) {
    const h = r.kind === 'stream' ? STREAM_H : rowHeight
    rowList.push({ ...r, y: yEnd, h })
    if (r.kind === 'task') rowY.set(r.id, yEnd + h / 2)
    yEnd += h
  }
  const H = yEnd + 8

  const hoverSet = useMemo(() => {
    if (!hover) return null
    const set = new Set<string>([hover])
    // Upstream and downstream chains.
    const up = (id: string) => {
      for (const d of model.byId.get(id)?.deps ?? [])
        if (!set.has(d)) {
          set.add(d)
          up(d)
        }
    }
    const down = (id: string) => {
      for (const d of model.succ.get(id) ?? [])
        if (!set.has(d)) {
          set.add(d)
          down(d)
        }
    }
    up(hover)
    down(hover)
    return set
  }, [hover, model])

  const edges = model.T.flatMap((t) =>
    (t.deps ?? [])
      .filter((d) => model.byId.has(d))
      .map((d) => {
        const p = model.byId.get(d)!
        const ys = rowY.get(p.id)!
        const yt = rowY.get(t.id)!
        const xs = p.milestone ? X(p.s) + 6 : X(p.e)
        const xt = t.milestone ? X(t.s) - 7 : X(t.s)
        const dir = yt > ys ? 1 : -1
        let pts: [number, number][]
        if (xt - xs >= 14) {
          const mx = xs + 6
          pts = [[xs, ys], [mx, ys], [mx, yt], [xt - 1, yt]]
        } else {
          const yb = ys + (dir * rowHeight) / 2
          pts = [[xs, ys], [xs + 7, ys], [xs + 7, yb], [xt - 9, yb], [xt - 9, yt], [xt - 1, yt]]
        }
        const critical = showCritical && model.crit.has(p.id) && model.crit.has(t.id) && model.workBetween(p.e, t.s) === 0
        return { key: d + '>' + t.id, from: d, to: t.id, d: elbow(pts, 4), critical }
      }),
  )

  const weeks: number[] = []
  for (let d = model.d0; d <= model.d1; d++) if (dow(d) === 1) weeks.push(d)
  const months: { d: number; label: string }[] = []
  for (let d = model.d0; d < model.d1; d++) {
    const dt = dateOf(d)
    if (d === model.d0 || dt.getUTCDate() === 1) months.push({ d, label: monthYear ? monthYear.format(dt) : `${MON[dt.getUTCMonth()]} ${dt.getUTCFullYear()}` })
  }
  const todayN = today ? toDay(today) : null
  const ht = hover ? model.byId.get(hover) : null
  const critCount = model.crit.size
  const lit = (id: string) => !hoverSet || hoverSet.has(id)
  /* The "today" pill hides the week-number labels it would cover. */
  const todayX = todayN != null && todayN >= model.d0 && todayN <= model.d1 ? X(todayN) : null
  const underPill = (d: number) => todayX != null && X(d) + 4 < todayX + 32 && X(d) + 4 + 14 > todayX - 32
  const taskOrder = rowList.filter((r) => r.kind === 'task').map((r) => r.id)
  const label = ariaLabel ?? `Project plan with ${tasks.length} tasks; ${critCount} on the critical path`

  return (
    <div className={cn('flex min-w-0 flex-col', className)}>
      <div
        ref={ref}
        role="figure"
        aria-label={label}
        tabIndex={0}
        className={cn('relative w-full rounded-lg select-none', FOCUS_RING)}
        style={{ height: H, touchAction: 'pan-y' }}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          const cur = hover ? taskOrder.indexOf(hover) : null
          const k = stepIndex(e.key, taskOrder.length, cur === -1 ? null : cur, { wrap: false })
          if (k === undefined) return
          e.preventDefault()
          if (k == null) return setHover(null)
          const t = model.byId.get(taskOrder[k])!
          setPos([Math.min(W - 40, X(t.milestone ? t.s : t.e)), (rowY.get(t.id) ?? 0) + 4])
          setHover(t.id)
        }}
        onBlur={() => setHover(null)}
      >
        {W > 0 && (
          <svg width={W} height={H} className="absolute inset-0 overflow-visible">
            <defs>
              {['n', 'c', 'h'].map((k) => (
                <marker key={k} id={`${uid}-${k}`} viewBox="0 0 8 8" refX={7} refY={4} markerWidth={6} markerHeight={6} orient="auto">
                  <path d="M1,1 L7,4 L1,7 Z" fill={k === 'c' ? 'var(--red)' : k === 'h' ? 'var(--fg)' : 'var(--fg-3)'} />
                </marker>
              ))}
              <pattern id={`${uid}-hatch`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} y1={0} x2={0} y2={6} stroke="var(--border-strong)" strokeWidth={2.2} />
              </pattern>
              <clipPath id={`${uid}-plot`}>
                <rect x={LW} y={0} width={plotW} height={H} />
              </clipPath>
            </defs>

            {/* stream bands */}
            {rowList.map((r) =>
              r.kind === 'stream' ? <rect key={'b' + r.id} x={0} y={r.y} width={W} height={r.h} fill="var(--surface-2)" /> : null,
            )}

            <g clipPath={`url(#${uid}-plot)`}>
              {/* weekends */}
              {weekends &&
                Array.from({ length: days }, (_, i) => model.d0 + i)
                  .filter((d) => dow(d) === 6)
                  .map((d) => <rect key={'w' + d} x={X(d)} y={HEAD} width={ppd * 2} height={H - HEAD} fill={mix('var(--fg)', 3.5)} />)}
              {/* blackouts */}
              {model.black.map(([a, b], i) => (
                <g key={'k' + i}>
                  <rect x={X(a)} y={HEAD} width={(b - a + 1) * ppd} height={H - HEAD} fill={`url(#${uid}-hatch)`} opacity={0.8} />
                  <rect x={X(a)} y={HEAD} width={(b - a + 1) * ppd} height={H - HEAD} fill={mix('var(--fg)', 2.5)} />
                </g>
              ))}
              {/* week lines */}
              {weeks.map((d) => (
                <line key={'g' + d} x1={X(d)} x2={X(d)} y1={HEAD - 18} y2={H} stroke="var(--border)" />
              ))}
            </g>

            {/* header */}
            <line x1={0} x2={W} y1={HEAD - 0.5} y2={HEAD - 0.5} stroke="var(--border-strong)" />
            <text x={0} y={HEAD - 13} className="fill-fg-3 text-[11px] font-medium tracking-[0.04em] uppercase">
              Workstream · task
            </text>
            {months.map((m, i) => {
              const next = months[i + 1]?.d ?? model.d1
              if ((next - m.d) * ppd < 60) return null
              return (
                <g key={'m' + m.d}>
                  {i > 0 && <line x1={X(m.d)} x2={X(m.d)} y1={2} y2={HEAD} stroke="var(--border-strong)" />}
                  <text x={X(m.d) + 6} y={13} className="fill-fg-2 text-[11.5px] font-semibold">
                    {m.label}
                  </text>
                </g>
              )
            })}
            {weeks.map((d) => (
              <text key={'wl' + d} x={X(d) + 4} y={HEAD - 9} className="num fill-fg-3 text-[10.5px]">
                {ppd * 7 > 34 && !underPill(d) ? dateOf(d).getUTCDate() : ''}
              </text>
            ))}
            {model.black.map(([a, b], i) =>
              blackouts[i]?.label && (b - a + 1) * ppd > 50 ? (
                <text key={'kl' + i} x={X(a) + ((b - a + 1) * ppd) / 2} y={H - 10} textAnchor="middle" className="fill-fg-3 text-[10.5px] font-medium">
                  {blackouts[i].label}
                </text>
              ) : null,
            )}

            {/* rows */}
            {rowList.map((r) => {
              if (r.kind === 'stream') {
                const m = streamMeta(r.id)
                const ts = model.T.filter((t) => t.stream === r.id && !t.milestone)
                const done = ts.reduce((a, t) => a + (t.progress ?? 0) * t.dur, 0) / (ts.reduce((a, t) => a + t.dur, 0) || 1)
                return (
                  <g key={'s' + r.id}>
                    <rect x={0} y={r.y + 9} width={3} height={12} rx={1.5} fill={m.color} />
                    <text x={11} y={r.y + 19.5} className="fill-fg text-[12px] font-semibold">
                      {m.label}
                    </text>
                    <text x={LW - 14} y={r.y + 19.5} textAnchor="end" className="num fill-fg-3 text-[11px]">
                      {Math.round(done * 100)}% · {ts.length}
                    </text>
                    <line x1={0} x2={W} y1={r.y + r.h - 0.5} y2={r.y + r.h - 0.5} stroke="var(--border)" />
                  </g>
                )
              }
              const t = model.byId.get(r.id)!
              const m = streamMeta(t.stream)
              const crit = showCritical && model.crit.has(t.id)
              const cy = r.y + r.h / 2
              const on = lit(t.id)
              const x0 = X(t.s)
              const x1 = X(t.e)
              const bh = 14
              const prog = t.progress ?? 0
              return (
                <g
                  key={t.id}
                  onPointerEnter={() => setHover(t.id)}
                  // also answers synthetic / compatibility mouse events (test tools, older embeds)
                  onMouseEnter={() => setHover(t.id)}
                  style={{ opacity: on ? 1 : 0.28, transition: 'opacity .2s' }}
                >
                  <rect x={0} y={r.y} width={W} height={r.h} fill={hover === t.id ? mix('var(--accent)', 7) : 'transparent'} />
                  {crit && <circle cx={14} cy={cy} r={2.6} fill="var(--red)" />}
                  <text x={24} y={cy + 4} className={cn('text-[12.5px]', t.milestone ? 'fill-fg font-medium' : 'fill-fg-2')}>
                    {fitText(t.name, LW - 24 - 78, 6.6)}
                  </text>
                  {!t.milestone && (
                    <text x={LW - 14} y={cy + 4} textAnchor="end" className="num text-[11px]">
                      <tspan className="fill-fg-4">{model.workBetween(t.s, t.e)}d</tspan>
                      <tspan dx={8} className={prog >= 1 ? 'fill-fg-3' : 'fill-fg-2'}>
                        {prog >= 1 ? 'Done' : `${Math.round(prog * 100)}%`}
                      </tspan>
                    </text>
                  )}
                  {t.milestone ? (
                    <g transform={`translate(${x0},${cy}) rotate(45)`}>
                      <rect x={-5.5} y={-5.5} width={11} height={11} rx={2} fill={crit ? 'var(--red)' : 'var(--fg)'} stroke="var(--surface)" strokeWidth={1.5} />
                    </g>
                  ) : (
                    <g>
                      <rect x={x0 + 1} y={cy - bh / 2} width={Math.max(2, x1 - x0 - 2)} height={bh} rx={4} fill={mix(m.color, 24, 'var(--surface)')} stroke={crit ? 'var(--red)' : mix(m.color, 55, 'var(--surface)')} strokeWidth={crit ? 1.4 : 1} />
                      {prog > 0 && (
                        <rect
                          className="anim-grow-x"
                          x={x0 + 1}
                          y={cy - bh / 2}
                          width={Math.max(2, (x1 - x0 - 2) * Math.min(1, prog))}
                          height={bh}
                          rx={4}
                          fill={m.color}
                          style={{ transformOrigin: `${x0}px ${cy}px` }}
                        />
                      )}
                      {x1 - x0 > 40 && prog > 0 && prog < 1 && (x1 - x0) * prog > 30 && (
                        <text x={x0 + 6} y={cy + 3.6} className="num fill-[var(--surface)] text-[10px] font-semibold">
                          {Math.round(prog * 100)}%
                        </text>
                      )}
                    </g>
                  )}
                  {t.milestone && (
                    <text x={x0 + 15} y={cy + 3.8} className="num fill-fg-2 text-[10.5px] font-medium">
                      {day(t.s)}
                    </text>
                  )}
                </g>
              )
            })}

            {/* dependency arrows */}
            <g fill="none" className="pointer-events-none">
              {edges
                .slice()
                .sort((a, b) => Number(a.critical) - Number(b.critical))
                .map((e) => {
                  const hot = hoverSet && hoverSet.has(e.from) && hoverSet.has(e.to)
                  const dim = hoverSet && !hot
                  return (
                    <path
                      key={e.key}
                      d={e.d}
                      stroke={e.critical ? 'var(--red)' : hot ? 'var(--fg)' : 'var(--fg-3)'}
                      strokeWidth={e.critical || hot ? 1.4 : 1}
                      strokeOpacity={dim ? 0.15 : e.critical ? 0.95 : 0.7}
                      markerEnd={`url(#${uid}-${e.critical ? 'c' : hot ? 'h' : 'n'})`}
                      style={{ transition: 'stroke-opacity .2s' }}
                    />
                  )
                })}
            </g>

            {/* today */}
            {todayN != null && todayN >= model.d0 && todayN <= model.d1 && (
              <g className="pointer-events-none">
                <line x1={X(todayN)} x2={X(todayN)} y1={HEAD - 4} y2={H} stroke="var(--accent)" strokeWidth={1.25} />
                <rect x={X(todayN) - 28} y={HEAD - 24} width={56} height={18} rx={9} fill="var(--accent)" />
                <text x={X(todayN)} y={HEAD - 11.5} textAnchor="middle" className="num fill-[var(--accent-fg)] text-[10.5px] font-semibold">
                  {day(todayN)}
                </text>
              </g>
            )}
          </svg>
        )}

        {ht && W > 0 && (
          <Tip x={pos[0]} y={pos[1]} width={W} height={H} w={250} h={230}>
            <TipTitle color={streamMeta(ht.stream).color} sub={streamMeta(ht.stream).label + (ht.owner ? ` · ${ht.owner}` : '')}>
              {ht.name}
            </TipTitle>
            {ht.milestone ? (
              <TipRow label="Date" value={day(ht.s)} strong />
            ) : (
              <>
                <TipRow label="Dates" value={`${day(ht.s)} → ${day(ht.e - 1)}`} strong />
                <TipRow label="Duration" value={`${model.workBetween(ht.s, ht.e)} working days`} />
                <TipRow label="Progress" value={`${Math.round((ht.progress ?? 0) * 100)}%`} />
              </>
            )}
            <TipRow
              label="Slack"
              value={
                model.crit.has(ht.id) ? (
                  <span style={{ color: 'var(--red)' }}>0d · critical</span>
                ) : (
                  `${model.slack.get(ht.id)}d`
                )
              }
            />
            {!!(ht.deps?.length || model.succ.get(ht.id)?.length) && <TipRule />}
            {!!ht.deps?.length && (
              <div className="text-[11.5px] leading-[1.5]">
                <span className="text-fg-3">After </span>
                <span className="text-fg-2">{ht.deps.map((d) => model.byId.get(d)?.name).join(', ')}</span>
              </div>
            )}
            {!!model.succ.get(ht.id)?.length && (
              <div className="text-[11.5px] leading-[1.5]">
                <span className="text-fg-3">Blocks </span>
                <span className="text-fg-2">{model.succ.get(ht.id)!.map((d) => model.byId.get(d)?.name).join(', ')}</span>
              </div>
            )}
          </Tip>
        )}

        <ChartDataTable
          caption={label}
          columns={[
            { key: 'task', label: 'Task' },
            { key: 'stream', label: 'Workstream' },
            { key: 'start', label: 'Start', format: (v) => day(toDay(v as string)) },
            { key: 'end', label: 'End', format: (v) => day(toDay(v as string)) },
            { key: 'progress', label: 'Progress', format: (v) => `${Math.round((v as number) * 100)}%` },
            { key: 'slack', label: 'Slack (working days)' },
            { key: 'dependsOn', label: 'After' },
          ]}
          rows={dependencyGanttToRows(tasks, streams).map((r, i) => ({ ...r, slack: model.slack.get(tasks[i].id) ?? '' }))}
        />
      </div>
    </div>
  )
}

/** Critical-path summary for a plan, for headers and legends. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function ganttSummary(tasks: GanttTask[]) {
  const s = Math.min(...tasks.map((t) => toDay(t.start)))
  const e = Math.max(...tasks.map((t) => toDay(t.end ?? t.start)))
  return { start: short(s), end: short(e), weeks: Math.ceil((e - s + 1) / 7) }
}
