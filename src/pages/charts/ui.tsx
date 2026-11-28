/*
 * Small parts every atlas page shares: the theme tokens, the link that
 * prefetches, copy buttons, tags, the theme switch.
 */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { Link, type LinkProps } from 'react-router'
import { Check, Copy, Moon, Palette, Sun } from 'lucide-react'
import type { Theme } from '@/lib/theme'
import { cn } from '@/lib/cn'
import { dashboards } from '@/dashboards/registry'
import { INK, PAPER } from '@/pages/landing/shared'
import { getModel, searchPath, sourcesForPath } from './atlas'
import { prefetch } from './loaders'

export type Mode = Theme | 'native'

export const spectrum = `linear-gradient(90deg, ${dashboards.map((d) => d.accent).join(', ')})`

/* ------------------------------------------------------------------ */
/*  Tokens. The atlas chrome reads these; dark swaps them.            */
/* ------------------------------------------------------------------ */

export const tokens = (dark: boolean) =>
  (dark
    ? {
        '--a-bg': INK,
        '--a-fg': '#ffffff',
        '--a-2': 'rgba(255,255,255,.66)',
        '--a-3': 'rgba(255,255,255,.46)',
        '--a-4': 'rgba(255,255,255,.26)',
        '--a-line': 'rgba(255,255,255,.1)',
        '--a-line-2': 'rgba(255,255,255,.18)',
        '--a-raise': 'rgba(255,255,255,.045)',
        '--a-raise-2': 'rgba(255,255,255,.08)',
        '--a-hover': 'rgba(255,255,255,.07)',
        '--a-solid': '#ffffff',
        '--a-solid-fg': '#121316',
        '--a-pop': '#17181b',
        '--a-bar': 'rgba(13,14,16,.82)',
        '--a-shadow': '0 1px 2px rgba(0,0,0,.4)',
      }
    : {
        '--a-bg': PAPER,
        '--a-fg': '#121316',
        '--a-2': 'rgba(18,19,22,.68)',
        '--a-3': 'rgba(18,19,22,.52)',
        '--a-4': 'rgba(18,19,22,.3)',
        '--a-line': 'rgba(18,19,22,.09)',
        '--a-line-2': 'rgba(18,19,22,.17)',
        '--a-raise': '#ffffff',
        '--a-raise-2': '#ffffff',
        '--a-hover': 'rgba(18,19,22,.05)',
        '--a-solid': '#121316',
        '--a-solid-fg': '#ffffff',
        '--a-pop': '#ffffff',
        '--a-bar': 'rgba(241,241,242,.86)',
        '--a-shadow': '0 1px 2px rgba(16,16,24,.06), 0 0 0 1px rgba(16,16,24,.03)',
      }) as CSSProperties

/* ------------------------------------------------------------------ */
/*  Shared state                                                      */
/* ------------------------------------------------------------------ */

export const AtlasCtx = createContext<{
  mode: Mode
  dark: boolean
  setMode: (m: Mode) => void
  openSearch: (q?: string) => void
}>({ mode: 'light', dark: false, setMode: () => {}, openSearch: () => {} })

export const useAtlas = () => useContext(AtlasCtx)

/** True inside the Suspense fallback: pages draw themselves as their own skeleton. */
export const SkeletonCtx = createContext(false)

const MODE_KEY = 'folio:atlas:theme'
export function readMode(): Mode {
  try {
    const m = localStorage.getItem(MODE_KEY)
    if (m === 'dark' || m === 'native' || m === 'light') return m
  } catch {
    /* storage can be blocked; light it is */
  }
  return 'light'
}
export function writeMode(m: Mode) {
  try {
    localStorage.setItem(MODE_KEY, m)
  } catch {
    /* nothing to do */
  }
}

/* A navigation that has been asked for but not yet shown. While a page's
   charts download the old page stays up; this drives the progress bar and
   lets the sidebar mark the destination straight away. */
let pending: string | null = null
const navSubs = new Set<() => void>()
const navEmit = () => navSubs.forEach((fn) => fn())
export const beginNav = (to: string) => {
  pending = to
  navEmit()
}
export const endNav = () => {
  if (pending == null) return
  pending = null
  navEmit()
}
export const usePendingNav = () =>
  useSyncExternalStore(
    (fn) => {
      navSubs.add(fn)
      return () => void navSubs.delete(fn)
    },
    () => pending,
  )

/* ------------------------------------------------------------------ */
/*  Links                                                             */
/* ------------------------------------------------------------------ */

const warm = (to: string) => prefetch(sourcesForPath(getModel(), to))

/**
 * A router link for atlas pages. Hover, focus or touch starts downloading the
 * destination's charts, so the click usually has nothing left to wait for.
 */
export function ALink({ to, onClick, onMouseEnter, onFocus, onTouchStart, ...rest }: Omit<LinkProps, 'to'> & { to: string }) {
  return (
    <Link
      to={to}
      {...rest}
      onMouseEnter={(e) => {
        warm(to)
        onMouseEnter?.(e)
      }}
      onFocus={(e) => {
        warm(to)
        onFocus?.(e)
      }}
      onTouchStart={(e) => {
        warm(to)
        onTouchStart?.(e)
      }}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e)
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        if (rest.target && rest.target !== '_self') return
        if (to.split('#')[0] !== window.location.pathname + window.location.search) beginNav(to.split(/[?#]/)[0])
      }}
    />
  )
}

/* ------------------------------------------------------------------ */
/*  Bits                                                              */
/* ------------------------------------------------------------------ */

export function useCopied() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1400)
    return () => clearTimeout(t)
  }, [copied])
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      /* clipboard can be blocked; the text is still selectable */
    }
  }
  return [copied, copy] as const
}

/** A mono line that copies itself, with the icon appearing on hover. */
export function CopyText({ text, label = 'Copy', className }: { text: string; label?: string; className?: string }) {
  const [copied, copy] = useCopied()
  return (
    <button
      type="button"
      onClick={() => copy(text)}
      title={label}
      className={cn(
        'group/copy -ml-1.5 inline-flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left font-mono text-[11.5px] tracking-tight text-(--a-3) transition-colors hover:bg-(--a-hover) hover:text-(--a-fg)',
        className,
      )}
    >
      <span className="truncate">{text}</span>
      {copied ? (
        <Check size={12} className="shrink-0 text-[#1fa94e]" />
      ) : (
        <Copy size={12} className="shrink-0 opacity-0 transition-opacity group-hover/copy:opacity-100 group-focus-visible/copy:opacity-100 [@media(hover:none)]:opacity-60" />
      )}
      <span className="sr-only" aria-live="polite">
        {copied ? 'Copied' : ''}
      </span>
    </button>
  )
}

export function CopyButton({ text, label = 'Copy', className, onDark }: { text: string; label?: string; className?: string; onDark?: boolean }) {
  const [copied, copy] = useCopied()
  return (
    <button
      type="button"
      onClick={() => copy(text)}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors',
        onDark ? 'text-white/60 hover:bg-white/10 hover:text-white' : 'text-(--a-3) hover:bg-(--a-hover) hover:text-(--a-fg)',
        className,
      )}
    >
      {copied ? <Check size={13} className="text-[#3ecf73]" /> : <Copy size={13} />}
      <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  )
}

/** A tag: one click searches for it. */
export function Tag({ tag, className }: { tag: string; className?: string }) {
  return (
    <ALink
      to={searchPath(tag)}
      className={cn(
        'inline-flex h-6 items-center rounded-full px-2 text-[12px] leading-none text-(--a-2) ring-1 ring-(--a-line) transition-colors hover:bg-(--a-hover) hover:text-(--a-fg) hover:ring-(--a-line-2)',
        className,
      )}
    >
      {tag}
    </ALink>
  )
}

const modes: { id: Mode; label: string; icon: typeof Sun; hint: string }[] = [
  { id: 'light', label: 'Light', icon: Sun, hint: 'Light · ⇧T' },
  { id: 'dark', label: 'Dark', icon: Moon, hint: 'Dark · ⇧T' },
  { id: 'native', label: 'As shipped', icon: Palette, hint: 'As shipped: each chart in its product’s own theme' },
]

export function ThemeSwitch({ className }: { className?: string }) {
  const { mode, setMode } = useAtlas()
  return (
    <div role="radiogroup" aria-label="Theme for every chart" className={cn('flex h-9 shrink-0 items-center gap-0.5 rounded-[11px] bg-(--a-hover) p-[3px]', className)}>
      {modes.map(({ id, label, icon: Icon, hint }) => {
        const on = mode === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={hint}
            onClick={() => setMode(id)}
            className={cn(
              'inline-flex h-[30px] w-[34px] items-center justify-center rounded-lg transition-colors',
              on ? 'bg-(--a-raise-2) text-(--a-fg) shadow-(--a-shadow)' : 'text-(--a-3) hover:text-(--a-fg)',
            )}
          >
            <Icon size={14} />
          </button>
        )
      })}
    </div>
  )
}

/** Mono kicker above a page title. */
export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] tracking-tight text-(--a-3)', className)}>{children}</p>
}

export const count = (n: number, one = 'chart', many = `${one}s`) => `${n} ${n === 1 ? one : many}`
