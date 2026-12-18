import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { groups, hasPlate, ratio, to, useCatalog } from './data'
import { PlateCrop } from './plates'
import { AURORA, GlassHead, NIGHT } from './glass'

type T = 'light' | 'dark'

/* Rectangles are fractions of each captured plate: [x, y, width, height]. */
const closeUps: { id: string; theme: T; rect: [number, number, number, number]; note: string }[] = [
  { id: 'sci-spectrogram', theme: 'light', rect: [0.04, 0.16, 0.64, 0.78], note: 'A rotor’s run-up at 16 kHz, its harmonics labelled where they settle.' },
  { id: 'fin-candlestick', theme: 'dark', rect: [0.5, 0.235, 0.5, 0.72], note: 'Last price pinned to the axis, extremes marked, volume against its 20-day mean.' },
  { id: 'tech-flame-graph', theme: 'dark', rect: [0.015, 0.25, 0.6, 0.62], note: 'Sixty seconds of CPU, every frame clickable, coloured by module.' },
  { id: 'sci-kaplan-meier', theme: 'light', rect: [0.1, 0.29, 0.86, 0.5], note: 'Censoring ticks, confidence bands and medians dropped to the axis.' },
  { id: 'streamgraph', theme: 'dark', rect: [0.02, 0.17, 0.7, 0.75], note: 'Five model families over 24 hours, on a wiggle baseline.' },
  { id: 'fin-vol-surface', theme: 'dark', rect: [0.015, 0.22, 0.565, 0.72], note: 'Implied volatility by strike and expiry, contoured in one-point bands.' },
  { id: 'tech-chord', theme: 'dark', rect: [0.28, 0.14, 0.44, 0.86], note: 'Traffic between eight regions; ribbons keep the colour of the sender.' },
  { id: 'bi-bump', theme: 'light', rect: [0.24, 0.22, 0.62, 0.58], note: 'Eight quarters of rank. Only the climbers carry colour.' },
]

const sourceLabel = (source: string) => groups.find((g) => g.sources.includes(source))?.label ?? 'Dashboards'
const sourceAccent = (source: string) => groups.find((g) => g.sources.includes(source))?.accent

export function CloseUps() {
  const { charts, counts } = useCatalog()
  const rail = useRef<HTMLDivElement>(null)
  const scroll = (dir: number) => {
    const el = rail.current
    if (!el) return
    const card = el.querySelector('article')
    el.scrollBy({ left: dir * ((card?.clientWidth ?? 600) + 24), behavior: 'smooth' })
  }
  const items = closeUps
    .map((c) => ({ ...c, meta: charts.find((m) => m.id === c.id) }))
    .filter((c) => c.meta && hasPlate(c.id))

  return (
    <section id="close-ups" data-nav-tone="dark" className="relative isolate mt-28 overflow-hidden py-28 text-white sm:mt-36 sm:py-36" style={{ background: NIGHT }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-56 left-[30%] h-[480px] w-[980px] rounded-full opacity-30 blur-[130px]" style={{ background: AURORA }} />
        <div className="absolute inset-0 opacity-[.35] [background-image:radial-gradient(rgba(255,255,255,.18)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:linear-gradient(180deg,black,transparent_45%)]" />
      </div>
      <div className="mx-auto max-w-[1320px] px-6">
        <GlassHead dark title="Look closer. It holds up.">
          No chart library underneath. Each one is hand-built SVG that measures its container and draws in real
          pixels: labels that dodge each other, hairlines that land on the pixel grid, both themes tuned by eye.
        </GlassHead>
        <div className="mt-12 flex items-center justify-end gap-2">
          <RailButton label="Previous" onClick={() => scroll(-1)}>
            <ArrowLeft size={18} />
          </RailButton>
          <RailButton label="Next" onClick={() => scroll(1)}>
            <ArrowRight size={18} />
          </RailButton>
        </div>
      </div>

      <div
        ref={rail}
        className="scrollbar-none mt-6 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-6 pb-2 [scroll-padding-inline:24px] xl:px-[max(24px,calc((100vw-1320px)/2+24px))] xl:[scroll-padding-inline:max(24px,calc((100vw-1320px)/2+24px))]"
      >
        {items.map((c) => {
          /* The crop's aspect is in plate units; the plate's own ratio turns it into pixels. */
          const ar = (c.rect[2] / c.rect[3]) * ratio(c.id)
          const accent = sourceAccent(c.meta!.source) ?? '#fff'
          return (
            <article key={c.id} className="shrink-0 snap-start [--h:250px] sm:[--h:420px]" style={{ width: `min(86vw, calc(var(--h) * ${ar}))` }}>
              <Link to={to.chart(c.id)} className="group block">
                <div className="overflow-hidden rounded-[20px] shadow-[0_40px_90px_-40px_rgba(0,0,0,.9)] ring-1 ring-white/12 transition-transform duration-500 group-hover:-translate-y-1">
                  <PlateCrop id={c.id} theme={c.theme} rect={c.rect} className="w-full" />
                </div>
                <div className="mt-5 flex items-start justify-between gap-6">
                  <div>
                    <h3 className="font-display text-[22px] font-medium tracking-[-0.03em]">{c.meta!.name}</h3>
                    <p className="mt-1 max-w-[440px] text-[14.5px] leading-relaxed text-white/50">{c.note}</p>
                  </div>
                  <span className="mt-1.5 inline-flex shrink-0 items-center gap-2 text-[13px] text-white/60">
                    <span className="size-2 rounded-full" style={{ background: accent }} />
                    {sourceLabel(c.meta!.source)}
                  </span>
                </div>
              </Link>
            </article>
          )
        })}
      </div>

      <div className="mx-auto max-w-[1320px] px-6">
        <Link to={to.atlas} className="group mt-16 flex flex-col gap-5 border-t border-white/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <span>
            <span className="block font-display text-[28px] leading-tight font-medium tracking-[-0.035em] sm:text-[34px]">
              All {counts.charts}, live, in one place
            </span>
            <span className="mt-1.5 block text-[15px] text-white/50">
              The atlas draws every chart from its real component. Hover them, flip them to dark, filter by what they answer.
            </span>
          </span>
          <span className="inline-flex h-12 shrink-0 items-center gap-2 self-start rounded-full bg-white pr-4 pl-6 text-[15px] font-medium text-[#121316] transition-transform group-hover:-translate-y-px sm:self-auto">
            Open the chart atlas
            <ArrowUpRight size={16} />
          </span>
        </Link>
      </div>
    </section>
  )
}

function RailButton({ children, label, onClick }: { children: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-full text-white/80 bg-white/[.04] ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-white/10 hover:text-white"
    >
      {children}
    </button>
  )
}
