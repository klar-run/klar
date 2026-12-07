/* oxlint-disable react/only-export-components -- specimen module: exports the render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { ConfusionMatrix, confusionMatrixToRows } from '@/components/charts/science/ConfusionMatrix'
import { ContourDensity, contourDensityToRows } from '@/components/charts/science/ContourDensity'
import { RocPrCurve, rocPrCurveToRows } from '@/components/charts/science/RocPrCurve'
import { UpSetPlot, upSetPlotToRows } from '@/components/charts/science/UpSetPlot'
import { rowsTable } from './table'
import type { ChartTable } from '../meta'
import { embeddingGroups, eruptionGroups, evalFailures, fraudModels, moderationClasses, moderationMatrix, trapClasses, trapMatrix } from './science-e-data'

/** The card every science specimen sits on. */
function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-5 flex-1">{children}</div>
    </Card>
  )
}

function RocPrSpecimen() {
  const [mode, setMode] = useState('roc')
  return (
    <Plate
      title="Card-fraud models on the March holdout"
      subtitle="6,000 transactions · 2.5% fraud · three candidate models scored on the same cases"
      action={
        <Segmented
          size="xs"
          value={mode}
          onChange={setMode}
          items={[
            { id: 'roc', label: 'ROC' },
            { id: 'pr', label: 'Precision–recall' },
          ]}
        />
      }
    >
      <RocPrCurve models={fraudModels} mode={mode === 'pr' ? 'pr' : 'roc'} positiveLabel="Fraud" height={500} />
    </Plate>
  )
}

function ConfusionSpecimen() {
  const [set, setSet] = useState('species')
  const [norm, setNorm] = useState('none')
  const binary = set === 'moderation'
  return (
    <Plate
      title={binary ? 'Moderation filter on 5,200 reviewed posts' : 'Camera-trap species classifier'}
      subtitle={binary ? 'Toxic vs safe · human labels as ground truth · autumn audit sample' : '1,807 held-out frames · Jämtland trap grid · ViT-B/16 fine-tune'}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="xs"
            value={norm}
            onChange={setNorm}
            items={[
              { id: 'none', label: 'Counts' },
              { id: 'row', label: 'Recall' },
              { id: 'column', label: 'Precision' },
            ]}
          />
          <Segmented
            size="xs"
            value={set}
            onChange={setSet}
            items={[
              { id: 'species', label: '6 classes' },
              { id: 'moderation', label: 'Binary' },
            ]}
          />
        </div>
      }
    >
      <ConfusionMatrix
        classes={binary ? moderationClasses : trapClasses}
        matrix={binary ? moderationMatrix : trapMatrix}
        normalize={norm === 'row' ? 'row' : norm === 'column' ? 'column' : 'none'}
        positiveClass={binary ? 'Toxic' : undefined}
        unit={binary ? 'posts' : 'frames'}
        height={binary ? 420 : 520}
      />
    </Plate>
  )
}

function ContourSpecimen() {
  const [set, setSet] = useState('embeddings')
  const geyser = set === 'geyser'
  return (
    <Plate
      title={geyser ? 'Eruptions of a geyser in Haukadalur' : 'Support-query embeddings by intent'}
      subtitle={geyser ? '272 eruptions · length against wait before the eruption' : '1,780 queries · 2-D projection of 768-d sentence embeddings · labelled intents'}
      action={
        <Segmented
          size="xs"
          value={set}
          onChange={setSet}
          items={[
            { id: 'embeddings', label: 'Embeddings' },
            { id: 'geyser', label: 'Eruptions' },
          ]}
        />
      }
    >
      {geyser ? (
        <ContourDensity groups={eruptionGroups} xLabel="Eruption length (min)" yLabel="Waiting time (min)" xName="Length" yName="Wait" formatX={(v) => `${v.toFixed(2)} min`} formatY={(v) => `${v.toFixed(0)} min`} showPoints bands={9} height={480} />
      ) : (
        <ContourDensity groups={embeddingGroups} xLabel="Component 1" yLabel="Component 2" xName="C1" yName="C2" height={480} />
      )}
    </Plate>
  )
}

function UpSetSpecimen() {
  const [sort, setSort] = useState('size')
  return (
    <Plate
      title="Which reasoning items each model fails"
      subtitle="2,000-item eval · five checkpoints · exclusive intersections of failed items"
      action={
        <Segmented
          size="xs"
          value={sort}
          onChange={setSort}
          items={[
            { id: 'size', label: 'By size' },
            { id: 'degree', label: 'By degree' },
          ]}
        />
      }
    >
      <UpSetPlot sets={evalFailures} sortBy={sort === 'degree' ? 'degree' : 'size'} unit="items" top={28} height={460} />
    </Plate>
  )
}

/** Atlas id → specimen. Metadata is in ./science-e.meta.ts. */
export const scienceERenders: Record<string, () => ReactNode> = {
  'sci-roc-pr': RocPrSpecimen,
  'sci-confusion-matrix': ConfusionSpecimen,
  'sci-contour-density': ContourSpecimen,
  'sci-upset': UpSetSpecimen,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const scienceETables: Record<string, ChartTable> = {
  'sci-roc-pr': rowsTable(() => rocPrCurveToRows(fraudModels)),
  'sci-confusion-matrix': rowsTable(() => confusionMatrixToRows(trapClasses, trapMatrix)),
  'sci-contour-density': rowsTable(() => contourDensityToRows(embeddingGroups)),
  'sci-upset': rowsTable(() => upSetPlotToRows(evalFailures)),
}
