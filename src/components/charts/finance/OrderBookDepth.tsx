import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { formatter } from '../basic/core'
import { ringCircle } from '../bi/interaction'
import { Stat, Tip } from './parts'
import { compact, decimalsFor, fixed, niceStep, plotPointer, scale, signed, stepKey, ticks } from './util'

/** One resting price level. */
export interface BookLevel {
  price: number
  /** Size in base units (e.g. ETH, shares). */
  size: number
}

export interface OrderBookDepthProps {
  bids: BookLevel[]
  asks: BookLevel[]
  /** Total height including the readout strip. */
  height?: number
  /** Half-width of the visible window as a fraction of mid (0.015 = ±1.5%). Defaults to the shallower side. */
  range?: number
  /** Mark levels at least this many times the side's median size. false hides walls. */
  walls?: boolean | number
  /** Base and quote units, e.g. 'ETH' and 'USD'. */
  base?: string
  quote?: string
  formatPrice?: (v: number) => string
  formatSize?: (v: number) => string
  bidColor?: string
  askColor?: string
  /** BCP 47 locale for numbers (default en-US). */
  locale?: string
  /** ISO currency for notional values (e.g. 'EUR'). Default: '$' prefix when `quote` is 'USD', else the quote unit. */
  currency?: string
  /** Accessible name; defaults to a summary of mid and spread. */
  ariaLabel?: string
  className?: string
}

interface Side {
  levels: { price: number; size: number; cum: number; notional: number }[]
}

const defaultSize = (v: number) => compact(v, 1)

/** Above this many visible levels per side, the outline keeps one level per half pixel. */
const MAX_STEPS = 2000

/** Keeps the last level in each `px`-wide column of x (cumulative size is monotone, so the outline is unchanged to the eye). */
function thin(lv: Side['levels'], x: (p: number) => number, px = 0.5) {
  if (lv.length <= MAX_STEPS) return lv
  const out: Side['levels'] = []
  let col = NaN
  for (const l of lv) {
    const c = Math.floor(x(l.price) / px)
    if (c === col) out[out.length - 1] = l
    else {
      out.push(l)
      col = c
    }
  }
  return out
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function orderBookDepthToRows(bids: BookLevel[], asks: BookLevel[]) {
  const b = accumulate(bids, -1).levels.map((l) => ({ side: 'bid', price: l.price, size: l.size, cumulative: l.cum }))
  const a = accumulate(asks, 1).levels.map((l) => ({ side: 'ask', price: l.price, size: l.size, cumulative: l.cum }))
  return [...b, ...a]
}

function accumulate(levels: BookLevel[], dir: 1 | -1): Side {
  const sorted = [...levels].sort((a, b) => (a.price - b.price) * dir)
  let cum = 0
  let notional = 0
  return {
    levels: sorted.map((l) => {
      cum += l.size
      notional += l.size * l.price
      return { price: l.price, size: l.size, cum, notional }
    }),
  }
}

/**
 * Order book depth: cumulative bid and ask size as stepped areas meeting at the
 * mid, with the spread called out, a price ladder axis that also reads distance
 * from mid, order-wall markers, and a hover that shows what sweeping the book to
 * that price would fill (size, notional, average price and slippage).
 * Data: `bids` and `asks` as `{ price, size }[]`, any order.
 *
 * Size: comfortable to ~10k levels per side. Beyond 2,000 visible levels the
 * outline is thinned to one level per half pixel (same shape), so very deep
 * books stay responsive; hover maths always uses every level.
 *
 * Keyboard: focus the plot, ←/→ step through price levels (Shift ×10), Home/End, Esc clears.
 * Touch: tap a price to read the sweep; drag sideways to scrub.
 */
export function OrderBookDepth({
  bids,
  asks,
  height = 360,
  range,
  walls = 3.2,
  base = '',
  quote = '',
  formatPrice,
  formatSize: formatSizeProp,
  bidColor = 'var(--green)',
  askColor = 'var(--red)',
  locale,
  currency,
  ariaLabel,
  className,
}: OrderBookDepthProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hx, setHx] = useState<number | null>(null)
  /** Keyboard cursor: index into the visible ladder (far bid → far ask). */
  const [key, setKey] = useState<number | null>(null)

  const book = useMemo(() => {
    const b = accumulate(bids, -1)
    const a = accumulate(asks, 1)
    const bestBid = b.levels[0].price
    const bestAsk = a.levels[0].price
    const mid = (bestBid + bestAsk) / 2
    const reach = Math.min(mid - b.levels[b.levels.length - 1].price, a.levels[a.levels.length - 1].price - mid) / mid
    return { b, a, bestBid, bestAsk, mid, spread: bestAsk - bestBid, reach }
  }, [bids, asks])

  const { b, a, bestBid, bestAsk, mid, spread } = book
  const r = range ?? book.reach
  const lo = mid * (1 - r)
  const hi = mid * (1 + r)
  const pDec = useMemo(() => {
    const ps = [...bids.slice(0, 30), ...asks.slice(0, 30)].map((l) => l.price)
    let d = 0
    while (d < 6 && ps.some((p) => Math.abs(p * 10 ** d - Math.round(p * 10 ** d)) > 1e-6)) d++
    return Math.max(2, d)
  }, [bids, asks])
  const fmtP = formatPrice ?? ((v: number) => fixed(v, pDec, locale))
  const formatSize = formatSizeProp ?? defaultSize
  const fmtS = locale && !formatSizeProp ? (v: number) => compact(v, 1, locale) : formatSize
  const fx = (v: number, d: number) => fixed(v, d, locale)

  const inB = useMemo(() => b.levels.filter((l) => l.price >= lo), [b, lo])
  const inA = useMemo(() => a.levels.filter((l) => l.price <= hi), [a, hi])
  const yMaxRaw = Math.max(inB[inB.length - 1]?.cum ?? 0, inA[inA.length - 1]?.cum ?? 0)
  const yStep = niceStep(yMaxRaw, 4)
  const yMax = Math.ceil((yMaxRaw * 1.12) / yStep) * yStep

  const STRIP = 34
  const svgH = height - STRIP
  const padL = 48
  const padR = 14
  const padT = 26
  const axisH = 40
  const plotW = Math.max(0, width - padL - padR)
  const plotH = svgH - padT - axisH
  const x = scale(lo, hi, padL, padL + plotW)
  const xInv = scale(padL, padL + plotW, lo, hi)
  const y = scale(0, yMax, padT + plotH, padT)
  const yBase = padT + plotH

  /* Stepped outlines: each level holds its cumulative size until the next level. */
  const stepPath = (lv: Side['levels'], edge: number) => {
    if (!lv.length) return { line: '', area: '' }
    let d = `M${x(lv[0].price)},${yBase}L${x(lv[0].price)},${y(lv[0].cum)}`
    for (let i = 1; i < lv.length; i++) d += `L${x(lv[i].price)},${y(lv[i - 1].cum)}L${x(lv[i].price)},${y(lv[i].cum)}`
    d += `L${edge},${y(lv[lv.length - 1].cum)}`
    return { line: d, area: `${d}L${edge},${yBase}Z` }
  }
  const bidP = stepPath(thin(inB, x), padL)
  const askP = stepPath(thin(inA, x), padL + plotW)

  /* Order walls. */
  const wallMarks = useMemo(() => {
    if (walls === false) return []
    const k = walls === true ? 3.2 : walls
    const pick = (lv: Side['levels'], side: 'bid' | 'ask') => {
      const sizes = lv.map((l) => l.size).sort((p, q) => p - q)
      const med = sizes[Math.floor(sizes.length / 2)] || 1
      return lv
        .filter((l) => l.size >= med * k)
        .sort((p, q) => q.size - p.size)
        .slice(0, 2)
        .map((l) => ({ ...l, side, mult: l.size / med }))
    }
    return [...pick(inB, 'bid'), ...pick(inA, 'ask')]
  }, [walls, inB, inA])

  /* Imbalance within the visible window. */
  const bidDepth = inB[inB.length - 1]?.cum ?? 0
  const askDepth = inA[inA.length - 1]?.cum ?? 0
  const bidShare = bidDepth / (bidDepth + askDepth || 1)

  /* Hover: sweep the book from the touch to the cursor price. */
  const ladder = useMemo(() => [...inB].reverse().concat(inA), [inB, inA])
  const hov = (() => {
    if (hx == null) return null
    const p = key != null && ladder[key] ? ladder[key].price : xInv(hx)
    if (p <= bestBid) {
      const lv = inB.filter((l) => l.price >= p)
      const last = lv[lv.length - 1]
      if (!last) return null
      return { side: 'bid' as const, p, cum: last.cum, notional: last.notional, vwap: last.notional / last.cum, levels: lv.length }
    }
    if (p >= bestAsk) {
      const lv = inA.filter((l) => l.price <= p)
      const last = lv[lv.length - 1]
      if (!last) return null
      return { side: 'ask' as const, p, cum: last.cum, notional: last.notional, vwap: last.notional / last.cum, levels: lv.length }
    }
    return { side: 'spread' as const, p, cum: 0, notional: 0, vwap: mid, levels: 0 }
  })()

  const ptr = plotPointer(
    width,
    (px) => {
      setKey(null)
      setHx(px < padL || px > padL + plotW ? null : px)
    },
    () => setHx(null),
  )
  const onKey = (e: KeyboardEvent) => {
    // first press lands on the touch on the side of the arrow
    const next = stepKey(e, key, ladder.length, { big: 10, from: e.key === 'ArrowLeft' ? inB.length - 1 : inB.length })
    if (next === undefined) return
    e.preventDefault()
    setKey(next)
    setHx(next == null ? null : x(ladder[next].price))
  }
  const notional = (v: number) =>
    currency ? formatter(locale ?? 'en-US', currency).currencyCompact(v) : `${quote === 'USD' ? '$' : ''}${compact(v, 2, locale)}${quote && quote !== 'USD' ? ` ${quote}` : ''}`

  const priceTicks = ticks(lo, hi, Math.max(4, Math.floor(plotW / 110)))
  const sizeTicks = ticks(0, yMax, 4)
  const bp = (p: number) => ((p - mid) / mid) * 1e4
  const xMid = x(mid)
  const unit = (s: string) => (s ? ` ${s}` : '')
  const color = (s: 'bid' | 'ask' | 'spread') => (s === 'bid' ? bidColor : s === 'ask' ? askColor : 'var(--fg-3)')

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex h-[34px] items-center gap-x-5 overflow-hidden border-b border-border pb-2">
        <Stat label="Bid" color={bidColor}>
          {fmtP(bestBid)}
        </Stat>
        <Stat label="Ask" color={askColor}>
          {fmtP(bestAsk)}
        </Stat>
        <Stat label="Spread">
          {fmtP(spread)} <span className="text-fg-3">· {fx((spread / mid) * 1e4, 1)} bp</span>
        </Stat>
        <span className="ml-auto flex items-center gap-2 whitespace-nowrap">
          <span className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase" title={`Resting size within ±${fx(r * 100, 1)}% of mid`}>
            Imbalance
          </span>
          <span className="num text-[11.5px] font-medium" style={{ color: bidColor }}>
            {Math.round(bidShare * 100)}%
          </span>
          <span className="flex h-1.5 w-16 overflow-hidden rounded-full bg-surface-3">
            <span style={{ width: `${bidShare * 100}%`, background: bidColor }} />
            <span className="ml-px flex-1" style={{ background: askColor }} />
          </span>
          <span className="num text-[11.5px] font-medium" style={{ color: askColor }}>
            {Math.round((1 - bidShare) * 100)}%
          </span>
        </span>
      </div>

      <div
        ref={ref}
        role="img"
        aria-label={ariaLabel ?? `Order book depth around mid ${fmtP(mid)}, spread ${fmtP(spread)}`}
        tabIndex={0}
        className="relative w-full outline-none"
        {...ptr}
        style={{ ...ptr.style, height: svgH, cursor: 'crosshair' }}
        onKeyDown={onKey}
        onBlur={() => {
          setHx(null)
          setKey(null)
        }}
      >
        {width > 0 && (
          <svg width={width} height={svgH} className="block">
            <defs>
              {(['bid', 'ask'] as const).map((s) => (
                <linearGradient key={s} id={`${uid}-${s}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={color(s)} stopOpacity={0.34} />
                  <stop offset="1" stopColor={color(s)} stopOpacity={0.04} />
                </linearGradient>
              ))}
              {hov && hov.side !== 'spread' && (
                <clipPath id={`${uid}-sweep`}>
                  <rect
                    x={Math.min(hx!, xMid)}
                    y={0}
                    width={Math.abs(xMid - hx!)}
                    height={svgH}
                  />
                </clipPath>
              )}
            </defs>

            {/* grid */}
            {sizeTicks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : '2 4'} />
                <text x={padL - 8} y={y(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {fmtS(t)}
                </text>
              </g>
            ))}
            <text x={padL - 8} y={padT - 12} textAnchor="end" className="fill-fg-4 text-[10px] font-medium tracking-[0.04em] uppercase">
              {base || 'Size'}
            </text>

            {/* areas */}
            <g className="anim-fade">
              <path d={bidP.area} fill={`url(#${uid}-bid)`} />
              <path d={askP.area} fill={`url(#${uid}-ask)`} />
              {hov && hov.side !== 'spread' && (
                <path d={hov.side === 'bid' ? bidP.area : askP.area} fill={color(hov.side)} opacity={0.28} clipPath={`url(#${uid}-sweep)`} />
              )}
              <path d={bidP.line} fill="none" stroke={bidColor} strokeWidth={1.5} strokeLinejoin="round" />
              <path d={askP.line} fill="none" stroke={askColor} strokeWidth={1.5} strokeLinejoin="round" />
            </g>

            {/* walls */}
            {wallMarks.map((w) => {
              const wx = x(w.price)
              const wy = y(w.cum)
              // label on the mid side of the jump, where the book is still shallow
              const toLeft = w.side === 'ask'
              const lx = wx + (toLeft ? -7 : 7)
              return (
                <g key={`${w.side}${w.price}`} pointerEvents="none">
                  <line x1={wx} x2={wx} y1={wy} y2={y(w.cum - w.size)} stroke={color(w.side)} strokeWidth={3} strokeLinecap="round" />
                  <circle cx={wx} cy={wy} r={2.5} fill="var(--surface)" stroke={color(w.side)} strokeWidth={1.5} />
                  <text
                    x={lx}
                    y={wy - 7}
                    textAnchor={toLeft ? 'end' : 'start'}
                    className="num text-[10.5px]"
                    stroke="var(--surface)"
                    strokeWidth={3}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    <tspan className="fill-fg font-semibold">
                      {fmtS(w.size)}
                      {unit(base)} wall
                    </tspan>
                    <tspan className="fill-fg-3" dx={4}>
                      {w.mult >= 10 ? Math.round(w.mult) : fx(w.mult, 1)}× median
                    </tspan>
                  </text>
                </g>
              )
            })}

            {/* mid + spread */}
            <line x1={xMid} x2={xMid} y1={padT - 6} y2={yBase} stroke="var(--fg-3)" strokeDasharray="2 3" />
            <g transform={`translate(${xMid}, ${padT - 12})`} pointerEvents="none">
              <rect x={-46} y={-10} width={92} height={18} rx={9} fill="var(--surface-3)" stroke="var(--border-strong)" />
              <text y={3} textAnchor="middle" className="num fill-fg text-[11px] font-semibold">
                {fmtP(mid)}
              </text>
            </g>
            <g pointerEvents="none">
              <path
                d={`M${x(bestBid)},${yBase - 10}v6H${x(bestAsk)}v-6`}
                fill="none"
                stroke="var(--fg-2)"
                strokeWidth={1}
              />
              <text x={x(bestAsk) + 6} y={yBase - 6} className="num fill-fg-2 text-[10.5px] font-medium">
                spread {fmtP(spread)}
              </text>
            </g>

            {/* price ladder axis */}
            <line x1={padL} x2={padL + plotW} y1={yBase + 0.5} y2={yBase + 0.5} stroke="var(--border-strong)" />
            {priceTicks.map((t) => {
              const xx = x(t)
              if (Math.abs(xx - xMid) < 34) return null
              return (
                <g key={t}>
                  <line x1={xx} x2={xx} y1={yBase} y2={yBase + 4} stroke="var(--fg-4)" />
                  <text x={xx} y={yBase + 17} textAnchor="middle" className="num fill-fg-2 text-[11px]">
                    {fx(t, decimalsFor(niceStep(hi - lo, Math.max(4, Math.floor(plotW / 110)))))}
                  </text>
                  <text x={xx} y={yBase + 31} textAnchor="middle" className="num fill-fg-4 text-[10px]">
                    {signed(((t - mid) / mid) * 100, 2, '%', locale)}
                  </text>
                </g>
              )
            })}
            <text x={xMid} y={yBase + 17} textAnchor="middle" className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
              Mid
            </text>
            <text x={4} y={yBase + 31} className="fill-fg-4 text-[10px] font-medium tracking-[0.04em] uppercase">
              {quote || 'Price'}
            </text>

            {/* cursor */}
            {hov && hx != null && (
              <g pointerEvents="none">
                <line x1={hx} x2={hx} y1={padT} y2={yBase} stroke="var(--fg-2)" strokeWidth={1} />
                {hov.side !== 'spread' && (
                  <>
                    <line x1={padL} x2={hx} y1={y(hov.cum)} y2={y(hov.cum)} stroke={color(hov.side)} strokeDasharray="2 3" opacity={0.8} />
                    <circle cx={hx} cy={y(hov.cum)} r={4} fill="var(--surface)" stroke={color(hov.side)} strokeWidth={2} />
                    {key != null && <circle {...ringCircle(hx, y(hov.cum), 5)} />}
                  </>
                )}
                <rect x={hx - 38} y={yBase + 4} width={76} height={17} rx={3.5} fill="var(--fg)" />
                <text x={hx} y={yBase + 16} textAnchor="middle" className="num text-[11px] font-semibold" fill="var(--surface)">
                  {fmtP(hov.p)}
                </text>
              </g>
            )}
          </svg>
        )}
        {hov && hx != null && (
          <Tip
            x={hx}
            y={padT + 8}
            anchor="top"
            width={width}
            w={214}
            title={
              hov.side === 'spread' ? (
                'Inside the spread'
              ) : (
                <span className="flex items-center justify-between">
                  <span style={{ color: color(hov.side) }}>{hov.side === 'bid' ? 'Sell into bids' : 'Buy through asks'}</span>
                  <span className="num">{hov.levels} levels</span>
                </span>
              )
            }
            rows={
              hov.side === 'spread'
                ? [
                    { label: 'Price', value: fmtP(hov.p) },
                    { label: 'From mid', value: `${signed(bp(hov.p), 1, '', locale)} bp` },
                    { label: 'Spread', value: `${fmtP(spread)} · ${fx((spread / mid) * 1e4, 1)} bp` },
                  ]
                : [
                    { label: 'Price', value: fmtP(hov.p), strong: true },
                    { label: 'From mid', value: `${signed(((hov.p - mid) / mid) * 100, 2, '%', locale)} · ${signed(bp(hov.p), 0, '', locale)} bp` },
                    { label: 'Cumulative', value: `${fx(hov.cum, hov.cum < 100 ? 2 : 1)}${unit(base)}`, color: color(hov.side), strong: true },
                    { label: 'Notional', value: notional(hov.notional) },
                    { label: 'Avg fill', value: fmtP(hov.vwap) },
                    { label: 'Slippage', value: `${fx(Math.abs(bp(hov.vwap)), 1)} bp` },
                  ]
            }
            footer={hov.side === 'spread' ? undefined : 'Sweeping the book from the touch to this price'}
          />
        )}
      </div>
      <ChartDataTable
        caption={`Order book levels within ±${fx(r * 100, 1)}% of mid${base ? `, size in ${base}` : ''}`}
        columns={[
          { key: 'side', label: 'Side' },
          { key: 'price', label: `Price${quote ? ` (${quote})` : ''}`, format: (v) => fmtP(Number(v)) },
          { key: 'size', label: 'Size', format: (v) => fmtS(Number(v)) },
          { key: 'cumulative', label: 'Cumulative', format: (v) => fmtS(Number(v)) },
        ]}
        rows={ladder.slice(0, 2000).map((l) => ({ side: l.price <= bestBid ? 'Bid' : 'Ask', price: l.price, size: l.size, cumulative: l.cum }))}
      />
    </div>
  )
}
