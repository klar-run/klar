/*
 * Science collection: maths shared by the Q–Q plot, Bland–Altman and dose–response charts.
 * Plain numerics, no DOM. The public functions are re-exported by each chart.
 */
import { betaInc, lnGamma, normCdf, normInv } from './util'

/** Inverse regularised incomplete beta: x such that I_x(a, b) = p (bisection, ~1e-12). */
export function betaInv(p: number, a: number, b: number) {
  if (p <= 0) return 0
  if (p >= 1) return 1
  let lo = 0
  let hi = 1
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (betaInc(mid, a, b) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Plotting positions, as R `ppoints(n)`: (i − a) / (n + 1 − 2a), a = 3/8 for n ≤ 10, else 1/2. */
export function ppoints(n: number) {
  const a = n <= 10 ? 3 / 8 : 0.5
  return Array.from({ length: n }, (_, i) => (i + 1 - a) / (n + 1 - 2 * a))
}

const poly = (c: number[], x: number) => {
  let r = c[c.length - 1]
  for (let i = c.length - 2; i >= 0; i--) r = r * x + c[i]
  return r
}

/** Upper tail of N(m, s). */
const normSf = (y: number, m: number, s: number) => 1 - normCdf((y - m) / s)

export interface ShapiroWilk {
  w: number
  p: number
  n: number
}

/**
 * Shapiro–Wilk W with Royston's (1995) approximation, algorithm AS R94: the same
 * coefficients and p-value as R `shapiro.test` (3 ≤ n ≤ 5000). Returns NaN outside that range.
 */
export function shapiroWilk(values: number[]): ShapiroWilk {
  const x = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = x.length
  if (n < 3 || n > 5000 || x[n - 1] - x[0] < 1e-12 * Math.max(1, Math.abs(x[0]))) return { w: NaN, p: NaN, n }
  const nn2 = Math.floor(n / 2)
  const a = new Array<number>(nn2 + 1) // 1-based like swilk.c
  if (n === 3) a[1] = Math.SQRT1_2
  else {
    const an25 = n + 0.25
    let summ2 = 0
    for (let i = 1; i <= nn2; i++) {
      a[i] = normInv((i - 0.375) / an25)
      summ2 += a[i] * a[i]
    }
    summ2 *= 2
    const ssumm2 = Math.sqrt(summ2)
    const rsn = 1 / Math.sqrt(n)
    const a1 = poly([0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056], rsn) - a[1] / ssumm2
    let i1: number
    let fac: number
    if (n > 5) {
      i1 = 3
      const a2 = -a[2] / ssumm2 + poly([0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633], rsn)
      fac = Math.sqrt((summ2 - 2 * a[1] * a[1] - 2 * a[2] * a[2]) / (1 - 2 * a1 * a1 - 2 * a2 * a2))
      a[2] = a2
    } else {
      i1 = 2
      fac = Math.sqrt((summ2 - 2 * a[1] * a[1]) / (1 - 2 * a1 * a1))
    }
    a[1] = a1
    for (let i = i1; i <= nn2; i++) a[i] /= -fac
  }
  const m = x.reduce((s, v) => s + v, 0) / n
  let ssq = 0
  for (const v of x) ssq += (v - m) ** 2
  let num = 0
  for (let i = 1; i <= nn2; i++) num += a[i] * (x[n - i] - x[i - 1])
  const w = Math.min(1, (num * num) / ssq)
  let p: number
  if (n === 3) {
    p = Math.max(0, (6 / Math.PI) * (Math.asin(Math.sqrt(w)) - Math.PI / 3))
  } else {
    let y = Math.log(1 - w)
    if (n <= 11) {
      const gamma = poly([-2.273, 0.459], n)
      if (y >= gamma) return { w, p: 1e-99, n }
      y = -Math.log(gamma - y)
      p = normSf(y, poly([0.544, -0.39978, 0.025054, -6.714e-4], n), Math.exp(poly([1.3822, -0.77857, 0.062767, -0.0020322], n)))
    } else {
      const xx = Math.log(n)
      p = normSf(y, poly([-1.5861, -0.31082, -0.083751, 0.0038915], xx), Math.exp(poly([-0.4803, -0.082676, 0.0030302], xx)))
    }
  }
  return { w, p: Math.min(1, Math.max(0, p)), n }
}

export interface Lilliefors {
  /** Kolmogorov–Smirnov distance between the ECDF and N(x̄, s). */
  d: number
  /** Lilliefors p-value (Dallal & Wilkinson 1986 approximation, as R nortest::lillie.test). */
  p: number
  /** Sample value where the distance is largest, and the two curves' heights there. */
  at: number
  ecdf: number
  fitted: number
  mean: number
  sd: number
}

/** Lilliefors (KS with estimated mean and SD) normality test; matches R `nortest::lillie.test`. */
export function lilliefors(values: number[]): Lilliefors {
  const x = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = x.length
  const m = x.reduce((s, v) => s + v, 0) / n
  let ss = 0
  for (const v of x) ss += (v - m) ** 2
  const s = Math.sqrt(ss / (n - 1))
  let d = 0
  let at = x[0]
  let ec = 0
  let fit = 0
  for (let i = 0; i < n; i++) {
    const p = normCdf((x[i] - m) / s)
    const up = (i + 1) / n - p
    const dn = p - i / n
    if (up > d) {
      d = up
      at = x[i]
      ec = (i + 1) / n
      fit = p
    }
    if (dn > d) {
      d = dn
      at = x[i]
      ec = i / n
      fit = p
    }
  }
  const kd = n <= 100 ? d : d * Math.pow(n / 100, 0.49)
  const nd = n <= 100 ? n : 100
  let p = Math.exp(-7.01256 * kd * kd * (nd + 2.78019) + 2.99587 * kd * Math.sqrt(nd + 2.78019) - 0.122119 + 0.974598 / Math.sqrt(nd) + 1.67997 / nd)
  if (p > 0.1) {
    const kk = (Math.sqrt(n) - 0.01 + 0.85 / Math.sqrt(n)) * d
    if (kk <= 0.302) p = 1
    else if (kk <= 0.5) p = 2.76773 - 19.828315 * kk + 80.709644 * kk ** 2 - 138.55152 * kk ** 3 + 81.218052 * kk ** 4
    else if (kk <= 0.9) p = -4.901232 + 40.662806 * kk - 97.490286 * kk ** 2 + 94.029866 * kk ** 3 - 32.355711 * kk ** 4
    else if (kk <= 1.31) p = 6.198765 - 19.558097 * kk + 23.186922 * kk ** 2 - 12.234627 * kk ** 3 + 2.423045 * kk ** 4
    else p = 0
  }
  return { d, p: Math.min(1, Math.max(0, p)), at, ecdf: ec, fitted: fit, mean: m, sd: s }
}

/** Solve A x = b (small dense system, partial pivoting). Returns null when singular. */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-300) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c]
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n]
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]
    x[r] = s / M[r][r]
  }
  return x
}

/** Inverse of a small symmetric positive-definite matrix (Gauss–Jordan). */
export function invert(A: number[][]): number[][] | null {
  const n = A.length
  const cols: number[][] = []
  for (let j = 0; j < n; j++) {
    const e = new Array<number>(n).fill(0)
    e[j] = 1
    const c = solve(A, e)
    if (!c) return null
    cols.push(c)
  }
  return A.map((_, i) => cols.map((c) => c[i]))
}

/** Spread label positions `want` so neighbours are at least `gap` apart, kept inside [lo, hi]. */
export function spread(want: number[], gap: number, lo: number, hi: number): number[] {
  const idx = want.map((_, i) => i).sort((a, b) => want[a] - want[b])
  const pos = idx.map((i) => want[i])
  for (let it = 0; it < 60; it++) {
    let moved = false
    for (let j = 1; j < pos.length; j++) {
      const o = pos[j - 1] + gap - pos[j]
      if (o > 0.01) {
        pos[j - 1] -= o / 2
        pos[j] += o / 2
        moved = true
      }
    }
    for (let j = 0; j < pos.length; j++) pos[j] = Math.min(hi - (pos.length - 1 - j) * gap, Math.max(lo + j * gap, pos[j]))
    if (!moved) break
  }
  const out = new Array<number>(want.length)
  idx.forEach((i, j) => (out[i] = pos[j]))
  return out
}

/**
 * Non-central t CDF P(T ≤ t; ν, δ) by integrating Φ(t·v − δ) over the density of v = √(χ²ᵥ/ν)
 * (composite Simpson, 1,200 panels); |error| < 1e-7 for ν ≥ 2.
 */
export function nctCdf(t: number, df: number, ncp: number) {
  const sd = 1 / Math.sqrt(2 * df)
  const lo = Math.max(1e-9, 1 - 12 * sd)
  const hi = 1 + 14 * sd + (df < 6 ? 3 : 0)
  const N = 1200
  const h = (hi - lo) / N
  const lc = (df / 2) * Math.log(df) - lnGamma(df / 2) - (df / 2 - 1) * Math.LN2
  let s = 0
  for (let k = 0; k <= N; k++) {
    const v = lo + k * h
    const f = Math.exp(lc + (df - 1) * Math.log(v) - (df * v * v) / 2) * normCdf(t * v - ncp)
    s += f * (k === 0 || k === N ? 1 : k % 2 ? 4 : 2)
  }
  return Math.min(1, Math.max(0, (s * h) / 3))
}

/** Inverse non-central t CDF by bisection. */
export function nctInv(p: number, df: number, ncp: number) {
  let lo = ncp - 40
  let hi = ncp + 40 + 20 * Math.abs(ncp)
  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2
    if (nctCdf(mid, df, ncp) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
