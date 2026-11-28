import { FlameGraph } from '@/components/charts/tech'
import { profile } from './data'

export default function KitFlame() {
  return <FlameGraph root={profile} rowHeight={26} format={(v) => `${v.toLocaleString('en-US')} samples`} />
}
