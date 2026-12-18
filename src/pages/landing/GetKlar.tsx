import { ArrowUpRight } from 'lucide-react'
import { liveListings } from '@/listings'
import { GlassHead, glassCard } from './glass'
import { cn } from '@/lib/cn'
import { CopyButton } from './UseWithAI'

/** Where Klar is published, from src/listings.ts: only the listings that are live. */
export function GetKlar() {
  return (
    <section id="get" className="mx-auto max-w-[1320px] scroll-mt-20 px-6 pt-28 sm:pt-36">
      <GlassHead title="Install it from where you already work.">
        The same charts everywhere: as an npm package, as source through the shadcn CLI, or through your AI
        assistant. Free and open source under MIT; pick whichever fits your project.
      </GlassHead>
      <ul className="mt-14 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-reveal>
        {liveListings.map((l) => (
          <li key={l.id} className={cn('flex min-w-0 flex-col justify-between rounded-[22px] p-5 transition-transform duration-300 hover:-translate-y-0.5', glassCard)}>
            <a href={l.href} className="group flex items-start justify-between gap-3">
              <span>
                <span className="block font-display text-[19px] font-medium tracking-[-0.02em] text-[#121316]">{l.name}</span>
                <span className="mt-1 block text-[14.5px] leading-snug text-black/55">{l.what}</span>
              </span>
              <ArrowUpRight
                size={17}
                className="mt-1 shrink-0 text-black/30 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-black"
              />
            </a>
            {l.command && (
              <div className="mt-4 flex items-center gap-1 rounded-full bg-[#f1f1f8] py-1 pr-1 pl-4 ring-1 ring-[#121316]/[.05]">
                <code className="scrollbar-none min-w-0 flex-1 overflow-x-auto font-mono text-[12px] whitespace-nowrap text-black/70">{l.command}</code>
                <CopyButton value={l.command} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
