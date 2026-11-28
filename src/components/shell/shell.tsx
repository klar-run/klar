import { useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'

/* ------------------------------------------------------------------ */
/*  AppFrame: the outer device-like frame every dashboard sits in.    */
/*  It fills its parent, so it works full-screen and inside previews. */
/* ------------------------------------------------------------------ */

export function AppFrame({
  children,
  className,
  inset = true,
}: {
  children: ReactNode
  className?: string
  /** Padding between the grey page and the frame. */
  inset?: boolean
}) {
  return (
    <div className={cn('@container/app h-full w-full bg-outer', inset && 'p-3 @5xl/app:p-5')}>
      <div
        className={cn(
          'flex h-full w-full overflow-hidden rounded-[22px] border border-black/5 bg-frame shadow-[0_30px_80px_-30px_rgba(0,0,0,.25)] @5xl/app:rounded-[30px] dark:border-white/5',
          className,
        )}
      >
        {children}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Rail: slim icon column on the far left                            */
/* ------------------------------------------------------------------ */

export function Rail({
  logo,
  children,
  footer,
  className,
}: {
  logo?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  className?: string
}) {
  return (
    <nav
      aria-label="Apps"
      className={cn(
        'hidden w-[68px] shrink-0 flex-col items-center gap-1.5 py-3.5 @3xl/app:flex',
        className,
      )}
    >
      {logo && <div className="mb-2.5">{logo}</div>}
      <div className="flex flex-col items-center gap-1.5">{children}</div>
      <div className="mt-auto flex flex-col items-center gap-1.5">{footer}</div>
    </nav>
  )
}

export function RailItem({
  icon: Icon,
  label,
  active,
  tone,
  dot,
  children,
}: {
  icon?: LucideIcon
  label: string
  active?: boolean
  /** Coloured glyph, as in the Tessera / Insights rails. */
  tone?: string
  dot?: boolean
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex size-10 items-center justify-center rounded-xl transition-colors',
        active
          ? 'bg-surface shadow-[0_1px_3px_rgba(0,0,0,.08)] ring-1 ring-border'
          : 'text-fg-3 hover:bg-surface-3 hover:text-fg',
      )}
      style={tone ? { color: tone } : undefined}
    >
      {Icon ? <Icon size={19} strokeWidth={2} fill={tone ? 'currentColor' : 'none'} fillOpacity={tone ? 0.18 : 0} /> : children}
      {dot && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-red ring-2 ring-frame" />}
    </button>
  )
}

export function RailDivider() {
  return <span className="my-1 h-px w-3.5 bg-border-strong" />
}

/* ------------------------------------------------------------------ */
/*  Main panel: rounded inner surface holding the top bar + content   */
/* ------------------------------------------------------------------ */

export function MainPanel({
  children,
  className,
  flush,
}: {
  children: ReactNode
  className?: string
  /** No outer gap (used when a full-height sidebar sits beside it). */
  flush?: boolean
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col overflow-hidden border-border bg-panel',
        flush
          ? 'border-l'
          : 'my-2 mr-2 rounded-[18px] border @3xl/app:rounded-[22px]',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function TopBar({
  left,
  center,
  right,
  className,
}: {
  left?: ReactNode
  center?: ReactNode
  right?: ReactNode
  className?: string
}) {
  return (
    <header
      className={cn(
        'grid h-16 shrink-0 grid-cols-[1fr_auto] items-center gap-4 border-b border-border px-5 @5xl/app:grid-cols-[1fr_minmax(0,520px)_1fr]',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">{left}</div>
      {center && <div className="hidden min-w-0 @5xl/app:block">{center}</div>}
      <div className="flex items-center justify-end gap-2">{right}</div>
    </header>
  )
}

export function Breadcrumb({
  items,
  separator = '/',
  icons,
}: {
  items: string[]
  separator?: '/' | '›' | '·'
  icons?: (LucideIcon | undefined)[]
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[14.5px]">
      {items.map((it, i) => {
        const last = i === items.length - 1
        const Icon = icons?.[i]
        return (
          <span key={i} className="flex min-w-0 items-center gap-2">
            {i > 0 &&
              (separator === '›' ? (
                <ChevronRight size={14} className="shrink-0 text-fg-4" />
              ) : (
                <span className="text-fg-4">{separator}</span>
              ))}
            <span
              className={cn(
                'flex min-w-0 items-center gap-2 truncate',
                last ? 'font-medium text-fg' : 'text-fg-3',
              )}
            >
              {Icon && <Icon size={16} className="shrink-0 text-fg-3" />}
              {it}
            </span>
          </span>
        )
      })}
    </nav>
  )
}

/** Scrollable body below the top bar. Lays children out in a row. */
export function Body({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex min-h-0 flex-1', className)}>{children}</div>
}

export function Content({
  children,
  className,
  inner,
}: {
  children: ReactNode
  className?: string
  /** Classes for the padded inner column. */
  inner?: string
}) {
  return (
    <main className={cn('scroll-thin min-w-0 flex-1 overflow-y-auto', className)}>
      <div className={cn('flex flex-col gap-6 p-6 @7xl/app:p-7', inner)}>{children}</div>
    </main>
  )
}

/** Right-hand context column (profile, agent, details). Hidden on narrow frames. */
export function Aside({
  children,
  className,
  width = 360,
}: {
  children: ReactNode
  className?: string
  width?: number
}) {
  return (
    <aside
      className={cn(
        'scroll-thin hidden shrink-0 flex-col overflow-y-auto border-l border-border @7xl/app:flex',
        className,
      )}
      style={{ width }}
    >
      {children}
    </aside>
  )
}

/* ------------------------------------------------------------------ */
/*  Sidebar                                                           */
/* ------------------------------------------------------------------ */

export function Sidebar({
  children,
  className,
  width = 264,
  header,
  footer,
}: {
  children: ReactNode
  className?: string
  width?: number
  header?: ReactNode
  footer?: ReactNode
}) {
  return (
    <aside
      className={cn('hidden shrink-0 flex-col @5xl/app:flex', className)}
      style={{ width }}
    >
      {header}
      <div
        className="scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-6"
        style={footer ? { maskImage: 'linear-gradient(to bottom, #000 calc(100% - 28px), transparent)', WebkitMaskImage: 'linear-gradient(to bottom, #000 calc(100% - 28px), transparent)' } : undefined}
      >
        {children}
      </div>
      {footer && <div className="shrink-0 px-3 pb-3">{footer}</div>}
    </aside>
  )
}

export function NavItem({
  icon: Icon,
  label,
  active,
  count,
  iconColor,
  trailing,
  indent,
  size = 'md',
}: {
  icon?: LucideIcon
  label: ReactNode
  active?: boolean
  count?: number | string
  iconColor?: string
  trailing?: ReactNode
  indent?: boolean
  size?: 'sm' | 'md'
}) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left transition-colors',
        size === 'md' ? 'h-9 text-[14.5px]' : 'h-8 text-[14px]',
        indent && 'pl-3',
        active
          ? 'bg-surface-3 font-medium text-fg'
          : 'text-fg-2 hover:bg-surface-2 hover:text-fg',
      )}
    >
      {Icon && (
        <Icon
          size={17}
          strokeWidth={2}
          className="shrink-0"
          style={{ color: iconColor ?? (active ? 'var(--fg)' : 'var(--fg-3)') }}
        />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {trailing}
      {count != null && <span className="num text-xs text-fg-3">{count}</span>}
    </button>
  )
}

export function NavGroup({
  label,
  children,
  collapsible = true,
  defaultOpen = true,
  className,
}: {
  label: string
  children: ReactNode
  collapsible?: boolean
  defaultOpen?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className={cn('mt-5', className)}>
      <button
        type="button"
        onClick={() => collapsible && setOpen((o) => !o)}
        className="mb-1 flex h-7 w-full items-center justify-between rounded-md px-2.5 text-[13px] font-medium text-fg-3 hover:text-fg-2"
      >
        {label}
        {collapsible && (
          <ChevronDown
            size={14}
            className={cn('transition-transform', !open && '-rotate-90')}
          />
        )}
      </button>
      {open && <div className="flex flex-col gap-0.5">{children}</div>}
    </div>
  )
}

/** Indented tree with a guide line (Tessera "Tessera Core" children). */
export function NavTree({ children }: { children: ReactNode }) {
  return (
    <div className="relative ml-[18px] flex flex-col gap-0.5 border-l border-border pl-2">
      {children}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Brand marks                                                       */
/* ------------------------------------------------------------------ */

export function LogoTile({
  icon: Icon,
  from,
  to,
  size = 40,
  className,
  children,
}: {
  icon?: LucideIcon
  from: string
  to?: string
  size?: number
  className?: string
  children?: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-xl text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_2px_6px_rgba(0,0,0,.12)]',
        className,
      )}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(160deg, ${from}, ${to ?? from})`,
      }}
    >
      {Icon ? <Icon size={size * 0.52} strokeWidth={2.2} /> : children}
    </span>
  )
}

export function Wordmark({
  mark,
  name,
  className,
}: {
  mark: ReactNode
  name: string
  className?: string
}) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      {mark}
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-fg">{name}</span>
    </span>
  )
}
