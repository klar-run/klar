import { useContext, useEffect, type CSSProperties, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { ChartMeta, Source } from './meta'
import { ROOT, criticalSources, groupByGroup, isKind, kindById, useModel, type AtlasSet, type Model } from './atlas'
import { isReady, prefetch, useReady } from './loaders'
import { SpecimenGrid } from './Specimen'
import { ALink, CopyText, Kicker, SkeletonCtx, count } from './ui'

/** Hold the page back until its first charts are in (the old page stays up meanwhile). */
export function useGate(sources: Source[]) {
  const skeleton = useContext(SkeletonCtx)
  if (!skeleton) useReady(sources)
}

/** Warm the page a reader is most likely to open next, once this one is quiet. */
function useIdlePrefetch(sources: Source[]) {
  const key = sources.join(',')
  useEffect(() => {
    if (!key || isReady(sources)) return
    const go = () => prefetch(sources)
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(go, { timeout: 4000 })
      return () => cancelIdleCallback(id)
    }
    const t = setTimeout(go, 1500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

/* ------------------------------------------------------------------ */
/*  /charts/:set                                                      */
/* ------------------------------------------------------------------ */

export function SetPage() {
  const { set: id } = useParams()
  const model = useModel()
  const set = id ? model.setById.get(id) : undefined
  if (!set) return <NotFound what="collection" />
  return <SetView key={set.id} set={set} model={model} />
}

function SetView({ set, model }: { set: AtlasSet; model: Model }) {
  useGate(criticalSources(set.charts))
  const listed = model.sets
  const i = listed.findIndex((s) => s.id === (set.parent ?? set.id))
  const prev = listed[i - 1]
  const next = listed[i + 1]
  useIdlePrefetch(next ? criticalSources(next.charts) : [])

  const group = model.groups.find((g) => g.id === set.group)!
  const essentials = set.id === 'essentials' || !!set.parent
  /* A long set reads better in chapters; a short one as a single sheet. */
  const chapters =
    set.charts.length > 12
      ? model.kinds.map((k) => ({ k, charts: set.charts.filter((c) => c.kind === k.id) })).filter((c) => c.charts.length > 0)
      : null

  return (
    <div style={{ '--g': set.accent } as CSSProperties}>
      <PageHead
        kicker={
          <>
            <span>{group.label}</span>
            {set.product && <span className="text-(--a-4)">/</span>}
            {set.product && <span>{set.product.title}</span>}
          </>
        }
        title={set.label}
        dot={set.group === 'essentials' ? undefined : set.accent}
        n={set.charts.length}
        blurb={set.blurb}
      >
        {set.importPath && <CopyText text={`import { … } from '${set.importPath}'`} label="Copy import" className="ml-0 h-9 rounded-lg bg-(--a-hover) px-3 text-[12px] text-(--a-2)" />}
        {set.product && (
          <Link
            to={`/d/${set.product.slug}`}
            className="group inline-flex h-9 items-center gap-1.5 rounded-lg bg-(--a-solid) px-3.5 text-[13.5px] font-semibold text-(--a-solid-fg)"
          >
            Open the {set.label} dashboard
            <ArrowUpRight size={15} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        )}
      </PageHead>

      {essentials && <Slices model={model} current={set.id} />}

      {set.charts.length === 0 ? (
        <Empty title={`${set.label} is being drawn`}>
          This collection has no charts yet. They will appear here as they land; nothing else on the page needs to change.
        </Empty>
      ) : chapters ? (
        <>
          <nav aria-label="On this page" className="scrollbar-none -mx-4 mt-8 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {chapters.map(({ k, charts }) => (
              <ALink key={k.id} to={`${set.path}#k-${k.id}`} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] text-(--a-2) ring-1 ring-(--a-line) transition-colors hover:bg-(--a-hover) hover:text-(--a-fg)">
                {k.label}
                <span className="num text-[12px] text-(--a-3)">{charts.length}</span>
              </ALink>
            ))}
          </nav>
          <div className="mt-12 flex flex-col gap-20">
            {chapters.map(({ k, charts }) => (
              <Chapter key={k.id} id={`k-${k.id}`} title={k.label} note={k.question} n={charts.length}>
                <SpecimenGrid charts={charts} context="set" />
              </Chapter>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-12">
          <SpecimenGrid charts={set.charts} context="set" />
        </div>
      )}

      <Pager
        prev={prev && { to: prev.path, label: prev.label, hint: count(prev.charts.length), accent: prev.accent }}
        next={next && { to: next.path, label: next.label, hint: count(next.charts.length), accent: next.accent }}
      />
    </div>
  )
}

function Slices({ model, current }: { model: Model; current: string }) {
  const items = ['essentials', 'kit', 'basic'].map((id) => model.setById.get(id)!)
  return (
    <div role="tablist" aria-label="Show" className="mt-7 inline-flex h-10 items-center gap-0.5 rounded-xl bg-(--a-hover) p-1">
      {items.map((s) => {
        const on = s.id === current
        return (
          <ALink
            key={s.id}
            to={s.path}
            role="tab"
            aria-selected={on}
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-[13.5px] font-medium transition-colors', on ? 'bg-(--a-raise-2) text-(--a-fg) shadow-(--a-shadow)' : 'text-(--a-2) hover:text-(--a-fg)')}
          >
            {s.id === 'essentials' ? 'All' : s.label}
            <span className="num text-[12px] font-normal text-(--a-3)">{s.charts.length}</span>
          </ALink>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  /charts/kind/:kind                                                */
/* ------------------------------------------------------------------ */

export function KindPage() {
  const { kind } = useParams()
  const model = useModel()
  if (!isKind(kind)) return <NotFound what="kind" />
  return <KindView key={kind} kind={kind} model={model} />
}

function KindView({ kind, model }: { kind: string; model: Model }) {
  const i = model.kinds.findIndex((k) => k.id === kind)
  const k = model.kinds[i]
  const groups = groupByGroup(model, k.charts)
  const ordered: ChartMeta[] = groups.flatMap((g) => g.charts)
  useGate(criticalSources(ordered))
  const prev = model.kinds[i - 1]
  const next = model.kinds[i + 1]
  useIdlePrefetch(next ? criticalSources(groupByGroup(model, next.charts).flatMap((g) => g.charts)) : [])

  return (
    <div>
      <PageHead kicker={<span>Kind {String(i + 1).padStart(2, '0')} of {model.kinds.length}</span>} title={kindById.get(kind)!.label} n={k.charts.length} blurb={`${k.question} ${k.note}`} />
      {k.charts.length === 0 ? (
        <Empty title="Nothing of this kind yet">No chart in the atlas answers this question so far.</Empty>
      ) : groups.length === 1 ? (
        <div className="mt-12">
          <SpecimenGrid charts={ordered} context="kind" />
        </div>
      ) : (
        <div className="mt-12 flex flex-col gap-20">
          {groups.map(({ group, charts }) => (
            <Chapter key={group.id} id={`g-${group.id}`} title={group.label} n={charts.length}>
              <SpecimenGrid charts={charts} context="kind" />
            </Chapter>
          ))}
        </div>
      )}
      <Pager
        prev={prev && { to: prev.path, label: prev.label, hint: count(prev.charts.length) }}
        next={next && { to: next.path, label: next.label, hint: count(next.charts.length) }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Parts                                                             */
/* ------------------------------------------------------------------ */

export function PageHead({ kicker, title, dot, n, blurb, children }: { kicker: ReactNode; title: string; dot?: string; n: number; blurb: string; children?: ReactNode }) {
  return (
    <header>
      <Kicker>{kicker}</Kicker>
      <h1 className="mt-3 flex flex-wrap items-baseline gap-x-4 font-display text-[44px] leading-[0.98] font-semibold tracking-[-0.05em] sm:text-[68px]">
        <span className="inline-flex items-center gap-x-4">
          {dot && <span className="mt-[0.08em] size-[0.26em] shrink-0 rounded-full" style={{ background: dot }} />}
          {title}
        </span>
        <span className="num font-sans text-[16px] font-medium tracking-normal text-(--a-3) sm:text-[18px]">{count(n)}</span>
      </h1>
      <p className="mt-5 max-w-[640px] text-[17px] leading-[1.6] text-pretty text-(--a-2)">{blurb}</p>
      {children && <div className="mt-6 flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  )
}

function Chapter({ id, title, note, n, children }: { id: string; title: string; note?: string; n: number; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-(--a-line-2) pt-5">
        <h2 id={`${id}-h`} className="font-display text-[28px] leading-none font-semibold tracking-[-0.04em] sm:text-[34px]">
          {title}
          <sup className="ml-2 align-super font-sans text-[13.5px] font-medium tracking-normal text-(--a-3)">{n}</sup>
        </h2>
        {note && <p className="text-[14.5px] text-(--a-2) sm:ml-auto">{note}</p>}
      </header>
      <div className="mt-8">{children}</div>
    </section>
  )
}

interface PagerLink {
  to: string
  label: string
  hint: string
  accent?: string
}

export function Pager({ prev, next }: { prev?: PagerLink; next?: PagerLink }) {
  if (!prev && !next) return null
  return (
    <nav aria-label="Previous and next" className="mt-24 grid gap-3 border-t border-(--a-line-2) pt-6 sm:grid-cols-2">
      {prev ? <PagerCard dir="prev" {...prev} /> : <span className="hidden sm:block" />}
      {next && <PagerCard dir="next" {...next} />}
    </nav>
  )
}

function PagerCard({ dir, to, label, hint, accent }: PagerLink & { dir: 'prev' | 'next' }) {
  const next = dir === 'next'
  return (
    <ALink to={to} className={cn('group flex items-center gap-4 rounded-2xl p-4 ring-1 ring-(--a-line) transition-colors hover:bg-(--a-raise) hover:ring-(--a-line-2) sm:p-5', next && 'sm:flex-row-reverse sm:text-right')}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full ring-1 ring-(--a-line-2) transition-colors group-hover:bg-(--a-solid) group-hover:text-(--a-solid-fg) group-hover:ring-transparent">
        {next ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] text-(--a-3)">{next ? 'Next' : 'Previous'}</span>
        <span className={cn('mt-0.5 flex items-center gap-2 font-display text-[20px] leading-tight font-semibold tracking-[-0.03em]', next && 'sm:justify-end')}>
          {accent && <span className="size-2 shrink-0 rounded-full" style={{ background: accent }} />}
          <span className="truncate">{label}</span>
        </span>
        <span className="block truncate text-[13px] text-(--a-2)">{hint}</span>
      </span>
    </ALink>
  )
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-12 rounded-[28px] px-6 py-16 text-center ring-1 ring-(--a-line) sm:py-24">
      <div className="mx-auto mb-7 w-fit text-(--a-3)">
        <svg width="84" height="48" viewBox="0 0 84 48" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x={(i % 6) * 14 + 1} y={Math.floor(i / 6) * 24 + 1} width="12" height="22" rx="4" fill="none" stroke="currentColor" strokeOpacity={0.6} strokeDasharray="3 3" />
          ))}
        </svg>
      </div>
      <h2 className="font-display text-[30px] leading-tight font-semibold tracking-[-0.04em] text-balance sm:text-[40px]">{title}</h2>
      <p className="mx-auto mt-3 max-w-[480px] text-[16px] leading-relaxed text-balance text-(--a-2)">{children}</p>
      {action && <div className="mt-8 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function NotFound({ what = 'page' }: { what?: string }) {
  return (
    <Empty
      title={`No such ${what}`}
      action={
        <ALink to={ROOT} className="inline-flex h-10 items-center rounded-xl bg-(--a-solid) px-4 text-[14px] font-semibold text-(--a-solid-fg)">
          Back to the atlas
        </ALink>
      }
    >
      The address does not match anything in the atlas. It may have been renamed; search will find it.
    </Empty>
  )
}
