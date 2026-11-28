/*
 * Science collection: shared drawing parts (axes, readout card, legend chips).
 * Axes follow journal style: hairline baseline, short outward ticks, receding
 * dashed gridlines, tabular figures.
 */
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { cn } from '@/lib/cn'
import { formatter } from '../basic/core'
import { fmtP, minus, tickLabel } from './util'

/** Default categorical palette for the collection (accent first). */
// oxlint-disable-next-line react/only-export-components -- public constant exported with its chart
export const SCI_COLORS = ['var(--accent)', 'var(--teal)', 'var(--orange)', 'var(--sky)', 'var(--pink)', 'var(--lime)']

type Scale = (v: number) => number

export function AxisX({
  ticks,
  scale,
  y,
  x0,
  x1,
  format,
  title,
  grid,
  tickSize = 4,
  baseline = true,
}: {
  ticks: number[]
  scale: Scale
  y: number
  x0: number
  x1: number
  format?: (v: number) => string
  title?: ReactNode
  /** Draw gridlines from grid[0] to grid[1] (y px). */
  grid?: [number, number]
  tickSize?: number
  baseline?: boolean
}) {
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : undefined
  const f = format ?? ((v: number) => minus(tickLabel(v, step)))
  return (
    <g>
      {grid &&
        ticks.map((t) => (
          <line key={`g${t}`} x1={scale(t)} x2={scale(t)} y1={grid[0]} y2={grid[1]} stroke="var(--border)" strokeDasharray="2 4" />
        ))}
      {baseline && <line x1={x0} x2={x1} y1={y + 0.5} y2={y + 0.5} stroke="var(--border-strong)" />}
      {ticks.map((t) => (
        <g key={t} transform={`translate(${scale(t)},${y})`}>
          <line y1={0} y2={tickSize} stroke="var(--fg-4)" />
          <text y={tickSize + 12} textAnchor="middle" className="num fill-fg-3 text-[11px]">
            {f(t)}
          </text>
        </g>
      ))}
      {title && (
        <text x={x1} y={y + tickSize + 30} textAnchor="end" className="fill-fg-3 text-[11px] font-medium">
          {title}
        </text>
      )}
    </g>
  )
}

export function AxisY({
  ticks,
  scale,
  x,
  y0,
  y1,
  format,
  title,
  grid,
  tickSize = 4,
  baseline = true,
}: {
  ticks: number[]
  scale: Scale
  x: number
  y0: number
  y1: number
  format?: (v: number) => string
  /** Drawn horizontally above the axis, journal-figure style. */
  title?: ReactNode
  grid?: [number, number]
  tickSize?: number
  baseline?: boolean
}) {
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : undefined
  const f = format ?? ((v: number) => minus(tickLabel(v, step)))
  return (
    <g>
      {grid &&
        ticks.map((t) => (
          <line key={`g${t}`} x1={grid[0]} x2={grid[1]} y1={scale(t)} y2={scale(t)} stroke="var(--border)" strokeDasharray="2 4" />
        ))}
      {baseline && <line x1={x - 0.5} x2={x - 0.5} y1={y0} y2={y1} stroke="var(--border-strong)" />}
      {ticks.map((t) => (
        <g key={t} transform={`translate(${x},${scale(t)})`}>
          <line x1={-tickSize} x2={0} stroke="var(--fg-4)" />
          <text x={-tickSize - 5} y={3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
            {f(t)}
          </text>
        </g>
      ))}
      {title && (
        <text x={x - tickSize - 5} y={Math.min(y0, y1) - 12} textAnchor="start" className="fill-fg-3 text-[11px] font-medium">
          {title}
        </text>
      )}
    </g>
  )
}

export interface TipRow {
  label: ReactNode
  value: ReactNode
  color?: string
  /** Dimmer second value, e.g. a CI. */
  sub?: ReactNode
}

/** Rich hover readout. Anchored at (x, y) inside a relative container of width W. */
export function SciTip({
  x,
  y,
  W,
  title,
  subtitle,
  rows,
  foot,
  width = 196,
  anchor = 'middle',
  side,
}: {
  x: number
  y: number
  W: number
  title: ReactNode
  subtitle?: ReactNode
  rows: TipRow[]
  foot?: ReactNode
  width?: number
  /** Vertical anchoring relative to y. */
  anchor?: 'top' | 'middle' | 'bottom'
  /** Force the card to the right or left of x (default: right unless it would overflow W). */
  side?: 'left' | 'right'
}) {
  const flip = side ? side === 'left' : x + width + 18 > W
  return (
    <div
      className="pointer-events-none absolute z-30 rounded-xl border border-border bg-surface/95 px-3 py-2.5 shadow-pop backdrop-blur-sm"
      style={{
        left: x,
        top: y,
        width,
        transform: `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, ${anchor === 'middle' ? '-50%' : anchor === 'bottom' ? '-100%' : '0'})`,
      }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <div className="truncate text-[12px] font-semibold text-fg">{title}</div>
        {subtitle && <div className="num shrink-0 text-[11px] text-fg-3">{subtitle}</div>}
      </div>
      <div className="mt-1.5 flex flex-col gap-[5px] border-t border-border pt-1.5">
        {rows.map((r, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3 text-[12px]">
            <span className="flex min-w-0 items-center gap-1.5 text-fg-3">
              {r.color && <span className="size-2 shrink-0 translate-y-[-0.5px] rounded-[2px]" style={{ background: r.color }} />}
              <span className="truncate">{r.label}</span>
            </span>
            <span className="num shrink-0 text-right font-medium text-fg">
              {r.value}
              {r.sub && <span className="ml-1 font-normal text-fg-3">{r.sub}</span>}
            </span>
          </div>
        ))}
      </div>
      {foot && <div className="mt-1.5 border-t border-border pt-1.5 text-[11px] leading-snug text-fg-3">{foot}</div>}
    </div>
  )
}

/** Italic statistic symbol, typeset like a journal (r, p, n, R²). */
export const Sym = ({ children }: { children: ReactNode }) => <i className="font-serif text-[1.04em] italic">{children}</i>

/** Small key used in legends: swatch, line or dashed line. */
export function KeyMark({ color, kind = 'box', className }: { color: string; kind?: 'box' | 'line' | 'dash' | 'dot' | 'band'; className?: string }) {
  if (kind === 'line') return <span className={cn('inline-block h-[2px] w-3.5 rounded-full', className)} style={{ background: color }} />
  if (kind === 'dash') return <span className={cn('inline-block w-3.5 border-t-[1.5px] border-dashed', className)} style={{ borderColor: color }} />
  if (kind === 'dot') return <span className={cn('inline-block size-2 rounded-full', className)} style={{ background: color }} />
  if (kind === 'band')
    return <span className={cn('inline-block h-2.5 w-3.5 rounded-[3px]', className)} style={{ background: `color-mix(in oklab, ${color} 22%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 45%, transparent)` }} />
  return <span className={cn('inline-block size-2 rounded-[2px]', className)} style={{ background: color }} />
}

/** A text chip drawn in SVG (surface pill with hairline border). Width is estimated from length. */
export function SvgChip({
  x,
  y,
  text,
  color = 'var(--fg-2)',
  anchor = 'middle',
  strong,
  solid,
}: {
  x: number
  y: number
  text: string
  color?: string
  anchor?: 'start' | 'middle' | 'end'
  strong?: boolean
  /** Filled with the colour, text on surface. */
  solid?: boolean
}) {
  const w = text.length * 5.9 + 12
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x
  return (
    <g pointerEvents="none">
      <rect
        x={x0}
        y={y - 9}
        width={w}
        height={18}
        rx={5}
        fill={solid ? color : 'var(--surface)'}
        stroke={solid ? 'none' : `color-mix(in oklab, ${color} 40%, var(--border))`}
      />
      <text
        x={x0 + w / 2}
        y={y + 3.6}
        textAnchor="middle"
        className={cn('num text-[10.5px]', strong ? 'font-semibold' : 'font-medium')}
        fill={solid ? 'var(--surface)' : color}
      >
        {text}
      </text>
    </g>
  )
}

/* ------------------------------------------------------------------ */
/*  Locale                                                            */
/* ------------------------------------------------------------------ */

/** Locale used when a chart is given none. */
export const DEFAULT_LOCALE = 'en-US'

export interface SciFormat {
  /** Fixed decimals, Unicode minus: −1.25 */
  fixed: (v: number, digits: number) => string
  /** Tick label with the tick step's precision (see `tickLabel`). */
  tick: (v: number, step?: number) => string
  /** Shortest exact form of a (nice) tick value, Unicode minus. */
  str: (v: number) => string
  /** Grouped integer: 3,200 */
  int: (v: number) => string
  /** 0.123 → 12.3% */
  pct: (v: number, digits?: number) => string
}

const sciCache = new Map<string, SciFormat>()

/**
 * Number formatting for the science charts. Without a locale it reproduces the
 * collection's original output exactly (toFixed / String with a Unicode minus);
 * with one, decimals and grouping follow `Intl.NumberFormat`. Tick labels never group digits.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function sciFormat(locale?: string): SciFormat {
  const key = locale ?? ''
  const hit = sciCache.get(key)
  if (hit) return hit
  const f = formatter(locale ?? DEFAULT_LOCALE)
  let out: SciFormat
  if (!locale) {
    out = {
      fixed: (v, d) => minus(v.toFixed(d)),
      tick: (v, step) => minus(tickLabel(v, step)),
      str: (v) => minus(String(v)),
      int: (v) => f.number(v),
      pct: (v, d = 1) => `${(v * 100).toFixed(d)}%`,
    }
  } else {
    const nfs = new Map<number, Intl.NumberFormat>()
    const nf = (d: number) => {
      let x = nfs.get(d)
      if (!x) nfs.set(d, (x = new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false })))
      return x
    }
    const free = new Intl.NumberFormat(locale, { maximumFractionDigits: 12, useGrouping: false })
    const fixed = (v: number, d: number) => minus(nf(d).format(v))
    out = {
      fixed,
      tick: (v, step) => {
        const d = step ? Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) : 2
        return fixed(Object.is(v, -0) ? 0 : v, Math.min(d, 4)).replace(/^−0$/, '0')
      },
      str: (v) => minus(free.format(v)),
      int: (v) => f.number(v),
      pct: (v, d = 1) => f.percent(v, d),
    }
  }
  sciCache.set(key, out)
  return out
}

/** APA-style p-value ("= 0.032", "< 0.001") in the chart's locale. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function pValue(p: number, nf: SciFormat, locale?: string) {
  if (!locale) return fmtP(p)
  if (p < 0.001) return '< ' + nf.fixed(0.001, 3)
  return '= ' + nf.fixed(p, p < 0.1 ? 3 : 2)
}

/* ------------------------------------------------------------------ */
/*  Pointer (mouse, touch, pen) and keyboard                          */
/* ------------------------------------------------------------------ */

/** Focus ring for a keyboard-navigable chart (HTML element). */
export const FOCUS_RING = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent/60'

/**
 * Pointer handlers for a plot (mouse, touch and pen). `onPoint` gets the position
 * inside the element in unscaled pixels. Mouse clears on leave; a tap shows the
 * readout and keeps it until the next tap; a drag scrubs. `touch-action: pan-y`
 * keeps vertical page scrolling.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function usePlotPointer<T extends Element = SVGSVGElement>(onPoint: (x: number, y: number, e: PointerEvent<T>) => void, onClear: () => void) {
  const locate = (e: PointerEvent<T>) => {
    const el = e.currentTarget as unknown as Element
    const r = el.getBoundingClientRect()
    const w = (el as HTMLElement).offsetWidth || (el as SVGSVGElement).width?.baseVal?.value || r.width
    const h = (el as HTMLElement).offsetHeight || (el as SVGSVGElement).height?.baseVal?.value || r.height
    const sx = w ? r.width / w : 1
    const sy = h ? r.height / h : 1
    onPoint((e.clientX - r.left) / (sx || 1), (e.clientY - r.top) / (sy || 1), e)
  }
  return {
    onPointerDown: (e: PointerEvent<T>) => locate(e),
    onPointerMove: (e: PointerEvent<T>) => {
      if (e.pointerType === 'mouse' || e.buttons > 0 || e.pressure > 0) locate(e)
    },
    onPointerLeave: (e: PointerEvent<T>) => {
      if (e.pointerType === 'mouse') onClear()
    },
    onPointerCancel: () => onClear(),
    style: { touchAction: 'pan-y' } as const,
  }
}

/**
 * Arrow-key stepping through `n` marks. Returns the next index, `null` for Escape,
 * or `undefined` when the key isn't handled (the caller then lets it through).
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function stepKey(
  e: KeyboardEvent,
  n: number,
  cur: number | null,
  { next = ['ArrowRight', 'ArrowDown'], prev = ['ArrowLeft', 'ArrowUp'], wrap = false }: { next?: string[]; prev?: string[]; wrap?: boolean } = {},
): number | null | undefined {
  if (e.key === 'Escape') return cur == null ? undefined : null
  if (n <= 0) return undefined
  if (next.includes(e.key)) return cur == null ? 0 : wrap ? (cur + 1) % n : Math.min(n - 1, cur + 1)
  if (prev.includes(e.key)) return cur == null ? n - 1 : wrap ? (cur - 1 + n) % n : Math.max(0, cur - 1)
  if (e.key === 'Home') return 0
  if (e.key === 'End') return n - 1
  return undefined
}

/* ------------------------------------------------------------------ */
/*  Export mirror                                                     */
/* ------------------------------------------------------------------ */

type MirrorItem =
  | { k: 'rect'; x: number; y: number; w: number; h: number; rx: number; fill: string; stroke?: string; sw?: number; op: number; grad?: { x2: number; y1: number; y2: number; x1: number; stops: [string, string][] } }
  | { k: 'text'; x: number; y: number; text: string; fill: string; size: string; weight: string; family: string; style: string; ls: string; num: string; op: number }

const transparent = (c: string) => !c || c === 'transparent' || /rgba?\([^)]*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c)

/** Split a CSS argument list on top-level commas. */
function splitTop(s: string) {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

function parseGradient(bg: string) {
  const m = bg.match(/^linear-gradient\((.*)\)$/)
  if (!m) return null
  const parts = splitTop(m[1])
  let dir = 'to bottom'
  if (/^(to |-?[\d.]+deg)/.test(parts[0])) dir = parts.shift()!
  const ang = dir.endsWith('deg') ? parseFloat(dir) : ({ 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 } as Record<string, number>)[dir] ?? 180
  const rad = (ang * Math.PI) / 180
  const dx = Math.sin(rad) / 2
  const dy = -Math.cos(rad) / 2
  const stops = parts.map((p, i): [string, string] => {
    const pm = p.match(/^(.*\))\s+([\d.]+%)$/) ?? p.match(/^(\S+)\s+([\d.]+%)$/)
    return pm ? [pm[1], pm[2]] : [p, `${(i / Math.max(1, parts.length - 1)) * 100}%`]
  })
  return { x1: 0.5 - dx, y1: 0.5 - dy, x2: 0.5 + dx, y2: 0.5 + dy, stops }
}

function collect(target: HTMLElement, origin: DOMRect, scale: number): MirrorItem[] {
  const items: MirrorItem[] = []
  const rel = (r: DOMRect) => ({ x: (r.left - origin.left) / scale, y: (r.top - origin.top) / scale, w: r.width / scale, h: r.height / scale })
  const visit = (el: Element, op: number) => {
    if (el instanceof SVGElement || el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.getAttribute('data-export') === 'skip') return
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.classList.contains('sr-only')) return
    const o = op * (parseFloat(cs.opacity) || 0)
    if (o <= 0.01) return
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) {
      const g = cs.backgroundImage.startsWith('linear-gradient') ? parseGradient(cs.backgroundImage) : null
      const bw = parseFloat(cs.borderTopWidth) || 0
      const hasBorder = bw > 0 && cs.borderTopStyle !== 'none' && !transparent(cs.borderTopColor)
      const hasBg = !transparent(cs.backgroundColor)
      const dashed = cs.borderTopStyle === 'dashed' && bw > 0 && !hasBg
      if (g || hasBg || (hasBorder && !dashed)) {
        const b = rel(r)
        items.push({
          k: 'rect',
          ...b,
          rx: Math.min(parseFloat(cs.borderTopLeftRadius) || 0, b.w / 2, b.h / 2),
          fill: g ? '' : hasBg ? cs.backgroundColor : 'none',
          stroke: hasBorder ? cs.borderTopColor : undefined,
          sw: hasBorder ? bw : undefined,
          op: o,
          grad: g ?? undefined,
        })
      } else if (dashed) {
        const b = rel(r)
        items.push({ k: 'rect', x: b.x, y: b.y, w: b.w, h: bw, rx: 0, fill: cs.borderTopColor, op: o })
      }
    }
    for (const n of el.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) {
        const raw = (n.textContent ?? '').replace(/\s+/g, ' ')
        if (!raw.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(n)
        const rr = range.getBoundingClientRect()
        if (!rr.width) continue
        const b = rel(rr)
        const text = cs.textTransform === 'uppercase' ? raw.toUpperCase() : raw
        items.push({
          k: 'text',
          x: b.x,
          y: b.y + b.h / 2,
          text: text.trim(),
          fill: cs.color,
          size: cs.fontSize,
          weight: cs.fontWeight,
          family: cs.fontFamily,
          style: cs.fontStyle,
          ls: cs.letterSpacing,
          num: cs.fontVariantNumeric,
          op: o,
        })
        // leading space shifts the visible start
        if (text.startsWith(' ')) {
          const t = items[items.length - 1] as Extract<MirrorItem, { k: 'text' }>
          const sp = document.createRange()
          sp.setStart(n, 0)
          sp.setEnd(n, 1)
          t.x += sp.getBoundingClientRect().width / scale
        }
      } else if (n.nodeType === Node.ELEMENT_NODE) visit(n as Element, o)
    }
  }
  visit(target, 1)
  return items
}

/**
 * An invisible SVG copy of an HTML panel (legend, stats box, colour bar). Chart export
 * composites only SVG and canvas layers, so this keeps HTML labels in exported images.
 * It is `visibility: hidden` on screen; exported files carry no stylesheet, so it shows there.
 * Render it inside the chart root; `target` is the HTML element to copy.
 */
export function ExportMirror({ target }: { target: RefObject<HTMLElement | null> }) {
  const svg = useRef<SVGSVGElement>(null)
  const uid = useId().replace(/:/g, '')
  const [state, setState] = useState<{ box: { x: number; y: number; w: number; h: number }; items: MirrorItem[] } | null>(null)
  useLayoutEffect(() => {
    const el = target.current
    const me = svg.current
    if (!el || !me) return
    let raf = 0
    const run = () => {
      raf = 0
      const host = me.parentElement as HTMLElement | null
      if (!host || !el.isConnected) return
      const hr = host.getBoundingClientRect()
      const scale = host.offsetWidth ? hr.width / host.offsetWidth : 1
      const tr = el.getBoundingClientRect()
      const box = { x: (tr.left - hr.left) / scale, y: (tr.top - hr.top) / scale, w: tr.width / scale, h: tr.height / scale }
      const items = collect(el, tr, scale || 1)
      setState((prev) => {
        const next = { box, items }
        return prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next
      })
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run)
    }
    run()
    const mo = new MutationObserver(schedule)
    mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true })
    const ro = new ResizeObserver(schedule)
    ro.observe(el)
    if (me.parentElement) ro.observe(me.parentElement)
    return () => {
      mo.disconnect()
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [target])
  const box = state?.box
  return (
    <svg
      ref={svg}
      aria-hidden
      data-export-mirror=""
      className="pointer-events-none invisible absolute overflow-visible"
      style={{ left: box?.x ?? 0, top: box?.y ?? 0 }}
      width={box?.w ?? 0}
      height={box?.h ?? 0}
      viewBox={box ? `0 0 ${box.w} ${box.h}` : undefined}
    >
      {state?.items.map((it, i) =>
        it.k === 'rect' ? (
          <g key={i}>
            {it.grad && (
              <defs>
                <linearGradient id={`${uid}-${i}`} x1={it.grad.x1} y1={it.grad.y1} x2={it.grad.x2} y2={it.grad.y2}>
                  {it.grad.stops.map(([c, o], j) => (
                    <stop key={j} offset={o} stopColor={c} />
                  ))}
                </linearGradient>
              </defs>
            )}
            <rect x={it.x} y={it.y} width={it.w} height={it.h} rx={it.rx} fill={it.grad ? `url(#${uid}-${i})` : it.fill} stroke={it.stroke} strokeWidth={it.sw} opacity={it.op} />
          </g>
        ) : (
          <text
            key={i}
            x={it.x}
            y={it.y}
            dominantBaseline="central"
            fill={it.fill}
            opacity={it.op}
            style={{ fontSize: it.size, fontWeight: it.weight, fontFamily: it.family, fontStyle: it.style, letterSpacing: it.ls === 'normal' ? undefined : it.ls, fontVariantNumeric: it.num === 'normal' ? undefined : it.num, whiteSpace: 'pre' }}
          >
            {it.text}
          </text>
        ),
      )}
    </svg>
  )
}

/** Visible keyboard-focus outline for an SVG mark. */
export function FocusRect({ x, y, width, height, rx = 4 }: { x: number; y: number; width: number; height: number; rx?: number }) {
  return <rect x={x} y={y} width={width} height={height} rx={rx} fill="none" stroke="var(--accent)" strokeOpacity={0.7} strokeWidth={2} pointerEvents="none" />
}
