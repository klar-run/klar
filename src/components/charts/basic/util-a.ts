/**
 * Helpers shared by the basic charts in set A: text metrics, label dodging,
 * path builders, pixel-snapped scales, value formats, time ticks and a hover
 * hook that joins pointer (mouse, touch, pen) and keyboard navigation.
 */
import { createElement, useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react'
import { linearScale, niceTicks, usePointerHover, type Formatter, type LinearScale } from './core'

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/* ------------------------------------------------------------------ */
/*  Text metrics (Inter, tabular figures)                             */
/* ------------------------------------------------------------------ */

const NARROW = new Set("iljI.,:;'|!".split(''))
const SEMI = new Set('tfr()[]/\\-·° '.split(''))
const WIDE = new Set('mwMW%…→@'.split(''))

/** Estimated rendered width of a string. Deterministic, so layouts never jitter on font load. */
export function textW(s: string, px = 11, weight = 400): number {
  let em = 0
  for (const ch of s) {
    if (ch >= '0' && ch <= '9') em += 0.63
    else if (NARROW.has(ch)) em += 0.27
    else if (SEMI.has(ch)) em += 0.37
    else if (WIDE.has(ch)) em += 0.88
    else if (ch >= 'A' && ch <= 'Z') em += 0.68
    else if (ch >= 'a' && ch <= 'z') em += 0.57
    else em += 0.64
  }
  return em * px * (weight >= 600 ? 1.045 : weight >= 500 ? 1.02 : 1)
}

/** Cuts a string with an ellipsis so it fits `max` pixels. */
export function truncate(s: string, max: number, px = 11, weight = 400): string {
  if (textW(s, px, weight) <= max) return s
  let t = s
  while (t.length > 1 && textW(t.trimEnd() + '…', px, weight) > max) t = t.slice(0, -1)
  return t.trimEnd() + '…'
}

/** Wraps a label on spaces into at most `lines` lines of `max` pixels; the last line is cut with an ellipsis. */
export function wrapLabel(s: string, max: number, px = 11, lines = 2, weight = 400): string[] {
  if (textW(s, px, weight) <= max || lines <= 1) return [truncate(s, max, px, weight)]
  const words = s.split(/\s+/)
  const out: string[] = []
  let cur = ''
  let i = 0
  for (; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i]
    if (textW(next, px, weight) <= max || !cur) cur = next
    else {
      out.push(cur)
      cur = words[i]
      if (out.length === lines - 1) break
    }
  }
  const rest = out.length === lines - 1 ? [cur, ...words.slice(i + 1)].join(' ') : cur
  out.push(truncate(rest, max, px, weight))
  return out.map((l) => truncate(l, max, px, weight))
}

/* ------------------------------------------------------------------ */
/*  Collision avoidance                                               */
/* ------------------------------------------------------------------ */

/**
 * 1-D label dodging. Takes the positions labels want and returns positions at
 * least `gap` apart inside [lo, hi], moving each cluster as little as possible.
 */
export function dodge(want: number[], gap: number, lo: number, hi: number): number[] {
  const order = want.map((_, i) => i).sort((a, b) => want[a] - want[b])
  const blocks: { n: number; adj: number; pos: number }[] = []
  const place = (b: { n: number; adj: number; pos: number }) => {
    b.pos = clamp(b.adj / b.n, lo, Math.max(lo, hi - (b.n - 1) * gap))
  }
  for (const i of order) {
    const b = { n: 1, adj: want[i], pos: 0 }
    place(b)
    blocks.push(b)
    while (blocks.length > 1) {
      const cur = blocks[blocks.length - 1]
      const prev = blocks[blocks.length - 2]
      if (prev.pos + prev.n * gap <= cur.pos + 1e-9) break
      prev.adj += cur.adj - cur.n * prev.n * gap
      prev.n += cur.n
      place(prev)
      blocks.pop()
    }
  }
  const out = new Array<number>(want.length)
  let k = 0
  for (const b of blocks) for (let j = 0; j < b.n; j++) out[order[k++]] = b.pos + j * gap
  return out
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export const boxesHit = (a: Box, b: Box, pad = 0) =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y

/** True when a box overlaps a circle. */
export const boxHitsCircle = (b: Box, cx: number, cy: number, r: number) => {
  const nx = clamp(cx, b.x, b.x + b.w)
  const ny = clamp(cy, b.y, b.y + b.h)
  return (nx - cx) ** 2 + (ny - cy) ** 2 < r * r
}

/* ------------------------------------------------------------------ */
/*  Paths                                                             */
/* ------------------------------------------------------------------ */

export type Pt = [number, number]

const n1 = (v: number) => +v.toFixed(2)

export const linePathD = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${n1(p[0])},${n1(p[1])}`).join('')

/** Monotone cubic (Fritsch–Carlson): smooth, never overshoots the data. */
export function monotonePath(pts: Pt[], move = true): string {
  const n = pts.length
  if (n === 0) return ''
  if (n < 3) return (move ? 'M' : 'L') + pts.map((p) => `${n1(p[0])},${n1(p[1])}`).join('L')
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0])
    m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1e-9))
  }
  const t: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) t.push(0)
    else {
      const w1 = 2 * dx[i] + dx[i - 1]
      const w2 = dx[i] + 2 * dx[i - 1]
      t.push((w1 + w2) / (w1 / m[i - 1] + w2 / m[i]))
    }
  }
  t.push(m[n - 2])
  let d = `${move ? 'M' : 'L'}${n1(pts[0][0])},${n1(pts[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const c = dx[i] / 3
    d += `C${n1(pts[i][0] + c)},${n1(pts[i][1] + t[i] * c)} ${n1(pts[i + 1][0] - c)},${n1(pts[i + 1][1] - t[i + 1] * c)} ${n1(pts[i + 1][0])},${n1(pts[i + 1][1])}`
  }
  return d
}

/** Step path: `after` holds each value until the next x, `before` jumps first. */
export function stepPathD(pts: Pt[], mode: 'after' | 'before' = 'after', move = true): string {
  if (!pts.length) return ''
  let d = `${move ? 'M' : 'L'}${n1(pts[0][0])},${n1(pts[0][1])}`
  for (let i = 1; i < pts.length; i++) {
    d += mode === 'after' ? `H${n1(pts[i][0])}V${n1(pts[i][1])}` : `V${n1(pts[i][1])}H${n1(pts[i][0])}`
  }
  return d
}

export const curvePath = (pts: Pt[], curve: 'linear' | 'smooth' | 'step', move = true) =>
  curve === 'smooth' ? monotonePath(pts, move) : curve === 'step' ? stepPathD(pts, 'after', move) : (move ? '' : 'L') + linePathD(pts).slice(move ? 0 : 1)

/** Splits a series with holes into runs of consecutive defined points. */
export function runsOf<T>(values: (T | null | undefined)[], ok: (v: T) => boolean = () => true): { i: number; v: T }[][] {
  const out: { i: number; v: T }[][] = []
  let cur: { i: number; v: T }[] = []
  values.forEach((v, i) => {
    if (v == null || (typeof v === 'number' && !isFinite(v)) || !ok(v)) {
      if (cur.length) out.push(cur)
      cur = []
    } else cur.push({ i, v })
  })
  if (cur.length) out.push(cur)
  return out
}

/**
 * Rectangle with rounding on one end only, for bars that sit on a baseline.
 * `end` is the side that points away from the baseline.
 */
export function barPath(x: number, y: number, w: number, h: number, r: number, end: 'top' | 'bottom' | 'left' | 'right' | 'all' | 'none'): string {
  w = Math.max(0, w)
  h = Math.max(0, h)
  const k = Math.max(0, Math.min(r, w / 2, h / 2, end === 'top' || end === 'bottom' ? h : w))
  const [tl, tr, br, bl] =
    end === 'all' ? [k, k, k, k] : end === 'top' ? [k, k, 0, 0] : end === 'bottom' ? [0, 0, k, k] : end === 'left' ? [k, 0, 0, k] : end === 'right' ? [0, k, k, 0] : [0, 0, 0, 0]
  const X = n1(x)
  const Y = n1(y)
  const R = n1(x + w)
  const B = n1(y + h)
  return `M${n1(x + tl)},${Y}H${n1(x + w - tr)}Q${R},${Y} ${R},${n1(y + tr)}V${n1(y + h - br)}Q${R},${B} ${n1(x + w - br)},${B}H${n1(x + bl)}Q${X},${B} ${X},${n1(y + h - bl)}V${n1(y + tl)}Q${X},${Y} ${n1(x + tl)},${Y}Z`
}

export const polarPt = (cx: number, cy: number, r: number, a: number): Pt => [cx + r * Math.sin(a), cy - r * Math.cos(a)]

/** Pie or ring sector between two angles (radians, clockwise from 12 o'clock). */
export function sectorD(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const sweep = Math.min(a1 - a0, Math.PI * 2 - 1e-4)
  const end = a0 + sweep
  const large = sweep > Math.PI ? 1 : 0
  const [x0, y0] = polarPt(cx, cy, r1, a0)
  const [x1, y1] = polarPt(cx, cy, r1, end)
  if (r0 <= 0.01) return `M${n1(cx)},${n1(cy)}L${n1(x0)},${n1(y0)}A${r1},${r1} 0 ${large} 1 ${n1(x1)},${n1(y1)}Z`
  const [x2, y2] = polarPt(cx, cy, r0, end)
  const [x3, y3] = polarPt(cx, cy, r0, a0)
  return `M${n1(x0)},${n1(y0)}A${r1},${r1} 0 ${large} 1 ${n1(x1)},${n1(y1)}L${n1(x2)},${n1(y2)}A${r0},${r0} 0 ${large} 0 ${n1(x3)},${n1(y3)}Z`
}

/* ------------------------------------------------------------------ */
/*  Scales that land on the pixel grid                                */
/* ------------------------------------------------------------------ */

type ScaleOpts = { nice?: boolean; zero?: boolean; ticks?: number }

/** Half-pixel position, so 1px strokes render crisp. */
export const crisp = (v: number) => Math.round(v - 0.5) + 0.5

/**
 * Vertical value scale whose gridlines all fall on half pixels: the baseline is
 * snapped and the plot height trimmed to a multiple of the tick interval count.
 */
export function yScale(domain: [number, number], top: number, bottom: number, opts: ScaleOpts = {}): LinearScale {
  const b = crisp(bottom)
  const probe = linearScale(domain, [b, top], opts)
  const n = Math.max(1, probe.ticks.length - 1)
  const h = Math.max(n, Math.floor((b - top) / n) * n)
  return linearScale(domain, [b, b - h], opts)
}

/** Horizontal value scale with gridlines on half pixels. */
export function xScale(domain: [number, number], left: number, right: number, opts: ScaleOpts = {}): LinearScale {
  const l = crisp(left)
  const probe = linearScale(domain, [l, right], opts)
  const n = Math.max(1, probe.ticks.length - 1)
  const w = Math.max(n, Math.floor((right - l) / n) * n)
  return linearScale(domain, [l, l + w], opts)
}

/** A linear scale over an explicit domain and tick list. */
export function fixedScale(d0: number, d1: number, range: [number, number], ticks: number[]): LinearScale {
  const [r0, r1] = range
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0)
  const s = ((v: number) => r0 + (v - d0) * k) as LinearScale
  s.invert = (px) => (k === 0 ? d0 : d0 + (px - r0) / k)
  s.domain = [d0, d1]
  s.range = range
  s.ticks = ticks
  return s
}

/**
 * Round tick values covering [min, max] in exactly `intervals` steps, so a
 * second axis can share the first axis's gridlines.
 */
export function alignedTicks(min: number, max: number, intervals: number): number[] {
  if (min === max) max = min + (Math.abs(min) || 1)
  const raw = (max - min) / intervals
  let mag = Math.pow(10, Math.floor(Math.log10(raw)) - 1)
  for (let guard = 0; guard < 4; guard++, mag *= 10) {
    for (const m of [1, 2, 2.5, 5, 10]) {
      const step = m * mag
      const start = Math.floor(min / step + 1e-9) * step
      if (start + step * intervals >= max - step * 1e-9) {
        return Array.from({ length: intervals + 1 }, (_, i) => +(start + i * step).toPrecision(12))
      }
    }
  }
  return niceTicks(min, max, intervals)
}

/* ------------------------------------------------------------------ */
/*  Value formats                                                     */
/* ------------------------------------------------------------------ */

/** How a chart's values read: plain numbers, money, or fractions shown as percentages (0.34 → 34%). */
export type ChartUnit = 'number' | 'currency' | 'percent'

export interface ValueFormat {
  /** Full precision, for readouts. */
  value: (v: number) => string
  /** Compact, for labels drawn on the chart. */
  short: (v: number) => string
  /** For axis ticks: digits follow the tick step. */
  axis: (ticks: number[]) => (v: number) => string
}

const stepDigits = (ticks: number[], mult = 1) => {
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) * mult : 1
  return step >= 1 || step <= 0 ? 0 : Math.min(3, Math.ceil(-Math.log10(step) - 1e-9))
}

/** Formats for a chart's values. A `format` override wins everywhere. */
export function valueFormat(f: Formatter, unit: ChartUnit, sample: number[], override?: (v: number) => string): ValueFormat {
  if (override) return { value: override, short: override, axis: () => override }
  const vals = sample.filter((v) => v != null && isFinite(v))
  const maxAbs = vals.reduce((a, v) => Math.max(a, Math.abs(v)), 0)
  const whole = vals.every((v) => Math.abs(v - Math.round(v)) < 1e-9)
  if (unit === 'percent') {
    const wholePct = vals.every((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6)
    return {
      value: (v) => f.percent(v, wholePct ? 0 : 1),
      short: (v) => f.percent(v, wholePct || maxAbs >= 1 ? 0 : 1),
      axis: (t) => (v) => f.percent(v, stepDigits(t, 100)),
    }
  }
  if (unit === 'currency') {
    const d = whole || maxAbs >= 1000 ? 0 : 2
    return {
      value: (v) => f.currency(v, d),
      short: (v) => (Math.abs(v) >= 1e4 ? f.currencyCompact(v) : f.currency(v, d)),
      axis: (t) => {
        const big = Math.max(...t.map(Math.abs)) >= 1e4
        const dd = stepDigits(t)
        return (v) => (big ? f.currencyCompact(v) : f.currency(v, dd))
      },
    }
  }
  /* as many decimals as the data uses, up to two (one for values in the hundreds, none beyond) */
  const tenths = vals.every((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-6)
  const d = whole || maxAbs >= 1000 ? 0 : tenths || maxAbs >= 100 ? 1 : 2
  return {
    value: (v) => f.number(v, d),
    short: (v) => (Math.abs(v) >= 1e4 ? f.compact(v) : f.number(v, d)),
    axis: (t) => {
      const big = Math.max(...t.map(Math.abs)) >= 1e4
      const dd = stepDigits(t)
      return (v) => (big ? f.compact(v) : f.number(v, dd))
    },
  }
}

/* ------------------------------------------------------------------ */
/*  Colour                                                            */
/* ------------------------------------------------------------------ */

/** A series colour darkened (light theme) or lightened (dark theme) towards the text colour, for coloured labels. */
export const ink = (color: string, pct = 74) => `color-mix(in oklab, ${color} ${pct}%, var(--fg))`

export const tint = (color: string, pct: number) => `color-mix(in oklab, ${color} ${pct}%, transparent)`

/** A muted, theme-aware version of a colour that still reads as that colour. */
export const soften = (color: string, pct = 55) => `color-mix(in oklab, ${color} ${pct}%, var(--surface))`

/** Text colour for a label sitting on a solid series fill. */
export const onFill = (color: string) =>
  /amber|lime/.test(color) ? `color-mix(in oklab, ${color} 30%, #1b1405)` : 'var(--accent-fg)'

/** Neutral bar fill for de-emphasised marks. */
export const NEUTRAL = 'color-mix(in oklab, var(--fg) 15%, var(--surface))'

/** Focus ring for the keyboard-navigable plot area. */
export const FOCUS_RING = 'rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent/60'

/* ------------------------------------------------------------------ */
/*  Time and category positions on the x axis                         */
/* ------------------------------------------------------------------ */

export type XValue = string | number | Date

const HOUR = 3600e3
const DAY = 24 * HOUR
const STEPS: ['h' | 'd' | 'w' | 'm' | 'y', number, number][] = [
  ['h', 1, HOUR],
  ['h', 3, 3 * HOUR],
  ['h', 6, 6 * HOUR],
  ['h', 12, 12 * HOUR],
  ['d', 1, DAY],
  ['d', 2, 2 * DAY],
  ['w', 1, 7 * DAY],
  ['w', 2, 14 * DAY],
  ['m', 1, 30.4 * DAY],
  ['m', 2, 61 * DAY],
  ['m', 3, 91 * DAY],
  ['m', 6, 183 * DAY],
  ['y', 1, 365 * DAY],
  ['y', 2, 730 * DAY],
  ['y', 5, 1826 * DAY],
  ['y', 10, 3652 * DAY],
  ['y', 25, 9131 * DAY],
]

/** Calendar-aligned ticks (local time) between two timestamps, at most about `max` of them. */
export function timeTicks(t0: number, t1: number, max: number, f: Formatter): { t: number; text: string }[] {
  const span = Math.max(1, t1 - t0)
  const [unit, n] = STEPS.find((s) => span / s[2] <= Math.max(2, max)) ?? STEPS[STEPS.length - 1]
  const d = new Date(t0)
  if (unit === 'h') {
    d.setMinutes(0, 0, 0)
    d.setHours(Math.floor(d.getHours() / n) * n)
  } else {
    d.setHours(0, 0, 0, 0)
    if (unit === 'w') d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    if (unit === 'm') d.setMonth(Math.floor(d.getMonth() / n) * n, 1)
    if (unit === 'y') d.setFullYear(Math.floor(d.getFullYear() / n) * n, 0, 1)
  }
  const out: { t: number; text: string }[] = []
  for (let guard = 0; guard < 400 && d.getTime() <= t1; guard++) {
    const t = d.getTime()
    if (t >= t0) {
      const text =
        unit === 'h'
          ? d.getHours() === 0
            ? f.date(d, { month: 'short', day: 'numeric' })
            : f.date(d, { hour: 'numeric' })
          : unit === 'y' || (unit === 'm' && d.getMonth() === 0)
            ? f.date(d, { year: 'numeric' })
            : unit === 'm'
              ? f.date(d, { month: 'short' })
              : f.date(d, { month: 'short', day: 'numeric' })
      out.push({ t, text })
    }
    if (unit === 'h') d.setHours(d.getHours() + n)
    else if (unit === 'd') d.setDate(d.getDate() + n)
    else if (unit === 'w') d.setDate(d.getDate() + 7 * n)
    else if (unit === 'm') d.setMonth(d.getMonth() + n)
    else d.setFullYear(d.getFullYear() + n)
  }
  return out
}

export interface XModel {
  /** Pixel position of each data point. */
  pos: number[]
  ticks: { x: number; text: string }[]
  /** Readout label for a point. */
  label: (i: number) => string
  /** True when x values are dates placed in proportion to time. */
  time: boolean
  /** Pixel position of a timestamp (time axes only). */
  at: (t: number) => number
}

/**
 * Lays out x values between two pixel edges. Dates are placed in proportion to
 * time with calendar ticks; strings and numbers are spaced evenly, with a
 * uniform label stride that always keeps the most recent label.
 */
export function xModel(
  x: XValue[],
  x0: number,
  x1: number,
  f: Formatter,
  { dateFormat, until, inset = 0 }: { dateFormat?: Intl.DateTimeFormatOptions; until?: XValue; inset?: number } = {},
): XModel {
  const n = x.length
  const a = x0 + inset
  const b = x1 - inset
  const time = n > 0 && x.every((v) => v instanceof Date)
  if (time) {
    const ts = x.map((v) => (v as Date).getTime())
    const t0 = Math.min(...ts)
    const t1 = Math.max(...ts, until instanceof Date ? until.getTime() : -Infinity)
    const span = t1 - t0
    const at = (t: number) => (span === 0 ? (a + b) / 2 : a + ((t - t0) / span) * (b - a))
    const readout: Intl.DateTimeFormatOptions =
      dateFormat ?? (span === 0 ? { month: 'short', day: 'numeric', year: 'numeric' } : span < 3 * DAY ? { month: 'short', day: 'numeric', hour: 'numeric' } : span > 300 * DAY ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' })
    const ticks = span === 0 ? [{ x: at(t0), text: f.date(t0, readout) }] : timeTicks(t0, t1, Math.max(2, Math.floor((b - a) / 64)), f).map((k) => ({ x: at(k.t), text: k.text }))
    return { pos: ts.map(at), ticks, label: (i) => f.date(x[i] as Date, readout), time: true, at }
  }
  const text = (v: XValue) => (v instanceof Date ? f.date(v, dateFormat) : String(v))
  const pos = x.map((_, i) => (n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)))
  const step = n > 1 ? (b - a) / (n - 1) : b - a
  const widest = Math.max(0, ...x.map((v) => textW(text(v), 11)))
  const stride = Math.max(1, Math.ceil((widest + 14) / Math.max(1, step)))
  const ticks = x.map((v, i) => ({ x: pos[i], text: text(v), i })).filter((t) => (n - 1 - t.i) % stride === 0)
  return { pos, ticks, label: (i) => text(x[i]), time: false, at: () => a }
}

/** Keeps centred tick labels inside [lo, hi] by nudging the ones at the edges. */
export function fitTicks<T extends { x: number; text: string }>(ticks: T[], lo: number, hi: number, px = 11): T[] {
  return ticks.map((t) => {
    const half = textW(t.text, px) / 2
    return { ...t, x: clamp(t.x, lo + half, Math.max(lo + half, hi - half)) }
  })
}

/** Index of the position nearest to a pixel. */
export function nearestIndex(pos: number[], px: number): number {
  let best = 0
  let bd = Infinity
  for (let i = 0; i < pos.length; i++) {
    const d = Math.abs(pos[i] - px)
    if (d < bd) {
      bd = d
      best = i
    }
  }
  return best
}

/* ------------------------------------------------------------------ */
/*  Hooks                                                             */
/* ------------------------------------------------------------------ */

/**
 * Pointer hover (mouse, touch, pen) joined with keyboard navigation.
 * Spread `bind` on the plot element: arrow keys step through `count` marks
 * (and `cross` marks on the other axis, if given), Home/End jump, Esc clears.
 * A readout from touch stays until focus leaves the chart.
 */
export function useChartHover(count: number, { axis = 'x', cross = 0 }: { axis?: 'x' | 'y'; cross?: number } = {}) {
  const { point, bind: pb, clear } = usePointerHover<HTMLDivElement>()
  const [key, setKey] = useState<{ i: number; j: number } | null>(null)

  const bind = {
    ...pb,
    tabIndex: 0,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      setKey(null)
      pb.onPointerDown(e)
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (key && e.pointerType === 'mouse') setKey(null)
      pb.onPointerMove(e)
    },
    onBlur: () => {
      setKey(null)
      clear()
    },
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
      if (count <= 0) return
      const fwd = axis === 'x' ? 'ArrowRight' : 'ArrowDown'
      const back = axis === 'x' ? 'ArrowLeft' : 'ArrowUp'
      const cFwd = axis === 'x' ? 'ArrowUp' : 'ArrowRight'
      const cBack = axis === 'x' ? 'ArrowDown' : 'ArrowLeft'
      let next: { i: number; j: number } | null | undefined
      const cur = key ?? null
      if (e.key === fwd) next = cur ? { ...cur, i: Math.min(count - 1, cur.i + 1) } : { i: 0, j: 0 }
      else if (e.key === back) next = cur ? { ...cur, i: Math.max(0, cur.i - 1) } : { i: count - 1, j: 0 }
      else if (e.key === 'Home') next = { i: 0, j: cur?.j ?? 0 }
      else if (e.key === 'End') next = { i: count - 1, j: cur?.j ?? 0 }
      else if (cross > 0 && e.key === cFwd) next = cur ? { ...cur, j: Math.min(cross - 1, cur.j + 1) } : { i: 0, j: 0 }
      else if (cross > 0 && e.key === cBack) next = cur ? { ...cur, j: Math.max(0, cur.j - 1) } : { i: 0, j: 0 }
      else if (e.key === 'Escape') next = null
      if (next === undefined) return
      e.preventDefault()
      clear()
      setKey(next)
    },
  }
  const safeKey = key && key.i < count ? key : null
  return { point, key: safeKey, bind, clear }
}

/**
 * Legend state: which series are hidden and which one is being pointed at.
 * The last visible series cannot be hidden; toggling it brings everything back.
 */
export function useLegend(ids: string[]) {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [active, setActive] = useState<string | null>(null)
  const sig = ids.join('\u0001')
  const live = useMemo(() => new Set([...hidden].filter((id) => ids.includes(id))), [hidden, sig]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) =>
    setHidden((prev) => {
      const next = new Set([...prev].filter((k) => ids.includes(k)))
      if (next.has(id)) next.delete(id)
      else if (next.size >= ids.length - 1) return new Set()
      else next.add(id)
      return next
    })
  return { hidden: live, active: active && !live.has(active) ? active : null, setActive, toggle }
}

/* ------------------------------------------------------------------ */
/*  Export, data tables and large inputs                              */
/* ------------------------------------------------------------------ */

/**
 * Series key drawn inside the SVG for exported images only. On screen the
 * interactive HTML legend sits in the same place and this group is hidden by a
 * class; an exported SVG or PNG carries no stylesheet, so the key shows there.
 * Place it in the band the HTML legend occupies (negative y, above the plot).
 */
export function exportLegend(items: { label: string; color: string }[], x = 0, y = -19): ReactElement {
  let cx = x
  return createElement(
    'g',
    { className: 'hidden', 'aria-hidden': true },
    items.map((it, i) => {
      const at = cx
      cx += textW(it.label, 12) + 30
      return createElement(
        'g',
        { key: i },
        createElement('rect', { x: at, y: y - 8, width: 9, height: 9, rx: 2.5, fill: it.color }),
        createElement('text', { x: at + 14, y, fontSize: 12, fill: 'var(--fg-2)' }, it.label),
      )
    }),
  )
}

/** Columns for `ChartDataTable`, taken from the keys of flat rows. */
export function tableColumns(rows: Record<string, unknown>[], fmt?: (v: number) => string) {
  return Object.keys(rows[0] ?? {}).map((key, i) => ({
    key,
    label: key,
    align: (i === 0 ? 'left' : 'right') as 'left' | 'right',
    format: (v: unknown) => (v == null ? '' : typeof v === 'number' && fmt ? fmt(v) : String(v)),
  }))
}

/** A date as a CSV-friendly local `YYYY-MM-DD` (with `HH:mm` when it has a time). */
export function isoDay(d: Date): string {
  const p = (v: number) => String(v).padStart(2, '0')
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  return d.getHours() || d.getMinutes() ? `${day} ${p(d.getHours())}:${p(d.getMinutes())}` : day
}

export const xText = (v: XValue) => (v instanceof Date ? isoDay(v) : v)

/**
 * Indices to draw for a long series: keeps the first, last, lowest and highest
 * point of each pixel bucket, so peaks survive while the path stays light.
 * Returns every index when the series is already short enough.
 */
export function decimate(values: (number | null | undefined)[], buckets: number): number[] | null {
  const n = values.length
  if (n <= buckets * 4 || buckets < 1) return null
  const keep: number[] = []
  const size = n / buckets
  for (let b = 0; b < buckets; b++) {
    const a = Math.floor(b * size)
    const z = Math.min(n, Math.floor((b + 1) * size))
    let lo = -1
    let hi = -1
    for (let i = a; i < z; i++) {
      const v = values[i]
      if (v == null || !isFinite(v)) continue
      if (lo < 0 || v < (values[lo] as number)) lo = i
      if (hi < 0 || v > (values[hi] as number)) hi = i
    }
    const set = new Set([a, lo, hi, z - 1].filter((i) => i >= 0))
    keep.push(...[...set].sort((p, q) => p - q))
  }
  return keep
}

/* ------------------------------------------------------------------ */
/*  Point labels for scatter and bubble charts                        */
/* ------------------------------------------------------------------ */

export interface PlacedLabel {
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
}

/**
 * Finds a spot beside each mark (right, left, above, below) where its label
 * touches no other mark and no label placed before it. Marks are tried in
 * `order`; a label with no free spot is left out rather than overlapped.
 */
export function placePointLabels(
  marks: { x: number; y: number; r: number }[],
  texts: (string | undefined)[],
  order: number[],
  bounds: Box,
  px = 11,
  weight = 500,
  taken: Box[] = [],
): Map<number, PlacedLabel> {
  const out = new Map<number, PlacedLabel>()
  const placed: Box[] = [...taken]
  for (const i of order) {
    const text = texts[i]
    if (!text) continue
    const m = marks[i]
    const w = textW(text, px, weight)
    const hgt = px + 3
    const spots: [Box, PlacedLabel][] = [
      [{ x: m.x + m.r + 5, y: m.y - hgt / 2, w, h: hgt }, { x: m.x + m.r + 5, y: m.y + px * 0.36, anchor: 'start' }],
      [{ x: m.x - m.r - 5 - w, y: m.y - hgt / 2, w, h: hgt }, { x: m.x - m.r - 5, y: m.y + px * 0.36, anchor: 'end' }],
      [{ x: m.x - w / 2, y: m.y - m.r - 4 - hgt, w, h: hgt }, { x: m.x, y: m.y - m.r - 7, anchor: 'middle' }],
      [{ x: m.x - w / 2, y: m.y + m.r + 4, w, h: hgt }, { x: m.x, y: m.y + m.r + 4 + px * 0.86, anchor: 'middle' }],
    ]
    const hit = spots.find(
      ([b]) =>
        b.x >= bounds.x &&
        b.x + b.w <= bounds.x + bounds.w &&
        b.y >= bounds.y &&
        b.y + b.h <= bounds.y + bounds.h &&
        !placed.some((o) => boxesHit(b, o, 3)) &&
        !marks.some((o, k) => k !== i && boxHitsCircle(b, o.x, o.y, o.r + 1.5)),
    )
    if (hit) {
      placed.push(hit[0])
      out.set(i, hit[1])
    }
  }
  return out
}

/** An even, deterministic sample of at most `max` items (every k-th one). */
export function sampleEvenly<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items
  const step = items.length / max
  return Array.from({ length: max }, (_, i) => items[Math.floor(i * step)])
}

/**
 * Value-axis ticks thinned evenly (every 2nd, 3rd…) until their labels clear
 * each other, so a crowded axis never drops labels at random.
 */
export function spacedTicks(ticks: number[], pos: (t: number) => number, text: (t: number) => string, px = 11, gap = 10): number[] {
  for (let stride = 1; stride < ticks.length; stride++) {
    /* keep zero on the axis when there is one */
    const zero = ticks.indexOf(0)
    const kept = ticks.filter((_, i) => (i - (zero >= 0 ? zero : 0)) % stride === 0)
    const clear = kept.every((t, i) => i === 0 || Math.abs(pos(t) - pos(kept[i - 1])) >= (textW(text(t), px) + textW(text(kept[i - 1]), px)) / 2 + gap)
    if (clear) return kept
  }
  return ticks.slice(0, 1)
}
