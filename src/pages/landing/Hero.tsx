import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { groups, hasPlate, to, useCatalog } from './data'
import { Plate } from './plates'
import { INK, SiteHeader, prefersReducedMotion, spectrum, useOnScreen } from './shared'

type T = 'light' | 'dark'

/* Five columns of charts on a tilted plane, drifting at different speeds. Light
   and dark plates alternate so the wall reads as a library, not one product. */
const wall: [string, T][][] = [
  [['fin-candlestick', 'dark'], ['sci-kaplan-meier', 'light'], ['streamgraph', 'dark'], ['bi-marimekko', 'light']],
  [['tech-flame-graph', 'dark'], ['spend-sankey', 'light'], ['sci-hexbin', 'dark'], ['kit-radar', 'light']],
  [['org-sunburst', 'light'], ['fin-vol-surface', 'dark'], ['bi-bump', 'light'], ['tech-chord', 'dark']],
  [['sci-spectrogram', 'dark'], ['kit-hatch-columns', 'light'], ['fin-order-book', 'dark'], ['deal-swarm', 'light']],
  [['tech-sankey', 'dark'], ['bi-calendar', 'light'], ['trace-waterfall', 'dark'], ['sci-raincloud', 'light']],
].map((col) => col.filter(([id]) => hasPlate(id)) as [string, T][])

const speeds = [86, 104, 78, 96, 110]

export function Hero() {
  const [section, onScreen] = useOnScreen<HTMLElement>()
  const copy = useRef<HTMLDivElement>(null)
  const { bespoke, chartsIn, counts } = useCatalog()

  /* One quiet entrance for the copy, on the compositor; nothing if motion is reduced. */
  useLayoutEffect(() => {
    if (prefersReducedMotion() || !copy.current) return
    ;[...copy.current.children].forEach((el, i) =>
      (el as HTMLElement).animate(
        [
          { opacity: 0, transform: 'translateY(22px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 900, delay: 80 + i * 90, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
      ),
    )
  }, [])

  const parts = [
    ...groups.map((g) => ({ id: g.id, label: g.label, n: chartsIn(g).length, color: g.accent, href: to.collection(g.id) })),
    { id: 'dashboards', label: 'In dashboards', n: bespoke.length, color: spectrum(), href: to.dashboards },
  ].filter((p) => p.n > 0)
  const total = parts.reduce((s, p) => s + p.n, 0) || 1

  return (
    <section ref={section} className="relative isolate h-[100svh] min-h-[1060px] overflow-hidden text-white sm:min-h-[760px]" style={{ background: INK }}>
      {/* The wall */}
      <div aria-hidden className="absolute inset-0 -z-10 [perspective:2200px]">
        <div
          className="absolute top-1/2 left-1/2 flex gap-7 [transform:translate(-30%,-50%)_rotateX(38deg)_rotateZ(-18deg)_rotateY(6deg)] max-sm:top-[18%] max-sm:[transform:translate(-50%,-50%)_scale(.5)_rotateX(38deg)_rotateZ(-18deg)_rotateY(6deg)]"
          style={{ width: 2450, transformStyle: 'preserve-3d' }}
        >
          {wall.map((col, ci) => (
            <div key={ci} className="w-[460px] shrink-0" style={{ marginTop: ci % 2 ? -240 : 0 }}>
              <div
                className="flex flex-col gap-7 will-change-transform motion-reduce:!animate-none"
                style={{
                  animation: `${ci % 2 ? 'wall-down' : 'wall-up'} ${speeds[ci]}s linear infinite`,
                  animationPlayState: onScreen ? 'running' : 'paused',
                }}
              >
                {[...col, ...col].map(([id, theme], i) => (
                  <Plate
                    key={i}
                    id={id}
                    theme={theme}
                    size="-sm"
                    eager={i < col.length}
                    radius={12}
                    className="shadow-[0_30px_60px_-20px_rgba(0,0,0,.8)] ring-1 ring-white/10"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        {/* Light falloff so the type sits in shadow */}
        <div
          className="absolute inset-0 max-sm:hidden"
          style={{
            background: `radial-gradient(120% 90% at 85% 10%, transparent 20%, ${INK}cc 55%, ${INK} 78%), linear-gradient(180deg, ${INK} 0%, ${INK}99 9%, transparent 26%, transparent 55%, ${INK} 96%)`,
          }}
        />
        {/* Phones: the wall sits above the copy, fading out before the headline */}
        <div
          className="absolute inset-0 sm:hidden"
          style={{ background: `linear-gradient(180deg, ${INK} 0%, ${INK}d9 8%, transparent 16%, transparent 22%, ${INK} 35%)` }}
        />
      </div>

      <SiteHeader cta={{ label: 'Open the atlas', to: to.atlas }} />

      {/* Copy */}
      <div className="absolute inset-x-0 bottom-0">
        <div ref={copy} className="mx-auto max-w-[1320px] px-6 pb-10">
          <h1 className="max-w-[1000px] font-display text-[56px] leading-[0.92] font-semibold tracking-[-0.055em] text-balance sm:text-[92px] lg:text-[124px]">
            {counts.charts} charts,
            <br />
            <span className="text-white/45">drawn by hand.</span>
          </h1>
          <div className="mt-8 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <p className="max-w-[540px] text-[17px] leading-[1.6] text-white/60">
              Studio-grade React charts with no chart library underneath: candlesticks, survival curves, flame
              graphs, Sankeys, and the everyday ones done properly. Ask your coding assistant and it installs the
              one you need.
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link
                to={to.atlas}
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-5 text-[15px] font-semibold text-[#121316] transition-transform hover:-translate-y-px"
              >
                Open the chart atlas
                <ArrowUpRight size={16} />
              </Link>
              <a
                href="#use"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-white/[.08] px-5 text-[15px] font-medium text-white ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-white/[.14]"
              >
                Use with AI
                <ArrowDown size={16} />
              </a>
            </div>
          </div>

          {/* The library, as a proportional bar: every collection, sized by its count */}
          <nav aria-label="Collections" className="mt-12">
            <div className="hidden gap-1.5 lg:flex">
              {parts.map((p) => (
                <Link key={p.id} to={p.href} className="group flex min-w-0 flex-col gap-2.5" style={{ flex: `${p.n} 1 0` }}>
                  <span
                    className="h-1.5 rounded-full transition-all duration-300 group-hover:h-2.5 group-focus-visible:h-2.5"
                    style={{ background: p.color, boxShadow: p.id === 'dashboards' ? undefined : `0 0 24px -4px ${p.color}` }}
                  />
                  <span className="flex items-baseline gap-1.5 truncate text-[12.5px] text-white/45 transition-colors group-hover:text-white">
                    <span className="truncate">{p.label}</span>
                    <span className="font-mono text-[11.5px] text-white/30 tabular-nums group-hover:text-white/60">{p.n}</span>
                  </span>
                </Link>
              ))}
            </div>
            <div className="lg:hidden">
              <div className="flex h-1.5 gap-1 overflow-hidden rounded-full">
                {parts.map((p) => (
                  <span key={p.id} style={{ flex: `${p.n / total} 1 0`, background: p.color }} />
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                {parts.map((p) => (
                  <Link key={p.id} to={p.href} className="flex items-center gap-2 text-[13px] text-white/55">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
                    <span className="truncate">{p.label}</span>
                    <span className="font-mono text-[11.5px] text-white/35 tabular-nums">{p.n}</span>
                  </Link>
                ))}
              </div>
            </div>
          </nav>
        </div>
      </div>
    </section>
  )
}
