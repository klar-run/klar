import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./tech-b.tsx and load with the tech pages. */

const F = (file: string) => `src/components/charts/tech/${file}.tsx`

export const techBMeta: ChartMeta[] = [
  {
    id: 'tech-burndown',
    name: 'Burndown chart',
    description: 'Remaining work per day against an ideal line that falls only on working days, with scope changes marked as annotated steps and a projection from recent velocity to a forecast date set against the deadline; also draws as a burnup.',
    tags: ['burndown', 'burnup', 'sprint', 'scrum', 'agile', 'velocity', 'forecast', 'release', 'scope-creep', 'project'],
    kind: 'progress',
    source: 'tech',
    file: F('Burndown'),
    exportName: 'Burndown',
    span: 6,
    minW: 620,
    h: 600,
  },
  {
    id: 'tech-cumulative-flow',
    name: 'Cumulative flow diagram',
    description: 'Stacked counts of items in each workflow state day by day, with work in progress, throughput and cycle time by Little’s law, and the horizontal time-in-system measure read off at any day.',
    tags: ['cumulative-flow', 'cfd', 'kanban', 'wip', 'throughput', 'cycle-time', 'lead-time', 'littles-law', 'workflow', 'agile'],
    kind: 'flow',
    source: 'tech',
    file: F('CumulativeFlow'),
    exportName: 'CumulativeFlow',
    span: 6,
    minW: 620,
    h: 620,
  },
  {
    id: 'tech-latency-cdf',
    name: 'Latency CDF',
    description: 'Empirical CDF of latency samples for up to four series, or the complementary CDF on log axes to read the tail, with p50 to p99.9 markers, a percentile table and the share of requests under an SLO.',
    tags: ['latency', 'cdf', 'ccdf', 'ecdf', 'percentiles', 'p99', 'tail-latency', 'slo', 'sre', 'performance', 'distribution'],
    kind: 'distribution',
    source: 'tech',
    file: F('LatencyCDF'),
    exportName: 'LatencyCDF',
    span: 6,
    minW: 560,
    h: 600,
  },
]
