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
        className="group relative isolate grid items-center gap-10 overflow-hidden rounded-[32px] p-7 shadow-[0_40px_100px_-50px_rgba(40,40,120,.45)] ring-1 ring-white sm:p-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:p-14"
        style={{ background: 'linear-gradient(160deg, rgba(255,255,255,.85), rgba(255,255,255,.25) 60%), radial-gradient(90% 120% at 100% 100%, rgba(25,198,220,.28), transparent 60%), radial-gradient(80% 100% at 70% 0%, rgba(143,107,255,.30), transparent 60%), #eef0fa' }}
        data-reveal
      >
        <div>
          <h2 className="font-display text-[40px] leading-[1.02] font-semibold tracking-[-0.035em] text-[#121316] sm:text-[52px]">
            {counts.dashboards} dashboards, built from these charts
          </h2>
          <p className="mt-5 max-w-[440px] text-[16px] leading-[1.6] text-black/55">
            Whole screens for fictional companies, from a surgical clinic to a freight forwarder. Open one to see the
            charts at work, or install it whole.
          </p>
          <span className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-[#121316] pr-4 pl-6 text-[15px] font-medium text-white shadow-[0_12px_30px_-12px_rgba(18,19,22,.6)] transition-transform group-hover:-translate-y-px">
            See the dashboards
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
              className="absolute w-[74%] rounded-[16px] bg-[#d9d9dd] shadow-[0_30px_60px_-28px_rgba(30,30,90,.55)] ring-4 ring-white/70 transition-transform duration-700 ease-[cubic-bezier(.2,.7,.2,1)]"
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
