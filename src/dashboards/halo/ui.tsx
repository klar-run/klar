import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/cn'

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="inline-flex h-8 shrink-0 items-center gap-2 rounded-[10px] border border-border-strong bg-surface pr-3 pl-1.5 text-[13px] font-medium whitespace-nowrap text-fg shadow-btn transition-colors hover:bg-surface-2"
    >
      <span
        className={cn(
          'relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors duration-200',
          on ? 'bg-accent' : 'bg-surface-4',
        )}
      >
        <span
          className={cn(
            'absolute size-[14px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.25)] transition-transform duration-200',
            on ? 'translate-x-[14px]' : 'translate-x-[2px]',
          )}
        />
      </span>
      {label}
    </button>
  )
}

export function Dot({ color, size = 8, className }: { color: string; size?: number; className?: string }) {
  return <span className={cn('inline-block shrink-0 rounded-full', className)} style={{ width: size, height: size, background: color }} />
}

/** Compact delta chip: ↗ +21.3% (green when good). */
export function DeltaChip({ value, suffix = '%', invert, neutral, digits = 1, className }: { value: number; suffix?: string; invert?: boolean; neutral?: boolean; digits?: number; className?: string }) {
  const good = invert ? value < 0 : value >= 0
  const c = neutral ? 'var(--fg-3)' : good ? 'var(--green)' : 'var(--red)'
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn('num inline-flex h-[22px] items-center gap-0.5 rounded-full pr-2 pl-1 text-[12px] font-semibold', className)}
      style={{ color: `color-mix(in oklab, ${c} 90%, var(--fg))`, background: `color-mix(in oklab, ${c} 12%, transparent)` }}
    >
      <Icon size={13} strokeWidth={2.4} />
      {value > 0 ? '+' : value < 0 ? '−' : ''}
      {Math.abs(value).toFixed(digits)}
      {suffix}
    </span>
  )
}

/** Small floating tooltip card positioned in a relative container. */
export function TipCard({
  left,
  top,
  flip,
  children,
  className,
}: {
  left: number
  top: number
  flip?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute z-30 min-w-[188px] rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop',
        className,
      )}
      style={{ left, top, transform: `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)` }}
    >
      {children}
    </div>
  )
}

export function TipRow({ label, value, color }: { label: ReactNode; value: ReactNode; color?: string }) {
  return (
    <div className="flex items-center justify-between gap-5 text-[12.5px]">
      <span className="flex items-center gap-1.5 text-fg-3">
        {color && <Dot color={color} size={7} />}
        {label}
      </span>
      <span className="num font-semibold text-fg">{value}</span>
    </div>
  )
}

/** 15px card title + 13px muted subtitle, with right-side actions. */
export function Head({ title, sub, action, className }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-fg">{title}</h3>
        {sub && <p className="mt-0.5 text-[13px] text-fg-3">{sub}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}
