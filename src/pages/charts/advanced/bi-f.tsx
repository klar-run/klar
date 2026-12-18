/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { CyclePlot, cyclePlotToRows, type CycleKind } from '@/components/charts/bi/CyclePlot'
import { SpiralPlot, spiralPlotToRows } from '@/components/charts/bi/SpiralPlot'
import { VoronoiTreemap, voronoiTreemapToRows, type VoronoiShape } from '@/components/charts/bi/VoronoiTreemap'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { aquariumVisitors, bikeTrips, fjallbyTemperature, householdSpending, seafoodExports } from './bi-f-data'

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

function SpecCycle() {
  const [cycle, setCycle] = useState<CycleKind>('month')
  const month = cycle === 'month'
  return (
    <Plate
      title={month ? 'Fjordvik Bysykkel: every month, every year' : 'Fjordvik Bysykkel: every weekday, last 26 weeks'}
      subtitle={
        month
          ? 'Average trips per day, 2019–2026 · each panel is one month across eight years, the bold line its mean · ×1.00 is an average month'
          : 'Trips per day, Jun–Nov 2026 · each panel is one weekday across 26 weeks · summer weekends stay busy, then fall away faster than commuting days'
      }
      action={
        <Segmented
          size="xs"
          value={cycle}
          onChange={(v) => setCycle(v as CycleKind)}
          items={[
            { id: 'month', label: 'By month' },
            { id: 'weekday', label: 'By weekday' },
          ]}
        />
      }
    >
      <CyclePlot
        data={bikeTrips}
        cycle={cycle}
        last={month ? undefined : 26}
        valueLabel="Trips per day"
        unit="trips"
        format={(v) => Math.round(v).toLocaleString('en-US')}
        zero
        height={440}
      />
    </Plate>
  )
}

function SpecSpiral() {
  const [set, setSet] = useState('temperature')
  const temp = set === 'temperature'
  return (
    <Plate
      title={temp ? 'Twelve winters in Fjällby' : 'Fjordvik Akvarium, day by day'}
      subtitle={
        temp
          ? 'Daily mean temperature, Jan 2015 – Dec 2026, Fjällby station (310 m) · blue below freezing, red above · one turn per year'
          : 'Visitors per day, Jan 2021 – Dec 2026 · bars rise off the spiral · the weekly rhythm, the cruise-season summers and the winter-break week line up turn after turn'
      }
      action={<Segmented size="xs" value={set} onChange={setSet} items={[{ id: 'temperature', label: 'Temperature' }, { id: 'visitors', label: 'Visitors' }]} />}
    >
      {temp ? (
        <SpiralPlot data={fjallbyTemperature} scale="diverging" center={0} format={(v) => `${v.toFixed(1)}°`} valueLabel="Daily mean temperature" height={680} />
      ) : (
        <SpiralPlot data={aquariumVisitors} encoding="height" color="var(--teal)" format={(v) => Math.round(v).toLocaleString('en-US')} unit="visitors" valueLabel="Visitors" height={680} />
      )}
    </Plate>
  )
}

function SpecVoronoi() {
  const [set, setSet] = useState('household')
  const [shape, setShape] = useState<VoronoiShape>('circle')
  const hh = set === 'household'
  return (
    <Plate
      title={hh ? 'Where a Fjordvik household’s money goes' : 'What Fjordvik Sjømat sells abroad'}
      subtitle={
        hh
          ? 'Average spending per household, 2026, NOK k a year · cell area is spending · click a cell to open its group'
          : 'Export revenue FY2026 by species and product form · cell area is revenue · click a cell to open its species'
      }
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented
            size="xs"
            value={shape}
            onChange={(v) => setShape(v as VoronoiShape)}
            items={[
              { id: 'circle', label: 'Circle' },
              { id: 'hexagon', label: 'Hexagon' },
              { id: 'square', label: 'Square' },
            ]}
          />
          <Segmented size="xs" value={set} onChange={setSet} items={[{ id: 'household', label: 'Household' }, { id: 'exports', label: 'Exports' }]} />
        </div>
      }
    >
      <VoronoiTreemap
        key={set}
        data={hh ? householdSpending : seafoodExports}
        shape={shape}
        valueLabel={hh ? 'Spending' : 'Revenue'}
        format={hh ? (v) => `NOK ${Math.round(v)}k` : (v) => (v >= 1000 ? `NOK ${(v / 1000).toFixed(2)} bn` : `NOK ${Math.round(v)}M`)}
        height={640}
      />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./bi-f.meta.ts. */
export const biFRenders: Record<string, () => ReactNode> = {
  'bi-cycle-plot': SpecCycle,
  'bi-spiral': SpecSpiral,
  'bi-voronoi-treemap': SpecVoronoi,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const biFTables: Record<string, ChartTable> = {
  'bi-cycle-plot': rowsTable(() => cyclePlotToRows(bikeTrips)),
  'bi-spiral': rowsTable(() => spiralPlotToRows(fjallbyTemperature)),
  'bi-voronoi-treemap': rowsTable(() => voronoiTreemapToRows(householdSpending)),
}
