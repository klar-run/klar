/*
 * The atlas's metadata: everything navigation, search, the overview and the
 * breadcrumbs need, and no chart code. Specimens load separately, per source,
 * through ./loaders.ts. The full catalog (metadata + render) is ./catalog.ts.
 */
import type { ReactNode } from 'react'
import type { Theme } from '@/lib/theme'
import { bySlug } from '@/dashboards/registry'
import type { DataTableColumn } from '@/components/charts/a11y'
import { financeMeta } from './advanced/finance.meta'
import { scienceMeta } from './advanced/science.meta'
import { biMeta } from './advanced/bi.meta'
import { techMeta } from './advanced/tech.meta'
import { basicMeta } from './advanced/basic.meta'

/* ------------------------------------------------------------------ */
/*  Kinds: what a chart is for, not how it is drawn.                  */
/* ------------------------------------------------------------------ */

/** Ordered from the everyday questions to the specialist ones. Ids are stable. */
export const kinds = [
  { id: 'time', label: 'Time series', question: 'How does it change over time?', note: 'One or more measures over a continuous run of time.' },
  { id: 'comparison', label: 'Comparison', question: 'Which is ahead, and by how much?', note: 'Side by side: who, which source, which version is ahead.' },
  { id: 'part', label: 'Part-to-whole', question: 'What is the total made of?', note: 'How a total splits into its pieces.' },
  { id: 'distribution', label: 'Distribution', question: 'How are the values spread?', note: 'The shape of many values: swarms, ridges, heat.' },
  { id: 'relationship', label: 'Relationship', question: 'Do these move together?', note: 'How variables move together: correlation, density and many dimensions at once.' },
  { id: 'flow', label: 'Flow', question: 'Where does it go next?', note: 'Where value goes, stage to stage: funnels, ribbons, bridges.' },
  { id: 'hierarchy', label: 'Hierarchy', question: 'How is it nested?', note: 'Trees and nesting: treemaps, call stacks, clusters.' },
  { id: 'schedule', label: 'Schedule', question: 'When does it happen?', note: 'Things placed on a calendar or clock: Gantts, punchcards, traces.' },
  { id: 'progress', label: 'Progress', question: 'How close are we?', note: 'Distance to a target, a budget or a deadline.' },
  { id: 'space', label: 'Maps & networks', question: 'Where is it, and what is connected?', note: 'Data placed on a map, or things wired to and weighed against each other.' },
  { id: 'markets', label: 'Markets', question: 'What is the market doing?', note: 'Prices, order books, curves and risk: the vocabulary of a trading desk.' },
  { id: 'stats', label: 'Statistics', question: 'How sure are we?', note: 'Uncertainty made visible: fits, intervals, survival and effect sizes.' },
  { id: 'micro', label: 'Micro-charts', question: 'What is the trend, at a glance?', note: 'Small charts that sit under a number in a KPI strip.' },
] as const

export type Kind = (typeof kinds)[number]['id']

/** `kit` = the shared chart kit in src/components/charts; otherwise a dashboard slug. */
export type Source =
  | 'kit'
  | 'orbit'
  | 'lumen'
  | 'hearth'
  | 'beacon'
  | 'meridian'
  | 'recur'
  | 'sentinel'
  | 'cadence'
  | 'atrium'
  | 'fieldstone'
  | 'halo'
  | 'synapse'
  | Collection

/** Kit collections: reusable charts grouped by the field they come from. */
export type Collection = 'basic' | 'finance' | 'science' | 'bi' | 'tech'

export const collections: Record<Collection, { label: string; accent: string; theme: Theme; blurb: string }> = {
  basic: { label: 'Basics', accent: '#3366ff', theme: 'light', blurb: 'The everyday charts: lines, bars, pies and scatters, drawn with the same care as the rest.' },
  finance: { label: 'Finance', accent: '#16a34a', theme: 'dark', blurb: 'Prices, books, curves and risk, with the crosshairs and readouts a trading desk expects.' },
  science: { label: 'Science', accent: '#8b5cf6', theme: 'light', blurb: 'Distributions, fits and intervals for lab notebooks, trials and papers.' },
  bi: { label: 'BI', accent: '#f59e0b', theme: 'light', blurb: 'The reporting classics: targets, ranks, change and share, for scorecards and reviews.' },
  tech: { label: 'Tech', accent: '#06b6d4', theme: 'dark', blurb: 'Profiles, graphs and plans for engineering tools: flames, chords, networks and Gantts.' },
}

export const isCollection = (s: Source): s is Collection => s in collections

/** Everything about a chart except its code. */
export interface ChartMeta {
  id: string
  name: string
  /** One plain sentence: what it shows. */
  description: string
  /** Search and MCP tags: chart family, use cases, synonyms (lowercase, e.g. 'ohlc', 'funnel', 'survival'). */
  tags?: string[]
  kind: Kind
  source: Source
  /** Repo path of the component. */
  file: string
  exportName: string
  /** Width on the wide grid, in sixths: a third, a half, two thirds or the full row. */
  span: 2 | 3 | 4 | 6
  /** Narrowest width the chart reads well at; below it the plate scrolls sideways. */
  minW?: number
  /** Reserved height before the specimen mounts, in px. */
  h: number
  /** Kit charts only: the dashboard whose data (and accent) the specimen borrows. */
  data?: Exclude<Source, 'kit' | Collection>
}

/** The rows behind a specimen, for the data table and CSV download. */
export type ChartTable = () => { columns: DataTableColumn[]; rows: Record<string, unknown>[] }

/** A chart with its specimen. */
export interface ChartEntry extends ChartMeta {
  /** Rendered as a component, so specimens may hold state. */
  render: () => ReactNode
  /** Optional: the specimen's data as a table (enables “show data” and CSV on the detail page). */
  table?: ChartTable
}

const KIT = 'src/components/charts'
const D = (slug: string, file: string) => `src/dashboards/${slug}/${file}.tsx`

/** The kit primitives and the charts drawn for one dashboard. */
export const baseMeta: ChartMeta[] = [
  /* -------- Flow -------- */
  {
    id: 'spend-sankey',
    name: 'Spend to revenue Sankey',
    description: 'Each channel’s ribbon tapers from its share of spend to its share of attributed revenue, so efficient channels fan out.',
    tags: ['sankey', 'flow', 'attribution', 'marketing', 'ribbon', 'spend', 'revenue'],
    kind: 'flow',
    source: 'halo',
    file: D('halo', 'SpendSankey'),
    exportName: 'SpendSankey',
    span: 6,
    minW: 760,
    h: 495,
  },
  {
    id: 'journey-flow',
    name: 'Journey flow',
    description: 'Users moving through activation steps as one stream, with drop-offs peeling away into labelled sinks.',
    tags: ['funnel', 'flow', 'drop-off', 'activation', 'onboarding', 'stream', 'product'],
    kind: 'flow',
    source: 'beacon',
    file: D('beacon', 'JourneyFlow'),
    exportName: 'JourneyFlow',
    span: 4,
    minW: 720,
    h: 380,
  },
  {
    id: 'hex-funnel',
    name: 'Hex outcome funnel',
    description: 'Six petals for six consult outcomes, each lit from inside in proportion to its count.',
    tags: ['funnel', 'hexagon', 'outcomes', 'conversion', 'healthcare', 'petals'],
    kind: 'flow',
    source: 'lumen',
    file: D('lumen', 'HexFunnel'),
    exportName: 'HexFunnel',
    span: 2,
    h: 370,
  },
  {
    id: 'stage-flow',
    name: 'Stage flow',
    description: 'Pipeline value narrowing stage by stage this quarter, with lost deals peeling off the underside.',
    tags: ['funnel', 'pipeline', 'sales', 'stages', 'crm', 'flow', 'lost-deals'],
    kind: 'flow',
    source: 'cadence',
    file: D('cadence', 'StageFlow'),
    exportName: 'StageFlow',
    span: 6,
    minW: 720,
    h: 390,
  },
  {
    id: 'mrr-bridge',
    name: 'MRR bridge',
    description: 'October to November MRR as a floating waterfall on a broken axis, movement by movement.',
    tags: ['waterfall', 'bridge', 'mrr', 'saas', 'revenue', 'churn', 'broken-axis'],
    kind: 'flow',
    source: 'recur',
    file: D('recur', 'MrrBridge'),
    exportName: 'MrrBridge',
    span: 3,
    minW: 580,
    h: 350,
  },
  {
    id: 'plan-flow',
    name: 'Plan flow ribbons',
    description: 'Accounts moving between plans from October to November, sized by MRR, with churn called out.',
    tags: ['alluvial', 'sankey', 'ribbon', 'migration', 'plans', 'saas', 'churn'],
    kind: 'flow',
    source: 'recur',
    file: D('recur', 'PlanFlow'),
    exportName: 'PlanFlow',
    span: 3,
    minW: 520,
    h: 340,
  },
  {
    id: 'hiring-pipeline',
    name: 'Hiring pipeline',
    description: 'Open roles as rows of candidate dots packed into each interview stage, against stage SLAs.',
    tags: ['pipeline', 'dot-plot', 'recruiting', 'hr', 'stages', 'sla', 'candidates'],
    kind: 'flow',
    source: 'atrium',
    file: D('atrium', 'HiringPipeline'),
    exportName: 'HiringPipeline',
    span: 6,
    minW: 1000,
    h: 704,
  },

  /* -------- Time series -------- */
  {
    id: 'streamgraph',
    name: 'Token streamgraph',
    description: 'Tokens per model family over 24 hours, stacked around a wiggle baseline, with a scrubber readout.',
    tags: ['streamgraph', 'stacked-area', 'tokens', 'ai', 'time-series', 'wiggle'],
    kind: 'time',
    source: 'synapse',
    file: D('synapse', 'Streamgraph'),
    exportName: 'Streamgraph',
    span: 6,
    h: 375,
  },
  {
    id: 'latency-fan',
    name: 'Latency percentile fan',
    description: 'The p50 line inside nested p75, p90 and p99 bands, against the SLO and an incident window.',
    tags: ['fan-chart', 'percentiles', 'latency', 'slo', 'bands', 'observability', 'time-series'],
    kind: 'time',
    source: 'synapse',
    file: D('synapse', 'LatencyFan'),
    exportName: 'LatencyFan',
    span: 4,
    minW: 560,
    h: 369,
  },
  {
    id: 'kit-area',
    name: 'AreaChart',
    description: 'Lines with optional area fill, dashed comparison series, markers and a hover readout; here a sprint burndown.',
    tags: ['area', 'line', 'time-series', 'burndown', 'trend', 'markers', 'basic'],
    kind: 'time',
    source: 'kit',
    data: 'orbit',
    file: `${KIT}/lines.tsx`,
    exportName: 'AreaChart',
    span: 2,
    h: 347,
  },
  {
    id: 'latency-heat',
    name: 'Latency heatmap',
    description: 'Six hours of requests bucketed by response time, with deploy markers and an incident band.',
    tags: ['heatmap', 'latency', 'histogram', 'observability', 'incident', 'deploys', 'time-series'],
    kind: 'time',
    source: 'sentinel',
    file: D('sentinel', 'LatencyHeat'),
    exportName: 'LatencyHeat',
    span: 6,
    minW: 680,
    h: 431,
  },
  {
    id: 'progress-matrix',
    name: 'Dot-matrix progress',
    description: 'Daily revenue as columns of cells, the influenced share in a second hue, against a dashed daily goal.',
    tags: ['dot-matrix', 'columns', 'revenue', 'goal', 'daily', 'unit-chart'],
    kind: 'time',
    source: 'beacon',
    file: D('beacon', 'ProgressMatrix'),
    exportName: 'ProgressMatrix',
    span: 4,
    minW: 640,
    h: 362,
  },
  {
    id: 'kit-dot-matrix',
    name: 'DotMatrix',
    description: 'Values as stacked dots, one column per period, with a highlighted range; here thirty days of revenue.',
    tags: ['dot-matrix', 'unit-chart', 'columns', 'daily', 'revenue', 'highlight'],
    kind: 'time',
    source: 'kit',
    data: 'halo',
    file: `${KIT}/matrix.tsx`,
    exportName: 'DotMatrix',
    span: 2,
    h: 352,
  },
  {
    id: 'revenue-spend',
    name: 'Revenue against spend',
    description: 'Daily attributed revenue and spend on twin axes, with campaign events and a ROAS strip underneath.',
    tags: ['dual-axis', 'line', 'area', 'roas', 'marketing', 'events', 'annotations'],
    kind: 'time',
    source: 'halo',
    file: D('halo', 'RevenueSpend'),
    exportName: 'RevenueSpend',
    span: 6,
    minW: 640,
    h: 571,
  },
  {
    id: 'savings-projection',
    name: 'Savings projection',
    description: 'Money saved so far, then a dashed forecast inside a widening confidence band, flagged where the goal is met.',
    tags: ['forecast', 'projection', 'confidence-band', 'savings', 'goal', 'personal-finance', 'line'],
    kind: 'time',
    source: 'hearth',
    file: D('hearth', 'Projection'),
    exportName: 'SavingsProjection',
    span: 4,
    minW: 560,
    h: 493,
  },
  {
    id: 'headcount-flow',
    name: 'Headcount growth',
    description: 'Headcount against plan over twelve months, with hires above and exits below a shared axis.',
    tags: ['diverging-bars', 'line', 'headcount', 'hiring', 'attrition', 'hr', 'plan'],
    kind: 'time',
    source: 'atrium',
    file: D('atrium', 'HeadcountFlow'),
    exportName: 'HeadcountFlow',
    span: 2,
    h: 466,
  },
  {
    id: 'retention-curves',
    name: 'Retention curves',
    description: 'Average net revenue retention by month since signup, against the best and weakest cohorts.',
    tags: ['retention', 'line', 'cohort', 'nrr', 'saas', 'small-multiple'],
    kind: 'time',
    source: 'recur',
    file: D('recur', 'CohortTriangle'),
    exportName: 'RetentionCurves',
    span: 2,
    h: 200,
  },
  {
    id: 'kit-tick-bars',
    name: 'TickBars',
    description: 'Thin ticks for a long run of values, brightening from a chosen point onwards.',
    tags: ['ticks', 'bars', 'micro', 'trend', 'kpi', 'barcode'],
    kind: 'time',
    source: 'kit',
    data: 'hearth',
    file: `${KIT}/matrix.tsx`,
    exportName: 'TickBars',
    span: 2,
    h: 221,
  },
  {
    id: 'kit-dot-columns',
    name: 'DotColumns',
    description: 'One dot per period at its value, with a band marking the usual range.',
    tags: ['dots', 'strip', 'range-band', 'micro', 'kpi', 'trend'],
    kind: 'time',
    source: 'kit',
    data: 'hearth',
    file: `${KIT}/matrix.tsx`,
    exportName: 'DotColumns',
    span: 2,
    h: 221,
  },

  /* -------- Distribution -------- */
  {
    id: 'deal-swarm',
    name: 'Deal beeswarm',
    description: 'Every open deal as a circle: days in stage across, stage by lane, size by amount, colour by risk.',
    tags: ['beeswarm', 'swarm', 'bubbles', 'deals', 'sales', 'risk', 'distribution'],
    kind: 'distribution',
    source: 'cadence',
    file: D('cadence', 'DealSwarm'),
    exportName: 'DealSwarm',
    span: 4,
    minW: 640,
    h: 498,
  },
  {
    id: 'tenure-ridgeline',
    name: 'Tenure ridgeline',
    description: 'The spread of years at the company for each department, with the median marked.',
    tags: ['ridgeline', 'joyplot', 'density', 'tenure', 'hr', 'median'],
    kind: 'distribution',
    source: 'atrium',
    file: D('atrium', 'TenureRidgeline'),
    exportName: 'TenureRidgeline',
    span: 2,
    h: 506,
  },
  {
    id: 'cohort-triangle',
    name: 'Cohort triangle',
    description: 'Net revenue retention for twelve monthly cohorts, month by month since signup.',
    tags: ['cohort', 'heatmap', 'triangle', 'retention', 'saas', 'nrr'],
    kind: 'distribution',
    source: 'recur',
    file: D('recur', 'CohortTriangle'),
    exportName: 'CohortTriangle',
    span: 4,
    minW: 640,
    h: 548,
  },
  {
    id: 'dwell-ridges',
    name: 'Dwell ridges',
    description: 'For each port, how many boxes waited each number of days between discharge and gate-out.',
    tags: ['ridgeline', 'histogram', 'dwell-time', 'logistics', 'ports', 'density'],
    kind: 'distribution',
    source: 'meridian',
    file: D('meridian', 'Panels'),
    exportName: 'DwellRidges',
    span: 2,
    h: 461,
  },

  /* -------- Schedule -------- */
  {
    id: 'dwell-timeline',
    name: 'Dwell timeline',
    description: 'Key shipments across fourteen days, split into stage segments, with delays, today and ETAs.',
    tags: ['gantt', 'timeline', 'shipments', 'logistics', 'stages', 'delays', 'eta'],
    kind: 'schedule',
    source: 'meridian',
    file: D('meridian', 'DwellTimeline'),
    exportName: 'DwellTimeline',
    span: 6,
    minW: 960,
    h: 458,
  },
  {
    id: 'cashflow-calendar',
    name: 'Cash-flow calendar',
    description: 'A month of money in and out, day by day, with paydays, bills and each week’s net.',
    tags: ['calendar', 'cash-flow', 'bills', 'income', 'personal-finance', 'month'],
    kind: 'schedule',
    source: 'hearth',
    file: D('hearth', 'CashflowCalendar'),
    exportName: 'CashflowCalendar',
    span: 3,
    minW: 560,
    h: 846,
  },
  {
    id: 'radial-clock',
    name: '24-hour radial clock',
    description: 'Orders by hour today against the four-week average for the same weekday, on a clock face.',
    tags: ['radial', 'clock', 'polar', 'hourly', 'orders', 'ecommerce', '24-hour'],
    kind: 'schedule',
    source: 'fieldstone',
    file: D('fieldstone', 'RadialClock'),
    exportName: 'RadialClock',
    span: 3,
    h: 549,
  },
  {
    id: 'trace-waterfall',
    name: 'Trace waterfall',
    description: 'One request’s spans on a shared millisecond axis, with the model call split into prefill and streamed tokens.',
    tags: ['trace', 'waterfall', 'spans', 'gantt', 'latency', 'observability', 'ai'],
    kind: 'schedule',
    source: 'synapse',
    file: D('synapse', 'TraceWaterfall'),
    exportName: 'TraceWaterfall',
    span: 6,
    minW: 800,
    h: 431,
  },
  {
    id: 'focus-punchcard',
    name: 'Focus punchcard',
    description: 'Deep-work hours by weekday and hour, sized and shaded by intensity.',
    tags: ['punchcard', 'bubble-matrix', 'weekday-hour', 'focus', 'productivity', 'heatmap'],
    kind: 'schedule',
    source: 'orbit',
    file: D('orbit', 'FocusPunchcard'),
    exportName: 'FocusPunchcard',
    span: 3,
    h: 268,
  },
  {
    id: 'kit-heatmap',
    name: 'Heatmap',
    description: 'A grid of cells shaded by value, with row and column labels; here consults by weekday and hour.',
    tags: ['heatmap', 'grid', 'matrix', 'weekday-hour', 'density', 'cells'],
    kind: 'schedule',
    source: 'kit',
    data: 'lumen',
    file: `${KIT}/matrix.tsx`,
    exportName: 'Heatmap',
    span: 3,
    h: 284,
  },
  {
    id: 'flight-timeline',
    name: 'Campaign flight plan',
    description: 'Quarter-long campaign bars filled to budget pacing, with today and retail milestones marked.',
    tags: ['gantt', 'timeline', 'campaigns', 'marketing', 'pacing', 'budget', 'milestones'],
    kind: 'schedule',
    source: 'halo',
    file: D('halo', 'FlightTimeline'),
    exportName: 'FlightTimeline',
    span: 6,
    minW: 960,
    h: 864,
  },

  /* -------- Comparison -------- */
  {
    id: 'lead-sources',
    name: 'Lead-source radar',
    description: 'Where consults come from, as a ranked table beside an organic radar blob that switches by measure.',
    tags: ['radar', 'spider', 'ranked-table', 'lead-sources', 'marketing', 'healthcare'],
    kind: 'comparison',
    source: 'lumen',
    file: D('lumen', 'LeadSources'),
    exportName: 'LeadSources',
    span: 4,
    h: 364,
  },
  {
    id: 'kit-hatch-columns',
    name: 'HatchColumns',
    description: 'Tall columns on hatched tracks with a target line and callouts; here each person’s share of sprint work.',
    tags: ['columns', 'bars', 'target', 'hatch', 'share', 'workload'],
    kind: 'comparison',
    source: 'kit',
    data: 'orbit',
    file: `${KIT}/bars.tsx`,
    exportName: 'HatchColumns',
    span: 2,
    h: 334,
  },
  {
    id: 'eval-radar',
    name: 'Eval radar',
    description: 'A candidate model’s six eval scores over the live version’s, with per-axis deltas.',
    tags: ['radar', 'spider', 'evals', 'ai', 'model-comparison', 'benchmark'],
    kind: 'comparison',
    source: 'synapse',
    file: D('synapse', 'EvalRadar'),
    exportName: 'EvalRadar',
    span: 3,
    h: 341,
  },
  {
    id: 'kit-radar',
    name: 'Radar',
    description: 'Values on radial axes with an optional comparison polygon; here bookings against lead volume by source.',
    tags: ['radar', 'spider', 'polar', 'multivariate', 'comparison', 'profile'],
    kind: 'comparison',
    source: 'kit',
    data: 'lumen',
    file: `${KIT}/radial.tsx`,
    exportName: 'Radar',
    span: 3,
    h: 345,
  },
  {
    id: 'product-grid',
    name: 'Drawn product grid',
    description: 'Best-selling ceramics, each drawn in SVG, with units, revenue, stock and a sales trend.',
    tags: ['small-multiples', 'illustration', 'products', 'ecommerce', 'sparkline', 'bestsellers', 'stock'],
    kind: 'comparison',
    source: 'fieldstone',
    file: D('fieldstone', 'ProductGrid'),
    exportName: 'ProductGrid',
    span: 6,
    h: 922,
  },
  {
    id: 'conversion-columns',
    name: 'Conversion columns',
    description: 'Consult-to-surgery conversion by procedure group, with case counts and the overall rate.',
    tags: ['columns', 'bars', 'conversion-rate', 'healthcare', 'benchmark', 'rate'],
    kind: 'comparison',
    source: 'lumen',
    file: D('lumen', 'panels'),
    exportName: 'ConversionCard',
    span: 3,
    h: 376,
  },
  {
    id: 'kit-bar-chart',
    name: 'BarChart',
    description: 'Stacked or grouped bars with a y-axis, a highlighted bar and hover tooltips; here spend and return by channel.',
    tags: ['bar', 'column', 'stacked', 'grouped', 'categories', 'tooltip', 'axis'],
    kind: 'comparison',
    source: 'kit',
    data: 'halo',
    file: `${KIT}/bars.tsx`,
    exportName: 'BarChart',
    span: 3,
    h: 352,
  },

  /* -------- Part-to-whole -------- */
  {
    id: 'org-sunburst',
    name: 'Org sunburst',
    description: 'Departments and their teams as two rings sized by headcount, with a linked legend.',
    tags: ['sunburst', 'rings', 'hierarchy', 'org-chart', 'headcount', 'hr'],
    kind: 'part',
    source: 'atrium',
    file: D('atrium', 'OrgSunburst'),
    exportName: 'OrgSunburst',
    span: 6,
    h: 514,
  },
  {
    id: 'kit-donut',
    name: 'Donut',
    description: 'Segments of a ring with gaps and a centre label; here MRR by plan.',
    tags: ['donut', 'pie', 'ring', 'share', 'composition', 'mrr'],
    kind: 'part',
    source: 'kit',
    data: 'recur',
    file: `${KIT}/radial.tsx`,
    exportName: 'Donut',
    span: 2,
    h: 226,
  },
  {
    id: 'kit-waffle',
    name: 'Waffle',
    description: 'A hundred squares coloured by share; here where every container is right now.',
    tags: ['waffle', 'unit-chart', 'squares', 'share', 'percent', 'composition'],
    kind: 'part',
    source: 'kit',
    data: 'meridian',
    file: `${KIT}/matrix.tsx`,
    exportName: 'Waffle',
    span: 2,
    h: 267,
  },
  {
    id: 'kit-stack-bar',
    name: 'StackBar',
    description: 'A single bar split into parts; here promoters, passives and detractors.',
    tags: ['stacked-bar', 'single-bar', 'share', 'nps', 'composition', 'proportion'],
    kind: 'part',
    source: 'kit',
    data: 'atrium',
    file: `${KIT}/bars.tsx`,
    exportName: 'StackBar',
    span: 2,
    h: 241,
  },
  {
    id: 'usage-heatmap',
    name: 'Usage matrix',
    description: 'Tokens for each product split across model families, with row and column totals.',
    tags: ['matrix', 'heatmap', 'table', 'tokens', 'ai', 'totals', 'cross-tab'],
    kind: 'part',
    source: 'synapse',
    file: D('synapse', 'panels'),
    exportName: 'UsageHeatmap',
    span: 4,
    minW: 580,
    h: 322,
  },
  {
    id: 'kit-segment-meter',
    name: 'SegmentMeter',
    description: 'A total split into tall labelled segments, the remainder hatched; here team capacity.',
    tags: ['meter', 'segments', 'capacity', 'stacked', 'hatch', 'allocation'],
    kind: 'part',
    source: 'kit',
    data: 'orbit',
    file: `${KIT}/bars.tsx`,
    exportName: 'SegmentMeter',
    span: 2,
    h: 311,
  },

  /* -------- Progress -------- */
  {
    id: 'quota-pacing',
    name: 'Quota pacing dial',
    description: 'One arc per rep against a needle for time elapsed in the quarter, so anyone ahead of pace shows.',
    tags: ['dial', 'gauge', 'arcs', 'quota', 'sales', 'pacing', 'target'],
    kind: 'progress',
    source: 'cadence',
    file: D('cadence', 'QuotaPacing'),
    exportName: 'QuotaPacing',
    span: 6,
    minW: 600,
    h: 426,
  },
  {
    id: 'spend-rings',
    name: 'Spending rings',
    description: 'One ring per budget category, notched at its limit, with any overspend running on in red.',
    tags: ['rings', 'radial', 'budget', 'overspend', 'personal-finance', 'limit'],
    kind: 'progress',
    source: 'hearth',
    file: D('hearth', 'SpendRings'),
    exportName: 'SpendRings',
    span: 3,
    h: 690,
  },
  {
    id: 'error-budget',
    name: 'Error-budget gauge',
    description: 'How much of the 30-day error budget is left, and how fast it is burning now.',
    tags: ['gauge', 'error-budget', 'slo', 'burn-rate', 'sre', 'observability'],
    kind: 'progress',
    source: 'sentinel',
    file: D('sentinel', 'Panels'),
    exportName: 'ErrorBudget',
    span: 3,
    h: 538,
  },
  {
    id: 'kit-status-strip',
    name: 'StatusStrip',
    description: 'One block per day coloured by health; here ninety days of uptime per service.',
    tags: ['status', 'uptime', 'strip', 'days', 'health', 'sre', 'availability'],
    kind: 'progress',
    source: 'kit',
    data: 'sentinel',
    file: `${KIT}/matrix.tsx`,
    exportName: 'StatusStrip',
    span: 4,
    minW: 520,
    h: 292,
  },
  {
    id: 'kit-pill-meter',
    name: 'PillMeter',
    description: 'A row of pills lit up to a share, warming from orange to green; here revenue by procedure.',
    tags: ['pills', 'meter', 'progress', 'share', 'rating', 'segmented'],
    kind: 'progress',
    source: 'kit',
    data: 'lumen',
    file: `${KIT}/bars.tsx`,
    exportName: 'PillMeter',
    span: 2,
    h: 260,
  },
  {
    id: 'kit-gauge',
    name: 'Gauge',
    description: 'A ticked half-dial filled to a value, with colour stops along the track.',
    tags: ['gauge', 'dial', 'half-circle', 'ticks', 'kpi', 'target'],
    kind: 'progress',
    source: 'kit',
    data: 'sentinel',
    file: `${KIT}/radial.tsx`,
    exportName: 'Gauge',
    span: 2,
    h: 222,
  },
  {
    id: 'kit-radial-bars',
    name: 'RadialBars',
    description: 'Concentric arcs, one per item, each filled to its share; here spending against budget.',
    tags: ['radial-bars', 'concentric', 'arcs', 'progress', 'budget', 'activity-rings'],
    kind: 'progress',
    source: 'kit',
    data: 'hearth',
    file: `${KIT}/radial.tsx`,
    exportName: 'RadialBars',
    span: 2,
    h: 240,
  },
  {
    id: 'kit-ring',
    name: 'Ring',
    description: 'A single progress ring with a value inside; here on-time arrival for five carriers.',
    tags: ['ring', 'progress', 'circle', 'percent', 'kpi', 'small-multiple'],
    kind: 'progress',
    source: 'kit',
    data: 'meridian',
    file: `${KIT}/radial.tsx`,
    exportName: 'Ring',
    span: 2,
    h: 183,
  },

  /* -------- Maps & networks -------- */
  {
    id: 'lane-map',
    name: 'Dotted lane map',
    description: 'A hand-drawn dot world with live ocean lanes between ports, sized by volume and coloured by status.',
    tags: ['map', 'dot-map', 'routes', 'arcs', 'logistics', 'shipping', 'world'],
    kind: 'space',
    source: 'meridian',
    file: D('meridian', 'LaneMap'),
    exportName: 'LaneMap',
    span: 6,
    minW: 640,
    h: 550,
  },
  {
    id: 'hex-map',
    name: 'US hex-tile map',
    description: 'Revenue by state on equal-sized hex tiles, so small states read as clearly as big ones.',
    tags: ['hex-map', 'tile-map', 'choropleth', 'us-states', 'ecommerce', 'geography'],
    kind: 'space',
    source: 'fieldstone',
    file: D('fieldstone', 'HexMap'),
    exportName: 'HexMap',
    span: 6,
    h: 538,
  },

    {
    id: 'topology',
    name: 'Service topology',
    description: 'Services as nodes and calls as edges, coloured by health, with traffic flowing along each link.',
    tags: ['network', 'graph', 'nodes', 'edges', 'services', 'sre', 'dependency'],
    kind: 'space',
    source: 'sentinel',
    file: D('sentinel', 'Topology'),
    exportName: 'Topology',
    span: 4,
    minW: 640,
    h: 519,
  },
  {
    id: 'roas-bubbles',
    name: 'ROAS bubbles',
    description: 'Campaign spend against return on a log scale, bubbles sized by revenue and split at the target.',
    tags: ['bubble', 'scatter', 'log-scale', 'roas', 'marketing', 'campaigns', 'quadrant'],
    kind: 'space',
    source: 'halo',
    file: D('halo', 'RoasBubbles'),
    exportName: 'RoasBubbles',
    span: 2,
    h: 522,
  },

  /* -------- Micro-charts -------- */
  {
    id: 'meridian-kpis',
    name: 'Freight KPI strip',
    description: 'Five numbers, each over its own micro-chart: mode ticks, on-time columns, a dwell rail, severity pips and carbon pace.',
    tags: ['kpi', 'micro-charts', 'strip', 'stat-cards', 'logistics', 'sparkline'],
    kind: 'micro',
    source: 'meridian',
    file: D('meridian', 'Kpis'),
    exportName: 'KpiStrip',
    span: 6,
    h: 188,
  },
  {
    id: 'kit-sparkline',
    name: 'Sparkline',
    description: 'A tiny trend line with an optional fill, sized to whatever space it is given.',
    tags: ['sparkline', 'trend', 'micro', 'line', 'kpi', 'inline'],
    kind: 'micro',
    source: 'kit',
    data: 'sentinel',
    file: `${KIT}/lines.tsx`,
    exportName: 'Sparkline',
    span: 2,
    h: 223,
  },
  {
    id: 'kit-pulse',
    name: 'Pulse',
    description: 'A heartbeat line that says a number is live.',
    tags: ['pulse', 'heartbeat', 'live', 'micro', 'animation', 'realtime'],
    kind: 'micro',
    source: 'kit',
    data: 'lumen',
    file: `${KIT}/lines.tsx`,
    exportName: 'Pulse',
    span: 2,
    h: 209,
  },
  {
    id: 'sprint-dial',
    name: 'Sprint dial',
    description: 'A 270° ticked dial that fills to a value, small enough to sit beside a number.',
    tags: ['dial', 'gauge', 'ticks', 'micro', 'sprint', 'progress'],
    kind: 'micro',
    source: 'orbit',
    file: D('orbit', 'SprintDial'),
    exportName: 'SprintDial',
    span: 2,
    h: 236,
  },
  {
    id: 'fieldstone-kpis',
    name: 'Storefront KPI row',
    description: 'Cumulative revenue, hourly ticks, a bullet against target, an order-value histogram and returning-customer dots.',
    tags: ['kpi', 'micro-charts', 'bullet', 'histogram', 'ecommerce', 'stat-cards'],
    kind: 'micro',
    source: 'fieldstone',
    file: D('fieldstone', 'Kpis'),
    exportName: 'KpiRow',
    span: 6,
    h: 203,
  },
  {
    id: 'synapse-kpis',
    name: 'Model-ops KPI strip',
    description: 'Hourly token bars, daily spend against budget, a latency ruler, eval pass-rate columns and a cache-hit split.',
    tags: ['kpi', 'micro-charts', 'strip', 'ai', 'budget', 'stat-cards'],
    kind: 'micro',
    source: 'synapse',
    file: D('synapse', 'panels'),
    exportName: 'KpiStrip',
    span: 6,
    h: 162,
  },
]

/** Every chart's metadata, in atlas order. */
export const chartMeta: ChartMeta[] = [...baseMeta, ...basicMeta, ...financeMeta, ...scienceMeta, ...biMeta, ...techMeta]

/** Display name of a source: a product, “Kit”, or a kit collection. */
export function sourceLabel(s: Source) {
  if (s === 'kit') return 'Kit'
  if (isCollection(s)) return collections[s].label
  return bySlug[s].product
}

/** Accent, theme and (for dashboards) the link target of an entry. */
export function sourceMeta(e: ChartMeta): { label: string; accent: string; theme: Theme; slug?: string; via?: string } {
  if (isCollection(e.source)) {
    const { label, accent, theme } = collections[e.source]
    return { label, accent, theme }
  }
  if (e.source === 'kit') {
    const d = bySlug[e.data!]
    return { label: 'Kit', accent: d.accent, theme: d.theme, slug: d.slug, via: d.product }
  }
  const d = bySlug[e.source]
  return { label: d.product, accent: d.accent, theme: d.theme, slug: d.slug }
}
