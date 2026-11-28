/**
 * Pointer (mouse, touch, pen) and keyboard plumbing shared by the BI, finance and
 * kit charts whose marks own their hover state.
 *
 *   const nav = useChartNav({ count: data.length, onMove: (p) => setHover(p ? p.i : null), onClear: () => setHover(null) })
 *   <div {...nav.root}>                         // focusable plot; arrows, Home/End, Esc
 *     <rect {...markHover(setHover, i)} />      // hover + tap on one mark
 *     {nav.pos && <rect {...ringRect(x, y, w, h)} />}  // explicit SVG focus ring on the keyed mark
 *
 * Touch: a tap shows the readout and it stays until the next tap elsewhere (a tap on
 * the chart background, or focus leaving the chart); a horizontal drag scrubs across
 * marks; vertical drags still scroll the page (`touch-action: pan-y`).
 */
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'

export interface NavPos {
  /** Primary index (period, row, bar). */
  i: number
  /** Secondary index (series, column); 0 when there is no cross axis. */
  j: number
}

type AnyPointer = PointerEvent<Element>

/**
 * Handlers for one mark: pointer enter and tap set it, a mouse leaving clears it.
 * Touch and pen keep the readout after lifting (pointerleave is ignored for them).
 */
export function markHover<T>(set: (v: T | null) => void, value: T, { leave = true }: { leave?: boolean } = {}) {
  return {
    onPointerEnter: () => set(value),
    onPointerDown: () => set(value),
    onPointerLeave: leave
      ? (e: AnyPointer) => {
          if (e.pointerType === 'mouse') set(null)
        }
      : undefined,
  }
}

/**
 * Keyboard navigation and touch persistence for a chart root.
 * - `axis: 'x'`: ←/→ step `i`, ↑/↓ step `j` (if `cross` > 0).
 * - `axis: 'y'`: ↑/↓ step `i`, ←/→ step `j` (rows × columns grids).
 * Home/End jump to the ends of `i`; Escape clears; blur clears.
 * `start` gives the position the first arrow press continues from (e.g. the hovered mark).
 */
export function useChartNav({
  count,
  cross = 0,
  axis = 'x',
  onMove,
  onClear,
  start,
  crossDown = false,
}: {
  count: number
  cross?: number
  axis?: 'x' | 'y'
  /** With `axis: 'x'`, ↓ (not ↑) steps `j` forward, for stacks drawn top to bottom. */
  crossDown?: boolean
  onMove: (p: NavPos) => void
  onClear: () => void
  start?: NavPos | null
}) {
  const [pos, setPos] = useState<NavPos | null>(null)
  const touch = useRef(false)

  const move = (p: NavPos) => {
    setPos(p)
    onMove(p)
  }

  const root = {
    tabIndex: 0,
    style: { touchAction: 'pan-y' } as CSSProperties,
    onKeyDown: (e: KeyboardEvent<Element>) => {
      if (count <= 0) return
      const fwd = axis === 'x' ? 'ArrowRight' : 'ArrowDown'
      const back = axis === 'x' ? 'ArrowLeft' : 'ArrowUp'
      const cFwd = axis === 'x' ? (crossDown ? 'ArrowDown' : 'ArrowUp') : 'ArrowRight'
      const cBack = axis === 'x' ? (crossDown ? 'ArrowUp' : 'ArrowDown') : 'ArrowLeft'
      const cur = pos ?? (start && start.i < count ? start : null)
      const j0 = Math.min(cur?.j ?? 0, Math.max(0, cross - 1))
      let next: NavPos | null | undefined
      if (e.key === fwd) next = cur ? { i: Math.min(count - 1, cur.i + (pos ? 1 : 0)), j: j0 } : { i: 0, j: 0 }
      else if (e.key === back) next = cur ? { i: Math.max(0, cur.i - (pos ? 1 : 0)), j: j0 } : { i: count - 1, j: 0 }
      else if (e.key === 'Home') next = { i: 0, j: j0 }
      else if (e.key === 'End') next = { i: count - 1, j: j0 }
      else if (cross > 1 && e.key === cFwd) next = cur ? { i: cur.i, j: Math.min(cross - 1, j0 + 1) } : { i: 0, j: 0 }
      else if (cross > 1 && e.key === cBack) next = cur ? { i: cur.i, j: Math.max(0, j0 - 1) } : { i: 0, j: 0 }
      else if (e.key === 'Escape') next = null
      if (next === undefined) return
      e.preventDefault()
      if (next) move(next)
      else {
        setPos(null)
        onClear()
      }
    },
    onBlur: (e: { currentTarget: Element; relatedTarget: EventTarget | null }) => {
      // Focus moving to a child of the chart (a focusable mark) is not leaving it.
      if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
      setPos(null)
      onClear()
    },
    onPointerDownCapture: (e: AnyPointer) => {
      setPos(null)
      touch.current = e.pointerType !== 'mouse'
      if (!touch.current) return
      // A tap on the background clears; a tap on a mark re-sets it in its own handler.
      onClear()
      // Touch captures the pointer to the first target; release it so a drag scrubs
      // across marks (their pointerenter fires as the finger moves over them).
      const t = e.target as Element
      if (t.hasPointerCapture?.(e.pointerId)) t.releasePointerCapture(e.pointerId)
    },
    onPointerMove: (e: AnyPointer) => {
      if (pos && e.pointerType === 'mouse') setPos(null)
    },
  }
  const safe = pos && pos.i < count ? pos : null
  return { pos: safe, root, isTouch: touch }
}

/** Release implicit touch capture so a drag scrubs over sibling marks. */
export function releaseTouch(e: AnyPointer) {
  if (e.pointerType === 'mouse') return
  const t = e.target as Element
  if (t.hasPointerCapture?.(e.pointerId)) t.releasePointerCapture(e.pointerId)
}

/**
 * Explicit SVG focus ring (SVG marks do not draw CSS outlines reliably).
 *   {nav.pos && <rect {...ringRect(x, y, w, h)} />}
 */
export function ringRect(x: number, y: number, width: number, height: number, { rx = 4, pad = 2 }: { rx?: number; pad?: number } = {}) {
  return {
    x: x - pad,
    y: y - pad,
    width: Math.max(0, width + pad * 2),
    height: Math.max(0, height + pad * 2),
    rx,
    fill: 'none',
    stroke: 'var(--accent)',
    strokeWidth: 2,
    pointerEvents: 'none' as const,
    'data-focus-ring': '',
  }
}

/** Focus ring for a circular mark: `<circle {...ringCircle(cx, cy, r)} />`. */
export function ringCircle(cx: number, cy: number, r: number) {
  return { cx, cy, r: r + 3, fill: 'none', stroke: 'var(--accent)', strokeWidth: 2, pointerEvents: 'none' as const, 'data-focus-ring': '' }
}

/** Root-level focus style for charts not inside `.klar` (which already draws one). */
export const FOCUS_ROOT = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
