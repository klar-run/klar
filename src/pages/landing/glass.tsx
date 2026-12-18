/*
 * The landing's glass language: a near-white canvas washed with lavender, blue
 * and cyan, numbered section heads, frosted cards and a deep-indigo counterpart
 * for the few dark moments.
 */
import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export const GLASS_BG = '#f7f7fb'
export const INK_TEXT = '#121316'
/** The night counterpart: indigo ink rather than neutral black. */
export const NIGHT = '#0c0d1c'

/** The brand gradient of the hero sheets: violet → blue → cyan. */
export const AURORA = 'linear-gradient(100deg, #8f6bff 0%, #3f78ff 52%, #19c6dc 100%)'

/** A frosted card on the light canvas. */
export const glassCard = 'bg-white/65 ring-1 ring-[#121316]/[.06] shadow-[0_1px_0_rgba(255,255,255,.9)_inset,0_24px_60px_-34px_rgba(40,40,100,.32)] backdrop-blur-xl'

/** A soft wash of colour behind a section, positioned in percent of the section. */
export function Wash({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute -z-10', className)}
      style={{
        background:
          'radial-gradient(closest-side, rgba(143,107,255,.16), transparent), radial-gradient(closest-side at 70% 60%, rgba(25,198,220,.12), transparent)',
        ...style,
      }}
    />
  )
}

/** Section head: a calm headline, and a note on the right. */
export function GlassHead({ title, children, dark, className }: { title: ReactNode; children?: ReactNode; dark?: boolean; className?: string }) {
  return (
    <div className={cn('grid gap-6 lg:grid-cols-[1.15fr_1fr] lg:items-end', className)} data-reveal>
      <h2
        className={cn(
          'font-display text-[40px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-[56px] lg:text-[64px]',
          dark ? 'text-white' : 'text-[#121316]',
        )}
      >
        {title}
      </h2>
      {children && (
        <p className={cn('max-w-[460px] text-[16.5px] leading-[1.65] lg:justify-self-end', dark ? 'text-white/55' : 'text-[#121316]/58')}>{children}</p>
      )}
    </div>
  )
}
