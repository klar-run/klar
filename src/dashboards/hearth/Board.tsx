import type { LucideIcon } from 'lucide-react'
import {
  Baby,
  Bookmark,
  CalendarDays,
  CircleDollarSign,
  Ellipsis,
  Fuel,
  GraduationCap,
  House,
  KeyRound,
  Lightbulb,
  Palette,
  Plane,
  Plus,
  ReceiptText,
  ShieldCheck,
  ShoppingBasket,
  ShoppingCart,
  TrendingUp,
  Utensils,
} from 'lucide-react'
import { IconButton, type Tone, toneVar } from '@/components/ui'
import { cn } from '@/lib/cn'
import { txns, type CatId } from './data'

const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const txn = (day: number, cat: CatId) => txns.find((t) => t.day === day && t.cat === cat)!

type Status = 'Paid' | 'Overdue' | 'Cleared' | 'Pending' | 'On track' | 'In progress' | 'Almost there' | 'Deposited' | 'Awaiting'

const statusTone: Record<Status, Tone> = {
  Paid: 'green',
  Overdue: 'red',
  Cleared: 'green',
  Pending: 'amber',
  'On track': 'violet',
  'In progress': 'amber',
  'Almost there': 'green',
  Deposited: 'green',
  Awaiting: 'blue',
}

interface Item {
  cat: string
  icon: LucideIcon
  status: Status
  title: string
  amount: string
  of?: string
  progress?: { value: number; color: string }
  date: string
  note: string
  noteTone?: string
}

const columns: { title: string; icon: LucideIcon; add: string; items: Item[] }[] = [
  {
    title: 'Bills & fixed',
    icon: ReceiptText,
    add: 'Add bill',
    items: [
      { cat: 'Housing', icon: House, status: 'Paid', title: 'Mortgage · November', amount: '$1,840.00', date: 'Due Nov 1, 2026', note: 'Paid Oct 30' },
      { cat: 'Utilities', icon: Lightbulb, status: 'Overdue', title: 'Electric & gas', amount: '$142.60', date: 'Due Nov 20, 2026', note: '7 days late', noteTone: 'var(--red)' },
      { cat: 'Kids', icon: Baby, status: 'Pending', title: "Kids' swim lessons", amount: '$96.00', date: 'Due Nov 30, 2026', note: 'In 3 days' },
    ],
  },
  {
    title: 'Daily spending',
    icon: ShoppingCart,
    add: 'Add expense',
    items: [
      { cat: 'Groceries', icon: ShoppingBasket, status: 'Pending', title: txn(27, 'groceries').name, amount: usd(txn(27, 'groceries').amount), date: 'Nov 27, 2026', note: 'Weekly shop' },
      { cat: 'Dining', icon: Utensils, status: 'Cleared', title: txn(26, 'dining').name, amount: usd(txn(26, 'dining').amount), date: 'Nov 26, 2026', note: 'Erik paid' },
      { cat: 'Transport', icon: Fuel, status: 'Cleared', title: txn(24, 'transport').name, amount: usd(txn(24, 'transport').amount), date: 'Nov 24, 2026', note: 'Family car' },
    ],
  },
  {
    title: 'Savings goals',
    icon: Bookmark,
    add: 'Add goal',
    items: [
      { cat: 'Safety', icon: ShieldCheck, status: 'On track', title: 'Emergency fund', amount: '$8,400', of: '/of $10,000', progress: { value: 84, color: 'var(--violet)' }, date: "Target Jun '27", note: '$1,600 left' },
      { cat: 'Travel', icon: Plane, status: 'In progress', title: 'Summer trip · Lisbon', amount: '$2,100', of: '/of $5,000', progress: { value: 42, color: 'var(--red)' }, date: "Target Jul '27", note: '$2,900 left' },
      { cat: 'Education', icon: GraduationCap, status: 'Almost there', title: "Maja's new laptop", amount: '$1,820', of: '/of $2,000', progress: { value: 91, color: 'var(--green)' }, date: "Target Dec '26", note: '$180 left' },
    ],
  },
  {
    title: 'Income',
    icon: TrendingUp,
    add: 'Log income',
    items: [
      { cat: 'Salary', icon: CircleDollarSign, status: 'Deposited', title: 'Payroll · Astrid (2 deposits)', amount: '+$4,800.00', date: 'Nov 7 & Nov 21', note: 'Bi-weekly' },
      { cat: 'Freelance', icon: Palette, status: 'Deposited', title: 'Illustration commission', amount: '+$1,200.00', date: 'Nov 14', note: 'Wire transfer' },
      { cat: 'Rental', icon: KeyRound, status: 'Awaiting', title: 'Garage rental · Erik', amount: '+$450.00', date: 'Due Nov 30', note: 'Awaiting' },
    ],
  },
]

export function BudgetBoard() {
  return (
    <div className="grid gap-3 @4xl/app:grid-cols-2 @6xl/app:grid-cols-4">
      {columns.map((col) => (
        <section key={col.title} className="flex min-w-0 flex-col rounded-[18px] bg-surface-3/70 p-2 ring-1 ring-border dark:bg-frame">
          <header className="flex h-10 items-center gap-2 px-2">
            <col.icon size={16} strokeWidth={2} className="text-fg-3" />
            <h3 className="text-[14px] font-semibold tracking-[-0.01em]">{col.title}</h3>
            <span className="num grid h-5 min-w-5 place-items-center rounded-md border border-border-strong bg-surface px-1 text-[11px] font-medium text-fg-2">
              {col.items.length}
            </span>
            <IconButton icon={Ellipsis} label={`${col.title} actions`} size="xs" className="ml-auto" />
          </header>
          <div className="flex flex-col gap-2">
            {col.items.map((it) => (
              <BoardCard key={it.title} it={it} />
            ))}
          </div>
          <button
            type="button"
            className="mt-2 flex h-9 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong text-[13px] text-fg-3 transition-colors hover:border-fg-4 hover:bg-surface hover:text-fg"
          >
            <Plus size={14} /> {col.add}
          </button>
        </section>
      ))}
    </div>
  )
}

function BoardCard({ it }: { it: Item }) {
  const tone = toneVar[statusTone[it.status]]
  return (
    <article className="group cursor-grab rounded-[14px] border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,16,24,.04)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-pop dark:bg-surface-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium text-fg-3">
          <it.icon size={14} strokeWidth={2} className="shrink-0" />
          <span className="truncate">{it.cat}</span>
        </span>
        <span
          className="inline-flex h-[22px] shrink-0 items-center rounded-md px-1.5 text-[11.5px] font-medium"
          style={{ color: `color-mix(in oklab, ${tone} 85%, var(--fg))`, background: `color-mix(in oklab, ${tone} 12%, transparent)` }}
        >
          {it.status}
        </span>
      </div>
      <div className="mt-3 truncate text-[14px] text-fg-2">{it.title}</div>
      <div className="mt-0.5 flex items-baseline gap-1.5">
        <span className="num text-[21px] font-semibold tracking-[-0.03em]">{it.amount}</span>
        {it.of && <span className="num text-[13.5px] text-fg-3">{it.of}</span>}
      </div>
      {it.progress && (
        <div className="relative mt-3 h-[5px] rounded-full bg-surface-4">
          <div className="anim-grow-x h-full rounded-full" style={{ width: `${it.progress.value}%`, background: it.progress.color }} />
          <span
            className="absolute top-1/2 size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-surface"
            style={{ left: `${it.progress.value}%`, borderColor: it.progress.color }}
          />
        </div>
      )}
      <div className={cn('flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border pt-2.5 text-[12px]', it.progress ? 'mt-3' : 'mt-3.5')}>
        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-fg-2">
          <CalendarDays size={13} className="text-fg-3" />
          <span className="num">{it.date}</span>
        </span>
        <span className="num ml-auto min-w-0 truncate text-right text-fg-3" style={it.noteTone ? { color: it.noteTone } : undefined}>
          {it.note}
        </span>
      </div>
    </article>
  )
}
