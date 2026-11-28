import type { ReactNode } from 'react'
import { RadialClock } from '@/dashboards/fieldstone/RadialClock'
import { HexMap } from '@/dashboards/fieldstone/HexMap'
import { ProductGrid } from '@/dashboards/fieldstone/ProductGrid'
import { KpiRow as FieldstoneKpis } from '@/dashboards/fieldstone/Kpis'

export const SpecRadialClock = RadialClock

export const SpecHexMap = HexMap

export const SpecProductGrid = ProductGrid

export const SpecFieldstoneKpis = FieldstoneKpis

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'radial-clock': SpecRadialClock,
  'product-grid': SpecProductGrid,
  'hex-map': SpecHexMap,
  'fieldstone-kpis': SpecFieldstoneKpis,
}
