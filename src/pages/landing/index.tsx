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
import { INK, PAPER, useReveal } from './shared'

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
    <div ref={root} className="min-h-screen text-[#121316] selection:bg-[#121316] selection:text-white" style={{ background: PAPER }}>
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
    <footer className="mt-28 text-white sm:mt-36" style={{ background: INK }}>
      <div className="mx-auto max-w-[1320px] px-6 pt-24 pb-24">
        <Link to={to.atlas} className="group inline-flex items-end gap-4">
          <span className="font-display text-[56px] leading-[0.92] font-semibold tracking-[-0.05em] text-balance sm:text-[96px] lg:text-[128px]">
            Find your chart
          </span>
          <ArrowUpRight className="mb-3 size-10 shrink-0 text-white/40 transition-all duration-300 group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:text-white sm:size-16" />
        </Link>
        <p className="mt-6 max-w-[560px] text-[17px] leading-[1.6] text-white/55">
          All {counts.charts} in the atlas, live, filterable by what they answer. Or skip the browsing and ask:
        </p>
        <p className="mt-5 inline-flex items-center gap-3 rounded-2xl bg-white/[.06] px-4 py-3 text-[15px] text-white/85 ring-1 ring-white/10">
          <Sparkles size={15} className="shrink-0 text-white/40" />
          List Klar charts tagged funnel.
        </p>
      </div>
      <SiteFooter />
    </footer>
  )
}
