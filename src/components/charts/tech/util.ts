import { useCallback, useState, type MouseEvent } from 'react'
import { fmt } from '@/lib/format'
import { formatter } from '../basic/core'

/* Shared helpers for the tech collection. Not re-exported from the kit index. */

export const TAU = Math.PI * 2

/** `color-mix(in oklab, c p%, base)`; base defaults to transparent. */
export const mix = (c: string, p: number, base = 'transparent') => `color-mix(in oklab, ${c} ${p}%, ${base})`

/** Categorical token palette, ordered so neighbours stay distinct in both themes. */
export const CATEGORICAL = [
  'var(--accent)',
  'var(--violet)',
  'var(--amber)',
  'var(--pink)',
  'var(--green)',
  'var(--blue)',
  'var(--orange)',
  'var(--teal)',
  'var(--lime)',
  'var(--red)',
  'var(--sky)',
]

/** Small deterministic string hash (FNV-1a), for stable colour picks. */
export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Pointer position relative to the element, corrected for ancestor scale transforms.
 * Works with mouse and pointer events (bind it to `onPointerMove` and `onPointerDown`);
 * the setter lets keyboard navigation anchor the readout on a mark.
 */
export function usePointer() {
  const [pos, setPos] = useState<[number, number]>([0, 0])
  const onMove = useCallback((e: MouseEvent<Element>) => {
    const el = e.currentTarget as HTMLElement
    const r = el.getBoundingClientRect()
    const s = r.width / (el.offsetWidth || r.width) || 1
    setPos([(e.clientX - r.left) / s, (e.clientY - r.top) / s])
  }, [])
  return [pos, onMove, setPos] as const
}

/** Focus ring for a keyboard-navigable chart (HTML element). */
export const FOCUS_RING = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent/60'

export interface TechFormat {
  /** Default value format: 96K / 1.2M (or a compact currency with `currency`). */
  value: (v: number) => string
  /** Grouped integer. */
  int: (v: number) => string
  /** Share from a fraction: 0.123 → 12.3% */
  pct: (v: number, digits?: number) => string
  /** Fixed decimals. */
  fixed: (v: number, digits: number) => string
  /** Short date (UTC day number → "Nov 26"). */
  day: (utcMs: number) => string
}

/**
 * Number and date formatting for the tech charts. With no locale and no currency it reproduces
 * the original output exactly; otherwise it follows `formatter(locale, currency)`.
 */
export function techFormat(locale?: string, currency?: string): TechFormat {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  if (!locale && !currency)
    return {
      value: (v) => fmt.short(v),
      int: (v) => fmt.int(v),
      pct: (v, d = 1) => `${(v * 100).toFixed(d)}%`,
      fixed: (v, d) => v.toFixed(d),
      day: (t) => `${MON[new Date(t).getUTCMonth()]} ${new Date(t).getUTCDate()}`,
    }
  const f = formatter(locale, currency)
  const dtf = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  return {
    value: (v) => (currency ? f.currencyCompact(v) : f.compact(v)),
    int: (v) => f.number(v),
    pct: (v, d = 1) => f.percent(v, d),
    fixed: (v, d) => f.number(v, d),
    day: (t) => dtf.format(new Date(t)),
  }
}

/** Arrow-key stepping through `n` marks; returns the next index, null for Escape, undefined if unhandled. */
export function stepIndex(key: string, n: number, cur: number | null, { next = ['ArrowRight', 'ArrowDown'], prev = ['ArrowLeft', 'ArrowUp'], wrap = true } = {}): number | null | undefined {
  if (key === 'Escape') return cur == null ? undefined : null
  if (n <= 0) return undefined
  if (next.includes(key)) return cur == null ? 0 : wrap ? (cur + 1) % n : Math.min(n - 1, cur + 1)
  if (prev.includes(key)) return cur == null ? n - 1 : wrap ? (cur - 1 + n) % n : Math.max(0, cur - 1)
  if (key === 'Home') return 0
  if (key === 'End') return n - 1
  return undefined
}

/** Truncate a label to fit `px` at roughly `charW` pixels per character. */
export function fitText(s: string, px: number, charW = 6.6) {
  const n = Math.floor(px / charW)
  if (n >= s.length) return s
  if (n < 3) return ''
  return s.slice(0, n - 1) + '…'
}

/** Nice tick step for a span split into about `count` parts. */
export function niceStep(span: number, count = 5) {
  const raw = span / Math.max(1, count)
  const exp = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / exp
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * exp
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`
