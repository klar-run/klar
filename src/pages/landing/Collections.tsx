import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { groups, hasPlate, to, useCatalog, type Group } from './data'
import { Plate, PlateCrop } from './plates'
import { GlassHead, NIGHT, Wash, glassCard } from './glass'
import { spectrum } from './shared'

/* Plates that read better cropped to their drawing when shown small. */
const CROPS: Record<string, [number, number, number, number]> = {
  'tech-chord': [0.27, 0.1, 0.46, 0.9],
  'sci-kaplan-meier': [0.03, 0.27, 0.94, 0.58],
}

const SHOW = 9

/** The collections as catalogue spreads: copy and the full list on the left, plates on the right. */
export function Collections() {
  const { chartsIn, bespoke } = useCatalog()
  const parts = [
    ...groups.map((g) => ({ id: g.id, label: g.label, n: chartsIn(g).length, color: g.accent, href: to.collection(g.id) })),
    { id: 'dashboards', label: 'In dashboards', n: bespoke.length, color: spectrum(), href: to.dashboards },
  ].filter((p) => p.n > 0)
  return (
    <section id="collections" className="relative mx-auto max-w-[1320px] scroll-mt-20 px-6 pt-28 sm:pt-36">
      <Wash className="top-10 -left-40 h-[520px] w-[720px]" />
      <GlassHead title="Every field, drawn in one hand">
        Grouped by the field they come from, sharing one set of tokens, so a candlestick sits next to a survival
        curve without looking borrowed. Each chart installs on its own.
      </GlassHead>

      {/* The library as a proportional bar: every collection, sized by its count */}
      <nav aria-label="Collections" className={cn('mt-14 rounded-[22px] p-5 sm:p-6', glassCard)} data-reveal>
        <div className="flex h-2 gap-1">
          {parts.map((p) => (
            <Link key={p.id} to={p.href} aria-label={`${p.label}, ${p.n} charts`} className="group relative rounded-full" style={{ flex: `${p.n} 1 0`, background: p.color }}>
              <span className="absolute inset-0 rounded-full opacity-0 blur-md transition-opacity duration-300 group-hover:opacity-70" style={{ background: p.color }} />
            </Link>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:flex lg:justify-between">
          {parts.map((p) => (
            <Link key={p.id} to={p.href} className="flex items-center gap-2 text-[13.5px] text-[#121316]/60 transition-colors hover:text-[#121316]">
              <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
              <span className="truncate">{p.label}</span>
              <span className="font-mono text-[12px] text-[#121316]/40 tabular-nums">{p.n}</span>
            </Link>
          ))}
        </div>
      </nav>

      <div className="mt-10 sm:mt-14">
        {groups.map((g) => (
          <Spread key={g.id} group={g} />
        ))}
      </div>
    </section>
  )
}

function Spread({ group: g }: { group: Group }) {
  const list = useCatalog().chartsIn(g)
  const plates = g.plates.filter(hasPlate)
  const dark = g.theme === 'dark'
  const more = list.length - SHOW

  return (
    <article className="grid gap-10 border-t border-[#121316]/[.08] py-12 sm:py-16 lg:grid-cols-12 lg:gap-12">
      <div className="flex flex-col lg:col-span-4" data-reveal>
        <h3 className="flex items-center gap-4 font-display text-[48px] leading-[0.98] font-semibold tracking-[-0.04em] text-[#121316] sm:text-[62px]">
          <span className="size-3.5 shrink-0 rounded-full sm:size-4" style={{ background: g.accent, boxShadow: `0 0 0 6px color-mix(in oklab, ${g.accent} 16%, transparent)` }} />
          {g.label}
          <span className="self-start pt-2 font-mono text-[13px] font-normal tracking-normal text-[#121316]/40 tabular-nums sm:pt-3">{list.length}</span>
        </h3>
        <p className="mt-5 max-w-[420px] text-[16px] leading-[1.6] text-black/55">{g.blurb}</p>

        {list.length > 0 ? (
          <ul className="mt-7 flex flex-wrap gap-1.5">
            {list.slice(0, SHOW).map((c) => (
              <li key={c.id}>
                <Link
                  to={to.chart(c.id)}
                  className="inline-flex h-8 items-center rounded-full bg-white/70 px-3 text-[13px] text-[#121316]/65 shadow-[0_6px_16px_-12px_rgba(40,40,100,.4)] ring-1 ring-[#121316]/[.07] backdrop-blur transition-all hover:bg-white hover:text-[#121316] hover:ring-[#121316]/15"
                >
                  {c.name}
                </Link>
              </li>
            ))}
            {more > 0 && (
              <li>
                <Link to={to.collection(g.id)} className="inline-flex h-8 items-center rounded-full px-3 text-[13px] text-black/45 hover:text-black">
                  +{more} more
                </Link>
              </li>
            )}
          </ul>
        ) : (
          <p className="mt-7 text-[14px] text-black/40">New charts are being drawn for this collection.</p>
        )}

        <Link
          to={to.collection(g.id)}
          className="group mt-8 inline-flex items-center gap-2 self-start text-[15px] font-semibold text-[#121316] lg:mt-auto lg:pt-8"
        >
          <span className="border-b border-black/20 pb-0.5 transition-colors group-hover:border-black">Open {g.label}</span>
          <ArrowUpRight size={16} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </div>

      <Link
        to={to.collection(g.id)}
        aria-label={`Open the ${g.label} collection`}
        className={cn(
          'group relative block overflow-hidden rounded-[30px] p-5 sm:p-8 lg:col-span-8 lg:p-10',
          dark ? 'ring-1 ring-white/10' : 'ring-1 ring-white shadow-[0_30px_80px_-40px_rgba(40,40,110,.35)]',
        )}
        style={{
          background: dark
            ? `radial-gradient(110% 90% at 100% 0%, color-mix(in oklab, ${g.accent} 34%, ${NIGHT}), ${NIGHT} 64%)`
            : `linear-gradient(160deg, rgba(255,255,255,.75), rgba(255,255,255,.2) 55%), radial-gradient(120% 100% at 100% 0%, color-mix(in oklab, ${g.accent} 26%, #eef0fb), color-mix(in oklab, #a996ff 10%, #eef0f8) 66%)`,
        }}
      >
        <Composition group={g} plates={plates} />
      </Link>
    </article>
  )
}

/** Two plates, layered: a wide lead and a smaller second that overlaps its corner. Essentials gets a grid. */
function Composition({ group: g, plates }: { group: Group; plates: string[] }) {
  const t = g.theme
  const shadow = t === 'dark' ? 'shadow-[0_40px_80px_-30px_rgba(0,0,0,.9)] ring-1 ring-white/10' : 'shadow-[0_30px_70px_-30px_rgba(20,20,30,.45)] ring-1 ring-black/[.06]'
  const lift = 'transition-transform duration-700 ease-[cubic-bezier(.2,.7,.2,1)]'

  if (plates.length === 0) return <div className="aspect-[16/9]" />

  if (g.id === 'essentials') {
    const [a, b, c, d] = plates
    return (
      <div className="grid grid-cols-2 items-start gap-3 sm:gap-5">
        <div className="flex flex-col gap-3 sm:gap-5">
          {a && <Plate id={a} theme={t} className={cn(shadow, lift, 'group-hover:-translate-y-1')} />}
          {c && <Plate id={c} theme={t} className={cn(shadow, lift, 'group-hover:-translate-y-0.5')} />}
        </div>
        <div className="flex flex-col gap-3 pt-10 sm:gap-5 sm:pt-16">
          {b && <Plate id={b} theme={t} className={cn(shadow, lift, 'group-hover:-translate-y-1.5')} />}
          {d && <Plate id={d} theme={t} className={cn(shadow, lift, 'group-hover:-translate-y-1')} />}
        </div>
      </div>
    )
  }

  const [lead, second] = plates
  const crop = second ? CROPS[second] : undefined
  return (
    <div className="relative">
      <Plate id={lead} theme={t} className={cn('w-[90%]', shadow, lift, 'group-hover:-translate-y-1')} />
      {second && (
        <div className={cn('relative ml-auto -mt-[14%] hidden w-[46%] sm:block', lift, 'group-hover:-translate-y-2.5')}>
          {crop ? (
            <PlateCrop id={second} theme={t} rect={crop} size="" className={cn('rounded-[16px]', shadow)} />
          ) : (
            <Plate id={second} theme={t} className={shadow} />
          )}
        </div>
      )}
    </div>
  )
}
