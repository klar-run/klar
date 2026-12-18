import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./bi-f.tsx and load with the bi pages. */

const F = (file: string) => `src/components/charts/bi/${file}.tsx`

export const biFMeta: ChartMeta[] = [
  {
    id: 'bi-cycle-plot',
    name: 'Cycle plot',
    description: 'Seasonal subseries: one small panel per month or weekday holding that part of the cycle in every year or week, with the panel mean as a bold line, a seasonal index under each panel and the same period lit across all panels on hover.',
    tags: ['cycle-plot', 'seasonal-subseries', 'seasonality', 'month', 'weekday', 'time-series', 'trend', 'small-multiples'],
    kind: 'time',
    source: 'bi',
    file: F('CyclePlot'),
    exportName: 'CyclePlot',
    span: 6,
    minW: 720,
    h: 520,
  },
  {
    id: 'bi-spiral',
    name: 'Spiral time plot',
    description: 'Years of daily values wound on an Archimedean spiral, one turn per year so every date sits on the same spoke, coloured on a sequential or diverging scale or drawn as bars off the spiral, with the same date marked on every turn.',
    tags: ['spiral', 'radial', 'daily', 'seasonality', 'temperature', 'calendar', 'cyclic', 'time-series'],
    kind: 'time',
    source: 'bi',
    file: F('SpiralPlot'),
    exportName: 'SpiralPlot',
    span: 6,
    minW: 520,
    h: 720,
  },
  {
    id: 'bi-voronoi-treemap',
    name: 'Voronoi treemap',
    description: 'A hierarchy as nested organic cells inside a circle, rounded square or hexagon, each cell’s area proportional to its value through a fitted weighted Voronoi (power) diagram, coloured by top-level branch, with click-to-open branches and a breadcrumb.',
    tags: ['voronoi-treemap', 'treemap', 'hierarchy', 'power-diagram', 'part-to-whole', 'budget', 'nested', 'organic'],
    kind: 'hierarchy',
    source: 'bi',
    file: F('VoronoiTreemap'),
    exportName: 'VoronoiTreemap',
    span: 6,
    minW: 520,
    h: 720,
  },
]
