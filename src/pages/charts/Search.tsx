import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowRight, CornerDownLeft, Search, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { chartPath, getModel, kindById, searchCharts, searchPath, searchPlaces, sourcesForPath, topTags, useModel } from './atlas'
import { prefetch } from './loaders'
import { Glyph } from './glyphs'
import { ChartCard } from './cards'
import { beginNav, count, Kicker } from './ui'

/* ------------------------------------------------------------------ */
/*  Command search: reachable from every page with / or ⌘K.           */
/* ------------------------------------------------------------------ */

interface Row {
  key: string
  path: string
  render: (on: boolean) => React.ReactNode
}

export function CommandPalette({ initial, onClose }: { initial: string; onClose: () => void }) {
  const model = useModel()
  const navigate = useNavigate()
  const [q, setQ] = useState(initial)
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  const all = useMemo(() => searchCharts(model, q), [model, q])
  const places = useMemo(() => searchPlaces(model, q).slice(0, 4), [model, q])
  const tags = useMemo(() => topTags(model, 12), [model])

  const rows: Row[] = useMemo(() => {
    const out: Row[] = []
    if (!q.trim()) {
      model.sets
        .filter((s) => s.charts.length > 0)
        .slice(0, 5)
        .forEach((s) =>
          out.push({
            key: s.id,
            path: s.path,
            render: () => <PlaceRow label={s.label} hint={count(s.charts.length)} accent={s.accent} />,
          }),
        )
      return out
    }
    places.forEach((p) => out.push({ key: p.key, path: p.path, render: () => <PlaceRow label={p.label} hint={`${p.hint} · ${count(p.count)}`} accent={p.accent} /> }))
    all.slice(0, 8).forEach((c) => {
      const set = model.setOf(c)
      out.push({
        key: c.id,
        path: chartPath(c.id),
        render: () => (
          <>
            <span className="grid h-10 w-[58px] shrink-0 place-items-center rounded-lg bg-(--a-hover)" style={{ '--g': set.accent } as CSSProperties}>
              <Glyph chart={c} className="w-10" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14.5px] font-medium text-(--a-fg)">{c.name}</span>
              <span className="block truncate text-[12.5px] text-(--a-3)">
                {set.label} · {kindById.get(c.kind)!.label}
                {c.tags?.length ? ` · ${c.tags.slice(0, 3).join(', ')}` : ''}
              </span>
            </span>
          </>
        ),
      })
    })
    if (all.length > 8)
      out.push({
        key: '__all',
        path: searchPath(q.trim()),
        render: () => (
          <span className="flex h-10 flex-1 items-center gap-2 text-[14px] font-medium text-(--a-fg)">
            See all {all.length} results <ArrowRight size={15} />
          </span>
        ),
      })
    return out
  }, [q, all, places, model])

  useEffect(() => setAt(0), [q])
  useEffect(() => {
    input.current?.focus()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])
  /* Warm whatever Enter would open. */
  useEffect(() => {
    const r = rows[at]
    if (r) prefetch(sourcesForPath(getModel(), r.path))
    list.current?.querySelector('[data-on=true]')?.scrollIntoView({ block: 'nearest' })
  }, [rows, at])

  const go = (path: string) => {
    onClose()
    beginNav(path.split(/[?#]/)[0])
    navigate(path)
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setAt((i) => (rows.length ? (i + 1) % rows.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setAt((i) => (rows.length ? (i - 1 + rows.length) % rows.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (rows[at]) go(rows[at].path)
      else if (q.trim()) go(searchPath(q.trim()))
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-3 pt-[9vh] sm:pt-[14vh]" role="dialog" aria-modal="true" aria-label="Search charts">
      <button type="button" aria-label="Close search" onClick={onClose} className="atlas-reveal absolute inset-0 bg-black/45 backdrop-blur-[3px]" />
      <div className="atlas-reveal relative flex max-h-[min(640px,78vh)] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl bg-(--a-pop) shadow-[0_40px_90px_-20px_rgba(0,0,0,.55)] ring-1 ring-(--a-line-2)">
        <label className="flex h-14 shrink-0 items-center gap-3 border-b border-(--a-line) px-4">
          <Search size={18} className="text-(--a-3)" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search by name, tag, kind or collection"
            aria-label="Search charts"
            role="combobox"
            aria-expanded
            aria-controls="atlas-results"
            aria-activedescendant={rows[at] ? `atlas-r-${rows[at].key}` : undefined}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-(--a-fg) outline-none placeholder:text-(--a-3)"
          />
          {q && (
            <button type="button" aria-label="Clear" onClick={() => { setQ(''); input.current?.focus() }} className="grid size-7 place-items-center rounded-md text-(--a-3) hover:bg-(--a-hover) hover:text-(--a-fg)">
              <X size={15} />
            </button>
          )}
          <kbd className="hidden h-6 items-center rounded-md px-1.5 font-sans text-[11px] text-(--a-3) ring-1 ring-(--a-line-2) sm:inline-flex">esc</kbd>
        </label>

        <div ref={list} id="atlas-results" role="listbox" aria-label="Results" className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {!q.trim() && <p className="px-2.5 pt-2 pb-1.5 text-[12px] font-medium text-(--a-3)">Jump to</p>}
          {q.trim() && rows.length === 0 && (
            <div className="px-4 py-10 text-center">
              <p className="font-display text-[20px] font-semibold tracking-[-0.03em] text-(--a-fg)">Nothing matches “{q.trim()}”</p>
              <p className="mt-1.5 text-[14px] text-(--a-2)">Try a chart family such as “funnel” or “radar”, or one of the tags below.</p>
            </div>
          )}
          {rows.map((r, i) => (
            <button
              key={r.key}
              id={`atlas-r-${r.key}`}
              type="button"
              role="option"
              aria-selected={i === at}
              data-on={i === at}
              onMouseMove={() => i !== at && setAt(i)}
              onClick={() => go(r.path)}
              className={cn('flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors', i === at && 'bg-(--a-hover)')}
            >
              {r.render(i === at)}
              {i === at && <CornerDownLeft size={14} className="shrink-0 text-(--a-3)" />}
            </button>
          ))}
          {(!q.trim() || rows.length === 0) && (
            <>
              <p className="px-2.5 pt-4 pb-2 text-[12px] font-medium text-(--a-3)">Popular tags</p>
              <div className="flex flex-wrap gap-1.5 px-2.5 pb-2">
                {tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => { setQ(t); input.current?.focus() }}
                    className="inline-flex h-7 items-center rounded-full px-2.5 text-[12.5px] text-(--a-2) ring-1 ring-(--a-line) hover:bg-(--a-hover) hover:text-(--a-fg)"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="hidden h-10 shrink-0 items-center gap-4 border-t border-(--a-line) px-4 text-[12px] text-(--a-3) sm:flex">
          <span><Key>↑</Key> <Key>↓</Key> to move</span>
          <span><Key>↵</Key> to open</span>
          {q.trim() && all.length > 0 && <span className="ml-auto num">{count(all.length, 'chart')} found</span>}
        </div>
      </div>
    </div>
  )
}

const Key = ({ children }: { children: React.ReactNode }) => (
  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded px-1 font-sans text-[11px] ring-1 ring-(--a-line-2)">{children}</kbd>
)

function PlaceRow({ label, hint, accent }: { label: string; hint: string; accent?: string }) {
  return (
    <>
      <span className="grid h-10 w-[58px] shrink-0 place-items-center rounded-lg bg-(--a-hover)">
        {accent ? <span className="size-2.5 rounded-full" style={{ background: accent }} /> : <span className="h-px w-4 bg-(--a-3)" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-medium text-(--a-fg)">{label}</span>
        <span className="block truncate text-[12.5px] text-(--a-3)">{hint}</span>
      </span>
    </>
  )
}

/* ------------------------------------------------------------------ */
/*  /charts/search?q=                                                 */
/* ------------------------------------------------------------------ */

export function SearchPage() {
  const model = useModel()
  const [params, setParams] = useSearchParams()
  const urlQ = params.get('q') ?? ''
  /* The field owns what is typed; the URL follows it, so fast typing never drops keys. */
  const [q, setQ] = useState(urlQ)
  const last = useRef(urlQ)
  useEffect(() => {
    if (urlQ !== last.current) {
      last.current = urlQ
      setQ(urlQ)
    }
  }, [urlQ])
  useEffect(() => {
    if (q === last.current) return
    const t = setTimeout(() => {
      last.current = q
      setParams(q ? { q } : {}, { replace: true })
    }, 160)
    return () => clearTimeout(t)
  }, [q, setParams])

  const results = useMemo(() => searchCharts(model, q), [model, q])
  const places = useMemo(() => searchPlaces(model, q), [model, q])
  const tags = useMemo(() => topTags(model, 18), [model])
  const has = q.trim().length > 0

  return (
    <div>
      <Kicker>Search</Kicker>
      <h1 className="mt-3 font-display text-[40px] leading-[1] font-semibold tracking-[-0.045em] sm:text-[56px]">
        {has ? (
          <>
            {results.length === 0 ? 'Nothing' : results.length} for <span className="text-(--a-3)">“</span>
            {q.trim()}
            <span className="text-(--a-3)">”</span>
          </>
        ) : (
          'Search the atlas'
        )}
      </h1>

      <label className="mt-7 flex h-13 max-w-[640px] items-center gap-3 rounded-2xl bg-(--a-raise) px-4 ring-1 ring-(--a-line) transition-shadow focus-within:ring-(--a-fg)/40">
        <Search size={18} className="text-(--a-3)" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name, tag, kind or collection"
          aria-label="Search charts"
          autoComplete="off"
          spellCheck={false}
          className="h-13 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-(--a-3)"
        />
        {q && (
          <button type="button" aria-label="Clear search" onClick={() => setQ('')} className="grid size-8 place-items-center rounded-lg text-(--a-3) hover:bg-(--a-hover) hover:text-(--a-fg)">
            <X size={16} />
          </button>
        )}
      </label>

      {(!has || results.length === 0) && (
        <div className="mt-8 max-w-[760px]">
          <p className="text-[14.5px] text-(--a-2)">
            {has ? 'No chart matches every word. Try a broader term, or one of these tags:' : 'Search covers names, descriptions, tags, kinds and collections. Popular tags:'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {tags.map((t) => (
              <button key={t} type="button" onClick={() => setQ(t)} className="inline-flex h-8 items-center rounded-full px-3 text-[13.5px] text-(--a-2) ring-1 ring-(--a-line) transition-colors hover:bg-(--a-hover) hover:text-(--a-fg)">
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      {has && places.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-2 text-[13.5px] text-(--a-3)">
          Jump to
          {places.map((p) => (
            <PlaceLink key={p.key} label={p.label} path={p.path} accent={p.accent} count={p.count} />
          ))}
        </div>
      )}

      {results.length > 0 && (
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-2">
          {results.map((c) => (
            <ChartCard key={c.id} chart={c} tags={3} />
          ))}
        </div>
      )}
    </div>
  )
}

function PlaceLink({ label, path, accent, count: n }: { label: string; path: string; accent?: string; count: number }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => {
        beginNav(path)
        navigate(path)
      }}
      onMouseEnter={() => prefetch(sourcesForPath(getModel(), path))}
      className="inline-flex h-8 items-center gap-2 rounded-full bg-(--a-raise) px-3 text-(--a-fg) ring-1 ring-(--a-line) transition-colors hover:ring-(--a-line-2)"
    >
      {accent && <span className="size-2 rounded-full" style={{ background: accent }} />}
      {label}
      <span className="num text-[12px] text-(--a-3)">{n}</span>
    </button>
  )
}
