import { useState, type ReactNode } from 'react'
import { Badge, Card, CardHeader, Segmented } from '@/components/ui'
import { ChordDiagram, DependencyGantt, FlameGraph, NetworkGraph, RadialDendrogram, Sankey, WindRose } from '@/components/charts/tech'
import { fmt } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { ChartEntry, ChartTable } from '../meta'
import { chordDiagramToRows } from '@/components/charts/tech/ChordDiagram'
import { dependencyGanttToRows } from '@/components/charts/tech/DependencyGantt'
import { flameGraphToRows } from '@/components/charts/tech/FlameGraph'
import { networkGraphToRows } from '@/components/charts/tech/NetworkGraph'
import { radialDendrogramToRows } from '@/components/charts/tech/RadialDendrogram'
import { sankeyToRows } from '@/components/charts/tech/Sankey'
import { windRoseToRows } from '@/components/charts/tech/WindRose'
import { rowsTable } from './table'
import { techMeta } from './tech.meta'
import {
  costLinks,
  costNodes,
  flameProfile,
  ganttBlackouts,
  ganttStreams,
  ganttTasks,
  ganttToday,
  netGroups,
  netLinks,
  netNodes,
  regions,
  serviceTree,
  transfer,
  transferTotal,
  windBands,
  windCalm,
  windSectors,
} from './tech-data'

function Plate({ title, subtitle, action, children, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('flex h-full flex-col p-6', className)}>
      <CardHeader title={title} subtitle={subtitle} action={action} className="mb-5" />
      <div className="flex min-h-0 flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

function Key({ children, swatch }: { children: ReactNode; swatch: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] whitespace-nowrap text-fg-2">
      {swatch}
      {children}
    </span>
  )
}

/* ------------------------------------------------------------------ */

function SpecFlame() {
  const [o, setO] = useState<'icicle' | 'flame'>('icicle')
  return (
    <Plate
      title="CPU profile · orders-api"
      subtitle="60 s at 100 Hz on 4 vCPU, build 8f3c2a1 · click a frame to zoom, Esc to step out"
      action={
        <Segmented
          size="xs"
          value={o}
          onChange={(v) => setO(v as 'icicle' | 'flame')}
          items={[
            { id: 'icicle', label: 'Icicle' },
            { id: 'flame', label: 'Flame' },
          ]}
        />
      }
    >
      <FlameGraph
        root={flameProfile}
        orientation={o}
        format={(v) => `${fmt.int(v)} · ${(v / 100).toFixed(2)} s`}
        ruler={(v) => `${(v / 100).toFixed(v % 100 ? 1 : 0)} s`}
      />
    </Plate>
  )
}

function SpecChord() {
  return (
    <Plate
      title="Inter-region transfer"
      subtitle={`TB sent between regions in November · ${fmt.int(transferTotal)} TB total`}
      action={<Badge tone="accent" dot>Egress</Badge>}
    >
      <ChordDiagram groups={regions} matrix={transfer} height={440} unit=" TB" format={(v) => fmt.int(v)} />
    </Plate>
  )
}

function SpecNetwork() {
  return (
    <Plate title="Service call graph" subtitle={`${netNodes.length} services, ${netLinks.length} call paths · edge width is peak k req/s`} action={<Badge size="xs">Directed</Badge>}>
      <NetworkGraph nodes={netNodes} links={netLinks} groups={netGroups} height={430} directed format={(v) => v.toFixed(1)} unit="k rps" />
    </Plate>
  )
}

function SpecGantt() {
  const [crit, setCrit] = useState(true)
  return (
    <Plate
      title="Ledger v3 migration"
      subtitle="Nov 2 – Jan 29 · 4 workstreams, 19 tasks · the backfill sets the critical path"
      action={
        <Segmented
          size="xs"
          value={crit ? 'on' : 'off'}
          onChange={(v) => setCrit(v === 'on')}
          items={[
            { id: 'on', label: 'Critical path' },
            { id: 'off', label: 'Plain' },
          ]}
        />
      }
    >
      <DependencyGantt tasks={ganttTasks} streams={ganttStreams} blackouts={ganttBlackouts} today={ganttToday} critical={crit} />
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-4">
        <Key swatch={<span className="relative h-2.5 w-6 overflow-hidden rounded-[3px]" style={{ background: 'color-mix(in oklab, var(--accent) 24%, var(--surface))' }}><span className="absolute inset-y-0 left-0 w-3.5 bg-accent" /></span>}>Progress</Key>
        <Key swatch={<span className="h-2.5 w-6 rounded-[3px] border-[1.4px] border-red" />}>Critical task</Key>
        <Key swatch={<span className="size-2 rotate-45 rounded-[1.5px] bg-fg" />}>Milestone</Key>
        <Key swatch={<span className="h-3 w-px bg-accent" />}>Today, Nov 26</Key>
        <Key swatch={<span className="hatch h-2.5 w-4 rounded-[2px] border border-border-strong" />}>Change freeze</Key>
        <span className="ml-auto text-[11.5px] text-fg-3">Slack counts working days only</span>
      </div>
    </Plate>
  )
}

function SpecSankey() {
  const total = costLinks.filter((l) => costNodes.slice(0, 4).some((n) => n.id === l.source)).reduce((a, l) => a + l.value, 0)
  const untagged = costLinks.filter((l) => l.target === 'untagged').reduce((a, l) => a + l.value, 0)
  return (
    <Plate
      title="November cloud bill"
      subtitle={`${fmt.usdShort(total)} from 4 accounts through 8 services to the teams and products that use it`}
      action={
        <Badge tone="red" dot>
          {fmt.usdShort(untagged)} untagged · {((untagged / total) * 100).toFixed(1)}%
        </Badge>
      }
    >
      <Sankey nodes={costNodes} links={costLinks} height={440} columns={['Account', 'Service', 'Team', 'Product']} format={(v) => fmt.usdShort(v)} labelWidth={130} />
    </Plate>
  )
}

function SpecDendro() {
  return (
    <Plate title="Service taxonomy" subtitle="45 services by domain and group · bar length is peak req/s">
      <RadialDendrogram root={serviceTree} height={540} levels={['Platform', 'Domain', 'Group', 'Service']} unit=" rps" />
    </Plate>
  )
}

function SpecWind() {
  return (
    <Plate title="Wind at site NRT-2" subtitle="8,760 hourly readings in 2025 at 10 m · cooling-intake siting" action={<Badge tone="accent">m/s</Badge>}>
      <WindRose sectors={windSectors} bands={windBands} calm={windCalm} height={570} unit="m/s" title="Wind from" />
    </Plate>
  )
}

/** Atlas entries for the tech collection (src/components/charts/tech). */
/** Atlas id → specimen. Metadata is in ./tech.meta.ts. */
export const techRenders: Record<string, () => ReactNode> = {
  'tech-flame-graph': SpecFlame,
  'tech-chord': SpecChord,
  'tech-network': SpecNetwork,
  'tech-gantt': SpecGantt,
  'tech-sankey': SpecSankey,
  'tech-dendrogram': SpecDendro,
  'tech-wind-rose': SpecWind,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const techTables: Record<string, ChartTable> = {
  'tech-flame-graph': rowsTable(() => flameGraphToRows(flameProfile)),
  'tech-chord': rowsTable(() => chordDiagramToRows(regions, transfer)),
  'tech-network': rowsTable(() => networkGraphToRows(netNodes, netLinks)),
  'tech-gantt': rowsTable(() => dependencyGanttToRows(ganttTasks, ganttStreams)),
  'tech-sankey': rowsTable(() => sankeyToRows(costNodes, costLinks)),
  'tech-dendrogram': rowsTable(() => radialDendrogramToRows(serviceTree)),
  'tech-wind-rose': rowsTable(() => windRoseToRows(windSectors, windBands, windCalm)),
}

/** Full entries (metadata + render), for code that wants the whole catalog. */
export const techCharts: ChartEntry[] = techMeta.map((m) => ({ ...m, render: techRenders[m.id], table: techTables[m.id] }))
