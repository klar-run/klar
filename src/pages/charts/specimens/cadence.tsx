import type { ReactNode } from 'react'
import { StageFlow } from '@/dashboards/cadence/StageFlow'
import { DealSwarm, riskColor, SizeKey } from '@/dashboards/cadence/DealSwarm'
import { QuotaPacing } from '@/dashboards/cadence/QuotaPacing'
import { Frame } from './shared'

export function SpecStageFlow() {
  return (
    <Frame center>
      <StageFlow height={340} />
    </Frame>
  )
}

export function SpecDealSwarm() {
  return (
    <Frame>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-[11.5px] text-fg-3">
        {(Object.keys(riskColor) as (keyof typeof riskColor)[]).map((r) => (
          <span key={r} className="inline-flex items-center gap-1.5 capitalize">
            <span className="size-2 rounded-full" style={{ background: riskColor[r] }} />
            {r}
          </span>
        ))}
        <span className="border-l border-border pl-4">
          <SizeKey />
        </span>
      </div>
      <DealSwarm className="mt-8" />
    </Frame>
  )
}

export function SpecQuotaPacing() {
  return (
    <Frame center>
      <QuotaPacing />
    </Frame>
  )
}

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'stage-flow': SpecStageFlow,
  'deal-swarm': SpecDealSwarm,
  'quota-pacing': SpecQuotaPacing,
}
