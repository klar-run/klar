import type { ChartMeta } from '../meta'
import { techDMeta } from './tech-d.meta'
import { techBMeta } from './tech-b.meta'
import { techCMeta } from './tech-c.meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./tech.tsx and load with the tech pages. */

const F = (file: string) => `src/components/charts/tech/${file}.tsx`

const techMetaA: ChartMeta[] = [
  {
    id: 'tech-flame-graph',
    name: 'Flame graph',
    description: 'A sampled call tree as nested bars sized by CPU time, so the hot paths through a service are obvious and one click zooms into any frame.',
    tags: ['flame-graph', 'profiler', 'call-stack', 'cpu', 'icicle', 'performance', 'zoom'],
    kind: 'hierarchy',
    source: 'tech',
    file: F('FlameGraph'),
    exportName: 'FlameGraph',
    span: 6,
    minW: 760,
    h: 560,
  },
  {
    id: 'tech-chord',
    name: 'Chord diagram',
    description: 'Traffic between eight regions as ribbons whose two ends show each direction, so heavy and lopsided pairs stand out at once.',
    tags: ['chord', 'ribbons', 'matrix', 'traffic', 'regions', 'circular', 'flow'],
    kind: 'flow',
    source: 'tech',
    file: F('ChordDiagram'),
    exportName: 'ChordDiagram',
    span: 3,
    minW: 520,
    h: 560,
  },
  {
    id: 'tech-network',
    name: 'Network graph',
    description: 'A service call graph laid out by a seeded force simulation, with communities coloured and hubs sized by degree, to show who depends on whom.',
    tags: ['network', 'graph', 'force-directed', 'nodes', 'edges', 'communities', 'dependency'],
    kind: 'space',
    source: 'tech',
    file: F('NetworkGraph'),
    exportName: 'NetworkGraph',
    span: 3,
    minW: 520,
    h: 560,
  },
  {
    id: 'tech-gantt',
    name: 'Dependency Gantt',
    description: 'A project plan with finish-to-start arrows and the computed critical path, so you can see which late task moves the launch date.',
    tags: ['gantt', 'dependencies', 'critical-path', 'project-plan', 'timeline', 'schedule'],
    kind: 'schedule',
    source: 'tech',
    file: F('DependencyGantt'),
    exportName: 'DependencyGantt',
    span: 6,
    minW: 900,
    h: 860,
  },
  {
    id: 'tech-sankey',
    name: 'Multi-level Sankey',
    description: 'Any acyclic flow laid out in columns; here a cloud bill traced from account to service to team to product, with the untagged leak flagged.',
    tags: ['sankey', 'flow', 'multi-level', 'cost-allocation', 'cloud-bill', 'finops'],
    kind: 'flow',
    source: 'tech',
    file: F('Sankey'),
    exportName: 'Sankey',
    span: 6,
    minW: 820,
    h: 560,
  },
  {
    id: 'tech-dendrogram',
    name: 'Radial dendrogram',
    description: 'A hierarchy drawn as a radial cluster tree with every leaf on the outer ring, for taxonomies and clustering results too wide for a flat tree.',
    tags: ['dendrogram', 'tree', 'radial', 'cluster', 'taxonomy', 'hierarchy'],
    kind: 'hierarchy',
    source: 'tech',
    file: F('RadialDendrogram'),
    exportName: 'RadialDendrogram',
    span: 3,
    minW: 520,
    h: 640,
  },
  {
    id: 'tech-wind-rose',
    name: 'Wind rose',
    description: 'How often each direction occurs, stacked by speed band on a polar grid, with calm readings in the hub and a readout of the prevailing wind.',
    tags: ['wind-rose', 'polar', 'stacked', 'direction', 'weather', 'frequency'],
    kind: 'distribution',
    source: 'tech',
    file: F('WindRose'),
    exportName: 'WindRose',
    span: 3,
    minW: 560,
    h: 640,
  },
]

/** The original set first, then the later sets (their own .meta.ts files). */
export const techMeta: ChartMeta[] = [...techMetaA, ...techBMeta, ...techCMeta, ...techDMeta]
