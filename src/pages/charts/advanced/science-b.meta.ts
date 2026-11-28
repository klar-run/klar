import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./science-b.tsx and load with the science pages. */

const F = (file: string) => `src/components/charts/science/${file}.tsx`

export const scienceBMeta: ChartMeta[] = [
  {
    id: 'sci-qq-plot',
    name: 'Normal Q–Q plot',
    description: 'Sample quantiles against normal quantiles with a quartile reference line, a 95% envelope and Shapiro–Wilk and Lilliefors tests, or the ECDF against the fitted normal.',
    tags: ['qq-plot', 'normality', 'shapiro-wilk', 'ecdf', 'kolmogorov-smirnov', 'residuals', 'distribution'],
    kind: 'stats',
    source: 'science',
    file: F('QQPlot'),
    exportName: 'QQPlot',
    span: 3,
    minW: 480,
    h: 540,
  },
  {
    id: 'sci-bland-altman',
    name: 'Bland–Altman plot',
    description: 'Agreement between two measurement methods: difference against mean with the bias, limits of agreement and their confidence bands, a tolerance zone and a marginal histogram.',
    tags: ['bland-altman', 'agreement', 'method-comparison', 'limits-of-agreement', 'bias', 'clinical', 'laboratory'],
    kind: 'stats',
    source: 'science',
    file: F('BlandAltman'),
    exportName: 'BlandAltman',
    span: 3,
    minW: 520,
    h: 560,
  },
  {
    id: 'sci-dose-response',
    name: 'Dose–response curve',
    description: 'Four-parameter logistic fits on a log-concentration axis with replicate error bars, confidence bands, EC50 markers and a table of fitted parameters per compound.',
    tags: ['dose-response', '4pl', 'ic50', 'ec50', 'logistic', 'pharmacology', 'curve-fit', 'assay'],
    kind: 'relationship',
    source: 'science',
    file: F('DoseResponse'),
    exportName: 'DoseResponse',
    span: 6,
    minW: 640,
    h: 640,
  },
]
