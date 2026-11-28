import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowRight, Clock3, Filter } from 'lucide-react'
import { Avatar, Badge, Button, Card, CardHeader, SelectButton, type Tone } from '@/components/ui'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { deptById, roles, stages, stageSla, type Priority, type Role } from './data'

const priorityTone: Record<Priority, Tone> = { Urgent: 'red', High: 'orange', Medium: 'blue', Low: 'neutral' }

/* Stage tint: grey for the wide top of the funnel, warming to the accent, green when hired. */
const stageColor = [
  'color-mix(in oklab, var(--fg-3) 55%, var(--surface))',
  'color-mix(in oklab, var(--accent) 38%, var(--surface))',
  'color-mix(in oklab, var(--accent) 62%, var(--surface))',
  'color-mix(in oklab, var(--accent) 85%, var(--surface))',
  'var(--accent)',
  'var(--green)',
]

const totals = stages.map((_, s) => roles.reduce((a, r) => a + r.counts[s], 0))
const GRID = 'grid-cols-[minmax(210px,1.45fr)_repeat(6,minmax(0,1fr))_96px]'

/** One row per open role with candidates per stage and average days in stage. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function hiringPipelineToRows(data: Role[] = roles) {
  return data.map((r) => ({
    role: r.title,
    team: r.team,
    priority: r.priority,
    daysOpen: r.opened,
    owner: r.owner,
    ...Object.fromEntries(stages.map((s, i) => [s, r.counts[i]])),
    ...Object.fromEntries(stages.map((s, i) => [`${s} days`, r.days[i] ?? null])),
  }))
}

/**
 * Role-by-stage hiring funnel: candidate dots for early stages, faces from
 * onsite on, with days in stage flagged against the SLA. Hover, tap or use the
 * up/down arrow keys to focus a role. Comfortable for up to ~15 roles; dots cap at 30 per cell.
 */
export function HiringPipeline({ ariaLabel = 'Hiring pipeline by role and stage' }: { ariaLabel?: string } = {}) {
  const [hover, setHover] = useState<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const touch = useRef(false)
  useEffect(() => {
    if (hover == null || !touch.current) return
    const off = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setHover(null)
    }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [hover])
  const onKey = (e: KeyboardEvent) => {
    const last = roles.length - 1
    let next: number | null | undefined
    if (e.key === 'ArrowDown') next = hover == null ? 0 : Math.min(last, hover + 1)
    else if (e.key === 'ArrowUp') next = hover == null ? last : Math.max(0, hover - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = last
    else if (e.key === 'Escape') {
      // Only consume Escape when it clears something; otherwise the page handles it.
      if (hover == null) return
      e.stopPropagation()
      next = null
    }
    if (next === undefined) return
    e.preventDefault()
    touch.current = false
    setHover(next)
  }
  const hr = hover != null ? roles[hover] : null
  return (
    <Card className="p-0">
      <div className="p-6 pb-4">
        <CardHeader
          title="Hiring pipeline"
          subtitle="7 of 23 open roles · each dot is a candidate"
          action={
            <>
              <SelectButton icon={Filter}>All departments</SelectButton>
              <Button size="xs" iconRight={ArrowRight}>Open hiring</Button>
            </>
          }
        />
      </div>
      <div className="scroll-thin overflow-x-auto">
        <div
          ref={rootRef}
          role="group"
          aria-label={`${ariaLabel}. Use up and down arrows to read each role.`}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          className={cn('relative min-w-[940px] px-6 pb-5', FOCUS_RING)}
        >
          {/* stage header with conversion between stages */}
          <div className={cn('grid items-end gap-x-3 border-b border-border pb-2.5', GRID)}>
            <span className="text-[11.5px] font-medium text-fg-3">Role</span>
            {stages.map((s, i) => (
              <div key={s} className="min-w-0">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-fg-2">
                  <span className="size-1.5 rounded-full" style={{ background: stageColor[i] }} />
                  {s}
                  <span className="num text-fg-4">{totals[i]}</span>
                </div>
                {i > 0 && (
                  <div className="num mt-0.5 text-[10.5px] text-fg-3">
                    {Math.round((totals[i] / totals[i - 1]) * 100)}% from {stages[i - 1].toLowerCase()}
                  </div>
                )}
                {i === 0 && <div className="mt-0.5 text-[10.5px] text-fg-3">last 30 days</div>}
              </div>
            ))}
            <span className="text-right text-[11.5px] font-medium text-fg-3">Owner</span>
          </div>
          {roles.map((r, i) => (
            <RoleRow
              key={r.title}
              role={r}
              dim={hover != null && hover !== i}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
              onPointerDown={(e) => {
                touch.current = e.pointerType !== 'mouse'
                setHover(i)
              }}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
            />
          ))}
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] text-fg-3">
            <span className="flex items-center gap-1.5">
              <Clock3 size={12} /> Average days in stage
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-red" /> Over the stage SLA
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-flex size-3.5 rounded-full bg-surface-4 ring-1 ring-border" /> Named candidates from onsite onwards
            </span>
          </div>
          <span className="sr-only" aria-live="polite">
            {hr ? `${hr.title}, ${hr.team}: ${stages.map((s, i) => `${s} ${hr.counts[i]}`).join(', ')}` : ''}
          </span>
          <ChartDataTable
            caption={ariaLabel}
            columns={[
              { key: 'role', label: 'Role' },
              { key: 'team', label: 'Team', align: 'left' },
              { key: 'priority', label: 'Priority', align: 'left' },
              { key: 'daysOpen', label: 'Days open' },
              ...stages.map((s) => ({ key: s, label: s })),
              { key: 'owner', label: 'Owner', align: 'left' as const },
            ]}
            rows={hiringPipelineToRows()}
          />
        </div>
      </div>
    </Card>
  )
}

function RoleRow({
  role,
  dim,
  onPointerEnter,
  onPointerDown,
  onPointerLeave,
}: {
  role: Role
  dim: boolean
  onPointerEnter: (e: PointerEvent) => void
  onPointerDown: (e: PointerEvent) => void
  onPointerLeave: (e: PointerEvent) => void
}) {
  const dept = deptById[role.dept]
  return (
    <div
      onPointerEnter={onPointerEnter}
      onPointerDown={onPointerDown}
      onPointerLeave={onPointerLeave}
      className={cn('grid items-center gap-x-3 border-b border-border py-3 transition-opacity last:border-b-0', GRID, dim && 'opacity-55')}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="h-9 w-[3px] shrink-0 rounded-full" style={{ background: dept.color }} />
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-medium text-fg">{role.title}</div>
          <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-fg-3">
            <span className="truncate">{role.team}</span>
            <span className="text-fg-4">·</span>
            <span className="num shrink-0">{role.opened}d open</span>
            <Badge size="xs" tone={priorityTone[role.priority]} className="ml-0.5">
              {role.priority}
            </Badge>
          </div>
        </div>
      </div>
      {role.counts.map((n, s) => {
        const late = s >= 3
        // Named candidates are listed from onsite (stage 3) onwards, in stage order.
        const from = role.counts.slice(3, s).reduce((a, c) => a + c, 0)
        const names = late ? role.candidates.slice(from, from + n) : []
        const days = role.days[s]
        const stalled = days != null && days > stageSla[s]
        return (
          <div key={s} className="min-w-0">
            <div className="flex items-baseline justify-between gap-1">
              <span className={cn('num text-[14px] font-semibold', n === 0 ? 'text-fg-4' : 'text-fg')}>{n}</span>
              {days != null && n > 0 && (
                <span className={cn('num flex items-center gap-1 text-[10.5px]', stalled ? 'font-medium text-red' : 'text-fg-3')}>
                  {stalled && <span className="size-1 rounded-full bg-red" />}
                  {days.toFixed(1)}d
                </span>
              )}
            </div>
            <div className="mt-1.5 h-[22px]">
              {late ? <Faces names={names} n={n} stage={s} /> : <Dots n={n} color={stageColor[s]} />}
            </div>
          </div>
        )
      })}
      <div className="flex items-center justify-end gap-2">
        <span className="hidden text-right text-[11.5px] leading-tight text-fg-3 @7xl/app:block">
          {role.owner.split(' ')[0]}
        </span>
        <Avatar name={role.owner} variant="photo" size={28} />
      </div>
    </div>
  )
}

/** Packed candidate dots; overflow fades out to the right. */
function Dots({ n, color }: { n: number; color: string }) {
  const cap = 30
  const shown = Math.min(n, cap)
  return (
    <div className="grid w-full grid-flow-col grid-rows-2 justify-start gap-[3px]">
      {Array.from({ length: shown }, (_, i) => {
        const col = Math.floor(i / 2)
        const fade = n > cap ? Math.max(0.15, 1 - Math.max(0, col - 9) * 0.16) : 1
        return (
          <span
            key={i}
            className="anim-fade size-[7px] rounded-full"
            style={{ background: color, opacity: fade, animationDelay: `${i * 12}ms` }}
          />
        )
      })}
    </div>
  )
}

function Faces({ names, n, stage }: { names: string[]; n: number; stage: number }) {
  if (n === 0) return <span className="block h-[7px] w-full max-w-16 rounded-full hatch" />
  const ring = stage === 5 ? 'var(--green)' : stage === 4 ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 60%, transparent)'
  return (
    <span className="flex items-center">
      {names.slice(0, 3).map((nm, i) => (
        <span
          key={nm}
          className={cn('rounded-full p-[1.5px]', i && '-ml-1.5')}
          style={{ background: ring }}
          title={nm}
        >
          <Avatar name={nm} variant="photo" size={19} className="ring-[1.5px] ring-surface" />
        </span>
      ))}
      {n > 3 && <span className="num ml-1 text-[11px] font-medium text-fg-3">+{n - 3}</span>}
    </span>
  )
}
