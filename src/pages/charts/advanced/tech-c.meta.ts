import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./tech-c.tsx and load with the tech pages. */

const F = (file: string) => `src/components/charts/tech/${file}.tsx`

export const techCMeta: ChartMeta[] = [
  {
    id: 'tech-adjacency-matrix',
    name: 'Adjacency matrix',
    description: 'Every node as a row and a column, each cell a weighted link shaded by weight, ordered by name, group, traffic or a Cuthill–McKee seriation, with group bands, row and column totals and a crosshair readout.',
    tags: ['adjacency-matrix', 'network', 'graph', 'dependencies', 'microservices', 'seriation', 'matrix', 'co-change'],
    kind: 'relationship',
    source: 'tech',
    file: F('AdjacencyMatrix'),
    exportName: 'AdjacencyMatrix',
    span: 6,
    minW: 640,
    h: 700,
  },
  {
    id: 'tech-arc-diagram',
    name: 'Arc diagram',
    description: 'Nodes in a row on one line and links as arcs between them, thickness by weight and node size by degree, with a second link type mirrored below and hover that isolates a node’s arcs and neighbours.',
    tags: ['arc-diagram', 'network', 'graph', 'dependencies', 'monorepo', 'co-occurrence', 'linear-layout'],
    kind: 'space',
    source: 'tech',
    file: F('ArcDiagram'),
    exportName: 'ArcDiagram',
    span: 6,
    minW: 640,
    h: 600,
  },
]
