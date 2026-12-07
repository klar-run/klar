import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./basic-c.tsx and load with the basic pages. */

const F = (file: string) => `src/components/charts/basic/${file}.tsx`

export const basicCMeta: ChartMeta[] = [
  {
    id: 'basic-interval',
    name: 'Interval plot',
    description: 'Estimates with their uncertainty: lines inside a shaded confidence band over time, or a dot and capped whisker per category with series dodged and a target line, plus a t-based interval helper for raw samples.',
    tags: ['confidence interval', 'error bars', 'uncertainty', 'ci', 'band', 'forecast', 'survey', 'a/b test', 'mean'],
    kind: 'comparison',
    source: 'basic',
    file: F('IntervalPlot'),
    exportName: 'IntervalPlot',
    span: 6,
    minW: 520,
    h: 540,
  },
  {
    id: 'basic-beeswarm',
    name: 'Beeswarm',
    description: 'Every observation as a dot on one value axis, packed so none overlap and each sits at its exact value, grouped into rows or columns with a median tick and coloured by a second field.',
    tags: ['beeswarm', 'swarm', 'dot plot', 'distribution', 'strip plot', 'individuals', 'median', 'jitter alternative'],
    kind: 'distribution',
    source: 'basic',
    file: F('Beeswarm'),
    exportName: 'Beeswarm',
    span: 6,
    minW: 520,
    h: 600,
  },
  {
    id: 'basic-small-multiples',
    name: 'Small multiples',
    description: 'One small line panel per series in a responsive grid, on a shared or own scale, with the others as faint context, the latest value and a change chip, and one crosshair synced across every panel.',
    tags: ['small multiples', 'trellis', 'facets', 'sparklines', 'panel grid', 'crosshair', 'many series', 'time series'],
    kind: 'time',
    source: 'basic',
    file: F('SmallMultiples'),
    exportName: 'SmallMultiples',
    span: 6,
    minW: 420,
    h: 720,
  },
  {
    id: 'basic-polar-area',
    name: 'Polar area (rose)',
    description: 'Nightingale rose: equal-angle wedges whose area, not radius, is the value, optionally stacked by component, with value rings and category labels round the outside, for months, hours or compass points.',
    tags: ['polar area', 'nightingale', 'rose', 'coxcomb', 'radial', 'cyclic', 'stacked', 'seasonality'],
    kind: 'part',
    source: 'basic',
    file: F('PolarArea'),
    exportName: 'PolarArea',
    span: 3,
    minW: 420,
    h: 620,
  },
]
