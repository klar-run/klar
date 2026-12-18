import type { ChartMeta } from '../meta'
import { scienceFMeta } from './science-f.meta'
import { scienceBMeta } from './science-b.meta'
import { scienceCMeta } from './science-c.meta'
import { scienceDMeta } from './science-d.meta'
import { scienceEMeta } from './science-e.meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./science.tsx and load with the science pages. */

const F = (file: string) => `src/components/charts/science/${file}.tsx`

const scienceMetaA: ChartMeta[] = [
  {
    id: 'sci-spectrogram',
    name: 'Spectrogram',
    description: 'Time–frequency power in dB on a canvas raster with harmonic callouts and annotation bands, for spotting tones, sweeps and resonances in a signal.',
    tags: ['spectrogram', 'frequency', 'signal', 'audio', 'canvas', 'raster', 'fft'],
    kind: 'time',
    source: 'science',
    file: F('Spectrogram'),
    exportName: 'Spectrogram',
    span: 6,
    minW: 640,
    h: 510,
  },
  {
    id: 'sci-raincloud',
    name: 'Raincloud plot',
    description: 'Half-violin, box plot and raw points per group in one row, so the shape, the summary and every observation are visible at once.',
    tags: ['raincloud', 'violin', 'box-plot', 'jitter', 'groups', 'distribution', 'experiment'],
    kind: 'distribution',
    source: 'science',
    file: F('Raincloud'),
    exportName: 'Raincloud',
    span: 3,
    minW: 460,
    h: 500,
  },
  {
    id: 'sci-histogram-density',
    name: 'Histogram with density',
    description: 'A histogram with its kernel density, a fitted normal, quantile tails and a summary box, for judging skew and fit at a glance.',
    tags: ['histogram', 'density', 'kde', 'normal-fit', 'quantiles', 'skew', 'distribution'],
    kind: 'distribution',
    source: 'science',
    file: F('HistogramDensity'),
    exportName: 'HistogramDensity',
    span: 3,
    minW: 460,
    h: 500,
  },
  {
    id: 'sci-kaplan-meier',
    name: 'Kaplan–Meier survival',
    description: 'Survival curves with confidence bands, censor ticks, median guides, a log-rank test and the numbers at risk aligned under the time axis.',
    tags: ['kaplan-meier', 'survival', 'step-line', 'confidence-interval', 'clinical', 'censoring', 'log-rank'],
    kind: 'stats',
    source: 'science',
    file: F('KaplanMeier'),
    exportName: 'KaplanMeier',
    span: 3,
    minW: 520,
    h: 650,
  },
  {
    id: 'sci-forest-plot',
    name: 'Forest plot',
    description: 'Study estimates sized by weight with a pooled diamond, side table and heterogeneity note, the standard summary of a meta-analysis.',
    tags: ['forest-plot', 'meta-analysis', 'confidence-interval', 'effect-size', 'odds-ratio', 'clinical'],
    kind: 'stats',
    source: 'science',
    file: F('ForestPlot'),
    exportName: 'ForestPlot',
    span: 3,
    minW: 520,
    h: 650,
  },
  {
    id: 'sci-regression-scatter',
    name: 'Regression scatter',
    description: 'A grouped scatter with a least-squares fit, confidence and prediction bands, marginal densities and the fitted equation, with residuals on hover.',
    tags: ['scatter', 'regression', 'trend-line', 'confidence-band', 'residuals', 'marginals', 'correlation'],
    kind: 'relationship',
    source: 'science',
    file: F('RegressionScatter'),
    exportName: 'RegressionScatter',
    span: 3,
    minW: 460,
    h: 540,
  },
  {
    id: 'sci-hexbin',
    name: 'Hexbin density',
    description: 'Thousands of points binned into hexagons on a sequential ramp with density contours, for scatter that is too dense to read point by point.',
    tags: ['hexbin', 'density', 'scatter', 'binning', 'contours', 'large-data'],
    kind: 'relationship',
    source: 'science',
    file: F('HexbinDensity'),
    exportName: 'HexbinDensity',
    span: 3,
    minW: 460,
    h: 540,
  },
  {
    id: 'sci-parallel-coordinates',
    name: 'Parallel coordinates',
    description: 'One axis per variable and one line per sample, with drag-to-brush filters on any axis, for finding the profile that separates groups.',
    tags: ['parallel-coordinates', 'multivariate', 'brush', 'filter', 'dimensions', 'profile'],
    kind: 'relationship',
    source: 'science',
    file: F('ParallelCoordinates'),
    exportName: 'ParallelCoordinates',
    span: 6,
    minW: 760,
    h: 540,
  },
]

/** The original set first, then the later sets (their own .meta.ts files). */
export const scienceMeta: ChartMeta[] = [...scienceMetaA, ...scienceBMeta, ...scienceCMeta, ...scienceDMeta, ...scienceEMeta, ...scienceFMeta]
