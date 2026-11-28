/*
 * Shared helpers for the finance chart collection: scales, nice ticks,
 * pointer mapping that survives scaled previews, date labels and colour
 * ramps (CSS color-mix for SVG, resolved RGB for canvas).
 */
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { formatter } from '../basic/core'

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Linear map from a domain to a range. */
export function scale(d0: number, d1: number, r0: number, r1: number) {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0)
  return (v: number) => r0 + (v - d0) * k
}

/** A "nice" step (1, 2, 2.5, 5 × 10^n) close to span / count. */
export function niceStep(span: number, count: number) {
  const raw = span / Math.max(1, count)
  const exp = Math.pow(10, Math.floor(Math.log10(raw || 1)))
  const f = raw / exp
  const n = f < 1.5 ? 1 : f < 2.25 ? 2 : f < 3.5 ? 2.5 : f < 7.5 ? 5 : 10
  return n * exp
}

/** Nice ticks covering [lo, hi] (inclusive of ticks inside the range only). */
export function ticks(lo: number, hi: number, count = 5) {
  const step = niceStep(hi - lo, count)
  const start = Math.ceil(lo / step - 1e-9) * step
  const out: number[] = []
  // `+ 0` turns -0 (from Math.ceil of a tiny negative) into 0, so formatters never print "-0".
  for (let v = start; v <= hi + step * 1e-9; v += step) out.push(Math.round(v / step) * step + 0)
  return out
}

/** Expand [lo, hi] outwards to the nearest nice step. */
export function niceDomain(lo: number, hi: number, count = 5): [number, number] {
  const step = niceStep(hi - lo, count)
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step]
}

/** Decimals needed to print a tick step without noise. */
export const decimalsFor = (step: number) => Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9)))

/**
 * Pointer position in the element's own (unscaled) pixel space, so hover works
 * inside the atlas' scaled previews too.
 */
export function pointer(e: { clientX: number; clientY: number }, el: Element, width: number): [number, number] {
  const r = el.getBoundingClientRect()
  const s = width ? r.width / width || 1 : 1
  return [(e.clientX - r.left) / s, (e.clientY - r.top) / s]
}

export const mix = (a: string, b: string, pct: number) =>
  `color-mix(in oklab, ${a} ${Math.round(clamp(pct, 0, 100))}%, ${b})`

/**
 * Diverging colour for t in [-1, 1]: neg ↔ mid ↔ pos. `gamma` < 1 lifts small
 * values so a ±0.3% move is still visibly tinted.
 */
export function diverging(
  t: number,
  { neg = 'var(--red)', pos = 'var(--green)', mid = 'var(--surface-3)', gamma = 0.8 } = {},
) {
  const a = Math.pow(clamp(Math.abs(t), 0, 1), gamma)
  return mix(t < 0 ? neg : pos, mid, a * 100)
}

/* ------------------------------------------------------------------ */
/*  Dates                                                             */
/* ------------------------------------------------------------------ */

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Parses 'YYYY-MM-DD' as a UTC date (no timezone drift). */
export function day(s: string) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1))
}
export const iso = (d: Date) => d.toISOString().slice(0, 10)

/** True when output should follow the built-in English labels (today's output). */
const english = (locale?: string) => !locale || locale === 'en-US'

const dtfCache = new Map<string, Intl.DateTimeFormat>()
const dtf = (locale: string, o: Intl.DateTimeFormatOptions) => {
  const key = locale + JSON.stringify(o)
  let f = dtfCache.get(key)
  if (!f) dtfCache.set(key, (f = new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' })))
  return f
}

/** "Mar 4, 2026"; with a non-English `locale`, the locale's own short date ("4. März 2026"). */
export const fmtDate = (s: string, withYear = true, locale?: string) => {
  const d = day(s)
  if (!english(locale)) return dtf(locale!, { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) }).format(d)
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${withYear ? `, ${d.getUTCFullYear()}` : ''}`
}
export const fmtDateDow = (s: string, locale?: string) => {
  const d = day(s)
  if (!english(locale)) return dtf(locale!, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(d)
  return `${DOW[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`
}
/** Short month name for a 0-based month ('Mar'; 'März' in de-DE). */
export const monthLabel = (m: number, locale?: string) =>
  english(locale) ? MONTHS[m] : dtf(locale!, { month: 'short' }).format(new Date(Date.UTC(2000, m, 1)))

/** Business days (Mon–Fri) from start, `n` of them. */
export function businessDays(start: string, n: number) {
  const out: string[] = []
  const d = day(start)
  while (out.length < n) {
    const w = d.getUTCDay()
    if (w !== 0 && w !== 6) out.push(iso(d))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

/** Days between two ISO dates. */
export const daysBetween = (a: string, b: string) => Math.round((day(b).getTime() - day(a).getTime()) / 864e5)

/* ------------------------------------------------------------------ */
/*  Numbers                                                           */
/* ------------------------------------------------------------------ */

/** Fixed decimals with grouping, via `formatter(locale)` (default en-US: "12,480.50"). */
export const fixed = (v: number, d = 2, locale = 'en-US') => formatter(locale).number(v, d)

export const signed = (v: number, d = 2, unit = '', locale = 'en-US') =>
  `${v > 0 ? '+' : v < 0 ? '−' : '±'}${fixed(Math.abs(v), d, locale)}${unit}`

export const compact = (v: number, d = 1, locale = 'en-US') => {
  const a = Math.abs(v)
  const s = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, '']
  return `${v < 0 ? '−' : ''}${fixed(a / (s[0] as number), s[1] ? d : 0, locale)}${s[1]}`
}

/** A tick value as plain text: `String(v)` by default (today's output), localised when `locale` is set. */
export const plain = (v: number, locale?: string) =>
  english(locale) ? String(v) : new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(v)

/* ------------------------------------------------------------------ */
/*  Pointer and keyboard                                              */
/* ------------------------------------------------------------------ */

/**
 * Pointer handlers for a plot that reads the position itself (crosshair charts).
 * Mouse and hovering pens track on move and clear on leave; touch shows the readout
 * on tap and keeps it after lifting, a drag scrubs, and `touch-action: pan-y` keeps
 * vertical page scrolling.
 */
export function plotPointer(width: number, at: (x: number, y: number) => void, clear: () => void) {
  const locate = (e: ReactPointerEvent<HTMLElement>) => {
    const [x, y] = pointer(e, e.currentTarget, width)
    at(x, y)
  }
  return {
    onPointerDown: locate,
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'touch' || e.buttons > 0) locate(e)
    },
    onPointerLeave: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'touch') clear()
    },
    onPointerCancel: clear,
    style: { touchAction: 'pan-y' } as CSSProperties,
  }
}

/**
 * Next index for a keyboard step along `n` marks: ←/→ (or ↑/↓ with `vertical`),
 * Shift for `big` steps, Home/End; `null` for Escape; `undefined` for other keys.
 */
export function stepKey(e: { key: string; shiftKey: boolean }, cur: number | null, n: number, { big = 5, from = 0, vertical = false } = {}) {
  const fwd = vertical ? 'ArrowDown' : 'ArrowRight'
  const back = vertical ? 'ArrowUp' : 'ArrowLeft'
  const k = e.shiftKey ? big : 1
  if (e.key === fwd) return cur == null ? clamp(from, 0, n - 1) : Math.min(n - 1, cur + k)
  if (e.key === back) return cur == null ? clamp(from, 0, n - 1) : Math.max(0, cur - k)
  if (e.key === 'Home') return 0
  if (e.key === 'End') return n - 1
  if (e.key === 'Escape') return null
  return undefined
}

/** Standard normal draws from a seeded uniform source (Box–Muller). */
export function gauss(rnd: () => number) {
  const u = Math.max(1e-9, rnd())
  const v = rnd()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/* ------------------------------------------------------------------ */
/*  Canvas colour                                                     */
/* ------------------------------------------------------------------ */

export type RGB = [number, number, number]

export function parseColor(s: string): RGB {
  const v = s.trim()
  if (v.startsWith('#')) {
    const h = v.length === 4 ? v.slice(1).replace(/./g, (c) => c + c) : v.slice(1, 7)
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
  }
  const m = v.match(/[\d.]+/g)
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [128, 128, 128]
}

/** Resolves a token like '--blue' on an element to RGB. */
export const readVar = (el: Element, name: string) => parseColor(getComputedStyle(el).getPropertyValue(name) || '#888')

const toLin = (c: number) => {
  const x = c / 255
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
}
const toSrgb = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)

/** Interpolates a multi-stop ramp in linear light (smooth, no muddy midpoints). */
export function rampAt(stops: RGB[], t: number): RGB {
  const tt = clamp(t, 0, 1) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(tt))
  const f = tt - i
  const a = stops[i]
  const b = stops[i + 1]
  return [0, 1, 2].map((k) => toSrgb(toLin(a[k]) * (1 - f) + toLin(b[k]) * f)) as RGB
}

export const rgb = (c: RGB, a = 1) => `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a})`
