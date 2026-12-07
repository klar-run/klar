import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ringCircle } from '../bi/interaction'
import { ExportMirror } from '../science/parts'
import { AxisTag, Stat, Tip } from './parts'
import { clamp, fixed, niceDomain, plotPointer, scale, signed, stepKey, ticks } from './util'

/** One leg of an options strategy. */
export interface OptionLeg {
  kind: 'call' | 'put' | 'stock'
  /** Default 'long'. */
  side?: 'long' | 'short'
  /** Contracts (or, for a stock leg, one contract's worth of shares each). Default 1. */
  qty?: number
  /** Strike price (options only). */
  strike?: number
  /** Price per unit: the option premium paid (long) or received (short), or a stock leg's entry price. */
  premium: number
  /** Implied volatility for this leg's today value; defaults to the chart's `vol`. */
  iv?: number
}

/** Market inputs for the Black–Scholes value of a European option. */
export interface BsInput {
  type: 'call' | 'put'
  /** Spot price of the underlying. */
  S: number
  K: number
  /** Time to expiry in years. */
  T: number
  /** Continuously compounded risk-free rate. */
  r: number
  /** Volatility, annualised (0.2 = 20%). */
  sigma: number
  /** Continuous dividend yield. Default 0. */
  q?: number
}

export interface Greeks {
  /** ∂V/∂S */
  delta: number
  /** ∂²V/∂S² */
  gamma: number
  /** ∂V/∂σ per 1.00 of volatility (divide by 100 for one vol point). */
  vega: number
  /** ∂V/∂t per year (divide by 365 for a calendar day). */
  theta: number
  /** ∂V/∂r per 1.00 of rate. */
  rho: number
}

export interface OptionPayoffProps {
  legs: OptionLeg[]
  /** Current price of the underlying. */
  spot: number
  /** Calendar days to expiry, for the today curve and the greeks. */
  days?: number
  /** Annual risk-free rate, continuously compounded. */
  rate?: number
  /** Implied volatility used for legs without their own `iv`. */
  vol?: number
  /** Dividend yield. */
  dividend?: number
  /** Units per contract; P&L is multiplied by it (default 100). */
  multiplier?: number
  /** Price range on the x axis; by default it spans the strikes and the spot. */
  range?: [number, number]
  /** Draw the Black–Scholes value today beside the expiry payoff. */
  today?: boolean
  /** Total height including the summary strip and legend. */
  height?: number
  /** Strip of max profit, max loss, breakevens and position greeks. */
  stats?: boolean
  legend?: boolean
  underlying?: string
  /** P&L text (default: signed, grouped, no decimals). */
  format?: (v: number) => string
  /** Price text (default: two decimals). */
  formatPrice?: (v: number) => string
  /** BCP 47 locale for numbers (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of the strategy. */
  ariaLabel?: string
  className?: string
}

/* ------------------------------------------------------------------ */
/*  Black–Scholes                                                     */
/* ------------------------------------------------------------------ */

/** Standard normal CDF (Hart's double-precision rational approximation, after West 2005). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function normCdf(x: number) {
  const z = Math.abs(x)
  let c = 0
  if (z <= 37) {
    const e = Math.exp((-z * z) / 2)
    if (z < 7.07106781186547) {
      let n = 3.52624965998911e-2 * z + 0.700383064443688
      n = n * z + 6.37396220353165
      n = n * z + 33.912866078383
      n = n * z + 112.079291497871
      n = n * z + 221.213596169931
      n = n * z + 220.206867912376
      let d = 8.83883476483184e-2 * z + 1.75566716318264
      d = d * z + 16.064177579207
      d = d * z + 86.7807322029461
      d = d * z + 296.564248779674
      d = d * z + 637.333633378831
      d = d * z + 793.826512519948
      d = d * z + 440.413735824752
      c = (e * n) / d
    } else {
      let b = z + 0.65
      b = z + 4 / b
      b = z + 3 / b
      b = z + 2 / b
      b = z + 1 / b
      c = e / b / 2.506628274631
    }
  }
  return x > 0 ? 1 - c : c
}
/** Standard normal density. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export const normPdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI)

function d12({ S, K, T, r, sigma, q = 0 }: BsInput) {
  const sT = sigma * Math.sqrt(T)
  const d1 = (Math.log(S / K) + (r - q + (sigma * sigma) / 2) * T) / sT
  return [d1, d1 - sT]
}

/** Degenerate inputs (expired, no vol, zero prices) fall back to the discounted intrinsic value. */
const degenerate = (p: BsInput) => p.T <= 0 || p.sigma <= 0 || p.S <= 0 || p.K <= 0

/** Black–Scholes–Merton value of a European call or put. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function bsPrice(p: BsInput) {
  const { type, S, K, r, q = 0 } = p
  const T = Math.max(0, p.T)
  const dq = Math.exp(-q * T)
  const dr = Math.exp(-r * T)
  if (degenerate(p)) {
    const fwd = S * dq - K * dr
    return type === 'call' ? Math.max(0, fwd) : Math.max(0, -fwd)
  }
  const [d1, d2] = d12(p)
  return type === 'call' ? S * dq * normCdf(d1) - K * dr * normCdf(d2) : K * dr * normCdf(-d2) - S * dq * normCdf(-d1)
}

/** Black–Scholes–Merton greeks of one option (per unit of underlying). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function bsGreeks(p: BsInput): Greeks {
  const { type, S, K, T, r, sigma, q = 0 } = p
  if (degenerate(p)) {
    const itm = type === 'call' ? S > K : S < K
    return { delta: itm ? (type === 'call' ? 1 : -1) : 0, gamma: 0, vega: 0, theta: 0, rho: 0 }
  }
  const [d1, d2] = d12(p)
  const dq = Math.exp(-q * T)
  const dr = Math.exp(-r * T)
  const sq = Math.sqrt(T)
  const n1 = normPdf(d1)
  const gamma = (dq * n1) / (S * sigma * sq)
  const vega = S * dq * n1 * sq
  const decay = -(S * dq * n1 * sigma) / (2 * sq)
  if (type === 'call')
    return { delta: dq * normCdf(d1), gamma, vega, theta: decay - r * K * dr * normCdf(d2) + q * S * dq * normCdf(d1), rho: K * T * dr * normCdf(d2) }
  return { delta: dq * (normCdf(d1) - 1), gamma, vega, theta: decay + r * K * dr * normCdf(-d2) - q * S * dq * normCdf(-d1), rho: -K * T * dr * normCdf(-d2) }
}

/* ------------------------------------------------------------------ */
/*  Strategy maths                                                    */
/* ------------------------------------------------------------------ */

const signOf = (l: OptionLeg) => (l.side === 'short' ? -1 : 1) * (l.qty ?? 1)

/** P&L per unit at expiry for an underlying price S (premiums included). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function payoffAtExpiry(legs: OptionLeg[], S: number) {
  let v = 0
  for (const l of legs) {
    const k = l.strike ?? 0
    const intrinsic = l.kind === 'stock' ? S : l.kind === 'call' ? Math.max(0, S - k) : Math.max(0, k - S)
    v += signOf(l) * (intrinsic - l.premium)
  }
  return v
}

/** P&L per unit today, valuing the options with Black–Scholes at `T` years to expiry. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function valueToday(legs: OptionLeg[], S: number, { T, r = 0, sigma = 0.25, q = 0 }: { T: number; r?: number; sigma?: number; q?: number }) {
  let v = 0
  for (const l of legs) {
    const now = l.kind === 'stock' ? S : bsPrice({ type: l.kind, S, K: l.strike ?? 0, T, r, sigma: l.iv ?? sigma, q })
    v += signOf(l) * (now - l.premium)
  }
  return v
}

/** Position greeks per unit (stock legs carry delta 1). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function strategyGreeks(legs: OptionLeg[], S: number, { T, r = 0, sigma = 0.25, q = 0 }: { T: number; r?: number; sigma?: number; q?: number }): Greeks {
  const g: Greeks = { delta: 0, gamma: 0, vega: 0, theta: 0, rho: 0 }
  for (const l of legs) {
    const s = signOf(l)
    if (l.kind === 'stock') {
      g.delta += s
      continue
    }
    const x = bsGreeks({ type: l.kind, S, K: l.strike ?? 0, T, r, sigma: l.iv ?? sigma, q })
    g.delta += s * x.delta
    g.gamma += s * x.gamma
    g.vega += s * x.vega
    g.theta += s * x.theta
    g.rho += s * x.rho
  }
  return g
}

/** Kinks of the expiry payoff: 0 and every positive strike, sorted and unique. */
function nodesOf(legs: OptionLeg[]) {
  const ks = legs.filter((l) => l.kind !== 'stock' && (l.strike ?? 0) > 0).map((l) => l.strike!)
  return [...new Set([0, ...ks])].sort((a, b) => a - b)
}

/** Slope of the expiry payoff above the highest strike: calls and stock count, puts are flat. */
function rightSlope(legs: OptionLeg[]) {
  return legs.reduce((s, l) => s + (l.kind === 'put' ? 0 : signOf(l)), 0)
}

/**
 * Breakeven prices of the expiry payoff, solved exactly: the payoff is linear between
 * strikes, so each sign change is found by interpolation, and the tail above the top
 * strike by its slope. Prices are ≥ 0, ascending.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function breakevens(legs: OptionLeg[]): number[] {
  if (!legs.length) return []
  const xs = nodesOf(legs)
  const fs = xs.map((x) => payoffAtExpiry(legs, x))
  const eps = 1e-9 * Math.max(1, ...xs, ...legs.map((l) => Math.abs(l.premium)))
  const out: number[] = []
  const push = (v: number) => {
    if (!out.some((o) => Math.abs(o - v) < 1e-7)) out.push(v)
  }
  for (let i = 0; i < xs.length; i++) {
    if (Math.abs(fs[i]) <= eps) push(xs[i])
    if (i + 1 < xs.length && Math.abs(fs[i]) > eps && Math.abs(fs[i + 1]) > eps && fs[i] * fs[i + 1] < 0)
      push(xs[i] - (fs[i] * (xs[i + 1] - xs[i])) / (fs[i + 1] - fs[i]))
  }
  const last = xs.length - 1
  const sR = rightSlope(legs)
  if (Math.abs(fs[last]) > eps && sR !== 0 && fs[last] * sR < 0) push(xs[last] - fs[last] / sR)
  return out.sort((a, b) => a - b)
}

/** Maximum profit and loss per unit at expiry (±Infinity when unbounded) and where they occur. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function payoffExtremes(legs: OptionLeg[]) {
  const xs = nodesOf(legs)
  const fs = xs.map((x) => payoffAtExpiry(legs, x))
  const sR = rightSlope(legs)
  let hi = 0
  let lo = 0
  fs.forEach((f, i) => {
    if (f > fs[hi]) hi = i
    if (f < fs[lo]) lo = i
  })
  return {
    maxProfit: sR > 1e-12 ? Infinity : fs[hi],
    maxProfitAt: sR > 1e-12 ? Infinity : xs[hi],
    maxLoss: sR < -1e-12 ? -Infinity : fs[lo],
    maxLossAt: sR < -1e-12 ? Infinity : xs[lo],
  }
}

/** Net premium per unit: negative for a debit (paid), positive for a credit. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export const netPremium = (legs: OptionLeg[]) => legs.reduce((s, l) => s - signOf(l) * l.premium, 0)

/** Expiry and today P&L (× multiplier) over a price grid, for CSV and the data table. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function optionPayoffToRows(
  legs: OptionLeg[],
  { spot, days = 30, rate = 0.03, vol = 0.25, dividend = 0, multiplier = 100, range, steps = 40 }: { spot: number; days?: number; rate?: number; vol?: number; dividend?: number; multiplier?: number; range?: [number, number]; steps?: number },
) {
  const [lo, hi] = range ?? autoRange(legs, spot)
  const T = days / 365
  return Array.from({ length: steps + 1 }, (_, k) => {
    const S = lo + ((hi - lo) * k) / steps
    return {
      price: Math.round(S * 100) / 100,
      expiry: payoffAtExpiry(legs, S) * multiplier,
      today: valueToday(legs, S, { T, r: rate, sigma: vol, q: dividend }) * multiplier,
    }
  })
}

/** Default price range: the strikes and the spot, widened so both tails show. */
function autoRange(legs: OptionLeg[], spot: number): [number, number] {
  const ks = legs.filter((l) => l.kind !== 'stock' && l.strike != null).map((l) => l.strike!)
  const far = ks.reduce((m, k) => Math.max(m, Math.abs(k - spot)), 0)
  const span = Math.max(far * 1.7, Math.abs(spot) * 0.14, 1)
  return [Math.max(0, spot - span), spot + span]
}

const legName = (l: OptionLeg) => `${l.side === 'short' ? 'Short' : 'Long'} ${l.qty ?? 1} ${l.kind === 'stock' ? 'stock' : `${l.strike} ${l.kind}`}`

const SAMPLES = 241

/**
 * Option payoff diagram: the profit and loss of a multi-leg options strategy (calls,
 * puts and the underlying, long or short) against the underlying price at expiry,
 * with profit and loss shaded either side of zero, and the dashed Black–Scholes value
 * of the position today. Breakevens are solved exactly on the piecewise-linear expiry
 * payoff and marked on the zero line; bounded maximum profit and loss are drawn as
 * guides (unbounded ones read ∞). The spot price is marked and the strip carries the
 * net premium and the position's greeks at the spot.
 *
 * Data: `legs` (`{ kind, side, qty, strike, premium, iv? }`), `spot`, `days` to expiry,
 * `rate` and `vol`. Comfortable with 1–8 legs.
 *
 * Interaction: hover, tap or drag across the plot to read the P&L at any price, at
 * expiry and today, with the move from spot and the position delta. Focus the plot
 * and use ←/→ to step the price (Shift for bigger steps), Home/End, Esc clears.
 */
export function OptionPayoff({
  legs,
  spot,
  days = 30,
  rate = 0.03,
  vol = 0.25,
  dividend = 0,
  multiplier = 100,
  range,
  today = true,
  height = 440,
  stats = true,
  legend = true,
  underlying = 'Underlying',
  format: formatProp,
  formatPrice: formatPriceProp,
  locale,
  ariaLabel,
  className,
}: OptionPayoffProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const stripRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [kbd, setKbd] = useState(false)
  const T = Math.max(0, days) / 365
  const mkt = { T, r: rate, sigma: vol, q: dividend }

  const fx = (v: number, d: number) => fixed(v, d, locale)
  const format = formatProp ?? ((v: number) => (Math.abs(v) < 0.5 ? fx(0, 0) : signed(v, 0, '', locale)))
  const formatPrice = formatPriceProp ?? ((v: number) => fx(v, 2))
  const money = (v: number) => (v === Infinity ? 'Unlimited' : v === -Infinity ? 'Unlimited' : format(v))

  const [lo, hi] = range ?? autoRange(legs, spot)
  const m = useMemo(() => {
    const mk = { T, r: rate, sigma: vol, q: dividend }
    const xs = Array.from({ length: SAMPLES }, (_, k) => lo + ((hi - lo) * k) / (SAMPLES - 1))
    const exp = xs.map((S) => payoffAtExpiry(legs, S) * multiplier)
    const now = xs.map((S) => valueToday(legs, S, mk) * multiplier)
    // exact expiry polyline: the range ends and every kink inside it
    const kinks = [lo, ...nodesOf(legs).filter((k) => k > lo && k < hi), hi]
    const expLine = kinks.map((S) => [S, payoffAtExpiry(legs, S) * multiplier] as [number, number])
    const be = breakevens(legs)
    const ext = payoffExtremes(legs)
    const g = strategyGreeks(legs, spot, mk)
    return { xs, exp, now, expLine, be, ext, g, net: netPremium(legs) * multiplier }
  }, [legs, lo, hi, multiplier, T, rate, vol, dividend, spot])

  const STRIP = stats ? 44 : 0
  const LEG = legend ? 34 : 0
  const svgH = Math.max(160, height - STRIP - LEG)
  const padL = width < 480 ? 46 : 58
  const padR = 14
  const padT = 16
  const axisH = 26
  const plotW = Math.max(0, width - padL - padR)
  const plotB = svgH - axisH

  const all = [...m.exp, ...(today ? m.now : []), 0].filter(Number.isFinite)
  const yMin = all.reduce((a, v) => Math.min(a, v), 0)
  const yMax = all.reduce((a, v) => Math.max(a, v), 0)
  const padY = (yMax - yMin || 1) * 0.08
  const [yLo, yHi] = niceDomain(yMin - padY, yMax + padY, 5)
  const x = scale(lo, hi, padL, padL + plotW)
  const y = scale(yLo, yHi, plotB, padT)
  const y0 = y(0)

  const expPath = m.expLine.map(([S, v], k) => `${k ? 'L' : 'M'}${x(S).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const nowPath = m.xs.map((S, k) => `${k ? 'L' : 'M'}${x(S).toFixed(1)},${y(m.now[k]).toFixed(1)}`).join('')
  const area = `${expPath}L${x(hi).toFixed(1)},${y0.toFixed(1)}L${x(lo).toFixed(1)},${y0.toFixed(1)}Z`

  const spotIdx = clamp(Math.round(((spot - lo) / (hi - lo || 1)) * (SAMPLES - 1)), 0, SAMPLES - 1)
  const ptr = plotPointer(
    width,
    (px) => {
      setKbd(false)
      if (px < padL - 4 || px > padL + plotW + 4 || plotW <= 0) return setHover(null)
      setHover(clamp(Math.round(((px - padL) / plotW) * (SAMPLES - 1)), 0, SAMPLES - 1))
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    const next = stepKey(e, hover, SAMPLES, { big: 10, from: spotIdx })
    if (next === undefined) return
    e.preventDefault()
    setKbd(next != null)
    setHover(next)
  }

  const strikes = legs.filter((l) => l.kind !== 'stock' && l.strike != null && l.strike >= lo && l.strike <= hi)
  const strikeSet = [...new Set(strikes.map((l) => l.strike!))].sort((a, b) => a - b)
  const tagOf = (k: number) =>
    legs
      .filter((l) => l.kind !== 'stock' && l.strike === k)
      .map((l) => `${l.side === 'short' ? '−' : '+'}${l.kind === 'call' ? 'C' : 'P'}`)
      .join(' ')

  const hS = hover != null ? m.xs[hover] : null
  const hExp = hover != null ? m.exp[hover] : 0
  const hNow = hover != null ? m.now[hover] : 0
  const hDelta = hS != null ? strategyGreeks(legs, hS, mkt).delta * multiplier : 0
  const bounded = (v: number) => Number.isFinite(v) && v >= yLo && v <= yHi

  const legText = legs.map(legName).join(', ')
  const name = ariaLabel ?? `Payoff of ${legs.length}-leg strategy on ${underlying} (${legText}); breakevens ${m.be.map(formatPrice).join(' and ') || 'none'}; max profit ${money(m.ext.maxProfit)}, max loss ${money(m.ext.maxLoss)}`

  return (
    <div className={cn('relative flex flex-col', className)}>
      {stats && (
        <div ref={stripRef} className="mb-2.5 flex min-h-[34px] flex-wrap items-center gap-x-5 gap-y-1 border-b border-border pb-2">
          <Stat label={m.net < 0 ? 'Net debit' : 'Net credit'}>{fx(Math.abs(m.net), 0)}</Stat>
          <Stat label="Max profit" color="var(--green)">
            {m.ext.maxProfit === Infinity ? '∞' : format(m.ext.maxProfit * multiplier)}
          </Stat>
          <Stat label="Max loss" color="var(--red)">
            {m.ext.maxLoss === -Infinity ? '−∞' : format(m.ext.maxLoss * multiplier)}
          </Stat>
          <Stat label={m.be.length === 1 ? 'Breakeven' : 'Breakevens'}>{m.be.length ? m.be.map(formatPrice).join(' · ') : '–'}</Stat>
          <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-fg-3">
            <Stat label="Δ">{fx(m.g.delta * multiplier, 1)}</Stat>
            <Stat label="Γ">{fx(m.g.gamma * multiplier, 2)}</Stat>
            <Stat label="Θ/day">{signed((m.g.theta / 365) * multiplier, 2, '', locale)}</Stat>
            <Stat label="Vega">{signed((m.g.vega / 100) * multiplier, 2, '', locale)}</Stat>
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
        {width > 0 && plotW > 0 && (
          <svg width={width} height={svgH} className="block">
            <defs>
              <clipPath id={`${uid}-up`}>
                <rect x={padL} y={padT - 2} width={plotW} height={Math.max(0, y0 - padT + 2)} />
              </clipPath>
              <clipPath id={`${uid}-dn`}>
                <rect x={padL} y={y0} width={plotW} height={Math.max(0, plotB - y0)} />
              </clipPath>
              <linearGradient id={`${uid}-pg`} x1="0" x2="0" y1={padT} y2={y0} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="var(--green)" stopOpacity={0.32} />
                <stop offset="1" stopColor="var(--green)" stopOpacity={0.06} />
              </linearGradient>
              <linearGradient id={`${uid}-lg`} x1="0" x2="0" y1={y0} y2={plotB} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="var(--red)" stopOpacity={0.06} />
                <stop offset="1" stopColor="var(--red)" stopOpacity={0.32} />
              </linearGradient>
            </defs>

            {/* grid */}
            {ticks(yLo, yHi, 5).map((t) => (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : '2 4'} />
                <text x={padL - 8} y={y(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {format(t)}
                </text>
              </g>
            ))}

            {/* strikes */}
            {strikeSet.map((k) => (
              <g key={k} pointerEvents="none">
                <line x1={x(k)} x2={x(k)} y1={padT} y2={plotB} stroke="var(--fg-4)" strokeDasharray="1 3" />
                <text x={x(k)} y={padT + 2} textAnchor="middle" className="num fill-fg-3 text-[10px] font-medium" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                  {tagOf(k)} {formatPrice(k).replace(/[.,]00$/, '')}
                </text>
              </g>
            ))}

            {/* profit / loss shading */}
            <path d={area} fill={`url(#${uid}-pg)`} clipPath={`url(#${uid}-up)`} className="anim-fade" />
            <path d={area} fill={`url(#${uid}-lg)`} clipPath={`url(#${uid}-dn)`} className="anim-fade" />

            {/* max profit / loss guides */}
            {bounded(m.ext.maxProfit * multiplier) && m.ext.maxProfit > 0 && (
              <g pointerEvents="none">
                <line x1={padL} x2={padL + plotW} y1={y(m.ext.maxProfit * multiplier)} y2={y(m.ext.maxProfit * multiplier)} stroke="var(--green)" strokeDasharray="4 3" opacity={0.7} />
                <text x={padL + plotW - 4} y={y(m.ext.maxProfit * multiplier) - 5} textAnchor="end" className="num text-[10.5px] font-semibold" fill="var(--green)" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                  Max profit {format(m.ext.maxProfit * multiplier)}
                </text>
              </g>
            )}
            {bounded(m.ext.maxLoss * multiplier) && m.ext.maxLoss < 0 && (
              <g pointerEvents="none">
                <line x1={padL} x2={padL + plotW} y1={y(m.ext.maxLoss * multiplier)} y2={y(m.ext.maxLoss * multiplier)} stroke="var(--red)" strokeDasharray="4 3" opacity={0.7} />
                <text x={padL + plotW - 4} y={y(m.ext.maxLoss * multiplier) + 13} textAnchor="end" className="num text-[10.5px] font-semibold" fill="var(--red)" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                  Max loss {format(m.ext.maxLoss * multiplier)}
                </text>
              </g>
            )}

            {/* zero line */}
            <line x1={padL} x2={padL + plotW} y1={Math.round(y0) + 0.5} y2={Math.round(y0) + 0.5} stroke="var(--fg-3)" />

            {/* curves */}
            {today && <path d={nowPath} fill="none" stroke="var(--fg-2)" strokeWidth={1.5} strokeDasharray="5 3" strokeLinejoin="round" className="anim-fade" />}
            <path d={expPath} fill="none" stroke="var(--fg)" strokeWidth={2} strokeLinejoin="round" className="anim-fade" />

            {/* spot */}
            {spot >= lo && spot <= hi && (
              <g pointerEvents="none">
                <line x1={x(spot)} x2={x(spot)} y1={padT + 10} y2={plotB} stroke="var(--accent)" strokeWidth={1.25} />
                {today && <circle cx={x(spot)} cy={y(valueToday(legs, spot, mkt) * multiplier)} r={3.5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2} />}
              </g>
            )}

            {/* breakevens */}
            {m.be
              .filter((b) => b >= lo && b <= hi)
              .map((b, k) => (
                <g key={b} pointerEvents="none">
                  <circle cx={x(b)} cy={y0} r={4} fill="var(--surface)" stroke="var(--fg)" strokeWidth={1.75} />
                  <text
                    x={x(b) + (k % 2 ? 6 : -6)}
                    y={y0 + (k % 2 ? 15 : -8)}
                    textAnchor={k % 2 ? 'start' : 'end'}
                    className="num fill-fg text-[11px] font-semibold"
                    stroke="var(--surface)"
                    strokeWidth={3.5}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    BE {formatPrice(b)}
                  </text>
                </g>
              ))}

            {/* price axis */}
            <line x1={padL} x2={padL + plotW} y1={plotB + 0.5} y2={plotB + 0.5} stroke="var(--border-strong)" />
            {ticks(lo, hi, Math.max(3, Math.floor(plotW / 80))).map((t) => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={plotB} y2={plotB + 4} stroke="var(--fg-4)" />
                <text x={x(t)} y={svgH - 7} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                  {formatPrice(t).replace(/[.,]00$/, '')}
                </text>
              </g>
            ))}
            {spot >= lo && spot <= hi && hover == null && (
              <AxisTag x={clamp(x(spot), padL + 34, padL + plotW - 34)} y={svgH - axisH / 2} text={`Spot ${formatPrice(spot)}`} fill="var(--accent)" align="center" />
            )}

            {/* crosshair */}
            {hover != null && hS != null && (
              <g pointerEvents="none">
                <line x1={x(hS)} x2={x(hS)} y1={padT} y2={plotB} stroke="var(--fg-3)" strokeDasharray="3 3" />
                {today && <circle cx={x(hS)} cy={y(hNow)} r={3} fill="var(--surface)" stroke="var(--fg-2)" strokeWidth={1.5} />}
                <circle cx={x(hS)} cy={y(hExp)} r={4} fill="var(--surface)" stroke={hExp >= 0 ? 'var(--green)' : 'var(--red)'} strokeWidth={2} />
                {kbd && <circle {...ringCircle(x(hS), y(hExp), 4)} />}
                <AxisTag x={clamp(x(hS), padL + 30, padL + plotW - 30)} y={svgH - axisH / 2} text={formatPrice(hS)} fill="var(--fg)" align="center" />
              </g>
            )}
          </svg>
        )}
        {hover != null && hS != null && width > 0 && (
          <Tip
            x={x(hS)}
            y={padT + 24}
            anchor="top"
            width={width}
            w={204}
            title={`${underlying} at ${formatPrice(hS)}`}
            rows={[
              { label: 'At expiry', value: format(hExp), color: hExp >= 0 ? 'var(--green)' : 'var(--red)', strong: true },
              ...(today ? [{ label: `Today (${days}d)`, value: format(hNow), color: 'var(--fg-2)', dashed: true }] : []),
              { label: 'Move from spot', value: spot ? signed(((hS - spot) / spot) * 100, 1, '%', locale) : '–' },
              { label: 'Position Δ', value: fx(hDelta, 1) },
            ]}
            footer={hExp >= 0 ? 'In profit at expiry' : 'At a loss at expiry'}
          />
        )}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-fg-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-full bg-fg" />
            At expiry
          </span>
          {today && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 border-t-[1.5px] border-dashed border-fg-2" />
              Today, {days}d
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-[2px] rounded-full bg-accent" />
            Spot
          </span>
          <span className="ml-auto flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-fg-3">
            {legs.map((l, k) => (
              <span key={k} className="num whitespace-nowrap">
                <span className={l.side === 'short' ? 'text-red' : 'text-green'}>{l.side === 'short' ? '−' : '+'}</span>
                {l.qty ?? 1} {l.kind === 'stock' ? underlying : `${formatPrice(l.strike ?? 0).replace(/[.,]00$/, '')} ${l.kind === 'call' ? 'C' : 'P'}`} @ {formatPrice(l.premium)}
              </span>
            ))}
          </span>
        </div>
      )}
      {stats && width > 0 && <ExportMirror target={stripRef} />}
      {legend && width > 0 && <ExportMirror target={legendRef} />}
      {hover != null && hS != null && (
        <div className="sr-only" aria-live="polite">
          {`At ${formatPrice(hS)}: ${format(hExp)} at expiry${today ? `, ${format(hNow)} today` : ''}`}
        </div>
      )}
      <ChartDataTable
        caption={`P&L of the strategy (${legText}) by ${underlying} price`}
        columns={[
          { key: 'price', label: 'Price', format: (v) => formatPrice(Number(v)) },
          { key: 'expiry', label: 'P&L at expiry', format: (v) => format(Number(v)) },
          { key: 'today', label: 'P&L today', format: (v) => format(Number(v)) },
        ]}
        rows={optionPayoffToRows(legs, { spot, days, rate, vol, dividend, multiplier, range: [lo, hi] })}
      />
    </div>
  )
}
