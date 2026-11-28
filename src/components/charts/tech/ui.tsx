import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/* Shared tooltip pieces for the tech collection. */

export { ExportMirror } from '../science/parts'

/** Floating readout card, placed at (x, y) inside a relative container; flips near the edges. */
export function Tip({
  x,
  y,
  width,
  height,
  children,
  w = 220,
  h = 140,
  className,
}: {
  x: number
  y: number
  /** Container size, used to flip the card away from the edges. */
  width: number
  height?: number
  children: ReactNode
  /** Rough card size for the flip test. */
  w?: number
  h?: number
  className?: string
}) {
  const fx = x > width - w - 24
  const fy = height != null && y > height - h - 12
  return (
    <div
      className={cn(
        'pointer-events-none absolute z-30 rounded-xl border border-border bg-surface px-3 py-2.5 text-[12.5px] shadow-pop',
        className,
      )}
      style={{
        left: x,
        top: y,
        minWidth: Math.min(w, 180),
        maxWidth: w + 60,
        transform: `translate(${fx ? 'calc(-100% - 14px)' : '14px'}, ${fy ? 'calc(-100% - 10px)' : '12px'})`,
      }}
    >
      {children}
    </div>
  )
}

export function TipTitle({ children, color, sub }: { children: ReactNode; color?: string; sub?: ReactNode }) {
  return (
    <div className="mb-2">
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-fg">
        {color && <span className="size-2 shrink-0 rounded-[3px]" style={{ background: color }} />}
        <span className="min-w-0 truncate">{children}</span>
      </div>
      {sub && <div className="mt-0.5 text-[11.5px] text-fg-3">{sub}</div>}
    </div>
  )
}

export function TipRow({ label, value, color, strong }: { label: ReactNode; value: ReactNode; color?: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-5 leading-[1.6]">
      <span className="flex min-w-0 items-center gap-1.5 text-fg-3">
        {color && <span className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />}
        <span className="truncate">{label}</span>
      </span>
      <span className={cn('num shrink-0 text-fg', strong ? 'font-semibold' : 'font-medium')}>{value}</span>
    </div>
  )
}

export function TipRule() {
  return <div className="my-1.5 h-px bg-border" />
}

/** Legend swatch with label and optional value. */
export function Swatch({ color, label, value, dim, onEnter, onLeave, shape = 'square' }: {
  color: string
  label: ReactNode
  value?: ReactNode
  dim?: boolean
  onEnter?: () => void
  onLeave?: () => void
  shape?: 'square' | 'dot' | 'line'
}) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 text-[11.5px] whitespace-nowrap text-fg-2 transition-opacity', dim && 'opacity-35')}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
    >
      <span
        className={cn('shrink-0', shape === 'dot' ? 'size-2 rounded-full' : shape === 'line' ? 'h-[2px] w-3 rounded-full' : 'size-2 rounded-[2px]')}
        style={{ background: color }}
      />
      {label}
      {value != null && <span className="num text-fg-3">{value}</span>}
    </span>
  )
}
