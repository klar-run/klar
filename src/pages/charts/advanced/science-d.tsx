/* oxlint-disable react/only-export-components -- specimen module: exports the render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { PCABiplot, pcaBiplotToRows } from '@/components/charts/science/PCABiplot'
import { TernaryPlot, ternaryPlotToRows, USDA_SOIL_CLASSES } from '@/components/charts/science/TernaryPlot'
import { rowsTable } from './table'
import type { ChartTable } from '../meta'
import { soilAxes, soilCores, soilSites, wineGroups, wineRows, wineVariables } from './science-d-data'

/** The card every science specimen sits on. */
function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-5 flex-1">{children}</div>
    </Card>
  )
}

function PCASpecimen() {
  const [mode, setMode] = useState('scaled')
  return (
    <Plate
      title="Wine chemistry by cultivar"
      subtitle="178 Piedmont wines · 13 chemical constituents · principal components"
      action={
        <Segmented
          size="xs"
          value={mode}
          onChange={setMode}
          items={[
            { id: 'scaled', label: 'Scaled' },
            { id: 'unscaled', label: 'Unscaled' },
          ]}
        />
      }
    >
      <PCABiplot rows={wineRows} variables={wineVariables} groupKey="cultivar" groups={wineGroups} labelKey="id" scale={mode === 'scaled'} height={520} />
    </Plate>
  )
}

function TernarySpecimen() {
  const [mode, setMode] = useState('regions')
  return (
    <Plate
      title="Soil texture across three field sites"
      subtitle="140 topsoil cores, 0–20 cm · pipette method"
      action={
        <Segmented
          size="xs"
          value={mode}
          onChange={setMode}
          items={[
            { id: 'regions', label: 'Regions' },
            { id: 'density', label: 'Density' },
          ]}
        />
      }
    >
      <TernaryPlot
        points={soilCores}
        axes={soilAxes}
        groups={soilSites}
        regions={USDA_SOIL_CLASSES}
        showRegions={mode === 'regions'}
        density={mode === 'density'}
        valueLabel="Organic carbon (%)"
        height={480}
      />
    </Plate>
  )
}

/** Atlas id → specimen. Metadata is in ./science-d.meta.ts. */
export const scienceDRenders: Record<string, () => ReactNode> = {
  'sci-pca-biplot': PCASpecimen,
  'sci-ternary': TernarySpecimen,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const scienceDTables: Record<string, ChartTable> = {
  'sci-pca-biplot': rowsTable(() =>
    pcaBiplotToRows(wineRows, wineVariables, {
      groupKey: 'cultivar',
      labelKey: 'id',
    }),
  ),
  'sci-ternary': rowsTable(() =>
    ternaryPlotToRows(soilCores, {
      axes: soilAxes,
      regions: USDA_SOIL_CLASSES,
      groups: soilSites,
    }),
  ),
}
