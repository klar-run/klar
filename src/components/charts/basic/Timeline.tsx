import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, ChartLegend, ChartTooltip, PALETTE, formatter } from './core'
import { DAY, PLOT_FOCUS, clamp, crisp, emptyState, fitLabel, ink, over, textW, timeTicks, tint, toTime, useActive, useFontsReady, tipRows } from './util-b'

export interface TimelineEvent {
  id?: string
  /** Start (or the moment, for a point event). ISO strings are read as UTC dates. */
  date: Date | string | number
  /** Set an end to draw the event as a span. */
  end?: Date | string | number
  label: string
  /** Id of a category; decides colour and icon. */
  category?: string
  /** Extra line in the readout. */
  description?: string
}

export interface TimelineCategory {
  id: string
  label: string
  color?: string
  /** Small icon (about 12px) drawn inside the marker. */
  icon?: ReactNode
}

export interface TimelineProps {
  events: TimelineEvent[]
  categories?: TimelineCategory[]
  /** Draws a "today" marker; events after it are drawn hollow, as planned. */
  today?: Date | string | number
  todayLabel?: string
  /** Time range. Defaults to the events' extent with a little padding. */
  domain?: [Date | string | number, Date | string | number]
  /** `fit` squeezes the range into the width; `scroll` keeps `pxPerDay` and scrolls sideways. */
  mode?: 'fit' | 'scroll'
  pxPerDay?: number
  height?: number
  /** Category legend; click an item to hide that category. */
  legend?: boolean
  /** Above this many point events, neighbours closer than ~24px merge into a counted cluster. */
  clusterAbove?: number
  locale?: string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Rows for CSV export: one per event, with ISO dates. */
export function timelineToRows(events: TimelineEvent[], categories?: TimelineCategory[]) {
  const iso = (d: Date | string | number) => new Date(toTime(d)).toISOString().slice(0, 10)
  return [...events]
    .sort((a, b) => toTime(a.date) - toTime(b.date))
    .map((e) => ({
      event: e.label,
      start: iso(e.date),
      end: e.end != null ? iso(e.end) : null,
      category: categories?.find((c) => c.id === e.category)?.label ?? e.category ?? null,
      description: e.description ?? null,
    }))
}

interface Item {
  key: string
  kind: 'point' | 'span' | 'cluster'
  t: number
  t1: number
  x: number
  x1: number
  label: string
  dateText: string
  color: string
  cat?: TimelineCategory
  future: boolean
  ev: TimelineEvent[]
  /* layout */
  lane: number
  side: 1 | -1
  level: number
  placed: boolean
  flip: boolean
  bx0: number
  bx1: number
  inside: boolean
  spanLabel: string
}

/**
 * Timeline: events on a time axis. Point events are dots whose labels are
 * staggered above and below the axis on as many levels as needed to avoid
 * collisions; events with an `end` are spans in lanes under the axis.
 * Categories set colour and icon, a marker shows today (later events are drawn
 * hollow), and each event reads out on hover, tap or the arrow keys. `fit`
 * mode squeezes the range into the width; `scroll` mode keeps a fixed scale and
 * scrolls sideways.
 * Data: `{ date, end?, label, category?, description? }[]`.
 *
 * Scale: every event is one SVG group. Past `clusterAbove` point events (default
 * 120) close neighbours merge into counted clusters, and labels that cannot be
 * placed without overlap are left to the readout, so thousands of events stay
 * usable; beyond ~5,000, filter or aggregate before passing them in.
 */
export function Timeline({
  events,
  categories = [],
  today,
  todayLabel = 'Today',
  domain,
  mode = 'fit',
  pxPerDay = 7,
  height = 340,
  legend = true,
  clusterAbove = 120,
  locale,
  emptyLabel = 'No events',
  className,
  ariaLabel = 'Timeline',
}: TimelineProps) {
  useFontsReady()
  const [ref, { width }] = useMeasure()
  const scroller = useRef<HTMLDivElement>(null)
  const [sl, setSl] = useState(0)
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [legendCat, setLegendCat] = useState<string | null>(null)
  const f = formatter(locale)
  const scroll = mode === 'scroll'

  const catOf = (id?: string) => categories.find((c) => c.id === id)
  const colorOf = (id?: string) => {
    const i = categories.findIndex((c) => c.id === id)
    return i < 0 ? 'var(--accent)' : (categories[i].color ?? PALETTE[i % PALETTE.length])
  }
  const dfmt = (t: number, year = true) => f.date(t, { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' })

  const shown = useMemo(() => events.filter((e) => !e.category || !hidden.has(e.category)).sort((a, b) => toTime(a.date) - toTime(b.date)), [events, hidden])
  const times = events.flatMap((e) => [toTime(e.date), e.end != null ? toTime(e.end) : toTime(e.date)])
  const now = today != null ? toTime(today) : null
  const rawLo = domain ? toTime(domain[0]) : Math.min(...times, ...(now != null ? [now] : []))
  const rawHi = domain ? toTime(domain[1]) : Math.max(...times, ...(now != null ? [now] : []))
  const padT = domain ? 0 : Math.max(DAY, (rawHi - rawLo) * 0.03)
  const t0 = rawLo - padT
  const t1 = rawHi + padT
  const days = (t1 - t0) / DAY

  const W = scroll ? Math.max(width, Math.round(days * pxPerDay)) : width
  const padX = 14
  const x = (t: number) => padX + ((t - t0) / (t1 - t0 || 1)) * (W - padX * 2)

  /* ---------- layout ---------- */
  const topPad = 22
  const axisH = 24
  const laneH = 24
  const LEVEL = 34

  const layout = useMemo(() => {
    if (W <= 0) return { items: [] as Item[], lanes: 0, axisY: 0, belowY: 0 }
    const base = (e: TimelineEvent, i: number): Item => {
      const t = toTime(e.date)
      const te = e.end != null ? toTime(e.end) : t
      const span = e.end != null && te > t
      return {
        key: e.id ?? `${e.label}-${i}`,
        kind: span ? 'span' : 'point',
        t,
        t1: te,
        x: x(t),
        x1: x(te),
        label: e.label,
        dateText: span ? `${dfmt(t, false)} – ${dfmt(te, false)}` : dfmt(t, false),
        color: colorOf(e.category),
        cat: catOf(e.category),
        future: now != null && t > now,
        ev: [e],
        lane: 0,
        side: 1,
        level: 0,
        placed: false,
        flip: false,
        bx0: 0,
        bx1: 0,
        inside: false,
        spanLabel: '',
      }
    }
    let items = shown.map(base)
    const spans = items.filter((i) => i.kind === 'span')
    let points = items.filter((i) => i.kind === 'point')

    // Cluster dense point events.
    if (points.length > clusterAbove) {
      const merged: Item[] = []
      for (const p of points) {
        const last = merged[merged.length - 1]
        if (last && p.x - last.x < 24) {
          last.ev.push(...p.ev)
          last.t1 = p.t
          last.x1 = p.x
          last.kind = 'cluster'
        } else merged.push({ ...p, ev: [...p.ev] })
      }
      for (const m of merged)
        if (m.kind === 'cluster') {
          m.x = (m.x + m.x1) / 2
          m.label = `${f.number(m.ev.length)} events`
          m.dateText = `${dfmt(m.t, false)} – ${dfmt(m.t1, false)}`
          const cats = new Set(m.ev.map((e) => e.category))
          m.color = cats.size === 1 ? colorOf(m.ev[0].category) : 'var(--fg-2)'
          m.cat = undefined
        }
      points = merged
    }

    // Spans: greedy lanes; the label goes inside when it fits, else just after.
    const laneEnd: number[] = []
    for (const s of spans) {
      const w = s.x1 - s.x
      const lw = textW(s.label, 11.5, 500)
      s.inside = lw + 16 <= w
      if (!s.inside) {
        // Not enough room inside: put it after the span, or squeeze it inside if that shows more.
        const after = fitLabel(s.label, Math.max(0, Math.min(170, W - s.x1 - 10)), 11.5, 500)
        const within = fitLabel(s.label, Math.max(0, w - 16), 11.5, 500)
        if (after.length < s.label.length && within.length > after.length) s.inside = true
        s.spanLabel = s.inside ? within : after
      } else s.spanLabel = s.label
      if (s.spanLabel === '…') s.spanLabel = ''
      const outW = s.inside || !s.spanLabel ? 0 : textW(s.spanLabel, 11.5, 500) + 8
      let lane = laneEnd.findIndex((end) => end + 10 <= s.x)
      if (lane < 0) lane = laneEnd.length
      laneEnd[lane] = s.x1 + outW
      s.lane = lane
      s.placed = true
    }
    const lanes = laneEnd.length
    const spanBand = lanes ? lanes * laneH + 8 : 0
    const free = height - topPad - axisH - spanBand
    const aboveH = Math.round(free * (lanes ? 0.54 : 0.5))
    const axisY = topPad + aboveH
    const belowH = free - aboveH
    const levels: Record<number, number> = { 1: Math.max(1, Math.floor((aboveH - 14) / LEVEL)), [-1]: Math.max(1, Math.floor((belowH - 12) / LEVEL)) }

    // Points: stagger labels above / below on the first level without a collision.
    const boxes: Record<number, { x0: number; x1: number; level: number }[]> = { 1: [], [-1]: [] }
    const leaders: Record<number, { x: number; level: number }[]> = { 1: [], [-1]: [] }
    const free1 = (side: 1 | -1, level: number, b0: number, b1: number, px: number) =>
      !boxes[side].some((b) => (b.level === level && b0 < b.x1 + 10 && b1 > b.x0 - 10) || (b.level < level && px > b.x0 - 3 && px < b.x1 + 3)) && !leaders[side].some((l) => l.level > level && l.x > b0 - 3 && l.x < b1 + 3)
    points.forEach((p, i) => {
      const text = fitLabel(p.label, Math.min(190, Math.max(60, W - p.x - 12, p.x - 12)), 12, 500)
      const w = Math.max(textW(text, 12, 500), textW(p.dateText, 10.5, 400, true)) + 7
      const flip = p.x + w > W - 2 && p.x - w >= 0
      const b0 = flip ? p.x - w : p.x
      const b1 = flip ? p.x : p.x + w
      const pref: 1 | -1 = i % 2 === 0 ? 1 : -1
      const maxL = Math.max(levels[1], levels[-1])
      search: for (let level = 0; level < maxL; level++) {
        for (const side of [pref, -pref as 1 | -1]) {
          if (level >= levels[side]) continue
          if (free1(side, level, b0, b1, p.x)) {
            Object.assign(p, { side, level, placed: true, flip, bx0: b0, bx1: b1, spanLabel: text })
            boxes[side].push({ x0: b0, x1: b1, level })
            leaders[side].push({ x: p.x, level })
            break search
          }
        }
      }
    })
    items = [...spans, ...points].sort((a, b) => a.t - b.t)
    // Centre what was actually used, so a sparse timeline does not float in empty space.
    const used = (side: 1 | -1) => (boxes[side].length ? (Math.max(...boxes[side].map((b) => b.level)) + 1) * LEVEL + 14 : 14)
    const slack = free - used(1) - used(-1)
    const ay = slack > 0 ? Math.round(topPad + slack / 2 + used(1)) : axisY
    return { items, lanes, axisY: ay, belowY: ay + spanBand }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, W, height, t0, t1, now, clusterAbove, locale, categories])

  const { items, axisY, belowY } = layout
  const labelY = (it: Item) => (it.side === 1 ? axisY - 27 - it.level * LEVEL : belowY + 26 + it.level * LEVEL)
  const spanY = (it: Item) => axisY + 9 + it.lane * laneH

  const { active, pointer, keys, viaKeys } = useActive(ref, items.length, (p) => {
    let best: number | null = null
    let bestD = Infinity
    items.forEach((it, i) => {
      let d = Infinity
      if (it.kind === 'span') {
        const y = spanY(it)
        if (p.x >= it.x - 3 && p.x <= Math.max(it.x1, it.x + 6) + (it.inside ? 3 : textW(it.spanLabel, 11.5, 500) + 10) && p.y >= y - 3 && p.y <= y + 21) d = 0
      } else {
        const dd = Math.hypot(p.x - it.x, p.y - axisY)
        if (dd <= 13) d = dd
        if (it.placed) {
          const ly = labelY(it)
          if (p.x >= it.bx0 - 4 && p.x <= it.bx1 + 4 && p.y >= ly - 16 && p.y <= ly + 18) d = Math.min(d, 1)
          // the leader itself
          const [ya, yb] = it.side === 1 ? [ly, axisY] : [axisY, ly]
          if (Math.abs(p.x - it.x) <= 5 && p.y >= ya && p.y <= yb) d = Math.min(d, 2 + Math.abs(p.x - it.x))
        }
      }
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    return best
  })

  // Scroll mode: start with today (or the end) in view, and follow keyboard focus.
  const didInit = useRef(false)
  useEffect(() => {
    const el = scroller.current
    if (!el || !scroll || didInit.current || width <= 0 || W <= width) return
    didInit.current = true
    el.scrollLeft = clamp((now != null ? x(now) : W) - width * 0.68, 0, W - width)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scroll, width, W])
  useEffect(() => {
    const el = scroller.current
    if (!el || !scroll || !viaKeys || active == null) return
    const it = items[active]
    if (it.x < el.scrollLeft + 40 || it.x > el.scrollLeft + width - 40) el.scrollTo({ left: clamp(it.x - width / 2, 0, W - width), behavior: 'smooth' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, viaKeys])

  if (!events.length) return emptyState(emptyLabel, height)

  const ticks = W > 0 ? timeTicks(t0, t1, Math.max(2, Math.floor(W / 96))) : []
  const tickText = (t: (typeof ticks)[number], i: number) =>
    t.unit === 'year'
      ? f.date(t.t, { year: 'numeric', timeZone: 'UTC' })
      : t.unit === 'month'
        ? f.date(t.t, t.major || i === 0 ? { month: 'short', year: 'numeric', timeZone: 'UTC' } : { month: 'short', timeZone: 'UTC' })
        : f.date(t.t, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const a = active != null ? items[active] : null
  const dimmed = (it: Item) => (a ? a !== it : legendCat != null && !it.ev.some((e) => e.category === legendCat))
  const plotBottom = height - axisH

  const counts = new Map<string, number>()
  for (const e of events) if (e.category) counts.set(e.category, (counts.get(e.category) ?? 0) + 1)

  const duration = (it: Item) => {
    const d = Math.round((it.t1 - it.t) / DAY)
    return d >= 14 && d % 7 === 0 ? `${f.number(d / 7)} weeks` : `${f.number(d)} day${d === 1 ? '' : 's'}`
  }

  const plot = (
    <div {...pointer} className="relative select-none" style={{ width: scroll ? W : '100%', height, ...pointer.style, ...(scroll ? { touchAction: 'pan-x pan-y' } : null) }}>
      {W > 0 && (
        <svg width={W} height={height} className="block overflow-visible" aria-hidden>
          {/* time grid */}
          {ticks.map((t) => (
            <line key={t.t} x1={crisp(x(t.t))} x2={crisp(x(t.t))} y1={topPad - 6} y2={plotBottom + 4} stroke="var(--border)" strokeDasharray={t.major ? undefined : '3 4'} />
          ))}
          <AxisX y={height - 6} labels={ticks.map((t, i) => ({ x: x(t.t) + 5, text: tickText(t, i), anchor: 'start' as const })).filter((l) => l.x + textW(l.text, 11) <= W)} minGap={10} />

          {/* today */}
          {now != null && now >= t0 && now <= t1 && (
            <g>
              <rect x={x(now)} y={topPad - 6} width={Math.max(0, W - x(now))} height={plotBottom + 10 - topPad} fill="var(--surface-2)" opacity={0.55} />
              <line x1={crisp(x(now))} x2={crisp(x(now))} y1={topPad - 6} y2={plotBottom + 4} stroke="var(--accent)" strokeWidth={1.25} />
            </g>
          )}

          {/* leaders */}
          {items.map((it) =>
            it.kind !== 'span' && it.placed ? (
              <line
                key={it.key}
                x1={crisp(it.x)}
                x2={crisp(it.x)}
                y1={axisY}
                y2={it.side === 1 ? labelY(it) - 11 : labelY(it) + 15}
                stroke={a === it ? it.color : 'var(--border-strong)'}
                opacity={dimmed(it) ? 0.5 : 1}
                style={{ transition: 'opacity .15s' }}
              />
            ) : null,
          )}

          {/* axis */}
          <line x1={0} x2={W} y1={crisp(axisY)} y2={crisp(axisY)} stroke="var(--fg-4)" />

          {/* spans */}
          {items.map((it, i) => {
            if (it.kind !== 'span') return null
            const y = spanY(it)
            const w = Math.max(6, it.x1 - it.x)
            const on = a === it
            return (
              <g key={it.key} opacity={dimmed(it) ? 0.4 : 1} style={{ transition: 'opacity .15s' }}>
                <g className="anim-grow-x" style={{ transformBox: 'fill-box', transformOrigin: 'left', animationDelay: `${i * 25}ms` }}>
                  <rect x={it.x} y={y} width={w} height={18} rx={5} fill={over(it.color, on ? 30 : 18)} stroke={it.future ? it.color : 'none'} strokeDasharray={it.future ? '3 2' : undefined} strokeOpacity={0.7} />
                  <rect x={it.x} y={y} width={3} height={18} rx={1.5} fill={it.color} />
                </g>
                {it.spanLabel && (
                  <text x={it.inside ? it.x + 10 : it.x + w + 7} y={y + 13} className="anim-fade text-[11.5px] font-medium" fill={it.inside ? ink(it.color, 62) : 'var(--fg-2)'}>
                    {it.spanLabel}
                  </text>
                )}
              </g>
            )
          })}

          {/* points */}
          {items.map((it, i) => {
            if (it.kind === 'span') return null
            const on = a === it
            const big = it.kind === 'cluster' || !!it.cat?.icon
            const ly = labelY(it)
            return (
              <g key={it.key} opacity={dimmed(it) ? 0.4 : 1} style={{ transition: 'opacity .15s' }}>
                <g className="anim-fade" style={{ animationDelay: `${Math.min(600, i * 25)}ms` }}>
                  {on && <circle cx={it.x} cy={axisY} r={big ? 15 : 10.5} fill={tint(it.color, 18)} />}
                  {big ? (
                    <circle cx={it.x} cy={axisY} r={10} fill={over(it.color, it.future ? 0 : 16)} stroke={it.color} strokeWidth={1.5} strokeDasharray={it.future ? '3 2' : undefined} />
                  ) : (
                    <circle cx={it.x} cy={axisY} r={5} fill={it.future ? 'var(--surface)' : it.color} stroke={it.future ? it.color : 'var(--surface)'} strokeWidth={it.future ? 1.75 : 2} />
                  )}
                  {it.kind === 'cluster' && (
                    <text x={it.x} y={axisY + 3.5} textAnchor="middle" className="num text-[9.5px] font-semibold" fill={ink(it.color, 70)}>
                      {it.ev.length > 999 ? f.compact(it.ev.length) : it.ev.length}
                    </text>
                  )}
                  {it.placed && (
                    <g>
                      <text x={it.flip ? it.x - 7 : it.x + 7} y={ly} textAnchor={it.flip ? 'end' : 'start'} className="fill-fg text-[12px] font-medium" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
                        {it.spanLabel}
                      </text>
                      <text x={it.flip ? it.x - 7 : it.x + 7} y={ly + 13.5} textAnchor={it.flip ? 'end' : 'start'} className="num fill-fg-3 text-[10.5px]" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
                        {it.dateText}
                      </text>
                    </g>
                  )}
                </g>
              </g>
            )
          })}

          {/* today tag */}
          {now != null && now >= t0 && now <= t1 && (
            <g>
              {(() => {
                const w = Math.round(textW(todayLabel, 10.5, 600) + 12)
                const tx = clamp(Math.round(x(now) - w / 2), 0, W - w)
                return (
                  <>
                    <rect x={tx} y={0} width={w} height={17} rx={5} fill="var(--accent)" />
                    <text x={tx + w / 2} y={12} textAnchor="middle" className="text-[10.5px] font-semibold" fill="var(--accent-fg)">
                      {todayLabel}
                    </text>
                  </>
                )
              })()}
            </g>
          )}
        </svg>
      )}
      {/* category icons sit in the markers */}
      {items.map((it) =>
        it.kind === 'point' && it.cat?.icon ? (
          <span key={it.key} aria-hidden className="pointer-events-none absolute flex size-5 items-center justify-center" style={{ left: it.x - 10, top: axisY - 10, color: ink(it.color, 75), opacity: dimmed(it) ? 0.4 : 1 }}>
            {it.cat.icon}
          </span>
        ) : null,
      )}
    </div>
  )

  return (
    <div role="figure" aria-label={ariaLabel} className={cn('w-full', className)}>
      {legend && categories.length > 0 && (
        <ChartLegend
          className="mb-3"
          items={categories.map((c) => ({ id: c.id, label: c.label, color: colorOf(c.id), value: f.number(counts.get(c.id) ?? 0) }))}
          hidden={hidden}
          active={legendCat}
          onHover={setLegendCat}
          onToggle={(id) =>
            setHidden((h) => {
              const n = new Set(h)
              if (n.has(id)) n.delete(id)
              else n.add(id)
              return n
            })
          }
        />
      )}
      <div ref={ref} className="relative w-full">
        <div
          ref={scroller}
          {...keys}
          role="group"
          aria-label={`${ariaLabel}. Use the arrow keys to step through ${f.number(items.length)} events in date order.`}
          onScroll={scroll ? (e) => setSl(e.currentTarget.scrollLeft) : undefined}
          className={cn('w-full', PLOT_FOCUS, scroll && 'scroll-thin overflow-x-auto overflow-y-hidden pb-1')}
        >
          {plot}
        </div>
        {a && width > 0 && (
          <ChartTooltip
            x={clamp((a.kind === 'span' ? Math.max(a.x1, a.x + 6) + (a.inside ? 0 : textW(a.spanLabel, 11.5, 500) + 8) : a.x + (a.cat?.icon || a.kind === 'cluster' ? 6 : 0)) - (scroll ? sl : 0), 0, width)}
            y={a.kind === 'span' ? spanY(a) + 9 : axisY}
            containerWidth={width}
            width={214}
            title={a.kind === 'cluster' ? a.label : (a.cat?.label ?? (a.kind === 'span' ? 'Period' : 'Event'))}
            rows={tipRows(
              a.kind === 'cluster'
                ? [...a.ev.slice(0, 5).map((e) => ({ label: fitLabel(e.label, 120, 12.5), value: dfmt(toTime(e.date), false), color: colorOf(e.category), strong: false })), ...(a.ev.length > 5 ? [{ label: `+ ${f.number(a.ev.length - 5)} more`, value: '', strong: false }] : [])]
                : a.kind === 'span'
                  ? [
                      { label: fitLabel(a.label, 190, 12.5), value: '', color: a.color },
                      { label: 'Starts', value: dfmt(a.t), strong: false },
                      { label: 'Ends', value: dfmt(a.t1), strong: false },
                      { label: 'Duration', value: duration(a), strong: false },
                    ]
                  : [
                      { label: fitLabel(a.label, 190, 12.5), value: '', color: a.color },
                      { label: 'Date', value: dfmt(a.t), strong: false },
                      ...(now != null ? [{ label: a.future ? 'In' : 'Ago', value: `${f.number(Math.abs(Math.round((a.t - now) / DAY)))} days`, strong: false }] : []),
                    ]
            )}
            footer={a.ev.length === 1 ? a.ev[0].description : undefined}
          />
        )}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'event', label: 'Event' },
          { key: 'start', label: 'Start', align: 'left' },
          { key: 'end', label: 'End', align: 'left', format: (v) => (v == null ? '–' : String(v)) },
          { key: 'category', label: 'Category', align: 'left', format: (v) => (v == null ? '–' : String(v)) },
          { key: 'description', label: 'Description', align: 'left', format: (v) => (v == null ? '' : String(v)) },
        ]}
        rows={timelineToRows(events, categories)}
      />
    </div>
  )
}
