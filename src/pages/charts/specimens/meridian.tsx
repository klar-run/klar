import type { ReactNode } from 'react'
import { useState } from 'react'
import { LaneMap } from '@/dashboards/meridian/LaneMap'
import { DwellTimeline } from '@/dashboards/meridian/DwellTimeline'
import { KpiStrip as MeridianKpis } from '@/dashboards/meridian/Kpis'
import { DwellRidges } from '@/dashboards/meridian/Panels'
import { Frame } from './shared'

export function SpecLaneMap() {
  const [hover, setHover] = useState<string | null>(null)
  return (
    <Frame className="p-0 overflow-hidden">
      <LaneMap hover={hover} onHover={setHover} />
    </Frame>
  )
}

export function SpecDwellTimeline() {
  return (
    <Frame>
      <DwellTimeline />
    </Frame>
  )
}

export const SpecDwellRidges = DwellRidges

export const SpecMeridianKpis = MeridianKpis

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'dwell-ridges': SpecDwellRidges,
  'dwell-timeline': SpecDwellTimeline,
  'lane-map': SpecLaneMap,
  'meridian-kpis': SpecMeridianKpis,
}
