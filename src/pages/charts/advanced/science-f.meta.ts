import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./science-f.tsx and load with the science pages. */

const F = (file: string) => `src/components/charts/science/${file}.tsx`

export const scienceFMeta: ChartMeta[] = [
  {
    id: 'sci-climate-stripes',
    name: 'Climate stripes',
    description: 'Warming stripes: one band per year coloured by its anomaly against a reference period, in the classic 16-step blue → red or the Klar ramp, as full stripes or bars with a running mean, with the warmest year, latest decade and trend per decade; bare, it makes a slim banner.',
    tags: ['climate-stripes', 'warming-stripes', 'temperature', 'anomaly', 'climate', 'diverging', 'banner', 'time-series', 'hawkins'],
    kind: 'time',
    source: 'science',
    file: F('ClimateStripes'),
    exportName: 'ClimateStripes',
    span: 6,
    minW: 520,
    h: 560,
  },
  {
    id: 'sci-funnel-plot',
    name: 'Funnel plot',
    description: 'Meta-analysis funnel: each study’s effect against its standard error inside pseudo 95% and 99% limits, or contour-enhanced significance regions, with Egger’s regression test and Duval–Tweedie trim and fill showing the imputed studies and the adjusted estimate.',
    tags: ['funnel-plot', 'meta-analysis', 'publication-bias', 'egger', 'trim-and-fill', 'small-study-effects', 'clinical', 'contour-enhanced'],
    kind: 'stats',
    source: 'science',
    file: F('FunnelPlot'),
    exportName: 'FunnelPlot',
    span: 6,
    minW: 520,
    h: 640,
  },
  {
    id: 'sci-vector-field',
    name: 'Vector field and streamlines',
    description: 'A 2-D vector field as evenly spaced streamlines (Jobard–Lefer, RK4) with flowing dashes, a grid of arrows, or both, over a speed raster; takes a function or gridded u / v, and finds and classifies the fixed points of a phase portrait.',
    tags: ['vector-field', 'streamlines', 'quiver', 'wind', 'currents', 'flow', 'phase-portrait', 'ode', 'rk4', 'vorticity'],
    kind: 'relationship',
    source: 'science',
    file: F('VectorField'),
    exportName: 'VectorField',
    span: 6,
    minW: 560,
    h: 660,
  },
]
