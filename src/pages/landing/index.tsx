import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import { CloseUps } from './CloseUps'
import { Collections } from './Collections'
import { to, useCatalog } from './data'
import { SiteFooter } from './Footer'
import { GetKlar } from './GetKlar'
import { Hero } from './Hero'
import { Kit } from './Kit'
import { Live } from './Live'
import { Teaser } from './Teaser'
import { UseWithAI } from './UseWithAI'
import { useReveal } from './shared'
import { AURORA, GLASS_BG, NIGHT } from './glass'
import { SiteNav } from '@/components/site/SiteNav'

export default function Landing() {
  const root = useRef<HTMLDivElement>(null)
  const { counts } = useCatalog()
  useReveal(root)
  useEffect(() => {
    document.title = `Klar — ${counts.charts} hand-drawn charts for React`
  }, [counts.charts])
  useEffect(() => {
    // Honour in-page anchors on first load (the SPA mounts after the browser tries).
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView()
  }, [])

  return (
    <div ref={root} className="min-h-screen overflow-x-clip text-[#121316] selection:bg-[#7c5cff] selection:text-white" style={{ background: GLASS_BG }}>
      <SiteNav idle />
      <Hero />
      <Collections />
      <CloseUps />
      <Live />
      <Kit />
      <UseWithAI />
      <GetKlar />
      <Teaser />
      <Closing />
    </div>
  )
}

function Closing() {
  const { counts } = useCatalog()
  return (
    <footer data-nav-tone="dark" className="relative isolate mt-28 overflow-hidden text-white sm:mt-36" style={{ background: NIGHT }}>
      {/* The hero's light, seen at night */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 right-[-10%] h-[520px] w-[900px] rounded-full opacity-40 blur-[120px]" style={{ background: AURORA }} />
        <div className="absolute inset-x-0 top-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.25), transparent)' }} />
      </div>
      <div className="mx-auto max-w-[1320px] px-6 pt-20 pb-20 sm:pt-24">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="max-w-[560px] font-display text-[26px] leading-[1.2] font-semibold tracking-[-0.03em] text-white sm:text-[32px]">
              All {counts.charts} in the atlas, live, filterable by what they answer.
            </p>
            <p className="mt-5 inline-flex items-center gap-3 rounded-full bg-white/[.06] px-5 py-3 text-[15px] text-white/85 ring-1 ring-white/12 backdrop-blur">
              <Sparkles size={15} className="shrink-0 text-[#a996ff]" />
              Or skip the browsing and ask: List Klar charts tagged funnel.
            </p>
          </div>
          <Link
            to={to.atlas}
            className="group inline-flex h-12 shrink-0 items-center gap-2 self-start rounded-full bg-white pr-4 pl-6 text-[15px] font-medium text-[#121316] transition-transform hover:-translate-y-px lg:self-auto"
          >
            Open the chart atlas
            <ArrowUpRight size={16} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>
      </div>
      <SiteFooter />
    </footer>
  )
}
