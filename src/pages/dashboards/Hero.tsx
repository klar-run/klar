import { Link } from 'react-router'
import { ArrowDown } from 'lucide-react'
import { dashboards } from '@/dashboards/registry'
import { INK, SiteHeader, shot, useOnScreen } from '@/pages/landing/shared'

/* Five columns of dashboards on a tilted plane, drifting at different speeds. */
const columns = [0, 1, 2, 3, 4].map((c) =>
  Array.from({ length: 5 }, (_, i) => dashboards[(c * 5 + i * 7 + c) % dashboards.length]),
)
const speeds = [74, 92, 66, 84, 98]

export function DashboardsHero() {
  const [section, onScreen] = useOnScreen<HTMLElement>()
  return (
    <section ref={section} className="relative isolate h-[100svh] min-h-[760px] overflow-hidden text-white" style={{ background: INK }}>
      <div aria-hidden className="absolute inset-0 -z-10 [perspective:2200px]">
        <div
          className="absolute top-1/2 left-1/2 flex gap-7"
          style={{ width: 2600, transform: 'translate(-34%, -50%) rotateX(38deg) rotateZ(-18deg) rotateY(6deg)', transformStyle: 'preserve-3d' }}
        >
          {columns.map((col, ci) => (
            <div key={ci} className="w-[500px] shrink-0" style={{ marginTop: ci % 2 ? -260 : 0 }}>
              <div
                className="flex flex-col gap-7 will-change-transform motion-reduce:!animate-none"
                style={{ animation: `${ci % 2 ? 'wall-down' : 'wall-up'} ${speeds[ci]}s linear infinite`, animationPlayState: onScreen ? 'running' : 'paused' }}
              >
                {[...col, ...col].map((d, i) => (
                  <img
                    key={i}
                    src={shot(d, d.theme, '-sm')}
                    alt=""
                    decoding="async"
                    className="block w-full rounded-[14px] bg-[#1a1b1e] shadow-[0_30px_60px_-20px_rgba(0,0,0,.8)] ring-1 ring-white/10"
                    style={{ aspectRatio: '16 / 10' }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(120% 90% at 85% 10%, transparent 20%, ${INK}cc 55%, ${INK} 78%), linear-gradient(180deg, ${INK} 0%, ${INK}99 9%, transparent 26%, transparent 55%, ${INK} 96%)`,
          }}
        />
      </div>

      <SiteHeader current="dashboards" cta={{ label: `Open ${dashboards[0].product}`, to: `/d/${dashboards[0].slug}` }} />

      <div className="absolute inset-x-0 bottom-0">
        <div className="mx-auto max-w-[1320px] px-6 pb-10">
          <p className="mb-6 font-mono text-[12.5px] tracking-tight text-white/45">Klar / Example dashboards</p>
          <h1 className="max-w-[980px] font-display text-[52px] leading-[0.94] font-semibold tracking-[-0.05em] text-balance sm:text-[84px] lg:text-[112px]">
            Twelve dashboards for products that don’t exist yet
          </h1>
          <div className="mt-8 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <p className="max-w-[520px] text-[17px] leading-[1.6] text-white/60">
              Whole screens built from the chart library, each for a fictional company with its own data and voice.
              Open one, flip it to dark, install it whole or take the charts you need.
            </p>
            <a
              href="#index"
              className="inline-flex h-12 shrink-0 items-center gap-2 self-start rounded-xl bg-white px-5 text-[15px] font-semibold text-[#121316] transition-transform hover:-translate-y-px md:self-auto"
            >
              See all twelve
              <ArrowDown size={16} />
            </a>
          </div>

          <nav aria-label="Dashboards" className="mt-12 grid grid-cols-6 gap-x-2 gap-y-4 lg:grid-cols-12">
            {dashboards.map((d) => (
              <Link key={d.slug} to={`/d/${d.slug}`} className="group flex flex-col gap-2.5">
                <span
                  className="h-1.5 rounded-full transition-all duration-300 group-hover:h-2.5 group-focus-visible:h-2.5"
                  style={{ background: d.accent, boxShadow: `0 0 24px -4px ${d.accent}` }}
                />
                <span className="truncate text-[12.5px] text-white/45 transition-colors group-hover:text-white">{d.product}</span>
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </section>
  )
}
