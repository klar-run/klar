import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Baby, Car, House, ShoppingBasket, Utensils, type LucideIcon } from 'lucide-react'
import { Card, CardHeader, SelectButton } from '@/components/ui'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { categories, type CatId } from './data'

const icons: Record<CatId, LucideIcon> = { home: House, groceries: ShoppingBasket, transport: Car, dining: Utensils, kids: Baby }

const rad = (d: number) => (d * Math.PI) / 180
const pt = (cx: number, cy: number, r: number, deg: number) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))] as const
function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const [x0, y0] = pt(cx, cy, r, a0)
  const [x1, y1] = pt(cx, cy, r, a1)
  return `M${x0},${y0} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1},${y1}`
}

/** 100% of a category's budget limit = this many degrees. Overspend keeps going. */
const FULL = 252
const START = -90

/** One row per category: spent, limit, share of budget and what's left. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function spendRingsToRows(data: { label: string; spent: number; limit: number }[] = categories) {
  return data.map((c) => ({ category: c.label, spent: c.spent, limit: c.limit, percentOfLimit: Math.round((c.spent / c.limit) * 100), left: c.limit - c.spent }))
}

/**
 * Concentric budget rings. Each ring's track ends at the budget limit
 * (a notch marks it); spending past the limit keeps drawing as a red
 * overrun beyond the notch, so an overspent category is impossible to miss.
 * Hover, tap or use the arrow keys to focus a category.
 * Comfortable for 3–6 categories (each adds a ring).
 */
export function SpendRings({ ariaLabel = 'Spending by category against budget' }: { ariaLabel?: string } = {}) {
  const gid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<CatId | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const touch = useRef(false)
  // A tap keeps the category focused until the next tap elsewhere.
  useEffect(() => {
    if (hover == null || !touch.current) return
    const off = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setHover(null)
    }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [hover])
  const markProps = (id: CatId) => ({
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setHover(id)
    },
    onPointerDown: (e: PointerEvent) => {
      touch.current = e.pointerType !== 'mouse'
      setHover(id)
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setHover(null)
    },
  })
  const onKey = (e: KeyboardEvent) => {
    const i = hover ? categories.findIndex((c) => c.id === hover) : -1
    const last = categories.length - 1
    let next: number | null | undefined
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = i < 0 ? 0 : Math.min(last, i + 1)
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = i < 0 ? last : Math.max(0, i - 1)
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
    setHover(next == null ? null : categories[next].id)
  }
  const size = 272
  const cx = size / 2
  const cy = size / 2
  const thick = 14
  const gap = 4
  const spent = categories.reduce((a, c) => a + c.spent, 0)
  const limit = categories.reduce((a, c) => a + c.limit, 0)
  const focus = hover ? categories.find((c) => c.id === hover)! : null

  return (
    <Card className="flex flex-col p-6">
      <CardHeader title="Spending by category" subtitle="November vs. budget limits" action={<SelectButton>Nov 2026</SelectButton>} />
      <div ref={rootRef} className="relative mt-4 @container">
      <div className="grid items-center gap-x-8 @[640px]:grid-cols-[auto_minmax(0,1fr)]">
      <div
        className={cn('flex justify-center', FOCUS_RING)}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
        style={{ touchAction: 'pan-y' }}
        aria-label={`${ariaLabel}. Use arrow keys to read each category.`}
      >
        <svg width={size} height={size} className="overflow-visible" role="img" aria-label={ariaLabel}>
          <defs>
            <filter id={`${gid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation={3} />
            </filter>
          </defs>
          {categories.map((c, i) => {
            const r = size / 2 - thick / 2 - 4 - i * (thick + gap)
            const v = c.spent / c.limit
            const end = START + FULL * Math.min(v, 1)
            const over = v > 1 ? START + FULL * v : null
            const dim = hover != null && hover !== c.id
            const [lx, ly] = pt(cx, cy, r, START + FULL)
            return (
              <g
                key={c.id}
                {...markProps(c.id)}
                style={{ opacity: dim ? 0.35 : 1, transition: 'opacity .2s' }}
                className="cursor-pointer"
              >
                <path d={arc(cx, cy, r, START, START + FULL)} fill="none" stroke="var(--surface-3)" strokeWidth={thick} strokeLinecap="round" />
                <path d={arc(cx, cy, r, START, end)} fill="none" stroke={c.color} strokeWidth={thick} strokeLinecap="round" className="anim-fade" />
                {over && (
                  <>
                    <path d={arc(cx, cy, r, START + FULL, over)} fill="none" stroke="var(--red)" strokeWidth={thick} strokeLinecap="round" filter={`url(#${gid}-glow)`} opacity={0.55} />
                    <path d={arc(cx, cy, r, START + FULL - 2, over)} fill="none" stroke="var(--red)" strokeWidth={thick} strokeLinecap="round" />
                  </>
                )}
                <circle cx={lx} cy={ly} r={2} fill={v > 1 ? 'var(--surface)' : 'var(--fg-4)'} />
                <text
                  x={cx - 8}
                  y={cy - r + 4}
                  textAnchor="end"
                  className={cn('num text-[11px] font-semibold', v > 1 ? 'fill-red' : 'fill-fg-2')}
                >
                  {/* Category name: hidden on screen (the list beside names it), shown in exported images. */}
                  <tspan className="hidden">{c.label} </tspan>
                  {Math.round(v * 100)}%
                </text>
              </g>
            )
          })}
          <g>
            <text x={cx} y={cy - 4} textAnchor="middle" className="num fill-fg text-[22px] font-semibold" style={{ letterSpacing: '-0.03em' }}>
              {focus ? `$${focus.spent.toLocaleString()}` : `$${spent.toLocaleString()}`}
            </text>
            <text x={cx} y={cy + 14} textAnchor="middle" className="fill-fg-3 text-[11px]">
              {focus ? `of $${focus.limit.toLocaleString()}` : `of $${limit.toLocaleString()}`}
            </text>
          </g>
        </svg>
      </div>
      <div className="mt-4 mb-4 flex flex-col @[640px]:my-0">
        {categories.map((c) => {
          const Icon = icons[c.id]
          const v = c.spent / c.limit
          const left = c.limit - c.spent
          return (
            <div
              key={c.id}
              {...markProps(c.id)}
              className={cn('flex h-11 items-center gap-3 border-t border-border text-[13px] transition-colors', hover === c.id ? 'text-fg' : 'text-fg-2')}
            >
              <span className="grid size-6 place-items-center rounded-md" style={{ background: `color-mix(in oklab, ${c.color} 14%, transparent)`, color: c.color }}>
                <Icon size={13} strokeWidth={2.2} />
              </span>
              <span className="min-w-0 flex-1 truncate">{c.label}</span>
              <span className="num font-medium text-fg">${c.spent.toLocaleString()}</span>
              <span className={cn('num w-[74px] text-right text-[12px]', left < 0 ? 'font-semibold text-red' : 'text-fg-3')}>
                {left < 0 ? `$${-left} over` : `$${left} left`}
              </span>
              <span className="sr-only">{Math.round(v * 100)}% of budget</span>
            </div>
          )
        })}
      </div>
      </div>
      <span className="sr-only" aria-live="polite">
        {focus ? `${focus.label}: $${focus.spent.toLocaleString()} of $${focus.limit.toLocaleString()}, ${Math.round((focus.spent / focus.limit) * 100)}% of budget` : ''}
      </span>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'category', label: 'Category' },
          { key: 'spent', label: 'Spent', format: (v) => `$${(v as number).toLocaleString()}` },
          { key: 'limit', label: 'Budget', format: (v) => `$${(v as number).toLocaleString()}` },
          { key: 'percentOfLimit', label: '% of budget', format: (v) => `${v}%` },
          { key: 'left', label: 'Left', format: (v) => ((v as number) < 0 ? `$${-(v as number)} over` : `$${v}`) },
        ]}
        rows={spendRingsToRows()}
      />
      </div>
      <div className="mt-auto flex items-center gap-3 rounded-xl bg-surface-2 px-3.5 py-3 ring-1 ring-border">
        <span className="num grid size-8 place-items-center rounded-full bg-[color-mix(in_oklab,var(--green)_14%,transparent)] text-[11px] font-semibold text-green">
          {Math.round((spent / limit) * 100)}%
        </span>
        <p className="text-[12.5px] leading-snug text-fg-2">
          <span className="num font-semibold text-fg">${(limit - spent).toLocaleString()} under</span> the November budget. Transport is the only category over its limit.
        </p>
      </div>
    </Card>
  )
}
