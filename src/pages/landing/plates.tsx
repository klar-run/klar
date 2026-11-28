import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'
import { plate, ratio, type Size } from './data'

/* ------------------------------------------------------------------ */
/*  Chart plates: captured screenshots of atlas specimens             */
/* ------------------------------------------------------------------ */

const surface = { light: '#ffffff', dark: '#16171a' }

/**
 * One captured chart. The box takes the plate's aspect ratio before the image
 * arrives, filled with the plate's own surface colour, so nothing shifts or flashes.
 */
export function Plate({
  id,
  theme,
  size = '',
  eager,
  alt = '',
  radius = 16,
  className,
  style,
}: {
  id: string
  theme: 'light' | 'dark'
  size?: Size
  eager?: boolean
  alt?: string
  radius?: number
  className?: string
  style?: CSSProperties
}) {
  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={{ aspectRatio: ratio(id), borderRadius: radius, background: surface[theme], ...style }}
    >
      <img
        src={plate(id, theme, size)}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
        decoding="async"
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover select-none"
      />
    </div>
  )
}

/** A rectangle of a captured plate, as fractions of its width and height. */
export function PlateCrop({
  id,
  theme,
  rect: [x, y, w, h],
  size = '-2x',
  className,
}: {
  id: string
  theme: 'light' | 'dark'
  rect: [number, number, number, number]
  size?: Size
  className?: string
}) {
  const r = ratio(id)
  return (
    <div className={cn('relative overflow-hidden', className)} style={{ aspectRatio: (w * r) / h, background: surface[theme] }}>
      <img
        src={plate(id, theme, size)}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute max-w-none select-none"
        style={{ width: `${100 / w}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }}
      />
    </div>
  )
}
