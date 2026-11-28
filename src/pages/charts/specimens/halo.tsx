import type { ReactNode } from 'react'
import { SpendSankey } from '@/dashboards/halo/SpendSankey'
import { RoasBubbles } from '@/dashboards/halo/RoasBubbles'
import { FlightTimeline } from '@/dashboards/halo/FlightTimeline'
import { RevenueSpend } from '@/dashboards/halo/RevenueSpend'

export const SpecSpendSankey = SpendSankey

export const SpecRoasBubbles = RoasBubbles

export const SpecFlightTimeline = FlightTimeline

export const SpecRevenueSpend = RevenueSpend

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'spend-sankey': SpecSpendSankey,
  'revenue-spend': SpecRevenueSpend,
  'flight-timeline': SpecFlightTimeline,
  'roas-bubbles': SpecRoasBubbles,
}
