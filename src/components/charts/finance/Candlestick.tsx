import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ringRect } from '../bi/interaction'
import { AxisTag, Stat } from './parts'
import { clamp, compact, day, decimalsFor, fixed, fmtDate, monthLabel, niceStep, plotPointer, scale, signed, stepKey, ticks } from './util'

/** One trading session. `t` is an ISO date (YYYY-MM-DD). */
export interface Candle {
  t: string
  o: number
  h: number
  l: number
  c: number
  /** Shares (or contracts) traded. */
  v: number
}

export interface MovingAverage {
  period: number
  color?: string
}

export interface CandlestickProps {
  data: Candle[]
  /** Total height including the readout strip. */
  height?: number
  /** Ticker shown in the readout strip. */
  symbol?: string
  /** Simple moving averages drawn over price. Numbers or { period, color }. */
  ma?: (number | MovingAverage)[]
  /** Bollinger band: true for 20-period ±2σ. */
  bollinger?: boolean | { period?: number; k?: number }
  /** Up candles drawn as outlines, down candles filled (classic hollow style). */
  hollow?: boolean
  /** Volume pane below the price pane. */
  volume?: boolean
  /** Last-price tag pinned to the right axis. */
  lastPrice?: boolean
  /** Period high / low call-outs. */
  extremes?: boolean
  format?: (v: number) => string
  formatVolume?: (v: number) => string
  upColor?: string
  downColor?: string
  /** BCP 47 locale for numbers and dates (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of the period and last price. */
  ariaLabel?: string
  className?: string
}

const MA_COLORS = ['var(--amber)', 'var(--sky)', 'var(--violet)', 'var(--pink)']

/** Above this many sessions, candles are aggregated into multi-session bars. */
const MAX_CANDLES = 1500

const STRIP = 34
const padL = 6
const padR = 66
const padT = 14
const axisH = 24

const isUp = (d: Candle) => d.c >= d.o
const defaultVolume = (v: number) => compact(v)

/** Merges consecutive sessions `k` at a time: first open, max high, min low, last close, summed volume. */
function aggregate(data: Candle[], k: number): Candle[] {
  const out: Candle[] = []
  for (let i = 0; i < data.length; i += k) {
    const g = data.slice(i, i + k)
    let h = -Infinity
    let l = Infinity
    let v = 0
    for (const d of g) {
      if (d.h > h) h = d.h
      if (d.l < l) l = d.l
      v += d.v
    }
    out.push({ t: g[0].t, o: g[0].o, h, l, c: g[g.length - 1].c, v })
  }
  return out
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function candlestickToRows(data: Candle[]) {
  return data.map((d) => ({ date: d.t, open: d.o, high: d.h, low: d.l, close: d.c, volume: d.v }))
}

function sma(xs: number[], n: number) {
  const out: (number | null)[] = []
  let s = 0
  for (let i = 0; i < xs.length; i++) {
    s += xs[i]
    if (i >= n) s -= xs[i - n]
    out.push(i >= n - 1 ? s / n : null)
  }
  return out
}

function pathOf(vals: (number | null)[], x: (i: number) => number, y: (v: number) => number) {
  let d = ''
  let pen = false
  vals.forEach((v, i) => {
    if (v == null) return (pen = false)
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
    pen = true
  })
  return d
}

/**
 * Candlestick chart: OHLC candles with a volume pane on a shared session axis,
 * moving-average overlays, an optional Bollinger band, a crosshair that drives
 * an OHLC / change / volume readout strip, and a last-price tag on the right axis.
 * Data: `Candle[]`, one per trading session, oldest first.
 *
 * Size: comfortable to ~1,500 sessions (one SVG group per candle). Longer inputs
 * are aggregated into multi-session candles (noted on the chart) so the
 * chart stays responsive at 50k+ sessions.
 *
 * Keyboard: focus the plot, ←/→ step sessions (Shift ×5), Home/End, Esc clears.
 * Touch: tap a session to read it; drag sideways to scrub.
 */
export function Candlestick({
  data: input,
  height = 440,
  symbol,
  ma = [20, 50],
  bollinger = false,
  hollow = false,
  volume = true,
  lastPrice = true,
  extremes = true,
  format,
  formatVolume = defaultVolume,
  upColor = 'var(--green)',
  downColor = 'var(--red)',
  locale,
  ariaLabel,
  className,
}: CandlestickProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<{ i: number; y: number | null } | null>(null)
  const [kbd, setKbd] = useState(false)
  const per = input.length > MAX_CANDLES ? Math.ceil(input.length / MAX_CANDLES) : 1
  const data = useMemo(() => (per > 1 ? aggregate(input, per) : input), [input, per])

  const svgH = height - STRIP
  const gap = volume ? 12 : 0
  const volH = volume ? Math.round((svgH - padT - axisH) * 0.2) : 0
  const priceH = svgH - padT - axisH - gap - volH
  const plotW = Math.max(0, width - padL - padR)
  const n = data.length

  const mas = useMemo(
    () =>
      ma.map((m, k) => {
        const spec = typeof m === 'number' ? { period: m } : m
        return { ...spec, color: spec.color ?? MA_COLORS[k % MA_COLORS.length], vals: sma(data.map((d) => d.c), spec.period) }
      }),
    [ma, data],
  )

  const band = useMemo(() => {
    if (!bollinger) return null
    const { period = 20, k = 2 } = bollinger === true ? {} : bollinger
    const closes = data.map((d) => d.c)
    const mid = sma(closes, period)
    const up: (number | null)[] = []
    const lo: (number | null)[] = []
    mid.forEach((m, i) => {
      if (m == null) return up.push(null), lo.push(null)
      let s = 0
      for (let j = i - period + 1; j <= i; j++) s += (closes[j] - m) ** 2
      const sd = Math.sqrt(s / period)
      up.push(m + k * sd)
      lo.push(m - k * sd)
    })
    return { mid, up, lo, period, k }
  }, [bollinger, data])

  const dom = useMemo(() => {
    let lo = Infinity
    let hi = -Infinity
    let hiI = 0
    let loI = 0
    let vmax = -Infinity
    data.forEach((d, i) => {
      if (d.h > hi) {
        hi = d.h
        hiI = i
      }
      if (d.l < lo) {
        lo = d.l
        loI = i
      }
      if (d.v > vmax) vmax = d.v
    })
    let pLo = lo
    let pHi = hi
    if (band) {
      for (const v of band.lo) if (v != null && v < pLo) pLo = v
      for (const v of band.up) if (v != null && v > pHi) pHi = v
    }
    const pad = (pHi - pLo) * 0.07
    return { lo: pLo - pad, hi: pHi + pad, high: hi, low: lo, hiI, loI, vmax }
  }, [data, band])

  const step = niceStep(dom.hi - dom.lo, 6)
  const dec = Math.max(2, decimalsFor(step))
  const fmtP = format ?? ((v: number) => fixed(v, dec, locale))
  const fmtAxis = format ?? ((v: number) => fixed(v, decimalsFor(step), locale))
  const fmtV = (v: number) => (locale && formatVolume === defaultVolume ? compact(v, 1, locale) : formatVolume(v))
  const fmtD = (t: string) => fmtDate(t, true, locale)

  const bw = plotW / Math.max(1, n)
  const cx = (i: number) => Math.round(padL + bw * (i + 0.5)) + 0.5
  const y = scale(dom.lo, dom.hi, padT + priceH, padT)
  const yInv = scale(padT + priceH, padT, dom.lo, dom.hi)
  const volTop = padT + priceH + gap
  const vy = scale(0, dom.vmax * 1.08, volTop + volH, volTop)
  const bodyW = Math.max(1, Math.min(14, Math.floor(bw * 0.66)))

  const priceTicks = ticks(dom.lo, dom.hi, 6)

  /* Month boundaries as major ticks, mid-month sessions as minor. */
  const dateTicks = useMemo(() => {
    const out: { i: number; label: string; major: boolean }[] = []
    let prevM = -1
    let midDone = false
    data.forEach((d, i) => {
      const dt = day(d.t)
      const m = dt.getUTCMonth()
      if (m !== prevM) {
        out.push({ i, label: m === 0 ? String(dt.getUTCFullYear()) : monthLabel(m, locale), major: true })
        prevM = m
        midDone = false
      } else if (!midDone && dt.getUTCDate() >= 15 && i - (out[out.length - 1]?.i ?? -99) >= 6) {
        out.push({ i, label: String(dt.getUTCDate()), major: false })
        midDone = true
      }
    })
    // a month start too close to the previous tick drops its label
    return out.filter((t, k) => k === 0 || t.i - out[k - 1].i >= 5)
  }, [data, locale])

  const cur = hover?.i ?? n - 1
  const c = data[cur]
  const prev = data[cur - 1] ?? c
  const chg = c.c - prev.c
  const chgPct = (chg / prev.c) * 100
  const last = data[n - 1]
  const lastUp = last.c >= (data[n - 2]?.c ?? last.o)
  const lastColor = lastUp ? upColor : downColor

  const ptr = plotPointer(
    width,
    (px, sy) => {
      setKbd(false)
      if (px < padL || px > padL + plotW) return setHover(null)
      const i = clamp(Math.floor((px - padL) / bw), 0, n - 1)
      setHover({ i, y: sy >= padT && sy <= svgH - axisH ? sy : null })
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    // Arrows continue from the last session (today's behaviour); Home/End jump; Esc clears.
    const next = stepKey(e, hover?.i ?? null, n, { from: n - 1 + (e.key === 'ArrowLeft' ? -1 : 0) })
    if (next === undefined) return
    e.preventDefault()
    setKbd(next != null)
    setHover(next == null ? null : { i: next, y: null })
  }

  const up = isUp

  const candles = useMemo(() => {
    if (!plotW) return null
    const bw = plotW / Math.max(1, data.length)
    const cx = (i: number) => Math.round(padL + bw * (i + 0.5)) + 0.5
    const y = scale(dom.lo, dom.hi, padT + priceH, padT)
    const bodyW = Math.max(1, Math.min(14, Math.floor(bw * 0.66)))
    return data.map((d, i) => {
      const isUpC = isUp(d)
      const col = isUpC ? upColor : downColor
      const x = cx(i)
      const yo = y(d.o)
      const yc = y(d.c)
      const top = Math.round(Math.min(yo, yc))
      const h = Math.max(1, Math.round(Math.abs(yc - yo)))
      const hollowBody = hollow && isUpC
      return (
        <g key={i}>
          <line x1={x} x2={x} y1={y(d.h)} y2={hollowBody ? top : y(d.l)} stroke={col} strokeWidth={1} />
          {hollowBody && <line x1={x} x2={x} y1={top + h} y2={y(d.l)} stroke={col} strokeWidth={1} />}
          <rect
            x={x - bodyW / 2 + (hollowBody ? 0 : -0.5) + 0.5}
            y={top + (hollowBody ? 0.5 : 0)}
            width={bodyW - (hollowBody ? 1 : 0)}
            height={hollowBody ? Math.max(1, h - 1) : h}
            rx={bodyW > 6 ? 1 : 0}
            fill={hollowBody ? 'var(--surface)' : col}
            stroke={hollowBody ? col : 'none'}
            strokeWidth={1}
          />
        </g>
      )
    })
  }, [data, plotW, priceH, hollow, upColor, downColor, dom.lo, dom.hi])

  const label =
    ariaLabel ??
    `${symbol ?? 'Price'} candlestick chart, ${input.length} sessions from ${fmtD(input[0].t)} to ${fmtD(input[input.length - 1].t)}; last ${fmtP(last.c)}`

  return (
    <div className={cn('flex flex-col', className)}>
      {/* Readout strip */}
      <div className="flex h-[34px] items-center gap-x-4 overflow-hidden border-b border-border pb-2 text-[12px]" aria-live="polite">
        {symbol && <span className="text-[12.5px] font-semibold tracking-tight text-fg">{symbol}</span>}
        <span className="num w-[86px] shrink-0 text-fg-3">{fmtD(c.t)}</span>
        <Stat label="O">{fmtP(c.o)}</Stat>
        <Stat label="H">{fmtP(c.h)}</Stat>
        <Stat label="L">{fmtP(c.l)}</Stat>
        <Stat label="C" color={up(c) ? upColor : downColor}>
          {fmtP(c.c)}
        </Stat>
        <span className="num shrink-0 font-medium" style={{ color: chg >= 0 ? upColor : downColor }}>
          {signed(chg, dec, '', locale)} ({signed(chgPct, 2, '%', locale)})
        </span>
        {volume && <Stat label="Vol">{fmtV(c.v)}</Stat>}
        <span className="ml-auto hidden items-center gap-3 @3xl/app:flex">
          {mas.map((m) => (
            <span key={m.period} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-[2px] w-3 rounded-full" style={{ background: m.color }} />
              <span className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">MA{m.period}</span>
              <span className="num text-fg-2">{m.vals[cur] != null ? fmtP(m.vals[cur]!) : '—'}</span>
            </span>
          ))}
          {band && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2.5 w-3 rounded-[2px] border border-dashed" style={{ borderColor: 'var(--accent)', background: 'color-mix(in oklab, var(--accent) 14%, transparent)' }} />
              <span className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">
                BB {band.period},{band.k}
              </span>
            </span>
          )}
        </span>
      </div>

      <div
        ref={ref}
        role="img"
        aria-label={label}
        tabIndex={0}
        onKeyDown={onKey}
        className="relative w-full outline-none"
        {...ptr}
        style={{ ...ptr.style, height: svgH, cursor: 'crosshair' }}
        onBlur={() => {
          setHover(null)
          setKbd(false)
        }}
      >
        {width > 0 && (
          <svg width={width} height={svgH} className="block">
            <defs>
              <clipPath id={`${uid}-plot`}>
                <rect x={padL} y={padT - 2} width={plotW} height={priceH + 4} />
              </clipPath>
              <linearGradient id={`${uid}-bb`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--accent)" stopOpacity={0.13} />
                <stop offset="1" stopColor="var(--accent)" stopOpacity={0.05} />
              </linearGradient>
            </defs>

            {/* price grid + right axis */}
            {priceTicks.map((t) => {
              const ty = y(t)
              const hidden =
                (lastPrice && Math.abs(ty - clamp(y(last.c), padT + 8, padT + priceH - 8)) < 13) ||
                (hover?.y != null && hover.y <= padT + priceH && Math.abs(ty - hover.y) < 13)
              return (
                <g key={t}>
                  <line x1={padL} x2={padL + plotW} y1={Math.round(ty) + 0.5} y2={Math.round(ty) + 0.5} stroke="var(--border)" />
                  {!hidden && (
                    <text x={padL + plotW + 8} y={ty + 3.8} className="num fill-fg-3 text-[11px]">
                      {fmtAxis(t)}
                    </text>
                  )}
                </g>
              )
            })}
            {/* session grid at month starts */}
            {dateTicks.map((t) => (
              <line
                key={t.i}
                x1={cx(t.i) - bw / 2}
                x2={cx(t.i) - bw / 2}
                y1={padT}
                y2={svgH - axisH}
                stroke="var(--border)"
                strokeDasharray={t.major ? undefined : '1 3'}
                opacity={t.major ? 1 : 0.8}
              />
            ))}
            <line x1={padL + plotW + 0.5} x2={padL + plotW + 0.5} y1={padT} y2={svgH - axisH} stroke="var(--border-strong)" />

            <g clipPath={`url(#${uid}-plot)`}>
              {band && (
                <g className="anim-fade" pointerEvents="none">
                  <path
                    d={(() => {
                      const pts = band.up.map((v, i) => (v == null ? null : `${cx(i)},${y(v)}`)).filter(Boolean)
                      const bot = band.lo
                        .map((v, i) => (v == null ? null : `${cx(i)},${y(v)}`))
                        .filter(Boolean)
                        .reverse()
                      return pts.length ? `M${pts.join('L')}L${bot.join('L')}Z` : ''
                    })()}
                    fill={`url(#${uid}-bb)`}
                  />
                  <path d={pathOf(band.up, cx, y)} fill="none" stroke="var(--accent)" strokeOpacity={0.55} strokeWidth={1} strokeDasharray="3 3" />
                  <path d={pathOf(band.lo, cx, y)} fill="none" stroke="var(--accent)" strokeOpacity={0.55} strokeWidth={1} strokeDasharray="3 3" />
                </g>
              )}

              {/* last price line */}
              {lastPrice && (
                <line
                  x1={padL}
                  x2={padL + plotW}
                  y1={Math.round(y(last.c)) + 0.5}
                  y2={Math.round(y(last.c)) + 0.5}
                  stroke={lastColor}
                  strokeOpacity={0.6}
                  strokeDasharray="2 3"
                />
              )}

              <g className="anim-fade">{candles}</g>

              {mas.map((m) => (
                <path
                  key={m.period}
                  d={pathOf(m.vals, cx, y)}
                  fill="none"
                  stroke={m.color}
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                  className="anim-fade"
                  pointerEvents="none"
                />
              ))}

              {extremes && (
                <g pointerEvents="none" className="num text-[10.5px] font-medium">
                  {[
                    { i: dom.hiI, v: dom.high, dy: -7, base: y(dom.high) },
                    { i: dom.loI, v: dom.low, dy: 14, base: y(dom.low) },
                  ].map((e, k) => {
                    const right = e.i < n * 0.75
                    const x0 = cx(e.i)
                    const x1 = x0 + (right ? 14 : -14)
                    return (
                      <g key={k}>
                        <line x1={x0 + (right ? 3 : -3)} x2={x1} y1={e.base} y2={e.base} stroke="var(--fg-3)" />
                        <text x={x1 + (right ? 3 : -3)} y={e.base + 3.5} textAnchor={right ? 'start' : 'end'} className="fill-fg-2">
                          {k === 0 ? 'H ' : 'L '}
                          {fmtP(e.v)}
                        </text>
                      </g>
                    )
                  })}
                </g>
              )}
            </g>

            {/* volume pane */}
            {volume && (
              <g>
                <line x1={padL} x2={padL + plotW} y1={volTop - gap / 2} y2={volTop - gap / 2} stroke="var(--border-strong)" />
                <text x={padL + 4} y={volTop + 10} className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
                  Volume
                </text>
                <g className="anim-grow-y" style={{ transformOrigin: `0 ${volTop + volH}px` }}>
                  {data.map((d, i) => {
                    const top = vy(d.v)
                    return (
                      <rect
                        key={i}
                        x={cx(i) - bodyW / 2}
                        y={top}
                        width={bodyW}
                        height={volTop + volH - top}
                        fill={up(d) ? upColor : downColor}
                        opacity={hover?.i === i ? 0.95 : 0.38}
                      />
                    )
                  })}
                </g>
                <path
                  d={pathOf(sma(data.map((d) => d.v), 20), cx, vy)}
                  fill="none"
                  stroke="var(--fg-3)"
                  strokeWidth={1.25}
                  pointerEvents="none"
                />
                <text x={padL + plotW + 8} y={vy(dom.vmax) + 4} className="num fill-fg-3 text-[11px]">
                  {fmtV(dom.vmax)}
                </text>
                <line x1={padL + plotW - 3} x2={padL + plotW} y1={vy(dom.vmax)} y2={vy(dom.vmax)} stroke="var(--fg-4)" />
              </g>
            )}

            {/* date axis */}
            <line x1={padL} x2={padL + plotW} y1={svgH - axisH + 0.5} y2={svgH - axisH + 0.5} stroke="var(--border-strong)" />
            {dateTicks.map((t) => (
              <text
                key={t.i}
                x={cx(t.i) - bw / 2 + 4}
                y={svgH - 7}
                className={cn('num text-[11px]', t.major ? 'fill-fg-2 font-medium' : 'fill-fg-4')}
              >
                {t.label}
              </text>
            ))}

            {/* last price tag */}
            {lastPrice && <AxisTag x={padL + plotW + 2} y={clamp(y(last.c), padT + 8, padT + priceH - 8)} text={fmtP(last.c)} fill={lastColor} w={padR - 4} />}

            {/* crosshair */}
            {hover && (
              <g pointerEvents="none">
                <rect x={cx(hover.i) - bw / 2} y={padT} width={bw} height={svgH - axisH - padT} fill="var(--fg)" opacity={0.05} />
                <line x1={cx(hover.i)} x2={cx(hover.i)} y1={padT} y2={svgH - axisH} stroke="var(--fg-3)" strokeDasharray="3 3" />
                {hover.y != null && (
                  <>
                    <line x1={padL} x2={padL + plotW} y1={hover.y} y2={hover.y} stroke="var(--fg-3)" strokeDasharray="3 3" />
                    {hover.y <= padT + priceH ? (
                      <AxisTag x={padL + plotW + 2} y={hover.y} text={fmtP(yInv(hover.y))} fill="var(--fg)" w={padR - 4} />
                    ) : volume && hover.y >= volTop ? (
                      <AxisTag
                        x={padL + plotW + 2}
                        y={hover.y}
                        text={fmtV(scale(volTop + volH, volTop, 0, dom.vmax * 1.08)(hover.y))}
                        fill="var(--fg)"
                        w={padR - 4}
                      />
                    ) : null}
                  </>
                )}
                <AxisTag
                  x={clamp(cx(hover.i), padL + 44, padL + plotW - 44)}
                  y={svgH - axisH / 2}
                  text={fmtD(data[hover.i].t)}
                  fill="var(--fg)"
                  align="center"
                  w={86}
                />
                {kbd && (() => {
                  const d = data[hover.i]
                  return <rect {...ringRect(cx(hover.i) - bodyW / 2, y(d.h), bodyW, Math.max(1, y(d.l) - y(d.h)), { rx: 2, pad: 3 })} />
                })()}
              </g>
            )}
            {per > 1 && (
              <text x={padL + 4} y={padT + 10} className="fill-fg-4 text-[10px]">
                {per} sessions per candle
              </text>
            )}
          </svg>
        )}
      </div>
      <ChartDataTable
        caption={`${symbol ?? 'Price'} daily OHLC and volume${per > 1 ? ` (${per} sessions per row)` : ''}`}
        columns={[
          { key: 'date', label: 'Date', format: (v) => fmtD(String(v)) },
          { key: 'open', label: 'Open', format: (v) => fmtP(Number(v)) },
          { key: 'high', label: 'High', format: (v) => fmtP(Number(v)) },
          { key: 'low', label: 'Low', format: (v) => fmtP(Number(v)) },
          { key: 'close', label: 'Close', format: (v) => fmtP(Number(v)) },
          ...(volume ? [{ key: 'volume', label: 'Volume', format: (v: unknown) => fmtV(Number(v)) }] : []),
        ]}
        rows={candlestickToRows(data)}
      />
    </div>
  )
}
