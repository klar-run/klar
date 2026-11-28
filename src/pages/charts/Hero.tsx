import { Search } from 'lucide-react'
import { useModel } from './atlas'
import { ALink, useAtlas } from './ui'

/** The overview's masthead. Always ink, like the landing page it follows on from. */
export function AtlasHero() {
  const model = useModel()
  const { openSearch } = useAtlas()
  const [essentials, collectionsGroup, products] = model.groups
  const stats: [number, string, string][] = [
    [essentials.count, 'essentials', essentials.path],
    [collectionsGroup.count, 'in four collections', collectionsGroup.path],
    [products.count, 'from the dashboards', products.path],
    [model.kinds.length, 'kinds of question', '/charts#kinds'],
  ]

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-10 pb-12 sm:px-6 sm:pt-14 sm:pb-14">
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="font-mono text-[12.5px] tracking-tight text-white/45">Klar / {model.charts.length} charts, all live</p>
          <h1 className="mt-4 font-display text-[52px] leading-[0.94] font-semibold tracking-[-0.052em] sm:text-[76px] lg:text-[92px]">The chart atlas</h1>
          <p className="mt-6 max-w-[520px] text-[17px] leading-[1.6] text-white/60">
            Every chart in Klar, drawn by the real components from real data. Browse by collection, by the product a chart was made for, or by the question it answers.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => openSearch()}
              className="group inline-flex h-12 w-full max-w-[380px] items-center gap-3 rounded-xl bg-white/[.07] px-4 text-left text-[15px] text-white/50 ring-1 ring-white/12 backdrop-blur transition-colors hover:bg-white/10 hover:text-white/80 hover:ring-white/25"
            >
              <Search size={17} />
              <span className="flex-1 truncate">Search: funnel, ohlc, gauge…</span>
              <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 font-sans text-[12px] text-white/50 ring-1 ring-white/15">/</kbd>
            </button>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-4">
          {stats.map(([n, label, to]) => (
            <ALink key={label} to={to} className="group border-l border-white/12 pl-4 transition-colors hover:border-white/40">
              <dt className="sr-only">{label}</dt>
              <dd className="num font-display text-[44px] leading-none font-semibold tracking-[-0.05em] sm:text-[52px]">{n}</dd>
              <dd className="mt-2 text-[13px] leading-snug text-white/50 transition-colors group-hover:text-white/80">{label}</dd>
            </ALink>
          ))}
        </dl>
      </div>
    </div>
  )
}
