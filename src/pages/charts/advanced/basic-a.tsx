import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import {
  BubbleChart,
  ComboChart,
  GroupedBar,
  HorizontalBar,
  LineChart,
  PieChart,
  ScatterPlot,
  StackedArea,
  StackedBar100,
  StepLine,
  bubbleChartToRows,
  comboChartToRows,
  groupedBarToRows,
  horizontalBarToRows,
  lineChartToRows,
  pieChartToRows,
  scatterPlotToRows,
  stackedAreaToRows,
  stackedBar100ToRows,
  stepLineToRows,
} from '@/components/charts/basic'
import type { ChartEntry, ChartTable } from '../meta'
import { basicMetaA } from './basic-a.meta'
import {
  TODAY,
  activeTeams,
  cloudSpend,
  fiscalYears,
  months18,
  ordersByChannel,
  payMethods,
  paymentsByMarket,
  planPrices,
  productFamilies,
  productLines,
  revenueAndMargin,
  revenueByRegion,
  storeFormats,
  stores,
  ticketsByArea,
  weeks,
} from './basic-a-data'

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

function SpecLine() {
  const [c, setC] = useState('linear')
  return (
    <Plate
      title="Weekly active teams by plan"
      subtitle="26 weeks to 16 Nov 2026 · Team overtook Starter in October; Enterprise telemetry was offline for three weeks in August"
      action={<Segmented size="xs" value={c} onChange={setC} items={[{ id: 'linear', label: 'Linear' }, { id: 'smooth', label: 'Smooth' }]} />}
    >
      <LineChart
        x={weeks}
        series={activeTeams}
        curve={c as 'linear' | 'smooth'}
        height={380}
        zero
        yLabel="Active teams"
        reference={{ value: 4000, to: 4600, label: 'FY26 goal for Team: 4,000 to 4,600', color: 'var(--blue)' }}
        ariaLabel="Weekly active teams by plan over 26 weeks"
      />
    </Plate>
  )
}

function SpecHorizontalBar() {
  const [s, setS] = useState('desc')
  return (
    <Plate
      title="Open support tickets by product area"
      subtitle="Q3 FY26 · the tick marks Q2, so a bar past its tick got worse"
      action={<Segmented size="xs" value={s} onChange={setS} items={[{ id: 'desc', label: 'Most first' }, { id: 'asc', label: 'Fewest first' }]} />}
    >
      <HorizontalBar data={ticketsByArea} sort={s as 'desc' | 'asc'} highlight="Single sign-on and SCIM provisioning" valueLabel="Q3 FY26" compareLabel="Q2 FY26" rank ariaLabel="Open support tickets by product area, Q3 against Q2" />
    </Plate>
  )
}

function SpecGroupedBar() {
  const [o, setO] = useState('vertical')
  return (
    <Plate
      title="Revenue by region"
      subtitle="Three fiscal years · Asia Pacific more than doubled"
      action={<Segmented size="xs" value={o} onChange={setO} items={[{ id: 'vertical', label: 'Columns' }, { id: 'horizontal', label: 'Rows' }]} />}
    >
      <GroupedBar data={revenueByRegion} series={fiscalYears} orientation={o as 'vertical' | 'horizontal'} unit="currency" height={372} ariaLabel="Revenue by region for fiscal years 2024 to 2026" />
    </Plate>
  )
}

function SpecStackedBar100() {
  const [l, setL] = useState('percent')
  return (
    <Plate
      title="How orders are paid, by market"
      subtitle="October 2026 · share of orders per payment method, with order counts"
      action={<Segmented size="xs" value={l} onChange={setL} items={[{ id: 'percent', label: 'Share' }, { id: 'value', label: 'Orders' }]} />}
    >
      <StackedBar100 data={paymentsByMarket} series={payMethods} segmentLabels={l as 'percent' | 'value'} totals totalLabel="Orders" ariaLabel="Payment method mix by market" />
    </Plate>
  )
}

function SpecStackedArea() {
  const [m, setM] = useState('absolute')
  return (
    <Plate
      title="Cloud spend by service"
      subtitle="May 2025 – Oct 2026 · AI inference went live in March 2026"
      action={<Segmented size="xs" value={m} onChange={setM} items={[{ id: 'absolute', label: 'Dollars' }, { id: 'percent', label: 'Share' }]} />}
    >
      <StackedArea x={months18} series={cloudSpend} mode={m as 'absolute' | 'percent'} unit="currency" height={372} dateFormat={{ month: 'short', year: 'numeric' }} ariaLabel="Monthly cloud spend by service over 18 months" />
    </Plate>
  )
}

function SpecCombo() {
  return (
    <Plate title="Revenue and gross margin" subtitle="FY26 by month · margin recovered after July’s hosting migration">
      <ComboChart data={revenueAndMargin} barLabel="Revenue" lineLabel="Gross margin" unit="currency" lineUnit="percent" barColor="var(--blue)" lineColor="var(--orange)" height={372} ariaLabel="Monthly revenue with gross margin, fiscal 2026" />
    </Plate>
  )
}

function SpecStepLine() {
  const [p, setP] = useState<'pro' | 'team'>('pro')
  return (
    <Plate
      title="List price per seat"
      subtitle="Monthly billing, USD · every change since launch in March 2021"
      action={<Segmented size="xs" value={p} onChange={(v) => setP(v as 'pro' | 'team')} items={[{ id: 'pro', label: 'Pro' }, { id: 'team', label: 'Team' }]} />}
    >
      <StepLine data={planPrices[p]} until={TODAY} unit="currency" zero yLabel="Price per seat" height={340} color={p === 'pro' ? 'var(--violet)' : 'var(--blue)'} ariaLabel={`List price of the ${p === 'pro' ? 'Pro' : 'Team'} plan since launch`} />
    </Plate>
  )
}

function SpecPie() {
  const [d, setD] = useState('pie')
  return (
    <Plate
      title="Orders by channel"
      subtitle="October 2026 · nine channels, the four smallest folded into Other"
      action={<Segmented size="xs" value={d} onChange={setD} items={[{ id: 'pie', label: 'Pie' }, { id: 'donut', label: 'Donut' }]} />}
    >
      <PieChart data={ordersByChannel} donut={d === 'donut'} totalLabel="Orders" height={340} ariaLabel="Share of orders by acquisition channel" />
    </Plate>
  )
}

function SpecScatter() {
  return (
    <Plate title="Store footfall against conversion" subtitle="99 stores, Q3 FY26 · dashed lines mark the chain medians">
      <ScatterPlot
        data={stores}
        groups={storeFormats}
        xLabel="Visitors per week"
        yLabel="Conversion rate"
        unit="percent"
        reference={{ x: 11_600, y: 0.221, xLabel: 'Median 11.6K', yLabel: 'Median 22.1%' }}
        quadrants={['Quiet, converting', 'Busy, converting', 'Quiet, browsing', 'Busy, browsing']}
        labelOutliers={5}
        height={400}
        ariaLabel="Conversion rate against weekly visitors for 99 stores"
      />
    </Plate>
  )
}

function SpecBubble() {
  return (
    <Plate title="Product lines: growth, margin and size" subtitle="FY26 · bubble area is revenue">
      <BubbleChart
        data={productLines}
        groups={productFamilies}
        xLabel="Revenue growth, year on year"
        yLabel="Gross margin"
        sizeLabel="Revenue"
        unit="percent"
        xUnit="percent"
        sizeUnit="currency"
        height={420}
        ariaLabel="Product lines by revenue growth, gross margin and revenue"
      />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas wiring: specimens and data tables by chart id               */
/* ------------------------------------------------------------------ */

export const basicRendersA: Record<string, () => ReactNode> = {
  'basic-line': SpecLine,
  'basic-stacked-area': SpecStackedArea,
  'basic-step-line': SpecStepLine,
  'basic-combo': SpecCombo,
  'basic-grouped-bar': SpecGroupedBar,
  'basic-horizontal-bar': SpecHorizontalBar,
  'basic-stacked-bar-100': SpecStackedBar100,
  'basic-pie': SpecPie,
  'basic-scatter': SpecScatter,
  'basic-bubble': SpecBubble,
}

/** Columns straight from the keys of flat rows; every column after the first is right-aligned. */
const table = (rows: Record<string, unknown>[]) => ({ columns: Object.keys(rows[0] ?? {}).map((key, i) => ({ key, label: key, align: i === 0 ? ('left' as const) : ('right' as const) })), rows })

export const basicTablesA: Record<string, ChartTable> = {
  'basic-line': () => table(lineChartToRows(weeks, activeTeams)),
  'basic-stacked-area': () => table(stackedAreaToRows(months18, cloudSpend)),
  'basic-step-line': () => table(stepLineToRows(planPrices.pro)),
  'basic-combo': () => table(comboChartToRows(revenueAndMargin, 'Revenue', 'Gross margin')),
  'basic-grouped-bar': () => table(groupedBarToRows(revenueByRegion, fiscalYears)),
  'basic-horizontal-bar': () => table(horizontalBarToRows(ticketsByArea, 'Q2 FY26')),
  'basic-stacked-bar-100': () => table(stackedBar100ToRows(paymentsByMarket, payMethods, 'Orders')),
  'basic-pie': () => table(pieChartToRows(ordersByChannel)),
  'basic-scatter': () => table(scatterPlotToRows(stores, 'Visitors per week', 'Conversion rate', storeFormats)),
  'basic-bubble': () => table(bubbleChartToRows(productLines, 'Revenue growth', 'Gross margin', 'Revenue', productFamilies)),
}

/** Atlas entries for basic charts, set A (src/components/charts/basic). */
export const basicChartsA: ChartEntry[] = basicMetaA.map((m) => ({ ...m, render: basicRendersA[m.id], table: basicTablesA[m.id] }))
