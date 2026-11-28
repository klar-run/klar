import { Bell, CalendarDays, ChevronDown, CircleHelp, Download, Store } from 'lucide-react'
import { AppFrame } from '@/components/shell'
import { Avatar, Button, IconButton, SearchField, SelectButton, StatusDot } from '@/components/ui'
import { cn } from '@/lib/cn'
import { KpiRow } from './Kpis'
import { RadialClock } from './RadialClock'
import { ProductGrid } from './ProductGrid'
import { HexMap } from './HexMap'
import { FunnelStairs } from './FunnelStairs'
import { ChannelMix, RecentOrders } from './Orders'

export default function Fieldstone() {
  return (
    <AppFrame className="flex-col">
      <AppHeader />
      <main className="scroll-thin min-h-0 flex-1 overflow-y-auto bg-panel">
        <div className="mx-auto flex max-w-[1680px] flex-col gap-5 px-5 pt-6 pb-8 @5xl/app:px-8">
          <PageHeader />
          <KpiRow />
          <div className="grid gap-5 @6xl/app:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
            <RadialClock />
            <ProductGrid />
          </div>
          <div className="grid gap-5 @6xl/app:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <HexMap />
            <FunnelStairs />
          </div>
          <div className="grid gap-5 @6xl/app:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <RecentOrders />
            <ChannelMix />
          </div>
        </div>
      </main>
    </AppFrame>
  )
}

/* ------------------------------------------------------------------ */

/** Fieldstone mark: three stacked river stones. */
function StoneMark() {
  return (
    <span className="grid size-9 place-items-center rounded-[11px] bg-[linear-gradient(160deg,#14b8a6,#0b6f66)] shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_2px_6px_rgba(0,0,0,.12)]">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <ellipse cx="12" cy="18.6" rx="8.6" ry="3" fill="#fff" />
        <ellipse cx="11.2" cy="12.9" rx="6.2" ry="2.6" fill="#fff" fillOpacity=".82" />
        <ellipse cx="12.6" cy="7.6" rx="4" ry="2.2" fill="#fff" fillOpacity=".64" />
        <circle cx="13.4" cy="3.3" r="1.25" fill="#fff" fillOpacity=".5" />
      </svg>
    </span>
  )
}

const nav = ['Overview', 'Orders', 'Products', 'Customers', 'Marketing', 'Analytics']

function AppHeader() {
  return (
    <header className="flex h-[68px] shrink-0 items-center gap-6 border-b border-border bg-frame px-5 @5xl/app:px-6">
      <span className="flex items-center gap-2.5">
        <StoneMark />
        <span className="text-[17px] font-semibold tracking-[-0.03em]">Fieldstone</span>
      </span>
      <nav aria-label="Primary" className="hidden items-center gap-1 rounded-full border border-border bg-surface-2 p-1 @4xl/app:flex">
        {nav.map((n, i) => (
          <button
            key={n}
            type="button"
            aria-current={i === 0 ? 'page' : undefined}
            className={cn(
              'relative h-8 rounded-full px-3.5 text-[13.5px] font-medium transition-colors',
              i === 0 ? 'bg-invert text-invert-fg shadow-btn' : 'text-fg-3 hover:bg-surface-3 hover:text-fg',
              i > 3 && 'hidden @6xl/app:block',
            )}
          >
            {n}
            {n === 'Orders' && <span className="num ml-1.5 rounded-full bg-accent px-1.5 py-px text-[10px] font-semibold text-white">12</span>}
          </button>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <SearchField placeholder="Search orders, products…" className="hidden w-72 @7xl/app:flex" />
        <IconButton icon={CircleHelp} label="Help" className="hidden @5xl/app:inline-flex" />
        <IconButton icon={Bell} label="Notifications" dot />
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-[10px] border border-border-strong bg-surface pr-2.5 pl-1.5 text-[13px] font-medium shadow-btn hover:bg-surface-2"
        >
          <span className="grid size-6 place-items-center rounded-md bg-accent/12 text-accent">
            <Store size={14} />
          </span>
          fieldstone.co
          <StatusDot tone="green" />
          <ChevronDown size={14} className="text-fg-3" />
        </button>
        <Avatar name="Inès Laurent" variant="photo" size={34} className="ml-1" />
      </div>
    </header>
  )
}

function PageHeader() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-semibold tracking-[-0.03em]">Good afternoon, Inès</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[14px] text-fg-3">
          Thursday, November 26
          <span className="text-fg-4">·</span>
          <span className="flex items-center gap-1.5">
            <StatusDot tone="green" pulse /> 38 shoppers on the store right now
          </span>
        </p>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-[10px] border border-border-strong bg-surface shadow-btn">
          <button type="button" className="flex h-8 items-center gap-1.5 border-r border-border px-3 text-[13px] font-medium">
            <CalendarDays size={14} className="text-fg-3" /> Today <ChevronDown size={13} className="text-fg-3" />
          </button>
          <button type="button" className="flex h-8 items-center gap-1.5 px-3 text-[13px] text-fg-2">
            vs. last Thursday <ChevronDown size={13} className="text-fg-3" />
          </button>
        </div>
        <SelectButton size="sm" className="hidden @5xl/app:inline-flex">All channels</SelectButton>
        <Button variant="accent" icon={Download}>Export</Button>
      </div>
    </div>
  )
}
