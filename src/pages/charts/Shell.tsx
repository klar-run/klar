/*
 * The frame every atlas page sits in. It stays mounted across atlas routes:
 * the site header, the toolbar (breadcrumbs, search, theme), the sidebar and
 * the footer never reload; only the content area swaps.
 */
import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router'
import { ArrowUpRight, ChevronDown, ChevronRight, Menu, Search, X } from 'lucide-react'
import { dashboards } from '@/dashboards/registry'
import { cn } from '@/lib/cn'
import { INK, MobileMenu, SourceLinks, Wordmark } from '@/pages/landing/shared'
import { ROOT, kindById, useModel, type Model } from './atlas'
import { AtlasHero } from './Hero'
import { CommandPalette } from './Search'
import { ALink, AtlasCtx, SkeletonCtx, ThemeSwitch, endNav, readMode, spectrum, tokens, usePendingNav, writeMode, type Mode } from './ui'

const css = `
@keyframes atlas-fade { from { opacity: 0 } to { opacity: 1 } }
.atlas-reveal { animation: atlas-fade 180ms ease-out both }
.atlas-seen .anim-fade, .atlas-seen .anim-grow-x, .atlas-seen .anim-grow-y { animation: none !important }
@keyframes atlas-progress { 0% { transform: scaleX(0) } 100% { transform: scaleX(.94) } }
@keyframes atlas-progress-in { from { opacity: 0 } to { opacity: 1 } }
.atlas-progress { transform-origin: left; animation: atlas-progress 6s cubic-bezier(.05,.8,.1,1) 120ms both, atlas-progress-in 120ms linear 120ms both }
@media (prefers-reduced-motion: reduce) {
  .atlas-reveal { animation: none }
  .atlas-progress { animation: atlas-progress-in 1ms linear 120ms both; transform: scaleX(.6) }
}
`

const BAR = 56

/* ------------------------------------------------------------------ */
/*  Where am I                                                        */
/* ------------------------------------------------------------------ */

interface Crumb {
  label: string
  to?: string
}

function locate(model: Model, pathname: string): { crumbs: Crumb[]; active?: string; overview: boolean } {
  const rest = pathname.replace(/\/$/, '').slice(ROOT.length + 1)
  const base: Crumb[] = [{ label: 'Klar', to: '/' }]
  if (!rest) return { crumbs: [...base, { label: 'Charts' }], overview: true }
  const charts: Crumb = { label: 'Charts', to: ROOT }
  const [a, b] = rest.split('/')
  if (a === 'search') return { crumbs: [...base, charts, { label: 'Search' }], overview: false }
  if (a === 'kind') {
    const k = kindById.get(b)
    return { crumbs: [...base, charts, { label: 'Kinds', to: `${ROOT}#kinds` }, { label: k?.label ?? 'Unknown' }], active: `kind-${b}`, overview: false }
  }
  if (a === 'c') {
    const c = model.byId.get(b)
    if (!c) return { crumbs: [...base, charts, { label: 'Chart' }], overview: false }
    const set = model.setOf(c)
    return { crumbs: [...base, charts, { label: set.label, to: set.path }, { label: c.name }], active: set.id, overview: false }
  }
  const set = model.setById.get(a)
  if (!set) return { crumbs: [...base, charts, { label: 'Not found' }], overview: false }
  const parent = set.parent ? model.setById.get(set.parent) : undefined
  return {
    crumbs: [...base, charts, ...(parent ? [{ label: parent.label, to: parent.path }] : []), { label: set.label }],
    active: parent?.id ?? set.id,
    overview: false,
  }
}

/* ------------------------------------------------------------------ */
/*  Scroll: top on a new page, restored on back / forward.            */
/* ------------------------------------------------------------------ */

const positions = new Map<string, number>()

function useScrollMemory() {
  const location = useLocation()
  const type = useNavigationType()
  const key = useRef(location.key)

  useEffect(() => {
    const prev = history.scrollRestoration
    history.scrollRestoration = 'manual'
    const onScroll = () => positions.set(key.current, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      history.scrollRestoration = prev
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  useLayoutEffect(() => {
    key.current = location.key
    let frame = 0
    let tries = 0
    const settle = (target: () => number | null) => {
      const y = target()
      if (y != null) window.scrollTo(0, y)
      /* Content may still be laying out; try a few frames until it sticks. */
      if (++tries < 12 && (y == null || Math.abs(window.scrollY - y) > 2)) frame = requestAnimationFrame(() => settle(target))
    }
    if (type === 'POP') {
      const y = positions.get(location.key)
      if (y != null) settle(() => y)
      else if (location.hash) settle(() => anchorY(location.hash))
    } else if (location.hash) settle(() => anchorY(location.hash))
    else if (type === 'PUSH') window.scrollTo(0, 0)
    return () => cancelAnimationFrame(frame)
  }, [location.key, location.hash, type])
}

function anchorY(hash: string) {
  const el = document.getElementById(decodeURIComponent(hash.slice(1)))
  return el ? Math.max(0, el.getBoundingClientRect().top + window.scrollY - BAR - 20) : null
}

/* ------------------------------------------------------------------ */
/*  Shell                                                             */
/* ------------------------------------------------------------------ */

export function Shell() {
  const location = useLocation()
  const navigate = useNavigate()
  const model = useModel()
  const pending = usePendingNav()

  /* Theme: remembered locally; an old `?theme=` link sets it once. */
  const [mode, setModeState] = useState<Mode>(() => {
    const p = new URLSearchParams(window.location.search).get('theme')
    if (p === 'dark' || p === 'light' || p === 'native') {
      writeMode(p)
      return p
    }
    return readMode()
  })
  const setMode = useCallback((m: Mode) => {
    setModeState(m)
    writeMode(m)
  }, [])
  const dark = mode === 'dark'
  useEffect(() => {
    const p = new URLSearchParams(location.search)
    if (!p.has('theme') || p.has('from') || p.has('kind')) return
    p.delete('theme')
    const s = p.toString()
    navigate({ pathname: location.pathname, search: s ? `?${s}` : '', hash: location.hash }, { replace: true })
  }, [location.pathname, location.search, location.hash, navigate])

  const [searchOpen, setSearchOpen] = useState<false | string>(false)
  const openSearch = useCallback((q = '') => setSearchOpen(q || ' '), [])
  const [drawer, setDrawer] = useState(false)

  useScrollMemory()
  useLayoutEffect(() => {
    endNav()
    setDrawer(false)
    setSearchOpen(false)
  }, [location.key])

  /* Keyboard: / or ⌘K to search, ⇧T to flip the theme. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable=true]')
      if ((e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault()
        setSearchOpen(' ')
      } else if (e.key === 'T' && e.shiftKey && !typing && !e.metaKey && !e.ctrlKey) {
        setMode(dark ? 'light' : 'dark')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dark, setMode])

  const here = useMemo(() => locate(model, location.pathname), [model, location.pathname])
  /* While the next page loads, the sidebar already points at it. */
  const marked = pending && pending.startsWith(ROOT) ? locate(model, pending).active : here.active
  const overviewMarked = pending ? pending === ROOT : here.overview

  useEffect(() => {
    const last = here.crumbs[here.crumbs.length - 1].label
    document.title = here.overview ? 'The chart atlas — Klar' : `${last} — Klar chart atlas`
  }, [here])

  const ctx = useMemo(() => ({ mode, dark, setMode, openSearch }), [mode, dark, setMode, openSearch])

  return (
    <AtlasCtx.Provider value={ctx}>
      <style>{css}</style>
      <div
        className={cn('min-h-screen bg-(--a-bg) text-(--a-fg) transition-colors duration-300', dark ? 'selection:bg-white selection:text-black' : 'selection:bg-[#121316] selection:text-white')}
        style={tokens(dark)}
      >
        {pending && (
          <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2.5px]">
            <div className="atlas-progress h-full w-full" style={{ background: spectrum }} />
          </div>
        )}

        <div className="relative isolate text-white" style={{ background: INK }}>
          {here.overview && <HeroBackdrop />}
          <SiteHeader />
          {here.overview && <AtlasHero />}
        </div>

        {/* Toolbar */}
        <div className="sticky top-0 z-30 border-b border-(--a-line) bg-(--a-bar) backdrop-blur-xl transition-colors duration-300">
          <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-4 sm:px-6" style={{ height: BAR }}>
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Browse the atlas"
              className="-ml-1 inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-2 text-[13.5px] font-medium text-(--a-fg) hover:bg-(--a-hover) lg:hidden"
            >
              <Menu size={17} />
              <span className="hidden min-[420px]:inline">Browse</span>
            </button>
            <Breadcrumbs crumbs={here.crumbs} />
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => openSearch()}
                aria-label="Search charts"
                className="group inline-flex h-9 items-center gap-2.5 rounded-[11px] bg-(--a-raise) px-2.5 text-[13.5px] text-(--a-3) ring-1 ring-(--a-line) transition-colors hover:text-(--a-fg) hover:ring-(--a-line-2) md:w-[232px]"
              >
                <Search size={15} />
                <span className="hidden md:inline">Search {model.charts.length} charts</span>
                <kbd className="ml-auto hidden h-5 min-w-5 items-center justify-center rounded-md px-1.5 font-sans text-[11px] ring-1 ring-(--a-line-2) md:inline-flex">/</kbd>
              </button>
              <ThemeSwitch />
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:grid lg:grid-cols-[212px_minmax(0,1fr)] lg:gap-9">
          <aside
            className="scrollbar-none sticky hidden self-start overflow-y-auto overscroll-contain pt-7 pb-10 lg:block"
            style={{ top: BAR + 1, maxHeight: `calc(100vh - ${BAR + 1}px)` }}
          >
            <Nav model={model} active={marked} overview={overviewMarked} hash={location.hash} />
          </aside>
          <main className="min-w-0 pt-8 pb-24 sm:pt-10 lg:pb-32">
            <Boundary resetKey={location.pathname}>
              <Suspense
                fallback={
                  <SkeletonCtx.Provider value>
                    <Outlet />
                  </SkeletonCtx.Provider>
                }
              >
                <Outlet />
              </Suspense>
            </Boundary>
          </main>
        </div>

        <Footer />

        {drawer && (
          <Drawer onClose={() => setDrawer(false)}>
            <Nav model={model} active={marked} overview={overviewMarked} hash={location.hash} />
          </Drawer>
        )}
        {searchOpen !== false && <CommandPalette initial={searchOpen.trim()} onClose={() => setSearchOpen(false)} />}
      </div>
    </AtlasCtx.Provider>
  )
}

/* ------------------------------------------------------------------ */

const siteNav: [string, string][] = [
  ['Dashboards', '/dashboards'],
  ['Docs', '/docs'],
  ['Use with AI', '/mcp'],
]

function HeroBackdrop() {
  return (
    <>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 opacity-[.55]"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,.13) 1px, transparent 1.2px)',
          backgroundSize: '22px 22px',
          maskImage: 'radial-gradient(90% 80% at 88% 0%, #000 10%, transparent 70%)',
          WebkitMaskImage: 'radial-gradient(90% 80% at 88% 0%, #000 10%, transparent 70%)',
        }}
      />
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-48 right-[-8%] h-[440px] w-[720px] rounded-full opacity-25 blur-[120px]" style={{ background: spectrum }} />
      </div>
    </>
  )
}

function SiteHeader() {
  return (
    <header className="relative mx-auto flex h-16 max-w-[1600px] items-center justify-between px-4 sm:px-6">
      <Link to="/" aria-label="Klar home">
        <Wordmark dark />
      </Link>
      <MobileMenu current="charts" className="sm:hidden" />
      <nav aria-label="Klar" className="hidden items-center gap-1 text-[14px] sm:flex">
        <Link to={siteNav[0][1]} className="rounded-lg px-3 py-2 text-white/60 transition-colors hover:text-white">
          {siteNav[0][0]}
        </Link>
        <Link to={ROOT} aria-current="page" className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-white/10 px-3.5 text-[13.5px] font-medium text-white ring-1 ring-white/15">
          <span className="size-1.5 rounded-full" style={{ background: spectrum }} />
          Charts
        </Link>
        {siteNav.slice(1).map(([label, to]) => (
          <Link key={to} to={to} className="rounded-lg px-3 py-2 text-white/60 transition-colors hover:text-white">
            {label}
          </Link>
        ))}
        <span className="mx-1 h-5 w-px bg-white/15" />
        <SourceLinks />
      </nav>
    </header>
  )
}

function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-[13.5px] text-(--a-3)">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1
          /* On a phone only the last two steps fit. */
          const hide = i < crumbs.length - 2 ? 'hidden sm:flex' : 'flex'
          return (
            <li key={i} className={cn('min-w-0 items-center gap-1.5', hide, !last && 'shrink-0')}>
              {i > 0 && <ChevronRight size={13} className={cn('shrink-0 text-(--a-4)', i === crumbs.length - 2 && 'hidden sm:block')} />}
              {c.to && !last ? (
                c.to.startsWith(ROOT) ? (
                  <ALink to={c.to} className="rounded px-0.5 transition-colors hover:text-(--a-fg)">
                    {c.label}
                  </ALink>
                ) : (
                  <Link to={c.to} className="rounded px-0.5 transition-colors hover:text-(--a-fg)">
                    {c.label}
                  </Link>
                )
              ) : (
                <span aria-current={last ? 'page' : undefined} className={cn('truncate px-0.5', last && 'font-medium text-(--a-fg)')}>
                  {c.label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/* ------------------------------------------------------------------ */
/*  Navigation: groups → sets, then kinds.                            */
/* ------------------------------------------------------------------ */

const NAV_KEY = 'folio:atlas:nav'
function readClosed(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(NAV_KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function Nav({ model, active, overview, hash }: { model: Model; active?: string; overview: boolean; hash: string }) {
  const [closed, setClosed] = useState<string[]>(readClosed)
  const toggle = (id: string) =>
    setClosed((c) => {
      const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id]
      try {
        localStorage.setItem(NAV_KEY, JSON.stringify(next))
      } catch {
        /* fine */
      }
      return next
    })
  const essentials = model.setById.get('essentials')!
  const chapters = model.kinds.map((k) => ({ k, n: essentials.charts.filter((c) => c.kind === k.id).length })).filter((x) => x.n > 0)

  /* Keep the current item in view inside the sidebar's own scroll. */
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-current="page"]')
    const box = ref.current?.parentElement
    if (!el || !box || box.scrollHeight <= box.clientHeight) return
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (top < 8 || top > box.clientHeight - 48) box.scrollTop += top - box.clientHeight / 3
  }, [active])

  return (
    <nav ref={ref} aria-label="Chart atlas" className="flex flex-col gap-6 text-[14px]">
      <ul>
        <Item to={ROOT} on={overview} count={model.charts.length}>
          Overview
        </Item>
      </ul>

      {model.groups.map((g) => {
        const open = !closed.includes(g.id)
        const single = g.id === 'essentials'
        return (
          <Section key={g.id} id={g.id} label={g.label} to={g.path} count={g.count} open={open} onToggle={() => toggle(g.id)} on={single && active === 'essentials'}>
            {single
              ? chapters.map(({ k, n }) => (
                  <Item key={k.id} to={`${essentials.path}#k-${k.id}`} on={active === 'essentials' && hash === `#k-${k.id}`} count={n} sub>
                    {k.label}
                  </Item>
                ))
              : g.sets.map((s) => (
                  <Item key={s.id} to={s.path} on={active === s.id} count={s.charts.length} dot={s.accent}>
                    {s.label}
                  </Item>
                ))}
          </Section>
        )
      })}

      <Section id="kinds" label="By kind" to={`${ROOT}#kinds`} open={!closed.includes('kinds')} onToggle={() => toggle('kinds')}>
        {model.kinds.map((k) => (
          <Item key={k.id} to={k.path} on={active === `kind-${k.id}`} count={k.charts.length}>
            {k.label}
          </Item>
        ))}
      </Section>
    </nav>
  )
}

function Section({
  id,
  label,
  to,
  count,
  open,
  on,
  onToggle,
  children,
}: {
  id: string
  label: string
  to: string
  count?: number
  open: boolean
  on?: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section aria-labelledby={`nav-${id}`}>
      <div className="mb-1 flex items-center">
        <ALink
          id={`nav-${id}`}
          to={to}
          aria-current={on ? 'page' : undefined}
          className={cn(
            'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 text-[12.5px] font-semibold tracking-[-0.005em] transition-colors hover:text-(--a-fg)',
            on ? 'bg-(--a-hover) text-(--a-fg)' : 'text-(--a-fg)',
          )}
        >
          <span className="truncate">{label}</span>
          {count != null && <span className="num text-[11.5px] font-normal text-(--a-3)">{count}</span>}
        </ALink>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`nav-list-${id}`}
          aria-label={`${open ? 'Collapse' : 'Expand'} ${label}`}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-(--a-3) hover:bg-(--a-hover) hover:text-(--a-fg)"
        >
          <ChevronDown size={14} className={cn('transition-transform duration-200', !open && '-rotate-90')} />
        </button>
      </div>
      <ul id={`nav-list-${id}`} hidden={!open} className="flex flex-col gap-px">
        {children}
      </ul>
    </section>
  )
}

function Item({ to, on, count, dot, sub, children }: { to: string; on: boolean; count?: number; dot?: string; sub?: boolean; children: ReactNode }) {
  return (
    <li>
      <ALink
        to={to}
        aria-current={on ? 'page' : undefined}
        className={cn(
          'group flex h-8 items-center gap-2.5 rounded-lg px-2.5 transition-colors',
          on ? 'bg-(--a-hover) font-medium text-(--a-fg)' : 'text-(--a-2) hover:bg-(--a-hover) hover:text-(--a-fg)',
          count === 0 && !on && 'text-(--a-3)',
        )}
      >
        {dot && <span className="size-2 shrink-0 rounded-full" style={{ background: dot }} />}
        {sub && <span className={cn('h-px w-2 shrink-0', on ? 'bg-(--a-fg)' : 'bg-(--a-4)')} />}
        <span className="min-w-0 flex-1 truncate">{children}</span>
        {count != null && <span className={cn('num text-[12px] font-normal', on ? 'text-(--a-2)' : 'text-(--a-3)')}>{count}</span>}
      </ALink>
    </li>
  )
}

function Drawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Browse the atlas">
      <button type="button" aria-label="Close" onClick={onClose} className="atlas-reveal absolute inset-0 bg-black/45 backdrop-blur-[2px]" />
      <div className="atlas-reveal absolute inset-y-0 left-0 flex w-[88vw] max-w-[340px] flex-col bg-(--a-bg) shadow-[0_0_60px_rgba(0,0,0,.4)] ring-1 ring-(--a-line)">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-(--a-line) pr-2 pl-5">
          <span className="font-display text-[17px] font-semibold tracking-[-0.03em]">Browse the atlas</span>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-lg text-(--a-2) hover:bg-(--a-hover)">
            <X size={18} />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto overscroll-contain px-3 pt-4 pb-10">{children}</div>
      </div>
    </div>
  )
}

function Footer() {
  return (
    <footer className="text-white" style={{ background: INK }}>
      <div className="mx-auto max-w-[1600px] px-4 pt-20 pb-10 sm:px-6">
        <Link to="/dashboards" className="group inline-flex items-end gap-4">
          <span className="font-display text-[48px] leading-[0.92] font-semibold tracking-[-0.05em] sm:text-[80px] lg:text-[104px]">See them at home</span>
          <ArrowUpRight className="mb-2 size-9 shrink-0 text-white/40 transition-all duration-300 group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:text-white sm:size-14" />
        </Link>
        <p className="mt-6 max-w-[520px] text-[17px] leading-[1.6] text-white/55">
          Many of these charts were drawn for one of twelve dashboards. Open any of them to see a chart beside the rest of its product.
        </p>
        <div className="mt-20 flex h-2 gap-1 overflow-hidden rounded-full">
          {dashboards.map((d) => (
            <span key={d.slug} className="flex-1" style={{ background: d.accent }} />
          ))}
        </div>
        <div className="mt-8 flex flex-col justify-between gap-4 text-[13.5px] text-white/40 sm:flex-row sm:items-center">
          <Link to="/" aria-label="Klar home">
            <Wordmark dark />
          </Link>
          <span>Every company, person and number here is fictional.</span>
        </div>
      </div>
    </footer>
  )
}

/* A failed chunk (offline, a deploy mid-visit) should not take the atlas down. */
class Boundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false })
  }
  componentDidCatch() {
    endNav()
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="rounded-[28px] px-6 py-20 text-center ring-1 ring-(--a-line)">
        <h1 className="font-display text-[32px] font-semibold tracking-[-0.04em]">These charts didn’t load</h1>
        <p className="mx-auto mt-3 max-w-[440px] text-[15.5px] leading-relaxed text-(--a-2)">The connection dropped while fetching this page’s charts. Nothing is lost; try again.</p>
        <button type="button" onClick={() => this.setState({ failed: false })} className="mt-7 inline-flex h-10 items-center rounded-xl bg-(--a-solid) px-4 text-[14px] font-semibold text-(--a-solid-fg)">
          Try again
        </button>
      </div>
    )
  }
}
