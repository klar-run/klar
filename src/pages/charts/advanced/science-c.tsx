/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens, like ./science.tsx */
import { useMemo, useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { ClusteredHeatmap, clusteredHeatmapToRows, type Linkage } from '@/components/charts/science/ClusteredHeatmap'
import { ManhattanPlot, manhattanPlotToRows } from '@/components/charts/science/ManhattanPlot'
import { VolcanoPlot, volcanoPlotToRows } from '@/components/charts/science/VolcanoPlot'
import { rowsTable } from './table'
import type { ChartTable } from '../meta'
import { heatAnnotations, heatGenes, heatMatrix, heatSamples, heightChromosomes, heightGwas, ifnSet, ifnVolcano } from './science-c-data'

/** The card every science specimen sits on. */
function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-5 flex-1">{children}</div>
    </Card>
  )
}

function VolcanoSpecimen() {
  const [y, setY] = useState<'p' | 'q'>('q')
  const data = useMemo(() => ifnVolcano(), [])
  return (
    <Plate
      title="Interferon-β response in dermal fibroblasts"
      subtitle="RNA-seq, IFN-β 6 h vs mock · 14,000 genes · 3 donors"
      action={
        <Segmented
          size="xs"
          value={y}
          onChange={(v) => setY(v as 'p' | 'q')}
          items={[
            { id: 'p', label: 'Raw p' },
            { id: 'q', label: 'FDR' },
          ]}
        />
      }
    >
      <VolcanoPlot
        data={data}
        height={560}
        y={y}
        fcThreshold={1}
        fdr={0.05}
        labelTop={14}
        highlight={{ genes: ifnSet, label: 'IFN-α response' }}
        directions={['Higher in mock', 'Higher with IFN-β']}
      />
    </Plate>
  )
}

function ManhattanSpecimen() {
  const data = useMemo(() => heightGwas(), [])
  return (
    <Plate title="Adult height, genome-wide association" subtitle="22 autosomes · 60,162 variants · linear mixed model · loci clumped within ± 500 kb">
      <ManhattanPlot points={data} groups={heightChromosomes} height={430} />
    </Plate>
  )
}

function HeatmapSpecimen() {
  const [linkage, setLinkage] = useState<Linkage>('average')
  return (
    <Plate
      title="Response programmes in fibroblasts"
      subtitle="40 genes × 24 cultures · log₂ CPM, row z-scores"
      action={
        <Segmented
          size="xs"
          value={linkage}
          onChange={(v) => setLinkage(v as Linkage)}
          items={[
            { id: 'average', label: 'Average' },
            { id: 'complete', label: 'Complete' },
            { id: 'ward', label: 'Ward' },
          ]}
        />
      }
    >
      <ClusteredHeatmap
        matrix={heatMatrix}
        rowLabels={heatGenes}
        colLabels={heatSamples.map((s) => s.id)}
        colAnnotations={heatAnnotations}
        linkage={linkage}
        height={560}
        scale="row"
        valueLabel="Row z-score"
        formatValue={(v) => `${v.toFixed(2)} log₂ CPM`}
      />
    </Plate>
  )
}

/** Atlas id → specimen. Metadata is in ./science-c.meta.ts. */
export const scienceCRenders: Record<string, () => ReactNode> = {
  'sci-volcano': VolcanoSpecimen,
  'sci-manhattan': ManhattanSpecimen,
  'sci-clustered-heatmap': HeatmapSpecimen,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const scienceCTables: Record<string, ChartTable> = {
  'sci-volcano': rowsTable(() => volcanoPlotToRows(ifnVolcano(), { fcThreshold: 1, fdr: 0.05 })),
  'sci-manhattan': rowsTable(() => manhattanPlotToRows(heightGwas())),
  'sci-clustered-heatmap': rowsTable(() =>
    clusteredHeatmapToRows(
      heatMatrix,
      heatGenes,
      heatSamples.map((s) => s.id),
    ),
  ),
}
