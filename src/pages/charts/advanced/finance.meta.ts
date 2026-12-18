import type { ChartMeta } from '../meta'
import { financeCMeta } from './finance-c.meta'
import { financeBMeta } from './finance-b.meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./finance.tsx and load with the finance pages. */

const F = (file: string) => `src/components/charts/finance/${file}.tsx`

const financeMetaA: ChartMeta[] = [
  {
    id: 'fin-candlestick',
    name: 'Candlestick with volume',
    description: 'Daily OHLC candles over a shared-axis volume pane, with moving averages, an optional Bollinger band and a crosshair readout of every session.',
    tags: ['candlestick', 'ohlc', 'stocks', 'trading', 'volume', 'moving-average', 'bollinger', 'price'],
    kind: 'markets',
    source: 'finance',
    file: F('Candlestick'),
    exportName: 'Candlestick',
    span: 6,
    minW: 720,
    h: 590,
  },
  {
    id: 'fin-order-book',
    name: 'Order book depth',
    description: 'Cumulative bids and asks stepping away from the mid, so you can read the spread, the walls and what a sweep to any price would cost.',
    tags: ['order-book', 'depth', 'bids-asks', 'liquidity', 'crypto', 'trading', 'step-area'],
    kind: 'markets',
    source: 'finance',
    file: F('OrderBookDepth'),
    exportName: 'OrderBookDepth',
    span: 3,
    minW: 560,
    h: 480,
  },
  {
    id: 'fin-yield-curve',
    name: 'Yield curve',
    description: 'The term structure today against a month and a year ago, with inversion against the 3M yield shaded and the 2s10s spread called out.',
    tags: ['yield-curve', 'rates', 'bonds', 'term-structure', 'inversion', 'macro', 'line'],
    kind: 'markets',
    source: 'finance',
    file: F('YieldCurve'),
    exportName: 'YieldCurve',
    span: 3,
    minW: 560,
    h: 480,
  },
  {
    id: 'fin-vol-surface',
    name: 'Volatility surface',
    description: 'Implied volatility by strike and expiry as a banded contour grid, linked to the smile of any expiry and the at-the-money term structure.',
    tags: ['volatility', 'surface', 'options', 'contour', 'smile', 'heatmap', 'derivatives'],
    kind: 'markets',
    source: 'finance',
    file: F('VolSurface'),
    exportName: 'VolSurface',
    span: 6,
    minW: 860,
    h: 560,
  },
  {
    id: 'fin-drawdown',
    name: 'Equity and drawdown',
    description: 'An equity curve against its benchmark above the underwater curve, with the deepest drawdowns shaded from peak to recovery.',
    tags: ['drawdown', 'equity-curve', 'underwater', 'performance', 'benchmark', 'risk', 'portfolio'],
    kind: 'markets',
    source: 'finance',
    file: F('Drawdown'),
    exportName: 'Drawdown',
    span: 3,
    minW: 560,
    h: 580,
  },
  {
    id: 'fin-correlation',
    name: 'Correlation matrix',
    description: 'Pairwise correlations of twelve assets, clustered so related markets sit together, with each mark sized by the strength of the link.',
    tags: ['correlation', 'matrix', 'heatmap', 'clustering', 'assets', 'portfolio', 'risk'],
    kind: 'relationship',
    source: 'finance',
    file: F('CorrelationMatrix'),
    exportName: 'CorrelationMatrix',
    span: 3,
    minW: 520,
    h: 580,
  },
  {
    id: 'fin-treemap',
    name: 'Market treemap',
    description: 'Every stock in an index as a tile sized by market cap and coloured by its daily move, grouped into sectors with their weighted change.',
    tags: ['treemap', 'market-map', 'sectors', 'stocks', 'market-cap', 'heatmap'],
    kind: 'hierarchy',
    source: 'finance',
    file: F('MarketTreemap'),
    exportName: 'MarketTreemap',
    span: 6,
    minW: 720,
    h: 610,
  },
]

/** The original set first, then the later sets (their own .meta.ts files). */
export const financeMeta: ChartMeta[] = [...financeMetaA, ...financeBMeta, ...financeCMeta]
