import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { ThemeContext, type Theme } from '@/lib/theme'

/**
 * Applies the Klar tokens (colours, surfaces, type) to a subtree. Every chart must sit inside one.
 *
 *   <ThemeScope theme="dark" accent="#6e56cf">…charts…</ThemeScope>
 *
 * `theme` defaults to light; `accent` (any CSS colour) defaults to the kit blue. `surface` paints the
 * scope with the theme's panel colour (useful for dark charts on a light page).
 */
export function ThemeScope({
  theme = 'light',
  accent,
  surface = false,
  onToggle,
  children,
  className,
  style,
}: {
  theme?: Theme
  accent?: string
  surface?: boolean
  onToggle?: () => void
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  const ctx = useMemo(() => ({ theme, toggle: onToggle ?? (() => {}) }), [theme, onToggle])
  return (
    <ThemeContext.Provider value={ctx}>
      <div
        className={cn('klar', theme === 'dark' && 'dark', surface && 'bg-panel', className)}
        style={(accent ? { '--accent': accent, ...style } : style) as CSSProperties}
      >
        {children}
      </div>
    </ThemeContext.Provider>
  )
}
