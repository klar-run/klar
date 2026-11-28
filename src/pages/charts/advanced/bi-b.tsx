/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render/table records next to their specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { ControlChart, controlChartToRows } from '@/components/charts/bi/ControlChart'
import { ForecastBand, forecastBandToRows } from '@/components/charts/bi/ForecastBand'
import { HorizonChart, horizonChartToRows } from '@/components/charts/bi/HorizonChart'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { fulfilment, storeDates, storeVsPlan, weeklyBudget, weeklyOrders } from './bi-b-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

const ORDERS_MODEL = { period: 52, horizon: 26, seasonal: 'multiplicative' as const }

function SpecForecast() {
  const [v, setV] = useState('forecast')
  return (
    <Plate
      title="Weekly orders, actuals and forecast"
      subtitle="All channels · Holt–Winters (multiplicative, 52-week season) fitted on three years · next 26 weeks against budget"
      action={<Segmented size="xs" value={v} onChange={setV} items={[{ id: 'forecast', label: 'Forecast' }, { id: 'backtest', label: 'Backtest' }]} />}
    >
      <ForecastBand data={weeklyOrders} model={ORDERS_MODEL} target={weeklyBudget} view={v as 'forecast' | 'backtest'} unit="orders / week" periodNoun="week" height={440} />
    </Plate>
  )
}

function SpecControl() {
  const [m, setM] = useState('xmr')
  const [r, setR] = useState('western-electric')
  return (
    <Plate
      title={m === 'xmr' ? 'Order fulfilment time' : 'Late shipments'}
      subtitle={
        m === 'xmr'
          ? 'Daily median hours from order to dispatch, Ørestad DC · limits recalculated after the pick-path change on 5 Nov'
          : 'Share of orders dispatched after the promised cut-off · limits step with each day’s volume'
      }
      action={
        <div className="flex items-center gap-2">
          <Segmented size="xs" value={r} onChange={setR} items={[{ id: 'western-electric', label: 'WE' }, { id: 'nelson', label: 'Nelson' }]} />
          <Segmented size="xs" value={m} onChange={setM} items={[{ id: 'xmr', label: 'X–mR' }, { id: 'p', label: 'p chart' }]} />
        </div>
      }
    >
      <ControlChart
        data={m === 'xmr' ? fulfilment.xmr : fulfilment.p}
        mode={m as 'xmr' | 'p'}
        ruleset={r as 'western-electric' | 'nelson'}
        unit="h"
        valueLabel={m === 'xmr' ? 'Fulfilment time' : 'Late share'}
        subgroupNoun="Day"
        height={m === 'xmr' ? 480 : 420}
      />
    </Plate>
  )
}

function SpecHorizon() {
  const [b, setB] = useState('3')
  const [mode, setMode] = useState('mirror')
  return (
    <Plate
      title="Daily revenue against plan, 24 stores"
      subtitle="% above or below the daily plan, Dec 2025 – Nov 2026 · Bergen’s March refurbishment and Rotterdam’s new competitor stand out"
      action={
        <div className="flex items-center gap-2">
          <Segmented size="xs" value={mode} onChange={setMode} items={[{ id: 'mirror', label: 'Mirror' }, { id: 'offset', label: 'Offset' }]} />
          <Segmented size="xs" value={b} onChange={setB} items={[{ id: '2', label: '2 bands' }, { id: '3', label: '3' }, { id: '4', label: '4' }]} />
        </div>
      }
    >
      <HorizonChart
        series={storeVsPlan}
        dates={storeDates}
        bands={+b as 2 | 3 | 4}
        mode={mode as 'mirror' | 'offset'}
        rowNoun="Store"
        valueLabel="% vs daily plan"
        format={(v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`}
      />
    </Plate>
  )
}

/** Atlas id → specimen. Metadata is in ./bi-b.meta.ts. */
export const biBRenders: Record<string, () => ReactNode> = {
  'bi-forecast-band': SpecForecast,
  'bi-control-chart': SpecControl,
  'bi-horizon': SpecHorizon,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const biBTables: Record<string, ChartTable> = {
  'bi-forecast-band': rowsTable(() => forecastBandToRows(weeklyOrders, { model: ORDERS_MODEL, target: weeklyBudget })),
  'bi-control-chart': rowsTable(() => controlChartToRows(fulfilment.xmr, { mode: 'xmr' })),
  'bi-horizon': rowsTable(() => horizonChartToRows(storeVsPlan, storeDates)),
}
