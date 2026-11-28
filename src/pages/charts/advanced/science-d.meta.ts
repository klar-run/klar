import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./science-d.tsx and load with the science pages. */

const F = (file: string) => `src/components/charts/science/${file}.tsx`

export const scienceDMeta: ChartMeta[] = [
  {
    id: 'sci-pca-biplot',
    name: 'PCA biplot',
    description: 'Principal component scores coloured by group with 95% ellipses, variable loading arrows and a scree strip for choosing which components to plot.',
    tags: ['pca', 'biplot', 'principal-components', 'loadings', 'scree', 'multivariate', 'ellipse', 'chemometrics'],
    kind: 'relationship',
    source: 'science',
    file: F('PCABiplot'),
    exportName: 'PCABiplot',
    span: 6,
    minW: 640,
    h: 640,
  },
  {
    id: 'sci-ternary',
    name: 'Ternary plot',
    description: 'Three-part compositions on an equilateral triangle with a full ternary grid, named classification regions such as USDA soil texture, and density shading.',
    tags: ['ternary', 'composition', 'simplex', 'soil-texture', 'usda', 'triangle', 'geochemistry'],
    kind: 'part',
    source: 'science',
    file: F('TernaryPlot'),
    exportName: 'TernaryPlot',
    span: 3,
    minW: 480,
    h: 600,
  },
]
