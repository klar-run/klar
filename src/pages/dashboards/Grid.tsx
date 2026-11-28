import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { dashboards } from '@/dashboards/registry'
import { to, useCatalog } from '@/pages/landing/data'
import { SectionHead, shot } from '@/pages/landing/shared'

/** All twelve, each with the charts it was drawn around, linked into the atlas. */
export function Grid() {
  const { chartsFor } = useCatalog()
  return (
    <section id="all" className="mx-auto max-w-[1320px] scroll-mt-6 px-6 pt-28 sm:pt-36">
      <SectionHead eyebrow="The charts inside" title="Every screen, and what it’s made of">
        Each dashboard was drawn around a few signature charts. All of them are in the atlas, live, and install on
        their own without the rest of the screen.
      </SectionHead>

      <div className="mt-14 grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
        {dashboards.map((d) => {
          const list = chartsFor(d.slug)
          return (
            <article key={d.slug} className="flex min-w-0 flex-col" data-reveal>
              <Link to={to.dashboard(d.slug)} className="group block">
                <div className="overflow-hidden rounded-[16px] bg-[#e4e4e7] ring-1 ring-black/10" style={{ aspectRatio: '16 / 10' }}>
                  <img
                    src={shot(d, d.theme, '-sm')}
                    alt={`${d.product} ${d.title} dashboard`}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(.2,.7,.2,1)] group-hover:scale-[1.025]"
                  />
                </div>
                <div className="mt-5 flex items-baseline justify-between gap-4">
                  <h3 className="flex items-center gap-2.5 font-display text-[24px] font-semibold tracking-[-0.035em] text-[#121316]">
                    <span className="size-2.5 rounded-full" style={{ background: d.accent }} />
                    {d.product}
                  </h3>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[13px] text-black/45 transition-colors group-hover:text-black">
                    {d.title}
                    <ArrowUpRight size={14} />
                  </span>
                </div>
              </Link>
              <p className="mt-2 text-[14.5px] leading-relaxed text-black/55">{d.summary}</p>
              {list.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={`Charts in ${d.product}`}>
                  {list.map((c) => (
                    <li key={c.id}>
                      <Link
                        to={to.chart(c.id)}
                        className="inline-flex h-7 items-center rounded-full border border-black/10 bg-white/60 px-2.5 text-[12.5px] text-black/60 transition-colors hover:border-black/25 hover:bg-white hover:text-black"
                      >
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
