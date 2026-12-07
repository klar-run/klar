import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./finance-b.tsx and load with the finance pages. */

const F = (file: string) => `src/components/charts/finance/${file}.tsx`

export const financeBMeta: ChartMeta[] = [
  {
    id: 'fin-monthly-returns',
    name: 'Monthly returns table',
    description: 'A year by month grid of returns as diverging-coloured cells, with each year compounded in its own column, the benchmark beside it, an excess mode and a strip of CAGR, volatility, best and worst month and max drawdown.',
    tags: ['monthly-returns', 'performance', 'tear-sheet', 'fund', 'benchmark', 'excess-return', 'heatmap', 'cagr', 'drawdown'],
    kind: 'markets',
    source: 'finance',
    file: F('MonthlyReturns'),
    exportName: 'MonthlyReturns',
    span: 6,
    minW: 720,
    h: 560,
  },
  {
    id: 'fin-option-payoff',
    name: 'Option payoff diagram',
    description: 'Profit and loss of a multi-leg options strategy against the underlying price at expiry and today (Black–Scholes), with exact breakevens, max profit and loss, the spot price and the position greeks.',
    tags: ['options', 'payoff', 'derivatives', 'black-scholes', 'greeks', 'straddle', 'iron-condor', 'spread', 'breakeven'],
    kind: 'markets',
    source: 'finance',
    file: F('OptionPayoff'),
    exportName: 'OptionPayoff',
    span: 6,
    minW: 640,
    h: 600,
  },
]
