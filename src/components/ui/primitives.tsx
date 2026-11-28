import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ArrowDownRight, ArrowUpRight, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/cn'

/* ------------------------------------------------------------------ */
/*  Button                                                            */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'outline' | 'primary' | 'accent' | 'ghost' | 'soft'
type ButtonSize = 'xs' | 'sm' | 'md'

const buttonVariants: Record<ButtonVariant, string> = {
  outline:
    'bg-surface text-fg border border-border-strong shadow-btn hover:bg-surface-2 active:bg-surface-3',
  primary: 'bg-invert text-invert-fg shadow-btn hover:opacity-90 active:opacity-80',
  accent:
    'bg-accent text-accent-fg shadow-[0_1px_2px_rgba(0,0,0,.08),inset_0_1px_0_rgba(255,255,255,.18)] hover:brightness-105 active:brightness-95',
  ghost: 'text-fg-2 hover:bg-surface-3 hover:text-fg',
  soft: 'bg-surface-3 text-fg hover:bg-surface-4',
}
const buttonSizes: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-xs gap-1.5 rounded-lg',
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-[10px]',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-[10px]',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: LucideIcon
  iconRight?: LucideIcon
}

export function Button({
  variant = 'outline',
  size = 'sm',
  icon: Icon,
  iconRight: IconRight,
  className,
  children,
  ...props
}: ButtonProps) {
  const iconSize = size === 'md' ? 16 : 14
  return (
    <button
      type="button"
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[background,opacity,filter,color] duration-150 select-none',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    >
      {Icon && <Icon size={iconSize} strokeWidth={2} className="shrink-0" />}
      {children}
      {IconRight && <IconRight size={iconSize} strokeWidth={2} className="shrink-0 opacity-60" />}
    </button>
  )
}

export function IconButton({
  icon: Icon,
  label,
  variant = 'ghost',
  size = 'sm',
  className,
  dot,
  ...props
}: Omit<ButtonProps, 'icon' | 'children'> & { icon: LucideIcon; label: string; dot?: boolean }) {
  const box = size === 'xs' ? 'size-7' : size === 'md' ? 'size-9' : 'size-8'
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-[10px] transition-colors duration-150',
        buttonVariants[variant],
        box,
        className,
      )}
      {...props}
    >
      <Icon size={size === 'md' ? 18 : 16} strokeWidth={1.9} />
      {dot && (
        <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-red ring-2 ring-panel" />
      )}
    </button>
  )
}

/** Looks like a select; used for filters such as "Tessera Core ▾". */
export function SelectButton({
  children,
  icon,
  className,
  size = 'xs',
}: {
  children: ReactNode
  icon?: LucideIcon
  className?: string
  size?: ButtonSize
}) {
  return (
    <Button size={size} icon={icon} iconRight={ChevronDown} className={className}>
      {children}
    </Button>
  )
}

/* ------------------------------------------------------------------ */
/*  Badge / status                                                    */
/* ------------------------------------------------------------------ */

export type Tone =
  | 'neutral'
  | 'blue'
  | 'green'
  | 'orange'
  | 'amber'
  | 'red'
  | 'violet'
  | 'pink'
  | 'teal'
  | 'accent'

export const toneVar: Record<Tone, string> = {
  neutral: 'var(--fg-3)',
  blue: 'var(--blue)',
  green: 'var(--green)',
  orange: 'var(--orange)',
  amber: 'var(--amber)',
  red: 'var(--red)',
  violet: 'var(--violet)',
  pink: 'var(--pink)',
  teal: 'var(--teal)',
  accent: 'var(--accent)',
}

/** Soft tinted pill. Colour is mixed from the tone so it works in light and dark. */
export function Badge({
  tone = 'neutral',
  dot,
  children,
  className,
  size = 'sm',
}: {
  tone?: Tone
  dot?: boolean
  children: ReactNode
  className?: string
  size?: 'xs' | 'sm'
}) {
  const c = toneVar[tone]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-md font-medium whitespace-nowrap',
        size === 'xs' ? 'h-5 px-1.5 text-[11px]' : 'h-6 px-2 text-xs',
        className,
      )}
      style={{
        color: tone === 'neutral' ? 'var(--fg-2)' : `color-mix(in oklab, ${c} 88%, var(--fg))`,
        background: `color-mix(in oklab, ${c} ${tone === 'neutral' ? 12 : 11}%, transparent)`,
      }}
    >
      {dot && <span className="size-1.5 rounded-full" style={{ background: c }} />}
      {children}
    </span>
  )
}

export function StatusDot({ tone = 'green', pulse }: { tone?: Tone; pulse?: boolean }) {
  return (
    <span
      className="inline-block size-2 shrink-0 rounded-full"
      style={{
        background: toneVar[tone],
        color: toneVar[tone],
        animation: pulse ? 'pulse-dot 2s ease-in-out infinite' : undefined,
      }}
    />
  )
}

/** Small "↗ +3" style trend marker used under KPI values. */
export function Delta({
  value,
  children,
  invert,
  className,
}: {
  value: string | number
  children?: ReactNode
  invert?: boolean
  className?: string
}) {
  const negative = typeof value === 'number' ? value < 0 : String(value).trim().startsWith('-')
  const good = invert ? negative : !negative
  const Icon = negative ? ArrowDownRight : ArrowUpRight
  const color = good ? 'var(--green)' : 'var(--red)'
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] text-fg-2', className)}>
      <span
        className="inline-flex size-4 items-center justify-center rounded-full"
        style={{ background: `color-mix(in oklab, ${color} 14%, transparent)`, color }}
      >
        <Icon size={11} strokeWidth={2.4} />
      </span>
      <span className="font-medium" style={{ color }}>
        {typeof value === 'number' && value > 0 ? `+${value}` : value}
      </span>
      {children}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/*  Avatar                                                            */
/* ------------------------------------------------------------------ */

const avatarPalette = [
  ['#d9f5dd', '#1f7a3a'],
  ['#e3e1fb', '#4b3cc4'],
  ['#ffe4cc', '#b45309'],
  ['#dbeafe', '#1d4ed8'],
  ['#fde2ec', '#be185d'],
  ['#d5f3ef', '#0f766e'],
  ['#f1e6d6', '#7c5a2a'],
]

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/**
 * Initial avatar. `variant="photo"` renders a soft gradient portrait-like disc
 * that reads as a photo at small sizes without shipping images.
 */
export function Avatar({
  name,
  size = 24,
  className,
  variant = 'initials',
  single,
  ring,
}: {
  name: string
  size?: number
  className?: string
  variant?: 'initials' | 'photo'
  single?: boolean
  ring?: boolean
}) {
  const h = hash(name)
  const [bg, fg] = avatarPalette[h % avatarPalette.length]
  const text = single ? initials(name)[0] : initials(name)
  if (variant === 'photo') {
    const hue = h % 360
    return (
      <span
        className={cn(
          'relative inline-flex shrink-0 items-end justify-center overflow-hidden rounded-full',
          ring && 'ring-2 ring-panel',
          className,
        )}
        style={{
          width: size,
          height: size,
          background: `radial-gradient(120% 90% at 30% 15%, hsl(${hue} 70% 82%), hsl(${(hue + 40) % 360} 45% 52%))`,
        }}
        aria-label={name}
      >
        <span
          className="absolute rounded-full"
          style={{
            width: size * 0.42,
            height: size * 0.42,
            top: size * 0.2,
            background: `hsl(${(hue + 20) % 360} 35% 32% / .55)`,
          }}
        />
        <span
          className="absolute rounded-t-full"
          style={{
            width: size * 0.78,
            height: size * 0.42,
            bottom: -size * 0.06,
            background: `hsl(${(hue + 20) % 360} 35% 28% / .5)`,
          }}
        />
      </span>
    )
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none',
        ring && 'ring-2 ring-panel',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, size * 0.4),
        background: bg,
        color: fg,
      }}
      aria-label={name}
    >
      {text}
    </span>
  )
}

export function AvatarStack({
  names,
  size = 22,
  max = 4,
  variant,
  single = true,
}: {
  names: string[]
  size?: number
  max?: number
  variant?: 'initials' | 'photo'
  single?: boolean
}) {
  const shown = names.slice(0, max)
  const rest = names.length - shown.length
  return (
    <span className="inline-flex items-center">
      {shown.map((n, i) => (
        <Avatar
          key={n + i}
          name={n}
          size={size}
          ring
          variant={variant}
          single={single}
          className={i ? '-ml-1.5' : ''}
        />
      ))}
      {rest > 0 && (
        <span
          className="-ml-1.5 inline-flex items-center justify-center rounded-full bg-surface-3 text-[10px] font-semibold text-fg-2 ring-2 ring-panel"
          style={{ width: size, height: size }}
        >
          +{rest}
        </span>
      )}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/*  Icon tile: coloured glyph in a soft or solid container            */
/* ------------------------------------------------------------------ */

export function IconTile({
  icon: Icon,
  tone = 'blue',
  variant = 'solid',
  size = 28,
  className,
  rounded = 'lg',
}: {
  icon: LucideIcon
  tone?: Tone
  variant?: 'solid' | 'soft' | 'outline' | 'glyph'
  size?: number
  className?: string
  rounded?: 'full' | 'lg'
}) {
  const c = toneVar[tone]
  const style: CSSProperties =
    variant === 'solid'
      ? { background: c, color: '#fff' }
      : variant === 'soft'
        ? { background: `color-mix(in oklab, ${c} 13%, transparent)`, color: c }
        : variant === 'outline'
          ? { color: c }
          : { color: c }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        rounded === 'full' ? 'rounded-full' : 'rounded-[9px]',
        variant === 'outline' && 'border border-border bg-surface shadow-btn',
        className,
      )}
      style={{ width: size, height: size, ...style }}
    >
      <Icon
        size={Math.round(size * (variant === 'glyph' ? 0.85 : 0.55))}
        strokeWidth={variant === 'solid' ? 2.2 : 2}
      />
    </span>
  )
}

/* ------------------------------------------------------------------ */
/*  Misc                                                              */
/* ------------------------------------------------------------------ */

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-border bg-surface px-1.5 font-sans text-[10.5px] font-medium text-fg-3 shadow-btn',
        className,
      )}
    >
      {children}
    </kbd>
  )
}

export function SearchField({
  placeholder = 'Search…',
  className,
  shortcut = '⌘K',
}: {
  placeholder?: string
  className?: string
  shortcut?: string | null
}) {
  return (
    <label
      className={cn(
        'group flex h-9 items-center gap-2.5 rounded-[10px] border border-border bg-surface-2 px-3 text-sm text-fg-3 transition-colors focus-within:border-border-strong focus-within:bg-surface hover:border-border-strong',
        className,
      )}
    >
      <Search size={15} strokeWidth={2} className="shrink-0" />
      <input
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-fg outline-none placeholder:text-fg-3"
      />
      {shortcut && <Kbd>{shortcut}</Kbd>}
    </label>
  )
}

export function Progress({
  value,
  color = 'var(--accent)',
  className,
  height = 6,
  track = 'var(--surface-3)',
}: {
  value: number
  color?: string
  className?: string
  height?: number
  track?: string
}) {
  return (
    <div
      className={cn('w-full overflow-hidden rounded-full', className)}
      style={{ height, background: track }}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="anim-grow-x h-full rounded-full"
        style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }}
      />
    </div>
  )
}

export function Divider({ className, vertical }: { className?: string; vertical?: boolean }) {
  return (
    <span
      className={cn(vertical ? 'h-4 w-px self-center' : 'h-px w-full', 'bg-border', className)}
    />
  )
}

export function Legend({
  items,
  className,
}: {
  items: { label: ReactNode; color: string; value?: ReactNode }[]
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-2', className)}>
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: it.color }} />
          {it.label}
          {it.value != null && <span className="num text-fg-3">{it.value}</span>}
        </span>
      ))}
    </div>
  )
}
