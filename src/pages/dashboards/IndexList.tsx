import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Moon, Sun } from 'lucide-react'
import { dashboards } from '@/dashboards/registry'
import { cn } from '@/lib/cn'
import { SectionHead, shot } from '@/pages/landing/shared'

/**
 * Editorial index of all twelve products. Hovering or focusing a name swaps the
 * framed preview on the right; on small screens each row carries its own image.
 */
export function IndexList() {
  const [active, setActive] = useState(0)
  const d = dashboards[active]

  return (
    <section id="index" className="mx-auto max-w-[1320px] scroll-mt-6 px-6 pt-28 pb-10 sm:pt-36">
      <SectionHead title="The index">
        Twelve fictional companies, from a surgical clinic to a freight forwarder. Each screen is complete:
        navigation, believable data and at least two charts you won’t find in a chart library.
      </SectionHead>

      <div className="mt-16 grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] lg:gap-16">
        <ol className="border-t border-black/10" onMouseLeave={() => undefined}>
          {dashboards.map((item, i) => {
            const on = i === active
            return (
              <li key={item.slug} className="border-b border-black/10">
                <Link
                  to={`/d/${item.slug}`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  className="group flex items-center gap-4 py-3.5 outline-none sm:py-4"
                >
                  <span
                    className="size-2.5 shrink-0 rounded-full transition-transform duration-300"
                    style={{ background: item.accent, transform: on ? 'scale(1.4)' : 'scale(1)' }}
                  />
                  <span
                    className={cn(
                      'min-w-0 flex-1 truncate font-display text-[30px] leading-none font-semibold tracking-[-0.04em] transition-colors duration-200 sm:text-[38px]',
                      on ? 'text-[#121316]' : 'text-black/25 group-hover:text-black/60',
                    )}
                  >
                    {item.product}
                  </span>
                  <span
                    className={cn(
                      'hidden shrink-0 text-right text-[13.5px] transition-colors sm:block',
                      on ? 'text-black/60' : 'text-black/30',
                    )}
                  >
                    {item.title}
                  </span>
                  <ArrowUpRight
                    size={18}
                    className={cn('shrink-0 transition-all duration-200', on ? 'translate-x-0 opacity-100' : '-translate-x-1 opacity-0')}
                  />
                </Link>
                <div className={cn('pb-5 lg:hidden', !on && 'hidden')}>
                  <img src={shot(item, item.theme, '-sm')} alt="" loading="lazy" className="w-full rounded-xl ring-1 ring-black/10" />
                </div>
              </li>
            )
          })}
        </ol>

        <div className="hidden lg:block">
          <div className="sticky top-24">
            <div
              className="relative rounded-[24px] p-2.5 transition-[background] duration-500"
              style={{ background: `color-mix(in oklab, ${d.accent} 16%, #e4e4e7)` }}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-10 -z-10 rounded-full opacity-60 blur-3xl transition-[background] duration-500"
                style={{ background: `radial-gradient(closest-side, color-mix(in oklab, ${d.accent} 40%, transparent), transparent)` }}
              />
              <div className="relative overflow-hidden rounded-[16px] shadow-[0_30px_70px_-30px_rgba(20,20,30,.55)] ring-1 ring-black/5" style={{ aspectRatio: '16 / 10' }}>
                {dashboards.map((item, i) => (
                  <img
                    key={item.slug}
                    src={shot(item)}
                    alt={i === active ? `${item.product} ${item.title} dashboard` : ''}
                    loading={i < 3 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out"
                    style={{ opacity: i === active ? 1 : 0, transform: i === active ? 'scale(1)' : 'scale(1.015)' }}
                  />
                ))}
              </div>
            </div>

            <div className="mt-7 grid grid-cols-[1fr_auto] items-start gap-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] text-black/45">
                  {d.theme === 'dark' ? <Moon size={13} /> : <Sun size={13} />}
                  {d.category} · opens in {d.theme} mode
                </div>
                <p className="mt-2 max-w-[520px] text-[17px] leading-[1.55] text-[#121316]">{d.summary}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {d.highlights.map((h) => (
                    <span key={h} className="rounded-full border border-black/10 bg-white/60 px-2.5 py-1 text-[12.5px] text-black/60">
                      {h}
                    </span>
                  ))}
                </div>
              </div>
              <Link
                to={`/d/${d.slug}`}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#121316] px-4 text-[14px] font-medium text-white transition-transform hover:-translate-y-px"
              >
                <span className="size-2 rounded-full" style={{ background: d.accent }} />
                Open {d.product}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
