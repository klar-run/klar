/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { MareyChart, mareyToRows } from '@/components/charts/tech/MareyChart'
import { CycleTimeScatter, cycleTimeToRows, type CycleView } from '@/components/charts/tech/CycleTimeScatter'
import { TokenHeatmap, tokenHeatmapToRows, type TokenMetric } from '@/components/charts/tech/TokenHeatmap'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { answerAttention, answerFocus, answerTokens, lineServices, lineStations, lineTrips, lineWindow, tokenPrompt, workItems, workStates, workToday, workTypes } from './tech-d-data'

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

function SpecMarey() {
  const [dir, setDir] = useState('both')
  const trips = dir === 'both' ? lineTrips : lineTrips.filter((t) => t.id.includes(dir === 'north' ? '-n-' : '-s-'))
  return (
    <Plate
      title="Helsinki – Kerava, weekday morning peak"
      subtitle={
        dir === 'south'
          ? 'Into the city, 07:00–08:30 · steep lines are fast · K 8408 stands three extra minutes at Korso and the next express closes right up behind it'
          : 'Main line, 07:00–08:30 · steep lines are fast, flat runs are dwell · expresses ringed where they overtake the K trains · K 8411 held at Malmi'
      }
      action={
        <Segmented
          size="xs"
          value={dir}
          onChange={setDir}
          items={[
            { id: 'both', label: 'Both ways' },
            { id: 'north', label: 'Northbound' },
            { id: 'south', label: 'Southbound' },
          ]}
        />
      }
    >
      <MareyChart stations={lineStations} trips={trips} services={lineServices} from={lineWindow.from} to={lineWindow.to} now={lineWindow.now} height={600} />
    </Plate>
  )
}

function SpecCycle() {
  const [view, setView] = useState<CycleView>('scatter')
  const [log, setLog] = useState('lin')
  const done = workItems.filter((i) => i.end).length
  return (
    <Plate
      title={view === 'scatter' ? 'How long work takes · Nordlys Pay payments team' : 'What is ageing on the board today'}
      subtitle={
        view === 'scatter'
          ? `${done} items finished Sep 21 – Dec 11 2026 · calendar days, start and finish day counted · quiet fortnight around the late-October offsite`
          : '20 items in progress on Dec 11 2026 · age so far against how long finished items took · red rings are past the 85th percentile'
      }
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {view === 'scatter' && (
            <Segmented
              size="xs"
              value={log}
              onChange={setLog}
              items={[
                { id: 'lin', label: 'Linear' },
                { id: 'log', label: 'Log' },
              ]}
            />
          )}
          <Segmented
            size="xs"
            value={view}
            onChange={(v) => setView(v as CycleView)}
            items={[
              { id: 'scatter', label: 'Cycle time' },
              { id: 'aging', label: 'Aging WIP' },
            ]}
          />
        </div>
      }
    >
      <CycleTimeScatter items={workItems} types={workTypes} states={workStates} today={workToday} view={view} logY={view === 'scatter' && log === 'log'} height={520} />
    </Plate>
  )
}

function SpecTokens() {
  const [metric, setMetric] = useState<TokenMetric>('prob')
  const [sel, setSel] = useState(answerFocus)
  return (
    <Plate
      title="Where the answer is guessed"
      subtitle={
        metric === 'attention'
          ? 'Sample attention, averaged over heads, last layer (illustrative) · the rainfall figure leans on “rainfall”, “averages” and the first digit'
          : 'Sample assistant reply, temperature 0.8 · numbers come out hot: 231 days beat 240 with only 18%, and the rainfall figure is a coin toss'
      }
      action={
        <Segmented
          size="xs"
          value={metric}
          onChange={(v) => setMetric(v as TokenMetric)}
          items={[
            { id: 'prob', label: 'Probability' },
            { id: 'entropy', label: 'Entropy' },
            { id: 'attention', label: 'Attention' },
          ]}
        />
      }
    >
      <TokenHeatmap tokens={answerTokens} prompt={tokenPrompt} metric={metric} attention={answerAttention} selected={sel} onSelect={setSel} fontSize={16} height={460} />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./tech-d.meta.ts. */
export const techDRenders: Record<string, () => ReactNode> = {
  'tech-marey': SpecMarey,
  'tech-cycle-time': SpecCycle,
  'tech-token-heatmap': SpecTokens,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const techDTables: Record<string, ChartTable> = {
  'tech-marey': rowsTable(() => mareyToRows(lineStations, lineTrips)),
  'tech-cycle-time': rowsTable(() => cycleTimeToRows(workItems, workToday)),
  'tech-token-heatmap': rowsTable(() => tokenHeatmapToRows(answerTokens)),
}
