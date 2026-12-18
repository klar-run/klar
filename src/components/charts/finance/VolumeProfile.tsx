import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ringRect } from '../bi/interaction'
import { ExportMirror } from '../science/parts'
import { AxisTag, Stat, Tip } from './parts'
import { clamp, compact, day, decimalsFor, fixed, MONTHS, mix, niceStep, plotPointer, scale, signed, stepKey, ticks } from './util'

/** One intraday bar. `t` is an ISO date-time ('2026-12-07T09:15'); its date is the session. */
export interface ProfileBar {
  t: string
  o: number
  h: number
  l: number
  c: number
  /** Volume traded in the bar. */
  v: number
  /** Volume that traded at the ask (aggressive buys), when known. Otherwise estimated from where the bar closed in its range. */
  buy?: number
}

/** One price row of a volume profile. */
export interface ProfileBin {
  /** Lower edge (inclusive). */
  lo: number
  /** Upper edge (exclusive). */
  hi: number
  volume: number
  buy: number
  sell: number
}

export interface VolumeProfileModel {
  bins: ProfileBin[]
  total: number
  /** Index of the point of control (the row with the most volume); −1 when empty. */
  poc: number
  /** Value area rows, inclusive indices. */
  vaLo: number
  vaHi: number
  /** Value area low and high prices (lower edge of the lowest row, upper edge of the highest). */
  val: number
  vah: number
  /** Volume inside the value area. */
  vaVolume: number
}

export type ProfileMode = 'visible' | 'session'

export interface VolumeProfileProps {
  data: ProfileBar[]
  /** 'visible': one profile of the whole range beside the price; 'session': a profile inside every session. */
  mode?: ProfileMode
  /** Price step of a profile row. Default: a nice step giving about `rows` rows. */
  step?: number
  rows?: number
  /** Share of volume in the value area (default 0.7). */
  valueArea?: number
  /** Session key of a bar (default: its date). */
  session?: (bar: ProfileBar) => string
  /** Total height including the readout strip and legend. */
  height?: number
  symbol?: string
  stats?: boolean
  legend?: boolean
  format?: (v: number) => string
  formatVolume?: (v: number) => string
  upColor?: string
  downColor?: string
  /** Colour of the point of control and the value area (default amber, clear of the candle colours). */
  pocColor?: string
  /** BCP 47 locale for numbers (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of the profile. */
  ariaLabel?: string
  className?: string
}

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/** Share of a bar's volume bought: `buy / v` when given, else the close's location in the range (0.5 for a flat bar). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function buyShare(b: ProfileBar) {
  if (b.buy != null && b.v > 0) return clamp(b.buy / b.v, 0, 1)
  return b.h > b.l ? clamp((b.c - b.l) / (b.h - b.l), 0, 1) : 0.5
}

/** A nice row step for a price range split into about `rows` rows. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export const profileStep = (lo: number, hi: number, rows = 48) => niceStep(Math.max(hi - lo, Math.abs(hi) * 1e-4, 1e-9), rows)

/**
 * Volume at price: every bar's volume is spread evenly over its high–low range and
 * shared between the rows it overlaps in proportion to the overlap (a bar with no
 * range puts it all in its row). Rows are `step` wide from `origin`, covering `count`.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function volumeAtPrice(bars: ProfileBar[], { step, origin, count }: { step: number; origin: number; count: number }): ProfileBin[] {
  const bins: ProfileBin[] = Array.from({ length: count }, (_, k) => ({ lo: origin + k * step, hi: origin + (k + 1) * step, volume: 0, buy: 0, sell: 0 }))
  const idx = (p: number) => clamp(Math.floor((p - origin) / step + 1e-9), 0, count - 1)
  for (const b of bars) {
    if (!(b.v > 0)) continue
    const share = buyShare(b)
    const add = (k: number, v: number) => {
      bins[k].volume += v
      bins[k].buy += v * share
      bins[k].sell += v * (1 - share)
    }
    const span = b.h - b.l
    if (span <= 0) {
      add(idx(b.c), b.v)
      continue
    }
    const k0 = idx(b.l)
    const k1 = idx(b.h - span * 1e-9)
    for (let k = k0; k <= k1; k++) {
      const ov = Math.min(b.h, bins[k].hi) - Math.max(b.l, bins[k].lo)
      if (ov > 0) add(k, (b.v * ov) / span)
    }
  }
  return bins
}

/** Row with the most volume; ties go to the row nearest the middle of the traded rows, then the lower. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function pointOfControl(volumes: number[]) {
  const traded = volumes.flatMap((v, i) => (v > 0 ? [i] : []))
  if (!traded.length) return -1
  const mid = (traded[0] + traded[traded.length - 1]) / 2
  let best = traded[0]
  for (const i of traded) {
    const v = volumes[i]
    const bv = volumes[best]
    if (v > bv + 1e-12 * Math.max(1, bv) || (Math.abs(v - bv) <= 1e-12 * Math.max(1, bv) && Math.abs(i - mid) < Math.abs(best - mid))) best = i
  }
  return best
}

/**
 * The value area, the CBOT way: start at the point of control and, until `share` of the
 * volume is inside, compare the next two rows above with the next two below and take in
 * the pair with more volume (above on a tie). Returns the inclusive row range.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function valueAreaRange(volumes: number[], poc: number, share = 0.7) {
  const n = volumes.length
  if (poc < 0 || poc >= n) return { lo: -1, hi: -1, volume: 0 }
  const total = volumes.reduce((s, v) => s + v, 0)
  const target = share * total
  let lo = poc
  let hi = poc
  let acc = volumes[poc]
  while (acc < target - 1e-9 * total && (lo > 0 || hi < n - 1)) {
    const upN = Math.min(2, n - 1 - hi)
    const dnN = Math.min(2, lo)
    let up = 0
    let dn = 0
    for (let k = 1; k <= upN; k++) up += volumes[hi + k]
    for (let k = 1; k <= dnN; k++) dn += volumes[lo - k]
    if (upN > 0 && (up >= dn || dnN === 0)) {
      hi += upN
      acc += up
    } else {
      lo -= dnN
      acc += dn
    }
  }
  return { lo, hi, volume: acc }
}

/** The full profile of a set of bars on a shared row grid. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function volumeProfile(bars: ProfileBar[], grid: { step: number; origin: number; count: number }, share = 0.7): VolumeProfileModel {
  const bins = volumeAtPrice(bars, grid)
  const vols = bins.map((b) => b.volume)
  const poc = pointOfControl(vols)
  const va = valueAreaRange(vols, poc, share)
  return {
    bins,
    total: vols.reduce((s, v) => s + v, 0),
    poc,
    vaLo: va.lo,
    vaHi: va.hi,
    val: va.lo >= 0 ? bins[va.lo].lo : NaN,
    vah: va.hi >= 0 ? bins[va.hi].hi : NaN,
    vaVolume: va.volume,
  }
}

/** Row grid for a set of bars: a nice step and an origin on a multiple of it. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function profileGrid(bars: ProfileBar[], step?: number, rows = 48) {
  if (!bars.length) return { step: step ?? 1, origin: 0, count: 0 }
  let lo = Infinity
  let hi = -Infinity
  for (const b of bars) {
    if (b.l < lo) lo = b.l
    if (b.h > hi) hi = b.h
  }
  const s = step ?? profileStep(lo, hi, rows)
  const origin = Math.floor(lo / s + 1e-9) * s
  const count = Math.max(1, Math.ceil((hi - origin) / s - 1e-9) + (hi === origin ? 1 : 0))
  return { step: s, origin, count }
}

const defaultSession = (b: ProfileBar) => b.t.slice(0, 10)

/** Profile rows (price range, volume, buy, sell, value area and POC flags), for CSV and tables. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function volumeProfileToRows(bars: ProfileBar[], { step, rows = 48, valueArea = 0.7 }: { step?: number; rows?: number; valueArea?: number } = {}) {
  const grid = profileGrid(bars, step, rows)
  const p = volumeProfile(bars, grid, valueArea)
  const d = decimalsFor(grid.step)
  const r = (v: number) => Number(v.toFixed(d))
  return p.bins
    .map((b, i) => ({
      priceLow: r(b.lo),
      priceHigh: r(b.hi),
      volume: Math.round(b.volume),
      buy: Math.round(b.buy),
      sell: Math.round(b.sell),
      valueArea: i >= p.vaLo && i <= p.vaHi,
      poc: i === p.poc,
    }))
    .reverse()
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

const STRIP = 44
const LEG = 32
const padL = 6
const padR = 66
const padT = 12
const axisH = 34
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const timeOf = (t: string) => t.slice(11, 16)
const dayLabel = (s: string) => {
  const d = day(s)
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

/**
 * Volume profile: intraday candles with the volume traded at each price beside them, as
 * a horizontal histogram split into buying and selling. The point of control (the price
 * with the most volume) and the value area (the 70% of volume around it, built two rows
 * at a time the CBOT way) are drawn across the chart, with their prices tagged on the
 * axis. Show one profile for the whole visible range in a side panel, or a profile inside
 * every session, each with its own POC and value area.
 *
 * Data: `data` as intraday bars `{ t, o, h, l, c, v, buy? }` with `t` an ISO date-time.
 * Each bar's volume is spread evenly over its range; without `buy`, the buy share is
 * estimated from where the bar closed in its range. Comfortable with 50–1,000 bars.
 *
 * Interaction: hover or tap to read the bar under the pointer and the volume at the
 * price under it (in session mode, from that session's profile). Focus the chart and use
 * ←/→ to step bars (Shift for bigger steps), Home/End, Esc clears.
 */
export function VolumeProfile({
  data,
  mode = 'visible',
  step,
  rows = 48,
  valueArea = 0.7,
  session = defaultSession,
  height = 540,
  symbol,
  stats = true,
  legend = true,
  format: formatProp,
  formatVolume = (v: number) => compact(v),
  upColor = 'var(--green)',
  downColor = 'var(--red)',
  pocColor = 'var(--amber)',
  locale,
  ariaLabel,
  className,
}: VolumeProfileProps) {
  const [ref, { width }] = useMeasure()
  const stripRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ i: number; y: number } | null>(null)
  const [kbd, setKbd] = useState(false)

  const m = useMemo(() => {
    const grid = profileGrid(data, step, rows)
    const all = volumeProfile(data, grid, valueArea)
    const keys: string[] = []
    const groups = new Map<string, number[]>()
    data.forEach((b, i) => {
      const k = session(b)
      if (!groups.has(k)) {
        groups.set(k, [])
        keys.push(k)
      }
      groups.get(k)!.push(i)
    })
    const sessions = keys.map((k) => {
      const idx = groups.get(k)!
      return { key: k, first: idx[0], last: idx[idx.length - 1], profile: volumeProfile(idx.map((i) => data[i]), grid, valueArea) }
    })
    const sessionOf = data.map(() => 0)
    sessions.forEach((s, k) => {
      for (let i = s.first; i <= s.last; i++) sessionOf[i] = k
    })
    return { grid, all, sessions, sessionOf }
  }, [data, step, rows, valueArea, session])

  const dec = decimalsFor(m.grid.step)
  const fmtP = formatProp ?? ((v: number) => fixed(v, Math.max(2, dec), locale))

  const svgH = Math.max(200, height - (stats ? STRIP : 0) - (legend ? LEG : 0))
  const plotW = Math.max(0, width - padL - padR)
  const visible = mode === 'visible'
  const profW = visible ? Math.round(clamp(plotW * 0.24, 110, 260)) : 0
  const gap = visible ? 14 : 0
  const candW = Math.max(0, plotW - profW - gap)
  const plotB = svgH - axisH
  const profX = padL + candW + gap

  const n = data.length
  const slot = n ? candW / n : 0
  const cx = (i: number) => padL + slot * (i + 0.5)
  const bw = clamp(slot * 0.62, 1, 14)

  const lo = m.grid.origin
  const hi = m.grid.origin + m.grid.count * m.grid.step
  const pad = (hi - lo) * 0.03
  const y = scale(lo - pad, hi + pad, plotB, padT)
  const yInv = scale(plotB, padT, lo - pad, hi + pad)
  const rowH = Math.max(1, Math.abs(y(lo) - y(lo + m.grid.step)))
  const binAt = (price: number) => clamp(Math.floor((price - lo) / m.grid.step), 0, m.grid.count - 1)

  const buyFill = mix(upColor, 'var(--surface)', 58)
  const sellFill = mix(downColor, 'var(--surface)', 58)
  const vaFill = mix(pocColor, 'var(--surface)', 30)

  const ptr = plotPointer(
    width,
    (px, py) => {
      setKbd(false)
      if (!n || px < padL || px > padL + plotW || py < padT || py > plotB) return setHover(null)
      const i = clamp(Math.floor((Math.min(px, padL + candW - 0.01) - padL) / (slot || 1)), 0, n - 1)
      setHover({ i, y: py })
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    const next = stepKey(e, hover?.i ?? null, n, { big: 10, from: n - 1 })
    if (next === undefined) return
    e.preventDefault()
    setKbd(next != null)
    setHover(next == null ? null : { i: next, y: y(data[next].c) })
  }

  const last = data[n - 1]
  const first = data[0]
  const change = last && first ? (last.c - first.o) / first.o : 0
  const P = m.all

  /* The profile the hovered price is read from. */
  const hBar = hover ? data[hover.i] : null
  const hPrice = hover ? clamp(yInv(hover.y), lo, hi - 1e-9) : null
  const hProfile = hover ? (visible ? P : m.sessions[m.sessionOf[hover.i]].profile) : null
  const hBinIdx = hPrice != null ? binAt(hPrice) : -1
  const hBin = hProfile && hBinIdx >= 0 ? hProfile.bins[hBinIdx] : null

  const name =
    ariaLabel ??
    `Volume profile${symbol ? ` of ${symbol}` : ''} over ${m.sessions.length} sessions; point of control ${P.poc >= 0 ? fmtP((P.bins[P.poc].lo + P.bins[P.poc].hi) / 2) : 'n/a'}, value area ${fmtP(P.val)} to ${fmtP(P.vah)}`

  const yTicks = ticks(lo - pad, hi + pad, Math.max(3, Math.floor((plotB - padT) / 52)))
  const pocPrice = (p: VolumeProfileModel) => (p.poc >= 0 ? (p.bins[p.poc].lo + p.bins[p.poc].hi) / 2 : NaN)

  /* Axis tags (POC, VAH, VAL, last or hovered price) win over tick labels. */
  const tagYs = [...(visible && P.vaLo >= 0 ? [y(P.vah), y(P.val), y(pocPrice(P))] : []), ...(hover ? [hover.y] : last ? [y(last.c)] : [])]

  /* Bars of one profile, growing right from x0 with max length len. */
  const profileBars = (p: VolumeProfileModel, x0: number, len: number, key: string, faint = false) => {
    const max = p.bins.reduce((a, b) => Math.max(a, b.volume), 0) || 1
    return (
      <g key={key}>
        {p.bins.map((b, k) => {
          if (b.volume <= 0) return null
          const inVa = k >= p.vaLo && k <= p.vaHi
          const L = (b.volume / max) * len
          const Lb = (b.buy / max) * len
          const top = y(b.hi) + (rowH > 3 ? 0.5 : 0)
          const h = Math.max(0.8, rowH - (rowH > 3 ? 1 : 0))
          const op = (inVa ? 1 : 0.42) * (faint ? 0.75 : 1)
          const isPoc = k === p.poc
          return (
            <g key={k} opacity={op}>
              <rect x={x0} y={top} width={Lb} height={h} fill={buyFill} />
              <rect x={x0 + Lb} y={top} width={Math.max(0, L - Lb)} height={h} fill={sellFill} />
              {isPoc && <rect x={x0} y={top - 0.5} width={L} height={h + 1} fill="none" stroke={pocColor} strokeWidth={1.5} />}
            </g>
          )
        })}
      </g>
    )
  }

  /* Hour ticks along the session axis. */
  const hourTicks = useMemo(() => {
    const out: number[] = []
    data.forEach((b, i) => {
      if (i && b.t.slice(14, 16) === '00' && Number(b.t.slice(11, 13)) % 2 === 0 && session(data[i - 1]) === session(b)) out.push(i)
    })
    return out
  }, [data, session])

  return (
    <div className={cn('relative flex flex-col', className)}>
      {stats && (
        <div ref={stripRef} className="mb-2.5 flex min-h-[34px] flex-wrap items-center gap-x-5 gap-y-1 border-b border-border pb-2">
          {symbol && last && (
            <span className="inline-flex items-baseline gap-2">
              <span className="text-[12.5px] font-semibold text-fg">{symbol}</span>
              <span className="num text-[12.5px] font-medium text-fg">{fmtP(last.c)}</span>
              <span className="num text-[12px] font-medium" style={{ color: change >= 0 ? upColor : downColor }}>
                {signed(change * 100, 2, '%', locale)}
              </span>
            </span>
          )}
          <Stat label="POC" color={pocColor}>
            {fmtP(pocPrice(P))}
          </Stat>
          <Stat label="VAH">{fmtP(P.vah)}</Stat>
          <Stat label="VAL">{fmtP(P.val)}</Stat>
          <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
            <Stat label={`Value area ${Math.round(valueArea * 100)}%`}>{formatVolume(P.vaVolume)}</Stat>
            <Stat label="Volume">{formatVolume(P.total)}</Stat>
          </span>
        </div>
      )}

      <div
        ref={ref}
        role="img"
        aria-label={name}
        tabIndex={0}
        className="relative w-full outline-none"
        {...ptr}
        style={{ ...ptr.style, height: svgH, cursor: 'crosshair' }}
        onKeyDown={onKey}
        onBlur={() => {
          setHover(null)
          setKbd(false)
        }}
      >
        {width > 0 && plotW > 0 && n > 0 && (
          <svg width={width} height={svgH} className="block">
            {/* grid */}
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} stroke="var(--border)" strokeDasharray="2 4" />
                {!tagYs.some((ty) => Math.abs(ty - y(t)) < 14) && (
                  <text x={padL + plotW + 8} y={y(t) + 3.8} className="num fill-fg-3 text-[11px]">
                    {fixed(t, decimalsFor(niceStep(hi - lo, 6)), locale)}
                  </text>
                )}
              </g>
            ))}

            {/* sessions: separators, labels, and (session mode) their own profiles */}
            {m.sessions.map((s, k) => {
              const x0 = padL + slot * s.first
              const x1 = padL + slot * (s.last + 1)
              const p = s.profile
              return (
                <g key={s.key}>
                  {k > 0 && <line x1={Math.round(x0) + 0.5} x2={Math.round(x0) + 0.5} y1={padT} y2={plotB + 30} stroke="var(--border-strong)" />}
                  {!visible && (
                    <g pointerEvents="none">
                      {p.vaLo >= 0 && <rect x={x0} y={y(p.vah)} width={x1 - x0} height={y(p.val) - y(p.vah)} fill={pocColor} fillOpacity={0.07} />}
                      {profileBars(p, x0 + 1, (x1 - x0) * 0.62, `p${k}`, true)}
                      {p.poc >= 0 && <line x1={x0} x2={x1} y1={y(pocPrice(p))} y2={y(pocPrice(p))} stroke={pocColor} strokeWidth={1.5} />}
                      {p.vaLo >= 0 && (
                        <>
                          <line x1={x0} x2={x1} y1={y(p.vah)} y2={y(p.vah)} stroke={pocColor} strokeOpacity={0.7} strokeDasharray="3 3" />
                          <line x1={x0} x2={x1} y1={y(p.val)} y2={y(p.val)} stroke={pocColor} strokeOpacity={0.7} strokeDasharray="3 3" />
                        </>
                      )}
                    </g>
                  )}
                  <text x={(x0 + x1) / 2} y={plotB + 28} textAnchor="middle" className="fill-fg-2 text-[11px] font-medium">
                    {/^\d{4}-\d{2}-\d{2}$/.test(s.key) ? dayLabel(s.key) : s.key}
                  </text>
                </g>
              )
            })}

            {/* visible range: value area band, POC, VAH and VAL across the candles */}
            {visible && P.vaLo >= 0 && (
              <g pointerEvents="none">
                <rect x={padL} y={y(P.vah)} width={plotW} height={y(P.val) - y(P.vah)} fill={pocColor} fillOpacity={0.08} />
                <line x1={padL} x2={padL + plotW} y1={y(P.vah)} y2={y(P.vah)} stroke={pocColor} strokeOpacity={0.75} strokeDasharray="4 3" />
                <line x1={padL} x2={padL + plotW} y1={y(P.val)} y2={y(P.val)} stroke={pocColor} strokeOpacity={0.75} strokeDasharray="4 3" />
              </g>
            )}

            {/* candles */}
            {data.map((d, i) => {
              const up = d.c >= d.o
              const col = up ? upColor : downColor
              const top = y(Math.max(d.o, d.c))
              const bh = Math.max(1, Math.abs(y(d.o) - y(d.c)))
              return (
                <g key={i} pointerEvents="none">
                  <line x1={cx(i)} x2={cx(i)} y1={y(d.h)} y2={y(d.l)} stroke={col} strokeWidth={1} />
                  <rect x={cx(i) - bw / 2} y={top} width={bw} height={bh} fill={col} rx={bw > 4 ? 0.8 : 0} />
                </g>
              )
            })}

            {visible && P.poc >= 0 && (
              <line x1={padL} x2={padL + plotW} y1={y(pocPrice(P))} y2={y(pocPrice(P))} stroke={pocColor} strokeWidth={1.75} pointerEvents="none" />
            )}

            {/* visible range profile panel */}
            {visible && (
              <g pointerEvents="none">
                <line x1={profX - 0.5} x2={profX - 0.5} y1={padT} y2={plotB} stroke="var(--border-strong)" />
                {profileBars(P, profX, profW - 4, 'all')}
                {P.poc >= 0 && (
                  <text x={profX + profW - 4} y={y(pocPrice(P)) - 6} textAnchor="end" className="num fill-fg text-[10.5px] font-semibold" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                    {formatVolume(P.bins[P.poc].volume)}
                  </text>
                )}
                <text x={profX} y={plotB + 28} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                  Volume at price
                </text>
              </g>
            )}

            {/* time axis */}
            <line x1={padL} x2={padL + plotW} y1={plotB + 0.5} y2={plotB + 0.5} stroke="var(--border-strong)" />
            {slot * 4 > 18 &&
              hourTicks.map((i) => (
                <g key={i}>
                  <line x1={padL + slot * i} x2={padL + slot * i} y1={plotB} y2={plotB + 4} stroke="var(--fg-4)" />
                  {slot * 8 > 36 && (
                    <text x={padL + slot * i} y={plotB + 14} textAnchor="middle" className="num fill-fg-3 text-[10px]">
                      {timeOf(data[i].t)}
                    </text>
                  )}
                </g>
              ))}

            {/* axis tags */}
            {visible && P.vaLo >= 0 && (
              <>
                <AxisTag x={padL + plotW + 2} y={y(P.vah)} text={fmtP(P.vah)} fill={vaFill} color="var(--fg)" w={padR - 4} />
                <AxisTag x={padL + plotW + 2} y={y(P.val)} text={fmtP(P.val)} fill={vaFill} color="var(--fg)" w={padR - 4} />
                <AxisTag x={padL + plotW + 2} y={y(pocPrice(P))} text={fmtP(pocPrice(P))} fill={pocColor} color="#1a1300" w={padR - 4} />
              </>
            )}
            {!hover && last && <AxisTag x={padL + plotW + 2} y={y(last.c)} text={fmtP(last.c)} fill={last.c >= last.o ? upColor : downColor} w={padR - 4} />}

            {/* crosshair */}
            {hover && hBar && hPrice != null && (
              <g pointerEvents="none">
                <rect x={cx(hover.i) - slot / 2} y={padT} width={slot} height={plotB - padT} fill="var(--fg)" opacity={0.06} />
                {kbd && <rect {...ringRect(cx(hover.i) - Math.max(bw, 4) / 2 - 1, y(hBar.h) - 2, Math.max(bw, 4) + 2, y(hBar.l) - y(hBar.h) + 4)} />}
                <line x1={cx(hover.i)} x2={cx(hover.i)} y1={padT} y2={plotB} stroke="var(--fg-3)" strokeDasharray="3 3" />
                <line x1={padL} x2={padL + plotW} y1={hover.y} y2={hover.y} stroke="var(--fg-3)" strokeDasharray="3 3" />
                {hBin && <rect x={visible ? profX : padL + slot * m.sessions[m.sessionOf[hover.i]].first} y={y(hBin.hi)} width={visible ? profW : slot * (m.sessions[m.sessionOf[hover.i]].last - m.sessions[m.sessionOf[hover.i]].first + 1)} height={rowH} fill="none" stroke="var(--fg)" strokeWidth={1} />}
                <AxisTag x={padL + plotW + 2} y={hover.y} text={fmtP(hPrice)} fill="var(--fg)" w={padR - 4} />
                <AxisTag x={clamp(cx(hover.i), padL + 22, padL + plotW - 22)} y={plotB + 12} text={timeOf(hBar.t)} fill="var(--fg)" align="center" />
              </g>
            )}
          </svg>
        )}
        {hover && hBar && width > 0 && (
          <Tip
            x={cx(hover.i)}
            y={hover.y}
            width={visible ? profX - 8 : width - padR}
            w={210}
            title={`${/^\d{4}-\d{2}-\d{2}/.test(hBar.t) ? dayLabel(hBar.t.slice(0, 10)) : ''} ${timeOf(hBar.t)}`}
            rows={[
              { label: 'Open', value: fmtP(hBar.o) },
              { label: 'High', value: fmtP(hBar.h) },
              { label: 'Low', value: fmtP(hBar.l) },
              { label: 'Close', value: fmtP(hBar.c), color: hBar.c >= hBar.o ? upColor : downColor, strong: true },
              { label: 'Volume', value: formatVolume(hBar.v) },
            ]}
            footer={
              hBin && hProfile ? (
                <div className="flex flex-col gap-0.5">
                  <span className="flex justify-between gap-2">
                    <span>
                      {fmtP(hBin.lo)}–{fmtP(hBin.hi)} {visible ? '' : '· session'}
                    </span>
                    <span className="num text-fg">{formatVolume(hBin.volume)}</span>
                  </span>
                  <span className="flex justify-between gap-2">
                    <span>{hBinIdx === hProfile.poc ? 'Point of control' : hBinIdx >= hProfile.vaLo && hBinIdx <= hProfile.vaHi ? 'In the value area' : 'Outside the value area'}</span>
                    <span className="num">{hBin.volume > 0 ? `${Math.round((hBin.buy / hBin.volume) * 100)}% buy` : '–'}</span>
                  </span>
                </div>
              ) : undefined
            }
          />
        )}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-fg-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3 rounded-[2px]" style={{ background: buyFill }} />
            Bought at the ask
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3 rounded-[2px]" style={{ background: sellFill }} />
            Sold at the bid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-full" style={{ background: pocColor }} />
            Point of control
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3.5 rounded-[2px] border-y border-dashed" style={{ borderColor: pocColor, background: `color-mix(in oklab, ${pocColor} 14%, transparent)` }} />
            Value area {Math.round(valueArea * 100)}%
          </span>
          <span className="ml-auto text-[11px] text-fg-3">
            Row {fmtP(m.grid.step)} · {m.sessions.length} sessions · {n} bars
          </span>
        </div>
      )}
      {stats && width > 0 && <ExportMirror target={stripRef} />}
      {legend && width > 0 && <ExportMirror target={legendRef} />}
      {hover && hBar && (
        <div className="sr-only" aria-live="polite">
          {`${hBar.t}: open ${fmtP(hBar.o)}, high ${fmtP(hBar.h)}, low ${fmtP(hBar.l)}, close ${fmtP(hBar.c)}, volume ${formatVolume(hBar.v)}`}
        </div>
      )}
      <ChartDataTable
        caption={`Volume at price${symbol ? ` for ${symbol}` : ''}, highest price first`}
        columns={[
          { key: 'priceLow', label: 'From', format: (v) => fmtP(Number(v)) },
          { key: 'priceHigh', label: 'To', format: (v) => fmtP(Number(v)) },
          { key: 'volume', label: 'Volume', format: (v) => formatVolume(Number(v)) },
          { key: 'buy', label: 'Buy', format: (v) => formatVolume(Number(v)) },
          { key: 'sell', label: 'Sell', format: (v) => formatVolume(Number(v)) },
          { key: 'valueArea', label: 'Value area', format: (v) => (v ? 'Yes' : '') },
          { key: 'poc', label: 'POC', format: (v) => (v ? 'POC' : '') },
        ]}
        rows={volumeProfileToRows(data, { step: m.grid.step, valueArea })}
      />
    </div>
  )
}
