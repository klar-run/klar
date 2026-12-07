/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { formatter } from '@/components/charts/basic/core'
import { Beeswarm, IntervalPlot, PolarArea, SmallMultiples, beeswarmToRows, intervalPlotToRows, polarAreaToRows, smallMultiplesToRows } from '@/components/charts/basic/set-c'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import {
  SCORE_TARGET,
  conversionSeries,
  convWeeks,
  dealChannels,
  dealRegions,
  deals,
  incidentCauses,
  incidentTotals,
  incidentsByMonth,
  incidentsTotal,
  mauByCity,
  mauMonths,
  surveyAll,
  surveyN,
  surveyRegions,
  surveySeries,
} from './basic-c-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

const en = formatter('en-US', 'EUR')
const eurK = (v: number) => `€${en.number(v, v < 10 ? 1 : 0)}k`

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecInterval() {
  const [m, setM] = useState('band')
  const band = m === 'band'
  return (
    <Plate
      title={band ? 'Checkout conversion, one-page test' : 'Customer satisfaction by region'}
      subtitle={
        band
          ? 'Orders per session, weekly from 3 Aug 2026 · ~5,800 sessions a week per arm · shaded: 95% confidence interval'
          : `Mean score 0–10, Q3 2026 survey · ${en.number(surveyN)} answers · whiskers: 95% CI (t), so small samples read wide`
      }
      action={
        <Segmented
          size="xs"
          value={m}
          onChange={setM}
          items={[
            { id: 'band', label: 'Weekly band' },
            { id: 'seg', label: 'By segment' },
            { id: 'all', label: 'All customers' },
          ]}
        />
      }
    >
      {band ? (
        <IntervalPlot x={convWeeks} series={conversionSeries} mode="band" unit="percent" format={(v) => en.percent(v, 2)} estimateLabel="Conversion" height={380} ariaLabel="Weekly checkout conversion with 95% confidence intervals" />
      ) : (
        <IntervalPlot
          x={surveyRegions}
          series={m === 'seg' ? surveySeries : surveyAll}
          mode="errorbar"
          reference={{ value: SCORE_TARGET, label: `Target ${SCORE_TARGET}` }}
          estimateLabel="Mean"
          format={(v) => en.number(v, 2)}
          rowHeight={m === 'seg' ? 42 : 36}
          ariaLabel="Mean satisfaction score by region with 95% confidence intervals"
        />
      )}
    </Plate>
  )
}

function SpecBeeswarm() {
  const [o, setO] = useState('horizontal')
  const [c, setC] = useState('channel')
  return (
    <Plate
      title="Won deals by region"
      subtitle={`First-year contract value, €k · ${deals.length} deals closed Jul–Sep 2026 · tick: median`}
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented size="xs" value={c} onChange={setC} items={[{ id: 'channel', label: 'By channel' }, { id: 'plain', label: 'Plain' }]} />
          <Segmented size="xs" value={o} onChange={setO} items={[{ id: 'horizontal', label: 'Rows' }, { id: 'vertical', label: 'Columns' }]} />
        </div>
      }
    >
      <Beeswarm
        data={deals}
        groups={dealRegions}
        categories={c === 'channel' ? dealChannels : undefined}
        orientation={o as 'horizontal' | 'vertical'}
        height={o === 'vertical' ? 440 : undefined}
        valueLabel="Contract value"
        format={eurK}
        ariaLabel="Won deal sizes by region, in thousands of euros"
      />
    </Plate>
  )
}

function SpecSmallMultiples() {
  const [s, setS] = useState('shared')
  return (
    <Plate
      title="Monthly active users by city"
      subtitle="Jan 2025 – Dec 2026 · 12 Nordic cities, largest first · chip: change since Jan 2025 · hover any panel to compare a month"
      action={<Segmented size="xs" value={s} onChange={setS} items={[{ id: 'shared', label: 'Shared scale' }, { id: 'independent', label: 'Own scale' }]} />}
    >
      <SmallMultiples x={mauMonths} series={mauByCity} scale={s as 'shared' | 'independent'} sort="last" zero={s === 'shared'} dateFormat={{ month: 'short', year: 'numeric' }} ariaLabel="Monthly active users in 12 Nordic cities" />
    </Plate>
  )
}

function SpecPolar() {
  const [m, setM] = useState('stack')
  return (
    <Plate
      title="Production incidents through 2026"
      subtitle={`${incidentsTotal} incidents, Sev 1–3, by month and cause · wedge area is the count`}
      action={<Segmented size="xs" value={m} onChange={setM} items={[{ id: 'stack', label: 'By cause' }, { id: 'total', label: 'Total' }]} />}
    >
      {m === 'stack' ? (
        <PolarArea data={incidentsByMonth} segments={incidentCauses} valueLabel="Incidents" height={460} ariaLabel="Production incidents per month of 2026 by cause" />
      ) : (
        <PolarArea data={incidentTotals} valueLabel="Incidents" height={460} ariaLabel="Production incidents per month of 2026" />
      )}
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./basic-c.meta.ts. */
export const basicCRenders: Record<string, () => ReactNode> = {
  'basic-interval': SpecInterval,
  'basic-beeswarm': SpecBeeswarm,
  'basic-small-multiples': SpecSmallMultiples,
  'basic-polar-area': SpecPolar,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const basicCTables: Record<string, ChartTable> = {
  'basic-interval': rowsTable(() => intervalPlotToRows(convWeeks, conversionSeries)),
  'basic-beeswarm': rowsTable(() => beeswarmToRows(deals, dealChannels)),
  'basic-small-multiples': rowsTable(() => smallMultiplesToRows(mauMonths, mauByCity)),
  'basic-polar-area': rowsTable(() => polarAreaToRows(incidentsByMonth, incidentCauses)),
}
