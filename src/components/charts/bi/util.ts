/* Shared helpers for the BI collection: ticks, label dodging, text metrics, locale. */
import { fmt } from '@/lib/format'
import { formatter } from '../basic/core'


export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** "Nice" tick values covering [min, max] with roughly `count` steps. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(max > min)) return [min]
  const raw = (max - min) / Math.max(1, count)
  const exp = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / exp
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp
  const lo = Math.ceil(min / step - 1e-9) * step
  const out: number[] = []
  for (let v = lo; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(10))
  return out
}

/** A nice [lo, hi] domain around the data, padded by `pad` of the range. */
export function niceDomain(min: number, max: number, count = 5, pad = 0.06): [number, number] {
  const r = max - min || Math.abs(max) || 1
  const a = min - r * pad
  const b = max + r * pad
  const t = niceTicks(a, b, count)
  const step = t.length > 1 ? t[1] - t[0] : r
  return [Math.floor(a / step) * step, Math.ceil(b / step) * step]
}

/** Rough rendered width of a string at a given font size (Inter, tabular). */
export const textW = (s: string, px = 12, weight = 400) => s.length * px * (weight >= 600 ? 0.6 : 0.56)

/**
 * 1-D label collision avoidance. Takes desired centre positions and returns
 * positions at least `gap` apart, kept inside [lo, hi], moving labels as little
 * as possible (clusters are centred on their mean).
 */
export function dodge(want: number[], gap: number, lo: number, hi: number): number[] {
  const idx = want.map((_, i) => i).sort((a, b) => want[a] - want[b])
  type Block = { start: number; ids: number[]; mean: number }
  const blocks: Block[] = []
  for (const i of idx) {
    blocks.push({ start: want[i], ids: [i], mean: want[i] })
    // merge while overlapping the previous block
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1]
      const a = blocks[blocks.length - 2]
      if (a.start + a.ids.length * gap <= b.start) break
      const ids = [...a.ids, ...b.ids]
      const mean = ids.reduce((s, k) => s + want[k], 0) / ids.length
      blocks.splice(blocks.length - 2, 2, { ids, mean, start: mean - ((ids.length - 1) * gap) / 2 })
    }
  }
  const out = new Array<number>(want.length)
  for (const b of blocks) b.ids.forEach((k, j) => (out[k] = b.start + j * gap))
  // clamp into bounds by sliding the whole stack
  const order = idx
  for (let j = 0; j < order.length; j++) {
    const k = order[j]
    const min = lo + j * gap
    if (out[k] < min) out[k] = min
    if (j > 0 && out[k] < out[order[j - 1]] + gap) out[k] = out[order[j - 1]] + gap
  }
  for (let j = order.length - 1; j >= 0; j--) {
    const k = order[j]
    const max = hi - (order.length - 1 - j) * gap
    if (out[k] > max) out[k] = max
    if (j < order.length - 1 && out[k] > out[order[j + 1]] - gap) out[k] = out[order[j + 1]] - gap
  }
  return out
}

/** Signed number with an explicit + sign. */
export const signed = (v: number, f: (v: number) => string) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v))

/** Split a label into at most two lines that fit `max` px; ellipsis if still too long. */
export function wrap2(s: string, max: number, px = 11): string[] {
  if (textW(s, px) <= max) return [s]
  const words = s.split(' ')
  let a = ''
  let i = 0
  while (i < words.length && textW((a ? a + ' ' : '') + words[i], px) <= max) a = (a ? a + ' ' : '') + words[i++]
  if (!a) a = words[i++] ?? ''
  let b = words.slice(i).join(' ')
  const fit = (t: string) => {
    while (t.length > 1 && textW(t + '…', px) > max) t = t.slice(0, -1)
    return t + '…'
  }
  if (textW(a, px) > max) a = fit(a)
  if (b && textW(b, px) > max) b = fit(b)
  return b ? [a, b] : [a]
}

/** Colour for a sequential step t∈[0,1] of a hue, mixed over the surface. */
export const ramp = (color: string, t: number, floor = 10) =>
  `color-mix(in oklab, ${color} ${Math.round(floor + clamp(t, 0, 1) * (100 - floor))}%, var(--surface-3))`

/** Tick labels drop a trailing ".0" ($40.0M → $40M, 80.0% → 80%). */
export const trimTick = (s: string) => s.replace(/\.0(?=\D*$)/, '')

export interface ReadoutAvoid {
  x0: number
  x1: number
  y0: number
  y1: number
  /** Preferred top edge when the card sits beside the box (default: centred on it). */
  top?: number
  /** Preferred vertical centre when the card sits beside the box. */
  cy?: number
  /** Try above/below before the sides (columns: the space over short bars is free). */
  vertical?: boolean
}

const GAP = 12

/** Top-left of a `w`×`h` card placed beside `a` without overlapping it, inside the container. */
export function placeClear(a: ReadoutAvoid, w: number, h: number, cw: number, ch: number, align: 'auto' | 'right' | 'left' = 'auto') {
  const midY = (a.y0 + a.y1) / 2
  const midX = (a.x0 + a.x1) / 2
  const vClamp = (t: number) => Math.max(4, Math.min((isFinite(ch) ? ch : t + h + 4) - h - 4, t))
  const hClamp = (l: number) => Math.max(4, Math.min(cw - w - 4, l))
  const sideTop = vClamp(a.top ?? (a.cy ?? midY) - h / 2)
  const right = { left: a.x1 + GAP, top: sideTop, room: cw - a.x1 - GAP - w }
  const leftS = { left: a.x0 - GAP - w, top: sideTop, room: a.x0 - GAP - w }
  const above = { left: hClamp(midX - w / 2), top: a.y0 - GAP - h, room: a.y0 - GAP - h }
  const below = { left: hClamp(midX - w / 2), top: a.y1 + GAP, room: (isFinite(ch) ? ch : Infinity) - a.y1 - GAP - h }
  const sides = align === 'left' ? [leftS, right] : [right, leftS]
  const order = a.vertical ? [above, below, ...sides] : [...sides, above, below]
  const fit = order.find((c) => c.room >= 0)
  if (fit) return { left: fit.left, top: fit.top }
  // Nothing fits cleanly: take the side with the most room, kept inside the container.
  const best = [right, leftS].sort((p, q) => q.room - p.room)[0]
  return { left: hClamp(best.left), top: best.top }
}

/* ------------------------------------------------------------------ */
/*  Locale                                                            */
/* ------------------------------------------------------------------ */

const LEGACY = {
  int: fmt.int,
  short: fmt.short,
  /** Fixed decimals, no grouping (as `toFixed`). */
  fixed: (v: number, digits = 1) => v.toFixed(digits),
  /** Grouped, up to `max` decimals. */
  group: (v: number, max = 1) => v.toLocaleString(DEFAULT_LOCALE, { maximumFractionDigits: max }),
}
export type BiNumbers = typeof LEGACY

const DEFAULT_LOCALE = 'en-US'
const numCache = new Map<string, BiNumbers>()

/**
 * Number helpers for the BI charts. With no `locale` they are exactly the en-US
 * helpers the charts always used, so existing call sites render identically; with
 * one (e.g. 'de-DE') every built-in label follows it (12.480 · 1,2 Mio. · 4,5).
 */
export function biNumbers(locale?: string): BiNumbers {
  if (!locale) return LEGACY
  const hit = numCache.get(locale)
  if (hit) return hit
  const f = formatter(locale)
  const out: BiNumbers = {
    int: (v) => f.number(Math.round(v)),
    short: (v) => f.compact(v),
    fixed: (v, digits = 1) => f.number(v, digits),
    group: (v, max = 1) => new Intl.NumberFormat(locale, { maximumFractionDigits: max }).format(v),
  }
  numCache.set(locale, out)
  return out
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Short month (Jan…) and weekday (Sun…) names; English unless a locale is given. */
export function calendarNames(locale?: string): { months: string[]; days: string[] } {
  if (!locale) return { months: MONTHS_EN, days: DAYS_EN }
  const m = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const d = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
  return {
    months: MONTHS_EN.map((_, i) => m.format(Date.UTC(2024, i, 1))),
    // 2024-09-01 was a Sunday.
    days: DAYS_EN.map((_, i) => d.format(Date.UTC(2024, 8, 1 + i))),
  }
}
