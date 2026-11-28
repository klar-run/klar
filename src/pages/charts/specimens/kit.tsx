import type { ReactNode } from 'react'
import { Avatar, Legend, Metric } from '@/components/ui'
import { BarChart, HatchColumns, PillMeter, SegmentMeter, StackBar, Up, barChartToRows, stackBarToRows } from '@/components/charts/bars'
import { AreaChart, Pulse, Sparkline, sparklineToRows } from '@/components/charts/lines'
import { Donut, Gauge, Radar, RadialBars, Ring, donutToRows, gaugeToRows, radarToRows, radialBarsToRows } from '@/components/charts/radial'
import { DotColumns, DotMatrix, Heatmap, StatusStrip, TickBars, Waffle, dotColumnsToRows, dotMatrixToRows, heatmapToRows, tickBarsToRows, waffleToRows } from '@/components/charts/matrix'
import { fmt, series } from '@/lib/format'
import { cn } from '@/lib/cn'
import { enps } from '@/dashboards/atrium/data'
import { refractive, rhythm, days as lumenDays, hours as lumenHours, leadAxes, leadPct } from '@/dashboards/lumen/data'
import { carriers, containerMix, containerTotal } from '@/dashboards/meridian/data'
import { plans, planColor, END_MRR } from '@/dashboards/recur/data'
import { budget, budgetRemaining, internalServices, p99Spark, rpsSpark, uptimeDays } from '@/dashboards/sentinel/data'
import { categories } from '@/dashboards/hearth/data'
import { channelTotals, dailyRevenue, days as haloDays, dayLabel as haloDay } from '@/dashboards/halo/data'
import { Fill, Frame, Key, Keys, MONO } from './shared'
import type { ChartTable } from '../meta'
import { rowsTable } from '../advanced/table'

const Who = ({ name }: { name: string }) => (
  <>
    <Avatar name={name} size={22} single />
    <span>{name.split(' ')[0]}</span>
  </>
)

export function KitHatchColumns() {
  return (
    <Frame>
      <HatchColumns
        height={250}
        target={70}
        targetLabel="Target 70%"
        data={[
          { label: <Who name="Maya Chen" />, value: 19, color: 'var(--green)' },
          { label: <Who name="Jon Ortega" />, value: 65, color: 'var(--amber)' },
          { label: <Who name="Priya Raman" />, value: 87, color: 'var(--blue)', callout: <Up>12%</Up> },
          { label: <Who name="Alex Kim" />, value: 34, color: 'var(--surface-4)', textColor: 'var(--fg)' },
        ]}
      />
    </Frame>
  )
}

export function KitSegmentMeter() {
  return (
    <Frame center>
      <Metric value="240h" label="Team capacity" />
      <SegmentMeter
        className="mt-7"
        height={150}
        segments={[
          { label: 'Logged', value: 120, color: 'var(--blue)', detail: '120h' },
          { label: 'Planned', value: 72, color: 'var(--orange)', detail: '72h' },
          { label: 'Free', value: 48, color: 'hatch', detail: '48h' },
        ]}
      />
      <Legend
        className="mt-6"
        items={[
          { label: 'Logged', color: 'var(--blue)' },
          { label: 'Planned', color: 'var(--orange)' },
          { label: 'Free', color: 'var(--fg-4)' },
        ]}
      />
    </Frame>
  )
}

const burn = [86, 84, 84, 79, 74, 74, 76, 70, 63, 58, 51, 47, 46, 39].map((v, i) => ({
  x: `D${i + 1}`,
  remaining: v,
  ideal: Math.max(0, 86 - (86 / 13) * i),
}))

export function KitAreaChart() {
  return (
    <Frame>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <Metric size="md" value="39" label="pts left" />
        <div className="text-[13px] text-fg-3">
          <span className="font-medium text-green">4 pts ahead</span> of ideal pace
        </div>
        <Legend
          className="ml-auto"
          items={[
            { label: 'Remaining', color: 'var(--blue)' },
            { label: 'Ideal', color: 'var(--fg-4)' },
          ]}
        />
      </div>
      <AreaChart
        className="mt-4"
        height={220}
        data={burn}
        xLabelEvery={2}
        markers={[{ index: 6, label: '+6 scope', color: 'var(--orange)' }]}
        series={[
          { key: 'ideal', label: 'Ideal', color: 'var(--fg-4)', dashed: true, width: 1.5 },
          { key: 'remaining', label: 'Remaining', color: 'var(--blue)', area: true, width: 2.25 },
        ]}
      />
    </Frame>
  )
}

export function KitStackBar() {
  const rows = [
    { label: 'Promoters', value: enps.promoters, color: 'var(--green)' },
    { label: 'Passives', value: enps.passives, color: 'var(--surface-4)' },
    { label: 'Detractors', value: enps.detractors, color: 'var(--red)' },
  ]
  return (
    <Frame center>
      <div className="flex items-baseline justify-between">
        <Metric size="md" value="+42" label="eNPS" />
        <span className="num text-[12.5px] text-fg-3">{enps.responses} responses</span>
      </div>
      <StackBar className="mt-6" height={12} segments={rows} />
      <div className="mt-4 grid grid-cols-3 gap-3">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="flex items-center gap-1.5 text-[12px] text-fg-3">
              <span className="size-2 rounded-full" style={{ background: r.color === 'var(--surface-4)' ? 'var(--fg-4)' : r.color }} />
              {r.label}
            </div>
            <div className="num mt-1 text-[17px] font-semibold">{r.value}%</div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-[12px] text-fg-3">
        <span>Last five surveys</span>
        <span className="num flex items-center gap-1.5">
          {enps.history.map((v, i) => (
            <span key={i} className={cn('rounded-md px-1.5 py-0.5', i === enps.history.length - 1 ? 'bg-green/12 font-semibold text-green' : 'bg-surface-3 text-fg-2')}>
              +{v}
            </span>
          ))}
        </span>
      </div>
    </Frame>
  )
}

const pillColors = ['#f59a52', '#e7c33f', 'var(--lime)', 'var(--green)']

export function KitPillMeter() {
  return (
    <Frame center>
      {refractive.map((r) => (
        <div key={r.name} className="flex h-[42px] items-center gap-3 border-b border-border text-[13.5px] last:border-b-0">
          <span className="min-w-0 flex-1 truncate text-fg-2">{r.name}</span>
          <PillMeter value={r.pct / 100} colors={pillColors} />
          <span className="num w-9 text-right font-medium">{r.pct}%</span>
        </div>
      ))}
    </Frame>
  )
}

export function KitBarChart() {
  const data = channelTotals.map((c) => ({ x: c.short, spend: c.spend, revenue: c.revenue - c.spend }))
  return (
    <Frame>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[13px] text-fg-3">Revenue on top of spend, by channel</div>
          <div className="num mt-1 text-[28px] leading-none font-medium tracking-[-0.04em]">$742.9K</div>
        </div>
        <Legend
          items={[
            { label: 'Spend', color: 'color-mix(in oklab, var(--accent) 45%, var(--surface-4))' },
            { label: 'Return', color: 'var(--accent)' },
          ]}
        />
      </div>
      <BarChart
        className="mt-5"
        height={230}
        data={data}
        highlightIndex={0}
        formatY={(v) => `$${Math.round(v)}K`}
        formatTooltip={(v) => `$${v.toFixed(1)}K`}
        series={[
          { key: 'spend', label: 'Spend', color: 'color-mix(in oklab, var(--accent) 45%, var(--surface-4))' },
          { key: 'revenue', label: 'Return', color: 'var(--accent)' },
        ]}
      />
    </Frame>
  )
}

export function KitSparkline() {
  const rows = [
    { label: 'Requests / s', value: '18.4K', values: rpsSpark, color: 'var(--accent)' },
    { label: 'p99 latency', value: '412 ms', values: p99Spark, color: 'var(--amber)' },
  ]
  return (
    <Frame center className="gap-6">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-fg-2">{r.label}</span>
            <span className="num text-[15px] font-semibold">{r.value}</span>
          </div>
          <div className="mt-2">
            <Fill height={44}>{(w) => <Sparkline values={r.values} width={w} height={44} area color={r.color} />}</Fill>
          </div>
        </div>
      ))}
    </Frame>
  )
}

export function KitPulse() {
  return (
    <Frame center>
      <div className="flex items-center justify-between">
        <span className="inline-flex h-7 items-center gap-2 rounded-full border border-border bg-surface-2 px-2.5 text-[12px] font-medium">
          <span className="relative flex size-2">
            <span className="absolute inset-0 animate-ping rounded-full bg-green opacity-60" />
            <span className="relative size-2 rounded-full bg-green" />
          </span>
          Live
        </span>
        <span className="text-[12px] text-fg-3">consults today</span>
      </div>
      <div className="mt-6 flex items-end justify-between gap-4">
        <span className="num text-[44px] leading-none font-medium tracking-[-0.045em]">196</span>
        <Pulse color="var(--accent)" width={150} height={44} />
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-[12.5px] text-fg-3">
        <span>Beside a live count</span>
        <Pulse color="var(--accent)" width={62} height={22} />
      </div>
    </Frame>
  )
}

export function KitRing() {
  return (
    <Frame center>
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] text-fg-3">On-time arrival by carrier</span>
        <span className="text-[12px] text-fg-3">target 88%</span>
      </div>
      <div className="mt-6 grid grid-cols-5 gap-2">
        {carriers.map((c) => (
          <div key={c.code} className="flex flex-col items-center gap-2">
            <Ring value={c.onTime} size={64} stroke={5} color={c.onTime < 0.88 ? 'var(--amber)' : 'var(--accent)'}>
              <span className="num text-[12.5px] font-semibold">{Math.round(c.onTime * 100)}</span>
            </Ring>
            <span className="text-[11.5px] text-fg-3" style={{ fontFamily: MONO }}>
              {c.code}
            </span>
          </div>
        ))}
      </div>
    </Frame>
  )
}

export function KitDonut() {
  const total = plans.reduce((a, p) => a + p.mrr, 0)
  return (
    <Frame center>
      <div className="flex flex-wrap items-center justify-center gap-7">
        <Donut size={176} thickness={20} gap={0.05} segments={plans.map((p) => ({ value: p.mrr, color: planColor[p.key], label: p.label }))}>
          <span className="text-[11.5px] text-fg-3">MRR</span>
          <span className="num text-[24px] leading-none font-medium tracking-[-0.03em]">${END_MRR}K</span>
        </Donut>
        <div className="flex min-w-[150px] flex-col gap-2.5">
          {plans.map((p) => (
            <div key={p.key} className="flex items-center gap-2.5 text-[13px]">
              <span className="size-2.5 rounded-[3px]" style={{ background: planColor[p.key] }} />
              <span className="flex-1 text-fg-2">{p.label}</span>
              <span className="num font-semibold">{Math.round((p.mrr / total) * 100)}%</span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  )
}

export function KitGauge() {
  return (
    <Frame center className="items-center">
      <Gauge
        value={budgetRemaining}
        size={250}
        ticks={54}
        colors={['var(--red)', 'var(--amber)', 'var(--accent)', 'var(--accent)', 'var(--accent)', 'var(--accent)', 'var(--accent)', 'var(--accent)']}
      >
        <span className="num text-[40px] leading-none font-medium tracking-[-0.04em]">{Math.round(budgetRemaining * 100)}%</span>
        <span className="mt-1 text-[12.5px] text-fg-3">budget remaining</span>
      </Gauge>
      <div className="mt-3 text-[12.5px] text-fg-3">
        <span className="num font-medium text-fg-2">{budget.usedMin} min</span> of {budget.allowedMin} min burned
      </div>
    </Frame>
  )
}

export function KitRadar() {
  const vol = leadPct.Volume.map((v) => v / 100 / 0.45)
  const booked = leadPct.Booked.map((v) => v / 100 / 0.45)
  return (
    <Frame center className="items-center">
      <Radar axes={leadAxes} values={booked} compare={{ values: vol, color: 'var(--fg-3)' }} size={270} />
      <Keys className="mt-2 justify-center">
        <Key color="var(--accent)">Surgeries booked</Key>
        <Key color="var(--fg-3)" line dashed>
          Lead volume
        </Key>
      </Keys>
    </Frame>
  )
}

export function KitRadialBars() {
  return (
    <Frame center>
      <div className="flex flex-wrap items-center justify-center gap-7">
        <RadialBars size={196} thickness={7} gap={3} items={categories.map((c) => ({ value: Math.min(1, c.spent / c.limit), color: c.color, label: c.label }))}>
          <span className="num text-[17px] leading-none font-medium tracking-[-0.03em]">$3,920</span>
          <span className="mt-1 text-[10.5px] text-fg-3">of $4,300</span>
        </RadialBars>
        <div className="flex min-w-[160px] flex-col gap-2">
          {categories.map((c) => (
            <div key={c.id} className="flex items-center gap-2.5 text-[12.5px]">
              <span className="size-2 rounded-full" style={{ background: c.color }} />
              <span className="flex-1 truncate text-fg-2">{c.label}</span>
              <span className={cn('num font-semibold', c.spent > c.limit && 'text-orange')}>{Math.round((c.spent / c.limit) * 100)}%</span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  )
}

export function KitDotMatrix() {
  const values = dailyRevenue.map((v) => Math.round(v))
  return (
    <Frame>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[13px] text-fg-3">Daily revenue, last 30 days</div>
          <div className="num mt-1 text-[28px] leading-none font-medium tracking-[-0.04em]">$742.9K</div>
        </div>
        <span className="rounded-md bg-surface-3 px-2 py-1 text-[11.5px] text-fg-2">Highlighted: holiday push</span>
      </div>
      <DotMatrix
        className="mt-5"
        values={values}
        rows={14}
        height={230}
        highlight={[12, 29]}
        labels={[
          [0, haloDay(haloDays[0])],
          [12, haloDay(haloDays[12])],
          [29, haloDay(haloDays[29])],
        ]}
        formatY={(v) => `$${v.toFixed(0)}K`}
      />
    </Frame>
  )
}

/* Same seeds the Hearth KPI cards use. */
const incomeTicks = series(52, { seed: 9, base: 40, spread: 30, trend: 0.9, smooth: 0.2 })

const balanceCols = series(46, { seed: 4, base: 50, spread: 30, smooth: 0.35 })

export function KitTickBars() {
  return (
    <Frame center>
      <div className="text-[13px] text-fg-3">Monthly income</div>
      <div className="num mt-2 text-[36px] leading-none font-semibold tracking-[-0.04em]">$6,450</div>
      <div className="mt-2 text-[13px] text-fg-3">
        <span className="num font-semibold text-green">+3.1%</span> vs. October
      </div>
      <TickBars className="mt-6" values={incomeTicks} height={56} color="var(--accent)" activeFrom={34} />
    </Frame>
  )
}

export function KitDotColumns() {
  return (
    <Frame center>
      <div className="text-[13px] text-fg-3">Joint account balance</div>
      <div className="num mt-2 text-[36px] leading-none font-semibold tracking-[-0.04em]">$12,860</div>
      <div className="mt-2 text-[13px] text-fg-3">Typical range highlighted</div>
      <DotColumns className="mt-6" values={balanceCols} band={[18, 27]} height={56} color="var(--orange)" dot={3} />
    </Frame>
  )
}

export function KitHeatmap() {
  return (
    <Frame>
      <div className="flex items-baseline justify-between">
        <div className="text-[13px] text-fg-3">Consults by weekday and hour</div>
        <span className="num text-[13px] font-semibold">196 total</span>
      </div>
      <Heatmap
        className="mt-5"
        data={rhythm.map((row) => row.map((c) => (c.closed ? null : c.n)))}
        rowLabels={lumenDays}
        colLabels={lumenHours.map((h) => (h > 12 ? `${h - 12}p` : h === 12 ? '12p' : `${h}a`))}
        cellHeight={26}
        showValues
        color="var(--accent)"
      />
    </Frame>
  )
}

export function KitStatusStrip() {
  const list = internalServices.slice(0, 7)
  return (
    <Frame center>
      <div className="flex items-baseline justify-between text-[12px] text-fg-3">
        <span>90 days of availability</span>
        <span>today</span>
      </div>
      <div className="mt-3 flex flex-col gap-3">
        {list.map((s) => (
          <div key={s.id} className="grid grid-cols-[112px_1fr_56px] items-center gap-3">
            <span className="truncate text-[12px] text-fg-2" style={{ fontFamily: MONO }}>
              {s.name}
            </span>
            <StatusStrip states={uptimeDays(s.id)} height={20} />
            <span className="num text-right text-[12px] font-medium">{s.uptime.toFixed(2)}%</span>
          </div>
        ))}
      </div>
    </Frame>
  )
}

export function KitWaffle() {
  return (
    <Frame center>
      <div className="flex items-baseline justify-between">
        <div className="text-[13px] text-fg-3">Containers under management</div>
        <span className="num text-[13px] font-semibold">{fmt.int(containerTotal)}</span>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-6">
        <Waffle cols={10} total={100} cell={15} gap={3} segments={containerMix.map((c) => ({ value: (c.n / containerTotal) * 100, color: c.color }))} />
        <div className="flex min-w-[140px] flex-1 flex-col gap-2">
          {containerMix.map((c) => (
            <div key={c.id} className="flex items-center gap-2 text-[12.5px]">
              <span className="size-2 rounded-[2px]" style={{ background: c.color }} />
              <span className="flex-1 text-fg-2">{c.label}</span>
              <span className="num font-semibold">{fmt.int(c.n)}</span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  )
}

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'kit-area': KitAreaChart,
  'kit-dot-matrix': KitDotMatrix,
  'kit-tick-bars': KitTickBars,
  'kit-dot-columns': KitDotColumns,
  'kit-heatmap': KitHeatmap,
  'kit-hatch-columns': KitHatchColumns,
  'kit-radar': KitRadar,
  'kit-bar-chart': KitBarChart,
  'kit-donut': KitDonut,
  'kit-waffle': KitWaffle,
  'kit-stack-bar': KitStackBar,
  'kit-segment-meter': KitSegmentMeter,
  'kit-status-strip': KitStatusStrip,
  'kit-pill-meter': KitPillMeter,
  'kit-gauge': KitGauge,
  'kit-radial-bars': KitRadialBars,
  'kit-ring': KitRing,
  'kit-sparkline': KitSparkline,
  'kit-pulse': KitPulse,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const tables: Record<string, ChartTable> = {
  'kit-area': rowsTable(() => burn),
  'kit-bar-chart': rowsTable(() =>
    barChartToRows(
      channelTotals.map((c) => ({ x: c.short, spend: c.spend, revenue: c.revenue - c.spend })),
      [
        { key: 'spend', label: 'Spend', color: '' },
        { key: 'revenue', label: 'Return', color: '' },
      ],
    ),
  ),
  'kit-stack-bar': rowsTable(() =>
    stackBarToRows([
      { label: 'Promoters', value: enps.promoters },
      { label: 'Passives', value: enps.passives },
      { label: 'Detractors', value: enps.detractors },
    ]),
  ),
  'kit-sparkline': rowsTable(() => sparklineToRows(rpsSpark)),
  'kit-donut': rowsTable(() => donutToRows(plans.map((p) => ({ value: p.mrr, label: p.label })))),
  'kit-gauge': rowsTable(() => gaugeToRows(budgetRemaining)),
  'kit-radar': rowsTable(() => radarToRows(leadAxes, leadPct.Booked.map((v) => v / 100 / 0.45), leadPct.Volume.map((v) => v / 100 / 0.45))),
  'kit-radial-bars': rowsTable(() => radialBarsToRows(categories.map((c) => ({ value: Math.min(1, c.spent / c.limit), label: c.label })))),
  'kit-dot-matrix': rowsTable(() => dotMatrixToRows(dailyRevenue.map((v) => Math.round(v)))),
  'kit-tick-bars': rowsTable(() => tickBarsToRows(incomeTicks)),
  'kit-dot-columns': rowsTable(() => dotColumnsToRows(balanceCols, [18, 27])),
  'kit-heatmap': rowsTable(() => heatmapToRows(rhythm.map((row) => row.map((c) => (c.closed ? null : c.n))), lumenDays, lumenHours.map((h) => `${h}:00`))),
  'kit-waffle': rowsTable(() => waffleToRows(containerMix.map((c) => ({ value: c.n, label: c.label })))),
}
