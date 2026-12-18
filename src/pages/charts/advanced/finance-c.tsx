/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { EfficientFrontier, efficientFrontierToRows, type FrontierConstraint } from '@/components/charts/finance/EfficientFrontier'
import { VolumeProfile, volumeProfileToRows, type ProfileMode } from '@/components/charts/finance/VolumeProfile'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { cmaAssets, cmaCorrelation, cmaRiskFree, nrskBars } from './finance-c-data'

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

function SpecFrontier() {
  const [constraint, setConstraint] = useState<FrontierConstraint>('long-only')
  return (
    <Plate
      title="Kvarken Pension · strategic allocation review"
      subtitle={
        constraint === 'long-only'
          ? 'Seven asset classes, 10-year capital-market assumptions in EUR · no shorting, weights solved exactly at each return · risk-free 2.25%'
          : 'Same assumptions with shorting allowed: the frontier moves up and to the left, the corners need leverage · risk-free 2.25%'
      }
      action={
        <Segmented
          size="xs"
          value={constraint}
          onChange={(v) => setConstraint(v as FrontierConstraint)}
          items={[
            { id: 'long-only', label: 'Long-only' },
            { id: 'long-short', label: 'Long-short' },
          ]}
        />
      }
    >
      <EfficientFrontier assets={cmaAssets} correlation={cmaCorrelation} riskFree={cmaRiskFree} constraint={constraint} height={540} />
    </Plate>
  )
}

function SpecVolumeProfile() {
  const [mode, setMode] = useState<ProfileMode>('visible')
  return (
    <Plate
      title="Norrsken Energy · where the week traded"
      subtitle={
        mode === 'visible'
          ? 'NRSK, 15-minute bars, 7–11 Dec 2026 · Tuesday’s production update moved value up, Thursday tested 144 and held'
          : 'Each session’s own profile, POC and value area · watch value migrate up on Tuesday and back on Thursday'
      }
      action={
        <Segmented
          size="xs"
          value={mode}
          onChange={(v) => setMode(v as ProfileMode)}
          items={[
            { id: 'visible', label: 'Visible range' },
            { id: 'session', label: 'Per session' },
          ]}
        />
      }
    >
      <VolumeProfile data={nrskBars} mode={mode} symbol="NRSK" step={0.1} height={500} />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./finance-c.meta.ts. */
export const financeCRenders: Record<string, () => ReactNode> = {
  'fin-efficient-frontier': SpecFrontier,
  'fin-volume-profile': SpecVolumeProfile,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const financeCTables: Record<string, ChartTable> = {
  'fin-efficient-frontier': rowsTable(() => efficientFrontierToRows(cmaAssets, { correlation: cmaCorrelation, riskFree: cmaRiskFree })),
  'fin-volume-profile': rowsTable(() => volumeProfileToRows(nrskBars, { step: 0.1 })),
}
