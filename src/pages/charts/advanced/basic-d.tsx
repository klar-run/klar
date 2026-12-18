/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { formatter } from '@/components/charts/basic/core'
import { BarRace, CircularBar, ConnectedScatter, Venn, barRaceToRows, circularBarToRows, connectedScatterToRows, vennToRows } from '@/components/charts/basic/set-d'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { channelOverlaps, channelSets, growthMargin, raceCountries, raceHubs, raceYears, supportTeams, ticketsByAgent } from './basic-d-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

const en = formatter('en-US', 'EUR')
const pct = (v: number) => `${v > 0 ? '' : v < 0 ? '−' : ''}${en.number(Math.abs(v), 0)}%`
/* whole billions (the axis) stay whole; anything else keeps its decimals so labels do not jitter while playing */
const eurM = (v: number) => (v >= 1000 ? `€${v % 1000 === 0 ? v / 1000 : (v / 1000).toFixed(v >= 10000 ? 1 : 2)}bn` : `€${Math.round(v)}m`)

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecConnected() {
  const [s, setS] = useState('both')
  const [c, setC] = useState('smooth')
  return (
    <Plate
      title="Growth against margin, quarter by quarter"
      subtitle="Fjordvik Commerce business units, Q1 2021 – Q4 2026 · revenue growth year on year against operating margin · dotted: the rule of 40"
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented size="xs" value={c} onChange={setC} items={[{ id: 'smooth', label: 'Smooth' }, { id: 'linear', label: 'Straight' }]} />
          <Segmented size="xs" value={s} onChange={setS} items={[{ id: 'both', label: 'Both units' }, { id: 'marketplace', label: 'Marketplace' }]} />
        </div>
      }
    >
      <ConnectedScatter
        series={s === 'both' ? growthMargin : growthMargin.slice(0, 1)}
        xLabel="Revenue growth, year on year"
        yLabel="Operating margin"
        xFormat={pct}
        yFormat={pct}
        curve={c as 'smooth' | 'linear'}
        labels={4}
        reference={{ y: 0, yLabel: 'Break-even' }}
        guide={{ slope: -1, intercept: 40, label: 'Rule of 40' }}
        height={440}
        ariaLabel="Revenue growth against operating margin per quarter for two business units"
      />
    </Plate>
  )
}

function SpecRace() {
  return (
    <Plate
      title="Where Nordic and Baltic venture money went"
      subtitle="Illustrative figures, not real funding data · cumulative venture money by hub since 2015, € · 16 hubs, top 10 on stage · press play to run the decade"
    >
      <BarRace frames={raceYears} items={raceHubs} groups={raceCountries} top={10} format={eurM} valueLabel="Raised since 2015" ariaLabel="Cumulative venture funding by Nordic and Baltic startup hub, 2015 to 2026" />
    </Plate>
  )
}

function SpecVenn() {
  const [m, setM] = useState('euler')
  const [k, setK] = useState('3')
  const sets = k === '3' ? channelSets : channelSets.slice(0, 2)
  const overlaps = k === '3' ? channelOverlaps : channelOverlaps.slice(0, 1)
  return (
    <Plate
      title="How customers reach us"
      subtitle={`Fjordvik customers active in the past 12 months · ${m === 'euler' ? 'areas to scale' : 'regions only, not to scale'}`}
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented size="xs" value={k} onChange={setK} items={[{ id: '2', label: '2 sets' }, { id: '3', label: '3 sets' }]} />
          <Segmented size="xs" value={m} onChange={setM} items={[{ id: 'euler', label: 'To scale' }, { id: 'venn', label: 'Classic' }]} />
        </div>
      }
    >
      <Venn sets={sets} overlaps={overlaps} proportional={m === 'euler'} format={(v) => en.number(v)} valueLabel="Customers" height={420} ariaLabel="Customers by channel: app, newsletter and loyalty club, with overlaps" />
    </Plate>
  )
}

function SpecCircular() {
  const [g, setG] = useState('team')
  const [s, setS] = useState('sqrt')
  return (
    <Plate
      title="Tickets resolved per agent"
      subtitle="Fjordvik support, Q4 2026 · 36 agents in four hubs"
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented size="xs" value={s} onChange={setS} items={[{ id: 'sqrt', label: 'Area' }, { id: 'linear', label: 'Length' }]} />
          <Segmented size="xs" value={g} onChange={setG} items={[{ id: 'team', label: 'By team' }, { id: 'all', label: 'Ranked' }]} />
        </div>
      }
    >
      <CircularBar
        data={ticketsByAgent}
        groups={g === 'team' ? supportTeams : undefined}
        scale={s as 'sqrt' | 'linear'}
        valueLabel="Tickets resolved"
        centerLabel="tickets resolved, Q4"
        height={540}
        ariaLabel="Support tickets resolved per agent in Q4 2026, by team"
      />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./basic-d.meta.ts. */
export const basicDRenders: Record<string, () => ReactNode> = {
  'basic-connected-scatter': SpecConnected,
  'basic-bar-race': SpecRace,
  'basic-venn': SpecVenn,
  'basic-circular-bar': SpecCircular,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const basicDTables: Record<string, ChartTable> = {
  'basic-connected-scatter': rowsTable(() => connectedScatterToRows(growthMargin, 'Revenue growth %', 'Operating margin %')),
  'basic-bar-race': rowsTable(() => barRaceToRows(raceYears, raceHubs, raceCountries)),
  'basic-venn': rowsTable(() => vennToRows(channelSets, channelOverlaps)),
  'basic-circular-bar': rowsTable(() => circularBarToRows(ticketsByAgent, supportTeams)),
}
