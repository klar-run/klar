import type { ChartMeta } from '../meta'

/* Metadata only: genomics charts of the science collection. Specimens live in ./science-c.tsx. */

const F = (file: string) => `src/components/charts/science/${file}.tsx`

export const scienceCMeta: ChartMeta[] = [
  {
    id: 'sci-volcano',
    name: 'Volcano plot',
    description: 'Fold change against significance for every gene, with FDR and fold-change thresholds, up and down counts and the top hits labelled.',
    tags: ['volcano', 'differential-expression', 'rna-seq', 'fdr', 'genomics', 'fold-change', 'canvas'],
    kind: 'stats',
    source: 'science',
    file: F('VolcanoPlot'),
    exportName: 'VolcanoPlot',
    span: 3,
    minW: 520,
    h: 670,
  },
  {
    id: 'sci-manhattan',
    name: 'Manhattan plot',
    description: 'Association p-values for every variant along the genome, with significance lines, clumped loci named by gene and a Q–Q panel with λ.',
    tags: ['manhattan', 'gwas', 'genomics', 'p-value', 'qq-plot', 'genetics', 'canvas'],
    kind: 'stats',
    source: 'science',
    file: F('ManhattanPlot'),
    exportName: 'ManhattanPlot',
    span: 6,
    minW: 760,
    h: 540,
  },
  {
    id: 'sci-clustered-heatmap',
    name: 'Clustered heatmap',
    description: 'A matrix reordered by hierarchical clustering of rows and columns, with dendrograms, z-scored colour and sample annotation strips.',
    tags: ['heatmap', 'clustering', 'dendrogram', 'gene-expression', 'z-score', 'hclust', 'matrix'],
    kind: 'relationship',
    source: 'science',
    file: F('ClusteredHeatmap'),
    exportName: 'ClusteredHeatmap',
    span: 3,
    minW: 520,
    h: 670,
  },
]
