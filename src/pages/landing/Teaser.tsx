import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { bySlug } from '@/dashboards/registry'
import { to, useCatalog } from './data'
import { shot } from './shared'

const fan = ['halo', 'sentinel', 'fieldstone'].map((s) => bySlug[s]).filter(Boolean)

/** A modest door to the example dashboards: the charts, assembled into whole screens. */
export function Teaser() {
  const { counts } = useCatalog()
  return (
    <section className="mx-auto max-w-[1320px] px-6 pt-28 sm:pt-36">
      <Link
        to={to.dashboards}
        className="group grid items-center gap-10 overflow-hidden rounded-[28px] bg-[#e7e7ea] p-7 ring-1 ring-black/[.06] sm:p-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:p-14"
        data-reveal
      >
        <div>
          <p className="font-mono text-[12.5px] text-black/45">Examples</p>
          <h2 className="mt-4 font-display text-[40px] leading-[0.98] font-semibold tracking-[-0.045em] text-[#121316] sm:text-[52px]">
            {counts.dashboards} dashboards, built from these charts
          </h2>
          <p className="mt-5 max-w-[440px] text-[16px] leading-[1.6] text-black/55">
            Whole screens for fictional companies, from a surgical clinic to a freight forwarder. Open one to see the
            charts at work, or install it whole.
          </p>
          <span className="mt-8 inline-flex items-center gap-2 text-[15px] font-semibold text-[#121316]">
            <span className="border-b border-black/20 pb-0.5 transition-colors group-hover:border-black">See the dashboards</span>
            <ArrowUpRight size={16} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>

        <div className="relative mx-auto aspect-[16/11] w-full max-w-[620px]" aria-hidden>
          {fan.map((d, i) => (
            <img
              key={d.slug}
              src={shot(d, d.theme, '-sm')}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute w-[74%] rounded-[14px] bg-[#d9d9dd] shadow-[0_30px_60px_-28px_rgba(20,20,30,.55)] ring-1 ring-black/10 transition-transform duration-700 ease-[cubic-bezier(.2,.7,.2,1)]"
              style={{
                aspectRatio: '16 / 10',
                left: `${i * 13}%`,
                top: `${i * 15}%`,
                transform: `rotate(${(i - 1) * 3}deg)`,
                zIndex: i,
              }}
            />
          ))}
        </div>
      </Link>
    </section>
  )
}
