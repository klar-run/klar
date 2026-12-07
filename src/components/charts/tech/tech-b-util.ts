/* Helpers shared by the tech-b charts (Burndown, CumulativeFlow, LatencyCDF): UTC day maths and a least-squares fit.
   Plain functions, no DOM. Not re-exported from the collection index. */

export const DAY_MS = 86400000

/** `YYYY-MM-DD` → whole UTC day number (days since 1970-01-01). */
export function dayNumber(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return Math.round(Date.UTC(y, (m || 1) - 1, d || 1) / DAY_MS)
}

/** UTC day number → `YYYY-MM-DD`. */
export function isoOf(day: number) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

/** Day of the week of a UTC day number, 0 = Sunday. */
export const weekday = (day: number) => new Date(day * DAY_MS).getUTCDay()

/**
 * Ordinary least squares y = intercept + slope·x. With fewer than two points, or
 * no spread in x, the slope is 0 and the intercept is the mean of y (0 when empty).
 */
export function linearFit(xs: number[], ys: number[]): { slope: number; intercept: number } {
  const n = Math.min(xs.length, ys.length)
  if (!n) return { slope: 0, intercept: 0 }
  let mx = 0
  let my = 0
  for (let i = 0; i < n; i++) {
    mx += xs[i]
    my += ys[i]
  }
  mx /= n
  my /= n
  let sxx = 0
  let sxy = 0
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2
    sxy += (xs[i] - mx) * (ys[i] - my)
  }
  if (n < 2 || sxx < 1e-12) return { slope: 0, intercept: my }
  const slope = sxy / sxx
  return { slope, intercept: my - slope * mx }
}

/** Nice ticks on [lo, hi] including both ends of the nice range (lo ≤ first tick). */
export function linearTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) return [lo]
  const raw = (hi - lo) / Math.max(1, count)
  const exp = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / exp
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp
  const out: number[] = []
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(10))
  return out
}

/** A nice upper bound ≥ v (for a zero-based axis) and its ticks. */
export function niceMax(v: number, count = 5): { max: number; ticks: number[] } {
  if (!(v > 0)) return { max: 1, ticks: [0, 1] }
  const t = linearTicks(0, v, count)
  const step = t.length > 1 ? t[1] - t[0] : v
  const max = t[t.length - 1] >= v - 1e-9 ? t[t.length - 1] : t[t.length - 1] + step
  return { max, ticks: max > t[t.length - 1] ? [...t, +max.toFixed(10)] : t }
}
