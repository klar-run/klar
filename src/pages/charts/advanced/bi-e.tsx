/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { PopulationPyramid, populationPyramidToRows } from '@/components/charts/bi/PopulationPyramid'
import { CirclePacking, circlePackingToRows } from '@/components/charts/bi/CirclePacking'
import { Pictogram, pictogramToRows } from '@/components/charts/bi/Pictogram'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { catalogueRevenue, cloudSpend, commuteModes, municipalBudget, municipalityByAge, workforceByAge } from './bi-e-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecPyramid() {
  const [set, setSet] = useState('workforce')
  const [mode, setMode] = useState('count')
  const wf = set === 'workforce'
  return (
    <Plate
      title={wf ? 'Fjordvik Group workforce by age and gender' : 'Fjordvik kommun residents by age'}
      subtitle={
        wf
          ? `Headcount at 31 Dec 2026, ${workforceByAge.reduce((t, b) => t + b.left + b.right, 0).toLocaleString('en-US')} employees · outline is 31 Dec 2025 · dashed lines mark each side’s median age`
          : 'Residents at 1 Jan 2026, five-year bands · outline is the national age profile scaled to the municipality'
      }
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented size="xs" value={mode} onChange={setMode} items={[{ id: 'count', label: 'Count' }, { id: 'share', label: '% of total' }]} />
          <Segmented size="xs" value={set} onChange={setSet} items={[{ id: 'workforce', label: 'Workforce' }, { id: 'municipality', label: 'Municipality' }]} />
        </div>
      }
    >
      <PopulationPyramid
        bands={wf ? workforceByAge : municipalityByAge}
        mode={mode as 'count' | 'share'}
        unitLabel={wf ? 'employees' : 'residents'}
        priorLabel={wf ? '2025' : 'National profile'}
        height={wf ? 480 : 560}
      />
    </Plate>
  )
}

function SpecPacking() {
  const [set, setSet] = useState('cloud')
  const cloud = set === 'cloud'
  return (
    <Plate
      title={cloud ? 'Where the cloud bill goes' : 'Norrsken Home revenue by range'}
      subtitle={
        cloud
          ? 'Fjordvik Group cloud spend FY2026, €k · department → team → service · circle area is spend · click to zoom'
          : 'Revenue FY2026, €M · category → range → product line · circle area is revenue · click to zoom'
      }
      action={<Segmented size="xs" value={set} onChange={setSet} items={[{ id: 'cloud', label: 'Cloud spend' }, { id: 'catalogue', label: 'Catalogue' }]} />}
    >
      <CirclePacking
        key={set}
        data={cloud ? cloudSpend : catalogueRevenue}
        valueLabel={cloud ? 'Spend' : 'Revenue'}
        format={cloud ? (v) => (v >= 1000 ? `€${(v / 1000).toFixed(2)}M` : `€${Math.round(v)}k`) : (v) => `€${v.toFixed(1)}M`}
        height={600}
      />
    </Plate>
  )
}

function SpecPictogram() {
  const [view, setView] = useState('rows')
  const rows = view === 'rows'
  return (
    <Plate
      title={rows ? 'How Fjordvik gets to work' : 'Where each krone of the 2027 budget goes'}
      subtitle={
        rows
          ? 'Main weekday commute mode of 12,400 working residents · travel survey, autumn 2026'
          : 'Fjordvik kommun operating budget 2027, NOK 3.08 bn by service area · each coin is 1%'
      }
      action={<Segmented size="xs" value={view} onChange={setView} items={[{ id: 'rows', label: 'Commute' }, { id: 'grid', label: 'Budget' }]} />}
    >
      {rows ? (
        <Pictogram data={commuteModes} per={250} unitLabel="commuters" format={(v) => v.toLocaleString('en-US')} />
      ) : (
        <Pictogram data={municipalBudget} layout="grid" icon="coin" unitLabel="NOK M" format={(v) => v.toLocaleString('en-US')} height={420} />
      )}
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./bi-e.meta.ts. */
export const biERenders: Record<string, () => ReactNode> = {
  'bi-population-pyramid': SpecPyramid,
  'bi-circle-packing': SpecPacking,
  'bi-pictogram': SpecPictogram,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const biETables: Record<string, ChartTable> = {
  'bi-population-pyramid': rowsTable(() => populationPyramidToRows(workforceByAge)),
  'bi-circle-packing': rowsTable(() => circlePackingToRows(cloudSpend)),
  'bi-pictogram': rowsTable(() => pictogramToRows(commuteModes, 250)),
}
