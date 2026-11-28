import { useState, type ReactNode } from 'react'
import { CircleDollarSign, Flag, Megaphone, Rocket, Timer, TriangleAlert, UserMinus, Users } from 'lucide-react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { formatter } from '@/components/charts/basic/core'
import {
  BoxPlot,
  DataTable,
  DivergingBar,
  FunnelChart,
  KpiCard,
  LinearMeter,
  Lollipop,
  RangeBar,
  Timeline,
  Waterfall,
  boxPlotToRows,
  dataTableToRows,
  divergingBarToRows,
  funnelChartToRows,
  kpiCardToRows,
  lollipopToRows,
  linearMeterToRows,
  rangeBarToRows,
  timelineToRows,
  waterfallToRows,
  type DataTableColumnDef,
  type TimelineCategory,
} from '@/components/charts/basic/set-b'
import type { ChartEntry, ChartTable } from '../meta'
import { basicMetaB } from './basic-b.meta'
import {
  churnMonthly,
  latencyByRegion,
  launchEvents,
  likert,
  manyRegions,
  monthLabels,
  profitBridge,
  regions,
  resolutionByQueue,
  responseWeekly,
  revenueDaily,
  revenueDays,
  salaryBands,
  SLA_HOURS,
  SLO_MS,
  subscribersWeekly,
  survey,
  surveyNet,
  TODAY,
  trialFunnel,
  weekLabels,
  type RegionRow,
} from './basic-b-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

const en = formatter('en-US', 'USD')
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 })

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecLollipop() {
  const [m, setM] = useState('rank')
  const hours = (v: number) => `${en.number(v, 1)} h`
  return (
    <Plate
      title="Median time to resolution by queue"
      subtitle="Support, October 2026 · 9,418 tickets"
      action={<Segmented size="xs" value={m} onChange={setM} items={[{ id: 'rank', label: 'Ranked' }, { id: 'sla', label: 'vs SLA' }, { id: 'cols', label: 'Columns' }]} />}
    >
      <Lollipop
        data={resolutionByQueue}
        orientation={m === 'cols' ? 'vertical' : 'horizontal'}
        baseline={m === 'sla' ? SLA_HOURS : 0}
        baselineLabel={m === 'sla' ? 'SLA 8 h' : undefined}
        color={m === 'sla' ? 'var(--red)' : 'var(--accent)'}
        belowColor={m === 'sla' ? 'var(--green)' : undefined}
        highlight={m === 'sla' ? undefined : 'Billing disputes'}
        rank={m === 'rank'}
        height={m === 'cols' ? 388 : undefined}
        rowHeight={30}
        valueLabel="Median resolution"
        format={hours}
        ariaLabel="Median time to resolution by support queue, in hours"
      />
    </Plate>
  )
}

function SpecDiverging() {
  const [m, setM] = useState('likert')
  return (
    <Plate
      title="Engagement survey, H2 2026"
      subtitle="1,284 responses · share of answers per statement, sorted by agreement"
      action={<Segmented size="xs" value={m} onChange={setM} items={[{ id: 'likert', label: 'All answers' }, { id: 'net', label: 'Net agreement' }]} />}
    >
      {m === 'likert' ? (
        <DivergingBar rows={survey} categories={likert} sort="positive" sideLabels={['Disagree', 'Agree']} netLabel="Net agreement" rowHeight={40} ariaLabel="Engagement survey answers by statement" />
      ) : (
        <DivergingBar
          rows={surveyNet}
          sort="net"
          rowHeight={40}
          sideLabels={['More disagree', 'More agree']}
          format={(v) => `${en.number(v)} pts`}
          ariaLabel="Net agreement by statement, in points"
        />
      )}
    </Plate>
  )
}

function SpecBoxPlot() {
  const [o, setO] = useState('vertical')
  return (
    <Plate
      title="Checkout API latency by region"
      subtitle="1,881 sampled requests, 24 Nov 2026 · whiskers reach 1.5 × IQR, dots are outliers"
      action={<Segmented size="xs" value={o} onChange={setO} items={[{ id: 'vertical', label: 'Columns' }, { id: 'horizontal', label: 'Rows' }]} />}
    >
      <BoxPlot
        groups={latencyByRegion}
        orientation={o as 'vertical' | 'horizontal'}
        height={o === 'vertical' ? 388 : undefined}
        rowHeight={56}
        reference={SLO_MS}
        referenceLabel="SLO 500 ms"
        unit="ms"
        ariaLabel="Checkout API latency by region, in milliseconds"
      />
    </Plate>
  )
}

function SpecFunnel() {
  const [c, setC] = useState('on')
  return (
    <Plate
      title="Pricing page to paid, October 2026"
      subtitle="Self-serve · 2.9% of visitors became customers"
      action={<Segmented size="xs" value={c} onChange={setC} items={[{ id: 'on', label: 'vs September' }, { id: 'off', label: 'October only' }]} />}
    >
      <FunnelChart stages={trialFunnel} comparison={c === 'on'} currentLabel="October" previousLabel="September" height={c === 'on' ? 350 : 376} ariaLabel="Self-serve funnel from pricing page to paid, October 2026" />
    </Plate>
  )
}

function SpecWaterfall() {
  const [b, setB] = useState('auto')
  return (
    <Plate
      title="Operating profit, budget to actual"
      subtitle="Q3 FY26 · what moved EBIT against plan"
      action={<Segmented size="xs" value={b} onChange={setB} items={[{ id: 'auto', label: 'Zoomed' }, { id: 'zero', label: 'From zero' }]} />}
    >
      <Waterfall steps={profitBridge} baseline={b as 'auto' | 'zero'} currency="USD" height={376} runningLabel="EBIT" ariaLabel="Operating profit bridge from budget to actual, Q3 FY26" />
    </Plate>
  )
}

function SpecRangeBar() {
  const [l, setL] = useState('usd')
  const eur = l === 'eur'
  const rows = eur ? salaryBands.map((r) => ({ ...r, min: Math.round((r.min * 0.92) / 500) * 500, max: Math.round((r.max * 0.92) / 500) * 500, mid: Math.round((r.mid! * 0.92) / 500) * 500, marker: Math.round((r.marker! * 0.92) / 500) * 500, benchmark: [Math.round((r.benchmark![0] * 0.92) / 500) * 500, Math.round((r.benchmark![1] * 0.92) / 500) * 500] as [number, number] })) : salaryBands
  return (
    <Plate
      title="Engineering salary bands, 2026"
      subtitle="Base pay by level · band, midpoint, median actual pay and the market’s middle half"
      action={<Segmented size="xs" value={l} onChange={setL} items={[{ id: 'usd', label: 'USD · en-US' }, { id: 'eur', label: 'EUR · de-DE' }]} />}
    >
      <RangeBar
        rows={rows}
        locale={eur ? 'de-DE' : 'en-US'}
        currency={eur ? 'EUR' : 'USD'}
        rowHeight={40}
        labels={{ range: 'Pay band', mid: 'Midpoint', marker: 'Median actual pay', benchmark: 'Market P25–P75' }}
        ariaLabel="Engineering salary bands by level"
      />
    </Plate>
  )
}

function SpecMeter() {
  const [s, setS] = useState('track')
  const seg = s === 'blocks' ? 24 : undefined
  const pct = (v: number) => en.percent(v / 100)
  return (
    <Plate
      title="Q4 sales targets"
      subtitle="Quarter to date, day 59 of 92 · pin is the target, ring is the same day last quarter"
      action={<Segmented size="xs" value={s} onChange={setS} items={[{ id: 'track', label: 'Track' }, { id: 'blocks', label: 'Blocks' }]} />}
    >
      <div className="flex flex-col gap-[22px]">
        <LinearMeter label="New ARR" sublabel="Commercial + enterprise" value={1_840_000} target={2_400_000} previous={1_520_000} max={2_800_000} zones={[{ to: 1_200_000, label: 'Behind pace' }, { to: 1_900_000, label: 'Within reach of target' }, { to: 2_800_000, label: 'On pace' }]} segments={seg} currency="USD" showScale />
        <LinearMeter label="Pipeline coverage" sublabel="Open pipeline ÷ remaining quota" value={3.4} target={3} previous={2.8} max={5} zones={[{ to: 2, label: 'Thin pipeline' }, { to: 3, label: 'Below 3× cover' }, { to: 5, label: 'Healthy cover' }]} segments={seg} format={(v) => `${en.number(v, 1)}×`} showScale />
        <LinearMeter label="Win rate" sublabel="Closed-won ÷ closed" value={27} target={30} previous={24} max={40} zones={[{ to: 20, label: 'Well under target' }, { to: 28, label: 'Close to target' }, { to: 40, label: 'At or above target' }]} segments={seg} format={pct} showScale />
        <LinearMeter label="Net revenue retention" sublabel="Trailing 12 months" value={108} target={110} previous={105} min={80} max={130} zones={[{ to: 100, label: 'Shrinking base' }, { to: 108, label: 'Modest expansion' }, { to: 130, label: 'Strong expansion' }]} segments={seg} format={pct} showScale />
        <LinearMeter label="Sales cycle" sublabel="Median days to close · lower is better" value={41} target={38} previous={46} max={60} invert zones={[{ to: 38, label: 'Faster than target' }, { to: 45, label: 'Slightly slow' }, { to: 60, label: 'Too slow' }]} segments={seg} format={(v) => `${en.number(v)} d`} showScale />
      </div>
    </Plate>
  )
}

function SpecKpi() {
  const [v, setV] = useState('mixed')
  const compact = v === 'compact'
  const d = (iso: string) => en.date(iso, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const mo = (iso: string) => en.date(iso, { month: 'short', year: 'numeric', timeZone: 'UTC' })
  return (
    <Plate
      title="Subscription business, November 2026"
      subtitle="Month to date against October · scrub a trend to read any point"
      action={<Segmented size="xs" value={v} onChange={setV} items={[{ id: 'mixed', label: 'Standard' }, { id: 'compact', label: 'Compact' }]} />}
    >
      <div className="grid grid-cols-1 gap-4 @xl/app:grid-cols-2 @5xl/app:grid-cols-4">
        <KpiCard
          label="Net revenue"
          icon={<CircleDollarSign size={14} />}
          value={1_284_300}
          previous={1_187_000}
          comparison="vs October"
          series={revenueDaily}
          seriesLabels={revenueDays.map(d)}
          variant={compact ? 'compact' : 'spark'}
          currency="USD"
          format={(x) => usd2.format(x)}
          seriesFormat={(x) => en.currency(x)}
        />
        <KpiCard
          label="New subscribers"
          icon={<Users size={14} />}
          value={subscribersWeekly[11]}
          previous={subscribersWeekly[10]}
          comparison="vs last week"
          series={subscribersWeekly}
          seriesLabels={weekLabels.map((w) => `Week of ${d(w)}`)}
          variant={compact ? 'compact' : 'bars'}
          color="var(--violet)"
          format={(x) => en.number(x)}
        />
        <KpiCard
          label="Logo churn"
          icon={<UserMinus size={14} />}
          value={2.4}
          previous={2.7}
          invert
          comparison="vs October"
          deltaFormat={(c) => `${c > 0 ? '+' : '−'}${en.number(Math.abs(c), 1)} pts`}
          series={churnMonthly}
          seriesLabels={monthLabels.map(mo)}
          target={2}
          variant={compact ? 'compact' : 'spark'}
          color="var(--orange)"
          format={(x) => `${en.number(x, 1)}%`}
        />
        <KpiCard
          label="New ARR, Q4"
          icon={<Timer size={14} />}
          value={1_840_000}
          previous={1_520_000}
          comparison={compact ? 'vs Q3' : 'vs same day in Q3'}
          target={2_400_000}
          targetLabel="quota"
          series={responseWeekly.map((_, i) => 980_000 + i * 78_000 + (i % 3) * 14_000)}
          seriesLabels={weekLabels.map((w) => `Week of ${d(w)}`)}
          variant={compact ? 'compact' : 'progress'}
          color="var(--teal)"
          format={(x) => usd2.format(x)}
        />
      </div>
    </Plate>
  )
}

const usdK = (v: number) => en.currencyCompact(v)
const regionColumns: DataTableColumnDef<RegionRow>[] = [
  { key: 'region', header: 'Region', type: 'text', value: (r) => r.region, sub: (r) => r.lead, total: 'All regions' },
  { key: 'status', header: 'Status', type: 'badge', value: (r) => r.status, tones: { 'On track': 'green', 'At risk': 'amber', Behind: 'red' }, width: 104 },
  { key: 'revenue', header: 'Revenue, QTD', type: 'bar', value: (r) => r.revenue, format: usdK, total: 'sum' },
  { key: 'vsPlan', header: 'vs plan', type: 'delta', value: (r) => r.vsPlan, width: 92, total: 'avg' },
  { key: 'trend', header: '12-week trend', type: 'sparkline', value: (r) => r.trend, sortBy: 'change', width: 124, total: 'sum' },
  { key: 'winRate', header: 'Win rate', type: 'heat', value: (r) => r.winRate, format: (v) => en.percent(v), domain: [0.15, 0.38], width: 92, total: 'avg' },
  { key: 'quota', header: 'Quota attainment', type: 'progress', value: (r) => r.quota, total: 'avg' },
  { key: 'deals', header: 'Deals', type: 'number', value: (r) => r.deals, width: 76, total: 'sum' },
]

function SpecTable() {
  const [m, setM] = useState('regions')
  const many = m === 'accounts'
  return (
    <Plate
      title="Sales by region, Q4 to date"
      subtitle={many ? '2,400 accounts · the body is windowed, so only the visible rows are in the page' : '10 regions · click or press Enter on a header to sort'}
      action={<Segmented size="xs" value={m} onChange={setM} items={[{ id: 'regions', label: '10 regions' }, { id: 'accounts', label: '2,400 accounts' }]} />}
    >
      <DataTable
        key={m}
        rows={many ? manyRegions : regions}
        columns={regionColumns}
        rowKey={(r) => r.region}
        defaultSort={{ key: 'revenue', dir: 'desc' }}
        totals
        maxHeight={many ? 520 : undefined}
        density={many ? 'compact' : 'comfortable'}
        ariaLabel="Sales by region, quarter to date"
      />
    </Plate>
  )
}

const launchCategories: TimelineCategory[] = [
  { id: 'milestone', label: 'Milestones', color: 'var(--blue)', icon: <Flag size={11} strokeWidth={2.4} /> },
  { id: 'release', label: 'Releases', color: 'var(--green)', icon: <Rocket size={11} strokeWidth={2.4} /> },
  { id: 'incident', label: 'Incidents', color: 'var(--red)', icon: <TriangleAlert size={11} strokeWidth={2.4} /> },
  { id: 'marketing', label: 'Marketing', color: 'var(--violet)', icon: <Megaphone size={11} strokeWidth={2.4} /> },
  { id: 'phase', label: 'Phases', color: 'var(--teal)' },
]

function SpecTimeline() {
  const [m, setM] = useState('fit')
  return (
    <Plate
      title="Atlas 3.0 launch programme"
      subtitle="July 2026 – January 2027 · milestones, releases, incidents and campaign periods"
      action={<Segmented size="xs" value={m} onChange={setM} items={[{ id: 'fit', label: 'Fit' }, { id: 'scroll', label: 'Scroll' }]} />}
    >
      <Timeline key={m} events={launchEvents} categories={launchCategories} today={TODAY} mode={m as 'fit' | 'scroll'} pxPerDay={11} height={300} ariaLabel="Atlas 3.0 launch programme timeline" />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas wiring                                                      */
/* ------------------------------------------------------------------ */

/** Specimen component per chart id. */
export const basicRendersB: Record<string, () => ReactNode> = {
  'basic-kpi-card': SpecKpi,
  'basic-lollipop': SpecLollipop,
  'basic-range-bar': SpecRangeBar,
  'basic-diverging-bar': SpecDiverging,
  'basic-data-table': SpecTable,
  'basic-box-plot': SpecBoxPlot,
  'basic-funnel': SpecFunnel,
  'basic-waterfall': SpecWaterfall,
  'basic-linear-meter': SpecMeter,
  'basic-timeline': SpecTimeline,
}

const num = { align: 'right' as const }

/** The data behind each specimen, for the atlas data table and CSV download. */
export const basicTablesB: Record<string, ChartTable> = {
  'basic-kpi-card': () => ({
    columns: [{ key: 'label', label: 'KPI' }, { key: 'value', label: 'Value', ...num }, { key: 'previous', label: 'Previous', ...num }, { key: 'change', label: 'Change', ...num, format: (v) => (v == null ? '' : en.percent(v as number, 1)) }, { key: 'target', label: 'Target', ...num }],
    rows: kpiCardToRows([
      { label: 'Net revenue', value: 1_284_300, previous: 1_187_000 },
      { label: 'New subscribers, week', value: 1_840, previous: 1_690 },
      { label: 'Logo churn, %', value: 2.4, previous: 2.7, target: 2 },
      { label: 'New ARR, Q4', value: 1_840_000, previous: 1_520_000, target: 2_400_000 },
    ]),
  }),
  'basic-lollipop': () => ({ columns: [{ key: 'label', label: 'Queue' }, { key: 'value', label: 'Median resolution, h', ...num }, { key: 'vsBaseline', label: 'vs SLA, h', ...num, format: (v) => en.delta(v as number) }], rows: lollipopToRows(resolutionByQueue, SLA_HOURS) }),
  'basic-range-bar': () => ({
    columns: [{ key: 'label', label: 'Level' }, { key: 'min', label: 'Band min', ...num }, { key: 'mid', label: 'Midpoint', ...num }, { key: 'max', label: 'Band max', ...num }, { key: 'marker', label: 'Median actual pay', ...num }, { key: 'benchmarkFrom', label: 'Market P25', ...num }, { key: 'benchmarkTo', label: 'Market P75', ...num }],
    rows: rangeBarToRows(salaryBands),
  }),
  'basic-diverging-bar': () => ({ columns: [{ key: 'label', label: 'Statement' }, ...likert.map((c) => ({ key: c.id, label: c.label, ...num }))], rows: divergingBarToRows(survey, likert) }),
  'basic-data-table': () => ({
    columns: [{ key: 'region', label: 'Region' }, { key: 'status', label: 'Status', align: 'left' }, { key: 'revenue', label: 'Revenue, QTD', ...num }, { key: 'vsPlan', label: 'vs plan', ...num }, { key: 'trend', label: '12-week trend', align: 'left' }, { key: 'winRate', label: 'Win rate', ...num }, { key: 'quota', label: 'Quota attainment', ...num }, { key: 'deals', label: 'Deals', ...num }],
    rows: dataTableToRows(regions, regionColumns),
  }),
  'basic-box-plot': () => ({
    columns: [{ key: 'group', label: 'Region' }, { key: 'n', label: 'n', ...num }, { key: 'whiskerLow', label: 'Lower whisker', ...num }, { key: 'q1', label: 'Q1', ...num }, { key: 'median', label: 'Median', ...num }, { key: 'mean', label: 'Mean', ...num, format: (v) => en.number(v as number, 1) }, { key: 'q3', label: 'Q3', ...num }, { key: 'whiskerHigh', label: 'Upper whisker', ...num }, { key: 'outliers', label: 'Outliers', ...num }],
    rows: boxPlotToRows(latencyByRegion),
  }),
  'basic-funnel': () => ({
    columns: [{ key: 'stage', label: 'Stage' }, { key: 'value', label: 'October', ...num }, { key: 'previous', label: 'September', ...num }, { key: 'conversionFromPrevious', label: 'Step conversion', ...num, format: (v) => (v == null ? '' : en.percent(v as number, 1)) }, { key: 'overall', label: 'Share of top', ...num, format: (v) => (v == null ? '' : en.percent(v as number, 1)) }, { key: 'dropped', label: 'Lost', ...num }],
    rows: funnelChartToRows(trialFunnel),
  }),
  'basic-waterfall': () => ({ columns: [{ key: 'label', label: 'Step' }, { key: 'type', label: 'Type', align: 'left' }, { key: 'delta', label: 'Change', ...num }, { key: 'running', label: 'Running EBIT', ...num }], rows: waterfallToRows(profitBridge) as unknown as Record<string, unknown>[] }),
  'basic-linear-meter': () => ({
    columns: [{ key: 'label', label: 'Measure' }, { key: 'value', label: 'Value', ...num }, { key: 'target', label: 'Target', ...num }, { key: 'progress', label: 'Share of target', ...num, format: (v) => (v == null ? '' : en.percent(v as number)) }, { key: 'previous', label: 'Last quarter', ...num }],
    rows: linearMeterToRows([
      { label: 'New ARR', value: 1_840_000, target: 2_400_000, previous: 1_520_000 },
      { label: 'Pipeline coverage', value: 3.4, target: 3, previous: 2.8 },
      { label: 'Win rate, %', value: 27, target: 30, previous: 24 },
      { label: 'Net revenue retention, %', value: 108, target: 110, previous: 105 },
      { label: 'Sales cycle, days', value: 41, target: 38, previous: 46 },
    ]),
  }),
  'basic-timeline': () => ({ columns: [{ key: 'event', label: 'Event' }, { key: 'start', label: 'Start', align: 'left' }, { key: 'end', label: 'End', align: 'left' }, { key: 'category', label: 'Category', align: 'left' }, { key: 'description', label: 'Description', align: 'left' }], rows: timelineToRows(launchEvents, launchCategories) }),
}

/** Atlas entries for basic charts, set B (src/components/charts/basic). */
export const basicChartsB: ChartEntry[] = basicMetaB.map((m) => ({ ...m, render: basicRendersB[m.id], table: basicTablesB[m.id] }))
