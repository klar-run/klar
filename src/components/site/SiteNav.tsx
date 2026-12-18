/*
 * The one site navigation, on every page: the animated wordmark, the four
 * sections, GitHub and the assistant call to action. It floats over the top of
 * the page (sticky, pulled out of the flow by its own height) and reads its tone
 * from what is under it: any element marked `data-nav-tone="dark"` (or "light")
 * turns it, everything else gets the page's `tone`. Clear at the very top, it
 * gains a soft glass once the page scrolls.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { brand } from '@/brand'
import { cn } from '@/lib/cn'
import { Wordmark } from '@/pages/landing/mark'
import { MobileMenu, siteNav, spectrum, type Section } from '@/pages/landing/shared'

/** The nav's height: pages pad their first section by this much. */
export const NAV_H = 68

type Tone = 'light' | 'dark'

export function SiteNav({ current, tone = 'light', idle, className }: { current?: Section; tone?: Tone; idle?: boolean; className?: string }) {
  const [under, setUnder] = useState<Tone | null>(null)
  const [scrolled, setScrolled] = useState(false)

  /* What lies under the bar's midline decides its tone; any scroll at all gives it glass. */
  useEffect(() => {
    let raf = 0
    const read = () => {
      raf = 0
      setScrolled(window.scrollY > 6)
      const mid = NAV_H / 2
      let found: Tone | null = null
      for (const el of document.querySelectorAll<HTMLElement>('[data-nav-tone]')) {
        const r = el.getBoundingClientRect()
        if (r.top <= mid && r.bottom > mid) found = el.dataset.navTone === 'dark' ? 'dark' : 'light'
      }
      setUnder(found)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read)
    }
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  const dark = (under ?? tone) === 'dark'

  return (
    <header
      className={cn(
        'sticky top-0 z-50 transition-[background-color,box-shadow,color] duration-300',
        scrolled
          ? dark
            ? 'bg-[#0d0e10]/72 shadow-[0_1px_0_rgba(255,255,255,.07)] backdrop-blur-xl backdrop-saturate-150'
            : 'bg-white/70 shadow-[0_1px_0_rgba(18,19,22,.06),0_10px_30px_-24px_rgba(40,40,90,.35)] backdrop-blur-xl backdrop-saturate-150'
          : 'bg-transparent',
        className,
      )}
      style={{ height: NAV_H, marginBottom: -NAV_H }}
    >
      <div className="relative mx-auto flex h-full max-w-[1320px] items-center justify-between gap-6 px-6">
        <Link to="/" aria-label="Klar home" className="shrink-0 rounded-lg">
          <Wordmark dark={dark} intro idle={idle} />
        </Link>

        <nav aria-label="Site" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 md:flex">
          {siteNav.map((item) => {
            const here = item.id === current
            return (
              <Link
                key={item.id}
                to={item.to}
                aria-current={here ? 'page' : undefined}
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium transition-colors',
                  dark
                    ? here
                      ? 'bg-white/10 text-white ring-1 ring-white/12'
                      : 'text-white/65 hover:bg-white/[.07] hover:text-white'
                    : here
                      ? 'bg-[#121316]/[.06] text-[#121316] ring-1 ring-[#121316]/[.07]'
                      : 'text-[#121316]/65 hover:bg-[#121316]/[.05] hover:text-[#121316]',
                )}
              >
                {here && <span className="size-1.5 rounded-full" style={{ background: spectrum() }} />}
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="hidden items-center gap-5 md:flex">
          <a
            href={brand.repo}
            className={cn(
              'group hidden items-center gap-1 text-[13.5px] font-medium transition-colors lg:inline-flex',
              dark ? 'text-white/65 hover:text-white' : 'text-[#121316]/65 hover:text-[#121316]',
            )}
          >
            GitHub
            <ArrowUpRight size={14} className={cn('transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5', dark ? 'text-white/40' : 'text-[#121316]/40')} />
          </a>
          <Link
            to="/mcp"
            className="group inline-flex h-10 items-center gap-2 rounded-full pr-3.5 pl-5 text-[13.5px] font-medium text-white shadow-[0_10px_26px_-10px_rgba(79,90,255,.75),inset_0_1px_0_rgba(255,255,255,.25)] transition-transform hover:-translate-y-px"
            style={{ background: 'linear-gradient(100deg, #4f7cff, #7a5cff 70%, #9b6bff)' }}
          >
            Add to your assistant
            <ArrowRight size={15} className="transition-transform duration-300 group-hover:translate-x-0.5" />
          </Link>
        </div>

        <MobileMenu light={!dark} current={current} cta={{ label: 'Browse the charts', to: '/charts' }} className="md:hidden" />
      </div>
    </header>
  )
}
