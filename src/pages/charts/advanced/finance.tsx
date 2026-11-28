import { useState } from 'react'
import { Badge, Card, CardHeader, Segmented } from '@/components/ui'
import {
  Candlestick,
  CorrelationMatrix,
  Drawdown,
  MarketTreemap,
  OrderBookDepth,
  VolSurface,
  YieldCurve,
  candlestickToRows,
  correlationMatrixToRows,
  drawdownToRows,
  marketTreemapToRows,
  orderBookDepthToRows,
  volSurfaceToRows,
  yieldCurveToRows,
} from '@/components/charts/finance'
import type { ReactNode } from 'react'
import type { ChartEntry, ChartTable } from '../meta'
import { rowsTable } from './table'
import { financeMeta } from './finance.meta'
import {
  book,
  candles,
  corrAssets,
  corrMatrix,
  curves,
  equity,
  marketMap,
  tenors,
  volExpiries,
  volGrid,
  volSpot,
  volStrikes,
} from './finance-data'

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecCandlestick() {
  const [style, setStyle] = useState('filled')
  const [bands, setBands] = useState('ma')
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader
        title="Arcadia Semiconductor · daily"
        subtitle="120 sessions to Nov 27, 2026 · MA 20/50 · volume with 20-day average"
        action={
          <>
            <Segmented size="xs" value={bands} onChange={setBands} items={[{ id: 'ma', label: 'MA' }, { id: 'bb', label: 'MA + Bollinger' }]} />
            <Segmented size="xs" value={style} onChange={setStyle} items={[{ id: 'filled', label: 'Filled' }, { id: 'hollow', label: 'Hollow' }]} />
          </>
        }
      />
      <Candlestick className="mt-4" data={candles} symbol="ARCS" height={470} hollow={style === 'hollow'} bollinger={bands === 'bb'} />
    </Card>
  )
}

function SpecOrderBook() {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title="ETH-USD depth" subtitle="Resting liquidity ±1.5% of mid · 208 price levels" action={<Badge tone="green" dot>Live</Badge>} />
      <OrderBookDepth className="mt-4" bids={book.bids} asks={book.asks} base="ETH" quote="USD" height={380} />
    </Card>
  )
}

function SpecYieldCurve() {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title="Sovereign yield curve" subtitle="Par yields, 1M to 30Y · today against 1M and 1Y ago" />
      <YieldCurve className="mt-4" tenors={tenors} curves={curves} height={380} />
    </Card>
  )
}

function SpecVolSurface() {
  const [sel, setSel] = useState(4)
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader
        title="Index options · implied volatility"
        subtitle={`Spot ${volSpot.toLocaleString('en-US')} · 17 strikes × 10 expiries · 1-pt bands, 2-pt contours`}
        action={
          <Segmented
            size="xs"
            value={String(sel)}
            onChange={(v) => setSel(Number(v))}
            items={[...new Set([2, 4, 7, sel])].sort((a, b) => a - b).map((i) => ({ id: String(i), label: volExpiries[i].label }))}
          />
        }
      />
      <VolSurface className="mt-4" strikes={volStrikes} expiries={volExpiries} iv={volGrid} spot={volSpot} selected={sel} onSelect={setSel} height={440} />
    </Card>
  )
}

function SpecDrawdown() {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title="Systematic macro fund" subtitle="Daily NAV, Nov 2023 to Nov 2026 · against a 60/40 benchmark" />
      <Drawdown className="mt-4" data={equity} label="Fund" benchmarkLabel="60/40" height={470} />
    </Card>
  )
}

function SpecCorrelation() {
  const [order, setOrder] = useState<'cluster' | 'input'>('cluster')
  const [shape, setShape] = useState<'circle' | 'square'>('circle')
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader
        title="Cross-asset correlation"
        subtitle="1Y daily returns · 12 assets"
        action={
          <>
            <Segmented size="xs" value={shape} onChange={(v) => setShape(v as 'circle' | 'square')} items={[{ id: 'circle', label: 'Circles' }, { id: 'square', label: 'Squares' }]} />
            <Segmented size="xs" value={order} onChange={(v) => setOrder(v as 'cluster' | 'input')} items={[{ id: 'cluster', label: 'Clustered' }, { id: 'input', label: 'A–Z' }]} />
          </>
        }
      />
      <CorrelationMatrix className="mt-5" assets={corrAssets} matrix={corrMatrix} order={order} shape={shape} window="1Y daily" height={452} />
    </Card>
  )
}

function SpecTreemap() {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title="Market map" subtitle="Large-cap index by sector · sized by market cap · coloured by today’s move" />
      <MarketTreemap className="mt-4" data={marketMap} height={520} />
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas entries for the finance collection (src/components/charts/finance). */
/** Atlas id → specimen. Metadata is in ./finance.meta.ts. */
export const financeRenders: Record<string, () => ReactNode> = {
  'fin-candlestick': SpecCandlestick,
  'fin-order-book': SpecOrderBook,
  'fin-yield-curve': SpecYieldCurve,
  'fin-vol-surface': SpecVolSurface,
  'fin-drawdown': SpecDrawdown,
  'fin-correlation': SpecCorrelation,
  'fin-treemap': SpecTreemap,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const financeTables: Record<string, ChartTable> = {
  'fin-candlestick': rowsTable(() => candlestickToRows(candles)),
  'fin-order-book': rowsTable(() => orderBookDepthToRows(book.bids, book.asks)),
  'fin-yield-curve': rowsTable(() => yieldCurveToRows(tenors, curves)),
  'fin-vol-surface': rowsTable(() => volSurfaceToRows(volStrikes, volExpiries, volGrid)),
  'fin-drawdown': rowsTable(() => drawdownToRows(equity)),
  'fin-correlation': rowsTable(() => correlationMatrixToRows(corrAssets, corrMatrix)),
  'fin-treemap': rowsTable(() => marketTreemapToRows(marketMap)),
}

/** Full entries (metadata + render), for code that wants the whole catalog. */
export const financeCharts: ChartEntry[] = financeMeta.map((m) => ({ ...m, render: financeRenders[m.id], table: financeTables[m.id] }))
