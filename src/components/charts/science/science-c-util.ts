/*
 * Private helpers for the genomics charts (VolcanoPlot, ManhattanPlot, ClusteredHeatmap):
 * a screen-space grid index for nearest-point hover, a greedy label placer with leader
 * lines, scientific p-value formatting and the red ↔ surface ↔ blue diverging ramp.
 * Not re-exported from the collection index.
 */
import type { SciFormat } from './parts'
import { clamp, parseColor, readToken } from './util'

/* ------------------------------------------------------------------ */
/*  Grid index (CSR buckets) for nearest-point queries in pixels       */
/* ------------------------------------------------------------------ */

export interface GridIndex {
  /** Index of the nearest point within `maxR` px, or -1. `accept` filters candidates. */
  nearest: (x: number, y: number, maxR: number, accept?: (i: number) => boolean) => number
  /** Number of points inside a rectangle (for label placement). */
  count: (x0: number, y0: number, x1: number, y1: number) => number
}

export function gridIndex(xs: ArrayLike<number>, ys: ArrayLike<number>, width: number, height: number, cell = 12): GridIndex {
  const cols = Math.max(1, Math.ceil(width / cell) + 1)
  const rows = Math.max(1, Math.ceil(height / cell) + 1)
  const n = xs.length
  const cellOf = new Int32Array(n)
  const start = new Int32Array(cols * rows + 1)
  for (let i = 0; i < n; i++) {
    const c = clamp(Math.floor(xs[i] / cell), 0, cols - 1)
    const r = clamp(Math.floor(ys[i] / cell), 0, rows - 1)
    const k = Number.isFinite(c + r) ? r * cols + c : 0
    cellOf[i] = k
    start[k + 1]++
  }
  for (let k = 0; k < cols * rows; k++) start[k + 1] += start[k]
  const fill = start.slice(0, cols * rows)
  const items = new Int32Array(n)
  for (let i = 0; i < n; i++) items[fill[cellOf[i]]++] = i
  return {
    nearest(x, y, maxR, accept) {
      const c0 = Math.floor((x - maxR) / cell)
      const c1 = Math.floor((x + maxR) / cell)
      const r0 = Math.floor((y - maxR) / cell)
      const r1 = Math.floor((y + maxR) / cell)
      let best = -1
      let bd = maxR * maxR
      for (let r = Math.max(0, r0); r <= Math.min(rows - 1, r1); r++)
        for (let c = Math.max(0, c0); c <= Math.min(cols - 1, c1); c++) {
          const k = r * cols + c
          for (let j = start[k]; j < start[k + 1]; j++) {
            const i = items[j]
            const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2
            if (d <= bd && (!accept || accept(i))) {
              bd = d
              best = i
            }
          }
        }
      return best
    },
    count(x0, y0, x1, y1) {
      let s = 0
      for (let r = Math.max(0, Math.floor(y0 / cell)); r <= Math.min(rows - 1, Math.floor(y1 / cell)); r++)
        for (let c = Math.max(0, Math.floor(x0 / cell)); c <= Math.min(cols - 1, Math.floor(x1 / cell)); c++) {
          const k = r * cols + c
          for (let j = start[k]; j < start[k + 1]; j++) {
            const i = items[j]
            if (xs[i] >= x0 && xs[i] <= x1 && ys[i] >= y0 && ys[i] <= y1) s++
          }
        }
      return s
    },
  }
}

/* ------------------------------------------------------------------ */
/*  Label placement with leader lines                                  */
/* ------------------------------------------------------------------ */

export interface LabelRequest {
  /** Anchor point (px). */
  x: number
  y: number
  w: number
  h: number
  /** Preferred horizontal side: labels drift away from the centre of the plot. */
  side?: 1 | -1
}

export interface PlacedLabel {
  /** Index into the request list. */
  i: number
  /** Box top-left. */
  x: number
  y: number
  w: number
  h: number
  /** Leader line from the anchor to the box, when the box sits away from it. */
  leader: [number, number, number, number] | null
}

type Box = { x0: number; y0: number; x1: number; y1: number }
const hit = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

/**
 * Greedy placer: in priority order, tries a ring of candidate boxes around each anchor
 * (8 directions × growing radius) and keeps the cheapest that stays in bounds and clears
 * every placed label, every other anchor and the `avoid` boxes. Cost = distance plus a
 * crowding penalty from `density(box)` (points under the box). Labels that fit nowhere
 * are dropped rather than overlapped.
 */
export function placeLabels(
  reqs: LabelRequest[],
  bounds: Box,
  {
    density,
    avoid = [],
    radii = [6, 14, 24, 36, 52, 72],
    pad = 2,
    upFirst = false,
  }: { density?: (b: Box) => number; avoid?: Box[]; radii?: number[]; pad?: number; /** Try straight above the anchor first. */ upFirst?: boolean } = {},
): PlacedLabel[] {
  const placed: Box[] = [...avoid]
  const anchors: Box[] = reqs.map((r) => ({ x0: r.x - 4, y0: r.y - 4, x1: r.x + 4, y1: r.y + 4 }))
  const out: PlacedLabel[] = []
  reqs.forEach((r, i) => {
    const side = r.side ?? 1
    // directions, preferred first: up-out, out, up, down-out, up-in, in, down, down-in
    const dirs: [number, number, number][] = [
      [side, -1, upFirst ? 3 : 0],
      [side, 0, upFirst ? 6 : 2],
      [0, -1, upFirst ? 0 : 3],
      [side, 1, 6],
      [-side, -1, 8],
      [-side, 0, 10],
      [0, 1, 10],
      [-side, 1, 14],
    ]
    let best: { b: Box; cost: number; rad: number } | null = null
    for (const rad of radii)
      for (const [dx, dy, pen] of dirs) {
        const ox = dx * (rad * (dy ? 0.75 : 1))
        const oy = dy * (rad * (dx ? 0.75 : 1))
        const cx = r.x + ox + (dx * r.w) / 2
        const cy = r.y + oy + (dy * r.h) / 2
        const b = { x0: cx - r.w / 2, y0: cy - r.h / 2, x1: cx + r.w / 2, y1: cy + r.h / 2 }
        if (b.x0 < bounds.x0 || b.x1 > bounds.x1 || b.y0 < bounds.y0 || b.y1 > bounds.y1) continue
        const bp = { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad }
        if (placed.some((p) => hit(p, bp))) continue
        if (anchors.some((a, j) => j !== i && hit(a, b))) continue
        const cost = rad + pen + (density ? density(b) * 3 : 0)
        if (!best || cost < best.cost) best = { b, cost, rad }
      }
    if (!best) return
    placed.push(best.b)
    const { b } = best
    // nearest point on the box to the anchor
    const nx = clamp(r.x, b.x0, b.x1)
    const ny = clamp(r.y, b.y0, b.y1)
    const dist = Math.hypot(nx - r.x, ny - r.y)
    let leader: PlacedLabel['leader'] = null
    if (dist > 7) {
      const k = 3.5 / dist
      leader = [r.x + (nx - r.x) * k, r.y + (ny - r.y) * k, nx, ny]
    }
    out.push({ i, x: b.x0, y: b.y0, w: r.w, h: r.h, leader })
  })
  return out
}

/** Rough text width for 11px labels (italic gene symbols run a touch narrower). */
export const labelW = (s: string, px = 11, weight = 500) => s.length * px * (weight >= 600 ? 0.6 : 0.565) + 2

/* ------------------------------------------------------------------ */
/*  p-values                                                           */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }
const sup = (n: number) => String(n).replace(/./g, (c) => SUP[c] ?? c)

/** "0.032", "4.1 × 10⁻⁶", "< 10⁻³⁰⁰" — p-values the way genomics papers print them. */
export function sciP(p: number, nf: SciFormat) {
  if (!(p > 0)) return p === 0 ? '< 10⁻³⁰⁰' : '–'
  if (p >= 0.001) return nf.fixed(p, p >= 0.1 ? 2 : 3)
  const e = Math.floor(Math.log10(p))
  let m = p / 10 ** e
  let ee = e
  if (+m.toFixed(1) >= 10) {
    m /= 10
    ee += 1
  }
  return `${nf.fixed(m, 1)} × 10${sup(ee)}`
}

/** Minus log10 with a floor so p = 0 stays finite. */
export const mlog10 = (p: number) => -Math.log10(Math.max(p, 1e-300))

/* ------------------------------------------------------------------ */
/*  Diverging ramp: blue ↔ surface ↔ red                               */
/* ------------------------------------------------------------------ */

/** CSS colour for t ∈ [−1, 1] (negative blue, positive red, 0 the surface). */
export function divergingCss(t: number) {
  const a = Math.round(Math.pow(clamp(Math.abs(t), 0, 1), 0.85) * 100)
  if (a <= 0) return 'var(--surface-3)'
  return `color-mix(in oklab, var(${t < 0 ? '--blue' : '--red'}) ${a}%, var(--surface-3))`
}

/** CSS gradient of the diverging ramp, for colour bars. */
export function divergingGradient(dir = 'to top') {
  const n = 10
  return `linear-gradient(${dir}, ${Array.from({ length: n + 1 }, (_, i) => `${divergingCss(-1 + (2 * i) / n)} ${((i / n) * 100).toFixed(1)}%`).join(', ')})`
}

type RGB = [number, number, number]

/** Resolves the ramp to RGB from live tokens (for canvas). Mixed in linear sRGB: close to oklab for a tint ramp. */
export function divergingRgb(el: Element) {
  const lo = readToken(el, '--blue')
  const hi = readToken(el, '--red')
  const mid = readToken(el, '--surface-3')
  return (t: number): RGB => {
    const a = Math.pow(clamp(Math.abs(t), 0, 1), 0.85)
    const c = t < 0 ? lo : hi
    return [mid[0] + (c[0] - mid[0]) * a, mid[1] + (c[1] - mid[1]) * a, mid[2] + (c[2] - mid[2]) * a]
  }
}

/** A resolved token as an `rgba()` string with alpha, for canvas fills. */
export function tokenRgba(el: Element, name: string, alpha = 1) {
  const v = getComputedStyle(el).getPropertyValue(name).trim()
  const [r, g, b] = v ? parseColor(v) : readToken(el, name)
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`
}

/**
 * Any CSS colour (tokens, color-mix) resolved by the browser to a string canvas accepts.
 * Uses a throwaway probe inside `el` so custom properties resolve in the chart's theme scope.
 */
export function cssColor(el: Element, css: string) {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  el.appendChild(probe)
  const c = getComputedStyle(probe).color
  probe.remove()
  return c || 'gray'
}

/** A device-pixel-ratio canvas context sized to w × h CSS pixels, cleared. */
export function prepCanvas(cv: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  cv.width = Math.max(1, Math.round(w * dpr))
  cv.height = Math.max(1, Math.round(h * dpr))
  const ctx = cv.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return ctx
}
