import { BumpChart } from '@/components/charts/bi'
import { appRanks, quarters } from './data'

export default function KitBump() {
  return <BumpChart series={appRanks} periods={quarters} emphasis={['tasklane', 'pinboard']} height={400} />
}
