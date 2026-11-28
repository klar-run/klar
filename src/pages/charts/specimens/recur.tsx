import type { ReactNode } from 'react'
import { MrrBridge } from '@/dashboards/recur/MrrBridge'
import { CohortRamp, CohortTriangle, RetentionCurves } from '@/dashboards/recur/CohortTriangle'
import { PlanFlow } from '@/dashboards/recur/PlanFlow'
import { Frame } from './shared'

export function SpecMrrBridge() {
  return (
    <Frame center>
      <MrrBridge height={300} />
    </Frame>
  )
}

export function SpecCohortTriangle() {
  return (
    <Frame>
      <div className="mb-4 flex justify-end">
        <CohortRamp />
      </div>
      <CohortTriangle />
    </Frame>
  )
}

export function SpecRetentionCurves() {
  return (
    <Frame center>
      <RetentionCurves />
    </Frame>
  )
}

export function SpecPlanFlow() {
  return (
    <Frame center>
      <PlanFlow height={290} />
    </Frame>
  )
}

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'mrr-bridge': SpecMrrBridge,
  'plan-flow': SpecPlanFlow,
  'retention-curves': SpecRetentionCurves,
  'cohort-triangle': SpecCohortTriangle,
}
