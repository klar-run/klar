import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { placeClear, textW, type ReadoutAvoid } from './util'

export interface ReadoutRow {
  label: ReactNode
  value: ReactNode
  /** Swatch colour; `line` draws a short stroke instead of a dot. */
  color?: string
  line?: boolean
  muted?: boolean
}

/**
 * Hover card shared by the BI charts: a small eyebrow, an optional headline
 * figure, rows of label/value pairs and an optional footnote. Positioned in
 * the chart's own pixel space and flipped to stay inside `containerWidth`.
 */
export function Readout({
  x,
  y,
  containerWidth,
  containerHeight,
  eyebrow,
  title,
  headline,
  rows = [],
  foot,
  place = 'side',
  align = 'auto',
  width = 196,
  avoid,
}: {
  x: number
  y: number
  containerWidth: number
  containerHeight?: number
  eyebrow?: ReactNode
  title?: ReactNode
  headline?: ReactNode
  rows?: ReadoutRow[]
  foot?: ReactNode
  /** `side` sits right of the point (flips left near the edge); `above` sits over it. */
  place?: 'side' | 'above' | 'below'
  /** Side placement: force the card to the right or left of the point. */
  align?: 'auto' | 'right' | 'left'
  width?: number
  /**
   * Box to keep clear (the hovered mark, usually widened to its neighbours). When
   * given, the card goes right of it, else left, else above, else below, whichever
   * fits first inside the container, so it never sits on the marks being read.
   */
  avoid?: ReadoutAvoid
}) {
  const box = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(120)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const update = () => setH((p) => (Math.abs(el.offsetHeight - p) > 1 ? el.offsetHeight : p))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  let left = x
  let top: number
  let transform: string | undefined
  if (avoid) {
    const p = placeClear(avoid, width, h, containerWidth, containerHeight ?? Infinity, align)
    left = p.left
    top = p.top
  } else if (place === 'above' || place === 'below') {
    left = Math.max(width / 2 + 4, Math.min(containerWidth - width / 2 - 4, x))
    transform = place === 'above' ? 'translate(-50%, calc(-100% - 12px))' : 'translate(-50%, 12px)'
  } else {
    const flip = align === 'left' || (align === 'auto' && x > containerWidth - width - 24)
    transform = `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)`
  }
  if (!avoid) top = containerHeight != null && place === 'side' ? Math.max(80, Math.min(containerHeight - 100, y)) : y
  return (
    <div
      ref={box}
      className="pointer-events-none absolute z-30 rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
      style={{ left, top: top!, transform, width, transition: 'left 90ms ease-out, top 90ms ease-out' }}
    >
      {eyebrow && <div className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">{eyebrow}</div>}
      {title && <div className={cn('text-[12.5px] leading-snug font-semibold text-fg', eyebrow && 'mt-0.5')}>{title}</div>}
      {headline && <div className="num mt-1 text-[20px] leading-none font-semibold tracking-tight text-fg">{headline}</div>}
      {rows.length > 0 && (
        <div className={cn('flex flex-col gap-[5px]', (title || headline || eyebrow) && 'mt-2 border-t border-border pt-2')}>
          {rows.map((r, i) => (
            <div key={i} className="flex items-center justify-between gap-3 text-[12px]">
              <span className={cn('flex min-w-0 items-center gap-1.5', r.muted ? 'text-fg-3' : 'text-fg-2')}>
                {r.color &&
                  (r.line ? (
                    <span className="h-[2px] w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                  ) : (
                    <span className="size-2 shrink-0 rounded-[2px]" style={{ background: r.color }} />
                  ))}
                <span className="truncate">{r.label}</span>
              </span>
              <span className={cn('num shrink-0 font-semibold', r.muted ? 'text-fg-2' : 'text-fg')}>{r.value}</span>
            </div>
          ))}
        </div>
      )}
      {foot && <div className="mt-2 border-t border-border pt-1.5 text-[11px] leading-snug text-fg-3">{foot}</div>}
    </div>
  )
}

/** Small tinted chip for statuses inside readouts and labels. */
export function Chip({ color, children, className }: { color: string; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn('num inline-flex h-[18px] items-center rounded-[5px] px-1.5 text-[11px] font-semibold whitespace-nowrap', className)}
      style={{ color: `color-mix(in oklab, ${color} 85%, var(--fg))`, background: `color-mix(in oklab, ${color} 14%, transparent)` }}
    >
      {children}
    </span>
  )
}

export interface ExportLegendItem {
  label: string
  color: string
  /** dot (default), ring (hollow dot), line, bar, tick or diamond */
  mark?: 'dot' | 'ring' | 'line' | 'bar' | 'tick' | 'diamond'
}

/**
 * SVG twin of an HTML legend, for SVG/PNG export only. It sits under the HTML
 * legend with the `invisible` utility class, which the page hides but a standalone
 * exported SVG (no stylesheet) does not, so exports keep the series names.
 */
export function ExportLegend({ items, width, height = 20, x = 0, className }: { items: ExportLegendItem[]; width: number; height?: number; x?: number; className?: string }) {
  const xs: number[] = []
  for (let i = 0, acc = x; i < items.length; i++) {
    xs.push(acc)
    acc += 18 + textW(items[i].label, 11.5) + 16
  }
  const cy = height / 2
  return (
    <svg width={width} height={height} aria-hidden className={cn('pointer-events-none invisible absolute inset-x-0 bottom-0', className)}>
      {items.map((it, i) => {
        const x0 = xs[i]
        const m = it.mark ?? 'dot'
        return (
          <g key={i}>
            {m === 'dot' && <circle cx={x0 + 5} cy={cy} r={4.5} fill={it.color} />}
            {m === 'ring' && <circle cx={x0 + 5} cy={cy} r={4} fill="none" stroke={it.color} strokeWidth={2} />}
            {m === 'line' && <rect x={x0} y={cy - 1} width={14} height={2} rx={1} fill={it.color} />}
            {m === 'bar' && <rect x={x0} y={cy - 2} width={16} height={4} rx={1} fill={it.color} />}
            {m === 'tick' && <rect x={x0 + 4} y={cy - 6} width={2.5} height={12} rx={1} fill={it.color} />}
            {m === 'diamond' && <rect x={x0 + 1.5} y={cy - 3.5} width={7} height={7} transform={`rotate(45 ${x0 + 5} ${cy})`} fill={it.color} />}
            <text x={x0 + 18} y={cy + 4} fill="var(--fg-3)" style={{ fontSize: 11.5 }}>
              {it.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
