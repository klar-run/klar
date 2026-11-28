import type { LucideIcon } from 'lucide-react'
import {
  ArrowUp,
  BellRing,
  BookOpenCheck,
  ListChecks,
  Maximize2,
  MessageSquarePlus,
  Mic,
  Paperclip,
  Plus,
  Sparkles,
  Split,
  Users,
  Workflow,
  Zap,
} from 'lucide-react'
import { Aside } from '@/components/shell'
import { Button, IconButton, Kbd } from '@/components/ui'
import { MONO, SERIF } from './data'

const prompts: { label: string; icon: LucideIcon; color: string }[] = [
  { label: 'What are flows?', icon: Workflow, color: 'var(--green)' },
  { label: 'Suggest a flow', icon: Split, color: 'var(--accent)' },
  { label: 'Activation best practices', icon: Zap, color: 'var(--violet)' },
  { label: 'Build a checklist', icon: ListChecks, color: 'var(--amber)' },
  { label: 'Create a segment', icon: Users, color: 'var(--teal)' },
  { label: 'Create a nudge', icon: BellRing, color: 'var(--pink)' },
]

export function AgentPanel() {
  return (
    <Aside width={372} className="@7xl/app:hidden @[90rem]/app:flex">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-5">
        <span className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em]">
          Agent
          <span
            className="rounded-[5px] border border-border px-1 text-[10px] font-medium tracking-[0.06em] text-fg-3 uppercase"
            style={{ fontFamily: MONO }}
          >
            Beta
          </span>
        </span>
        <span className="flex gap-1">
          <IconButton icon={MessageSquarePlus} label="New conversation" variant="outline" size="sm" />
          <IconButton icon={Maximize2} label="Expand agent" variant="outline" size="sm" />
        </span>
      </div>

      <div className="relative flex flex-1 flex-col px-5">
        {/* soft halo + beacon rings */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-80"
          style={{
            background:
              'radial-gradient(45% 50% at 50% 28%, color-mix(in oklab, var(--accent) 13%, transparent), transparent 72%)',
          }}
        />
        <svg aria-hidden className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2" width="340" height="230">
          {[44, 72, 102, 134].map((r, i) => (
            <circle
              key={r}
              cx={170}
              cy={77}
              r={r}
              fill="none"
              stroke="var(--fg)"
              strokeOpacity={0.09 - i * 0.018}
              strokeDasharray={i % 2 ? '2 5' : undefined}
            />
          ))}
        </svg>

        <div className="relative mt-12 flex flex-col items-center text-center">
          <span className="relative grid size-[58px] place-items-center rounded-full border border-border-strong bg-surface shadow-pop">
            <span className="absolute inset-1.5 rounded-full border border-dashed border-border" />
            <AgentStar />
          </span>
          <h2
            className="mt-5 text-[25px] leading-tight tracking-[-0.01em] text-fg"
            style={{ fontFamily: SERIF }}
          >
            Good morning, Liv
          </h2>
          <p className="mt-1.5 text-[13.5px] text-fg-3">You can ask me anything about Beacon.</p>
        </div>

        <div className="relative mt-6 flex flex-wrap justify-center gap-2">
          {prompts.map((p) => (
            <button
              key={p.label}
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-border-strong bg-surface px-2.5 text-[12.5px] font-medium text-fg-2 shadow-btn transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <p.icon size={14} strokeWidth={2} style={{ color: p.color }} />
              {p.label}
            </button>
          ))}
        </div>

        {/* insight */}
        <div className="relative mt-7 overflow-hidden rounded-2xl border border-border bg-surface-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.08em] text-fg-3 uppercase" style={{ fontFamily: MONO }}>
              <Sparkles size={12} className="text-amber" />
              Insight · 2 min ago
            </span>
            <span className="num text-[11px] text-fg-3">1 of 3</span>
          </div>
          <div className="p-4">
            <p className="text-[13.5px] leading-relaxed text-fg-2">
              <span className="font-semibold text-fg">Invite-team nudge lifts activation 2.3×</span> for teams of
              5+. Only 38% of those trials see it today.
            </p>
            <LiftBars />
            <div className="mt-4 flex items-center gap-2">
              <Button variant="accent" size="sm" icon={BellRing}>
                Create nudge
              </Button>
              <Button size="sm" icon={BookOpenCheck}>
                See analysis
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* composer */}
      <div className="shrink-0 p-4">
        <div className="rounded-2xl border border-border-strong bg-surface p-3.5 shadow-card focus-within:border-[color-mix(in_oklab,var(--accent)_55%,transparent)]">
          <textarea
            rows={2}
            placeholder="How can I help you today?"
            className="w-full resize-none bg-transparent text-[14px] text-fg outline-none placeholder:text-fg-3"
          />
          <div className="mt-1 flex items-center justify-between">
            <span className="flex items-center gap-0.5">
              <IconButton icon={Plus} label="Add context" size="xs" />
              <IconButton icon={Paperclip} label="Attach file" size="xs" />
              <IconButton icon={Mic} label="Dictate" size="xs" />
            </span>
            <span className="flex items-center gap-2">
              <Kbd>⏎</Kbd>
              <button
                type="button"
                aria-label="Send"
                className="grid size-8 place-items-center rounded-[10px] bg-accent text-white shadow-[0_4px_14px_-4px_color-mix(in_oklab,var(--accent)_80%,transparent),inset_0_1px_0_rgba(255,255,255,.2)] transition hover:brightness-110"
              >
                <ArrowUp size={16} strokeWidth={2.4} />
              </button>
            </span>
          </div>
        </div>
      </div>
    </Aside>
  )
}

function AgentStar() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden>
      <defs>
        <linearGradient id="beacon-star" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffe27a" />
          <stop offset="100%" stopColor="#f5a524" />
        </linearGradient>
      </defs>
      <path
        d="M12 1.8c.5 4.9 2.9 8.1 9.9 10.2-7 2.1-9.4 5.3-9.9 10.2-.5-4.9-2.9-8.1-9.9-10.2 7-2.1 9.4-5.3 9.9-10.2z"
        fill="url(#beacon-star)"
      />
    </svg>
  )
}

/** Tiny comparison: activation rate with vs without the nudge, by team size. */
function LiftBars() {
  const rows = [
    { label: '1–4', base: 41, nudge: 52 },
    { label: '5–19', base: 27, nudge: 63 },
    { label: '20+', base: 22, nudge: 51 },
  ]
  return (
    <div className="mt-3.5 flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[38px_1fr_34px] items-center gap-2 text-[11px]">
          <span className="num text-fg-3" style={{ fontFamily: MONO }}>
            {r.label}
          </span>
          <span className="relative h-2.5 overflow-hidden rounded-[3px] bg-surface-4">
            <span
              className="anim-grow-x absolute inset-y-0 left-0 rounded-[3px] bg-accent"
              style={{ width: `${r.nudge}%` }}
            />
            <span
              className="absolute inset-y-0 left-0 rounded-l-[3px] bg-fg-4"
              style={{ width: `${r.base}%`, boxShadow: '1px 0 0 var(--surface-2)' }}
            />
          </span>
          <span className="num text-right font-semibold text-fg">{(r.nudge / r.base).toFixed(1)}×</span>
        </div>
      ))}
      <div className="flex gap-3 pl-[46px] text-[10.5px] text-fg-3">
        <span className="flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-fg-4" /> Without nudge
        </span>
        <span className="flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-accent" /> With nudge
        </span>
      </div>
    </div>
  )
}
