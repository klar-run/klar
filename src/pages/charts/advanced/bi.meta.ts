import type { ChartMeta } from '../meta'
import { biFMeta } from './bi-f.meta'
import { biBMeta } from './bi-b.meta'
import { biCMeta } from './bi-c.meta'
import { biDMeta } from './bi-d.meta'
import { biEMeta } from './bi-e.meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./bi.tsx and load with the bi pages. */

const F = (file: string) => `src/components/charts/bi/${file}.tsx`

const biMetaA: ChartMeta[] = [
  {
    id: 'bi-bullet',
    name: 'Bullet graphs',
    description: 'Each KPI against its target, its prior period and poor / satisfactory / good bands in one compact row, so a whole scorecard reads at a glance.',
    tags: ['bullet', 'kpi', 'target', 'scorecard', 'bands', 'actual-vs-target'],
    kind: 'progress',
    source: 'bi',
    file: F('BulletChart'),
    exportName: 'BulletChart',
    span: 6,
    minW: 760,
    h: 520,
  },
  {
    id: 'bi-bump',
    name: 'Bump chart',
    description: 'Rank positions over eight quarters as smooth lanes, so you can follow who climbed, who slipped and when the order changed.',
    tags: ['bump', 'rank', 'ranking', 'lanes', 'over-time', 'leaderboard'],
    kind: 'time',
    source: 'bi',
    file: F('BumpChart'),
    exportName: 'BumpChart',
    span: 6,
    minW: 720,
    h: 540,
  },
  {
    id: 'bi-calendar',
    name: 'Calendar heatmap',
    description: 'Every day of the year as a cell coloured by volume, with monthly totals beneath, so weekly rhythm, seasonality and one-off incidents all show at once.',
    tags: ['calendar', 'heatmap', 'daily', 'seasonality', 'year', 'github-style', 'activity'],
    kind: 'schedule',
    source: 'bi',
    file: F('CalendarHeatmap'),
    exportName: 'CalendarHeatmap',
    span: 6,
    minW: 820,
    h: 600,
  },
  {
    id: 'bi-slope',
    name: 'Slope chart',
    description: 'Each line’s value in two years joined by a slope, coloured by direction against the median, so risers and fallers separate instantly.',
    tags: ['slope', 'before-after', 'two-points', 'change', 'ranking', 'comparison'],
    kind: 'comparison',
    source: 'bi',
    file: F('SlopeChart'),
    exportName: 'SlopeChart',
    span: 3,
    minW: 520,
    h: 640,
  },
  {
    id: 'bi-dumbbell',
    name: 'Dumbbell chart',
    description: 'Two values per row joined by a bar that shows the direction and size of the change, grouped with segment averages, for plan vs actual or year over year.',
    tags: ['dumbbell', 'range', 'gap', 'plan-vs-actual', 'year-over-year', 'dot-plot'],
    kind: 'comparison',
    source: 'bi',
    file: F('DumbbellChart'),
    exportName: 'DumbbellChart',
    span: 3,
    minW: 520,
    h: 640,
  },
  {
    id: 'bi-marimekko',
    name: 'Marimekko',
    description: 'Share within each column stacked to 100%, with column width set by the column’s size, so every cell’s area is its slice of the whole market.',
    tags: ['marimekko', 'mekko', 'mosaic', 'market-share', 'stacked', 'variable-width'],
    kind: 'part',
    source: 'bi',
    file: F('Marimekko'),
    exportName: 'Marimekko',
    span: 3,
    minW: 560,
    h: 520,
  },
  {
    id: 'bi-pareto',
    name: 'Pareto chart',
    description: 'Causes sorted largest first with the cumulative share on a second axis, shading the vital few that account for 80% of the problem.',
    tags: ['pareto', '80-20', 'cumulative', 'bars', 'quality', 'root-cause'],
    kind: 'part',
    source: 'bi',
    file: F('ParetoChart'),
    exportName: 'ParetoChart',
    span: 3,
    minW: 560,
    h: 520,
  },
]

/** The original set first, then the later sets (their own .meta.ts files). */
export const biMeta: ChartMeta[] = [...biMetaA, ...biBMeta, ...biCMeta, ...biDMeta, ...biEMeta, ...biFMeta]
