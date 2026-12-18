import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { seeded } from '@/lib/format'
import { ChartDataTable } from '../a11y'
import { ringCircle } from '../bi/interaction'
import { ExportMirror } from '../science/parts'
import { AxisTag, Stat, Tip } from './parts'
import { clamp, fixed, mix, niceDomain, plotPointer, scale, stepKey, ticks } from './util'

/** One asset (or asset class) in the investable universe. */
export interface FrontierAsset {
  id: string
  name: string
  /** Expected annual return (0.065 = 6.5%). */
  mu: number
  /** Annual volatility (0.15 = 15%). */
  sigma: number
  color?: string
}

/** A portfolio on (or inside) the frontier. */
export interface FrontierPoint {
  /** Expected return. */
  ret: number
  /** Volatility (standard deviation of return). */
  vol: number
  /** (ret − risk-free) / vol. */
  sharpe: number
  /** Weights in asset order; they sum to 1. */
  weights: number[]
  /** On the upper, efficient branch (return at or above the minimum-variance portfolio). */
  efficient?: boolean
}

export type FrontierConstraint = 'long-only' | 'long-short'

export interface EfficientFrontierProps {
  assets: FrontierAsset[]
  /** Correlation matrix in asset order; with the assets' `sigma` it gives the covariance. */
  correlation?: number[][]
  /** Covariance matrix in asset order (wins over `correlation`). */
  covariance?: number[][]
  /** Annual risk-free rate for the Sharpe ratio and the capital market line. Default 0.02. */
  riskFree?: number
  /** Long-only (weights ≥ 0, solved by quadratic programming) or long-short (closed form). */
  constraint?: FrontierConstraint
  /** Random long-only portfolios drawn as a cloud, coloured by Sharpe ratio (0 for none). */
  portfolios?: number
  /** Seed for the random cloud, so it is the same on every render. */
  seed?: number
  /** Capital market line from the risk-free rate through the tangency portfolio. */
  cml?: boolean
  /** Band under the plot with the weights along the efficient frontier. */
  composition?: boolean
  /** Total height including the summary strip and legend. */
  height?: number
  stats?: boolean
  legend?: boolean
  /** Percent text for returns and volatility (default one decimal, "6.4%"). */
  format?: (v: number) => string
  /** BCP 47 locale for numbers (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of the two key portfolios. */
  ariaLabel?: string
  className?: string
}

/* The accent is kept for the tangency portfolio and the cloud, so assets never use it. */
const PALETTE = ['var(--sky)', 'var(--violet)', 'var(--amber)', 'var(--teal)', 'var(--pink)', 'var(--orange)', 'var(--blue)', 'var(--lime)', 'var(--red)']
const colorOf = (a: FrontierAsset, i: number) => a.color ?? PALETTE[i % PALETTE.length]

/* ------------------------------------------------------------------ */
/*  Linear algebra                                                    */
/* ------------------------------------------------------------------ */

/** Covariance from volatilities and a correlation matrix: Σᵢⱼ = σᵢ σⱼ ρᵢⱼ. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function covarianceFromCorrelation(sigmas: number[], corr: number[][]) {
  return sigmas.map((si, i) => sigmas.map((sj, j) => si * sj * (i === j ? 1 : (corr[i]?.[j] ?? 0))))
}

/** Solves A x = b by Gaussian elimination with partial pivoting; null when A is (numerically) singular. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  const scaleOf = Math.max(1e-300, ...A.flat().map(Math.abs))
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-13 * scaleOf) return null
    if (p !== c) [M[p], M[c]] = [M[c], M[p]]
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c]
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  const x = Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n]
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]
    x[r] = s / M[r][r]
  }
  return x
}

const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0)
const mulVec = (M: number[][], v: number[]) => M.map((row) => dot(row, v))

/** Expected return, volatility and Sharpe ratio of a weight vector. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function portfolioStats(weights: number[], mu: number[], cov: number[][], riskFree = 0): FrontierPoint {
  const ret = dot(weights, mu)
  const vol = Math.sqrt(Math.max(0, dot(weights, mulVec(cov, weights))))
  return { ret, vol, sharpe: vol > 0 ? (ret - riskFree) / vol : 0, weights }
}

/**
 * Merton's frontier constants: A = 1ᵀΣ⁻¹1, B = 1ᵀΣ⁻¹μ, C = μᵀΣ⁻¹μ, D = AC − B².
 * The long-short frontier is σ²(m) = (A m² − 2B m + C) / D.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function frontierConstants(mu: number[], cov: number[][]) {
  const n = mu.length
  const inv1 = solveLinear(cov, Array<number>(n).fill(1))
  const invMu = solveLinear(cov, mu)
  if (!inv1 || !invMu) return null
  const A = inv1.reduce((s, v) => s + v, 0)
  const B = invMu.reduce((s, v) => s + v, 0)
  const C = dot(mu, invMu)
  return { A, B, C, D: A * C - B * B, inv1, invMu }
}

/**
 * Minimises ½ wᵀQw subject to R w = b and w ≥ 0 by a primal active-set method, from a
 * feasible start `w0` whose free set is `free0`. Small dense problems (assets ≤ ~30).
 */
function nonNegQP(Q: number[][], R: number[][], b: number[], w0: number[], free0: boolean[]) {
  const n = w0.length
  const w = [...w0]
  const free = [...free0]
  for (let iter = 0; iter < 60 + 8 * n; iter++) {
    const F = free.flatMap((f, i) => (f ? [i] : []))
    let rows = R
    let sol: number[] | null = null
    // Rows can become dependent on a small free set (e.g. equal returns); drop trailing rows then.
    for (let k = R.length; k >= 1 && !sol; k--) {
      rows = R.slice(0, k)
      const m = F.length
      const K: number[][] = []
      for (let a = 0; a < m; a++) K.push([...F.map((j) => Q[F[a]][j]), ...rows.map((r) => -r[F[a]])])
      for (const r of rows) K.push([...F.map((j) => r[j]), ...rows.map(() => 0)])
      sol = solveLinear(K, [...F.map(() => 0), ...b.slice(0, k)])
    }
    if (!sol) break
    const lambda = sol.slice(F.length)
    const p = F.map((j, a) => sol![a] - w[j])
    if (p.every((v) => Math.abs(v) < 1e-12)) {
      // Stationary on this face: a bound whose multiplier is negative should be released.
      const g = mulVec(Q, w)
      let worst = -1
      let nu = -1e-12
      for (let i = 0; i < n; i++) {
        if (free[i]) continue
        const v = g[i] - rows.reduce((s, r, k) => s + lambda[k] * r[i], 0)
        if (v < nu) {
          nu = v
          worst = i
        }
      }
      if (worst < 0) break
      free[worst] = true
      continue
    }
    let alpha = 1
    let block = -1
    F.forEach((j, a) => {
      if (p[a] < -1e-15) {
        const s = -w[j] / p[a]
        if (s < alpha) {
          alpha = s
          block = j
        }
      }
    })
    F.forEach((j, a) => (w[j] += alpha * p[a]))
    if (block >= 0) {
      w[block] = 0
      free[block] = false
    }
  }
  return w.map((v) => (v < 0 && v > -1e-12 ? 0 : v))
}

/** The global minimum-variance portfolio (closed form when long-short, quadratic programme when long-only). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function minVariancePortfolio(mu: number[], cov: number[][], { longOnly = false, riskFree = 0 } = {}): FrontierPoint | null {
  const n = mu.length
  if (!n) return null
  if (!longOnly) {
    const k = frontierConstants(mu, cov)
    if (!k) return null
    return portfolioStats(k.inv1.map((v) => v / k.A), mu, cov, riskFree)
  }
  const w = nonNegQP(cov, [Array<number>(n).fill(1)], [1], Array<number>(n).fill(1 / n), Array<boolean>(n).fill(true))
  return portfolioStats(w, mu, cov, riskFree)
}

/**
 * Minimum-variance weights for a target expected return. Long-short uses Merton's closed
 * form w = λΣ⁻¹1 + γΣ⁻¹μ; long-only solves the quadratic programme (null when the target
 * is outside the assets' returns).
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function frontierWeights(mu: number[], cov: number[][], target: number, { longOnly = false } = {}): number[] | null {
  const n = mu.length
  if (!n) return null
  if (!longOnly) {
    const k = frontierConstants(mu, cov)
    if (!k || Math.abs(k.D) < 1e-18) return null
    const lam = (k.C - k.B * target) / k.D
    const gam = (k.A * target - k.B) / k.D
    return k.inv1.map((v, i) => lam * v + gam * k.invMu[i])
  }
  let lo = 0
  let hi = 0
  mu.forEach((m, i) => {
    if (m < mu[lo]) lo = i
    if (m > mu[hi]) hi = i
  })
  const span = mu[hi] - mu[lo]
  if (target < mu[lo] - 1e-12 || target > mu[hi] + 1e-12) return null
  const w0 = Array<number>(n).fill(0)
  const free0 = Array<boolean>(n).fill(false)
  if (span < 1e-15) {
    w0.fill(1 / n)
    free0.fill(true)
  } else {
    const t = clamp((target - mu[lo]) / span, 0, 1)
    w0[lo] = 1 - t
    w0[hi] = t
    free0[lo] = free0[hi] = true
  }
  return nonNegQP(cov, [Array<number>(n).fill(1), mu], [1, target], w0, free0)
}

/**
 * The tangency (maximum-Sharpe) portfolio for a risk-free rate. Long-short: w ∝ Σ⁻¹(μ − r𝟙),
 * null when the rate is at or above the minimum-variance return (no tangency on the efficient
 * branch). Long-only: min yᵀΣy subject to (μ − r)ᵀy = 1, y ≥ 0, then w = y / Σy.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function tangencyPortfolio(mu: number[], cov: number[][], riskFree = 0, { longOnly = false } = {}): FrontierPoint | null {
  const n = mu.length
  const ex = mu.map((m) => m - riskFree)
  if (!longOnly) {
    const z = solveLinear(cov, ex)
    if (!z) return null
    const s = z.reduce((a, v) => a + v, 0)
    if (s <= 1e-15) return null
    return portfolioStats(z.map((v) => v / s), mu, cov, riskFree)
  }
  let best = -1
  ex.forEach((e, i) => {
    if (e > 0 && (best < 0 || e > ex[best])) best = i
  })
  if (best < 0) return null
  const y0 = Array<number>(n).fill(0)
  y0[best] = 1 / ex[best]
  const free0 = y0.map((v) => v > 0)
  const y = nonNegQP(cov, [ex], [1], y0, free0)
  const s = y.reduce((a, v) => a + v, 0)
  if (s <= 0) return null
  return portfolioStats(
    y.map((v) => v / s),
    mu,
    cov,
    riskFree,
  )
}

/**
 * The minimum-variance frontier as `points` portfolios from the lowest to the highest target
 * return, each flagged efficient (at or above the minimum-variance return) or not.
 * Long-only spans the assets' returns; long-short runs `stretch` of that span further up.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function frontierCurve(mu: number[], cov: number[][], { longOnly = false, riskFree = 0, points = 80, stretch = 0.3 } = {}): FrontierPoint[] {
  const gmv = minVariancePortfolio(mu, cov, { longOnly, riskFree })
  if (!gmv || !mu.length) return []
  const lo = Math.min(...mu)
  const hi = Math.max(...mu)
  const top = longOnly ? hi : hi + stretch * (hi - lo)
  const bottom = longOnly ? lo : Math.max(gmv.ret - (top - gmv.ret) * 0.25, Math.min(lo, gmv.ret) - (hi - lo) * 0.1)
  const out: FrontierPoint[] = []
  // The lower branch gets a third of the samples, the efficient branch the rest, meeting at the GMV.
  const nLow = Math.max(2, Math.round(points / 3))
  const nHigh = Math.max(2, points - nLow)
  const targets = [
    ...Array.from({ length: nLow }, (_, k) => bottom + ((gmv.ret - bottom) * k) / nLow),
    ...Array.from({ length: nHigh + 1 }, (_, k) => gmv.ret + ((top - gmv.ret) * k) / nHigh),
  ]
  for (const t of targets) {
    const w = Math.abs(t - gmv.ret) < 1e-14 ? gmv.weights : frontierWeights(mu, cov, t, { longOnly })
    if (!w) continue
    const p = portfolioStats(w, mu, cov, riskFree)
    out.push({ ...p, efficient: t >= gmv.ret - 1e-12 })
  }
  return out
}

/**
 * Random long-only portfolios for the feasible cloud: weights from powered exponential
 * draws, so some portfolios spread across every asset and others concentrate in a few.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function randomPortfolios(count: number, assets: number, seed = 7): number[][] {
  const rnd = seeded(seed)
  const out: number[][] = []
  for (let k = 0; k < count; k++) {
    const q = [1, 1.6, 2.6, 4][k % 4]
    const x = Array.from({ length: assets }, () => Math.pow(-Math.log(Math.max(1e-12, rnd())), q))
    const s = x.reduce((a, v) => a + v, 0) || 1
    out.push(x.map((v) => v / s))
  }
  return out
}

function covarianceOf(assets: FrontierAsset[], covariance?: number[][], correlation?: number[][]) {
  if (covariance) return covariance
  const n = assets.length
  const corr = correlation ?? Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)))
  return covarianceFromCorrelation(
    assets.map((a) => a.sigma),
    corr,
  )
}

/** The efficient frontier as rows (return, volatility, Sharpe and each asset's weight), for CSV and tables. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function efficientFrontierToRows(
  assets: FrontierAsset[],
  { correlation, covariance, riskFree = 0.02, constraint = 'long-only', points = 24 }: { correlation?: number[][]; covariance?: number[][]; riskFree?: number; constraint?: FrontierConstraint; points?: number } = {},
) {
  const cov = covarianceOf(assets, covariance, correlation)
  const mu = assets.map((a) => a.mu)
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4
  return frontierCurve(mu, cov, { longOnly: constraint === 'long-only', riskFree, points: Math.round(points * 1.5) })
    .filter((p) => p.efficient)
    .map((p) => ({
      return: r4(p.ret),
      volatility: r4(p.vol),
      sharpe: Math.round(p.sharpe * 1000) / 1000,
      ...Object.fromEntries(assets.map((a, i) => [a.name, r4(p.weights[i])])),
    }))
}

/* ------------------------------------------------------------------ */
/*  Weight bar (the readout's composition)                            */
/* ------------------------------------------------------------------ */

function WeightBar({ weights, assets, pct }: { weights: number[]; assets: FrontierAsset[]; pct: (v: number) => string }) {
  const gross = weights.reduce((s, v) => s + Math.abs(v), 0) || 1
  const order = weights.map((w, i) => [w, i] as const).filter(([w]) => Math.abs(w) >= 0.0005)
  const top = [...order].sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 5)
  const short = weights.some((w) => w < -0.0005)
  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-[3px] bg-surface-3">
        {order.map(([w, i]) => (
          <span
            key={i}
            className="h-full"
            style={{
              width: `${(Math.abs(w) / gross) * 100}%`,
              background: w < 0 ? `repeating-linear-gradient(135deg, ${colorOf(assets[i], i)} 0 2px, transparent 2px 4px)` : colorOf(assets[i], i),
            }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex flex-col gap-0.5">
        {top.map(([w, i]) => (
          <span key={i} className="flex min-w-0 items-center gap-1">
            <span className="size-1.5 shrink-0 rounded-full" style={{ background: colorOf(assets[i], i) }} />
            <span className="truncate">{assets[i].name}</span>
            <span className="num ml-auto text-fg-2">{pct(w)}</span>
          </span>
        ))}
      </div>
      {short && <div className="mt-1 text-[10.5px]">Hatched: short positions</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

type Target = { kind: 'frontier' | 'gmv' | 'tangency' | 'asset' | 'random'; p: FrontierPoint; idx: number; px: number; py: number }

/**
 * Efficient frontier: Markowitz mean–variance analysis of a set of assets. The minimum-
 * variance frontier is drawn from the expected returns and the covariance matrix, either
 * long-short (Merton's closed form) or long-only (an exact active-set quadratic programme
 * per target return), with the efficient branch solid and the inefficient branch dashed.
 * A cloud of random long-only portfolios shows the feasible set, shaded by Sharpe ratio;
 * the global minimum-variance and maximum-Sharpe (tangency) portfolios are marked, the
 * capital market line runs from the risk-free rate through the tangency, and each asset
 * sits at its own risk and return. A band under the plot shares the volatility axis and
 * shows how the weights shift along the efficient frontier.
 *
 * Data: `assets` (`{ id, name, mu, sigma, color? }`) and `correlation` (or `covariance`),
 * plus `riskFree`. Comfortable with 3–12 assets.
 *
 * Interaction: hover or tap any portfolio, asset or frontier point to read its return,
 * volatility, Sharpe ratio and weights; drag across the band to scrub the frontier.
 * Focus the plot and use ←/→ to walk the efficient frontier (Shift for bigger steps),
 * Home/End, Esc clears.
 */
export function EfficientFrontier({
  assets,
  correlation,
  covariance,
  riskFree = 0.02,
  constraint = 'long-only',
  portfolios = 1800,
  seed = 7,
  cml = true,
  composition = true,
  height = 560,
  stats = true,
  legend = true,
  format: formatProp,
  locale,
  ariaLabel,
  className,
}: EfficientFrontierProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const stripRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<Target | null>(null)
  const [kbd, setKbd] = useState(false)
  const longOnly = constraint === 'long-only'
  const pct = formatProp ?? ((v: number) => `${fixed(v * 100, 1, locale)}%`)
  const fx = (v: number, d: number) => fixed(v, d, locale)

  const m = useMemo(() => {
    const cov = covarianceOf(assets, covariance, correlation)
    const mu = assets.map((a) => a.mu)
    const curve = frontierCurve(mu, cov, { longOnly, riskFree, points: 96 })
    const gmv = minVariancePortfolio(mu, cov, { longOnly, riskFree })
    const tan = tangencyPortfolio(mu, cov, riskFree, { longOnly })
    const cloud = randomPortfolios(portfolios, assets.length, seed).map((w) => portfolioStats(w, mu, cov, riskFree))
    const singles = assets.map((_, i) => portfolioStats(mu.map((__, j) => (j === i ? 1 : 0)), mu, cov, riskFree))
    const eff = curve.filter((p) => p.efficient)
    return { cov, mu, curve, gmv, tan, cloud, singles, eff }
  }, [assets, correlation, covariance, longOnly, riskFree, portfolios, seed])

  /* ---------------------------------------------------------- layout -- */
  const STRIP = stats ? 44 : 0
  const LEG = legend ? 34 : 0
  const svgH = Math.max(220, height - STRIP - LEG)
  const bandH = composition && m.eff.length > 1 ? Math.round(clamp(svgH * 0.16, 46, 84)) : 0
  const bandGap = bandH ? 30 : 0
  const padL = width < 480 ? 44 : 54
  const padR = 18
  const padT = 14
  const axisH = 30
  const plotW = Math.max(0, width - padL - padR)
  const plotB = svgH - axisH - bandH - bandGap
  const bandT = plotB + axisH + 8
  const bandB = bandT + bandH

  const vols = [...m.singles.map((p) => p.vol), ...m.eff.map((p) => p.vol), ...m.cloud.map((p) => p.vol), m.tan?.vol ?? 0]
  const rets = [...m.singles.map((p) => p.ret), ...m.curve.map((p) => p.ret), ...m.cloud.map((p) => p.ret), riskFree]
  const [, xHi] = niceDomain(0, Math.max(...vols) * 1.06, 6)
  const rLo = Math.min(...rets)
  const rHi = Math.max(...rets)
  const [yLo, yHi] = niceDomain(rLo - (rHi - rLo) * 0.05, rHi + (rHi - rLo) * 0.06, 5)
  const x = scale(0, xHi, padL, padL + plotW)
  const y = scale(yLo, yHi, plotB, padT)
  const inPlot = (p: FrontierPoint) => p.vol <= xHi && p.ret >= yLo && p.ret <= yHi

  const sh = m.cloud.map((p) => p.sharpe)
  const sMin = sh.length ? Math.min(...sh) : 0
  const sMax = sh.length ? Math.max(...sh, m.tan?.sharpe ?? 0) : 1
  const sharpeColor = (s: number) => mix('var(--accent)', 'var(--fg-4)', 8 + 92 * Math.pow(clamp((s - sMin) / (sMax - sMin || 1), 0, 1), 1.3))

  const path = (pts: FrontierPoint[]) =>
    pts
      .filter(inPlot)
      .map((p, k) => `${k ? 'L' : 'M'}${x(p.vol).toFixed(1)},${y(p.ret).toFixed(1)}`)
      .join('')
  const effPath = path(m.eff)
  const lowPath = path(m.curve.filter((p) => !p.efficient || p === m.eff[0]))

  /* CML: from (0, rf) through the tangency, clipped to the plot. */
  const cmlEnd = (() => {
    if (!m.tan || m.tan.vol <= 0) return null
    const slope = (m.tan.ret - riskFree) / m.tan.vol
    let v = xHi
    if (riskFree + slope * v > yHi) v = (yHi - riskFree) / slope
    return { v, r: riskFree + slope * v }
  })()

  /* Composition band: weights along the efficient frontier, stacked by volatility. */
  const band = (() => {
    if (!bandH || m.eff.length < 2) return null
    const pts = m.eff.filter((p) => p.vol <= xHi)
    const pos = pts.map((p) => p.weights.reduce((s, w) => s + Math.max(0, w), 0))
    const neg = pts.map((p) => p.weights.reduce((s, w) => s + Math.min(0, w), 0))
    const top = Math.max(1, ...pos)
    const bot = Math.min(0, ...neg)
    const by = scale(bot, top, bandB, bandT)
    const layers = assets.map((_, i) => {
      const up: string[] = []
      const dn: string[] = []
      pts.forEach((p, k) => {
        const w = p.weights[i]
        const below = p.weights.slice(0, i).reduce((s, v) => s + (w >= 0 ? Math.max(0, v) : Math.min(0, v)), 0)
        const a = below
        const b = below + w
        up[k] = `${x(p.vol).toFixed(1)},${by(b).toFixed(1)}`
        dn[k] = `${x(p.vol).toFixed(1)},${by(a).toFixed(1)}`
      })
      return `M${up.join('L')}L${dn.reverse().join('L')}Z`
    })
    return { pts, layers, y0: by(0), x0: x(pts[0].vol), x1: x(pts[pts.length - 1].vol) }
  })()

  /* Asset labels, nudged apart vertically. */
  const labels = (() => {
    const items = m.singles.map((p, i) => ({ i, px: x(p.vol), py: y(p.ret), ly: y(p.ret) }))
    const sorted = [...items].sort((a, b) => a.py - b.py)
    for (let k = 1; k < sorted.length; k++) {
      const prev = sorted[k - 1]
      const cur = sorted[k]
      if (Math.abs(cur.px - prev.px) < 120 && cur.ly - prev.ly < 13) cur.ly = prev.ly + 13
    }
    return items
  })()

  /* -------------------------------------------------------- targets -- */
  const targets: Target[] = (() => {
    const t: Target[] = []
    m.eff.forEach((p, idx) => inPlot(p) && t.push({ kind: 'frontier', p, idx, px: x(p.vol), py: y(p.ret) }))
    if (m.gmv) t.push({ kind: 'gmv', p: m.gmv, idx: 0, px: x(m.gmv.vol), py: y(m.gmv.ret) })
    if (m.tan && inPlot(m.tan)) t.push({ kind: 'tangency', p: m.tan, idx: 0, px: x(m.tan.vol), py: y(m.tan.ret) })
    m.singles.forEach((p, idx) => t.push({ kind: 'asset', p, idx, px: x(p.vol), py: y(p.ret) }))
    return t
  })()

  const effTargets = targets.filter((t) => t.kind === 'frontier')

  const ptr = plotPointer(
    width,
    (px, py) => {
      setKbd(false)
      if (plotW <= 0) return
      if (band && py >= bandT - 6 && py <= bandB + 6) {
        // Scrub the frontier by volatility in the band.
        let best: Target | null = null
        for (const t of effTargets) if (!best || Math.abs(t.px - px) < Math.abs(best.px - px)) best = t
        return setHover(best)
      }
      let best: Target | null = null
      let bd = 26 * 26
      for (const t of targets) {
        const bias = t.kind === 'frontier' ? 0 : t.kind === 'random' ? 40 : -30
        const d = (t.px - px) ** 2 + (t.py - py) ** 2 + bias
        if (d < bd) {
          bd = d
          best = t
        }
      }
      if (!best) {
        // The cloud last: nearest random portfolio within 10px.
        let cd = 10 * 10
        m.cloud.forEach((p, idx) => {
          if (!inPlot(p)) return
          const cx = x(p.vol)
          const cy = y(p.ret)
          const d = (cx - px) ** 2 + (cy - py) ** 2
          if (d < cd) {
            cd = d
            best = { kind: 'random', p, idx, px: cx, py: cy }
          }
        })
      }
      setHover(best)
    },
    () => setHover(null),
  )

  const tanIdx = m.tan ? effTargets.reduce((b, t, k) => (Math.abs(t.p.vol - m.tan!.vol) < Math.abs(effTargets[b].p.vol - m.tan!.vol) ? k : b), 0) : 0
  const onKey = (e: KeyboardEvent) => {
    const cur = hover?.kind === 'frontier' ? effTargets.findIndex((t) => t.idx === hover.idx) : null
    const next = stepKey(e, cur != null && cur >= 0 ? cur : null, effTargets.length, { big: 8, from: tanIdx })
    if (next === undefined) return
    e.preventDefault()
    setKbd(next != null)
    setHover(next == null ? null : effTargets[next])
  }

  const titleOf = (t: Target) =>
    t.kind === 'gmv' ? 'Minimum-variance portfolio' : t.kind === 'tangency' ? 'Maximum Sharpe (tangency)' : t.kind === 'asset' ? assets[t.idx].name : t.kind === 'random' ? 'Random portfolio' : 'Efficient frontier portfolio'

  const name =
    ariaLabel ??
    `Efficient frontier of ${assets.length} assets (${longOnly ? 'long-only' : 'long-short'}); minimum variance ${m.gmv ? `${pct(m.gmv.ret)} at ${pct(m.gmv.vol)} volatility` : 'n/a'}; maximum Sharpe ${m.tan ? `${fx(m.tan.sharpe, 2)} at ${pct(m.tan.ret)} return and ${pct(m.tan.vol)} volatility` : 'n/a'}`

  const xt = ticks(0, xHi, Math.max(3, Math.floor(plotW / 90)))
  const hb = hover

  return (
    <div className={cn('relative flex flex-col', className)}>
      {stats && (
        <div ref={stripRef} className="mb-2.5 flex min-h-[34px] flex-wrap items-center gap-x-5 gap-y-1 border-b border-border pb-2">
          {m.gmv && (
            <Stat label="Min variance">
              {pct(m.gmv.ret)} <span className="text-fg-3">at σ {pct(m.gmv.vol)}</span>
            </Stat>
          )}
          {m.tan && (
            <Stat label="Max Sharpe" color="var(--accent)">
              {pct(m.tan.ret)} <span className="text-fg-3">at σ {pct(m.tan.vol)}</span>
            </Stat>
          )}
          {m.tan && <Stat label="Sharpe">{fx(m.tan.sharpe, 2)}</Stat>}
          <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
            <Stat label="Risk-free">{pct(riskFree)}</Stat>
            <Stat label="Weights">{longOnly ? 'Long-only' : 'Long-short'}</Stat>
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
              <clipPath id={`${uid}-plot`}>
                <rect x={padL} y={padT - 6} width={plotW + 6} height={plotB - padT + 6} />
              </clipPath>
            </defs>

            {/* grid */}
            {ticks(yLo, yHi, 5).map((t) => (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : '2 4'} />
                <text x={padL - 8} y={y(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {pct(t).replace(/[.,]0%$/, '%')}
                </text>
              </g>
            ))}
            {xt.map((t) => (
              <line key={t} x1={Math.round(x(t)) + 0.5} x2={Math.round(x(t)) + 0.5} y1={padT} y2={plotB} stroke="var(--border)" strokeDasharray="2 4" opacity={t === 0 ? 0 : 1} />
            ))}

            <g clipPath={`url(#${uid}-plot)`}>
              {/* the feasible cloud */}
              <g className="anim-fade">
                {m.cloud.map((p, k) =>
                  inPlot(p) ? <circle key={k} cx={x(p.vol)} cy={y(p.ret)} r={1.6} fill={sharpeColor(p.sharpe)} fillOpacity={0.62} /> : null,
                )}
              </g>

              {/* capital market line */}
              {cml && cmlEnd && m.tan && (
                <g pointerEvents="none">
                  <line x1={x(0)} y1={y(riskFree)} x2={x(cmlEnd.v)} y2={y(cmlEnd.r)} stroke="var(--accent)" strokeWidth={1.25} strokeDasharray="5 4" />
                  <circle cx={x(0)} cy={y(riskFree)} r={3.5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={1.5} />
                </g>
              )}

              {/* the frontier */}
              <path d={lowPath} fill="none" stroke="var(--fg-3)" strokeWidth={1.5} strokeDasharray="3 3" />
              <path d={effPath} fill="none" stroke="var(--surface)" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
              <path d={effPath} fill="none" stroke="var(--fg)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" className="anim-fade" />

              {/* assets */}
              {labels.map(({ i, px, py, ly }) => {
                const right = px < padL + plotW - 120
                return (
                  <g key={assets[i].id} pointerEvents="none">
                    <circle cx={px} cy={py} r={5} fill={colorOf(assets[i], i)} stroke="var(--surface)" strokeWidth={1.75} />
                    {ly !== py && <line x1={px + (right ? 6 : -6)} y1={py} x2={px + (right ? 9 : -9)} y2={ly} stroke="var(--fg-4)" />}
                    <text
                      x={px + (right ? 10 : -10)}
                      y={ly + 3.8}
                      textAnchor={right ? 'start' : 'end'}
                      className="fill-fg-2 text-[11px] font-medium"
                      stroke="var(--surface)"
                      strokeWidth={3}
                      strokeLinejoin="round"
                      style={{ paintOrder: 'stroke' }}
                    >
                      {assets[i].name}
                    </text>
                  </g>
                )
              })}

              {/* minimum variance */}
              {m.gmv && inPlot(m.gmv) && (
                <g pointerEvents="none">
                  <rect x={x(m.gmv.vol) - 4.5} y={y(m.gmv.ret) - 4.5} width={9} height={9} transform={`rotate(45 ${x(m.gmv.vol)} ${y(m.gmv.ret)})`} fill="var(--surface)" stroke="var(--fg)" strokeWidth={2} />
                  <text x={x(m.gmv.vol) - 10} y={y(m.gmv.ret) + 4} textAnchor="end" className="fill-fg text-[11px] font-semibold" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                    Min variance
                  </text>
                </g>
              )}

              {/* tangency */}
              {m.tan && inPlot(m.tan) && (
                <g pointerEvents="none">
                  <circle cx={x(m.tan.vol)} cy={y(m.tan.ret)} r={9} fill="var(--accent)" fillOpacity={0.16} />
                  <circle cx={x(m.tan.vol)} cy={y(m.tan.ret)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
                  <text x={x(m.tan.vol) - 11} y={y(m.tan.ret) - 9} textAnchor="end" className="num text-[11px] font-semibold" fill="var(--accent)" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                    Max Sharpe {fx(m.tan.sharpe, 2)}
                  </text>
                </g>
              )}
            </g>

            {/* axes */}
            <line x1={padL} x2={padL + plotW} y1={plotB + 0.5} y2={plotB + 0.5} stroke="var(--border-strong)" />
            {xt.map((t) => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={plotB} y2={plotB + 4} stroke="var(--fg-4)" />
                <text x={x(t)} y={plotB + 17} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                  {pct(t).replace(/[.,]0%$/, '%')}
                </text>
              </g>
            ))}
            <text x={padL + plotW} y={plotB - 7} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
              Volatility →
            </text>
            <text x={padL + 6} y={padT + 10} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
              ↑ Expected return
            </text>

            {/* composition band */}
            {band && (
              <g>
                <text x={padL} y={bandT - 8} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
                  Weights along the efficient frontier
                </text>
                <rect x={band.x0} y={bandT} width={Math.max(0, band.x1 - band.x0)} height={bandH} fill="var(--surface-2)" />
                {band.layers.map((d, i) => (
                  <path key={assets[i].id} d={d} fill={colorOf(assets[i], i)} fillOpacity={0.82} stroke="var(--surface)" strokeWidth={0.6} />
                ))}
                {band.y0 < bandB - 0.5 && <line x1={band.x0} x2={band.x1} y1={band.y0} y2={band.y0} stroke="var(--fg-2)" />}
                {m.tan && m.tan.vol >= m.eff[0].vol && m.tan.vol <= xHi && (
                  <line x1={x(m.tan.vol)} x2={x(m.tan.vol)} y1={bandT - 2} y2={bandB + 2} stroke="var(--accent)" strokeWidth={1.5} />
                )}
              </g>
            )}

            {/* hover */}
            {hb && (
              <g pointerEvents="none">
                <line x1={hb.px} x2={hb.px} y1={hb.py} y2={plotB} stroke="var(--fg-3)" strokeDasharray="3 3" />
                <line x1={padL} x2={hb.px} y1={hb.py} y2={hb.py} stroke="var(--fg-3)" strokeDasharray="3 3" />
                {band && hb.kind === 'frontier' && <line x1={hb.px} x2={hb.px} y1={bandT - 2} y2={bandB + 2} stroke="var(--fg)" strokeWidth={1.25} />}
                <circle cx={hb.px} cy={hb.py} r={5} fill="var(--surface)" stroke="var(--fg)" strokeWidth={2} />
                {kbd && <circle {...ringCircle(hb.px, hb.py, 5)} />}
                <AxisTag x={clamp(hb.px, padL + 24, padL + plotW - 24)} y={plotB + 13} text={pct(hb.p.vol)} fill="var(--fg)" align="center" />
                <AxisTag x={2} y={hb.py} text={pct(hb.p.ret)} fill="var(--fg)" w={padL - 6} />
              </g>
            )}
          </svg>
        )}
        {hb && width > 0 && (
          <Tip
            x={hb.px}
            y={hb.py}
            width={width}
            w={220}
            title={titleOf(hb)}
            rows={[
              { label: 'Expected return', value: pct(hb.p.ret), strong: true },
              { label: 'Volatility', value: pct(hb.p.vol) },
              { label: 'Sharpe ratio', value: fx(hb.p.sharpe, 2), color: sharpeColor(hb.p.sharpe) },
            ]}
            footer={<WeightBar weights={hb.p.weights} assets={assets} pct={(v) => `${fx(v * 100, 0)}%`} />}
          />
        )}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-fg-2">
          {assets.map((a, i) => (
            <span key={a.id} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: colorOf(a, i) }} />
              {a.name}
            </span>
          ))}
          <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <LegendKey swatch={<span className="h-[2px] w-3.5 rounded-full bg-fg" />}>Efficient frontier</LegendKey>
            {cml && m.tan && <LegendKey swatch={<span className="w-3.5 border-t-[1.5px] border-dashed border-accent" />}>Capital market line</LegendKey>}
            {portfolios > 0 && (
              <LegendKey swatch={<span className="h-2 w-8 rounded-full" style={{ background: `linear-gradient(90deg, ${sharpeColor(sMin)}, ${sharpeColor(sMax)})` }} />}>
                <span className="num">
                  Sharpe {fx(sMin, 1)} → {fx(sMax, 1)}
                </span>
              </LegendKey>
            )}
          </span>
        </div>
      )}
      {stats && width > 0 && <ExportMirror target={stripRef} />}
      {legend && width > 0 && <ExportMirror target={legendRef} />}
      {hb && (
        <div className="sr-only" aria-live="polite">
          {`${titleOf(hb)}: return ${pct(hb.p.ret)}, volatility ${pct(hb.p.vol)}, Sharpe ${fx(hb.p.sharpe, 2)}`}
        </div>
      )}
      <ChartDataTable
        caption={`Efficient frontier (${longOnly ? 'long-only' : 'long-short'}): return, volatility, Sharpe and weights`}
        columns={[
          { key: 'return', label: 'Return', format: (v) => pct(Number(v)) },
          { key: 'volatility', label: 'Volatility', format: (v) => pct(Number(v)) },
          { key: 'sharpe', label: 'Sharpe', format: (v) => fx(Number(v), 2) },
          ...assets.map((a) => ({ key: a.name, label: a.name, format: (v: unknown) => pct(Number(v)) })),
        ]}
        rows={efficientFrontierToRows(assets, { correlation, covariance, riskFree, constraint, points: 16 })}
      />
    </div>
  )
}

function LegendKey({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {swatch}
      {children}
    </span>
  )
}
