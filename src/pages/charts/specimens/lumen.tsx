import type { ReactNode } from 'react'
import { HexFunnel } from '@/dashboards/lumen/HexFunnel'
import { LeadSources } from '@/dashboards/lumen/LeadSources'
import { ConversionCard } from '@/dashboards/lumen/panels'
import { Frame } from './shared'

export function SpecHexFunnel() {
  return (
    <Frame center>
      <HexFunnel />
    </Frame>
  )
}

export const SpecLeadSources = LeadSources

export const SpecConversion = ConversionCard

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'hex-funnel': SpecHexFunnel,
  'lead-sources': SpecLeadSources,
  'conversion-columns': SpecConversion,
}
