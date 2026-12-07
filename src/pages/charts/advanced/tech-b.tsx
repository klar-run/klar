/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { Burndown, burndownToRows } from '@/components/charts/tech/Burndown'
import { CumulativeFlow, cumulativeFlowToRows } from '@/components/charts/tech/CumulativeFlow'
import { LatencyCDF, latencyCdfToRows } from '@/components/charts/tech/LatencyCDF'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { flowDays, flowStates, latencyBeforeAfter, latencySlo, release, releaseDays, sprint, sprintDays } from './tech-b-data'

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

function SpecBurndown() {
  const [view, setView] = useState('sprint')
  const isSprint = view === 'sprint'
  return (
    <Plate
      title={isSprint ? 'Checkout team · sprint 31' : 'Ledger 4.0 release'}
      subtitle={
        isSprint
          ? 'Story points, Nov 30 – Dec 11 2026 · end-of-day snapshots to Monday of week two · weekends shaded, ideal flat over them'
          : 'Story points, Oct 19 – Dec 18 2026 · completed against a total scope that moved three times · forecast from the last 10 working days'
      }
      action={
        <Segmented
          size="xs"
          value={view}
          onChange={setView}
          items={[
            { id: 'sprint', label: 'Sprint burndown' },
            { id: 'release', label: 'Release burnup' },
          ]}
        />
      }
    >
      {isSprint ? (
        <Burndown data={sprintDays} start={sprint.start} end={sprint.end} startScope={sprint.startScope} unit="pts" height={460} />
      ) : (
        <Burndown data={releaseDays} start={release.start} end={release.end} startScope={release.startScope} holidays={release.holidays} mode="burnup" window={10} unit="pts" height={460} />
      )}
    </Plate>
  )
}

function SpecFlow() {
  const [win, setWin] = useState('all')
  return (
    <Plate
      title="Fjordvik platform team board"
      subtitle="Items per state at the end of each day, Sep 28 – Dec 6 2026 · work counts as started at In progress · review stalled in weeks 5–6"
      action={
        <Segmented
          size="xs"
          value={win}
          onChange={setWin}
          items={[
            { id: 'all', label: '10 weeks' },
            { id: '14', label: 'Last 2 weeks' },
          ]}
        />
      }
    >
      <CumulativeFlow states={flowStates} data={flowDays} from="progress" done="done" window={win === 'all' ? undefined : 14} height={480} />
    </Plate>
  )
}

function SpecLatency() {
  const [mode, setMode] = useState('cdf')
  const ccdf = mode === 'ccdf'
  return (
    <Plate
      title={ccdf ? 'POST /orders latency tail, before and after v4.12' : 'POST /orders latency, before and after v4.12'}
      subtitle={
        ccdf
          ? 'checkout-api · share of requests slower than x, log–log · 12,000 sampled requests in the 24 h either side of the rollout'
          : 'checkout-api · share of requests at or under x, log latency axis · 12,000 sampled requests in the 24 h either side of the rollout'
      }
      action={
        <Segmented
          size="xs"
          value={mode}
          onChange={setMode}
          items={[
            { id: 'cdf', label: 'CDF' },
            { id: 'ccdf', label: 'Tail (CCDF)' },
          ]}
        />
      }
    >
      <LatencyCDF series={latencyBeforeAfter} mode={mode as 'cdf' | 'ccdf'} slo={latencySlo} sloLabel="SLO" height={460} />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./tech-b.meta.ts. */
export const techBRenders: Record<string, () => ReactNode> = {
  'tech-burndown': SpecBurndown,
  'tech-cumulative-flow': SpecFlow,
  'tech-latency-cdf': SpecLatency,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const techBTables: Record<string, ChartTable> = {
  'tech-burndown': rowsTable(() => burndownToRows(sprintDays, sprint)),
  'tech-cumulative-flow': rowsTable(() => cumulativeFlowToRows(flowStates, flowDays, 'progress', 'done')),
  'tech-latency-cdf': rowsTable(() => latencyCdfToRows(latencyBeforeAfter, undefined, latencySlo)),
}
