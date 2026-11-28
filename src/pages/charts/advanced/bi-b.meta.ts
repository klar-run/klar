import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./bi-b.tsx and load with the bi pages. */

const F = (file: string) => `src/components/charts/bi/${file}.tsx`

export const biBMeta: ChartMeta[] = [
  {
    id: 'bi-forecast-band',
    name: 'Forecast band',
    description: 'Actuals running into a Holt–Winters forecast that fans out into 80% and 95% prediction intervals, with a budget line, flagged anomalies and a backtest of how well the model did.',
    tags: ['forecast', 'prediction interval', 'fan chart', 'holt-winters', 'backtest', 'budget', 'anomaly'],
    kind: 'time',
    source: 'bi',
    file: F('ForecastBand'),
    exportName: 'ForecastBand',
    span: 6,
    minW: 720,
    h: 560,
  },
  {
    id: 'bi-control-chart',
    name: 'Control chart',
    description: 'A process measured day by day against its centre line and control limits, with Western Electric or Nelson rule violations flagged and limits recalculated after a process change.',
    tags: ['control chart', 'spc', 'shewhart', 'xmr', 'p chart', 'nelson rules', 'western electric', 'quality'],
    kind: 'time',
    source: 'bi',
    file: F('ControlChart'),
    exportName: 'ControlChart',
    span: 6,
    minW: 720,
    h: 600,
  },
  {
    id: 'bi-horizon',
    name: 'Horizon chart',
    description: 'Two dozen series in tight rows, each folded into colour bands that deepen with size, so every store’s good and bad days against plan compare at a glance across a whole year.',
    tags: ['horizon', 'small multiples', 'time series', 'deviation', 'variance to plan', 'dense', 'sortable'],
    kind: 'time',
    source: 'bi',
    file: F('HorizonChart'),
    exportName: 'HorizonChart',
    span: 6,
    minW: 720,
    h: 780,
  },
]
