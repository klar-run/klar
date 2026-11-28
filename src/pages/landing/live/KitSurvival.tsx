import { KaplanMeier } from '@/components/charts/science'
import { survivalArms } from './data'

export default function KitSurvival() {
  return <KaplanMeier arms={survivalArms} height={400} xMax={48} tickEvery={12} showRiskTable={false} />
}
