import type { ReactNode } from 'react'
import { Metric } from '@/components/ui'
import { FocusPunchcard } from '@/dashboards/orbit/FocusPunchcard'
import { SprintDial } from '@/dashboards/orbit/SprintDial'
import { Frame } from './shared'

export function SpecFocusPunchcard() {
  return (
    <Frame center>
      <div className="mb-5 flex items-end justify-between">
        <Metric size="md" value="31.5h" label="deep work this week" />
      </div>
      <FocusPunchcard />
    </Frame>
  )
}

export function SpecSprintDial() {
  return (
    <Frame center className="items-center">
      <div className="flex flex-wrap items-end justify-center gap-10">
        {[
          [156, 'Scaled up'],
          [76, 'As drawn in Orbit'],
        ].map(([size, l]) => (
          <div key={l} className="flex flex-col items-center gap-3">
            <SprintDial value={0.71} size={size as number} />
            <span className="text-[12px] text-fg-3">{l}</span>
          </div>
        ))}
      </div>
    </Frame>
  )
}

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'focus-punchcard': SpecFocusPunchcard,
  'sprint-dial': SpecSprintDial,
}
