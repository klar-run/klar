import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  CalendarSync,
  ChartPie,
  ChevronsLeft,
  ChevronsUpDown,
  CircleHelp,
  Clock,
  CreditCard,
  Ellipsis,
  FileText,
  Flag,
  Flame,
  Hourglass,
  Landmark,
  LayoutDashboard,
  ListFilter,
  PiggyBank,
  Plus,
  Settings,
  Share2,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react'
import { AppFrame, Body, Breadcrumb, Content, MainPanel, NavGroup, NavItem, NavTree, Sidebar, TopBar } from '@/components/shell'
import { Avatar, AvatarStack, Button, Card, IconButton, SearchField } from '@/components/ui'
import { DotColumns, TickBars } from '@/components/charts'
import { series } from '@/lib/format'
import { cn } from '@/lib/cn'
import { BudgetBoard } from './Board'
import { CashflowCalendar } from './CashflowCalendar'
import { SavingsProjection, UpcomingBills } from './Projection'
import { SpendRings } from './SpendRings'

export default function Hearth() {
  return (
    <AppFrame>
      <HearthSidebar />
      <MainPanel flush>
        <TopBar
          left={<Breadcrumb items={['Finance', 'Overview']} separator="›" icons={[Wallet, ChartPie]} />}
          className="@5xl/app:grid-cols-[auto_minmax(0,1fr)_auto]"
          center={<SearchField className="mx-auto max-w-[460px]" placeholder="Search transactions…" />}
          right={
            <>
              <Button variant="ghost" icon={Upload} className="hidden @min-[1400px]/app:inline-flex">Export</Button>
              <Button variant="ghost" icon={Share2}>Share</Button>
              <span className="mx-1 hidden h-5 w-px bg-border-strong @min-[1400px]/app:block" />
              <Button variant="accent" icon={Plus}>Add transaction</Button>
            </>
          }
        />
        <Body>
          <Content inner="gap-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-[22px] font-semibold tracking-[-0.025em]">Financial overview</h1>
                <p className="mt-1 text-[14.5px] text-fg-3">November 2026 income, expenses, savings and goals</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="hidden text-[12.5px] text-fg-3 @5xl/app:inline">Shared with family</span>
                <AvatarStack names={['Astrid Nyberg', 'Erik Nyberg', 'Maja Nyberg', 'Linnea Nyberg', 'Olav Nyberg']} variant="photo" size={30} max={3} />
              </div>
            </div>
            <Kpis />
            <FinancesBar />
            <BudgetBoard />
            <div className="grid gap-5 @min-[1400px]/app:grid-cols-[1.55fr_1fr]">
              <CashflowCalendar />
              <SpendRings />
            </div>
            <div className="grid gap-5 @min-[1400px]/app:grid-cols-[1.55fr_1fr]">
              <SavingsProjection />
              <UpcomingBills />
            </div>
          </Content>
        </Body>
      </MainPanel>
    </AppFrame>
  )
}

/* ------------------------------------------------------------------ */
/*  Sidebar                                                           */
/* ------------------------------------------------------------------ */

function SunMark({ size = 22 }: { size?: number }) {
  const rays = 12
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {Array.from({ length: rays }, (_, i) => {
        const a = (i / rays) * Math.PI * 2 - Math.PI / 2
        const r0 = 4.6
        const r1 = i % 2 ? 9.2 : 11
        return (
          <line
            key={i}
            x1={12 + r0 * Math.cos(a)}
            y1={12 + r0 * Math.sin(a)}
            x2={12 + r1 * Math.cos(a)}
            y2={12 + r1 * Math.sin(a)}
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            opacity={i % 2 ? 0.7 : 1}
          />
        )
      })}
      <circle cx={12} cy={12} r={2.4} fill="var(--accent)" />
    </svg>
  )
}

function AccountItem({ icon: Icon, label, color, dot }: { icon: LucideIcon; label: string; color: string; dot?: boolean }) {
  return (
    <button type="button" className="group flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[14.5px] text-fg-2 transition-colors hover:bg-surface hover:text-fg">
      <span
        className="grid size-[22px] shrink-0 place-items-center rounded-[6px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_1px_2px_rgba(0,0,0,.12)]"
        style={{ background: color }}
      >
        <Icon size={13} strokeWidth={2.3} />
      </span>
      <span className="flex-1 truncate">{label}</span>
      {dot && <span className="size-2 rounded-full bg-red shadow-[0_0_0_3px_color-mix(in_oklab,var(--red)_18%,transparent)]" />}
    </button>
  )
}

function HearthSidebar() {
  return (
    <Sidebar
      width={268}
      className="bg-surface-2 dark:bg-frame"
      header={
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
          <span className="flex items-center gap-2 text-fg">
            <SunMark />
            <span className="text-[20px] font-semibold tracking-[-0.04em]">hearth</span>
          </span>
          <IconButton icon={ChevronsLeft} label="Collapse sidebar" size="xs" variant="outline" />
        </div>
      }
      footer={
        <div className="flex flex-col gap-0.5">
          <NavItem icon={CircleHelp} label="Help center" />
          <NavItem icon={Settings} label="Settings" />
          <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-border bg-surface p-2.5 shadow-card">
            <Avatar name="Astrid Nyberg" variant="photo" size={34} className="rounded-[9px]" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-medium">Astrid Nyberg</div>
              <div className="truncate text-[12px] text-fg-3">astrid@hearth.family</div>
            </div>
            <ChevronsUpDown size={15} className="text-fg-3" />
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-0.5">
        <NavItem icon={LayoutDashboard} label="Dashboard" active />
        <NavItem icon={ChartPie} label="Analytics" />
      </div>
      <NavGroup label="Transactions">
        <NavItem icon={ArrowLeftRight} label="All transactions" />
        <NavTree>
          <NavItem size="sm" icon={ArrowDownLeft} label="Income" count={12} />
          <NavItem size="sm" icon={ArrowUpRight} label="Expenses" count={8} />
          <NavItem size="sm" icon={Clock} label="Pending" count={5} />
        </NavTree>
        <NavItem icon={CalendarSync} label="Recurring bills" />
      </NavGroup>
      <NavGroup label="Accounts">
        <AccountItem icon={CreditCard} label="Cards & bank" color="#26262c" dot />
        <AccountItem icon={PiggyBank} label="Savings" color="var(--accent)" />
        <AccountItem icon={TrendingUp} label="Investments" color="var(--orange)" />
        <AccountItem icon={Flag} label="Goals" color="var(--green)" />
      </NavGroup>
      <NavGroup label="Planning">
        <NavItem icon={Bookmark} label="Savings goals" />
        <NavItem icon={Hourglass} label="Budget limits" />
      </NavGroup>
    </Sidebar>
  )
}

/* ------------------------------------------------------------------ */
/*  KPI cards                                                         */
/* ------------------------------------------------------------------ */

const balanceCols = series(46, { seed: 4, base: 50, spread: 30, smooth: 0.35 })
const incomeTicks = series(52, { seed: 9, base: 40, spread: 30, trend: 0.9, smooth: 0.2 })

function KpiHead({ icon: Icon, color, label, right }: { icon: LucideIcon; color: string; label: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-[14px] text-fg-2">
        <span className="grid size-[22px] place-items-center rounded-[6px]" style={{ background: `color-mix(in oklab, ${color} 14%, transparent)`, color }}>
          <Icon size={13} strokeWidth={2.3} />
        </span>
        {label}
      </span>
      {right}
    </div>
  )
}

function Kpis() {
  return (
    <div className="grid gap-4 @4xl/app:grid-cols-3">
      <Card className="flex flex-col p-5">
        <KpiHead
          icon={Wallet}
          color="var(--red)"
          label="Balance overview"
          right={
            <span className="num inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-surface-2 px-2 text-[12.5px] font-semibold">
              <ArrowUp size={12} strokeWidth={2.6} className="text-green" /> 8.2%
            </span>
          }
        />
        <div className="num mt-4 text-[36px] leading-none font-semibold tracking-[-0.04em]">$24,580</div>
        <div className="mt-2 text-[13.5px] text-fg-3">Total balance · 4 accounts</div>
        <DotColumns className="mt-auto pt-5" values={balanceCols} band={[18, 27]} height={46} color="var(--orange)" dot={3} />
      </Card>
      <Card className="flex flex-col p-5">
        <KpiHead icon={CalendarDays} color="var(--accent)" label="Monthly income" right={<IconButton icon={Ellipsis} label="Income options" size="xs" />} />
        <div className="num mt-4 text-[36px] leading-none font-semibold tracking-[-0.04em]">$6,450</div>
        <div className="mt-2 text-[13.5px] text-fg-3">
          <span className="num font-semibold text-green">+3.1%</span> vs. October
        </div>
        <TickBars className="mt-auto pt-5" values={incomeTicks} height={46} color="var(--accent)" activeFrom={34} />
      </Card>
      <Card className="flex flex-col p-5">
        <KpiHead
          icon={CreditCard}
          color="var(--green)"
          label="Spending"
          right={
            <button aria-label="Open spending" className="grid size-7 place-items-center rounded-full bg-surface-3 text-fg-2 transition-colors hover:text-fg">
              <ArrowUpRight size={14} />
            </button>
          }
        />
        <div className="num mt-4 text-[36px] leading-none font-semibold tracking-[-0.04em]">$3,920</div>
        <div className="mt-2 text-[13.5px] text-fg-3">
          <span className="num font-semibold text-fg-2">61%</span> of income spent · <span className="num">$2,530</span> left
        </div>
        <SpendBar value={61} />
      </Card>
    </div>
  )
}

function SpendBar({ value }: { value: number }) {
  return (
    <div className="mt-auto pt-5">
      <div className="relative h-[22px] rounded-[8px] bg-surface-3 p-[3px] ring-1 ring-border ring-inset">
        <div
          className="anim-grow-x relative h-full rounded-[6px]"
          style={{ width: `${value}%`, background: 'linear-gradient(90deg, color-mix(in oklab, var(--green) 85%, white), var(--green))', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.25)' }}
        >
          <span className="absolute top-1/2 left-[3px] h-[10px] w-[10px] -translate-y-1/2 rounded-[3px] bg-white shadow-[0_0_0_1.5px_color-mix(in_oklab,var(--green)_60%,black)]" />
          <span className="absolute top-1/2 right-[5px] h-2.5 w-[2px] -translate-y-1/2 rounded-full bg-white/70" />
        </div>
        <span className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-fg-2" style={{ left: `${(4300 / 6450) * 100}%` }} />
      </div>
      <div className="num relative mt-1.5 flex justify-between text-[11px] text-fg-3">
        <span>$0</span>
        <span className="absolute -translate-x-1/2 font-medium text-fg-2" style={{ left: `${(4300 / 6450) * 100}%` }}>
          Budget $4,300
        </span>
        <span>$6,450</span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  My finances bar                                                   */
/* ------------------------------------------------------------------ */

function FinancesBar() {
  const tabs: { id: string; label: string; icon: LucideIcon }[] = [
    { id: 'summary', label: 'Summary', icon: FileText },
    { id: 'board', label: 'Budget board', icon: Flame },
    { id: 'tx', label: 'Transactions', icon: ArrowLeftRight },
    { id: 'goals', label: 'Goals', icon: Landmark },
  ]
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
      <h2 className="text-[18px] font-semibold tracking-[-0.02em]">My finances</h2>
      <span className="mx-1 h-5 w-px bg-border-strong" />
      <div className="flex items-center gap-1">
        {tabs.map((t) => {
          const on = t.id === 'board'
          return (
            <button
              key={t.id}
              type="button"
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-[10px] px-3 text-[14px] font-medium transition-colors',
                on ? 'bg-surface-3 text-fg ring-1 ring-border' : 'text-fg-3 hover:bg-surface-2 hover:text-fg-2',
              )}
            >
              <t.icon size={15} strokeWidth={2} />
              {t.label}
            </button>
          )
        })}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Button size="md" icon={ListFilter}>Filter</Button>
        <Button size="md" icon={CalendarDays}>2026</Button>
      </div>
    </div>
  )
}
