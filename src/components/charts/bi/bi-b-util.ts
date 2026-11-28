/*
 * Private helpers for ForecastBand, ControlChart and HorizonChart: UTC calendar
 * maths (ISO dates never shift with the viewer's time zone), date ticks and labels.
 */

const DAY = 86_400_000

/** 'YYYY-MM-DD' (or any ISO string) → UTC milliseconds at midnight. */
export function isoMs(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3])
  const t = Date.parse(iso)
  return isNaN(t) ? 0 : t
}

export const msIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export type Frequency = 'day' | 'week' | 'month'

/** The ISO date `k` steps after `iso`. */
export function addSteps(iso: string, k: number, freq: Frequency): string {
  const t = isoMs(iso)
  if (freq === 'day') return msIso(t + k * DAY)
  if (freq === 'week') return msIso(t + k * 7 * DAY)
  const d = new Date(t)
  return msIso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, Math.min(d.getUTCDate(), 28)))
}

/** Frequency of a regular date series, from the median gap. */
export function inferFrequency(dates: string[]): Frequency {
  if (dates.length < 2) return 'day'
  const gaps: number[] = []
  for (let i = 1; i < Math.min(dates.length, 40); i++) gaps.push((isoMs(dates[i]) - isoMs(dates[i - 1])) / DAY)
  gaps.sort((a, b) => a - b)
  const g = gaps[gaps.length >> 1]
  return g >= 25 ? 'month' : g >= 5 ? 'week' : 'day'
}

const dtfCache = new Map<string, Intl.DateTimeFormat>()
function dtf(locale: string | undefined, o: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? 'en-US'}|${JSON.stringify(o)}`
  let f = dtfCache.get(key)
  if (!f) dtfCache.set(key, (f = new Intl.DateTimeFormat(locale ?? 'en-US', { ...o, timeZone: 'UTC' })))
  return f
}

/** Date label in UTC: 'day' → 23 Nov 2026, 'month' → Nov 2026, 'short' → 23 Nov, 'mon' → Nov. */
export function dateLabel(iso: string, kind: 'day' | 'month' | 'short' | 'mon' | 'weekday', locale?: string): string {
  const t = isoMs(iso)
  if (kind === 'day') return dtf(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(t)
  if (kind === 'month') return dtf(locale, { month: 'short', year: 'numeric' }).format(t)
  if (kind === 'short') return dtf(locale, { day: 'numeric', month: 'short' }).format(t)
  if (kind === 'weekday') return dtf(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(t)
  return dtf(locale, { month: 'short' }).format(t)
}

export interface DateTick {
  /** Index into the date array (fractional allowed for exact month starts). */
  i: number
  label: string
  /** January (year boundary) ticks get the year and stronger ink. */
  major: boolean
}

/**
 * Month-boundary ticks for a regular date array, thinned to every 1, 2, 3, 6 or
 * 12 months so labels sit at least `minGap` px apart for the given px-per-index.
 */
export function monthTicks(dates: string[], pxPerIndex: number, locale?: string, minGap = 64): DateTick[] {
  if (!dates.length) return []
  const t0 = isoMs(dates[0])
  const t1 = isoMs(dates[dates.length - 1])
  const span = Math.max(1, (t1 - t0) / (dates.length - 1 || 1))
  const pxPerMonth = (30.44 * DAY * pxPerIndex) / span
  const every = [1, 2, 3, 6, 12].find((k) => k * pxPerMonth >= minGap) ?? 12
  const out: DateTick[] = []
  const d0 = new Date(t0)
  let y = d0.getUTCFullYear()
  let m = d0.getUTCMonth() + (d0.getUTCDate() > 1 ? 1 : 0)
  for (;;) {
    if (m > 11) {
      y += Math.floor(m / 12)
      m %= 12
    }
    const t = Date.UTC(y, m, 1)
    if (t > t1) break
    if (m % every === 0) {
      const i = (t - t0) / span
      const major = m === 0
      const mon = dtf(locale, { month: 'short' }).format(t)
      out.push({ i, label: major ? `${mon} ${y}` : mon, major })
    }
    m++
  }
  return out
}

/** Unicode-minus signed number. */
export const sgn = (v: number, f: (a: number) => string) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v))
