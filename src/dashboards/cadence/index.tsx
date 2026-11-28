import {
  Activity,
  BarChart3,
  Building2,
  CalendarRange,
  ChevronsUpDown,
  CircleHelp,
  Clock3,
  Download,
  Filter,
  Handshake,
  Home,
  KanbanSquare,
  MoreHorizontal,
  Plus,
  Settings,
  TrendingUp,
  Users,
} from 'lucide-react'
import { AppFrame, Body, Breadcrumb, Content, MainPanel, NavGroup, NavItem, Sidebar, TopBar } from '@/components/shell'
import { Avatar, Badge, Button, Card, CardHeader, IconButton, SearchField, Segmented, SelectButton, StatusDot } from '@/components/ui'
import { Ring } from '@/components/charts'
import { cn } from '@/lib/cn'
import { recentDeals } from './data'
import { DealSwarm, riskColor, SizeKey } from './DealSwarm'
import { fcColors, ForecastWeeks } from './ForecastWeeks'
import { KpiRow } from './Kpis'
import { QuotaPacing } from './QuotaPacing'
import { CompanyMark, RiskAside, StageBadge } from './RiskAside'
import { StageFlow } from './StageFlow'

export default function Cadence() {
  return (
    <AppFrame>
      <CadenceSidebar />
      <MainPanel>
        <TopBar
          className="@5xl/app:grid-cols-[minmax(150px,1fr)_minmax(0,460px)_auto]"
          left={<Breadcrumb items={['Pipeline', 'Q4 FY26']} />}
          center={<SearchField placeholder="Search deals, accounts, reps" />}
          right={
            <>
              <SelectButton size="sm" icon={CalendarRange} className="hidden @4xl/app:inline-flex">
                Q4 FY26
              </SelectButton>
              <SelectButton size="sm" icon={Building2} className="hidden @5xl/app:inline-flex">
                Enterprise
              </SelectButton>
              <Button icon={Download} className="hidden @6xl/app:inline-flex [@container_app_(max-width:1439px)]:hidden!">
                Export
              </Button>
              <Button variant="accent" icon={Plus}>
                New deal
              </Button>
            </>
          }
        />
        <Body>
          <Content inner="gap-6 @container/cc">
            <PageHead />
            <KpiRow />

            <Card className="p-6">
              <CardHeader
                title="Stage flow"
                subtitle="Value that entered each stage this quarter, what advanced and what was lost"
                action={
                  <>
                    <span className="hidden items-center gap-3 text-[12px] text-fg-2 @4xl/cc:flex">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-4 rounded-[3px] bg-accent" /> Advancing
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-1.5 rounded-[2px] bg-red/60" /> Lost
                      </span>
                    </span>
                    <Segmented size="xs" items={['Value', 'Count']} />
                  </>
                }
              />
              <StageFlow className="mt-6" height={350} />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[12.5px] text-fg-3">
                <span>
                  <b className="num font-semibold text-fg">$25.0M</b> entered · <b className="num font-semibold text-green">$3.6M</b> won ·{' '}
                  <b className="num font-semibold text-red">$9.0M</b> lost across 84 deals
                </span>
                <span>Biggest leak: <span className="font-medium text-fg-2">Prospecting → Discovery, $4.8M</span></span>
              </div>
            </Card>

            <Card className="p-6">
              <CardHeader
                title="Deal velocity"
                subtitle="Every open deal by days in its current stage · size = amount"
                action={
                  <span className="hidden items-center gap-4 text-[12px] text-fg-2 @3xl/cc:flex">
                    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: riskColor.healthy }} />On track</span>
                    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: riskColor.watch }} />Watch</span>
                    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: riskColor.risk }} />At risk</span>
                    <span className="ml-1 border-l border-border pl-4"><SizeKey /></span>
                  </span>
                }
              />
              <DealSwarm className="mt-9" />
            </Card>

            <Card className="p-6">
              <CardHeader
                title="Quota pacing"
                subtitle="Attainment against time elapsed · day 58 of 92"
                action={<Segmented size="xs" items={['Closed', 'Closed + commit']} />}
              />
              <div className="mt-5">
                <QuotaPacing />
              </div>
            </Card>

            <Card className="p-6">
              <CardHeader
                title="Forecast by week"
                subtitle="Cumulative bookings by category against stepped quota"
                action={
                  <span className="flex flex-wrap items-center gap-3 text-[12px] text-fg-2">
                    <FcKey color={fcColors.closed}>Closed</FcKey>
                    <FcKey color={fcColors.commit}>Commit</FcKey>
                    <FcKey color={fcColors.best}>Best case</FcKey>
                    <FcKey color="var(--fg-4)" hatch>
                      Pipeline
                    </FcKey>
                  </span>
                }
              />
              <div className="mt-5 grid gap-6 @4xl/cc:grid-cols-[1fr_200px]">
                <ForecastWeeks height={270} />
                <div className="flex flex-col justify-center gap-0 @4xl/cc:border-l @4xl/cc:border-border @4xl/cc:pl-6">
                  <FcStat label="Commit" value="$4.65M" sub="93% of quota" color={fcColors.commit} />
                  <FcStat label="Best case" value="$5.35M" sub="107% of quota" color={fcColors.best} />
                  <FcStat label="Gap to quota" value="$350K" sub="on commit" color="var(--fg)" />
                </div>
              </div>
            </Card>

            <DealsTable />
          </Content>
          <RiskAside />
        </Body>
      </MainPanel>
    </AppFrame>
  )
}

/* ------------------------------------------------------------------ */

function CadenceLogo() {
  return (
    <span
      className="grid size-9 place-items-center rounded-[11px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_2px_6px_rgba(0,0,0,.12)]"
      style={{ background: 'linear-gradient(160deg, #ff6aa6, #d61f6b)' }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M8.6 4.2h6.8l3.4 15.6H5.2z" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M5.6 16.4h12.8" stroke="#fff" strokeWidth="1.6" opacity=".55" />
        <path d="M12 16.4 16.4 6.6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="13.4" y="9.6" width="3.2" height="2.4" rx=".8" transform="rotate(24 15 10.8)" fill="#fff" />
      </svg>
    </span>
  )
}

function CadenceSidebar() {
  return (
    <Sidebar
      width={248}
      header={
        <div className="flex items-center justify-between px-5 pt-5 pb-5">
          <span className="flex items-center gap-2.5">
            <CadenceLogo />
            <span className="leading-tight">
              <span className="block text-[16px] font-semibold tracking-[-0.02em]">Cadence</span>
              <span className="block text-[11.5px] text-fg-3">Revenue team</span>
            </span>
          </span>
          <IconButton icon={ChevronsUpDown} label="Switch workspace" size="xs" />
        </div>
      }
      footer={
        <div className="rounded-2xl border border-border bg-surface p-3.5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium">Team quota</span>
            <span className="num text-[13px] font-semibold">72%</span>
          </div>
          <div className="relative mt-3 h-2 rounded-full bg-surface-3">
            <div className="anim-grow-x absolute inset-y-0 left-0 rounded-full" style={{ width: '72%', background: 'linear-gradient(90deg, color-mix(in oklab, var(--accent) 45%, var(--surface)), var(--accent))' }} />
            <span className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-fg" style={{ left: '63%' }} />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[12px] text-fg-3">
            <span className="num">$3.6M of $5.0M</span>
            <span>34 days left</span>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-0.5">
        <NavItem icon={Home} label="Home" />
        <NavItem icon={KanbanSquare} label="Pipeline" active />
        <NavItem icon={Handshake} label="Deals" count={156} />
        <NavItem icon={Building2} label="Accounts" />
        <NavItem icon={TrendingUp} label="Forecast" />
        <NavItem icon={Activity} label="Activities" count={12} />
        <NavItem icon={BarChart3} label="Reports" />
      </div>
      <NavGroup label="Teams">
        <NavItem icon={TeamDot('var(--accent)')} label="Enterprise" count="$12.4M" active={false} />
        <NavItem icon={TeamDot('var(--violet)')} label="Mid-market" count="$6.8M" />
        <NavItem icon={TeamDot('var(--teal)')} label="SMB" count="$2.1M" />
      </NavGroup>
      <NavGroup label="Workspace" collapsible={false}>
        <NavItem icon={Users} label="Members" count={24} />
        <NavItem icon={Settings} label="Settings" />
        <NavItem icon={CircleHelp} label="Help center" />
      </NavGroup>
    </Sidebar>
  )
}

function TeamDot(color: string) {
  const C = ({ className }: { className?: string }) => (
    <span className={className} style={{ width: 17, display: 'grid', placeItems: 'center' }}>
      <span style={{ width: 9, height: 9, borderRadius: 99, background: color, boxShadow: `0 0 0 3px color-mix(in oklab, ${color} 18%, transparent)` }} />
    </span>
  )
  return C as unknown as typeof Home
}

/* ------------------------------------------------------------------ */

function PageHead() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[24px] font-semibold tracking-[-0.025em]">Q4 pipeline</h1>
          <Badge tone="accent" dot>
            Enterprise
          </Badge>
        </div>
        <p className="mt-1 text-[14px] text-fg-3">Oct 1 – Dec 31, 2026 · 34 days left · 6 reps</p>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-1.5 text-[13px] text-fg-3 @3xl/cc:flex">
          <Clock3 size={14} /> Updated 9:12 AM
        </span>
        <span className="inline-flex h-7 items-center gap-2 rounded-full border border-border bg-surface px-2.5 text-[12px] font-medium shadow-btn">
          <StatusDot tone="green" pulse /> CRM synced
        </span>
        <Button size="xs" icon={Filter}>
          All owners
        </Button>
      </div>
    </div>
  )
}

function FcKey({ color, children, hatch }: { color: string; children: React.ReactNode; hatch?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('size-2.5 rounded-[3px]', hatch && 'hatch border border-border-strong')} style={hatch ? undefined : { background: color }} />
      {children}
    </span>
  )
}

function FcStat({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div className="border-b border-border py-3.5 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex items-center gap-1.5 text-[12px] text-fg-3">
        <span className="h-2.5 w-1 rounded-full" style={{ background: color }} />
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="num text-[22px] leading-none font-medium tracking-[-0.03em]">{value}</span>
        <span className="text-[12px] text-fg-3">{sub}</span>
      </div>
    </div>
  )
}

function DealsTable() {
  const cols = 'grid-cols-[minmax(190px,1.3fr)_116px_84px_minmax(150px,1fr)_minmax(170px,1.3fr)_44px_28px]'
  return (
    <Card className="p-6">
      <CardHeader
        title="Recent deal activity"
        subtitle="Last 48 hours across the Enterprise team"
        action={
          <>
            <Segmented size="xs" items={['All', 'Stage changes', 'Closed']} />
            <Button size="xs" variant="ghost">
              View all
            </Button>
          </>
        }
      />
      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[820px]">
          <div className={cn('grid items-center gap-4 border-b border-border pb-2.5 text-[12px] font-medium text-fg-3', cols)}>
            <span>Deal</span>
            <span>Stage</span>
            <span className="text-right">Amount</span>
            <span>Owner</span>
            <span>Last activity</span>
            <span className="text-center">Odds</span>
            <span />
          </div>
          {recentDeals.map((d) => (
            <div key={d.account} className={cn('group grid items-center gap-4 border-b border-border py-3 last:border-b-0 hover:bg-surface-2', cols)}>
              <div className="flex min-w-0 items-center gap-3">
                <CompanyMark hue={d.hue} name={d.account} />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium">{d.account}</div>
                  <div className="truncate text-[12px] text-fg-3">{d.deal}</div>
                </div>
              </div>
              <span>
                <StageBadge stage={d.stage} />
              </span>
              <div className="text-right">
                <div className={cn('num text-[14px] font-semibold', d.stage === 'won' && 'text-green')}>${d.amount}K</div>
                <div className="num text-[11.5px] text-fg-3">{d.stage === 'won' ? 'Closed' : 'Close'} {d.close}</div>
              </div>
              <span className="flex min-w-0 items-center gap-2 text-[13px] text-fg-2">
                <Avatar name={d.owner} size={24} />
                <span className="truncate">{d.owner}</span>
              </span>
              <div className="min-w-0">
                <div className="truncate text-[13px]">{d.activity}</div>
                <div className="text-[11.5px] text-fg-3">{d.when}</div>
              </div>
              <span className="flex justify-center">
                <Ring value={d.prob / 100} size={32} stroke={3} color={d.prob === 100 ? 'var(--green)' : 'var(--accent)'}>
                  <span className="text-[10px]">{d.prob}</span>
                </Ring>
              </span>
              <IconButton icon={MoreHorizontal} label={`Actions for ${d.account}`} size="xs" className="opacity-50 group-hover:opacity-100" />
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}
