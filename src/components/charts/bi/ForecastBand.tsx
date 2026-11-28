import { useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, usePlotPointer } from '../science/parts'
import { normInv } from '../science/util'
import { Readout, type ReadoutRow } from './Readout'
import { useChartNav } from './interaction'
import { biNumbers, dodge, niceTicks, textW } from './util'
import { addSteps, dateLabel, inferFrequency, monthTicks, sgn, type Frequency } from './bi-b-util'

/* ------------------------------------------------------------------ */
/*  Maths: Holt–Winters (R stats::HoltWinters) + ETS prediction bands  */
/* ------------------------------------------------------------------ */

export type HwSeasonal = 'additive' | 'multiplicative'

export interface HoltWintersOptions {
  /** Season length in periods (12 for monthly data, 52 for weekly, 7 for daily). */
  period: number
  /** Periods to forecast. */
  horizon: number
  /** Smoothing parameters in [0, 1]; any left out are optimised by SSE. */
  alpha?: number
  beta?: number
  gamma?: number
  seasonal?: HwSeasonal
}

export interface HoltWintersStep {
  /** Steps ahead, 1…horizon. */
  h: number
  mean: number
  /** Standard deviation of the h-step forecast error. */
  sd: number
  lo80: number
  hi80: number
  lo95: number
  hi95: number
}

export interface HoltWintersFit {
  alpha: number
  beta: number
  gamma: number
  seasonal: HwSeasonal
  period: number
  /** Sum of squared one-step errors over the fitted span (R's `$SSE`). */
  sse: number
  /** Standard deviation of the one-step residuals (sample, n − 1). */
  sigma: number
  /** Final level, trend and seasonal states (R's coefficients a, b, s1…sp). */
  level: number
  trend: number
  season: number[]
  /** One-step-ahead fitted values aligned with the input (null for the first period). */
  fitted: (number | null)[]
  residuals: (number | null)[]
  forecast: HoltWintersStep[]
}

/** R's start values: classical decomposition of the first two seasons, trend from a line through its moving average. */
function hwStart(x: number[], f: number, mult: boolean) {
  const n = 2 * f
  const w = f % 2 === 0 ? [0.5, ...Array<number>(f - 1).fill(1), 0.5] : Array<number>(f).fill(1)
  const off = (w.length - 1) / 2
  const tr: (number | null)[] = Array(n).fill(null)
  for (let i = off; i < n - off; i++) {
    let s = 0
    for (let k = 0; k < w.length; k++) s += w[k] * x[i - off + k]
    tr[i] = s / f
  }
  const fig: number[] = []
  for (let j = 0; j < f; j++) {
    const v: number[] = []
    for (let k = 0; k < 2; k++) {
      const t = tr[j + k * f]
      if (t != null) v.push(mult ? x[j + k * f] / t : x[j + k * f] - t)
    }
    fig.push(v.reduce((a, b) => a + b, 0) / v.length)
  }
  const m = fig.reduce((a, b) => a + b, 0) / f
  const season = fig.map((v) => (mult ? v / m : v - m))
  const dat = tr.filter((t): t is number => t != null)
  const k = dat.length
  const mx = (k + 1) / 2
  const my = dat.reduce((a, b) => a + b, 0) / k
  let sxy = 0
  let sxx = 0
  dat.forEach((v, i) => {
    sxy += (i + 1 - mx) * (v - my)
    sxx += (i + 1 - mx) ** 2
  })
  const b = sxy / sxx
  return { level: my - b * mx, trend: b, season }
}

/** One pass of the recursions (R's C_HoltWinters). */
function hwRun(x: number[], f: number, mult: boolean, a: number, b: number, g: number, keep: boolean) {
  const st = hwStart(x, f, mult)
  let l = st.level
  let t = st.trend
  const s = [...st.season]
  let sse = 0
  const fitted: (number | null)[] = keep ? Array(f).fill(null) : []
  for (let i = f; i < x.length; i++) {
    const sp = s[i - f]
    const xh = mult ? (l + t) * sp : l + t + sp
    sse += (x[i] - xh) ** 2
    if (keep) fitted.push(xh)
    const ln = a * (mult ? x[i] / sp : x[i] - sp) + (1 - a) * (l + t)
    t = b * (ln - l) + (1 - b) * t
    l = ln
    s.push(g * (mult ? x[i] / l : x[i] - l) + (1 - g) * sp)
  }
  return { sse, level: l, trend: t, season: s.slice(-f), fitted }
}

/** Nelder–Mead simplex minimiser (Lagarias et al. 1998 coefficients). */
function nelderMead(fn: (p: number[]) => number, x0: number[], step = 0.1, iters = 400, tol = 1e-10) {
  const d = x0.length
  let pts = [x0, ...x0.map((_, i) => x0.map((v, j) => (j === i ? v + (v + step > 1 ? -step : step) : v)))]
  let vals = pts.map(fn)
  for (let it = 0; it < iters; it++) {
    const ord = vals.map((_, i) => i).sort((p, q) => vals[p] - vals[q])
    pts = ord.map((i) => pts[i])
    vals = ord.map((i) => vals[i])
    if (Math.abs(vals[d] - vals[0]) <= tol * (Math.abs(vals[0]) + 1e-12)) break
    const c = Array.from({ length: d }, (_, j) => pts.slice(0, d).reduce((s, p) => s + p[j], 0) / d)
    const at = (k: number) => c.map((v, j) => v + k * (pts[d][j] - v))
    const r = at(-1)
    const fr = fn(r)
    if (fr < vals[0]) {
      const e = at(-2)
      const fe = fn(e)
      if (fe < fr) [pts[d], vals[d]] = [e, fe]
      else [pts[d], vals[d]] = [r, fr]
    } else if (fr < vals[d - 1]) [pts[d], vals[d]] = [r, fr]
    else {
      const k = fr < vals[d] ? -0.5 : 0.5
      const cc = at(k)
      const fc = fn(cc)
      if (fc < Math.min(fr, vals[d])) [pts[d], vals[d]] = [cc, fc]
      else
        for (let i = 1; i <= d; i++) {
          pts[i] = pts[i].map((v, j) => pts[0][j] + 0.5 * (v - pts[0][j]))
          vals[i] = fn(pts[i])
        }
    }
  }
  const best = vals.indexOf(Math.min(...vals))
  return { x: pts[best], f: vals[best] }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * h-step forecast error variance multiplier for ETS(A,A,A), Hyndman, Koehler, Ord & Snyder
 * (2008), table 6.1 / Hyndman & Athanasopoulos, FPP §8.7:
 *   σ²_h = σ²[1 + (h−1){α² + αβh + β²h(2h−1)/6} + γk{2α + γ + βm(k+1)}],  k = ⌊(h−1)/m⌋,
 * in error-correction form, where (from Holt–Winters' smoothing form) β = α·β*, γ = (1−α)·γ*.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function etsAAAVarianceFactor(h: number, alpha: number, betaStar: number, gammaStar: number, m: number) {
  const a = alpha
  const b = alpha * betaStar
  const g = (1 - alpha) * gammaStar
  const k = Math.floor((h - 1) / m)
  return 1 + (h - 1) * (a * a + a * b * h + (b * b * h * (2 * h - 1)) / 6) + g * k * (2 * a + g + b * m * (k + 1))
}

const Z80 = normInv(0.9)
const Z95 = normInv(0.975)

/**
 * Holt–Winters exponential smoothing with trend and seasonality, matching R's
 * `stats::HoltWinters` (same start values from a decomposition of the first two
 * seasons, same recursions, SSE over observations period+1…n). Parameters not given
 * are optimised by minimising the SSE with a multi-start Nelder–Mead simplex on [0, 1]³.
 * Prediction intervals use the ETS(A,A,A) variance (see `etsAAAVarianceFactor`) with
 * σ² = var(residuals); for multiplicative seasonality the band is scaled by the seasonal factor.
 * Needs at least two full seasons plus one observation.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function holtWinters(series: number[], { period, horizon, alpha, beta, gamma, seasonal = 'additive' }: HoltWintersOptions): HoltWintersFit {
  const f = Math.max(2, Math.round(period))
  const x = series
  if (x.length < 2 * f + 1) throw new Error(`holtWinters needs at least ${2 * f + 1} observations for period ${f}`)
  const mult = seasonal === 'multiplicative'
  const free = [alpha == null, beta == null, gamma == null]
  const pick = (p: number[]) => {
    let k = 0
    return [alpha ?? clamp01(p[k++]), beta ?? clamp01(p[k++]), gamma ?? clamp01(p[k++])]
  }
  let a = alpha ?? 0.3
  let b = beta ?? 0.1
  let g = gamma ?? 0.1
  const nFree = free.filter(Boolean).length
  if (nFree) {
    const obj = (p: number[]) => {
      const out = p.reduce((s, v) => s + (v < 0 ? -v : v > 1 ? v - 1 : 0), 0)
      const [pa, pb, pg] = pick(p)
      const r = hwRun(x, f, mult, pa, pb, pg, false).sse
      return Number.isFinite(r) ? r * (1 + 50 * out) : Number.MAX_VALUE
    }
    const starts = [
      [0.3, 0.1, 0.1],
      [0.5, 0.02, 0.5],
      [0.15, 0.05, 0.3],
      [0.7, 0.1, 0.8],
      [0.25, 0.01, 0.95],
    ].map((s) => s.filter((_, i) => free[i]))
    let best = { x: starts[0], f: Infinity }
    for (const s of starts) {
      const r = nelderMead(obj, s)
      if (r.f < best.f) best = r
    }
    // polish from the best simplex with a smaller step
    const pol = nelderMead(obj, best.x.map(clamp01), 0.02, 400, 1e-13)
    if (pol.f < best.f) best = pol
    ;[a, b, g] = pick(best.x)
  }
  const run = hwRun(x, f, mult, a, b, g, true)
  const residuals = run.fitted.map((v, i) => (v == null ? null : x[i] - v))
  const rs = residuals.filter((v): v is number => v != null)
  const rm = rs.reduce((s, v) => s + v, 0) / rs.length
  const sigma = Math.sqrt(rs.reduce((s, v) => s + (v - rm) ** 2, 0) / Math.max(1, rs.length - 1))
  const forecast: HoltWintersStep[] = []
  for (let h = 1; h <= horizon; h++) {
    const s = run.season[(h - 1) % f]
    const mean = mult ? (run.level + h * run.trend) * s : run.level + h * run.trend + s
    const sd = sigma * Math.sqrt(etsAAAVarianceFactor(h, a, b, g, f)) * (mult ? s : 1)
    forecast.push({ h, mean, sd, lo80: mean - Z80 * sd, hi80: mean + Z80 * sd, lo95: mean - Z95 * sd, hi95: mean + Z95 * sd })
  }
  return { alpha: a, beta: b, gamma: g, seasonal, period: f, sse: run.sse, sigma, level: run.level, trend: run.trend, season: run.season, fitted: run.fitted, residuals, forecast }
}

export interface BacktestResult {
  /** Index of the first held-out observation. */
  start: number
  forecast: HoltWintersStep[]
  /** Mean absolute percentage error of the held-out forecast (0–1). */
  mape: number
}

/**
 * Backtest: refit on all but the last `n` observations, forecast them, and score the
 * forecast against what happened (MAPE). Same options as `holtWinters`.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function forecastBacktest(series: number[], opts: Omit<HoltWintersOptions, 'horizon'>, n: number): BacktestResult | null {
  const start = series.length - n
  if (n < 1 || start < 2 * Math.round(opts.period) + 1) return null
  const fit = holtWinters(series.slice(0, start), { ...opts, horizon: n })
  let e = 0
  let k = 0
  fit.forecast.forEach((s, i) => {
    const a = series[start + i]
    if (a) {
      e += Math.abs(a - s.mean) / Math.abs(a)
      k++
    }
  })
  return { start, forecast: fit.forecast, mape: k ? e / k : NaN }
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

export interface ForecastPoint {
  /** ISO date 'YYYY-MM-DD'. */
  date: string
  value: number
}

export interface ForecastStep {
  date: string
  mean: number
  lo80: number
  hi80: number
  lo95: number
  hi95: number
}

export interface ForecastBandProps {
  /** Actuals, oldest first, at a regular frequency. */
  data: ForecastPoint[]
  /** Precomputed forecast; when absent it is computed with `holtWinters` from `model`. */
  forecast?: ForecastStep[]
  /** Model for the computed forecast, anomaly flags and the backtest. */
  model?: Omit<HoltWintersOptions, 'horizon'> & { horizon?: number }
  /** Spacing of the dates (inferred from the data when omitted). */
  frequency?: Frequency
  /** 'backtest' overlays the forecast made `backtest` periods ago against what happened. */
  view?: 'forecast' | 'backtest'
  /** Periods held out for the backtest (default: the forecast horizon). */
  backtest?: number
  /** Budget / target per period: a constant or a dated series covering history and/or forecast. */
  target?: number | ForecastPoint[]
  targetLabel?: string
  /** Flag actuals whose one-step residual is beyond k·σ of the model (0 turns flags off). */
  anomalyK?: number
  /** Draw the model's one-step fitted line through the history. */
  showFitted?: boolean
  /** Value formatter for labels and the readout. */
  format?: (v: number) => string
  /** Plural noun for the measure, e.g. "orders". */
  unit?: string
  /** Singular noun for one period, e.g. "week". */
  periodNoun?: string
  height?: number
  locale?: string
  className?: string
  ariaLabel?: string
}

type Row = { i: number; date: string; actual: number | null; fitted: number | null; resid: number | null; z: number | null; fc: ForecastStep | null; bt: HoltWintersStep | null; target: number | null }

/**
 * Forecast band: actuals, then a forecast fanning out into nested 80% and 95%
 * prediction intervals, split by a "today" divider. A budget line runs through
 * both; actuals that miss the fitted model by more than k·σ are ringed as
 * anomalies; the backtest view overlays the forecast the model would have made
 * `backtest` periods ago and scores it (MAPE). Summary chips give the backtest
 * error and the forecast total against budget.
 * Data: `{ date, value }[]` plus either `model` (Holt–Winters, computed for you)
 * or a precomputed `forecast`.
 *
 * Interaction: hover, tap or drag to scrub any period; Tab to the chart, then
 * ←/→ (Home/End) step periods, Esc clears. Comfortable from ~30 to ~1,000 periods.
 */
export function ForecastBand({
  data,
  forecast: forecastIn,
  model,
  frequency,
  view = 'forecast',
  backtest,
  target,
  targetLabel = 'Budget',
  anomalyK = 3,
  showFitted = false,
  format: formatIn,
  unit = '',
  periodNoun,
  height = 420,
  locale,
  className,
  ariaLabel,
}: ForecastBandProps) {
  const [ref, { width }] = useMeasure()
  const headRef = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const nums = biNumbers(locale)
  const format = formatIn ?? nums.int
  const freq = frequency ?? inferFrequency(data.map((d) => d.date))
  const noun = periodNoun ?? freq
  const abbr = noun === 'week' ? 'wk' : noun === 'month' ? 'mo' : noun === 'day' ? 'd' : noun
  const [hover, setHover] = useState<number | null>(null)

  const values = useMemo(() => data.map((d) => d.value), [data])
  const horizon = forecastIn?.length ?? model?.horizon ?? 0
  const period = model?.period ?? 0
  const seasonal = model?.seasonal
  const [ma, mb, mg] = [model?.alpha, model?.beta, model?.gamma]
  const fit = useMemo(() => {
    if (!period || values.length < 2 * period + 1) return null
    return holtWinters(values, { period, seasonal, alpha: ma, beta: mb, gamma: mg, horizon })
  }, [values, period, seasonal, ma, mb, mg, horizon])
  const btN = backtest ?? horizon
  const bt = useMemo(
    () => (period && btN > 0 ? forecastBacktest(values, { period, seasonal, alpha: ma, beta: mb, gamma: mg }, btN) : null),
    [values, period, seasonal, ma, mb, mg, btN],
  )

  const last = data[data.length - 1]
  const fc: ForecastStep[] = useMemo(
    () => forecastIn ?? (fit && last ? fit.forecast.map((s) => ({ date: addSteps(last.date, s.h, freq), mean: s.mean, lo80: s.lo80, hi80: s.hi80, lo95: s.lo95, hi95: s.hi95 })) : []),
    [forecastIn, fit, last, freq],
  )

  const n = data.length
  const N = n + fc.length
  const dates = useMemo(() => [...data.map((d) => d.date), ...fc.map((s) => s.date)], [data, fc])
  const targetMap = useMemo(() => (Array.isArray(target) ? new Map(target.map((t) => [t.date, t.value])) : null), [target])
  const targetAt = (date: string): number | null => (typeof target === 'number' ? target : (targetMap?.get(date) ?? null))

  const rows: Row[] = useMemo(() => {
    const sig = fit?.sigma ?? 0
    return dates.map((date, i) => {
      const actual = i < n ? data[i].value : null
      const fitted = i < n ? (fit?.fitted[i] ?? null) : null
      const resid = actual != null && fitted != null ? actual - fitted : null
      const btIdx = bt ? i - bt.start : -1
      return {
        i,
        date,
        actual,
        fitted,
        resid,
        z: resid != null && sig > 0 ? resid / sig : null,
        fc: i >= n ? fc[i - n] : null,
        bt: bt && btIdx >= 0 && btIdx < bt.forecast.length ? bt.forecast[btIdx] : null,
        target: typeof target === 'number' ? target : (targetMap?.get(date) ?? null),
      }
    })
  }, [dates, data, n, fit, fc, bt, target, targetMap])

  const anomalies = anomalyK > 0 ? rows.filter((r) => r.z != null && Math.abs(r.z) > anomalyK) : []
  const showBt = view === 'backtest' && bt != null

  /* summary figures */
  const fcTotal = fc.reduce((s, d) => s + d.mean, 0)
  const tgTotal = fc.reduce((s, d) => s + (targetAt(d.date) ?? NaN), 0)
  const vsTarget = Number.isFinite(tgTotal) && tgTotal ? fcTotal / tgTotal - 1 : null

  /* geometry */
  const { height: headH } = useHeadHeight(headRef)
  const H = Math.max(160, height - headH - 10)
  const pad = { l: 52, r: 78, t: 26, b: 28 }
  const iw = Math.max(10, width - pad.l - pad.r)
  const ih = H - pad.t - pad.b
  const x = (i: number) => pad.l + (N > 1 ? (i / (N - 1)) * iw : iw / 2)
  let lo = Infinity
  let hi = -Infinity
  for (const r of rows) {
    for (const v of [r.actual, r.target, r.fc?.lo95, r.fc?.hi95, showBt ? r.bt?.lo80 : null, showBt ? r.bt?.hi80 : null, showFitted ? r.fitted : null])
      if (v != null && Number.isFinite(v)) {
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
  }
  if (!Number.isFinite(lo)) [lo, hi] = [0, 1]
  const span = hi - lo || Math.abs(hi) || 1
  const yt = niceTicks(lo - span * 0.04, hi + span * 0.06, Math.max(3, Math.round(ih / 56)))
  const step = yt.length > 1 ? yt[1] - yt[0] : span
  const y0 = Math.min(yt[0], Math.floor(lo / step) * step)
  const y1 = Math.max(yt[yt.length - 1], Math.ceil(hi / step) * step)
  const y = (v: number) => pad.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih
  const ticksX = monthTicks(dates, N > 1 ? iw / (N - 1) : iw, locale, 58)

  const P = (pts: [number, number][]) => pts.map(([a, b], k) => `${k ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('')
  const band = (from: number, steps: { lo: number; hi: number }[], anchor: number | null) => {
    const top: [number, number][] = []
    const bot: [number, number][] = []
    if (anchor != null) {
      top.push([x(from - 1), y(anchor)])
      bot.push([x(from - 1), y(anchor)])
    }
    steps.forEach((s, k) => {
      top.push([x(from + k), y(s.hi)])
      bot.push([x(from + k), y(s.lo)])
    })
    return P(top) + P(bot.reverse()).replace(/^M/, 'L') + 'Z'
  }

  const actualPath = P(rows.slice(0, n).map((r) => [x(r.i), y(r.actual!)]))
  const fittedPath = P(rows.filter((r) => r.fitted != null).map((r) => [x(r.i), y(r.fitted!)]))
  const fcMean = fc.length ? P([[x(n - 1), y(last.value)], ...fc.map((s, k) => [x(n + k), y(s.mean)] as [number, number])]) : ''
  const tgPts = rows.filter((r) => r.target != null)
  const tgPath = tgPts.length > 1 ? P(tgPts.map((r) => [x(r.i), y(r.target!)])) : ''
  const btStart = bt?.start ?? 0
  const btMean = showBt ? P([[x(btStart - 1), y(values[btStart - 1])], ...bt!.forecast.map((s, k) => [x(btStart + k), y(s.mean)] as [number, number])]) : ''

  const xToday = x(n - 1)
  const lastFc = fc[fc.length - 1]
  const lastTg = tgPts[tgPts.length - 1]

  /* right-edge labels, dodged */
  const endLabels: { key: string; want: number; text: string; sub?: string; color: string }[] = []
  if (lastFc) endLabels.push({ key: 'fc', want: y(lastFc.mean), text: nums.short(lastFc.mean), sub: 'forecast', color: 'var(--accent)' })
  if (lastTg) endLabels.push({ key: 'tg', want: y(lastTg.target!), text: nums.short(lastTg.target!), sub: targetLabel.toLowerCase(), color: 'var(--fg-2)' })
  const endY = dodge(
    endLabels.map((l) => l.want),
    26,
    pad.t,
    pad.t + ih,
  )

  /* anomaly labels: above for spikes, below for dips; dodged horizontally if close */
  const anomX = dodge(
    anomalies.map((a) => x(a.i)),
    40,
    pad.l + 16,
    pad.l + iw - 16,
  )

  const pointer = usePlotPointer<SVGSVGElement>(
    (px) => {
      if (px < pad.l - 8 || px > pad.l + iw + 8) return setHover(null)
      setHover(Math.max(0, Math.min(N - 1, Math.round(((px - pad.l) / iw) * (N - 1)))))
    },
    () => setHover(null),
  )
  const nav = useChartNav({ count: N, onMove: (p) => setHover(p.i), onClear: () => setHover(null), start: hover != null ? { i: hover, j: 0 } : { i: n - 1, j: 0 } })

  const hr = hover != null ? rows[hover] : null
  const readout = hr ? readoutFor(hr) : null
  function readoutFor(r: Row) {
    const items: ReadoutRow[] = []
    let eyebrow = ''
    let headline = ''
    let foot: string | undefined
    if (r.actual != null) {
      eyebrow = r.bt && showBt ? 'Actual · backtest window' : 'Actual'
      headline = format(r.actual)
      if (r.fitted != null) items.push({ label: 'Model (one-step)', value: format(r.fitted), color: 'var(--fg-3)', line: true })
      if (r.resid != null && r.z != null) items.push({ label: 'Residual', value: `${sgn(r.resid, format)} · ${sgn(r.z, (v) => nums.fixed(v, 1))}σ`, muted: Math.abs(r.z) <= anomalyK })
      if (showBt && r.bt) {
        items.push({ label: `Forecast ${btN} ${abbr} ago`, value: format(r.bt.mean), color: 'var(--violet)', line: true })
        items.push({ label: 'Error', value: `${sgn(((r.actual - r.bt.mean) / r.actual) * 100, (v) => nums.fixed(v, 1))}%`, muted: true })
      }
      if (anomalyK > 0 && r.z != null && Math.abs(r.z) > anomalyK) foot = `Anomaly: ${nums.fixed(Math.abs(r.z), 1)}σ ${r.z > 0 ? 'above' : 'below'} what the model expected.`
    } else if (r.fc) {
      eyebrow = `Forecast · ${r.i - n + 1} ${noun}${r.i - n ? 's' : ''} ahead`
      headline = format(r.fc.mean)
      items.push({ label: '80% interval', value: `${nums.short(r.fc.lo80)} – ${nums.short(r.fc.hi80)}`, color: `color-mix(in oklab, var(--accent) 45%, var(--surface))` })
      items.push({ label: '95% interval', value: `${nums.short(r.fc.lo95)} – ${nums.short(r.fc.hi95)}`, color: `color-mix(in oklab, var(--accent) 22%, var(--surface))` })
    }
    if (r.target != null) {
      const base = r.actual ?? r.fc?.mean
      items.push({ label: targetLabel, value: format(r.target), color: 'var(--fg-2)', line: true })
      if (base != null) items.push({ label: `vs ${targetLabel.toLowerCase()}`, value: `${sgn((base / r.target - 1) * 100, (v) => nums.fixed(v, 1))}%`, muted: true })
    }
    return { eyebrow, headline, items, foot }
  }

  const label =
    ariaLabel ??
    `Forecast band: ${n} ${noun}s of actuals and a ${fc.length}-${noun} forecast with 80% and 95% prediction intervals` +
      (vsTarget != null ? `; forecast total ${format(fcTotal)} is ${sgn(vsTarget * 100, (v) => nums.fixed(v, 1))}% against ${targetLabel.toLowerCase()}` : '') +
      (anomalies.length ? `; ${anomalies.length} anomalies flagged` : '')

  const chip = (tone: string) => ({ color: `color-mix(in oklab, ${tone} 80%, var(--fg))`, background: `color-mix(in oklab, ${tone} 12%, transparent)` })

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {/* legend + summary chips */}
      <div ref={headRef} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pb-2.5 text-[11.5px] text-fg-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-full bg-fg" />
            Actual
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 border-t-2 border-dashed" style={{ borderColor: 'var(--accent)' }} />
            Forecast
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-block h-2.5 w-4 overflow-hidden rounded-[3px]" style={{ background: 'color-mix(in oklab, var(--accent) 16%, transparent)' }}>
              <span className="absolute inset-x-0 top-[3px] h-1" style={{ background: 'color-mix(in oklab, var(--accent) 30%, transparent)' }} />
            </span>
            80% · 95% interval
          </span>
          {tgPath && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 border-t-[1.5px] border-dashed border-fg-2" />
              {targetLabel}
            </span>
          )}
          {anomalies.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full border-[1.5px]" style={{ borderColor: 'var(--red)' }} />
              Anomaly · beyond {nums.fixed(anomalyK, 0)}σ
            </span>
          )}
          {showBt && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 border-t-2" style={{ borderColor: 'var(--violet)' }} />
              Forecast {btN} {abbr} ago
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {bt && (
            <span className="num inline-flex h-[22px] items-center gap-1 rounded-md px-2 text-[11.5px] font-semibold" style={chip('var(--violet)')}>
              <span className="font-medium opacity-80">Backtest MAPE</span> {nums.fixed(bt.mape * 100, 1)}%
            </span>
          )}
          {vsTarget != null && (
            <span className="num inline-flex h-[22px] items-center gap-1 rounded-md px-2 text-[11.5px] font-semibold" style={chip(vsTarget >= 0 ? 'var(--green)' : 'var(--red)')}>
              <span className="font-medium opacity-80">
                Next {fc.length} {abbr} {nums.short(fcTotal)} vs {nums.short(tgTotal)}
              </span>
              {sgn(vsTarget * 100, (v) => nums.fixed(v, 1))}%
            </span>
          )}
        </div>
      </div>

      {width > 0 && (
        <svg width={width} height={H} className="block overflow-visible" {...pointer}>
          <defs>
            <pattern id={`${uid}-h`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} x2={0} y1={0} y2={6} stroke="var(--hatch)" strokeWidth={2} />
            </pattern>
            <clipPath id={`${uid}-c`}>
              <rect x={pad.l} y={pad.t - 4} width={iw + 2} height={ih + 8} />
            </clipPath>
          </defs>

          {/* forecast region */}
          {fc.length > 0 && (
            <>
              <rect x={xToday} y={pad.t} width={pad.l + iw - xToday} height={ih} fill="color-mix(in oklab, var(--fg) 2.5%, transparent)" />
              <rect x={xToday} y={pad.t} width={pad.l + iw - xToday} height={ih} fill={`url(#${uid}-h)`} opacity={0.55} />
            </>
          )}
          {showBt && <rect x={x(btStart - 1)} y={pad.t} width={xToday - x(btStart - 1)} height={ih} fill="color-mix(in oklab, var(--violet) 6%, transparent)" />}

          {/* y grid */}
          {yt.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t === yt[0] ? undefined : '2 4'} />
              <text x={pad.l - 10} y={y(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {nums.short(t)}
              </text>
            </g>
          ))}
          {unit && (
            <text x={0} y={pad.t - 12} className="fill-fg-3 text-[11px] font-medium">
              {unit}
            </text>
          )}

          {/* x ticks */}
          {ticksX.map((t) => (
            <g key={t.i} transform={`translate(${x(t.i)},${pad.t + ih})`}>
              <line y1={0} y2={t.major ? 6 : 4} stroke={t.major ? 'var(--fg-3)' : 'var(--fg-4)'} />
              <text y={18} textAnchor="middle" className={cn('num text-[11px]', t.major ? 'fill-fg-2 font-medium' : 'fill-fg-3')}>
                {t.label}
              </text>
            </g>
          ))}

          <g clipPath={`url(#${uid}-c)`}>
            {/* forecast fan */}
            {fc.length > 0 && (
              <g className="anim-fade">
                <path d={band(n, fc.map((s) => ({ lo: s.lo95, hi: s.hi95 })), last.value)} fill="color-mix(in oklab, var(--accent) 14%, transparent)" />
                <path d={band(n, fc.map((s) => ({ lo: s.lo80, hi: s.hi80 })), last.value)} fill="color-mix(in oklab, var(--accent) 24%, transparent)" />
              </g>
            )}

            {/* backtest */}
            {showBt && (
              <g className="anim-fade">
                <path d={band(btStart, bt!.forecast.map((s) => ({ lo: s.lo80, hi: s.hi80 })), values[btStart - 1])} fill="color-mix(in oklab, var(--violet) 14%, transparent)" />
                <path d={btMean} fill="none" stroke="var(--violet)" strokeWidth={1.75} strokeLinejoin="round" />
              </g>
            )}

            {/* target */}
            {tgPath && <path d={tgPath} fill="none" stroke="var(--fg-2)" strokeOpacity={0.75} strokeWidth={1.25} strokeDasharray="6 4" />}

            {/* fitted */}
            {showFitted && fittedPath && <path d={fittedPath} fill="none" stroke="var(--fg-3)" strokeWidth={1} strokeDasharray="1.5 2.5" />}

            {/* actuals */}
            <path d={actualPath} fill="none" stroke="var(--fg)" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />

            {/* forecast mean */}
            {fcMean && <path d={fcMean} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 3.5" strokeLinejoin="round" />}
          </g>

          {/* today divider */}
          {fc.length > 0 && (
            <g pointerEvents="none">
              <line x1={xToday} x2={xToday} y1={pad.t - 6} y2={pad.t + ih} stroke="var(--fg-2)" strokeOpacity={0.6} strokeDasharray="2 3" />
              <circle cx={xToday} cy={y(last.value)} r={3.5} fill="var(--fg)" stroke="var(--surface)" strokeWidth={2} />
              {(() => {
                const t1 = 'Today'
                const t2 = dateLabel(last.date, 'short', locale)
                const w = textW(t1, 10.5, 600) + textW(t2, 10.5) + 22
                const left = Math.min(xToday - w / 2, pad.l + iw - w)
                return (
                  <g transform={`translate(${left},${pad.t - 22})`}>
                    <rect width={w} height={18} rx={9} fill="var(--fg)" />
                    <text x={9} y={12.5} className="text-[10.5px] font-semibold" fill="var(--surface)">
                      {t1}
                      <tspan dx={5} fontWeight={400} opacity={0.75}>
                        {t2}
                      </tspan>
                    </text>
                  </g>
                )
              })()}
              <text x={xToday - 8} y={pad.t + 14} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium tracking-[0.06em] uppercase">
                Actual
              </text>
              <text x={xToday + 8} y={pad.t + 14} className="text-[10.5px] font-medium tracking-[0.06em] uppercase" fill="color-mix(in oklab, var(--accent) 75%, var(--fg))">
                Forecast
              </text>
            </g>
          )}

          {/* backtest window label */}
          {showBt && (
            <text x={xToday - 8} y={pad.t + ih - 10} textAnchor="end" className="text-[10.5px] font-medium" fill="color-mix(in oklab, var(--violet) 75%, var(--fg))">
              Held out · {btN} {abbr} · MAPE {nums.fixed(bt!.mape * 100, 1)}%
            </text>
          )}

          {/* anomalies */}
          {anomalies.map((a, k) => {
            const ax = x(a.i)
            const ay = y(a.actual!)
            const up = a.z! > 0
            const ly = up ? ay - 13 : ay + 21
            const pct = (a.resid! / a.fitted!) * 100
            return (
              <g key={a.i} pointerEvents="none">
                <circle cx={ax} cy={ay} r={5.5} fill="color-mix(in oklab, var(--red) 18%, transparent)" stroke="var(--red)" strokeWidth={1.6} />
                {Math.abs(anomX[k] - ax) > 2 && <line x1={ax} x2={anomX[k]} y1={up ? ay - 6 : ay + 6} y2={up ? ly + 3 : ly - 10} stroke="var(--red)" strokeOpacity={0.5} />}
                <text x={anomX[k]} y={ly} textAnchor="middle" className="num text-[10.5px] font-semibold" fill="color-mix(in oklab, var(--red) 80%, var(--fg))" stroke="var(--surface)" strokeWidth={3.5} paintOrder="stroke">
                  {sgn(pct, (v) => nums.fixed(v, 0))}%
                </text>
              </g>
            )
          })}

          {/* end labels */}
          {endLabels.map((l, k) => (
            <g key={l.key} transform={`translate(${pad.l + iw + 10},${endY[k]})`}>
              <text y={0} className="num text-[12px] font-semibold" fill={l.key === 'fc' ? 'color-mix(in oklab, var(--accent) 80%, var(--fg))' : 'var(--fg-2)'}>
                {l.text}
              </text>
              <text y={12} className="fill-fg-3 text-[10.5px]">
                {l.sub}
              </text>
            </g>
          ))}

          {/* hover */}
          {hr && (
            <g pointerEvents="none">
              <line x1={x(hr.i)} x2={x(hr.i)} y1={pad.t} y2={pad.t + ih} stroke="var(--fg-3)" strokeDasharray="2 3" />
              {nav.pos && <rect x={x(hr.i) - 7} y={pad.t - 2} width={14} height={ih + 4} rx={7} fill="none" stroke="var(--accent)" strokeWidth={2} data-focus-ring="" />}
              {hr.fc && (
                <>
                  <line x1={x(hr.i) - 5} x2={x(hr.i) + 5} y1={y(hr.fc.hi95)} y2={y(hr.fc.hi95)} stroke="var(--accent)" strokeOpacity={0.7} />
                  <line x1={x(hr.i) - 5} x2={x(hr.i) + 5} y1={y(hr.fc.lo95)} y2={y(hr.fc.lo95)} stroke="var(--accent)" strokeOpacity={0.7} />
                  <circle cx={x(hr.i)} cy={y(hr.fc.mean)} r={4.5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2} />
                </>
              )}
              {showBt && hr.bt && <circle cx={x(hr.i)} cy={y(hr.bt.mean)} r={3.5} fill="var(--surface)" stroke="var(--violet)" strokeWidth={2} />}
              {hr.target != null && <circle cx={x(hr.i)} cy={y(hr.target)} r={2.5} fill="var(--fg-2)" />}
              {hr.actual != null && <circle cx={x(hr.i)} cy={y(hr.actual)} r={4.5} fill="var(--fg)" stroke="var(--surface)" strokeWidth={2} />}
            </g>
          )}
        </svg>
      )}

      {hr && readout && (
        <Readout
          x={x(hr.i)}
          y={headH + pad.t + 40}
          containerWidth={width}
          containerHeight={height}
          avoid={{ x0: x(hr.i) - 8, x1: x(hr.i) + 8, y0: headH, y1: headH + pad.t + ih, top: headH + pad.t + 6 }}
          eyebrow={readout.eyebrow}
          title={dateLabel(hr.date, freq === 'month' ? 'month' : 'day', locale)}
          headline={
            <span className="flex items-baseline gap-1.5">
              {readout.headline}
              {unit && <span className="text-[11.5px] font-medium text-fg-3">{unit}</span>}
            </span>
          }
          rows={readout.items}
          foot={readout.foot}
          width={228}
        />
      )}
      {nav.pos && hr && (
        <div className="sr-only" aria-live="polite">
          {`${dateLabel(hr.date, 'day', locale)}: ${hr.actual != null ? `actual ${format(hr.actual)}` : hr.fc ? `forecast ${format(hr.fc.mean)}, 95% ${format(hr.fc.lo95)} to ${format(hr.fc.hi95)}` : ''}`}
        </div>
      )}
      {width > 0 && <ExportMirror target={headRef} />}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'date', label: 'Date' },
          { key: 'actual', label: 'Actual', format: (v) => (v == null ? '' : format(v as number)) },
          { key: 'forecast', label: 'Forecast', format: (v) => (v == null ? '' : format(v as number)) },
          { key: 'lo95', label: '95% low', format: (v) => (v == null ? '' : format(v as number)) },
          { key: 'hi95', label: '95% high', format: (v) => (v == null ? '' : format(v as number)) },
          { key: 'target', label: targetLabel, format: (v) => (v == null ? '' : format(v as number)) },
          { key: 'anomaly', label: 'Anomaly', format: (v) => (v ? 'yes' : '') },
        ]}
        rows={rows.map((r) => ({
          date: r.date,
          actual: r.actual,
          forecast: r.fc?.mean ?? null,
          lo95: r.fc?.lo95 ?? null,
          hi95: r.fc?.hi95 ?? null,
          target: r.target,
          anomaly: r.z != null && anomalyK > 0 && Math.abs(r.z) > anomalyK,
        }))}
      />
    </div>
  )
}

function useHeadHeight(el: RefObject<HTMLDivElement | null>) {
  const [h, setH] = useState(32)
  useLayoutEffect(() => {
    const node = el.current
    if (!node) return
    const update = () => setH((p) => (Math.abs(node.offsetHeight - p) > 0.5 ? node.offsetHeight : p))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(node)
    return () => ro.disconnect()
  }, [el])
  return { height: h }
}

/**
 * Flat rows for CSV: one per period with the actual, the model's one-step fit, the
 * forecast and its 80% / 95% bounds, the target and an anomaly flag. Computes the
 * Holt–Winters forecast from `model` unless `forecast` is given.
 */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function forecastBandToRows(
  data: ForecastPoint[],
  opts: { model?: Omit<HoltWintersOptions, 'horizon'> & { horizon?: number }; forecast?: ForecastStep[]; target?: number | ForecastPoint[]; frequency?: Frequency; anomalyK?: number } = {},
) {
  const { model, target, anomalyK = 3 } = opts
  const freq = opts.frequency ?? inferFrequency(data.map((d) => d.date))
  const values = data.map((d) => d.value)
  const horizon = opts.forecast?.length ?? model?.horizon ?? 0
  const fit = model && values.length >= 2 * model.period + 1 ? holtWinters(values, { ...model, horizon }) : null
  const last = data[data.length - 1]
  const fc = opts.forecast ?? (fit && last ? fit.forecast.map((s) => ({ date: addSteps(last.date, s.h, freq), mean: s.mean, lo80: s.lo80, hi80: s.hi80, lo95: s.lo95, hi95: s.hi95 })) : [])
  const tmap = Array.isArray(target) ? new Map(target.map((t) => [t.date, t.value])) : null
  const tg = (d: string) => (typeof target === 'number' ? target : (tmap?.get(d) ?? null))
  const r4 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 100) / 100)
  return [
    ...data.map((d, i) => {
      const f = fit?.fitted[i] ?? null
      const z = f != null && fit && fit.sigma > 0 ? (d.value - f) / fit.sigma : null
      return { date: d.date, actual: d.value, fitted: r4(f), forecast: null, lo80: null, hi80: null, lo95: null, hi95: null, target: tg(d.date), anomaly: z != null && anomalyK > 0 && Math.abs(z) > anomalyK }
    }),
    ...fc.map((s) => ({ date: s.date, actual: null, fitted: null, forecast: r4(s.mean), lo80: r4(s.lo80), hi80: r4(s.hi80), lo95: r4(s.lo95), hi95: r4(s.hi95), target: tg(s.date), anomaly: false })),
  ]
}
