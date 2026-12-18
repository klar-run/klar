import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { dashboards } from '@/dashboards/registry'
import { SiteFooter } from '@/pages/landing/Footer'
import { INK, PAPER, useReveal } from '@/pages/landing/shared'
import { SiteNav } from '@/components/site/SiteNav'
import { Compare } from './Compare'
import { Grid } from './Grid'
import { DashboardsHero } from './Hero'
import { IndexList } from './IndexList'

export default function DashboardsPage() {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)
  useEffect(() => {
    document.title = 'Example dashboards — Klar'
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView()
  }, [])

  return (
    <div ref={root} className="min-h-screen text-[#121316] selection:bg-[#121316] selection:text-white" style={{ background: PAPER }}>
      <SiteNav current="dashboards" />
      <DashboardsHero />
      <IndexList />
      <Compare />
      <Grid />
      <Closing />
    </div>
  )
}

function Closing() {
  const first = dashboards[0]
  return (
    <footer data-nav-tone="dark" className="mt-28 text-white sm:mt-36" style={{ background: INK }}>
      <div className="mx-auto max-w-[1320px] px-6 pt-24 pb-24">
        <Link to={`/d/${first.slug}`} className="group inline-flex items-end gap-4">
          <span className="font-display text-[56px] leading-[0.92] font-semibold tracking-[-0.05em] sm:text-[96px] lg:text-[128px]">
            Start with {first.product}
          </span>
          <ArrowUpRight className="mb-3 size-10 shrink-0 text-white/40 transition-all duration-300 group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:text-white sm:size-16" />
        </Link>
        <p className="mt-6 max-w-[520px] text-[17px] leading-[1.6] text-white/55">
          Then flip through the other {dashboards.length - 1} without leaving the keyboard.
        </p>
        <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-[14px] text-white/60">
          <Shortcut keys={['[', ']']}>previous and next dashboard</Shortcut>
          <Shortcut keys={['⇧', 'T']}>switch theme</Shortcut>
          <Shortcut keys={['Esc']}>back to this page</Shortcut>
        </div>
      </div>
      <SiteFooter />
    </footer>
  )
}

function Shortcut({ keys, children }: { keys: string[]; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="inline-flex gap-1">
        {keys.map((k) => (
          <kbd key={k} className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-white/10 px-2 font-sans text-[12.5px] text-white ring-1 ring-white/15">
            {k}
          </kbd>
        ))}
      </span>
      {children}
    </span>
  )
}
