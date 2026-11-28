import { useState } from 'react'
import { BarChart3, Bell, CircleHelp, Download, FileText, LayoutDashboard, Leaf, Map as MapIcon, Package, Plus, Settings, Ship, Warehouse } from 'lucide-react'
import { AppFrame, Body, Breadcrumb, Content, LogoTile, MainPanel, Rail, RailDivider, RailItem, TopBar } from '@/components/shell'
import { Avatar, Button, Card, CardHeader, Legend, SearchField, Segmented, SelectButton, StatusDot } from '@/components/ui'
import { DwellTimeline } from './DwellTimeline'
import { ExceptionsAside } from './Exceptions'
import { KpiStrip } from './Kpis'
import { LaneList, LaneMap } from './LaneMap'
import { CarrierScorecards, ContainerYard, DwellRidges } from './Panels'
import { laneTeuTotal, stages } from './data'
import { fmt } from '@/lib/format'

export default function Meridian() {
  return (
    <AppFrame>
      <MeridianRail />
      <MainPanel>
        <TopBar
          left={<Breadcrumb items={['Operations', 'Control tower']} />}
          center={<SearchField placeholder="Search shipments, containers, ports…" />}
          right={
            <>
              <span className="hidden h-8 items-center gap-2 rounded-full border border-border bg-surface px-3 text-[12.5px] font-medium shadow-btn @4xl/app:inline-flex">
                <StatusDot tone="green" pulse /> Live
              </span>
              <Button icon={Download} className="hidden @6xl/app:inline-flex">Export</Button>
              <Button variant="accent" icon={Plus}>New booking</Button>
            </>
          }
        />
        <Body>
          <Content inner="gap-6">
            <PageHead />
            <KpiStrip />
            <LaneCard />
            <TimelineCard />
            <CarrierScorecards />
            <div className="grid gap-5 @6xl/app:grid-cols-[1fr_1.25fr]">
              <ContainerYard />
              <DwellRidges />
            </div>
          </Content>
          <ExceptionsAside />
        </Body>
      </MainPanel>
    </AppFrame>
  )
}

/* ------------------------------------------------------------------ */

function MeridianLogo() {
  return (
    <LogoTile from="#ff9b45" to="#e2560b" size={40}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9" stroke="#fff" strokeOpacity=".45" strokeWidth="1.4" strokeDasharray="1.6 2.4" />
        <path d="M4.5 16.5 Q 11 3.5 19.5 8" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="4.5" cy="16.5" r="2" fill="#fff" />
        <path d="M19.5 5.2 l2 2.8 -2 2.8 -2 -2.8z" fill="#fff" />
      </svg>
    </LogoTile>
  )
}

function MeridianRail() {
  return (
    <Rail
      logo={<MeridianLogo />}
      footer={
        <>
          <RailItem icon={CircleHelp} label="Help" />
          <RailItem icon={Bell} label="Notifications" dot />
          <RailItem icon={Settings} label="Settings" />
          <span className="mt-2">
            <Avatar name="Lotte Brandt" variant="photo" size={34} />
          </span>
        </>
      }
    >
      <RailItem icon={LayoutDashboard} label="Control tower" active tone="var(--accent)" />
      <RailItem icon={Package} label="Shipments" />
      <RailItem icon={MapIcon} label="Lanes" />
      <RailItem icon={Ship} label="Carriers" />
      <RailItem icon={Warehouse} label="Warehouses" />
      <RailDivider />
      <RailItem icon={FileText} label="Documents" />
      <RailItem icon={BarChart3} label="Reports" />
      <RailItem icon={Leaf} label="Sustainability" />
    </Rail>
  )
}

function PageHead() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[24px] font-semibold tracking-[-0.025em]">Control tower</h1>
        <p className="mt-1 text-[14px] text-fg-3">
          Thursday 27 November · <span className="num text-fg-2">1,284</span> shipments moving on{' '}
          <span className="num text-fg-2">38</span> lanes · last sync 14:24 UTC
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Segmented size="xs" items={['All modes', 'Ocean', 'Road']} />
        <SelectButton>Last 30 days</SelectButton>
      </div>
    </div>
  )
}

function LaneCard() {
  const [hover, setHover] = useState<string | null>(null)
  return (
    <Card className="p-0" padded={false}>
      <div className="p-5 pb-4">
        <CardHeader
          title="Lane network"
          subtitle={`Top ocean lanes · ${fmt.int(laneTeuTotal)} TEU booked in the last 30 days`}
          action={<Segmented size="xs" items={['On-time', 'Volume', 'Cost']} />}
        />
      </div>
      <div className="px-3">
        <div className="rounded-[14px] bg-surface-2 ring-1 ring-border ring-inset">
          <LaneMap hover={hover} onHover={setHover} />
        </div>
      </div>
      <div className="px-5 pt-3 pb-2">
        <LaneList hover={hover} onHover={setHover} />
      </div>
    </Card>
  )
}

function TimelineCard() {
  return (
    <Card className="p-6 pb-10">
      <CardHeader
        title="Shipment dwell timeline"
        subtitle="Key shipments, 20 Nov – 3 Dec · stage durations with slipped ETAs"
        action={<Button size="xs">View all 1,284</Button>}
      />
      <div className="mt-4 mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Legend items={stages.map((s) => ({ label: s.label, color: s.color }))} />
        <span className="ml-auto flex items-center gap-4 text-xs text-fg-2">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-[3px] border border-red" style={{ background: 'repeating-linear-gradient(45deg, var(--red) 0 1.5px, transparent 1.5px 4px)' }} />
            Delay
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="10" height="10"><path d="M5,0.5 L9.5,5 L5,9.5 L0.5,5Z" fill="var(--surface)" stroke="var(--fg-3)" strokeWidth="1.2" /></svg>
            Planned ETA
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="10" height="10"><path d="M5,0.5 L9.5,5 L5,9.5 L0.5,5Z" fill="var(--red)" /></svg>
            Revised ETA
          </span>
        </span>
      </div>
      <DwellTimeline />
    </Card>
  )
}
