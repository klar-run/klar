import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { groups, hasPlate, to, useCatalog, type Group } from './data'
import { Plate, PlateCrop } from './plates'

/* Plates that read better cropped to their drawing when shown small. */
const CROPS: Record<string, [number, number, number, number]> = {
  'tech-chord': [0.27, 0.1, 0.46, 0.9],
  'sci-kaplan-meier': [0.03, 0.27, 0.94, 0.58],
}
import { SectionHead } from './shared'

const SHOW = 9

/** The collections as catalogue spreads: copy and the full list on the left, plates on the right. */
export function Collections() {
  const { counts } = useCatalog()
  return (
    <section id="collections" className="mx-auto max-w-[1320px] scroll-mt-6 px-6 pt-28 sm:pt-36">
      <SectionHead eyebrow={`${counts.collections} collections · ${counts.kinds} kinds of question`} title="Every field, drawn in one hand">
        Grouped by the field they come from, sharing one set of tokens, so a candlestick sits next to a survival
        curve without looking borrowed. Each chart installs on its own.
      </SectionHead>

      <div className="mt-16 sm:mt-20">
        {groups.map((g, i) => (
          <Spread key={g.id} group={g} index={i} />
        ))}
      </div>
    </section>
  )
}

function Spread({ group: g, index }: { group: Group; index: number }) {
  const list = useCatalog().chartsIn(g)
  const plates = g.plates.filter(hasPlate)
  const dark = g.theme === 'dark'
  const more = list.length - SHOW

  return (
    <article className="grid gap-10 border-t border-black/10 py-12 sm:py-16 lg:grid-cols-12 lg:gap-12">
      <div className="flex flex-col lg:col-span-4" data-reveal>
        <div className="flex items-center justify-between font-mono text-[12.5px] text-black/40 tabular-nums">
          <span>{String(index + 1).padStart(2, '0')}</span>
          <span>
            {list.length} {list.length === 1 ? 'chart' : 'charts'}
          </span>
        </div>
        <h3 className="mt-6 flex items-center gap-4 font-display text-[52px] leading-[0.95] font-semibold tracking-[-0.05em] text-[#121316] sm:text-[68px]">
          <span className="size-3.5 shrink-0 rounded-full sm:size-4" style={{ background: g.accent, boxShadow: `0 0 0 6px color-mix(in oklab, ${g.accent} 16%, transparent)` }} />
          {g.label}
        </h3>
        <p className="mt-5 max-w-[420px] text-[16px] leading-[1.6] text-black/55">{g.blurb}</p>

        {list.length > 0 ? (
          <ul className="mt-7 flex flex-wrap gap-1.5">
            {list.slice(0, SHOW).map((c) => (
              <li key={c.id}>
                <Link
                  to={to.chart(c.id)}
                  className="inline-flex h-8 items-center rounded-full border border-black/10 bg-white/60 px-3 text-[13px] text-black/65 transition-colors hover:border-black/25 hover:bg-white hover:text-black"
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
        className={cn('group relative block overflow-hidden rounded-[28px] p-5 sm:p-8 lg:col-span-8 lg:p-10', dark ? 'ring-1 ring-black/40' : 'ring-1 ring-black/[.06]')}
        style={{
          background: dark
            ? `radial-gradient(120% 90% at 100% 0%, color-mix(in oklab, ${g.accent} 26%, #121316), #121316 62%)`
            : `radial-gradient(120% 90% at 100% 0%, color-mix(in oklab, ${g.accent} 20%, #ececef), #e6e6e9 62%)`,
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
