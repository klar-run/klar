import { useMemo, useState } from 'react'
import {
  BarChart3,
  BellRing,
  CalendarDays,
  ChevronsUpDown,
  CircleHelp,
  Clock3,
  Gauge,
  GitFork,
  Image,
  LayoutDashboard,
  Megaphone,
  Plug,
  Plus,
  Radio,
  Search,
  Settings,
  Upload,
  UsersRound,
  Wallet,
  Layers,
} from 'lucide-react'
import { AppFrame, Body, Breadcrumb, Content, LogoTile, MainPanel, NavGroup, NavItem, Rail, RailDivider, RailItem, TopBar } from '@/components/shell'
import { Avatar, AvatarStack, Button, IconButton, SearchField, SelectButton } from '@/components/ui'
import { push, pacing } from './data'
import { Switch } from './ui'
import { CompareContext } from './context'
import { KpiRow } from './Kpis'
import { SpendSankey } from './SpendSankey'
import { RoasBubbles } from './RoasBubbles'
import { BudgetPacing } from './BudgetPacing'
import { FlightTimeline } from './FlightTimeline'
import { RevenueSpend } from './RevenueSpend'
import { Creatives } from './Creatives'

export default function Halo() {
  const [compare, setCompare] = useState(true)
  const ctx = useMemo(() => ({ compare, setCompare }), [compare])
  return (
    <CompareContext.Provider value={ctx}>
      <AppFrame>
        <HaloRail />
        <MainPanel>
          <TopBar
            className="@5xl/app:grid-cols-[minmax(0,1fr)_auto]"
            left={<Breadcrumb items={['Marketing', 'Campaign performance']} icons={[Megaphone]} />}
            right={
              <>
                <SearchField placeholder="Search" className="hidden w-[200px] @7xl/app:flex" />
                <IconButton icon={Search} label="Search" className="@7xl/app:hidden" />
                <SelectButton size="sm" icon={CalendarDays}>Last 30 days</SelectButton>
                <Switch
                  on={compare}
                  onChange={setCompare}
                  label={
                    <span>
                      Compare<span className="hidden @6xl/app:inline">: previous period</span>
                    </span>
                  }
                />
                <span className="mx-0.5 hidden h-5 w-px bg-border-strong @6xl/app:block" />
                <Button icon={Upload} className="hidden @6xl/app:inline-flex">Export</Button>
                <Button variant="accent" icon={Plus}>New campaign</Button>
              </>
            }
          />
          <Body>
            <HaloSidebar />
            <Content inner="gap-5 @7xl/app:gap-6">
              <PageHead />
              <KpiRow />
              <SpendSankey />
              <div className="grid gap-5 @7xl/app:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <RoasBubbles />
                <BudgetPacing />
              </div>
              <FlightTimeline />
              <RevenueSpend />
              <Creatives />
              <footer className="flex items-center justify-between border-t border-border pt-4 pb-1 text-[12px] text-fg-3">
                <span>Attribution: data-driven, 7-day click / 1-day view · revenue net of discounts, excl. tax & shipping</span>
                <span className="num hidden @5xl/app:inline">Synced Nov 27, 2026 · 10:42 AM</span>
              </footer>
            </Content>
          </Body>
        </MainPanel>
      </AppFrame>
    </CompareContext.Provider>
  )
}

/* ------------------------------------------------------------------ */

function HaloMark({ size = 40 }: { size?: number }) {
  return (
    <LogoTile from="#38bdf8" to="#0369a1" size={size}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient id="halo-mark-ring" x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        {/* outer glow ring */}
        <circle cx="12" cy="12" r="10" stroke="#fff" strokeOpacity="0.28" strokeWidth="1" />
        {/* main halo: open ring with a soft tail */}
        <circle cx="12" cy="12" r="6.6" stroke="url(#halo-mark-ring)" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="34 7.5" transform="rotate(-60 12 12)" />
        {/* the light source */}
        <circle cx="17.6" cy="5.9" r="1.9" fill="#fff" />
        <circle cx="12" cy="12" r="2" fill="#fff" fillOpacity="0.9" />
      </svg>
    </LogoTile>
  )
}

function HaloRail() {
  return (
    <Rail
      logo={<HaloMark />}
      footer={
        <>
          <RailItem icon={CircleHelp} label="Help" />
          <RailItem icon={BellRing} label="Notifications" dot />
          <span className="mt-2">
            <Avatar name="Camille Roux" variant="photo" size={34} />
          </span>
        </>
      }
    >
      <RailItem icon={LayoutDashboard} label="Home" />
      <RailItem icon={Megaphone} label="Marketing" active tone="var(--accent)" />
      <RailItem icon={UsersRound} label="Customers" />
      <RailItem icon={Image} label="Creative studio" />
      <RailItem icon={BarChart3} label="Reports" />
      <RailDivider />
      <RailItem icon={Plug} label="Integrations" />
      <RailItem icon={Settings} label="Settings" />
    </Rail>
  )
}

function SoleneMark() {
  return (
    <span
      className="grid size-8 shrink-0 place-items-center rounded-[10px] text-[15px] font-semibold text-[#6b2a3a] shadow-[inset_0_1px_0_rgba(255,255,255,.6),0_1px_2px_rgba(0,0,0,.1)]"
      style={{ background: 'radial-gradient(120% 100% at 20% 10%, #fff1f2, #fbcfe8 55%, #f9a8d4)', fontFamily: 'Georgia, serif' }}
    >
      S
    </span>
  )
}

function HaloSidebar() {
  const remaining = pacing.reduce((a, p) => a + p.budget - p.actual, 0)
  return (
    <aside className="hidden w-[232px] shrink-0 flex-col border-r border-border @5xl/app:flex">
      <div className="px-3 pt-4 pb-2">
        <button type="button" className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-surface-2">
          <SoleneMark />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold tracking-[-0.01em]">Solène Skin</span>
            <span className="block truncate text-[12px] text-fg-3">Growth · 6 channels</span>
          </span>
          <ChevronsUpDown size={15} className="text-fg-3" />
        </button>
      </div>
      <div className="scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-4">
        <div className="flex flex-col gap-0.5">
          <NavItem icon={Gauge} label="Overview" active />
          <NavItem icon={Megaphone} label="Campaigns" count={14} />
          <NavItem icon={Radio} label="Channels" count={6} />
          <NavItem icon={UsersRound} label="Audiences" count={9} />
          <NavItem icon={Image} label="Creatives" count={38} />
          <NavItem icon={GitFork} label="Attribution" />
          <NavItem icon={Wallet} label="Budgets" trailing={<span className="size-1.5 rounded-full bg-amber" />} />
        </div>
        <NavGroup label="Saved views">
          <NavItem size="sm" icon={Layers} iconColor="var(--accent)" label="Holiday push" />
          <NavItem size="sm" icon={Layers} iconColor="var(--pink)" label="Creator program" />
          <NavItem size="sm" icon={Layers} iconColor="var(--teal)" label="Retention & LTV" />
          <NavItem size="sm" icon={Layers} iconColor="var(--violet)" label="Prospecting tests" />
        </NavGroup>
        <NavGroup label="Shared with" collapsible={false}>
          <div className="flex items-center justify-between px-2.5 py-1">
            <AvatarStack names={['Camille Roux', 'Theo Laurent', 'Inès Morel', 'Lena Okafor', 'Ingrid Sørensen', 'Amara Diallo']} size={24} max={4} variant="photo" />
            <button type="button" className="text-[12.5px] font-medium text-fg-2 hover:text-fg">Invite</button>
          </div>
        </NavGroup>
      </div>
      <div className="shrink-0 px-3 pb-3">
        <PushCard remaining={remaining} />
      </div>
    </aside>
  )
}

function PushCard({ remaining }: { remaining: number }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-surface-2 p-3.5">
      <div className="pointer-events-none absolute -top-10 -right-8 size-28 rounded-full bg-accent/20 blur-2xl" />
      <div className="relative flex items-center justify-between">
        <span className="text-[13.5px] font-semibold">Holiday push</span>
        <span className="inline-flex items-center gap-1 rounded-md bg-accent/12 px-1.5 py-0.5 text-[11px] font-semibold text-[color-mix(in_oklab,var(--accent)_80%,var(--fg))]">
          <span className="size-1.5 animate-pulse rounded-full bg-accent" /> Live
        </span>
      </div>
      <div className="relative mt-2.5 flex items-baseline gap-1.5">
        <span className="num text-[22px] leading-none font-medium tracking-[-0.03em]">Day {push.day}</span>
        <span className="num text-[12.5px] text-fg-3">of {push.of}</span>
      </div>
      <div className="relative mt-3 flex h-4 items-end gap-[2px]">
        {Array.from({ length: push.of }, (_, i) => {
          const done = i < push.day
          const now = i === push.day - 1
          const peak = i === 17 || i === 20 // Black Friday, Cyber Monday
          return (
            <span
              key={i}
              className="flex-1 rounded-full"
              style={{
                height: now ? 16 : peak ? 12 : 8,
                background: now ? 'var(--accent)' : done ? 'color-mix(in oklab, var(--accent) 55%, var(--surface-4))' : peak ? 'var(--fg-4)' : 'var(--surface-4)',
              }}
            />
          )
        })}
      </div>
      <div className="num relative mt-2 flex justify-between text-[10.5px] text-fg-3">
        <span>{push.start}</span>
        <span className="absolute -translate-x-1/2 text-fg-2" style={{ left: `${((push.day - 0.5) / push.of) * 100}%` }}>BF</span>
        <span>{push.end}</span>
      </div>
      <div className="relative mt-3 flex items-center justify-between border-t border-border pt-2.5 text-[12px]">
        <span className="text-fg-3">Budget left</span>
        <span className="num font-semibold text-fg">${remaining.toFixed(1)}K</span>
      </div>
    </div>
  )
}

function PageHead() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-fg">Campaign performance</h1>
          <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-[12px] font-medium text-fg-2 shadow-btn">
            <span className="relative flex size-2">
              <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" />
              <span className="relative size-2 rounded-full bg-accent" />
            </span>
            Black Friday · live
          </span>
        </div>
        <p className="mt-1 text-[14px] text-fg-3">
          Paid and owned channels for Solène · <span className="num">Oct 29 – Nov 27, 2026</span> vs. previous 30 days
        </p>
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden items-center gap-1.5 text-[12.5px] text-fg-3 @6xl/app:flex">
          <Clock3 size={14} /> Updated 4 min ago
        </span>
        <SelectButton icon={GitFork}>Data-driven attribution</SelectButton>
      </div>
    </div>
  )
}
