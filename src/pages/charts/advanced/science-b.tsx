/* oxlint-disable react/only-export-components -- specimen module: exports the atlas maps alongside its specimen components, like ./science.tsx */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { QQPlot, qqPlotToRows } from '@/components/charts/science/QQPlot'
import { BlandAltman, blandAltmanToRows, type BlandAltmanScale } from '@/components/charts/science/BlandAltman'
import { DoseResponse, doseResponseToRows } from '@/components/charts/science/DoseResponse'
import { rowsTable } from './table'
import type { ChartTable } from '../meta'
import { hba1cPairs, kinasePanel, rtGroups } from './science-b-data'

/** The card every science specimen sits on. */
function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-5 flex-1">{children}</div>
    </Card>
  )
}

const ms = (v: number) => String(Math.round(v))

function QQSpecimen() {
  const [mode, setMode] = useState<'qq' | 'ecdf'>('qq')
  const [tf, setTf] = useState<'none' | 'log'>('none')
  return (
    <Plate
      title="Is reaction time normal?"
      subtitle="Choice RT per trial · 84 trials each"
      action={
        <div className="flex flex-wrap justify-end gap-1.5">
          <Segmented
            size="xs"
            value={tf}
            onChange={(v) => setTf(v as 'none' | 'log')}
            items={[
              { id: 'none', label: 'ms' },
              { id: 'log', label: 'log ms' },
            ]}
          />
          <Segmented
            size="xs"
            value={mode}
            onChange={(v) => setMode(v as 'qq' | 'ecdf')}
            items={[
              { id: 'qq', label: 'Q–Q' },
              { id: 'ecdf', label: 'ECDF' },
            ]}
          />
        </div>
      }
    >
      <QQPlot groups={rtGroups} mode={mode} transform={tf} height={430} valueLabel="Reaction time (ms)" format={ms} />
    </Plate>
  )
}

const tolerances: Record<BlandAltmanScale, [number, number]> = { difference: [-5, 5], percent: [-8, 8], ratio: [0.92, 1.08] }

function BlandAltmanSpecimen() {
  const [scale, setScale] = useState<BlandAltmanScale>('difference')
  return (
    <Plate
      title="Point-of-care HbA1c against HPLC"
      subtitle="120 patients · IFCC units · capillary vs venous sample"
      action={
        <Segmented
          size="xs"
          value={scale}
          onChange={(v) => setScale(v as BlandAltmanScale)}
          items={[
            { id: 'difference', label: 'Difference' },
            { id: 'percent', label: '% diff.' },
            { id: 'ratio', label: 'Ratio' },
          ]}
        />
      }
    >
      <BlandAltman
        pairs={hba1cPairs}
        scale={scale}
        height={450}
        methodA="POC"
        methodB="HPLC"
        unit="mmol/mol"
        format={(v) => v.toFixed(1)}
        regression
        tolerance={tolerances[scale]}
        toleranceLabel={scale === 'difference' ? 'acceptable ±5 mmol/mol' : scale === 'percent' ? 'acceptable ±8%' : 'acceptable 0.92–1.08'}
      />
    </Plate>
  )
}

function DoseSpecimen() {
  const [pts, setPts] = useState<'mean' | 'replicates'>('mean')
  return (
    <Plate
      title="Kinase inhibitor panel"
      subtitle="ADP-Glo assay · 10-point 1:3 dilution from 10 µM, triplicates · % activity vs DMSO"
      action={
        <Segmented
          size="xs"
          value={pts}
          onChange={(v) => setPts(v as 'mean' | 'replicates')}
          items={[
            { id: 'mean', label: 'Mean ± SD' },
            { id: 'replicates', label: 'Replicates' },
          ]}
        />
      }
    >
      <DoseResponse compounds={kinasePanel} height={530} concUnit="nM" responseLabel="Kinase activity (% of DMSO)" points={pts} />
    </Plate>
  )
}

/** Atlas id → specimen. Metadata is in ./science-b.meta.ts. */
export const scienceBRenders: Record<string, () => ReactNode> = {
  'sci-qq-plot': QQSpecimen,
  'sci-bland-altman': BlandAltmanSpecimen,
  'sci-dose-response': DoseSpecimen,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const scienceBTables: Record<string, ChartTable> = {
  'sci-qq-plot': rowsTable(() => qqPlotToRows(rtGroups)),
  'sci-bland-altman': rowsTable(() => blandAltmanToRows(hba1cPairs)),
  'sci-dose-response': rowsTable(() => doseResponseToRows(kinasePanel)),
}
