import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./bi-e.tsx and load with the bi pages. */

const F = (file: string) => `src/components/charts/bi/${file}.tsx`

export const biEMeta: ChartMeta[] = [
  {
    id: 'bi-population-pyramid',
    name: 'Population pyramid',
    description: 'Two mirrored bar sides by age band (or any ordered band), as counts or % of total, with the surplus side solid, a prior-year or reference outline and each side’s median age.',
    tags: ['population-pyramid', 'age', 'gender', 'demographics', 'workforce', 'hr', 'butterfly', 'distribution'],
    kind: 'distribution',
    source: 'bi',
    file: F('PopulationPyramid'),
    exportName: 'PopulationPyramid',
    span: 6,
    minW: 560,
    h: 620,
  },
  {
    id: 'bi-circle-packing',
    name: 'Circle packing',
    description: 'A hierarchy as nested circles with area proportional to value, packed front-chain style inside minimal enclosing circles, coloured by top-level branch, with click-to-zoom and a breadcrumb.',
    tags: ['circle-packing', 'hierarchy', 'bubble', 'zoom', 'drill-down', 'cloud-cost', 'part-to-whole', 'nested'],
    kind: 'hierarchy',
    source: 'bi',
    file: F('CirclePacking'),
    exportName: 'CirclePacking',
    span: 6,
    minW: 520,
    h: 720,
  },
  {
    id: 'bi-pictogram',
    name: 'Pictogram (isotype)',
    description: 'Values as rows of repeated icons, each worth a fixed number of units with the last one clipped to its fraction, or as a 10 × 10 grid where each icon is 1% of the total.',
    tags: ['pictogram', 'isotype', 'icon-array', 'waffle', 'infographic', 'part-to-whole', 'share', 'icons'],
    kind: 'part',
    source: 'bi',
    file: F('Pictogram'),
    exportName: 'Pictogram',
    span: 6,
    minW: 520,
    h: 560,
  },
]
