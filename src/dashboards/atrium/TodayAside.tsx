import type { ReactNode } from 'react'
import { Award, Bell, Cake, CalendarDays, ChevronRight, PartyPopper, Send } from 'lucide-react'
import { Aside } from '@/components/shell'
import { Avatar, Badge, Button, IconButton, type Tone } from '@/components/ui'
import { cn } from '@/lib/cn'

const out: { name: string; team: string; type: string; tone: Tone; until: string }[] = [
  { name: 'Priya Natarajan', team: 'Platform', type: 'Vacation', tone: 'amber', until: 'Back Dec 3' },
  { name: 'Jonas Eriksen', team: 'Enterprise sales', type: 'Sick', tone: 'red', until: 'Today' },
  { name: 'Ebba Lund', team: 'Product design', type: 'Parental', tone: 'violet', until: 'Back Feb 9' },
  { name: 'Mateo Ruiz', team: 'Support', type: 'Vacation', tone: 'amber', until: 'Back Mon' },
  { name: 'Wen Zhou', team: 'Data', type: 'Conference', tone: 'blue', until: 'Back Mon' },
]

const joiners = [
  { name: 'Clara Johansson', role: 'Backend engineer', team: 'Payments', dept: 'oklch(0.6 0.13 266)', day: 'Mon' },
  { name: 'Diego Alvarez', role: 'Account executive', team: 'Mid-market', dept: 'oklch(0.68 0.14 38)', day: 'Mon' },
  { name: 'Hannah Moss', role: 'Support specialist', team: 'Support', dept: 'oklch(0.68 0.11 168)', day: 'Wed' },
  { name: 'Ravi Kapoor', role: 'Product manager', team: 'Growth', dept: 'oklch(0.63 0.12 300)', day: 'Thu' },
]

export function TodayAside() {
  return (
    <Aside width={344} className="bg-panel">
      <div className="flex items-center justify-between px-6 pt-6">
        <div>
          <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Today</h2>
          <p className="mt-0.5 text-[13px] text-fg-3">Friday, November 27</p>
        </div>
        <div className="flex gap-1">
          <IconButton icon={CalendarDays} label="Open calendar" variant="outline" size="sm" />
          <IconButton icon={Bell} label="Notifications" variant="outline" size="sm" dot />
        </div>
      </div>

      {/* attendance strip */}
      <div className="mx-6 mt-5 rounded-2xl bg-surface-2 p-4 ring-1 ring-border">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] text-fg-2">In today</span>
          <span className="text-[12px] text-fg-3">
            <span className="num text-[15px] font-semibold text-fg">379</span> of 412
          </span>
        </div>
        <div className="mt-3 flex h-2 gap-[3px]">
          <span className="rounded-full bg-accent" style={{ flex: 287 }} title="Office 287" />
          <span className="rounded-full" style={{ flex: 92, background: 'color-mix(in oklab, var(--accent) 40%, var(--surface-3))' }} title="Remote 92" />
          <span className="hatch rounded-full bg-surface-4" style={{ flex: 33 }} title="Away 33" />
        </div>
        <div className="mt-2.5 flex justify-between text-[11.5px] text-fg-3">
          <Key c="var(--accent)" k="Office" v={287} />
          <Key c="color-mix(in oklab, var(--accent) 40%, var(--surface-3))" k="Remote" v={92} />
          <Key c="var(--fg-4)" k="Away" v={33} />
        </div>
      </div>

      <Section title="Out today" count={33} action="See all">
        {out.map((p) => (
          <div key={p.name} className="flex items-center gap-3 py-2">
            <Avatar name={p.name} variant="photo" size={32} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-medium">{p.name}</div>
              <div className="truncate text-[12px] text-fg-3">
                {p.team} · {p.until}
              </div>
            </div>
            <Badge size="xs" tone={p.tone} dot>
              {p.type}
            </Badge>
          </div>
        ))}
      </Section>

      <Section title="Celebrations">
        <Celebrate icon={Cake} tone="var(--pink)" name="Lucas Ferreira" text="Birthday today · Mobile" action="Send wishes" />
        <Celebrate icon={Award} tone="var(--accent)" name="Ingrid Halvorsen" text="5 years at Northloop · Finance" action="Say congrats" big />
        <Celebrate icon={PartyPopper} tone="var(--violet)" name="Tobias Klein" text="1 year · Infrastructure" action="Say congrats" />
      </Section>

      <Section title="New joiners this week" count={4}>
        <div className="flex flex-col gap-1">
          {joiners.map((j) => (
            <div key={j.name} className="flex items-center gap-3 py-1.5">
              <Avatar name={j.name} size={32} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-medium">{j.name}</div>
                <div className="truncate text-[12px] text-fg-3">{j.role}</div>
              </div>
              <span
                className="inline-flex h-5 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium"
                style={{ background: `color-mix(in oklab, ${j.dept} 14%, transparent)`, color: `color-mix(in oklab, ${j.dept} 75%, var(--fg))` }}
              >
                {j.team}
              </span>
              <span className="w-7 text-right text-[11px] text-fg-3">{j.day}</span>
            </div>
          ))}
        </div>
      </Section>

      <div className="mx-4 mb-4 pt-6">
        <ReviewCycle />
      </div>
    </Aside>
  )
}

function Key({ c, k, v }: { c: string; k: string; v: number }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-2 rounded-full" style={{ background: c }} />
      {k} <span className="num font-medium text-fg-2">{v}</span>
    </span>
  )
}

function Section({ title, count, action, children }: { title: string; count?: number; action?: string; children: ReactNode }) {
  return (
    <section className="mt-6 px-6">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-[14.5px] font-semibold tracking-[-0.01em]">
          {title}
          {count != null && <span className="num rounded-md bg-surface-3 px-1.5 text-[11px] font-medium text-fg-2">{count}</span>}
        </h3>
        {action && (
          <button className="flex items-center text-[12.5px] font-medium text-fg-3 hover:text-fg">
            {action}
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      {children}
    </section>
  )
}

function Celebrate({ icon: Icon, tone, name, text, action, big }: { icon: typeof Cake; tone: string; name: string; text: string; action: string; big?: boolean }) {
  return (
    <div className="group flex items-center gap-3 py-2">
      <span className="relative">
        <Avatar name={name} variant="photo" size={32} />
        <span
          className="absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full ring-2 ring-panel"
          style={{ background: tone, color: '#fff' }}
        >
          <Icon size={10.5} strokeWidth={2.4} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-medium">{name}</div>
        <div className={cn('truncate text-[12px]', big ? 'font-medium text-accent' : 'text-fg-3')}>{text}</div>
      </div>
      <Button size="xs" variant="ghost" className="opacity-70 group-hover:opacity-100">
        {action}
      </Button>
    </div>
  )
}

function ReviewCycle() {
  const self = 78
  const mgr = 61
  return (
    <div className="relative overflow-hidden rounded-[18px] border border-border bg-surface-2 p-5">
      <div
        className="dot-grid pointer-events-none absolute inset-0 opacity-70"
        style={{ maskImage: 'linear-gradient(210deg,#000,transparent 55%)', WebkitMaskImage: 'linear-gradient(210deg,#000,transparent 55%)' }}
      />
      <div className="pointer-events-none absolute -top-12 -right-10 size-40 rounded-full bg-accent/25 blur-3xl" />
      <div className="relative flex items-center justify-between">
        <Badge tone="accent" dot>H2 performance review</Badge>
        <span className="num text-[12px] font-medium text-fg-2">Dec 1</span>
      </div>
      <h4 className="relative mt-3 text-[17px] font-semibold tracking-[-0.02em]">Review cycle closes in 4 days</h4>
      <div className="relative mt-4 flex flex-col gap-3">
        <Bar k="Self reviews" v={self} n="321 of 412" />
        <Bar k="Manager reviews" v={mgr} n="251 of 412" />
      </div>
      {/* four remaining days */}
      <div className="relative mt-4 flex gap-1.5">
        {['Fri', 'Sat', 'Sun', 'Mon'].map((d, i) => (
          <span
            key={d}
            className={cn(
              'flex h-7 flex-1 items-center justify-center rounded-lg text-[11px] font-medium',
              i === 0 ? 'bg-invert text-invert-fg' : 'bg-surface text-fg-3 ring-1 ring-border',
            )}
          >
            {d}
          </span>
        ))}
      </div>
      <div className="relative mt-4 flex gap-2">
        <Button variant="primary" icon={Send}>Send reminders</Button>
        <Button>View</Button>
      </div>
    </div>
  )
}

function Bar({ k, v, n }: { k: string; v: number; n: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="text-fg-2">{k}</span>
        <span className="text-fg-3">
          <span className="num font-semibold text-fg">{v}%</span> · {n}
        </span>
      </div>
      <div className="relative mt-1.5 h-[6px] overflow-hidden rounded-full bg-surface-4">
        <div className="anim-grow-x h-full rounded-full" style={{ width: `${v}%`, background: 'linear-gradient(90deg, color-mix(in oklab, var(--accent) 55%, var(--surface)), var(--accent))' }} />
      </div>
    </div>
  )
}
