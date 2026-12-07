import type { CSSProperties, ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { shot } from '@/pages/landing/shared'
import { useModel, type AtlasGroup, type AtlasSet } from './atlas'
import { GlyphTile } from './cards'
import { KindGlyph } from './glyphs'
import { ALink, count, useAtlas } from './ui'

/**
 * /charts: the three groups as places to go, then the kinds. Nothing here is a
 * live chart, so the page costs no chart code; every tile leads to one that is.
 */
export function Overview() {
  const model = useModel()
  const [essentials, colls, products] = model.groups
  const set = essentials.sets[0]
  /* A spread across kinds rather than the first few of one. */
  const picks = spread(set, 8)

  return (
    <div className="@container flex flex-col gap-20 sm:gap-24">
      <Group group={essentials} no={1} id="essentials">
        <div className="grid gap-x-10 gap-y-8 rounded-[28px] bg-(--a-raise) p-5 ring-1 ring-(--a-line) sm:p-7 xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
          <div className="flex flex-col">
            <p className="text-[15.5px] leading-[1.6] text-(--a-2)">
              Lines, bars, rings, meters and sparklines, imported from one place and themed by tokens. If you are starting a screen, start here.
            </p>
            <code className="mt-5 w-fit max-w-full truncate rounded-lg bg-(--a-hover) px-2.5 py-1.5 font-mono text-[12px] text-(--a-2)">import {'{ … }'} from '@/components/charts'</code>
            <div className="mt-auto pt-7">
              <Cta to={set.path}>Browse all {set.charts.length}</Cta>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
            {picks.map((c) => (
              <GlyphTile key={c.id} chart={c} accent={set.accent} />
            ))}
          </div>
        </div>
      </Group>

      <Group group={colls} no={2} id="collections">
        <div className="grid gap-4 md:grid-cols-2">
          {colls.sets.map((s) => (
            <CollectionCard key={s.id} set={s} />
          ))}
        </div>
      </Group>

      <Group group={products} no={3} id="dashboards">
        <div className="grid gap-4 @[600px]:grid-cols-2 @[1100px]:grid-cols-3">
          {products.sets.map((s) => (
            <ProductCard key={s.id} set={s} />
          ))}
        </div>
      </Group>

      <section id="kinds" aria-labelledby="h-kinds">
        <Head no={4} id="h-kinds" title="Browse by kind" count={`${model.kinds.length} kinds`}>
          Not how a chart is drawn but what it is for. Pick the question you are trying to answer.
        </Head>
        <div className="mt-8 grid gap-px overflow-hidden rounded-[22px] bg-(--a-line) ring-1 ring-(--a-line) @[600px]:grid-cols-2 @[1100px]:grid-cols-3">
          {model.kinds.map((k) => (
            <ALink key={k.id} to={k.path} className="group flex items-center gap-4 bg-(--a-bg) p-4 transition-colors hover:bg-(--a-raise) sm:p-5">
              <span className="grid h-14 w-[76px] shrink-0 place-items-center rounded-xl bg-(--a-hover) text-(--a-fg)">
                <KindGlyph kind={k.id} className="w-12" accent="var(--a-fg)" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="font-display text-[18px] font-semibold tracking-[-0.025em]">{k.label}</span>
                  <span className="num text-[12.5px] text-(--a-3)">{k.charts.length}</span>
                </span>
                <span className="mt-0.5 block text-[13.5px] leading-snug text-(--a-2)">{k.question}</span>
              </span>
              <ArrowRight size={16} className="shrink-0 text-(--a-4) transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-(--a-fg)" />
            </ALink>
          ))}
          {/* Fill the last row so the hairline grid closes cleanly. */}
          <span aria-hidden className="hidden bg-(--a-bg) @[600px]:block @[1100px]:col-span-2" />
        </div>
      </section>
    </div>
  )
}

function spread(set: AtlasSet, n: number) {
  const byKind = new Map<string, typeof set.charts>()
  set.charts.forEach((c) => byKind.set(c.kind, [...(byKind.get(c.kind) ?? []), c]))
  const lists = [...byKind.values()]
  const out: typeof set.charts = []
  for (let i = 0; out.length < n && lists.some((l) => l[i]); i++) lists.forEach((l) => l[i] && out.length < n && out.push(l[i]))
  return out
}

function Head({ no, id, title, count: n, children }: { no: number; id: string; title: string; count: string; children: ReactNode }) {
  return (
    <header className="grid gap-x-10 gap-y-3 border-t border-(--a-line-2) pt-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)] xl:items-end">
      <div className="flex items-start gap-4">
        <span className="mt-[9px] font-mono text-[12.5px] text-(--a-3) sm:mt-[13px]">{String(no).padStart(2, '0')}</span>
        <h2 id={id} className="font-display text-[34px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[46px]">
          {title}
          <sup className="ml-2.5 align-super font-sans text-[14px] font-medium tracking-normal whitespace-nowrap text-(--a-3) sm:text-[15px]">{n}</sup>
        </h2>
      </div>
      <p className="text-[15.5px] leading-[1.55] text-(--a-2) xl:text-right">{children}</p>
    </header>
  )
}

function Group({ group, no, id, children }: { group: AtlasGroup; no: number; id: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`h-${id}`}>
      <Head no={no} id={`h-${id}`} title={group.label} count={count(group.count)}>
        {group.blurb}
      </Head>
      <div className="mt-8">{children}</div>
    </section>
  )
}

function Cta({ to, children }: { to: string; children: ReactNode }) {
  return (
    <ALink to={to} className="group inline-flex h-11 items-center gap-2 rounded-xl bg-(--a-solid) px-4.5 text-[14.5px] font-semibold text-(--a-solid-fg) transition-transform hover:-translate-y-px">
      {children}
      <ArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" />
    </ALink>
  )
}

function CollectionCard({ set }: { set: AtlasSet }) {
  const empty = set.charts.length === 0
  return (
    <article className="flex flex-col rounded-[24px] bg-(--a-raise) p-5 ring-1 ring-(--a-line) sm:p-6" style={{ '--g': set.accent } as CSSProperties}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2.5 font-display text-[26px] leading-none font-semibold tracking-[-0.035em]">
            <span className="size-2.5 rounded-full" style={{ background: set.accent }} />
            <ALink to={set.path} className="decoration-(--a-4) decoration-1 underline-offset-4 hover:underline">
              {set.label}
            </ALink>
            <span className="num font-sans text-[13.5px] font-medium tracking-normal text-(--a-3)">{set.charts.length}</span>
          </h3>
          <p className="mt-2.5 max-w-[440px] text-[14.5px] leading-[1.5] text-(--a-2)">{set.blurb}</p>
        </div>
        <ALink
          to={set.path}
          aria-label={`Open ${set.label}`}
          className="group grid size-10 shrink-0 place-items-center rounded-full text-(--a-2) ring-1 ring-(--a-line-2) transition-colors hover:bg-(--a-solid) hover:text-(--a-solid-fg) hover:ring-transparent"
        >
          <ArrowRight size={16} />
        </ALink>
      </div>
      {empty ? (
        <p className="mt-6 rounded-xl border border-dashed border-(--a-line-2) px-4 py-6 text-center text-[13.5px] text-(--a-3)">Charts are on their way.</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
          {set.charts.slice(0, 4).map((c) => (
            <GlyphTile key={c.id} chart={c} accent={set.accent} />
          ))}
        </div>
      )}
    </article>
  )
}

function ProductCard({ set }: { set: AtlasSet }) {
  const { mode } = useAtlas()
  const d = set.product!
  const theme = mode === 'native' ? d.theme : mode
  return (
    <ALink
      to={set.path}
      className={cn('group flex flex-col overflow-hidden rounded-[22px] bg-(--a-raise) ring-1 ring-(--a-line) transition-shadow duration-200 hover:ring-(--a-line-2)')}
    >
      <span className="relative block overflow-hidden" style={{ aspectRatio: '16 / 8.4', background: theme === 'dark' ? '#101114' : '#e9e9ec' }}>
        <img
          src={shot(d, theme, '-sm')}
          alt=""
          loading="lazy"
          decoding="async"
          width={800}
          height={500}
          className="absolute inset-x-0 top-0 w-full scale-[1.025] transition-transform duration-500 ease-out group-hover:scale-[1.05]"
        />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-(--a-line)" />
      </span>
      <span className="flex flex-1 flex-col p-4 sm:p-5">
        <span className="flex items-center gap-2.5">
          <span className="size-2.5 rounded-full" style={{ background: set.accent }} />
          <span className="font-display text-[20px] leading-none font-semibold tracking-[-0.03em]">{set.label}</span>
          <span className="num text-[13px] text-(--a-3)">{set.charts.length}</span>
          <ArrowRight size={16} className="ml-auto text-(--a-4) transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-(--a-fg)" />
        </span>
        <span className="mt-2 line-clamp-2 text-[13.5px] leading-[1.5] text-(--a-2)">{set.charts.map((c) => c.name).join(' · ')}</span>
      </span>
    </ALink>
  )
}
