import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Card, CardHeader, IconButton } from '@/components/ui'
import { ChartDataTable } from '@/components/charts/a11y'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING, textW } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { billsDue, categories, expected, TODAY, txns, type CatId } from './data'

const catColor = Object.fromEntries(categories.map((c) => [c.id, c.color])) as Record<CatId, string>
const catLabel = Object.fromEntries(categories.map((c) => [c.id, c.label])) as Record<CatId, string>
const usdMoney = (n: number, d = 0) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const usdShort = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}K` : `$${Math.round(n)}`)

interface Money {
  money: (n: number, d?: number) => string
  /** Amount labels for a day cell, widest first: "$2.4K", "2.4K", "2K". */
  levels: (n: number) => string[]
}

/** Without locale/currency the original hand-built en-US format is kept exactly; otherwise Intl. */
function moneyFormat(locale?: string, currency?: string): Money {
  if (!locale && !currency) {
    return {
      money: usdMoney,
      levels: (n) => {
        const full = usdShort(n)
        const bare = full.slice(1)
        return [full, bare, n >= 1000 ? `${Math.round(n / 1000)}K` : bare]
      },
    }
  }
  const f = formatter(locale, currency)
  const round = new Intl.NumberFormat(locale ?? 'en-US', { notation: 'compact', maximumFractionDigits: 0 })
  return {
    money: (n, d = 0) => f.currency(n, d),
    levels: (n) => [f.currencyCompact(n), f.compact(n), round.format(n)],
  }
}

/** The widest amount label (without its sign) that fits `max` px at 10.5px semibold (`pad` = chip padding); '' when none fits. */
function fitAmount(levels: string[], sign: string, max: number, pad: number): string {
  for (const l of levels) if (textW(sign + l, 10.5, 600) + pad <= max) return l
  return ''
}
const billColor = { paid: 'var(--fg-4)', overdue: 'var(--red)', upcoming: 'var(--amber)' }

/* November 2026 starts on a Sunday; Monday-first grid with 6 weeks. */
const FIRST_OFFSET = 6
const DAYS_IN_MONTH = 30

interface Day {
  date: number
  inMonth: boolean
  weekend: boolean
  spend: number
  bills: number
  income: number
  txns: typeof txns
  dueBills: typeof billsDue
  expected: typeof expected
  dominant?: CatId
}

/** One row per day of the month, for CSV export and the data table. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function cashflowCalendarToRows(data: { txns?: typeof txns; billsDue?: typeof billsDue; expected?: typeof expected; days?: number } = {}) {
  const t = data.txns ?? txns
  const due = data.billsDue ?? billsDue
  const exp = data.expected ?? expected
  return Array.from({ length: data.days ?? DAYS_IN_MONTH }, (_, i) => {
    const day = i + 1
    const dt = t.filter((x) => x.day === day)
    const sum = (k: string) => Math.round(dt.filter((x) => x.kind === k).reduce((a, x) => a + x.amount, 0) * 100) / 100
    return {
      day,
      income: sum('in'),
      spend: sum('out'),
      bills: sum('bill'),
      expected: exp.filter((e) => e.day === day).reduce((a, e) => a + e.amount, 0),
      billsDue: due
        .filter((b) => b.day === day)
        .map((b) => `${b.name} (${b.status})`)
        .join('; '),
    }
  })
}

const FIRST_CELL = FIRST_OFFSET
const LAST_CELL = FIRST_OFFSET + DAYS_IN_MONTH - 1

/**
 * Month calendar of money in and out: payday chips, bill dots and a bubble
 * sized by everyday spend, coloured by its dominant category. Hover, tap or
 * use the arrow keys to read a day. Amounts abbreviate as cells narrow.
 * Comfortable for one month with up to ~20 transactions a day.
 */
export function CashflowCalendar({ locale, currency, ariaLabel = 'Cash-flow calendar, November 2026' }: { locale?: string; currency?: string; ariaLabel?: string } = {}) {
  const [hover, setHover] = useState<number | null>(null)
  const { money, levels } = useMemo(() => moneyFormat(locale, currency), [locale, currency])
  const [gridRef, { width: gridW }] = useMeasure()
  const rootRef = useRef<HTMLDivElement>(null)
  const touch = useRef(false)
  const cellW = gridW > 0 ? (gridW - 64 - 7 * 6) / 7 : Infinity
  const rows = useMemo(() => cashflowCalendarToRows(), [])

  // A tap keeps the readout until the next tap elsewhere.
  useEffect(() => {
    if (hover == null || !touch.current) return
    const off = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setHover(null)
    }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [hover])

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 } as Record<string, number>)[e.key]
    let next: number | null | undefined
    if (step) next = hover == null ? (step > 0 ? FIRST_CELL : LAST_CELL) : Math.max(FIRST_CELL, Math.min(LAST_CELL, hover + step))
    else if (e.key === 'Home') next = FIRST_CELL
    else if (e.key === 'End') next = LAST_CELL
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
  const cellPointer = (i: number, inMonth: boolean) => ({
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && inMonth) setHover(i)
    },
    onPointerDown: (e: PointerEvent) => {
      touch.current = e.pointerType !== 'mouse'
      setHover(inMonth ? i : null)
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setHover(null)
    },
  })

  const cells = useMemo<Day[]>(() => {
    return Array.from({ length: 42 }, (_, i) => {
      const date = i - FIRST_OFFSET + 1
      const inMonth = date >= 1 && date <= DAYS_IN_MONTH
      const dayTx = inMonth ? txns.filter((t) => t.day === date) : []
      const out = dayTx.filter((t) => t.kind === 'out')
      const byCat = new Map<CatId, number>()
      out.forEach((t) => t.cat && byCat.set(t.cat, (byCat.get(t.cat) ?? 0) + t.amount))
      const dominant = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
      const label = inMonth ? date : date < 1 ? 31 + date : date - DAYS_IN_MONTH
      return {
        date: label,
        inMonth,
        weekend: i % 7 >= 5,
        spend: out.reduce((a, t) => a + t.amount, 0),
        bills: dayTx.filter((t) => t.kind === 'bill').reduce((a, t) => a + t.amount, 0),
        income: dayTx.filter((t) => t.kind === 'in').reduce((a, t) => a + t.amount, 0),
        txns: dayTx,
        dueBills: inMonth ? billsDue.filter((b) => b.day === date) : [],
        expected: inMonth ? expected.filter((e) => e.day === date) : [],
        dominant,
      }
    })
  }, [])

  const maxSpend = Math.max(...cells.map((c) => c.spend))
  const weeks = Array.from({ length: 6 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
  const totalIn = txns.filter((t) => t.kind === 'in').reduce((a, t) => a + t.amount, 0)
  const totalOut = txns.filter((t) => t.kind !== 'in').reduce((a, t) => a + t.amount, 0)

  return (
    <Card className="p-6">
      <CardHeader
        title="Cash-flow calendar"
        subtitle="Money in and out, day by day"
        action={
          <div className="flex items-center gap-1 rounded-[10px] border border-border bg-surface-2 p-0.5">
            <IconButton icon={ChevronLeft} label="Previous month" size="xs" />
            <span className="px-1.5 text-[12.5px] font-medium">Nov 2026</span>
            <IconButton icon={ChevronRight} label="Next month" size="xs" />
          </div>
        }
      />
      <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border @5xl/app:grid-cols-4">
        <Kpi label="Received" value={money(totalIn)} note={`+${money(450)} expected`} color="var(--accent)" />
        <Kpi label="Spent" value={money(totalOut)} note="61% of income" color="var(--orange)" />
        <Kpi label="Net so far" value={`+${money(totalIn - totalOut)}`} note="Saved this month" color="var(--green)" />
        <Kpi label="Bills left" value="2" note={`${money(238.6, 2)} due`} color="var(--red)" />
      </div>

      <div ref={rootRef} className="relative">
      <div
        ref={gridRef}
        role="img"
        aria-label={`${ariaLabel}. Use arrow keys to read each day.`}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
        style={{ touchAction: 'pan-y' }}
        className={cn('mt-5 grid grid-cols-[repeat(7,minmax(0,1fr))_64px] gap-1.5', FOCUS_RING)}
      >
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <span key={d} className="pb-1 pl-1 text-[11.5px] font-medium text-fg-3">
            {d}
          </span>
        ))}
        <span className="pb-1 text-right text-[11.5px] font-medium text-fg-3">Week net</span>

        {weeks.map((week, w) => {
          const net = week.reduce((a, c) => a + c.income - c.spend - c.bills, 0)
          return [
            ...week.map((c, k) => {
              const i = w * 7 + k
              const isToday = c.inMonth && c.date === TODAY
              const future = c.inMonth && c.date > TODAY
              const size = c.spend ? 8 + 20 * Math.sqrt(c.spend / maxSpend) : 0
              return (
                <div
                  key={i}
                  {...cellPointer(i, c.inMonth)}
                  className={cn(
                    'relative h-[68px] rounded-[10px] border p-1.5 transition-colors',
                    c.inMonth ? 'border-border hover:border-border-strong' : 'border-transparent',
                    c.inMonth && (c.weekend ? 'bg-surface-2' : 'bg-surface'),
                    !c.inMonth && 'hatch',
                    isToday && 'border-transparent ring-2 ring-accent ring-offset-2 ring-offset-surface',
                    hover === i && 'z-20 shadow-pop',
                  )}
                >
                  <div className="flex items-start justify-between">
                    <span
                      className={cn(
                        'num grid h-5 min-w-5 place-items-center rounded-md px-1 text-[12px] font-medium',
                        !c.inMonth ? 'text-fg-4' : isToday ? 'bg-accent text-accent-fg' : future ? 'text-fg-3' : 'text-fg-2',
                      )}
                    >
                      {c.date}
                    </span>
                    <span className="mt-1 mr-0.5 flex gap-[3px]">
                      {c.dueBills.map((b) => (
                        <span
                          key={b.name}
                          className={cn('size-[7px] rounded-full', b.status === 'overdue' && 'shadow-[0_0_0_3px_color-mix(in_oklab,var(--red)_20%,transparent)]')}
                          style={{ background: billColor[b.status] }}
                        />
                      ))}
                    </span>
                  </div>
                  {c.income > 0 && (
                    <span className="num absolute bottom-1.5 left-1.5 inline-flex h-[18px] items-center rounded-[5px] bg-[color-mix(in_oklab,var(--accent)_14%,transparent)] px-1 text-[10.5px] font-semibold text-[color-mix(in_oklab,var(--accent)_85%,var(--fg))]">
                      <Amount sign="+" text={fitAmount(levels(c.income), '+', cellW - 12 - size, 8)} />
                    </span>
                  )}
                  {c.expected.map((e) => (
                    <span
                      key={e.name}
                      className="num absolute bottom-1.5 left-1.5 inline-flex h-[18px] items-center rounded-[5px] border border-dashed border-[color-mix(in_oklab,var(--accent)_50%,transparent)] px-1 text-[10.5px] font-semibold text-[color-mix(in_oklab,var(--accent)_75%,var(--fg))]"
                    >
                      <Amount sign="+" text={fitAmount(levels(e.amount), '+', cellW - 12 - size, 10)} />
                    </span>
                  ))}
                  {size > 0 && c.dominant && (
                    <span
                      className="anim-fade absolute right-1.5 bottom-1.5 rounded-full"
                      style={{
                        width: size,
                        height: size,
                        background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${catColor[c.dominant]} 55%, white), ${catColor[c.dominant]})`,
                        boxShadow: `0 2px 6px -2px color-mix(in oklab, ${catColor[c.dominant]} 70%, transparent)`,
                      }}
                    />
                  )}
                  {c.bills > 0 && !c.income && (
                    <span className="num absolute bottom-1.5 left-1.5 text-[10.5px] font-medium text-fg-3"><Amount sign="−" text={fitAmount(levels(c.bills), '−', cellW - 12 - (size ? size + 2 : 0), 0)} /></span>
                  )}
                  {hover === i && <DayTip c={c} alignRight={k >= 4} below={w < 2} money={money} />}
                </div>
              )
            }),
            <div key={`w${w}`} className="flex flex-col items-end justify-center gap-1 pr-0.5">
              <span className="num text-[12.5px] font-semibold" style={{ color: net >= 0 ? 'var(--green)' : 'var(--fg-2)' }}>
                {Math.abs(net) < 1 ? '—' : `${net >= 0 ? '+' : '−'}${levels(Math.abs(net))[0]}`}
              </span>
              <span className="h-1 w-10 overflow-hidden rounded-full bg-surface-3">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${Math.min(100, (Math.abs(net) / 2400) * 100)}%`, background: net >= 0 ? 'var(--green)' : 'var(--fg-4)', marginLeft: 'auto' }}
                />
              </span>
            </div>,
          ]
        })}
      </div>
      <span className="sr-only" aria-live="polite">
        {hover != null && cells[hover].inMonth ? dayText(cells[hover], money) : ''}
      </span>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'day', label: 'Day', format: (v) => `Nov ${v}` },
          { key: 'income', label: 'Income', format: (v) => money(v as number, 2) },
          { key: 'spend', label: 'Everyday spend', format: (v) => money(v as number, 2) },
          { key: 'bills', label: 'Bills paid', format: (v) => money(v as number, 2) },
          { key: 'expected', label: 'Expected income', format: (v) => money(v as number, 2) },
          { key: 'billsDue', label: 'Bills due', align: 'left' },
        ]}
        rows={rows}
      />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-fg-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-[4px] bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]" /> Payday
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-fg-4" />
          <span className="size-2 rounded-full bg-red" />
          <span className="size-2 rounded-full bg-amber" /> Bill paid · overdue · due
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-fg-3" />
          <span className="size-3 rounded-full bg-fg-3" /> Everyday spend, coloured by category
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5 text-fg-3">
          <span className="size-3 rounded-[4px] ring-2 ring-accent" /> Today
        </span>
      </div>
    </Card>
  )
}

function Kpi({ label, value, note, color }: { label: string; value: string; note: string; color: string }) {
  return (
    <div className="bg-surface px-3.5 py-3">
      <div className="flex items-center gap-1.5 text-[12px] text-fg-3">
        <span className="h-2.5 w-[3px] rounded-full" style={{ background: color }} />
        {label}
      </div>
      <div className="num mt-1 text-[19px] font-medium tracking-[-0.03em]">{value}</div>
      <div className="text-[11.5px] text-fg-3">{note}</div>
    </div>
  )
}

/** Sign and amount as separate text nodes, exactly as the original markup rendered them. */
function Amount({ sign, text }: { sign: string; text: string }) {
  return text ? (
    <>
      {sign}
      {text}
    </>
  ) : null
}

function dayText(c: Day, money: Money['money']) {
  const parts = [`Nov ${c.date}`]
  if (c.income) parts.push(`income ${money(c.income, 2)}`)
  if (c.spend) parts.push(`spent ${money(c.spend, 2)}`)
  if (c.bills) parts.push(`bills ${money(c.bills, 2)}`)
  c.dueBills.filter((b) => b.status !== 'paid').forEach((b) => parts.push(`${b.name} ${money(b.amount, 2)} ${b.status === 'overdue' ? 'overdue' : 'due'}`))
  c.expected.forEach((e) => parts.push(`expected ${e.name} ${money(e.amount, 2)}`))
  return parts.length > 1 ? parts.join(', ') : `Nov ${c.date}, nothing recorded`
}

function DayTip({ c, alignRight, below, money }: { c: Day; alignRight: boolean; below: boolean; money: Money['money'] }) {
  const rows = [
    ...c.txns.map((t) => ({
      name: t.name,
      amount: (t.kind === 'in' ? '+' : '−') + money(t.amount, 2),
      color: t.kind === 'in' ? 'var(--accent)' : t.cat ? catColor[t.cat] : 'var(--fg-4)',
      sub: t.kind === 'in' ? 'Income' : t.kind === 'bill' ? 'Bill · ' + catLabel[t.cat!] : catLabel[t.cat!],
    })),
    ...c.dueBills
      .filter((b) => b.status !== 'paid')
      .map((b) => ({ name: b.name, amount: money(b.amount, 2), color: billColor[b.status], sub: b.status === 'overdue' ? 'Overdue bill' : 'Bill due' })),
    ...c.expected.map((e) => ({ name: e.name, amount: '+' + money(e.amount, 2), color: 'var(--accent)', sub: 'Expected income' })),
  ]
  return (
    <div
      className={cn(
        'pointer-events-none absolute z-40 w-[240px] rounded-xl border border-border bg-surface p-3 shadow-pop',
        alignRight ? 'right-0' : 'left-0',
        below ? 'top-[calc(100%+8px)]' : 'bottom-[calc(100%+8px)]',
      )}
    >
      <div className="flex items-center justify-between text-[11.5px] font-medium text-fg-3">
        <span>
          {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][(c.date + 6) % 7]}, Nov {c.date}
        </span>
        {c.date === TODAY && <span className="text-accent">Today</span>}
      </div>
      {rows.length === 0 ? (
        <div className="mt-2 text-[12.5px] text-fg-3">{c.date > TODAY ? 'Nothing scheduled' : 'No spending — a quiet day'}</div>
      ) : (
        <div className="mt-2 flex flex-col gap-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="h-6 w-[3px] shrink-0 rounded-full" style={{ background: r.color }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-medium text-fg">{r.name}</div>
                <div className="truncate text-[11px] text-fg-3">{r.sub}</div>
              </div>
              <span className="num text-[12.5px] font-semibold">{r.amount}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
