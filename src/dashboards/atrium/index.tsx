import {
  BarChart3,
  BriefcaseBusiness,
  CircleHelp,
  ClipboardCheck,
  LayoutDashboard,
  Network,
  Palmtree,
  Settings,
  Sparkles,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react'
import { AppFrame, Body, Breadcrumb, Content, LogoTile, MainPanel, Rail, RailDivider, RailItem, TopBar } from '@/components/shell'
import { AvatarStack, Button, SearchField, Segmented, SelectButton, StatusDot } from '@/components/ui'
import { KpiRow } from './Kpis'
import { OrgSunburst } from './OrgSunburst'
import { HeadcountFlow } from './HeadcountFlow'
import { HiringPipeline } from './HiringPipeline'
import { TenureRidgeline } from './TenureRidgeline'
import { EngagementCard, LevelMix } from './Engagement'
import { TodayAside } from './TodayAside'

export default function Atrium() {
  return (
    <AppFrame>
      <AtriumRail />
      <MainPanel>
        <TopBar
          left={<Breadcrumb items={['People', 'Overview']} />}
          center={<SearchField placeholder="Search people, teams, roles…" />}
          right={
            <>
              <Button icon={Upload} className="hidden @4xl/app:inline-flex">Export</Button>
              <Button variant="accent" icon={UserPlus}>Add person</Button>
            </>
          }
        />
        <Body>
          <Content inner="gap-5">
            <Header />
            <KpiRow />
            <div className="grid gap-5 @6xl/app:grid-cols-[1.22fr_1fr]">
              <OrgSunburst />
              <HeadcountFlow />
            </div>
            <HiringPipeline />
            <div className="grid gap-5 @6xl/app:grid-cols-[1.45fr_1fr]">
              <div className="flex min-w-0 flex-col gap-5">
                <TenureRidgeline />
                <LevelMix />
              </div>
              <EngagementCard />
            </div>
          </Content>
          <TodayAside />
        </Body>
      </MainPanel>
    </AppFrame>
  )
}

/* ------------------------------------------------------------------ */

/** Atrium mark: a doorway arch with a lit keystone. */
function AtriumLogo() {
  return (
    <LogoTile from="#f7b733" to="#e0780b" size={40}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path d="M4.5 20V11a7.5 7.5 0 0 1 15 0v9" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        <path d="M9 20v-7.5a3 3 0 0 1 6 0V20" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeOpacity=".75" />
        <path d="M3 20h18" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        <circle cx="12" cy="4.6" r="1.4" fill="#fff" />
      </svg>
    </LogoTile>
  )
}

function AtriumRail() {
  return (
    <Rail
      logo={<AtriumLogo />}
      footer={
        <>
          <RailItem icon={CircleHelp} label="Help" />
          <RailItem icon={Settings} label="Settings" />
          <span className="mt-2">
            <span className="relative inline-flex">
              <span className="grid size-10 place-items-center rounded-full bg-invert text-[13px] font-semibold text-invert-fg">NK</span>
              <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-green ring-2 ring-frame" />
            </span>
          </span>
        </>
      }
    >
      <RailItem icon={LayoutDashboard} label="Overview" active tone="var(--accent)" />
      <RailItem icon={Users} label="Directory" />
      <RailItem icon={Network} label="Org chart" />
      <RailDivider />
      <RailItem icon={BriefcaseBusiness} label="Hiring" dot />
      <RailItem icon={ClipboardCheck} label="Reviews" />
      <RailItem icon={Palmtree} label="Time off" />
      <RailItem icon={BarChart3} label="Reports" />
      <RailDivider />
      <RailItem icon={Sparkles} label="Ask Atrium" />
    </Rail>
  )
}

function Header() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[12.5px] text-fg-3">
          <StatusDot tone="green" pulse />
          Synced with payroll 6 minutes ago
        </div>
        <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.025em]">People overview</h1>
        <p className="mt-0.5 text-[14px] text-fg-3">
          Northloop · 412 people in 8 departments across Lisbon, Berlin and remote
        </p>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="hidden items-center gap-2 text-[12.5px] text-fg-3 @5xl/app:flex">
          <AvatarStack names={['Saga Eklund', 'Sofia Brandt', 'Owen Hale']} variant="photo" size={24} />
          People team
        </span>
        <SelectButton size="sm">All locations</SelectButton>
        <Segmented items={['Quarter', 'Year', 'All time']} />
      </div>
    </div>
  )
}
