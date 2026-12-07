/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { Choropleth, choroplethToRows, type ChoroplethScaleMode } from '@/components/charts/bi/Choropleth'
import { SymbolMap, symbolMapToRows } from '@/components/charts/bi/SymbolMap'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { censusRegions, europeExtent, jobGrowth, jobGrowthUS, officeRevenue, renewableShare, stateSubscribers } from './bi-d-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

const pct0 = (v: number) => `${Math.round(v)}%`
const pp = (v: number) => `${v.toFixed(1)}%`

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecChoropleth() {
  const [map, setMap] = useState('world')
  const [scale, setScale] = useState('quantile')
  const world = map === 'world'
  return (
    <Plate
      title={world ? 'Renewable share of electricity' : 'Job growth by state against the US'}
      subtitle={
        world
          ? 'Share of electricity generated from renewables, %, 2025 · illustrative values · hatched: no data'
          : `Payroll employment, % change year on year, 2025 · illustrative values · diverging around the US figure of ${pp(jobGrowthUS)}`
      }
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {world && (
            <Segmented
              size="xs"
              value={scale}
              onChange={setScale}
              items={[
                { id: 'quantile', label: 'Quantiles' },
                { id: 'quantize', label: 'Equal' },
                { id: 'continuous', label: 'Continuous' },
              ]}
            />
          )}
          <Segmented size="xs" value={map} onChange={setMap} items={[{ id: 'world', label: 'World' }, { id: 'us', label: 'US states' }]} />
        </div>
      }
    >
      {world ? (
        <Choropleth data={renewableShare} map="world" scale={scale as ChoroplethScaleMode} bins={5} valueLabel="Renewable share" format={pct0} topN={12} />
      ) : (
        <Choropleth
          data={jobGrowth}
          map="us-states"
          scale="quantize"
          bins={6}
          midpoint={jobGrowthUS}
          average={jobGrowthUS}
          averageLabel="US"
          valueLabel="Job growth"
          format={pp}
          topN={12}
        />
      )}
    </Plate>
  )
}

function SpecSymbolMap() {
  const [view, setView] = useState('europe')
  const europe = view === 'europe'
  return (
    <Plate
      title={europe ? 'Fjordvik Group revenue by office' : 'Fjordvik subscribers by state'}
      subtitle={
        europe
          ? `FY2026 revenue, €M, circle area · colour is growth on FY2025, % · ${officeRevenue.length} offices, €${(officeRevenue.reduce((s, d) => s + d.value, 0) / 1000).toFixed(2)}B in all`
          : 'Active subscribers, circle area, at each state’s centroid · coloured by census region · December 2026'
      }
      action={<Segmented size="xs" value={view} onChange={setView} items={[{ id: 'europe', label: 'Europe' }, { id: 'us', label: 'US states' }]} />}
    >
      {europe ? (
        <SymbolMap
          data={officeRevenue}
          map="world"
          extent={europeExtent}
          sizeLabel="Revenue"
          colorLabel="Growth"
          colorMidpoint={0}
          format={(v) => `€${v}M`}
          colorFormat={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`}
          labels={8}
          topN={12}
          height={560}
        />
      ) : (
        <SymbolMap data={stateSubscribers} map="us-states" categories={censusRegions} sizeLabel="Subscribers" format={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)} labels={6} topN={12} />
      )}
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./bi-d.meta.ts. */
export const biDRenders: Record<string, () => ReactNode> = {
  'bi-choropleth': SpecChoropleth,
  'bi-symbol-map': SpecSymbolMap,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const biDTables: Record<string, ChartTable> = {
  'bi-choropleth': rowsTable(() => choroplethToRows(renewableShare, { map: 'world' })),
  'bi-symbol-map': rowsTable(() => symbolMapToRows(officeRevenue, { map: 'world' })),
}
