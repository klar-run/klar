import { createContext, useContext } from 'react'

/* Compare-to-previous-period toggle is shared by the top bar, KPIs and charts. */
export const CompareContext = createContext<{ compare: boolean; setCompare: (v: boolean) => void }>({
  compare: true,
  setCompare: () => {},
})
export const useCompare = () => useContext(CompareContext).compare

/** $K formatter: 52.4 → $52.4K, 742.9 → $742.9K */
export const k = (n: number, digits = 1) => `$${n.toFixed(digits)}K`
export const pct = (n: number, digits = 1) => `${(n * 100).toFixed(digits)}%`
export const x = (n: number, digits = 2) => `${n.toFixed(digits)}×`
