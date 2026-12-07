import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./bi-d.tsx and load with the bi pages. */

const F = (file: string) => `src/components/charts/bi/${file}.tsx`

export const biDMeta: ChartMeta[] = [
  {
    id: 'bi-choropleth',
    name: 'Choropleth map',
    description: 'Countries, US states or your own regions filled by a value, in quantile, equal-interval or continuous classes, sequential or diverging around a midpoint, with a histogram legend, hatched missing data and a ranked top list.',
    tags: ['map', 'choropleth', 'geo', 'world', 'us-states', 'region', 'country', 'equal-earth', 'albers', 'quantile', 'diverging'],
    kind: 'space',
    source: 'bi',
    file: F('Choropleth'),
    exportName: 'Choropleth',
    span: 6,
    minW: 520,
    h: 600,
  },
  {
    id: 'bi-symbol-map',
    name: 'Proportional symbol map',
    description: 'Circles sized by area at cities or region centroids over a muted base map, coloured by a second measure or a category, largest drawn first, with a nested-circle size legend and a zoomable extent.',
    tags: ['map', 'bubble-map', 'proportional-symbol', 'geo', 'world', 'us-states', 'cities', 'centroid', 'offices', 'locations'],
    kind: 'space',
    source: 'bi',
    file: F('SymbolMap'),
    exportName: 'SymbolMap',
    span: 6,
    minW: 480,
    h: 660,
  },
]
