import type { LucideIcon } from 'lucide-react'
import { Anchor, CalendarClock, Clock4, CloudLightning, FileText, FileWarning, ListFilter, Sparkles, ThermometerSnowflake, Truck } from 'lucide-react'
import { Aside } from '@/components/shell'
import { Avatar, Button, IconButton, Segmented, toneVar } from '@/components/ui'
import { cn } from '@/lib/cn'
import { exceptionCounts, exceptions, severityTone, type Severity } from './data'

const kindIcon: Record<string, LucideIcon> = {
  customs: FileWarning,
  reefer: ThermometerSnowflake,
  port: Anchor,
  cutoff: Clock4,
  docs: FileText,
  road: Truck,
  eta: CalendarClock,
  weather: CloudLightning,
}
const sevLabel: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium' }

export function ExceptionsAside() {
  const total = exceptionCounts.critical + exceptionCounts.high + exceptionCounts.medium
  return (
    <Aside width={372} className="bg-panel">
      <div className="sticky top-0 z-10 border-b border-border bg-panel/95 px-5 pt-5 pb-4 backdrop-blur">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-[17px] font-semibold tracking-[-0.015em]">Exceptions</h2>
            <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-red px-1.5 text-[11px] font-semibold text-white">{total}</span>
          </div>
          <IconButton icon={ListFilter} label="Filter exceptions" size="xs" />
        </div>
        <div className="mt-4 flex h-2 gap-[3px]">
          {(['critical', 'high', 'medium'] as Severity[]).map((s) => (
            <span key={s} className="anim-grow-x rounded-full" style={{ flexGrow: exceptionCounts[s], background: toneVar[severityTone[s]] }} />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[11.5px] text-fg-3">
          {(['critical', 'high', 'medium'] as Severity[]).map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ background: toneVar[severityTone[s]] }} />
              {sevLabel[s]} <span className="num font-semibold text-fg-2">{exceptionCounts[s]}</span>
            </span>
          ))}
        </div>
        <Segmented
          size="xs"
          className="mt-4 w-full [&>button]:flex-1 [&>button]:justify-center"
          items={[
            { id: 'all', label: `All ${total}` },
            { id: 'mine', label: 'Mine 3' },
            { id: 'snoozed', label: 'Snoozed' },
          ]}
        />
      </div>

      <div className="flex flex-col">
        {exceptions.map((e) => {
          const Icon = kindIcon[e.kind]
          const tone = toneVar[severityTone[e.sev]]
          return (
            <article key={e.id} className="group relative border-b border-border px-5 py-4 transition-colors hover:bg-surface-2">
              {e.sev === 'critical' && <span className="absolute inset-y-3 left-0 w-[3px] rounded-r-full" style={{ background: tone }} />}
              <div className="flex gap-3">
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-[10px]"
                  style={{ background: `color-mix(in oklab, ${tone} 13%, transparent)`, color: tone }}
                >
                  <Icon size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[14px] leading-snug font-semibold text-fg">{e.title}</h3>
                    <span className="num shrink-0 pt-0.5 text-[11.5px] text-fg-3">{e.time}</span>
                  </div>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-fg-3">{e.detail}</p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <span className="num rounded-md border border-border bg-surface px-1.5 py-[1px] text-[11px] font-medium text-fg-2">{e.id}</span>
                    <span
                      className="rounded-md px-1.5 py-[1px] text-[11px] font-medium"
                      style={{ background: `color-mix(in oklab, ${tone} 12%, transparent)`, color: `color-mix(in oklab, ${tone} 85%, var(--fg))` }}
                    >
                      {sevLabel[e.sev]}
                    </span>
                    <span className="ml-auto flex items-center gap-1.5 text-[11.5px] text-fg-3">
                      <Avatar name={e.who} size={20} variant="photo" />
                      {e.who.split(' ')[0]}
                    </span>
                  </div>
                  <div className={cn('mt-3 flex gap-2')}>
                    <Button size="xs" variant={e.sev === 'critical' ? 'primary' : 'outline'}>
                      {e.actions[0]}
                    </Button>
                    <Button size="xs" variant="ghost">
                      {e.actions[1]}
                    </Button>
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      <div className="flex items-center justify-between px-5 py-4 text-[12.5px] text-fg-3">
        Showing 8 of {total}
        <Button size="xs" variant="ghost">View all exceptions</Button>
      </div>

      <div className="mx-4 mt-auto mb-4">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-surface-2 p-4">
          <div className="pointer-events-none absolute -top-12 -right-10 size-36 rounded-full bg-accent/20 blur-3xl" />
          <div className="relative flex items-center gap-2 text-[13.5px] font-semibold">
            <Sparkles size={15} className="text-accent" /> Auto-triage
          </div>
          <p className="relative mt-1 text-[12.5px] leading-relaxed text-fg-3">
            3 exceptions match playbooks: re-route via Oakland, rebook on HVL Aurora, notify 4 consignees.
          </p>
          <Button size="xs" variant="accent" className="relative mt-3">Review 3 suggestions</Button>
        </div>
      </div>
    </Aside>
  )
}
