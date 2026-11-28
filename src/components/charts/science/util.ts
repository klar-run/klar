/*
 * Science collection: numerical helpers shared by the charts.
 * Everything here is plain maths (no DOM) except the colour helpers at the end.
 * Not re-exported from the collection index, so names never clash with other kits.
 */
import { seeded } from '@/lib/format'
import type { Theme } from '@/lib/theme'

export type Pt = [number, number]

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/* ------------------------------------------------------------------ */
/*  Descriptive statistics                                            */
/* ------------------------------------------------------------------ */

export const sum = (a: ArrayLike<number>) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i]
  return s
}
export const mean = (a: ArrayLike<number>) => (a.length ? sum(a) / a.length : NaN)

/** Sample variance (n − 1). */
export function variance(a: ArrayLike<number>) {
  const n = a.length
  if (n < 2) return 0
  const m = mean(a)
  let s = 0
  for (let i = 0; i < n; i++) s += (a[i] - m) ** 2
  return s / (n - 1)
}
export const sd = (a: ArrayLike<number>) => Math.sqrt(variance(a))

/** Quantile of an ascending array, linear interpolation (R type 7). */
export function quantile(sorted: ArrayLike<number>, p: number) {
  const n = sorted.length
  if (!n) return NaN
  const h = (n - 1) * clamp(p, 0, 1)
  const lo = Math.floor(h)
  const hi = Math.min(n - 1, lo + 1)
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo])
}

export interface Summary {
  n: number
  mean: number
  sd: number
  se: number
  min: number
  max: number
  q1: number
  median: number
  q3: number
  iqr: number
  /** Tukey whiskers: furthest data within 1.5 × IQR of the box. */
  whiskerLo: number
  whiskerHi: number
  /** 95% CI of the mean (t distribution). */
  ciLo: number
  ciHi: number
  skew: number
  /** Excess kurtosis. */
  kurtosis: number
  sorted: number[]
}

export function summarize(values: number[]): Summary {
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length
  const m = mean(sorted)
  const s = sd(sorted)
  const q1 = quantile(sorted, 0.25)
  const q3 = quantile(sorted, 0.75)
  const iqr = q3 - q1
  const lo = q1 - 1.5 * iqr
  const hi = q3 + 1.5 * iqr
  let whiskerLo = sorted[0]
  let whiskerHi = sorted[n - 1]
  for (const v of sorted) if (v >= lo) { whiskerLo = v; break }
  for (let i = n - 1; i >= 0; i--) if (sorted[i] <= hi) { whiskerHi = sorted[i]; break }
  let m3 = 0
  let m4 = 0
  for (const v of sorted) {
    const d = v - m
    m3 += d ** 3
    m4 += d ** 4
  }
  const pv = (s * s * (n - 1)) / n
  const se = s / Math.sqrt(n)
  const t = n > 1 ? tInv(0.975, n - 1) : 0
  return {
    n,
    mean: m,
    sd: s,
    se,
    min: sorted[0],
    max: sorted[n - 1],
    q1,
    median: quantile(sorted, 0.5),
    q3,
    iqr,
    whiskerLo,
    whiskerHi,
    ciLo: m - t * se,
    ciHi: m + t * se,
    skew: pv > 0 ? m3 / n / pv ** 1.5 : 0,
    kurtosis: pv > 0 ? m4 / n / pv ** 2 - 3 : 0,
    sorted,
  }
}

/* ------------------------------------------------------------------ */
/*  Kernel density                                                    */
/* ------------------------------------------------------------------ */

/** Silverman's rule of thumb bandwidth. */
export function silverman(values: number[]) {
  const s = summarize(values)
  const spread = Math.min(s.sd, s.iqr / 1.34) || s.sd || 1
  return 0.9 * spread * Math.pow(s.n, -0.2)
}

/** Gaussian KDE evaluated at `xs`. Returns densities (integrate to 1). */
export function kde(values: number[], xs: number[], bw = silverman(values)) {
  const n = values.length
  const k = 1 / (n * bw * Math.sqrt(2 * Math.PI))
  return xs.map((x) => {
    let s = 0
    for (let i = 0; i < n; i++) {
      const u = (x - values[i]) / bw
      if (u > -6 && u < 6) s += Math.exp(-0.5 * u * u)
    }
    return s * k
  })
}

export const linspace = (a: number, b: number, n: number) =>
  Array.from({ length: n }, (_, i) => a + ((b - a) * i) / Math.max(1, n - 1))

/* ------------------------------------------------------------------ */
/*  Ticks and scales                                                  */
/* ------------------------------------------------------------------ */

export function tickStep(lo: number, hi: number, count: number) {
  const step0 = Math.abs(hi - lo) / Math.max(1, count)
  let step = Math.pow(10, Math.floor(Math.log10(step0 || 1)))
  const err = step0 / step
  if (err >= Math.sqrt(50)) step *= 10
  else if (err >= Math.sqrt(10)) step *= 5
  else if (err >= Math.sqrt(2)) step *= 2
  return step
}

const tidy = (v: number) => +v.toFixed(10)

/** Nice round tick values inside [lo, hi]. */
export function ticks(lo: number, hi: number, count = 5) {
  const s = tickStep(lo, hi, count)
  const out: number[] = []
  for (let i = Math.ceil(lo / s - 1e-9); i <= Math.floor(hi / s + 1e-9); i++) out.push(tidy(i * s))
  return out
}

/** Extends [lo, hi] outward to round tick values. */
export function niceDomain(lo: number, hi: number, count = 5): [number, number] {
  let a = lo
  let b = hi
  for (let k = 0; k < 2; k++) {
    const s = tickStep(a, b, count)
    a = tidy(Math.floor(a / s) * s)
    b = tidy(Math.ceil(b / s) * s)
  }
  return [a, b]
}

/** Ticks at 1-2-5 decades for a log axis. */
export function logTicks(lo: number, hi: number) {
  const out: number[] = []
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++)
    for (const m of [1, 2, 5]) {
      const v = tidy(m * 10 ** e)
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v)
    }
  return out
}

/** Linear map from domain to range; `.invert` goes back. */
export function scaleLinear([d0, d1]: readonly [number, number], [r0, r1]: readonly [number, number]) {
  const k = (r1 - r0) / (d1 - d0 || 1)
  const f = (v: number) => r0 + (v - d0) * k
  f.invert = (p: number) => d0 + (p - r0) / k
  return f
}

export function scaleLog([d0, d1]: readonly [number, number], [r0, r1]: readonly [number, number]) {
  const l0 = Math.log(d0)
  const k = (r1 - r0) / (Math.log(d1) - l0 || 1)
  const f = (v: number) => r0 + (Math.log(Math.max(v, 1e-12)) - l0) * k
  f.invert = (p: number) => Math.exp(l0 + (p - r0) / k)
  return f
}

/** Compact label for a tick value: drops float noise, keeps a sensible number of decimals. */
export function tickLabel(v: number, step?: number) {
  const d = step ? Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) : 2
  return v.toFixed(Math.min(d, 4)).replace(/^-0$/, '0')
}

/* ------------------------------------------------------------------ */
/*  Distributions                                                     */
/* ------------------------------------------------------------------ */

export function erf(x: number) {
  // Abramowitz & Stegun 7.1.26 refined with a Horner series; |error| < 1.5e-7
  const s = Math.sign(x)
  const a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)
  return s * y
}
export const normPdf = (x: number, mu = 0, s = 1) => Math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI))
export const normCdf = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2))

/** Inverse standard normal CDF (Acklam). */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const pl = 0.02425
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p))
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  }
  if (p > 1 - pl) return -normInv(1 - p)
  const q = p - 0.5
  const r = q * q
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

export function lnGamma(x: number): number {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]
  let y = x
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5)
  let ser = 1.000000000190015
  for (const c of g) ser += c / ++y
  return -tmp + Math.log((2.5066282746310005 * ser) / x)
}

function betacf(a: number, b: number, x: number) {
  const qab = a + b
  const qap = a + 1
  const qam = a - 1
  let c = 1
  let d = 1 - (qab * x) / qap
  if (Math.abs(d) < 1e-30) d = 1e-30
  d = 1 / d
  let h = d
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < 1e-30) d = 1e-30
    c = 1 + aa / c
    if (Math.abs(c) < 1e-30) c = 1e-30
    d = 1 / d
    h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    if (Math.abs(d) < 1e-30) d = 1e-30
    c = 1 + aa / c
    if (Math.abs(c) < 1e-30) c = 1e-30
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < 3e-12) break
  }
  return h
}

/** Regularised incomplete beta I_x(a, b). */
export function betaInc(x: number, a: number, b: number) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x))
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b
}

/** Student t CDF. */
export function tCdf(t: number, df: number) {
  const p = 0.5 * betaInc(df / (df + t * t), df / 2, 0.5)
  return t >= 0 ? 1 - p : p
}

/** Two-sided p-value for a t statistic. */
export const tTwoSided = (t: number, df: number) => betaInc(df / (df + t * t), df / 2, 0.5)

/** Inverse Student t CDF by bisection. */
export function tInv(p: number, df: number) {
  let lo = -50
  let hi = 50
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (tCdf(mid, df) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Regularised lower incomplete gamma P(a, x). */
export function gammaP(a: number, x: number) {
  if (x <= 0) return 0
  const gln = lnGamma(a)
  if (x < a + 1) {
    let ap = a
    let del = 1 / a
    let s = del
    for (let n = 0; n < 300; n++) {
      del *= x / ++ap
      s += del
      if (Math.abs(del) < Math.abs(s) * 1e-14) break
    }
    return s * Math.exp(-x + a * Math.log(x) - gln)
  }
  let b = x + 1 - a
  let c = 1e30
  let d = 1 / b
  let h = d
  for (let i = 1; i < 300; i++) {
    const an = -i * (i - a)
    b += 2
    d = an * d + b
    if (Math.abs(d) < 1e-30) d = 1e-30
    c = b + an / c
    if (Math.abs(c) < 1e-30) c = 1e-30
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < 1e-14) break
  }
  return 1 - Math.exp(-x + a * Math.log(x) - gln) * h
}

/** Upper tail of the χ² distribution. */
export const chi2Sf = (x: number, df: number) => 1 - gammaP(df / 2, x / 2)

/* ------------------------------------------------------------------ */
/*  Ordinary least squares                                            */
/* ------------------------------------------------------------------ */

export interface OlsFit {
  n: number
  slope: number
  intercept: number
  r: number
  r2: number
  /** Residual standard error. */
  s: number
  seSlope: number
  t: number
  p: number
  tcrit: number
  xbar: number
  sxx: number
  predict: (x: number) => number
  /** Half-width of the 95% confidence band for the mean at x. */
  ci: (x: number) => number
  /** Half-width of the 95% prediction band at x. */
  pi: (x: number) => number
}

export function ols(xs: number[], ys: number[]): OlsFit {
  const n = xs.length
  const xbar = mean(xs)
  const ybar = mean(ys)
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - xbar) ** 2
    sxy += (xs[i] - xbar) * (ys[i] - ybar)
    syy += (ys[i] - ybar) ** 2
  }
  const slope = sxy / (sxx || 1)
  const intercept = ybar - slope * xbar
  const sse = Math.max(0, syy - slope * sxy)
  const df = Math.max(1, n - 2)
  const s = Math.sqrt(sse / df)
  const seSlope = s / Math.sqrt(sxx || 1)
  const t = slope / (seSlope || 1e-12)
  const tcrit = tInv(0.975, df)
  const r = sxy / Math.sqrt(sxx * syy || 1)
  return {
    n,
    slope,
    intercept,
    r,
    r2: r * r,
    s,
    seSlope,
    t,
    p: tTwoSided(t, df),
    tcrit,
    xbar,
    sxx,
    predict: (x) => intercept + slope * x,
    ci: (x) => tcrit * s * Math.sqrt(1 / n + (x - xbar) ** 2 / sxx),
    pi: (x) => tcrit * s * Math.sqrt(1 + 1 / n + (x - xbar) ** 2 / sxx),
  }
}

/* ------------------------------------------------------------------ */
/*  Formatting                                                        */
/* ------------------------------------------------------------------ */

/** "< 0.001", "0.004", "0.032", "0.41" (APA-style p-values). */
export function fmtP(p: number) {
  if (p < 0.001) return '< 0.001'
  if (p < 0.01) return '= ' + p.toFixed(3)
  return '= ' + p.toFixed(p < 0.1 ? 3 : 2)
}

/** Unicode minus for negative numbers, the way journals typeset them. */
export const minus = (s: string) => s.replace(/^-/, '−')

export const fixed = (d: number) => (v: number) => minus(v.toFixed(d))

/* ------------------------------------------------------------------ */
/*  Deterministic random variates (for demo data)                     */
/* ------------------------------------------------------------------ */

export function rng(seed: number) {
  const u = seeded(seed)
  let spare: number | null = null
  const normal = (mu = 0, s = 1) => {
    if (spare != null) {
      const v = spare
      spare = null
      return mu + s * v
    }
    let a = 0
    let b = 0
    while (a <= 1e-12) a = u()
    b = u()
    const r = Math.sqrt(-2 * Math.log(a))
    spare = r * Math.sin(2 * Math.PI * b)
    return mu + s * r * Math.cos(2 * Math.PI * b)
  }
  return {
    uniform: (a = 0, b = 1) => a + (b - a) * u(),
    normal,
    lognormal: (mu: number, s: number) => Math.exp(normal(mu, s)),
    /** Weibull with shape k and scale lambda. */
    weibull: (k: number, lambda: number) => lambda * Math.pow(-Math.log(1 - u() * 0.999999), 1 / k),
    exponential: (rate: number) => -Math.log(1 - u() * 0.999999) / rate,
    pick: <T,>(arr: T[]) => arr[Math.floor(u() * arr.length)],
  }
}

/* ------------------------------------------------------------------ */
/*  Colour: the collection's sequential ramp ("Klar magma")          */
/* ------------------------------------------------------------------ */

/** A ramp stop: token `a` mixed `p`% into token `b` (p = 100 → pure `a`). */
type Stop = { a: string; p: number; b: string }

const RAMPS: Record<Theme, Stop[]> = {
  /* light: pale amber → orange → pink → violet → ink violet (luminance falls) */
  light: [
    { a: '--amber', p: 8, b: '--surface' },
    { a: '--amber', p: 52, b: '--surface' },
    { a: '--orange', p: 100, b: '--orange' },
    { a: '--pink', p: 100, b: '--pink' },
    { a: '--violet', p: 100, b: '--violet' },
    { a: '--violet', p: 52, b: '--fg' },
  ],
  /* dark: magma — night violet → violet → pink → orange → amber → pale gold */
  dark: [
    { a: '--violet', p: 16, b: '--surface' },
    { a: '--violet', p: 72, b: '--surface' },
    { a: '--pink', p: 100, b: '--pink' },
    { a: '--orange', p: 100, b: '--orange' },
    { a: '--amber', p: 100, b: '--amber' },
    { a: '--amber', p: 42, b: '--fg' },
  ],
}

const stopCss = (s: Stop) => (s.p >= 100 ? `var(${s.a})` : `color-mix(in oklab, var(${s.a}) ${s.p}%, var(${s.b}))`)

/** CSS colour at t ∈ [0, 1] on the collection ramp (for SVG fills). */
export function rampCss(theme: Theme, t: number) {
  const stops = RAMPS[theme]
  const x = clamp(t, 0, 1) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  const f = Math.round((x - i) * 100)
  if (f <= 0) return stopCss(stops[i])
  if (f >= 100) return stopCss(stops[i + 1])
  return `color-mix(in oklab, ${stopCss(stops[i + 1])} ${f}%, ${stopCss(stops[i])})`
}

/** CSS linear-gradient of the ramp, for colour bars. */
export function rampGradient(theme: Theme, dir = 'to right') {
  const n = 12
  return `linear-gradient(${dir}, ${Array.from({ length: n + 1 }, (_, i) => `${rampCss(theme, i / n)} ${((i / n) * 100).toFixed(1)}%`).join(', ')})`
}

type RGB = [number, number, number]

export function parseColor(s: string): RGB {
  s = s.trim()
  if (s.startsWith('#')) {
    let h = s.slice(1)
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('')
    const n = parseInt(h.slice(0, 6), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const m = s.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const [r, g, b] = m[1].split(/[\s,/]+/).map(parseFloat)
    return [r, g, b]
  }
  return [128, 128, 128]
}

const toLin = (c: number) => {
  c /= 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const toSrgb = (c: number) => 255 * clamp(c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055, 0, 1)

function rgbToOklab([r, g, b]: RGB): RGB {
  const R = toLin(r)
  const G = toLin(g)
  const B = toLin(b)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
function oklabToRgb([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}
const mixLab = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Reads a token's resolved value from an element inside the .klar scope. */
export function readToken(el: Element, name: string): RGB {
  return parseColor(getComputedStyle(el).getPropertyValue(name) || '#888')
}

/** A 256-entry RGB lookup table of the ramp, resolved from live tokens (for canvas). */
export function rampLUT(el: Element, theme: Theme, size = 256) {
  const stops = RAMPS[theme].map((s) => {
    const a = rgbToOklab(readToken(el, s.a))
    const b = rgbToOklab(readToken(el, s.b))
    return mixLab(b, a, s.p / 100)
  })
  const lut = new Uint8ClampedArray(size * 3)
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * (stops.length - 1)
    const k = Math.min(stops.length - 2, Math.floor(x))
    const rgb = oklabToRgb(mixLab(stops[k], stops[k + 1], x - k))
    lut[i * 3] = rgb[0]
    lut[i * 3 + 1] = rgb[1]
    lut[i * 3 + 2] = rgb[2]
  }
  return lut
}
