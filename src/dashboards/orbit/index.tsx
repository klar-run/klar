import {
  Activity,
  BellRing,
  Bookmark,
  Briefcase,
  CalendarDays,
  CircleDashed,
  CircleHelp,
  Clock3,
  CloudUpload,
  Component,
  Eye,
  FileText,
  Filter,
  Flame,
  FolderClosed,
  Home,
  Inbox,
  Layers,
  LayoutGrid,
  MessageSquare,
  MoreHorizontal,
  PanelLeft,
  PencilLine,
  PieChart,
  Plus,
  Rocket,
  Send,
  Share2,
  Sparkles,
  StickyNote,
  Target,
  Upload,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react'
import { AppFrame, Aside, Body, Breadcrumb, Content, LogoTile, MainPanel, NavGroup, NavItem, NavTree, Rail, RailDivider, RailItem, Sidebar, TopBar } from '@/components/shell'
import { GithubMark as Github, SlackMark as Slack, Avatar, AvatarStack, Badge, Button, Card, CardHeader, Delta, IconButton, IconTile, Legend, Metric, SearchField, SectionTitle, Segmented, SelectButton, StatCard, StatusDot, Tabs } from '@/components/ui'
import { AreaChart, HatchColumns, Ring, SegmentMeter, Up } from '@/components/charts'
import { FocusPunchcard } from './FocusPunchcard'
import { SprintDial } from './SprintDial'

const team = ['Maya Chen', 'Jon Ortega', 'Priya Raman', 'Alex Kim']

export default function Orbit() {
  return (
    <AppFrame>
      <OrbitRail />
      <MainPanel>
        <TopBar
          left={<Breadcrumb items={['Orbit', 'Sprint 14']} />}
          center={<SearchField placeholder="Search issues, docs, people" />}
          right={
            <>
              <Button icon={Upload} className="hidden @6xl/app:inline-flex">Export</Button>
              <Button icon={Share2}>Share</Button>
              <Button variant="primary" icon={UserPlus}>Invite</Button>
            </>
          }
        />
        <Body>
          <OrbitSidebar />
          <Content inner="gap-7">
            <WorkHeader />
            <Overview />
            <Workload />
            <div className="grid gap-5 @6xl/app:grid-cols-2">
              <CycleCapacity />
              <TeamPerformance />
            </div>
            <div className="grid gap-5 @6xl/app:grid-cols-[1.35fr_1fr]">
              <Burndown />
              <FocusCard />
            </div>
            <RecentActivity />
          </Content>
          <ProfileAside />
        </Body>
      </MainPanel>
    </AppFrame>
  )
}

/* ------------------------------------------------------------------ */

function OrbitLogo() {
  return (
    <LogoTile from="#4d7cff" to="#2349e6" size={40}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="3.2" fill="#fff" />
        <ellipse cx="12" cy="12" rx="9.5" ry="4.2" stroke="#fff" strokeWidth="1.8" transform="rotate(-30 12 12)" />
        <circle cx="19.6" cy="7.6" r="1.6" fill="#fff" />
      </svg>
    </LogoTile>
  )
}

function OrbitRail() {
  return (
    <Rail
      logo={<OrbitLogo />}
      footer={
        <>
          <RailItem icon={CircleHelp} label="Help" />
          <RailItem icon={BellRing} label="Notifications" dot />
          <span className="mt-2 grid size-10 place-items-center rounded-xl bg-surface-3 text-fg ring-1 ring-border">
            <Rocket size={18} />
          </span>
          <span className="mt-2 grid size-10 place-items-center rounded-full bg-invert text-invert-fg">
            <Target size={20} strokeWidth={2.4} />
          </span>
        </>
      }
    >
      <RailItem icon={FolderClosed} label="Projects" active tone="var(--blue)" />
      <span className="my-1">
        <Avatar name="Freja Lindgren" variant="photo" size={26} />
      </span>
      <RailDivider />
      <RailItem icon={Sparkles} label="Orbit AI" />
      <RailItem icon={Layers} label="Cycles" />
      <RailItem icon={FileText} label="Docs" />
      <RailItem icon={Flame} label="Priorities" />
      <RailItem icon={Inbox} label="Inbox" />
      <RailItem icon={CircleDashed} label="Settings" />
    </Rail>
  )
}

function OrbitSidebar() {
  return (
    <Sidebar
      className="border-r border-border"
      header={
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <span className="text-[17px] font-semibold tracking-[-0.015em]">Projects</span>
          <span className="flex gap-0.5">
            <IconButton icon={Filter} label="Filter" size="xs" />
            <IconButton icon={PanelLeft} label="Collapse sidebar" size="xs" />
          </span>
        </div>
      }
      footer={
        <div className="rounded-2xl border border-border bg-surface-2 p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[13.5px] font-medium">
              <Zap size={15} className="text-orange" fill="currentColor" />
              Trial ends in 7 days
            </span>
            <Badge size="xs">Free</Badge>
          </div>
          <div className="mt-3 flex h-1.5 gap-1">
            <span className="w-[30%] rounded-full bg-blue" />
            <span className="flex-1 rounded-full bg-surface-4" />
          </div>
          <div className="mt-3 flex items-center justify-between text-[13px]">
            <span className="text-fg-3">5 of 10 seats used</span>
            <button className="font-semibold text-blue">Upgrade</button>
          </div>
        </div>
      }
    >
      <Button className="mb-3 w-full justify-start" size="md" icon={Plus}>
        New issue
      </Button>
      <div className="flex flex-col gap-0.5">
        <NavItem icon={Home} label="Home" />
        <NavItem icon={FileText} label="Drafts" count={3} />
        <NavItem icon={Users} label="Your work" active count={12} />
        <NavItem icon={StickyNote} label="Stickies" count={3} />
      </div>
      <NavGroup label="Workspace">
        <NavItem icon={FolderClosed} label="All projects" />
        <NavItem icon={MoreHorizontal} label="More" />
      </NavGroup>
      <NavGroup label="Your projects">
        <NavItem icon={Component} label="Orbit Core" count={3} />
        <NavTree>
          <NavItem size="sm" icon={PieChart} iconColor="var(--orange)" label="Overview" />
          <NavItem size="sm" icon={LayoutGrid} iconColor="var(--green)" label="Issues" count={15} />
          <NavItem size="sm" icon={CircleDashed} iconColor="var(--pink)" label="Cycles" />
          <NavItem size="sm" icon={Component} iconColor="var(--blue)" label="Modules" />
          <NavItem size="sm" icon={Eye} iconColor="var(--teal)" label="Views" />
          <NavItem size="sm" icon={FileText} iconColor="var(--red)" label="Pages" />
          <NavItem size="sm" icon={Inbox} iconColor="var(--sky)" label="Intake" />
        </NavTree>
      </NavGroup>
      <NavGroup label="Connect" collapsible={false} className="mt-6">
        <NavItem icon={Github} label="Connect GitHub" />
        <NavItem icon={Slack} label="Connect Slack" />
        <NavItem icon={Sparkles} label="Try Orbit AI" iconColor="var(--violet)" />
      </NavGroup>
    </Sidebar>
  )
}

/* ------------------------------------------------------------------ */

function WorkHeader() {
  return (
    <div className="-mx-6 -mt-6 @7xl/app:-mx-7 @7xl/app:-mt-7">
      <div className="flex h-16 items-center justify-between border-b border-border px-6 @7xl/app:px-7">
        <span className="flex items-center gap-2.5 text-[17px] font-semibold tracking-[-0.015em]">
          <Users size={18} className="text-fg-2" />
          Your work
        </span>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-[13.5px] text-fg-3 @5xl/app:flex">
            <Clock3 size={15} /> Updated just now
          </span>
          <AvatarStack names={team.slice(0, 3)} variant="photo" size={26} />
          <span className="inline-flex h-8 items-center gap-2 rounded-full border border-border bg-surface px-3 text-[13px] font-medium shadow-btn">
            <StatusDot tone="red" pulse /> Live
          </span>
        </div>
      </div>
      <Tabs
        className="px-6 @7xl/app:px-7"
        items={[
          { id: 'summary', label: 'Summary', icon: Sparkles },
          { id: 'assigned', label: 'Assigned', icon: FileText },
          { id: 'created', label: 'Created', icon: PencilLine },
          { id: 'subscribed', label: 'Subscribed', icon: Bookmark },
          { id: 'activity', label: 'Activity', icon: Activity },
        ]}
      />
    </div>
  )
}

function Overview() {
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle action={<Button size="xs" icon={Clock3}>Last 7 days</Button>}>Overview</SectionTitle>
      <div className="grid gap-4 @4xl/app:grid-cols-3">
        <StatCard label="Issues created" value="15" icon={FileText} tone="blue" footer={<Delta value={3}>this week</Delta>} />
        <StatCard label="Issues assigned" value="12" icon={Briefcase} tone="red" footer={<Delta value="2">due today</Delta>} />
        <StatCard label="Issues subscribed" value="20" icon={Users} tone="violet" footer={<Delta value={5}>new</Delta>} />
      </div>
    </section>
  )
}

const workload = [
  { label: 'Backlog', n: 2, due: 'Due 12 Nov', v: 0.25, color: 'var(--fg-2)', who: ['Maya', 'Jon'] },
  { label: 'Not started', n: 1, due: 'Due 14 Nov', v: 0.12, color: 'var(--orange)', who: ['Jon'] },
  { label: 'In progress', n: 3, due: 'Due 12 Nov', v: 0.55, color: 'var(--blue)', who: ['Priya', 'Maya'] },
  { label: 'Completed', n: 4, due: 'Due 12 Nov', v: 0.8, color: 'var(--green)', who: ['Priya', 'Jon'] },
]

function Workload() {
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        action={
          <span className="flex items-center gap-1.5 text-[13px] text-fg-2">
            <CloudUpload size={15} /> 12 open issues
          </span>
        }
      >
        Workload
      </SectionTitle>
      <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-border bg-surface shadow-card @7xl/app:grid-cols-4">
        {workload.map((w, i) => (
          <div
            key={w.label}
            className={`flex items-center gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-surface-2 ${i % 2 ? 'border-l border-border' : ''} ${i > 1 ? 'border-t border-border @7xl/app:border-t-0' : ''} ${i === 2 ? '@7xl/app:border-l' : ''}`}
          >
            <Ring value={w.v} color={w.color} size={34}>
              {w.n}
            </Ring>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-medium">{w.label}</div>
              <div className="text-xs text-fg-3">{w.due}</div>
            </div>
            <AvatarStack names={w.who} size={20} />
          </div>
        ))}
      </div>
    </section>
  )
}

function CycleCapacity() {
  return (
    <Card className="p-6">
      <CardHeader
        title="Cycle capacity"
        subtitle="Sprint 14 · 6 days left"
        action={<Button size="xs" icon={Clock3}>This cycle</Button>}
      />
      <Metric className="mt-7" value="240h" label="Team capacity" />
      <SegmentMeter
        className="mt-7"
        height={170}
        segments={[
          { label: 'Logged', value: 120, color: 'var(--blue)', detail: '120h' },
          { label: 'Planned', value: 72, color: 'var(--orange)', detail: '72h' },
          { label: 'Free', value: 48, color: 'hatch', detail: '48h' },
        ]}
      />
      <Legend
        className="mt-6"
        items={[
          { label: 'Logged', color: 'var(--blue)' },
          { label: 'Planned', color: 'var(--orange)' },
          { label: 'Free', color: 'var(--fg-4)' },
        ]}
      />
    </Card>
  )
}

function TeamPerformance() {
  return (
    <Card className="p-6">
      <CardHeader
        title="Team performance"
        subtitle="Issues completed vs. assigned"
        action={<SelectButton>Orbit Core</SelectButton>}
      />
      <HatchColumns
        className="mt-6"
        height={232}
        target={70}
        targetLabel="Target 70%"
        data={[
          { label: <Who name="Maya Chen" />, value: 19, color: 'var(--green)' },
          { label: <Who name="Jon Ortega" />, value: 65, color: 'var(--amber)' },
          { label: <Who name="Priya Raman" />, value: 87, color: 'var(--blue)', callout: <Up>12%</Up> },
          { label: <Who name="Alex Kim" />, value: 34, color: 'var(--surface-4)', textColor: 'var(--fg)' },
        ]}
      />
    </Card>
  )
}

function Who({ name }: { name: string }) {
  return (
    <>
      <Avatar name={name} size={22} single />
      <span>{name.split(' ')[0]}</span>
    </>
  )
}

/* Burndown: remaining points vs ideal, with scope-change marker. */
const burn = [
  86, 84, 84, 79, 74, 74, 76, 70, 63, 58, 51, 47, 46, 39,
].map((v, i) => ({ x: `D${i + 1}`, remaining: v, ideal: Math.max(0, 86 - (86 / 13) * i) }))

function Burndown() {
  return (
    <Card className="p-6">
      <CardHeader
        title="Sprint burndown"
        subtitle="Story points remaining"
        action={<Segmented size="xs" items={['Points', 'Issues']} />}
      />
      <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-3">
        <Metric size="md" value="39" label="pts left" />
        <div className="text-[13px] text-fg-3">
          <span className="font-medium text-green">4 pts ahead</span> of ideal pace
        </div>
        <Legend
          className="ml-auto"
          items={[
            { label: 'Remaining', color: 'var(--blue)' },
            { label: 'Ideal', color: 'var(--fg-4)' },
          ]}
        />
      </div>
      <AreaChart
        className="mt-4"
        height={210}
        data={burn}
        xLabelEvery={2}
        markers={[{ index: 6, label: '+6 scope', color: 'var(--orange)' }]}
        series={[
          { key: 'ideal', label: 'Ideal', color: 'var(--fg-4)', dashed: true, width: 1.5 },
          { key: 'remaining', label: 'Remaining', color: 'var(--blue)', area: true, width: 2.25 },
        ]}
      />
    </Card>
  )
}

function FocusCard() {
  return (
    <Card className="p-6">
      <CardHeader
        title="Focus time"
        subtitle="Deep-work hours across the team"
        action={<IconButton icon={MoreHorizontal} label="More" size="xs" />}
      />
      <div className="mt-5 flex items-end justify-between">
        <Metric size="md" value="31.5h" label="this week" />
        <SprintDial value={0.71} />
      </div>
      <FocusPunchcard className="mt-4" />
    </Card>
  )
}

const activity = [
  { who: 'Freja Lindgren', text: <>You assigned <b>alexkim</b> to <b>ORB-39</b> Loading state guidelines</>, meta: '5 minutes ago · Orbit Core', tag: <Badge tone="blue" dot>Assigned</Badge>, photo: true },
  { who: 'Jon Ortega', text: <><b>Jon O.</b> commented on <b>ORB-41</b> Onboarding empty state</>, meta: '32 minutes ago · Orbit Core', tag: <Badge dot>Comment</Badge> },
  { who: 'Ben Kowalski', text: <><b>Ben K.</b> completed <b>ORB-27</b> Hiring pipeline review</>, meta: '1 hour ago · Hiring', tag: <Badge tone="green" dot>Done</Badge>, photo: true },
  { who: 'Sara Mendes', text: <><b>Sara M.</b> moved <b>Retention objective</b> to At risk</>, meta: 'Yesterday · OKRs Q4', tag: <Badge tone="red" dot>At risk</Badge>, photo: true },
]

function RecentActivity() {
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle
        action={
          <>
            <Segmented size="xs" items={['All', 'Mentions', 'Comments']} />
            <Button variant="ghost" size="xs">View all</Button>
          </>
        }
      >
        Recent activity
      </SectionTitle>
      <div className="flex flex-col">
        {activity.map((a, i) => (
          <div key={i} className="group flex items-center gap-3.5 border-t border-border py-3.5">
            <Avatar name={a.who} size={36} variant={a.photo ? 'photo' : 'initials'} single />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] text-fg [&_b]:font-semibold">{a.text}</div>
              <div className="mt-0.5 text-[12.5px] text-fg-3">{a.meta}</div>
            </div>
            <div className="hidden w-32 justify-center @4xl/app:flex">{a.tag}</div>
            <IconButton icon={MoreHorizontal} label="Actions" size="xs" className="opacity-60 group-hover:opacity-100" />
          </div>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */

function ProfileAside() {
  return (
    <Aside width={380} className="p-2">
      <div className="relative h-44 shrink-0 overflow-hidden rounded-[18px]">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 90% at 15% 20%, #ffd6e7 0%, transparent 60%), radial-gradient(50% 80% at 85% 25%, #c7d2fe 0%, transparent 60%), radial-gradient(70% 90% at 60% 90%, #f5d0fe 0%, transparent 60%), linear-gradient(120deg, #fbcfe8, #a5b4fc 55%, #e0e7ff)',
          }}
        />
        <div className="absolute inset-0 opacity-40 mix-blend-overlay" style={{ backgroundImage: 'repeating-linear-gradient(100deg, rgba(255,255,255,.7) 0 2px, transparent 2px 14px)' }} />
        <button aria-label="Edit cover" className="absolute top-3 right-3 grid size-8 place-items-center rounded-lg bg-white/70 text-[#333] backdrop-blur">
          <PencilLine size={15} />
        </button>
      </div>
      <div className="relative -mt-14 px-6">
        <Avatar name="Freja Lindgren" variant="photo" size={100} className="ring-4 ring-panel" />
        <div className="mt-4 flex items-center gap-2">
          <h2 className="text-[24px] font-semibold tracking-[-0.025em]">Freja Lindgren</h2>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-label="Verified">
            <path fill="var(--blue)" d="M12 1.5l2.4 1.8 3-.2 1 2.8 2.6 1.6-.6 2.9 1.2 2.7-2.2 2 .1 3-2.9.7-1.6 2.6-2.9-.9-2.6 1.4-2.1-2.2-3-.4-.6-2.9L1.5 13l1.4-2.6-.5-3L5 6.1l1.2-2.8 3 .2z" />
            <path d="M8 12.2l2.6 2.5L16 9.4" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="mt-1 flex items-center gap-2 text-[14.5px] text-fg-3">
          @frejalindgren <Badge tone="green" size="xs">Online</Badge>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <Button icon={MessageSquare} size="sm">Message</Button>
          <Button icon={Plus} size="sm">Assign</Button>
          <Button icon={Send} size="sm">Share</Button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <InfoTile label="Joined" value="Aug 20, 2026" />
          <InfoTile label="Timezone" value="07:20 UTC" />
        </div>
        <div className="mt-2.5 rounded-2xl bg-surface-2 p-4 ring-1 ring-border">
          <div className="flex items-center justify-between text-[14px]">
            <span className="text-fg-2">Sprint 14 progress</span>
            <span className="num font-semibold">71%</span>
          </div>
          <SprintSlider value={71} />
        </div>

        <h3 className="mt-7 text-[16px] font-semibold tracking-[-0.01em]">Upcoming</h3>
        <div className="mt-3 flex flex-col gap-4">
          <Upcoming icon={Clock3} tone="blue" title="Sprint 14 review" meta="Today, 3:00 PM" />
          <Upcoming icon={CalendarDays} tone="amber" title="Client CRM demo" meta="Thu, Nov 12 · 10:30 AM" />
          <Upcoming icon={Users} tone="green" title="Team standup" meta="Daily · 9:30 AM" />
        </div>
      </div>

      <div className="mx-4 mt-auto mb-2 pt-8">
        <div className="relative overflow-hidden rounded-[18px] border border-border bg-surface-2 p-5">
          <div className="dot-grid pointer-events-none absolute inset-0 opacity-60" style={{ maskImage: 'linear-gradient(200deg,#000,transparent 55%)', WebkitMaskImage: 'linear-gradient(200deg,#000,transparent 55%)' }} />
          <div className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full bg-blue/25 blur-3xl" />
          <IconTile icon={Sparkles} tone="neutral" variant="outline" size={36} className="text-fg" />
          <h4 className="relative mt-4 text-[18px] font-semibold tracking-[-0.02em]">Your week, summarized</h4>
          <p className="relative mt-1.5 text-[13.5px] leading-relaxed text-fg-3">
            6 issues closed and 2 due today. Get a quick recap before standup.
          </p>
          <div className="relative mt-4 flex gap-2">
            <Button variant="primary" icon={Sparkles}>Generate recap</Button>
            <Button>Later</Button>
          </div>
        </div>
      </div>
    </Aside>
  )
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-4 ring-1 ring-border">
      <div className="text-[13.5px] text-fg-3">{label}</div>
      <div className="num mt-1 text-[17px] font-medium">{value}</div>
    </div>
  )
}

function SprintSlider({ value }: { value: number }) {
  return (
    <div className="relative mt-3.5 flex h-3 items-center">
      <div
        className="anim-grow-x h-[5px] rounded-full"
        style={{ width: `${value}%`, background: 'linear-gradient(90deg, #ff6b8b, #c264ff 45%, #3d7bff)' }}
      />
      <span
        className="absolute size-3.5 -translate-x-1/2 rounded-full border-[3px] border-panel bg-amber shadow-[0_0_0_1.5px_var(--fg-4)]"
        style={{ left: `${value}%` }}
      />
      <div className="ml-3 flex flex-1 justify-between">
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i} className="h-3 w-px bg-fg-4" />
        ))}
      </div>
    </div>
  )
}

function Upcoming({ icon, tone, title, meta }: { icon: typeof Clock3; tone: 'blue' | 'amber' | 'green'; title: string; meta: string }) {
  return (
    <div className="flex items-center gap-3.5">
      <IconTile icon={icon} tone={tone} variant="outline" size={42} />
      <div>
        <div className="text-[14.5px] font-medium">{title}</div>
        <div className="text-[13px] text-fg-3">{meta}</div>
      </div>
    </div>
  )
}
