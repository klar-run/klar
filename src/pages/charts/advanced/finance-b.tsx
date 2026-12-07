/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { MonthlyReturns, monthlyReturnsToRows } from '@/components/charts/finance/MonthlyReturns'
import { OptionPayoff, optionPayoffToRows } from '@/components/charts/finance/OptionPayoff'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { fundMonthly, optDays, optionPresets, optRate, optSpot, optVol, type OptionPreset } from './finance-b-data'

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

function SpecMonthlyReturns() {
  const [mode, setMode] = useState('returns')
  return (
    <Plate
      title="Fjordvik Nordic Equity A · monthly returns"
      subtitle={
        mode === 'returns'
          ? 'Net of fees, in SEK · Jan 2017 to Nov 2026 · years compounded from the months, against the Nordlys All-Cap index'
          : 'Fund minus Nordlys All-Cap, percentage points a month · the year column is compounded fund minus compounded index'
      }
      action={<Segmented size="xs" value={mode} onChange={setMode} items={[{ id: 'returns', label: 'Returns' }, { id: 'excess', label: 'Excess' }]} />}
    >
      <MonthlyReturns data={fundMonthly} mode={mode as 'returns' | 'excess'} label="Fund" benchmarkLabel="Nordlys" />
    </Plate>
  )
}

function SpecOptionPayoff() {
  const [preset, setPreset] = useState<OptionPreset>('condor')
  const p = optionPresets[preset]
  return (
    <Plate
      title={`${p.label} on Norrsken Energy`}
      subtitle={`NRSK at ${optSpot.toFixed(2)}, ${optDays} days to expiry, IV ${Math.round(optVol * 100)}%, rate ${optRate * 100}% · ${p.note} · P&L per contract of 100`}
      action={
        <Segmented
          size="xs"
          value={preset}
          onChange={(v) => setPreset(v as OptionPreset)}
          items={[
            { id: 'straddle', label: 'Straddle' },
            { id: 'condor', label: 'Iron condor' },
            { id: 'bull', label: 'Bull call' },
            { id: 'covered', label: 'Covered call' },
          ]}
        />
      }
    >
      <OptionPayoff legs={p.legs} spot={optSpot} days={optDays} rate={optRate} vol={optVol} underlying="NRSK" height={470} />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./finance-b.meta.ts. */
export const financeBRenders: Record<string, () => ReactNode> = {
  'fin-monthly-returns': SpecMonthlyReturns,
  'fin-option-payoff': SpecOptionPayoff,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const financeBTables: Record<string, ChartTable> = {
  'fin-monthly-returns': rowsTable(() => monthlyReturnsToRows(fundMonthly)),
  'fin-option-payoff': rowsTable(() => optionPayoffToRows(optionPresets.condor.legs, { spot: optSpot, days: optDays, rate: optRate, vol: optVol })),
}
