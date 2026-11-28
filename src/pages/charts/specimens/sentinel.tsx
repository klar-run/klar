import type { ReactNode } from 'react'
import { HeatLegend, LatencyHeat } from '@/dashboards/sentinel/LatencyHeat'
import { Topology, TopologyLegend } from '@/dashboards/sentinel/Topology'
import { ErrorBudget } from '@/dashboards/sentinel/Panels'
import { Frame } from './shared'

export function SpecLatencyHeat() {
  return (
    <Frame>
      <div className="mb-4 flex justify-end">
        <HeatLegend />
      </div>
      <LatencyHeat />
    </Frame>
  )
}

export function SpecTopology() {
  return (
    <Frame>
      <Topology />
      <div className="mt-4">
        <TopologyLegend />
      </div>
    </Frame>
  )
}

export const SpecErrorBudget = ErrorBudget

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'latency-heat': SpecLatencyHeat,
  'error-budget': SpecErrorBudget,
  'topology': SpecTopology,
}
