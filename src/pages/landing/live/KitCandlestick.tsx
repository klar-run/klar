import { Candlestick } from '@/components/charts/finance'
import { candles } from './data'

export default function KitCandlestick() {
  return <Candlestick data={candles} symbol="ARCS" ma={[20, 50]} bollinger height={400} />
}
