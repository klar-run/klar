import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ChartLegend, PALETTE, formatter, niceTicks } from './core'
import { barPath, clamp, crisp, exportLegend, textW, truncate, valueFormat, type ChartUnit } from './util-a'
import { PLOT_FOCUS } from './util-b'

export interface BarRaceItem {
  id: string
  label: string
  /** One value per frame, in frame order. Missing or non-finite values count as 0. */
  values: number[]
  /** Group id (from `groups`) that colours the bar. */
  group?: string
  color?: string
}

export interface BarRaceGroup {
  id: string
  label: string
  color?: string
}

export interface BarRaceProps {
  /** Frame labels in order, e.g. years. The current one is drawn large behind the bars. */
  frames: string[]
  items: BarRaceItem[]
  groups?: BarRaceGroup[]
  /** How many bars are on stage. */
  top?: number
  /** Milliseconds per frame while playing. */
  frameMs?: number
  /** Start playing on mount (never when the user prefers reduced motion). */
  autoplay?: boolean
  /** Start on this frame (default: the last, so the still image is the outcome). */
  initialFrame?: number
  /** Height of one bar row in pixels. */
  rowHeight?: number
  unit?: ChartUnit
  format?: (v: number) => string
  valueLabel?: string
  locale?: string
  currency?: string
  legend?: boolean
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

const val = (v: number | undefined) => (v != null && Number.isFinite(v) ? v : 0)

/**
 * Rank of every item on one frame (0 = largest). Ties keep input order, so the
 * ranking is stable from frame to frame.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function raceRanks(values: number[]): number[] {
  const order = values.map((_, i) => i).sort((a, b) => values[b] - values[a] || a - b)
  const rank = new Array<number>(values.length)
  order.forEach((i, r) => (rank[i] = r))
  return rank
}

export interface RaceBar {
  index: number
  /** Value at time t, linearly interpolated between the two frames. */
  value: number
  /** Slot position at time t (0 = top); fractional while a bar overtakes. */
  position: number
  /** Opacity for bars entering or leaving the visible top-n. */
  presence: number
}

/** Smoothstep easing, so overtakes ease in and out instead of sliding at constant speed. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export const raceEase = (u: number) => u * u * (3 - 2 * u)

/**
 * The state of the race at fractional frame `t` (0 … frames − 1). Values are
 * interpolated linearly between frame ⌊t⌋ and ⌈t⌉; each bar's slot is
 * interpolated (eased) between its integer ranks on those two frames, so bars
 * glide past each other. Bars ranked below `top` on both frames are dropped;
 * a bar entering or leaving the top-n fades through `presence`.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function raceFrame(items: { values: number[] }[], t: number, top: number): RaceBar[] {
  const frames = Math.max(0, ...items.map((it) => it.values.length))
  if (!items.length || !frames) return []
  const tt = clamp(t, 0, frames - 1)
  const a = Math.floor(tt)
  const b = Math.min(frames - 1, a + 1)
  const u = tt - a
  const e = raceEase(u)
  const ra = raceRanks(items.map((it) => val(it.values[a])))
  const rb = raceRanks(items.map((it) => val(it.values[b])))
  const out: RaceBar[] = []
  items.forEach((it, i) => {
    if (ra[i] >= top && rb[i] >= top) return
    const position = ra[i] + (rb[i] - ra[i]) * e
    const inA = ra[i] < top ? 1 : 0
    const inB = rb[i] < top ? 1 : 0
    out.push({ index: i, value: val(it.values[a]) + (val(it.values[b]) - val(it.values[a])) * u, position, presence: inA + (inB - inA) * e })
  })
  return out.sort((p, q) => p.position - q.position)
}

/** Flat rows for CSV export or a data table: one per item, one column per frame. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function barRaceToRows(frames: string[], items: BarRaceItem[], groups?: BarRaceGroup[]): Record<string, unknown>[] {
  return items.map((it) => ({
    item: it.label,
    ...(groups?.length ? { group: groups.find((g) => g.id === it.group)?.label ?? it.group ?? '' } : {}),
    ...Object.fromEntries(frames.map((fr, k) => [fr, val(it.values[k])])),
  }))
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Bar chart race: a ranking that plays through time. Values are interpolated
 * between frames and bars glide past each other as they overtake; the value
 * axis rescales smoothly to the leader, and the current frame sits large behind
 * the bars. It starts on the last frame, so the still image is the outcome, and
 * plays from the start on demand.
 *
 * Data: `frames: string[]` and `items: { id, label, values: number[], group? }[]`
 * (one value per frame), with optional `groups: { id, label, color? }[]` for colour.
 *
 * Interaction: the play button or Space plays and pauses; the scrubber, or ←/→
 * with the chart focused, steps a frame; Home/End jump to the ends. Honours
 * prefers-reduced-motion (no autoplay; play steps frame by frame).
 * Comfortable size: 5–15 bars on stage, 5–60 frames, any number of items.
 */
export function BarRace({
  frames,
  items,
  groups,
  top = 10,
  frameMs = 1100,
  autoplay = false,
  initialFrame,
  rowHeight = 34,
  unit = 'number',
  format,
  valueLabel = 'Value',
  locale,
  currency,
  legend = true,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Bar chart race',
}: BarRaceProps) {
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const nF = frames.length
  const last = Math.max(0, nF - 1)
  const [startPlaying] = useState(() => autoplay && nF > 1 && !reduceMotion())
  const [t, setT] = useState(() => (startPlaying ? 0 : clamp(initialFrame ?? last, 0, last)))
  const [playing, setPlaying] = useState(startPlaying)
  const tRef = useRef(t)
  useEffect(() => {
    tRef.current = t
  }, [t])

  const gs = useMemo(() => (groups ?? []).map((g, i) => ({ ...g, color: g.color ?? PALETTE[i % PALETTE.length] })), [groups])
  const colorOf = (it: BarRaceItem, i: number) => it.color ?? gs.find((g) => g.id === it.group)?.color ?? (gs.length ? 'var(--fg-3)' : PALETTE[i % PALETTE.length])
  const all = items.flatMap((it) => it.values.map(val))
  const vf = valueFormat(f, unit, all, format)

  /* ---- playback ---- */
  useEffect(() => {
    if (!playing) return
    if (reduceMotion()) {
      /* no gliding: hop a frame at a time */
      const id = window.setInterval(() => {
        const next = Math.floor(tRef.current) + 1
        if (next > last) {
          setPlaying(false)
          return
        }
        setT(next)
      }, frameMs)
      return () => window.clearInterval(id)
    }
    let raf = 0
    let prev = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(64, now - prev)
      prev = now
      const next = tRef.current + dt / frameMs
      if (next >= last) {
        setT(last)
        setPlaying(false)
        return
      }
      setT(next)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, frameMs, last])

  const toggle = () => {
    if (playing) return setPlaying(false)
    if (t >= last - 1e-6) setT(0)
    setPlaying(true)
  }
  const step = (d: number) => {
    setPlaying(false)
    setT((v) => clamp(d > 0 ? Math.floor(v + 1e-6) + d : Math.ceil(v - 1e-6) + d, 0, last))
  }
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === ' ' || e.key === 'k') toggle()
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1)
    else if (e.key === 'Home' || e.key === 'End') {
      setPlaying(false)
      setT(e.key === 'Home' ? 0 : last)
    } else return
    e.preventDefault()
  }

  /* ---- frame state ---- */
  const bars = raceFrame(items, t, top)
  const shown = Math.min(top, items.length)
  /* the axis follows the leader; values move continuously, so the axis does too */
  const lead = Math.max(0, ...bars.map((b) => b.value))
  const axisMax = lead > 0 ? lead * 1.04 : 1

  /* ---- geometry ---- */
  const labelPx = 12
  const widestLabel = Math.max(0, ...items.map((it) => textW(it.label, labelPx, 500)))
  const labelW = Math.min(Math.max(70, widestLabel + 16), Math.max(90, width * 0.26))
  const x0 = labelW
  const valueRoom = Math.max(46, textW(vf.short(Math.max(0, ...all)), 12, 600) + 16)
  const x1 = Math.max(x0 + 40, width - valueRoom)
  const axisTop = 22
  const plotTop = axisTop + 10
  const H = plotTop + shown * rowHeight + 6
  const sx = (v: number) => x0 + ((x1 - x0) * Math.max(0, v)) / axisMax
  const ticks = niceTicks(0, axisMax, Math.max(2, Math.min(6, Math.floor((x1 - x0) / 110)))).filter((v) => v <= axisMax + 1e-9)
  const barH = Math.max(8, rowHeight - 9)
  const frameIx = Math.round(t)
  const frameLabel = frames[frameIx] ?? ''
  const bigPx = clamp(Math.min(width * 0.12, H * 0.32), 36, 112)

  const tableRows = useMemo(() => barRaceToRows(frames, items, groups), [frames, items, groups])
  if (!items.length || !nF) {
    return (
      <div role="status" className="flex w-full items-center justify-center rounded-xl border border-dashed border-border-strong text-[12.5px] text-fg-3" style={{ height: 200 }}>
        {emptyLabel}
      </div>
    )
  }

  const leader = bars[0] ? items[bars[0].index] : null
  const live = leader ? `${frameLabel}: ${leader.label} leads with ${vf.value(bars[0].value)}.` : ''
  const pct = last ? (t / last) * 100 : 100

  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      {legend && gs.length > 0 && <ChartLegend className="mb-3" items={gs.map((g) => ({ id: g.id, label: g.label, color: g.color, mark: 'bar' }))} />}
      <div
        ref={ref}
        tabIndex={0}
        onKeyDown={onKey}
        role="group"
        aria-roledescription="animated ranking"
        aria-label={`${ariaLabel}. ${items.length} items over ${nF} frames, top ${shown} shown. Space plays or pauses, the arrow keys step a frame.`}
        className={cn('relative w-full', PLOT_FOCUS)}
        style={{ height: H }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {legend && gs.length > 0 && exportLegend(gs.map((g) => ({ label: g.label, color: g.color })))}
            {/* the frame, large, behind everything */}
            <text x={x1 - 4} y={H - 16} textAnchor="end" className="num font-semibold tracking-[-0.04em]" style={{ fontSize: bigPx, fill: 'var(--fg)', fillOpacity: 0.085 }}>
              {frameLabel}
            </text>
            {/* value axis on top */}
            <g>
              {ticks.map((v) => {
                const xx = crisp(sx(v))
                const fadeIn = clamp((x1 - xx) / 40, 0, 1)
                return (
                  <g key={v} opacity={fadeIn}>
                    <line x1={xx} x2={xx} y1={axisTop + 4} y2={H} stroke={v === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={v === 0 ? undefined : '3 4'} />
                    <text x={xx} y={axisTop - 4} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                      {vf.axis(ticks)(v)}
                    </text>
                  </g>
                )
              })}
            </g>
            {/* bars */}
            {bars.map((b) => {
              const it = items[b.index]
              const c = colorOf(it, b.index)
              const yy = plotTop + b.position * rowHeight + (rowHeight - barH) / 2
              const w = Math.max(0, sx(b.value) - x0)
              const op = clamp(b.presence, 0, 1)
              const label = truncate(it.label, labelW - 14, labelPx, 500)
              const isLead = b.position < 0.5
              return (
                <g key={it.id} opacity={op} transform={`translate(0 ${yy.toFixed(2)})`}>
                  <path d={barPath(x0, 0, w, barH, 4, 'right')} fill={c} fillOpacity={0.9} />
                  {w > 30 && <rect x={x0} y={0} width={Math.min(w, 3)} height={barH} fill="var(--fg)" fillOpacity={0.12} />}
                  <text x={x0 - 10} y={barH / 2 + 4.2} textAnchor="end" className={cn('text-[12px]', isLead ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}>
                    {label}
                  </text>
                  <text x={x0 + w + 8} y={barH / 2 + 4.2} className="num fill-fg text-[12px] font-semibold">
                    {vf.short(b.value)}
                  </text>
                </g>
              )
            })}
          </svg>
        )}
        <div className="sr-only" aria-live="polite">
          {playing ? '' : live}
        </div>
      </div>

      {/* transport */}
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? 'Pause' : t >= last - 1e-6 ? 'Replay from the start' : 'Play'}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-invert text-invert-fg shadow-sm transition-transform hover:scale-105 active:scale-95"
        >
          {playing ? <Pause className="size-3.5" fill="currentColor" strokeWidth={0} /> : t >= last - 1e-6 ? <RotateCcw className="size-3.5" strokeWidth={2.4} /> : <Play className="ml-0.5 size-3.5" fill="currentColor" strokeWidth={0} />}
        </button>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[color-mix(in_oklab,var(--fg)_10%,transparent)]">
            <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-between px-[1px]">
            {frames.map((fr, k) => (
              <span key={fr + k} className={cn('size-1 rounded-full', k <= t + 1e-6 ? 'bg-accent-fg/80' : 'bg-fg-4')} style={{ opacity: nF > 40 ? 0 : 1 }} />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={last}
            step={0.001}
            value={t}
            aria-label="Frame"
            aria-valuetext={frameLabel}
            onChange={(e) => {
              setPlaying(false)
              setT(+e.currentTarget.value)
            }}
            onPointerUp={() => setT((v) => Math.round(v))}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                step(e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1)
              }
            }}
            className="race-range relative block h-6 w-full cursor-pointer appearance-none bg-transparent outline-none [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-surface [&::-moz-range-thumb]:bg-fg [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-surface [&::-webkit-slider-thumb]:bg-fg [&::-webkit-slider-thumb]:shadow focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-accent"
          />
        </div>
        <div className="flex w-[7.5rem] shrink-0 justify-end gap-1.5 text-[11.5px] text-fg-3">
          <span className="num">{frames[0]}</span>
          <span>–</span>
          <span className="num">{frames[last]}</span>
        </div>
      </div>
      <ChartDataTable
        caption={`${ariaLabel}: ${valueLabel} by frame`}
        columns={Object.keys(tableRows[0] ?? {}).map((key) => ({
          key,
          label: key === 'item' ? 'Item' : key === 'group' ? 'Group' : key,
          align: key === 'item' || key === 'group' ? ('left' as const) : ('right' as const),
          format: key === 'item' || key === 'group' ? undefined : (v: unknown) => vf.value(v as number),
        }))}
        rows={tableRows}
      />
    </figure>
  )
}
