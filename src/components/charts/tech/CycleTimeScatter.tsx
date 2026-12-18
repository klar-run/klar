import { useMemo, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend } from '../bi/Readout'
import { dodge } from '../bi/util'
import { SvgChip } from '../science/parts'
import { Tip, TipRow, TipRule, TipTitle } from './ui'
import { CATEGORICAL, FOCUS_RING, clamp, mix, stepIndex, techFormat, usePointer } from './util'
import { DAY_MS, dayNumber, isoOf, niceMax } from './tech-b-util'

export interface CycleItem {
  id: string
  title?: string
  /** Work item type id (see `types`): story, bug, chore… */
  type?: string
  /** `YYYY-MM-DD` the item was started (committed to, pulled into progress). */
  start: string
  /** `YYYY-MM-DD` it was finished; leave out for work still in progress. */
  end?: string | null
  /** Workflow column of an unfinished item (see `states`). */
  state?: string
}

export interface CycleType {
  id: string
  label: string
  color?: string
}

export interface CycleState {
  id: string
  label: string
}

export type CycleView = 'scatter' | 'aging'

/** Default percentile lines: half, most and nearly all of the items. */
// oxlint-disable-next-line react/only-export-components -- public constant exported with its chart
export const CYCLE_PERCENTILES = [0.5, 0.85, 0.95]

/**
 * Cycle time in whole calendar days, counting both the start and the finish day: an item
 * started and finished on the same day took 1 day (the Kanban convention).
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function cycleDays(start: string, end: string) {
  return dayNumber(end) - dayNumber(start) + 1
}

/**
 * Nearest-rank percentiles (the value at rank ⌈p·n⌉ of the sorted values), so "85th: 11 days"
 * reads exactly as "85% of items finished in 11 days or less". NaN when empty.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function cyclePercentiles(values: number[], ps: number[] = CYCLE_PERCENTILES): number[] {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b)
  return ps.map((p) => (s.length ? s[clamp(Math.ceil(p * s.length) - 1, 0, s.length - 1)] : NaN))
}

/** Share of the values at or under v (0 when empty). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function cycleRank(values: number[], v: number) {
  return values.length ? values.filter((x) => x <= v).length / values.length : 0
}

/** Which band an age falls in: 0 at or under the first threshold, …, thresholds.length past the last. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function agingZone(age: number, thresholds: number[]) {
  let z = 0
  while (z < thresholds.length && age > thresholds[z]) z++
  return z
}

/**
 * Side-by-side offsets for dots sharing a value (in units of one dot width, centred):
 * a key seen once sits at 0, three times at −1, 0, 1, in first-seen order.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function stackOffsets(keys: string[]): number[] {
  const count = new Map<string, number>()
  for (const k of keys) count.set(k, (count.get(k) ?? 0) + 1)
  const seen = new Map<string, number>()
  return keys.map((k) => {
    const i = seen.get(k) ?? 0
    seen.set(k, i + 1)
    return i - ((count.get(k) ?? 1) - 1) / 2
  })
}

/**
 * Beeswarm offsets for one column: dots (in the order given, ideally by value) take the
 * nearest free slot left or right of centre so no two overlap. `ys` in pixels, returns x
 * offsets in pixels, each within ±half.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function packColumn(ys: number[], r: number, half: number): number[] {
  const placed: { x: number; y: number }[] = []
  const d = 2 * r + 1
  const out: number[] = []
  for (const y of ys) {
    let x = 0
    for (let k = 0; k < 200; k++) {
      const cand = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (d * 0.62)
      if (Math.abs(cand) > half) break
      if (placed.every((p) => (p.x - cand) ** 2 + (p.y - y) ** 2 >= d * d - 0.01)) {
        x = cand
        break
      }
      x = cand
    }
    placed.push({ x, y })
    out.push(x)
  }
  return out
}

/** One row per item: id, title, type, state, start, end, cycle time (finished) or age (in progress), for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function cycleTimeToRows(items: CycleItem[], today?: string) {
  const ref = today ?? isoOf(Math.max(0, ...items.flatMap((i) => [i.end ? dayNumber(i.end) : 0, dayNumber(i.start)])))
  return items.map((i) => ({
    id: i.id,
    title: i.title ?? '',
    type: i.type ?? '',
    state: i.end ? 'done' : (i.state ?? ''),
    start: i.start,
    end: i.end ?? '',
    cycleDays: i.end ? cycleDays(i.start, i.end) : null,
    ageDays: i.end ? null : cycleDays(i.start, ref),
  }))
}

const ZONE_COLORS = ['var(--green)', 'var(--amber)', 'var(--orange)', 'var(--red)']

function logTicks(lo: number, hi: number) {
  const out: number[] = []
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++)
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e
      if (v >= lo - 1e-9 && v <= hi + 1e-9) out.push(v)
    }
  return out
}

/**
 * Cycle-time scatter and aging work in progress, the two flow charts of a Kanban team.
 *
 * `scatter`: every finished item as a dot at its finish date and cycle time (calendar days,
 * start and finish day both counted), coloured by type, with the 50th, 85th and 95th
 * percentile lines: "85% of items finish within 11 days" is the team's service level
 * expectation. Items finishing the same day with the same cycle time sit side by side.
 *
 * `aging`: every unfinished item in its workflow column at its age so far, over bands cut
 * at the same percentiles, so an item drifting past the 85th line is a conversation for
 * stand-up today rather than a dot on next month's scatter.
 *
 * Data: `items` (`{ id, type, start, end? , state? }`, ISO dates), `types` and the in-progress
 * `states` in board order. Percentiles are nearest-rank over the finished items.
 *
 * Interaction: hover or tap a dot for the item; ←/→ step through dots, Esc clears. Legend
 * items toggle types (percentiles follow the types shown).
 */
export function CycleTimeScatter({
  items,
  types = [],
  states = [],
  view = 'scatter',
  today,
  percentiles = CYCLE_PERCENTILES,
  logY = false,
  height = 520,
  legend = true,
  locale,
  ariaLabel,
  className,
}: {
  items: CycleItem[]
  types?: CycleType[]
  /** In-progress workflow columns, in board order (aging view). Defaults to the states seen in the data. */
  states?: CycleState[]
  view?: CycleView
  /** `YYYY-MM-DD` ages are measured to (aging view); defaults to the latest date in the data. */
  today?: string
  /** Percentile lines as fractions (default 50th, 85th, 95th). */
  percentiles?: number[]
  /** Logarithmic day axis: spreads the short items when a few take months. */
  logY?: boolean
  height?: number
  legend?: boolean
  /** BCP 47 locale for numbers and dates. */
  locale?: string
  ariaLabel?: string
  className?: string
}) {
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const [hover, setHover] = useState<number | null>(null)
  const [key, setKey] = useState<number | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const tf = techFormat(locale)
  const aging = view === 'aging'

  const typeList = useMemo(() => {
    const ids = [...new Set([...types.map((t) => t.id), ...items.map((i) => i.type ?? '')])].filter(Boolean)
    return ids.map((id, n) => {
      const t = types.find((x) => x.id === id)
      return { id, label: t?.label ?? id, color: t?.color ?? CATEGORICAL[n % CATEGORICAL.length] }
    })
  }, [types, items])
  const colorOf = (t?: string) => typeList.find((x) => x.id === t)?.color ?? 'var(--fg-2)'
  const typeLabel = (t?: string) => typeList.find((x) => x.id === t)?.label ?? t ?? 'Item'

  const todayDay = useMemo(
    () => (today ? dayNumber(today) : Math.max(0, ...items.flatMap((i) => [i.end ? dayNumber(i.end) : 0, dayNumber(i.start)]))),
    [today, items],
  )
  const stateList = useMemo(() => {
    if (states.length) return states
    const ids = [...new Set(items.filter((i) => !i.end).map((i) => i.state ?? 'In progress'))]
    return ids.map((id) => ({ id, label: id }))
  }, [states, items])

  const shown = (i: CycleItem) => !hidden.has(i.type ?? '')
  const done = useMemo(() => items.filter((i) => i.end).map((i) => ({ item: i, ct: cycleDays(i.start, i.end!), endDay: dayNumber(i.end!) })), [items])
  const wip = useMemo(() => items.filter((i) => !i.end).map((i) => ({ item: i, age: todayDay - dayNumber(i.start) + 1 })), [items, todayDay])
  const doneShown = done.filter((d) => shown(d.item))
  const cts = doneShown.map((d) => d.ct)
  const pv = cyclePercentiles(cts, percentiles)

  /* layout */
  const LEG = legend ? 34 : 0
  const svgH = Math.max(220, height - LEG)
  const padL = 46
  const padR = 92
  const padT = aging ? 46 : 22
  const padB = aging ? 18 : 36
  const plotW = Math.max(10, W - padL - padR)
  const plotH = Math.max(40, svgH - padT - padB)
  const y0 = padT + plotH

  const wipShown = wip.filter((w) => shown(w.item))
  const yMaxRaw = Math.max(1, ...(aging ? wipShown.map((w) => w.age) : cts), ...pv.filter(Number.isFinite)) * 1.08
  const { max: yMax, ticks: linTicks } = niceMax(yMaxRaw, Math.max(3, Math.floor(plotH / 56)))
  const useLog = logY
  const lyLo = 1
  const lyHi = Math.max(2, yMaxRaw * 1.15)
  const Y = useLog
    ? (v: number) => padT + plotH * (1 - Math.log(Math.max(v, lyLo) / lyLo) / Math.log(lyHi / lyLo))
    : (v: number) => padT + plotH * (1 - v / yMax)
  const yTicks = useLog ? logTicks(lyLo, lyHi) : linTicks

  /* scatter x: finish days */
  const ends = done.map((d) => d.endDay)
  const d0 = (ends.length ? Math.min(...ends) : todayDay - 30) - 1
  const d1 = (ends.length ? Math.max(...ends) : todayDay) + 1
  const X = (day: number) => padL + ((day - d0) / Math.max(1, d1 - d0)) * plotW
  const weekTicks: number[] = []
  {
    const span = d1 - d0
    const every = span / Math.max(1, plotW / 76) > 7 ? 14 : 7
    // first Monday on or after d0 (day 4 = Monday 1970-01-05 offset)
    let m = d0 + ((((1 - new Date(d0 * DAY_MS).getUTCDay()) % 7) + 7) % 7)
    for (; m <= d1; m += every) weekTicks.push(m)
  }

  /* marks */
  const R = aging ? (W < 560 ? 4.6 : 5.8) : W < 560 ? 3.4 : 4.2
  const marks = (() => {
    if (!aging) {
      const keys = doneShown.map((d) => `${d.endDay}|${d.ct}`)
      const off = stackOffsets(keys)
      return doneShown.map((d, n) => ({ item: d.item, x: X(d.endDay) + off[n] * (R * 2 + 0.8), y: Y(d.ct), v: d.ct }))
    }
    const colW = plotW / Math.max(1, stateList.length)
    return stateList.flatMap((s, c) => {
      const col = wipShown.filter((w) => (w.item.state ?? 'In progress') === s.id).sort((a, b) => b.age - a.age)
      const ys = col.map((w) => Y(w.age))
      const off = packColumn(ys, R + 0.6, colW / 2 - 10)
      return col.map((w, n) => ({ item: w.item, x: padL + colW * (c + 0.5) + off[n], y: ys[n], v: w.age }))
    })
  })()

  const order = marks.map((_, i) => i).sort((a, b) => marks[a].x - marks[b].x || marks[a].y - marks[b].y)
  const active = key != null ? order[key] ?? null : hover
  const m = active != null ? marks[active] : null

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    onMove(e)
    setKey(null)
    const r = e.currentTarget.getBoundingClientRect()
    const s = r.width / (e.currentTarget.offsetWidth || r.width) || 1
    const px = (e.clientX - r.left) / s
    const py = (e.clientY - r.top) / s
    let best: number | null = null
    let bd = 13 * 13
    marks.forEach((mk, i) => {
      const d = (mk.x - px) ** 2 + (mk.y - py) ** 2
      if (d < bd) {
        bd = d
        best = i
      }
    })
    setHover(best)
  }

  const pName = (p: number) => `${+(p * 100).toFixed(1)}th`
  const fmtD = (v: number) => `${tf.int(v)} d`
  const fmtDays = (v: number) => `${tf.int(v)} ${v === 1 ? 'day' : 'days'}`
  const zoneOf = (age: number) => agingZone(age, pv.filter(Number.isFinite))
  const label =
    ariaLabel ??
    (aging
      ? `Aging work in progress: ${wipShown.length} items across ${stateList.length} columns; ${wipShown.filter((w) => Number.isFinite(pv[1]) && w.age > pv[1]).length} older than the ${pName(percentiles[1] ?? 0.85)} percentile cycle time of ${fmtDays(pv[1])}`
      : `Cycle-time scatter: ${cts.length} finished items; ${percentiles.map((p, i) => `${pName(p)} percentile ${Number.isFinite(pv[i]) ? fmtDays(pv[i]) : 'n/a'}`).join(', ')}`)

  /* percentile labels, dodged on the right */
  const pY = dodge(pv.map((v) => (Number.isFinite(v) ? Y(v) : y0)), 30, padT + 6, y0 - 6)

  return (
    <div ref={ref} className={cn('relative flex min-w-0 flex-col', className)} style={{ minHeight: height }}>
      <div
        role="figure"
        aria-label={label}
        tabIndex={0}
        className={cn('relative min-w-0 rounded-lg select-none', FOCUS_RING)}
        style={{ height: svgH, touchAction: 'pan-y', cursor: m ? 'pointer' : 'default' }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons ? fromPointer(e) : undefined)}
        onPointerDown={fromPointer}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          const nk = stepIndex(e.key, order.length, key)
          if (nk === undefined) return
          e.preventDefault()
          setHover(null)
          setKey(nk)
          if (nk != null) setPos([marks[order[nk]].x, marks[order[nk]].y])
        }}
        onBlur={() => {
          setKey(null)
          setHover(null)
        }}
      >
        {W > 0 && (
          <svg width={W} height={svgH} className="absolute inset-0 overflow-visible">
            {/* aging: percentile bands */}
            {aging &&
              [0, ...pv.filter(Number.isFinite)].map((lo, z, arr) => {
                const hi = z + 1 < arr.length ? arr[z + 1] : Infinity
                const yTop = hi === Infinity ? padT : Math.max(padT, Y(hi))
                const yBot = Math.min(y0, lo === 0 ? y0 : Y(lo))
                if (yBot <= yTop) return null
                return <rect key={'z' + z} x={padL} y={yTop} width={plotW} height={yBot - yTop} fill={mix(ZONE_COLORS[Math.min(z, 3)], z === 0 ? 7 : 9)} />
              })}
            {!aging && Number.isFinite(pv[pv.length - 1]) && Y(pv[pv.length - 1]) > padT && (
              <rect x={padL} y={padT} width={plotW} height={Y(pv[pv.length - 1]) - padT} fill={mix('var(--red)', 4)} />
            )}

            {/* y grid */}
            {yTicks.map((v) => (
              <g key={'y' + v}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(Y(v)) + 0.5} y2={Math.round(Y(v)) + 0.5} stroke={v === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={v === 0 ? undefined : '2 4'} />
                <text x={padL - 8} y={Y(v) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {tf.int(v)}
                </text>
              </g>
            ))}
            <text x={4} y={padT - (aging ? 30 : 9)} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
              {aging ? 'Age, days' : 'Cycle time, days'}
              {useLog ? ' (log)' : ''}
            </text>

            {/* x axis */}
            {!aging &&
              weekTicks.map((d) => (
                <g key={'x' + d}>
                  <line x1={X(d)} x2={X(d)} y1={padT} y2={y0} stroke="var(--border)" strokeDasharray="2 4" />
                  <line x1={X(d)} x2={X(d)} y1={y0} y2={y0 + 4} stroke="var(--fg-4)" />
                  <text x={X(d)} y={y0 + 17} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                    {tf.day(d * DAY_MS)}
                  </text>
                </g>
              ))}
            {!aging && (
              <line x1={padL} x2={padL + plotW} y1={y0 + 0.5} y2={y0 + 0.5} stroke="var(--border-strong)" />
            )}

            {/* aging: columns */}
            {aging &&
              stateList.map((s, c) => {
                const colW = plotW / Math.max(1, stateList.length)
                const x = padL + colW * c
                const n = wipShown.filter((w) => (w.item.state ?? 'In progress') === s.id).length
                const late = wipShown.filter((w) => (w.item.state ?? 'In progress') === s.id && Number.isFinite(pv[1]) && w.age > pv[1]).length
                return (
                  <g key={s.id}>
                    {c > 0 && <line x1={x} x2={x} y1={padT - 30} y2={y0} stroke="var(--border)" />}
                    <text x={x + colW / 2} y={padT - 22} textAnchor="middle" className="fill-fg text-[12px] font-semibold">
                      {s.label}
                    </text>
                    <text x={x + colW / 2} y={padT - 8} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                      {n} in progress{late ? ` · ${late} late` : ''}
                    </text>
                  </g>
                )
              })}

            {/* percentile lines */}
            {pv.map((v, j) =>
              Number.isFinite(v) ? (
                <g key={'p' + j} pointerEvents="none">
                  <line x1={padL} x2={padL + plotW + 4} y1={Y(v)} y2={Y(v)} stroke={aging ? ZONE_COLORS[Math.min(j + 1, 3)] : 'var(--fg-2)'} strokeOpacity={aging ? 0.9 : 0.55} strokeWidth={1.2} strokeDasharray="5 3" />
                  <text x={padL + plotW + 10} y={pY[j] - 1} className="num fill-fg text-[11.5px] font-semibold">
                    {fmtD(v)}
                  </text>
                  <text x={padL + plotW + 10} y={pY[j] + 12} className="fill-fg-3 text-[10.5px]">
                    {pName(percentiles[j])} pct
                  </text>
                </g>
              ) : null,
            )}

            {/* dots */}
            <g className="anim-fade">
              {marks.map((mk, i) => {
                const c = colorOf(mk.item.type)
                const late = aging && zoneOf(mk.v) >= 2
                const on = active === i
                return (
                  <circle
                    key={mk.item.id}
                    cx={mk.x}
                    cy={mk.y}
                    r={on ? R + 1.6 : R}
                    fill={aging ? c : mix(c, 78)}
                    stroke={late ? 'var(--red)' : on ? 'var(--fg)' : 'var(--surface)'}
                    strokeWidth={late ? 1.8 : on ? 1.6 : 0.9}
                    opacity={active != null && !on ? 0.55 : 1}
                  />
                )
              })}
            </g>

            {/* aging: name the late items */}
            {aging &&
              marks.map((mk, i) =>
                zoneOf(mk.v) >= 2 && active !== i
                  ? (() => {
                      const txt = `${mk.item.id} · ${fmtD(mk.v)}`
                      const left = mk.x + R + 6 + txt.length * 6.1 > padL + plotW - 4
                      return (
                        <text
                          key={'l' + mk.item.id}
                          x={left ? mk.x - R - 6 : mk.x + R + 6}
                          y={mk.y + 3.6}
                          textAnchor={left ? 'end' : 'start'}
                          className="num fill-fg-2 text-[10.5px] font-medium"
                          stroke="var(--surface)"
                          strokeWidth={3}
                          paintOrder="stroke"
                          pointerEvents="none"
                        >
                          {txt}
                        </text>
                      )
                    })()
                  : null,
              )}

            {/* active: guides */}
            {m && !aging && (
              <g pointerEvents="none">
                <line x1={padL} x2={m.x} y1={m.y} y2={m.y} stroke="var(--fg)" strokeOpacity={0.35} strokeDasharray="3 3" />
                <line x1={m.x} x2={m.x} y1={m.y} y2={y0} stroke="var(--fg)" strokeOpacity={0.35} strokeDasharray="3 3" />
                <SvgChip x={padL + 2} y={m.y} anchor="start" text={fmtD(m.v)} color={colorOf(m.item.type)} solid strong />
              </g>
            )}

            {marks.length === 0 && (
              <text x={padL + plotW / 2} y={padT + plotH / 2} textAnchor="middle" className="fill-fg-3 text-[12px]">
                {aging ? 'Nothing in progress' : 'No finished items'}
              </text>
            )}
          </svg>
        )}

        {m && W > 0 && (
          <Tip x={pos[0]} y={pos[1]} width={W} height={svgH} w={240} h={190}>
            <TipTitle color={colorOf(m.item.type)} sub={m.item.title}>
              {m.item.id}
            </TipTitle>
            <TipRow label="Type" value={typeLabel(m.item.type)} />
            {aging && <TipRow label="Column" value={stateList.find((s) => s.id === (m.item.state ?? 'In progress'))?.label ?? m.item.state} />}
            <TipRow label="Started" value={tf.day(dayNumber(m.item.start) * DAY_MS)} />
            {m.item.end && <TipRow label="Finished" value={tf.day(dayNumber(m.item.end) * DAY_MS)} />}
            <TipRow label={aging ? 'Age so far' : 'Cycle time'} value={fmtDays(m.v)} strong />
            <TipRule />
            {aging ? (
              (() => {
                const z = zoneOf(m.v)
                const lim = pv[Math.min(z, pv.length - 1)]
                return (
                  <div className="text-[11.5px] leading-snug" style={{ color: z >= 2 ? 'var(--red)' : 'var(--fg-3)' }}>
                    {z === 0
                      ? `Within the ${pName(percentiles[0])}: ${fmtDays(Math.max(0, pv[0] - m.v))} to go before it ages past the median`
                      : `Older than ${tf.pct(cycleRank(cts, m.v - 1), 0)} of finished items · ${fmtDays(m.v - (z > 0 ? pv[z - 1] : lim))} past the ${pName(percentiles[z - 1])}`}
                  </div>
                )
              })()
            ) : (
              <div className="text-[11.5px] leading-snug text-fg-3">
                Faster than {tf.pct(1 - cycleRank(cts, m.v), 0)} of finished items, slower than {tf.pct(cycleRank(cts, m.v - 1), 0)}
              </div>
            )}
          </Tip>
        )}
      </div>

      {legend && W > 0 && (
        <div className="relative mt-auto flex h-[34px] shrink-0 flex-wrap items-end gap-x-4 gap-y-1 overflow-hidden">
          {typeList.map((t) => {
            const off = hidden.has(t.id)
            const n = (aging ? wip : done).filter((d) => d.item.type === t.id).length
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={!off}
                onClick={() =>
                  setHidden((prev) => {
                    const next = new Set(prev)
                    if (next.has(t.id)) next.delete(t.id)
                    else if (next.size < typeList.length - 1) next.add(t.id)
                    return next
                  })
                }
                className={cn('inline-flex items-center gap-1.5 rounded-md text-[11.5px] whitespace-nowrap text-fg-2 transition-opacity', off && 'opacity-40')}
              >
                <span className="size-2 rounded-full" style={{ background: t.color }} />
                <span className={off ? 'line-through' : undefined}>{t.label}</span>
                <span className="num text-fg-3">{n}</span>
              </button>
            )
          })}
          <span className="ml-auto flex items-center gap-3 text-[11px] text-fg-3">
            {aging ? (
              <>
                {ZONE_COLORS.slice(0, pv.length + 1).map((c, z) => (
                  <span key={z} className="flex items-center gap-1">
                    <span className="size-2.5 rounded-[3px]" style={{ background: mix(c, 30) }} />
                    {z === 0 ? `≤ ${pName(percentiles[0])}` : z === pv.length ? `> ${pName(percentiles[z - 1])}` : `${pName(percentiles[z - 1])}–${pName(percentiles[z])}`}
                  </span>
                ))}
                <span className="flex items-center gap-1">
                  <span className="size-2.5 rounded-full border-[1.8px] border-red" />
                  Past {pName(percentiles[1] ?? 0.85)}
                </span>
              </>
            ) : (
              <span className="num">
                {tf.int(cts.length)} finished · {tf.day(d0 * DAY_MS + DAY_MS)} – {tf.day(d1 * DAY_MS - DAY_MS)}
              </span>
            )}
          </span>
          <ExportLegend width={W} height={20} items={typeList.filter((t) => !hidden.has(t.id)).map((t) => ({ label: t.label, color: t.color }))} />
        </div>
      )}

      {m && (
        <div className="sr-only" aria-live="polite">
          {`${m.item.id} ${m.item.title ?? ''}: ${aging ? 'age' : 'cycle time'} ${fmtDays(m.v)}`}
        </div>
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'id', label: 'Item' },
          { key: 'title', label: 'Title' },
          { key: 'type', label: 'Type', format: (v) => typeLabel(v as string) },
          { key: 'state', label: 'State' },
          { key: 'start', label: 'Started' },
          { key: 'end', label: 'Finished' },
          { key: 'cycleDays', label: 'Cycle time (days)', align: 'right', format: (v) => (v == null ? '' : String(v)) },
          { key: 'ageDays', label: 'Age (days)', align: 'right', format: (v) => (v == null ? '' : String(v)) },
        ]}
        rows={cycleTimeToRows(items, isoOf(todayDay))}
      />
    </div>
  )
}
