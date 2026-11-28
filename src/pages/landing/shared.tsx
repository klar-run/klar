import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { dashboards, type DashboardMeta } from '@/dashboards/registry'
import { cn } from '@/lib/cn'

export const INK = '#0d0e10'
export const PAPER = '#f1f1f2'

export const shot = (d: DashboardMeta, theme = d.theme, size: '' | '-sm' | '-2x' = '') =>
  `/previews/${d.slug}-${theme}${size}.jpg`

/** The twelve accents as one gradient: the brand's spectrum. */
export const spectrum = (dir = '90deg') => `linear-gradient(${dir}, ${dashboards.map((d) => d.accent).join(', ')})`

/**
 * The Klar mark: twelve tiles, one per product, in each product's accent.
 * It doubles as the brand's "spectrum".
 */
export function FolioMark({ size = 26, mono }: { size?: number; mono?: string }) {
  const cell = size / 4
  return (
    <svg width={size} height={(size / 4) * 3} viewBox={`0 0 ${size} ${(size / 4) * 3}`} aria-hidden>
      {dashboards.map((d, i) => (
        <rect
          key={d.slug}
          x={(i % 4) * cell + 0.75}
          y={Math.floor(i / 4) * cell + 0.75}
          width={cell - 1.5}
          height={cell - 1.5}
          rx={cell * 0.28}
          fill={mono ?? d.accent}
        />
      ))}
    </svg>
  )
}

export function Wordmark({ dark, className }: { dark?: boolean; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <FolioMark />
      <span className={cn('font-display text-[19px] font-semibold tracking-[-0.03em]', dark ? 'text-white' : 'text-[#121316]')}>
        Klar
      </span>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/*  Site header: the same three destinations on every page            */
/* ------------------------------------------------------------------ */

export type Section = 'charts' | 'dashboards' | 'docs' | 'ai'

export const siteNav: { id: Section; label: string; to: string }[] = [
  { id: 'charts', label: 'Charts', to: '/charts' },
  { id: 'dashboards', label: 'Dashboards', to: '/dashboards' },
  { id: 'docs', label: 'Docs', to: '/docs' },
  { id: 'ai', label: 'Use with AI', to: '/mcp' },
]

export function SiteHeader({
  current,
  dark = true,
  cta,
  className,
}: {
  current?: Section
  dark?: boolean
  cta?: { label: string; to: string }
  className?: string
}) {
  return (
    <header className={cn('relative z-10 mx-auto flex h-20 max-w-[1320px] items-center justify-between gap-4 px-6', className)}>
      <Link to="/" aria-label="Klar home" className="shrink-0 rounded-lg">
        <Wordmark dark={dark} />
      </Link>
      <nav aria-label="Site" className="flex items-center gap-0.5 text-[13.5px] sm:gap-1 sm:text-[14px]">
        {siteNav.map((item) =>
          item.id === current ? (
            <span
              key={item.id}
              aria-current="page"
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-[10px] px-2.5 font-medium sm:px-3.5',
                dark ? 'bg-white/10 text-white ring-1 ring-white/15' : 'bg-black/[.06] text-[#121316] ring-1 ring-black/10',
              )}
            >
              <span className="hidden size-1.5 rounded-full sm:block" style={{ background: spectrum() }} />
              {item.label}
            </span>
          ) : (
            <Link
              key={item.id}
              to={item.to}
              className={cn(
                'rounded-lg px-2 py-2 transition-colors sm:px-3',
                dark ? 'text-white/60 hover:text-white' : 'text-black/55 hover:text-black',
              )}
            >
              {item.label}
            </Link>
          ),
        )}
        {cta && (
          <Link
            to={cta.to}
            className={cn(
              'ml-3 hidden h-9 items-center gap-1.5 rounded-[10px] px-3.5 text-[13.5px] font-medium backdrop-blur transition-colors lg:inline-flex',
              dark ? 'bg-white text-[#121316] hover:bg-white/90' : 'bg-[#121316] text-white hover:bg-black',
            )}
          >
            {cta.label}
            <ArrowUpRight size={14} />
          </Link>
        )}
      </nav>
    </header>
  )
}

/** Section heading pair used across the page. */
export function SectionHead({
  title,
  children,
  dark,
  eyebrow,
  className,
}: {
  title: ReactNode
  children?: ReactNode
  dark?: boolean
  eyebrow?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-end', className)} data-reveal>
      <div>
        {eyebrow && <p className={cn('mb-5 font-mono text-[12.5px] tracking-tight', dark ? 'text-white/45' : 'text-black/45')}>{eyebrow}</p>}
        <h2
          className={cn(
            'font-display text-[44px] leading-[0.98] font-semibold tracking-[-0.045em] text-balance sm:text-[64px] lg:text-[76px]',
            dark ? 'text-white' : 'text-[#121316]',
          )}
        >
          {title}
        </h2>
      </div>
      {children && (
        <p className={cn('max-w-[470px] text-[17px] leading-[1.6] lg:justify-self-end', dark ? 'text-white/55' : 'text-black/55')}>
          {children}
        </p>
      )}
    </div>
  )
}

/** Shows a rectangle (in 1600×1000 screenshot space) of a dashboard screenshot. */
export function Crop({
  src,
  rect: [x, y, w, h],
  className,
  style,
}: {
  src: string
  rect: [number, number, number, number]
  className?: string
  style?: CSSProperties
}) {
  return (
    <div className={cn('relative overflow-hidden', className)} style={{ aspectRatio: `${w} / ${h}`, ...style }}>
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute max-w-none select-none"
        style={{ width: `${(1600 / w) * 100}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Motion                                                            */
/* ------------------------------------------------------------------ */

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Fades `[data-reveal]` blocks up the first time they scroll into view. Blocks
 * already on screen at mount are left alone, so nothing blinks; each plays once.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = root.current
    if (!el || reduced() || typeof IntersectionObserver === 'undefined') return
    const items = [...el.querySelectorAll<HTMLElement>('[data-reveal]')].filter(
      (n) => n.getBoundingClientRect().top > window.innerHeight,
    )
    for (const n of items) n.style.opacity = '0'
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const n = e.target as HTMLElement
          io.unobserve(n)
          n.style.opacity = ''
          n.animate(
            [
              { opacity: 0, transform: 'translateY(18px)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' },
          )
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    items.forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [root])
}

/** True once the element has come within `margin` of the viewport; stays true. */
export function useNear<T extends Element>(margin = '600px') {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || near) return
    if (typeof IntersectionObserver === 'undefined') return setNear(true)
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: `${margin} 0px` },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [near, margin])
  return [ref, near] as const
}

/** Live visibility, for pausing work (the hero wall) while off screen. */
export function useOnScreen<T extends Element>() {
  const ref = useRef<T>(null)
  const [on, setOn] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => setOn(entries[entries.length - 1].isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return [ref, on] as const
}

export { reduced as prefersReducedMotion }
