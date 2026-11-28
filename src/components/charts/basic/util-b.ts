/**
 * Helpers shared by the basic charts in set B: text metrics, label fitting and
 * dodging, default formats, colour mixing, a combined pointer + keyboard "active
 * mark" hook, vertical gridlines and time ticks.
 */
import { createElement, useEffect, useState, type KeyboardEvent, type FocusEvent, type ReactElement, type ReactNode, type RefObject } from 'react'
import { usePointerHover, type Formatter, type HoverPoint, type LinearScale } from './core'

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Centre of the device pixel nearest to `v`, so a 1px stroke renders crisp. */
export const crisp = (v: number) => Math.round(v) + 0.5

/* ------------------------------------------------------------------ */
/*  Colour                                                            */
/* ------------------------------------------------------------------ */

/** Translucent tint of a colour. */
export const tint = (color: string, pct: number) => `color-mix(in oklab, ${color} ${pct}%, transparent)`
/** Opaque tint: the colour mixed over the surface, so it adapts to the theme. */
export const over = (color: string, pct: number) => `color-mix(in oklab, ${color} ${pct}%, var(--surface))`
/** Text colour derived from a hue: readable on the surface in both themes. */
export const ink = (color: string, pct = 78) => `color-mix(in oklab, ${color} ${pct}%, var(--fg))`

/* ------------------------------------------------------------------ */
/*  Text metrics                                                      */
/* ------------------------------------------------------------------ */

const FONT = '"Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif'
let ctx: CanvasRenderingContext2D | null | undefined
const widths = new Map<string, number>()

/**
 * Rendered width of a string in the kit font. `num` measures with tabular
 * figures and the tighter tracking of the `num` utility.
 */
export function textW(s: string, px = 12, weight = 400, num = false): number {
  if (!s) return 0
  const approx = s.length * px * (weight >= 600 ? 0.58 : 0.55)
  if (typeof document === 'undefined') return approx
  const key = `${weight}|${px}|${num ? 1 : 0}|${s}`
  const hit = widths.get(key)
  if (hit != null) return hit
  if (ctx === undefined) ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return approx
  ctx.font = `${weight} ${px}px ${FONT}`
  let w = ctx.measureText(num ? s.replace(/\d/g, '0') : s).width
  if (num) w -= 0.02 * px * s.length
  if (widths.size > 4000) widths.clear()
  widths.set(key, w)
  return w
}

/** Re-renders once web fonts have loaded, so measured labels are laid out again. */
export function useFontsReady() {
  const [, bump] = useState(0)
  useEffect(() => {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    if (!fonts) return
    let live = true
    const done = () => {
      widths.clear()
      if (live) bump((n) => n + 1)
    }
    if (fonts.status !== 'loaded') fonts.ready.then(done)
    fonts.addEventListener?.('loadingdone', done)
    return () => {
      live = false
      fonts.removeEventListener?.('loadingdone', done)
    }
  }, [])
}

/** Truncate with an ellipsis so the string fits `max` px. */
export function fitLabel(s: string, max: number, px = 12, weight = 400): string {
  if (textW(s, px, weight) <= max) return s
  let t = s
  while (t.length > 1 && textW(t.trimEnd() + '…', px, weight) > max) t = t.slice(0, -1)
  return t.trimEnd() + '…'
}

/** Break a label into at most `lines` lines of `max` px; the last is ellipsised. */
export function wrapLabel(s: string, max: number, px = 11, lines = 2, weight = 400): string[] {
  if (textW(s, px, weight) <= max) return [s]
  const words = s.split(/\s+/)
  const out: string[] = []
  let cur = ''
  for (let i = 0; i < words.length; i++) {
    const next = cur ? cur + ' ' + words[i] : words[i]
    if (cur && textW(next, px, weight) > max) {
      out.push(cur)
      cur = words[i]
      if (out.length === lines - 1) {
        cur = words.slice(i).join(' ')
        break
      }
    } else cur = next
  }
  out.push(cur)
  return out.map((l) => fitLabel(l, max, px, weight))
}

/**
 * 1-D label dodging: returns positions at least `gap` apart inside [lo, hi],
 * moving each label as little as possible.
 */
export function dodge(want: number[], gap: number, lo: number, hi: number): number[] {
  const order = want.map((_, i) => i).sort((a, b) => want[a] - want[b])
  const out = new Array<number>(want.length)
  type Block = { start: number; ids: number[] }
  const blocks: Block[] = []
  for (const i of order) {
    blocks.push({ start: want[i], ids: [i] })
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1]
      const a = blocks[blocks.length - 2]
      if (a.start + a.ids.length * gap <= b.start) break
      const ids = [...a.ids, ...b.ids]
      const mean = ids.reduce((s, k) => s + want[k], 0) / ids.length
      blocks.splice(blocks.length - 2, 2, { ids, start: mean - ((ids.length - 1) * gap) / 2 })
    }
  }
  for (const b of blocks) b.ids.forEach((k, j) => (out[k] = b.start + j * gap))
  for (let j = 0; j < order.length; j++) {
    const k = order[j]
    out[k] = Math.max(out[k], lo + j * gap, j > 0 ? out[order[j - 1]] + gap : -Infinity)
  }
  for (let j = order.length - 1; j >= 0; j--) {
    const k = order[j]
    out[k] = Math.min(out[k], hi - (order.length - 1 - j) * gap, j < order.length - 1 ? out[order[j + 1]] - gap : Infinity)
  }
  return out
}

/* ------------------------------------------------------------------ */
/*  Formatting                                                        */
/* ------------------------------------------------------------------ */

/** Typographic minus instead of a hyphen. */
export const minus = (s: string) => s.replace(/-(?=[\d\p{Sc}.,])/u, '−')

/**
 * A sensible default value format for a set of values: compact above 10K,
 * integers when the data is integral, money when a currency was asked for.
 */
export function autoFormat(f: Formatter, values: number[], currency?: string, locale?: string): (v: number) => string {
  const finite = values.filter((v) => Number.isFinite(v))
  const max = finite.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  const min = finite.reduce((m, v) => (v === 0 ? m : Math.min(m, Math.abs(v))), Infinity)
  const ints = finite.every((v) => Number.isInteger(v))
  if (max >= 10000) {
    // Values that sit close together need a second decimal to stay distinct ($4.99M vs $5M).
    const tight = finite.length > 1 && max - min < max * 0.35
    if (!tight) return currency ? (v) => minus(f.currencyCompact(v)) : (v) => minus(f.compact(v))
    const nf = compact2(locale, currency)
    return (v) => minus(nf.format(v))
  }
  if (currency) return (v) => minus(f.currency(v, ints ? 0 : 2))
  const digits = ints ? 0 : max < 10 ? 2 : 1
  return (v) => minus(f.number(v, digits))
}

const compactCache = new Map<string, Intl.NumberFormat>()
function compact2(locale = 'en-US', currency?: string) {
  const key = `${locale}|${currency ?? ''}`
  let nf = compactCache.get(key)
  if (!nf) compactCache.set(key, (nf = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2, ...(currency ? { style: 'currency', currency } : {}) })))
  return nf
}

/**
 * Tick-label version of a value format: drops a decimal part that is all zeros
 * (5.0 h → 5 h) without touching thousands separators.
 */
export function tickFormat(f: Formatter, fmt: (v: number) => string): (v: number) => string {
  const dec = f.number(1.5, 1).replace(/\d/g, '') || '.'
  const re = new RegExp(`\\${dec}0+(?=\\D*$)`)
  return (v) => fmt(v).replace(re, '')
}

/** Signed value: +1.2K / −340 / 0. */
export const signed = (v: number, fmt: (v: number) => string) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v))

/** Signed percentage from a ratio, in the chart's locale: +12.4% / −3.0%. */
export const signedPct = (f: Formatter, ratio: number, digits = 1) => (ratio > 0 ? '+' : ratio < 0 ? '−' : '') + f.percent(Math.abs(ratio), digits)

/* ------------------------------------------------------------------ */
/*  Statistics                                                        */
/* ------------------------------------------------------------------ */

/** Quantile of an ascending array by linear interpolation (R type 7). */
export function quantileSorted(sorted: number[], q: number): number {
  if (!sorted.length) return NaN
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

/* ------------------------------------------------------------------ */
/*  Paths                                                             */
/* ------------------------------------------------------------------ */

/** Monotone cubic path through points (no overshoot between samples). */
export function monotonePath(pts: [number, number][]): string {
  const n = pts.length
  if (!n) return ''
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0])
    m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1))
  }
  const t: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2)
  t.push(m[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0
      t[i + 1] = 0
      continue
    }
    const a = t[i] / m[i]
    const b = t[i + 1] / m[i]
    const s = a * a + b * b
    if (s > 9) {
      const k = 3 / Math.sqrt(s)
      t[i] = k * a * m[i]
      t[i + 1] = k * b * m[i]
    }
  }
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += `C${(pts[i][0] + h).toFixed(2)},${(pts[i][1] + t[i] * h).toFixed(2)} ${(pts[i + 1][0] - h).toFixed(2)},${(pts[i + 1][1] - t[i + 1] * h).toFixed(2)} ${pts[i + 1][0].toFixed(2)},${pts[i + 1][1].toFixed(2)}`
  }
  return d
}

/* ------------------------------------------------------------------ */
/*  Active mark: pointer (mouse, touch, pen) + keyboard               */
/* ------------------------------------------------------------------ */

/**
 * One "active mark" for a chart, driven by the pointer (through `usePointerHover`,
 * so taps work) or by the arrow keys when the plot has focus. Spread `pointer`
 * on the element whose pixel space `locate` understands and `keys` on the
 * focusable element (usually the same one). A tap outside dismisses a touch readout.
 */
export function useActive(root: RefObject<HTMLElement | null>, count: number, locate: (p: HoverPoint) => number | null) {
  const { point, bind, clear } = usePointerHover<HTMLDivElement>()
  const [key, setKey] = useState<number | null>(null)
  const located = point ? locate(point) : null
  const raw = located ?? key
  const active = raw != null && raw >= 0 && raw < count ? raw : null
  const has = point != null

  useEffect(() => {
    if (!has) return
    const away = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) clear()
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has])

  const keys = {
    tabIndex: 0,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (!count) return
      const cur = active
      let next: number | null
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = cur == null ? 0 : Math.min(count - 1, cur + 1)
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = cur == null ? count - 1 : Math.max(0, cur - 1)
      else if (e.key === 'Home') next = 0
      else if (e.key === 'End') next = count - 1
      else if (e.key === 'Escape') next = null
      else return
      e.preventDefault()
      clear()
      setKey(next)
    },
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if (count && e.target === e.currentTarget && e.currentTarget.matches(':focus-visible')) setKey((k) => k ?? 0)
    },
    onBlur: () => setKey(null),
  }

  return { active, point, viaKeys: located == null && key != null, pointer: bind, keys, clear }
}

/** Class for a focusable plot: keeps the kit focus ring tight to the chart. */
export const PLOT_FOCUS = 'rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]'

/* ------------------------------------------------------------------ */
/*  Small SVG / HTML pieces (createElement: this file is plain .ts)   */
/* ------------------------------------------------------------------ */

/** Vertical gridlines at a horizontal scale's ticks; the zero line is solid. */
export function gridX(scale: LinearScale, y0: number, y1: number, opts: { solidFirst?: boolean } = {}): ReactElement {
  return createElement(
    'g',
    { 'aria-hidden': true },
    scale.ticks.map((t, i) =>
      createElement('line', {
        key: t,
        x1: crisp(scale(t)),
        x2: crisp(scale(t)),
        y1: y0,
        y2: y1,
        stroke: t === 0 ? 'var(--border-strong)' : 'var(--border)',
        strokeDasharray: t === 0 || (opts.solidFirst && i === 0) ? undefined : '3 4',
      }),
    ),
  )
}

/** Keeps readout labels and values on one line each (the tooltip shrinks near the plot edge otherwise). */
export interface TipRow {
  label: ReactNode
  value: ReactNode
  color?: string
  strong?: boolean
}
export function tipRows(rows: TipRow[]): TipRow[] {
  const one = (n: ReactNode) => (n == null || n === '' ? n : createElement('span', { className: 'whitespace-nowrap' }, n))
  return rows.map((r) => ({ ...r, label: one(r.label), value: one(r.value) }))
}

/** Dashed placeholder shown when a chart has no data. */
export function emptyState(label: string, height: number): ReactElement {
  return createElement(
    'div',
    {
      role: 'status',
      className: 'flex w-full items-center justify-center rounded-xl border border-dashed border-border-strong text-[12.5px] text-fg-3',
      style: { height: Math.max(72, height) },
    },
    label,
  )
}

/* ------------------------------------------------------------------ */
/*  Time                                                              */
/* ------------------------------------------------------------------ */

export const DAY = 86_400_000
export const toTime = (d: Date | string | number) => (d instanceof Date ? d.getTime() : new Date(d).getTime())

export interface TimeTick {
  t: number
  /** `major` ticks start a new year (or month, for day-level axes). */
  major: boolean
  unit: 'day' | 'month' | 'year'
}

/** Calendar-aligned ticks (UTC) for a time range, aiming for about `target` ticks. */
export function timeTicks(t0: number, t1: number, target = 8): TimeTick[] {
  const days = (t1 - t0) / DAY
  const out: TimeTick[] = []
  const perTick = days / Math.max(1, target)
  if (perTick < 9) {
    const step = [1, 2, 7, 14].find((s) => s >= perTick) ?? 14
    const start = new Date(t0)
    let t = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
    if (step >= 7) t -= ((new Date(t).getUTCDay() + 6) % 7) * DAY
    for (; t <= t1; t += step * DAY) if (t >= t0) out.push({ t, major: new Date(t).getUTCDate() <= step, unit: 'day' })
    return out
  }
  const monthsPer = perTick / 30.44
  if (monthsPer < 9) {
    const step = [1, 2, 3, 6].find((s) => s >= monthsPer * 0.8) ?? 6
    const s = new Date(t0)
    let y = s.getUTCFullYear()
    let m = Math.floor(s.getUTCMonth() / step) * step
    for (;;) {
      const t = Date.UTC(y, m, 1)
      if (t > t1) break
      if (t >= t0) out.push({ t, major: m === 0, unit: 'month' })
      m += step
      if (m >= 12) {
        m -= 12
        y++
      }
    }
    return out
  }
  const step = Math.max(1, Math.round(perTick / 365.25))
  for (let y = Math.floor(new Date(t0).getUTCFullYear() / step) * step; ; y += step) {
    const t = Date.UTC(y, 0, 1)
    if (t > t1) break
    if (t >= t0) out.push({ t, major: true, unit: 'year' })
  }
  return out
}
