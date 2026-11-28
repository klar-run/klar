import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { MessageSquareQuote, MoreHorizontal } from 'lucide-react'
import { Badge, Card, CardHeader, IconButton, Segmented } from '@/components/ui'
import { Gauge, StackBar } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { depts, enps, levels } from './data'

const quarters = ['Q4 25', 'Q1', 'Q2', 'Q3', 'Q4']

/** eNPS rows: the pulse trend by quarter, then the score by department. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function engagementToRows(data: { history: number[]; byDept: Record<string, number> } = { history: enps.history, byDept: deptScore }) {
  return [
    ...data.history.map((v, i) => ({ series: 'Pulse trend', label: quarters[i] ?? `Pulse ${i + 1}`, enps: v })),
    ...Object.entries(data.byDept).map(([id, v]) => ({ series: 'By department', label: depts.find((d) => d.id === id)?.name ?? id, enps: v })),
  ]
}

/**
 * eNPS gauge, promoter mix, pulse trend and department lollipops (HTML marks;
 * numbers are printed, and a data table carries them for screen readers).
 * Comfortable for up to ~12 departments and ~8 pulses.
 */
export function EngagementCard({ ariaLabel = 'Employee NPS by pulse and department' }: { ariaLabel?: string } = {}) {
  return (
    <Card className="relative flex flex-col p-6">
      <CardHeader
        title="Engagement"
        subtitle={`November pulse · ${enps.responses} of 412 responded`}
        action={<IconButton icon={MoreHorizontal} label="More" size="xs" />}
      />
      <div className="mt-4 flex justify-center">
        <Gauge
          value={(42 + 100) / 200}
          size={256}
          ticks={44}
          colors={['var(--red)', 'color-mix(in oklab, var(--red) 45%, var(--amber))', 'var(--amber)', 'color-mix(in oklab, var(--amber) 50%, var(--green))', 'var(--green)']}
        >
          <span className="text-[12px] text-fg-3">eNPS</span>
          <span className="num text-[40px] leading-none font-medium tracking-[-0.04em]">+42</span>
          <Badge size="xs" tone="green" className="mt-1.5">Top quartile</Badge>
        </Gauge>
      </div>
      <StackBar
        className="mt-6"
        height={10}
        segments={[
          { value: enps.promoters, color: 'var(--green)', label: 'Promoters' },
          { value: enps.passives, color: 'var(--surface-4)', label: 'Passives' },
          { value: enps.detractors, color: 'var(--red)', label: 'Detractors' },
        ]}
      />
      <div className="mt-3 grid grid-cols-3 text-[12px]">
        {[
          ['Promoters', enps.promoters, 'var(--green)', '9–10'],
          ['Passives', enps.passives, 'var(--fg-4)', '7–8'],
          ['Detractors', enps.detractors, 'var(--red)', '0–6'],
        ].map(([k, v, c, s], i) => (
          <div key={k as string} className={cn('flex flex-col', i === 1 && 'items-center', i === 2 && 'items-end')}>
            <span className="flex items-center gap-1.5 text-fg-3">
              <span className="size-2 rounded-full" style={{ background: c as string }} />
              {k}
            </span>
            <span className="mt-0.5">
              <span className="num text-[15px] font-semibold text-fg">{v}%</span>{' '}
              <span className="text-[11px] text-fg-4">{s}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-5 border-t border-border pt-4">
        <div className="flex items-center justify-between text-[12px] text-fg-3">
          <span>Trend by pulse</span>
          <span className="num">+18 in a year</span>
        </div>
        <div className="mt-3 flex h-14 items-end gap-2">
          {enps.history.map((v, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <span className={cn('num text-[10.5px]', i === 4 ? 'font-semibold text-fg' : 'text-fg-3')}>+{v}</span>
              <span
                className="anim-grow-y w-full rounded-md"
                style={{
                  height: (v / 42) * 30,
                  background: i === 4 ? 'var(--accent)' : 'repeating-linear-gradient(-45deg, color-mix(in oklab, var(--accent) 30%, transparent) 0 1.5px, transparent 1.5px 5px)',
                  boxShadow: i === 4 ? undefined : 'inset 0 0 0 1px color-mix(in oklab, var(--accent) 30%, transparent)',
                }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2">
          {quarters.map((q) => (
            <span key={q} className="flex-1 text-center text-[10.5px] text-fg-3">{q}</span>
          ))}
        </div>
      </div>
      <DeptEnps />
      <div className="mt-auto flex items-start gap-2.5 rounded-xl bg-surface-2 p-3 ring-1 ring-border">
        <MessageSquareQuote size={16} className="mt-0.5 shrink-0 text-accent" />
        <p className="text-[12.5px] leading-snug text-fg-2">
          “Flexible Fridays changed my week.” <span className="text-fg-3">Top theme: flexibility (+11 pts), weakest: career paths.</span>
        </p>
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'series', label: 'Series' },
          { key: 'label', label: 'Period or department', align: 'left' },
          { key: 'enps', label: 'eNPS', format: (v) => `+${v}` },
        ]}
        rows={engagementToRows()}
      />
    </Card>
  )
}

/** eNPS by department as lollipops on a 0–70 scale; headcount-weighted mean is +42. */
const deptScore: Record<string, number> = { eng: 46, prod: 51, design: 38, sales: 29, mktg: 40, cs: 35, ops: 48, people: 57 }

function DeptEnps() {
  const max = 70
  const sorted = [...depts].sort((a, b) => deptScore[b.id] - deptScore[a.id])
  return (
    <div className="mt-5 mb-5 flex grow flex-col border-t border-border pt-4">
      <div className="flex items-center justify-between text-[12px] text-fg-3">
        <span>By department</span>
        <span>company +42</span>
      </div>
      <div className="relative mt-2.5 flex grow flex-col justify-between gap-[7px]">
        <span className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-fg-4" style={{ left: `calc(92px + (100% - 92px - 28px) * ${42 / max})` }} />
        {sorted.map((d) => {
          const v = deptScore[d.id]
          return (
            <div key={d.id} className="grid grid-cols-[92px_1fr_28px] items-center text-[12px]">
              <span className="truncate text-fg-2">{d.name}</span>
              <span className="relative h-3">
                <span className="absolute top-1/2 left-0 h-px -translate-y-1/2 bg-border-strong" style={{ width: `${(v / max) * 100}%` }} />
                <span
                  className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
                  style={{ left: `${(v / max) * 100}%`, background: v >= 42 ? 'var(--green)' : v >= 35 ? 'var(--amber)' : 'var(--red)' }}
                />
              </span>
              <span className="num text-right font-semibold text-fg">+{v}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Level × gender population pyramid                                 */
/* ------------------------------------------------------------------ */

const W_COLOR = 'oklch(0.66 0.12 350)'
const M_COLOR = 'oklch(0.6 0.11 250)'
const NB_COLOR = 'var(--accent)'

/** One row per level: women, men and non-binary headcount. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function levelMixToRows(data: typeof levels = levels) {
  return data.map((l) => ({ level: l.level, women: l.w, men: l.m, nonBinary: l.nb, total: l.w + l.m + l.nb }))
}

/**
 * Level × gender population pyramid. Hover, tap or use the up/down arrow keys
 * to focus a level. Comfortable for up to ~12 levels.
 */
export function LevelMix({ ariaLabel = 'Headcount by level and gender' }: { ariaLabel?: string } = {}) {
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
    const last = levels.length - 1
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
  const hl = hover != null ? levels[hover] : null
  const max = Math.max(...levels.flatMap((l) => [l.w, l.m]))
  const women = levels.reduce((a, l) => a + l.w, 0)
  const men = levels.reduce((a, l) => a + l.m, 0)
  const nb = levels.reduce((a, l) => a + l.nb, 0)
  const total = women + men + nb
  const lead = levels.slice(0, 3)
  const leadW = lead.reduce((a, l) => a + l.w, 0)
  const leadT = lead.reduce((a, l) => a + l.w + l.m + l.nb, 0)
  return (
    <Card className="p-6">
      <CardHeader
        title="Level and gender mix"
        subtitle="Self-identified, all 412 employees"
        action={<Segmented size="xs" items={['Gender', 'Location', 'Age']} />}
      />
      <div className="mt-5 grid gap-6 @5xl/app:grid-cols-[minmax(0,1fr)_210px]">
        <div
          ref={rootRef}
          role="group"
          aria-label={`${ariaLabel}. Use up and down arrows to read each level.`}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          onPointerLeave={(e: PointerEvent) => e.pointerType === 'mouse' && setHover(null)}
          style={{ touchAction: 'pan-y' }}
          className={cn('relative', FOCUS_RING)}
        >
          <div className="mb-2 grid grid-cols-[1fr_84px_1fr] text-[11.5px] font-medium text-fg-3">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: W_COLOR }} />Women · {women}</span>
            <span />
            <span className="flex items-center justify-end gap-1.5">Men · {men}<span className="size-2 rounded-full" style={{ background: M_COLOR }} /></span>
          </div>
          <div className="flex flex-col gap-[5px]">
            {levels.map((l, i) => (
              <div
                key={l.level}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                onPointerDown={(e) => {
                  touch.current = e.pointerType !== 'mouse'
                  setHover(i)
                }}
                className={cn('grid grid-cols-[1fr_84px_1fr] items-center transition-opacity', hover != null && hover !== i && 'opacity-40')}
              >
                <div className="flex items-center justify-end gap-2">
                  <span className={cn('num text-[11px]', hover === i ? 'text-fg' : 'text-fg-3')}>{l.w}</span>
                  <span
                    className="anim-grow-x h-[18px] rounded-l-[5px] rounded-r-[2px]"
                    style={{ width: `${(l.w / max) * 100}%`, background: W_COLOR, transformOrigin: 'right' }}
                  />
                </div>
                <div className="flex items-center justify-center gap-1 text-[11.5px] font-medium text-fg-2">
                  {l.level}
                  {l.nb > 0 && <span title={`${l.nb} non-binary`} className="size-[5px] rounded-full" style={{ background: NB_COLOR }} />}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="anim-grow-x h-[18px] rounded-l-[2px] rounded-r-[5px]"
                    style={{ width: `${(l.m / max) * 100}%`, background: M_COLOR }}
                  />
                  <span className={cn('num text-[11px]', hover === i ? 'text-fg' : 'text-fg-3')}>{l.m}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-fg-3">
            <span className="size-[5px] rounded-full" style={{ background: NB_COLOR }} /> {nb} non-binary colleagues across 4 levels
          </div>
          <span className="sr-only" aria-live="polite">
            {hl ? `${hl.level}: ${hl.w} women, ${hl.m} men${hl.nb ? `, ${hl.nb} non-binary` : ''}` : ''}
          </span>
          <ChartDataTable
            caption={ariaLabel}
            columns={[
              { key: 'level', label: 'Level' },
              { key: 'women', label: 'Women' },
              { key: 'men', label: 'Men' },
              { key: 'nonBinary', label: 'Non-binary' },
              { key: 'total', label: 'Total' },
            ]}
            rows={levelMixToRows()}
          />
        </div>
        <div className="flex flex-col gap-2.5">
          <Stat k="Women overall" v={`${((women / total) * 100).toFixed(1)}%`} note="+1.8 pts YoY" />
          <Stat k="Women in leadership" v={`${Math.round((leadW / leadT) * 100)}%`} note={`${leadW} of ${leadT} managers and above`} />
          <Stat k="Pay equity ratio" v="0.98" note="Adjusted, same level and role" />
        </div>
      </div>
    </Card>
  )
}

function Stat({ k, v, note }: { k: string; v: string; note: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-4 py-3 ring-1 ring-border">
      <div className="text-[12px] text-fg-3">{k}</div>
      <div className="num mt-0.5 text-[22px] font-medium tracking-[-0.03em] text-fg">{v}</div>
      <div className="text-[11.5px] text-fg-3">{note}</div>
    </div>
  )
}
