import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./finance-c.tsx and load with the finance pages. */

const F = (file: string) => `src/components/charts/finance/${file}.tsx`

export const financeCMeta: ChartMeta[] = [
  {
    id: 'fin-efficient-frontier',
    name: 'Efficient frontier',
    description: 'Markowitz mean–variance analysis: the minimum-variance frontier from expected returns and a covariance matrix, long-only or long-short, over a cloud of random portfolios shaded by Sharpe, with the minimum-variance and maximum-Sharpe portfolios, the capital market line and the weights along the frontier.',
    tags: ['efficient-frontier', 'markowitz', 'portfolio', 'mean-variance', 'sharpe', 'capital-market-line', 'asset-allocation', 'optimisation', 'risk-return'],
    kind: 'markets',
    source: 'finance',
    file: F('EfficientFrontier'),
    exportName: 'EfficientFrontier',
    span: 6,
    minW: 640,
    h: 640,
  },
  {
    id: 'fin-volume-profile',
    name: 'Volume profile',
    description: 'Intraday candles with the volume traded at each price as a horizontal histogram split into buying and selling, the point of control and the 70% value area, for the visible range or for every session.',
    tags: ['volume-profile', 'volume-at-price', 'market-profile', 'poc', 'value-area', 'candlestick', 'intraday', 'trading', 'order-flow'],
    kind: 'markets',
    source: 'finance',
    file: F('VolumeProfile'),
    exportName: 'VolumeProfile',
    span: 6,
    minW: 640,
    h: 600,
  },
]
