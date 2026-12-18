import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./tech-d.tsx and load with the tech pages. */

const F = (file: string) => `src/components/charts/tech/${file}.tsx`

export const techDMeta: ChartMeta[] = [
  {
    id: 'tech-marey',
    name: 'Marey chart',
    description: 'A graphical timetable: stations down the side spaced by distance, time across and one line per trip, so speed is slope, dwell is a flat run and every overtake is a ringed crossing; service patterns styled apart, delays noted, hover isolates a trip with its call times.',
    tags: ['marey', 'timetable', 'train-schedule', 'transit', 'string-line', 'time-distance', 'overtakes', 'pipeline-stages', 'tufte'],
    kind: 'schedule',
    source: 'tech',
    file: F('MareyChart'),
    exportName: 'MareyChart',
    span: 6,
    minW: 680,
    h: 720,
  },
  {
    id: 'tech-cycle-time',
    name: 'Cycle-time scatter',
    description: 'Every finished work item at its finish date and cycle time with the 50th, 85th and 95th percentile lines, or, as aging work in progress, every open item in its board column at its age so far over the same percentile bands, so items going stale stand out.',
    tags: ['cycle-time', 'scatterplot', 'aging-wip', 'kanban', 'flow-metrics', 'percentiles', 'service-level', 'lead-time', 'agile'],
    kind: 'distribution',
    source: 'tech',
    file: F('CycleTimeScatter'),
    exportName: 'CycleTimeScatter',
    span: 6,
    minW: 600,
    h: 640,
  },
  {
    id: 'tech-token-heatmap',
    name: 'Token heatmap',
    description: 'A language model’s answer as wrapped text, each token tinted by its probability, by entropy over the top alternatives or by attention from a chosen token, with perplexity and the shakiest token up top and the alternatives each token beat on hover.',
    tags: ['tokens', 'logprobs', 'llm', 'perplexity', 'entropy', 'attention', 'hallucination', 'ai', 'text-heatmap', 'eval'],
    kind: 'stats',
    source: 'tech',
    file: F('TokenHeatmap'),
    exportName: 'TokenHeatmap',
    span: 6,
    minW: 560,
    h: 640,
  },
]
