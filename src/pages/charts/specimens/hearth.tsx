import type { ReactNode } from 'react'
import { CashflowCalendar } from '@/dashboards/hearth/CashflowCalendar'
import { SpendRings } from '@/dashboards/hearth/SpendRings'
import { SavingsProjection } from '@/dashboards/hearth/Projection'

export const SpecCashflowCalendar = CashflowCalendar

export const SpecSpendRings = SpendRings

export const SpecSavingsProjection = SavingsProjection

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'savings-projection': SpecSavingsProjection,
  'cashflow-calendar': SpecCashflowCalendar,
  'spend-rings': SpecSpendRings,
}
