import { Pause, SlidersHorizontal } from 'lucide-react'
import { Aside } from '@/components/shell'
import { IconButton, Segmented } from '@/components/ui'
import { cn } from '@/lib/cn'
import { fmt, seeded } from '@/lib/format'
import { MONO, live, modelById } from './data'

const throughput = (() => {
  const r = seeded(404)
  let v = 300
  return Array.from({ length: 56 }, () => (v = Math.max(220, Math.min(380, v + (r() - 0.5) * 40))))
})()

export function LiveTraces({ selected }: { selected: string }) {
  const max = Math.max(...throughput)
  return (
    <Aside width={340} className="@7xl/app:hidden @[90rem]/app:flex">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <span className="flex items-center gap-2 text-[14.5px] font-semibold tracking-[-0.01em]">
          <span className="relative flex size-2">
            <span className="absolute inset-0 animate-ping rounded-full bg-green opacity-60" />
            <span className="relative size-2 rounded-full bg-green" />
          </span>
          Live traces
        </span>
        <span className="flex gap-0.5">
          <IconButton icon={SlidersHorizontal} label="Filter traces" size="xs" />
          <IconButton icon={Pause} label="Pause stream" size="xs" />
        </span>
      </div>

      <div className="border-b border-border px-4 py-3.5">
        <div className="flex items-baseline justify-between">
          <span className="flex items-baseline gap-1.5">
            <span className="num text-[22px] font-medium tracking-[-0.03em]">312</span>
            <span className="text-[12px] text-fg-3">req/s</span>
          </span>
          <span className="text-[11px] text-fg-3" style={{ fontFamily: MONO }}>
            err <b className="font-semibold text-fg">0.42%</b> · 429 <b className="font-semibold text-amber">12/min</b>
          </span>
        </div>
        <div className="mt-2.5 flex h-9 items-end gap-[2px]">
          {throughput.map((v, i) => (
            <span
              key={i}
              className="flex-1 rounded-[1px]"
              style={{
                height: `${((v - 180) / (max - 180)) * 100}%`,
                background: i > throughput.length - 4 ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 30%, var(--surface-4))',
              }}
            />
          ))}
        </div>
        <Segmented size="xs" className="mt-3 w-full [&>button]:flex-1 [&>button]:justify-center" items={['All', 'Errors', 'Slow > 2s']} />
      </div>

      <div className="flex flex-col p-2">
        {live.map((t) => {
          const m = modelById[t.model]
          const on = t.id === selected
          const err = t.status >= 500
          const warn = t.status === 429
          const slow = t.ms > 2000
          return (
            <button
              key={t.id}
              type="button"
              className={cn(
                'relative flex flex-col gap-1 rounded-xl px-3 py-2.5 text-left transition-colors',
                on ? 'bg-surface-3 ring-1 ring-border-strong' : 'hover:bg-surface-2',
              )}
            >
              {on && <span className="absolute top-3 bottom-3 left-0 w-[2px] rounded-full bg-accent" />}
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="rounded-[4px] px-1 text-[10px] font-semibold"
                    style={{
                      fontFamily: MONO,
                      color: err ? 'var(--red)' : warn ? 'var(--amber)' : 'var(--green)',
                      background: `color-mix(in oklab, ${err ? 'var(--red)' : warn ? 'var(--amber)' : 'var(--green)'} 14%, transparent)`,
                    }}
                  >
                    {t.status}
                  </span>
                  <span className="truncate text-[13px] font-medium text-fg">{t.product}</span>
                </span>
                <span className={cn('num text-[12.5px] font-semibold', slow ? 'text-amber' : 'text-fg')}>
                  {t.ms >= 1000 ? `${(t.ms / 1000).toFixed(2)}s` : `${t.ms}ms`}
                </span>
              </span>
              <span className="flex items-center gap-2 text-[10.5px] text-fg-3" style={{ fontFamily: MONO }}>
                <span>{t.t.slice(3)}</span>
                <span className="flex items-center gap-1">
                  <span className="size-1.5 rounded-full" style={{ background: m.color }} />
                  {m.label}
                </span>
                <span className="ml-auto">{fmt.short(t.tokens)} tok</span>
              </span>
              <span className="mt-0.5 h-[3px] overflow-hidden rounded-full bg-surface-4">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${Math.min(100, (t.ms / 3200) * 100)}%`, background: slow ? 'var(--amber)' : m.color }}
                />
              </span>
            </button>
          )
        })}
      </div>
    </Aside>
  )
}
