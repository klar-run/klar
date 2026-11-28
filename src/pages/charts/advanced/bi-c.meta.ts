import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./bi-c.tsx and load with the bi pages. */

const F = (file: string) => `src/components/charts/bi/${file}.tsx`

export const biCMeta: ChartMeta[] = [
  {
    id: 'bi-variance',
    name: 'Variance chart (IBCS)',
    description: 'Actual and forecast against plan and prior year per period, with the absolute variance as green and red bars and the relative variance as pins, all on one aligned scale with a totals column.',
    tags: ['variance', 'ibcs', 'plan-vs-actual', 'budget', 'forecast', 'prior-year', 'hichert', 'financial-reporting'],
    kind: 'comparison',
    source: 'bi',
    file: F('VarianceChart'),
    exportName: 'VarianceChart',
    span: 6,
    minW: 860,
    h: 560,
  },
  {
    id: 'bi-tornado',
    name: 'Tornado chart',
    description: 'Each input of a model moved alone from its low to its high value, drawn as bars either side of the base case and sorted by swing, with a spider view of result against % change.',
    tags: ['tornado', 'sensitivity', 'what-if', 'npv', 'spider', 'scenario', 'risk'],
    kind: 'comparison',
    source: 'bi',
    file: F('TornadoChart'),
    exportName: 'TornadoChart',
    span: 6,
    minW: 760,
    h: 560,
  },
  {
    id: 'bi-quadrant',
    name: 'Quadrant matrix',
    description: 'Items on two measures split into four labelled zones, with bubbles sized by a third, trails from the prior period and each zone’s count and share in its corner.',
    tags: ['quadrant', 'bcg', 'growth-share', 'effort-impact', 'portfolio', 'bubble', 'prioritisation', 'matrix'],
    kind: 'relationship',
    source: 'bi',
    file: F('QuadrantMatrix'),
    exportName: 'QuadrantMatrix',
    span: 6,
    minW: 720,
    h: 640,
  },
  {
    id: 'bi-decomposition-tree',
    name: 'Decomposition tree',
    description: 'A KPI’s total broken down one dimension per column, expanding the member you click, with shares, connectors back to the parent, a breadcrumb and an AI split that picks the dimension for you.',
    tags: ['decomposition', 'drill-down', 'tree', 'root-cause', 'power-bi', 'breakdown', 'kpi'],
    kind: 'hierarchy',
    source: 'bi',
    file: F('DecompositionTree'),
    exportName: 'DecompositionTree',
    span: 6,
    minW: 900,
    h: 600,
  },
]
