import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import {
  BulletChart,
  BumpChart,
  CalendarHeatmap,
  DumbbellChart,
  Marimekko,
  ParetoChart,
  SlopeChart,
  bulletChartToRows,
  bumpChartToRows,
  calendarHeatmapToRows,
  dumbbellChartToRows,
  marimekkoToRows,
  paretoChartToRows,
  slopeChartToRows,
} from '@/components/charts/bi'
import { fmt } from '@/lib/format'
import type { ChartEntry, ChartTable } from '../meta'
import { rowsTable } from './table'
import { biMeta } from './bi.meta'
import {
  appRanks,
  checkoutFailures,
  dailyOrders,
  marginByLine,
  marketByRegion,
  nrrBySegment,
  quarters,
  scorecard,
  TODAY,
  vendors,
} from './bi-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

const pts = (v: number) => `${v.toFixed(1)} pts`

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecBullet() {
  const [o, setO] = useState('horizontal')
  return (
    <Plate
      title="Q3 FY26 executive scorecard"
      subtitle="Six board KPIs against plan, with last quarter marked · 64 days into the quarter"
      action={<Segmented size="xs" value={o} onChange={setO} items={[{ id: 'horizontal', label: 'Rows' }, { id: 'vertical', label: 'Columns' }]} />}
    >
      <BulletChart data={scorecard} orientation={o as 'horizontal' | 'vertical'} height={o === 'horizontal' ? 396 : 420} priorLabel="Q2 FY26" />
    </Plate>
  )
}

function SpecMarimekko() {
  return (
    <Plate title="Cloud analytics market, 2026" subtitle="Vendor share by region · column width is regional spend, $42.0B total">
      <Marimekko columns={marketByRegion} series={vendors} height={404} format={(v) => '$' + fmt.short(v)} focus="northwind" columnNoun="Region" />
    </Plate>
  )
}

function SpecSlope() {
  const [h, setH] = useState('both')
  return (
    <Plate
      title="Gross margin by product line"
      subtitle="FY2025 → FY2026 · % of line revenue"
      action={<Segmented size="xs" value={h} onChange={setH} items={[{ id: 'both', label: 'All' }, { id: 'risers', label: 'Risers' }, { id: 'fallers', label: 'Fallers' }]} />}
    >
      <SlopeChart
        data={marginByLine}
        labels={['FY2025', 'FY2026']}
        height={500}
        format={(v) => `${v.toFixed(1)}%`}
        deltaFormat={pts}
        threshold={0.5}
        highlight={h as 'both' | 'risers' | 'fallers'}
      />
    </Plate>
  )
}

function SpecBump() {
  const [e, setE] = useState('leaders')
  const emphasis = e === 'leaders' ? ['tasklane', 'notewell', 'ledgerly'] : ['tasklane', 'pinboard', 'ledgerly', 'cadence']
  return (
    <Plate
      title="Productivity apps by weekly active users"
      subtitle="Category rank among the top 10, Q1 '25 – Q4 '26 · Tasklane climbed from #8 to #2 in five quarters"
      action={<Segmented size="xs" value={e} onChange={setE} items={[{ id: 'leaders', label: 'Leaders' }, { id: 'movers', label: 'Biggest movers' }]} />}
    >
      <BumpChart
        series={appRanks}
        periods={quarters}
        emphasis={emphasis}
        height={430}
        valueLabel="Weekly actives"
        valueFormat={(v) => fmt.short(v)}
      />
    </Plate>
  )
}

function SpecCalendar() {
  const [y, setY] = useState('both')
  return (
    <Plate
      title="Orders shipped per day"
      subtitle="All warehouses · Black Friday peaks, the 17 Mar outage and August’s carrier strike stand out"
      action={<Segmented size="xs" value={y} onChange={setY} items={[{ id: 'both', label: '2025 – 26' }, { id: '2026', label: '2026' }]} />}
    >
      <CalendarHeatmap data={dailyOrders} years={y === 'both' ? [2026, 2025] : [2026]} today={TODAY} unit="orders" />
    </Plate>
  )
}

function SpecPareto() {
  const [t, setT] = useState('80')
  return (
    <Plate
      title="Checkout failures by root cause"
      subtitle="October 2026 · 4,812 failed checkouts across web and app"
      action={<Segmented size="xs" value={t} onChange={setT} items={[{ id: '70', label: '70%' }, { id: '80', label: '80%' }, { id: '90', label: '90%' }]} />}
    >
      <ParetoChart data={checkoutFailures} threshold={+t / 100} height={404} unit="failures" />
    </Plate>
  )
}

function SpecDumbbell() {
  const [s, setS] = useState('gap')
  return (
    <Plate
      title="Net revenue retention, 2025 → 2026"
      subtitle="By segment and region · trailing 12 months"
      action={<Segmented size="xs" value={s} onChange={setS} items={[{ id: 'gap', label: 'By change' }, { id: 'b', label: 'By 2026' }]} />}
    >
      <DumbbellChart
        data={nrrBySegment}
        labels={['2025', '2026']}
        sort={s as 'gap' | 'b'}
        format={(v) => `${v}%`}
        deltaFormat={(v) => `${+v.toFixed(1)} pts`}
        reference={100}
        referenceLabel="100% · no net expansion"
      />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas entries for the bi collection (src/components/charts/bi). */
/** Atlas id → specimen. Metadata is in ./bi.meta.ts. */
export const biRenders: Record<string, () => ReactNode> = {
  'bi-bullet': SpecBullet,
  'bi-bump': SpecBump,
  'bi-calendar': SpecCalendar,
  'bi-slope': SpecSlope,
  'bi-dumbbell': SpecDumbbell,
  'bi-marimekko': SpecMarimekko,
  'bi-pareto': SpecPareto,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const biTables: Record<string, ChartTable> = {
  'bi-bullet': rowsTable(() => bulletChartToRows(scorecard)),
  'bi-bump': rowsTable(() => bumpChartToRows(appRanks, quarters)),
  'bi-calendar': rowsTable(() => calendarHeatmapToRows(dailyOrders)),
  'bi-slope': rowsTable(() => slopeChartToRows(marginByLine)),
  'bi-dumbbell': rowsTable(() => dumbbellChartToRows(nrrBySegment)),
  'bi-marimekko': rowsTable(() => marimekkoToRows(marketByRegion, vendors)),
  'bi-pareto': rowsTable(() => paretoChartToRows(checkoutFailures)),
}

/** Full entries (metadata + render), for code that wants the whole catalog. */
export const biCharts: ChartEntry[] = biMeta.map((m) => ({ ...m, render: biRenders[m.id], table: biTables[m.id] }))
