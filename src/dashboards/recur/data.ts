/* Fieldnote · November 2026 revenue book. All figures in $K MRR unless noted.
   Everything here reconciles: bridge → plan mix → plan flow → KPIs. */

export const START_MRR = 451.9
export const END_MRR = 482.6

export type BridgeKind = 'total' | 'up' | 'down'
export interface BridgeStep {
  key: string
  label: string
  value: number
  kind: BridgeKind
  accounts: number
  note: string
}

export const bridge: BridgeStep[] = [
  { key: 'start', label: 'Oct MRR', value: START_MRR, kind: 'total', accounts: 362, note: 'Closed Oct 31' },
  { key: 'new', label: 'New', value: 28.4, kind: 'up', accounts: 31, note: 'Largest: Copperline Bio · $3.2K' },
  { key: 'expansion', label: 'Expansion', value: 19.7, kind: 'up', accounts: 46, note: 'Seat adds drove 71%' },
  { key: 'reactivation', label: 'Reactivation', value: 2.1, kind: 'up', accounts: 3, note: 'Win-back campaign' },
  { key: 'contraction', label: 'Contraction', value: -7.8, kind: 'down', accounts: 18, note: 'Seat trims after Q3 hiring freeze' },
  { key: 'churn', label: 'Churn', value: -11.7, kind: 'down', accounts: 7, note: '4 of 7 were Starter' },
  { key: 'end', label: 'Nov MRR', value: END_MRR, kind: 'total', accounts: 389, note: 'Books close Dec 4' },
]

/* ---------------- plans ---------------- */

export type PlanKey = 'starter' | 'growth' | 'scale' | 'enterprise'
export const planColor: Record<PlanKey | 'churned', string> = {
  starter: 'color-mix(in oklab, var(--violet) 38%, var(--sky))',
  growth: 'var(--violet)',
  scale: 'color-mix(in oklab, var(--violet) 52%, var(--pink))',
  enterprise: 'color-mix(in oklab, var(--violet) 62%, var(--fg))',
  churned: 'var(--red)',
}

export const plans: { key: PlanKey; label: string; price: string; mrr: number; oct: number; accounts: number }[] = [
  { key: 'starter', label: 'Starter', price: '$12 / seat', mrr: 41.8, oct: 44.6, accounts: 142 },
  { key: 'growth', label: 'Growth', price: '$24 / seat', mrr: 128.4, oct: 131.2, accounts: 151 },
  { key: 'scale', label: 'Scale', price: '$38 / seat', mrr: 176.3, oct: 168.9, accounts: 74 },
  { key: 'enterprise', label: 'Enterprise', price: 'Annual contract', mrr: 136.1, oct: 107.2, accounts: 22 },
]

/* Plan flow: October MRR of each account, grouped by Oct plan → Nov plan. */
export type FlowTarget = PlanKey | 'churned'
export const flows: { from: PlanKey; to: FlowTarget; value: number; accounts: number }[] = [
  { from: 'starter', to: 'starter', value: 37.2, accounts: 118 },
  { from: 'starter', to: 'growth', value: 4.9, accounts: 14 },
  { from: 'starter', to: 'churned', value: 2.5, accounts: 4 },
  { from: 'growth', to: 'starter', value: 2.6, accounts: 6 },
  { from: 'growth', to: 'growth', value: 113.4, accounts: 124 },
  { from: 'growth', to: 'scale', value: 10.8, accounts: 9 },
  { from: 'growth', to: 'churned', value: 4.4, accounts: 2 },
  { from: 'scale', to: 'growth', value: 3.1, accounts: 3 },
  { from: 'scale', to: 'scale', value: 152.6, accounts: 61 },
  { from: 'scale', to: 'enterprise', value: 8.4, accounts: 2 },
  { from: 'scale', to: 'churned', value: 4.8, accounts: 1 },
  { from: 'enterprise', to: 'scale', value: 2.4, accounts: 1 },
  { from: 'enterprise', to: 'enterprise', value: 104.8, accounts: 17 },
]

/* ---------------- 12-month MRR history ---------------- */

const months = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']
const mrr = [318.2, 331.0, 340.6, 352.9, 366.4, 374.8, 389.5, 403.1, 418.7, 433.0, 451.9, 482.6]
const lost = [12.1, 11.4, 14.2, 12.8, 13.1, 16.9, 13.4, 14.8, 14.1, 15.7, 16.2, 19.5]
const prevNov = 306.9

export const history = months.map((m, i) => {
  const net = +(mrr[i] - (i ? mrr[i - 1] : prevNov)).toFixed(1)
  return {
    month: m,
    year: i === 0 ? 2025 : 2026,
    mrr: mrr[i],
    lost: lost[i],
    gained: +(net + lost[i]).toFixed(1),
    net,
  }
})

/* ---------------- cohorts ---------------- */

export const cohortLabels = ['Dec 25', 'Jan 26', 'Feb 26', 'Mar 26', 'Apr 26', 'May 26', 'Jun 26', 'Jul 26', 'Aug 26', 'Sep 26', 'Oct 26', 'Nov 26']
export const cohortSizes = [27, 29, 24, 31, 33, 26, 35, 30, 34, 32, 36, 31]

const curve = [100, 94, 91, 92, 95, 98, 101, 104, 107, 110, 113, 116]
// Hand-set offsets per cohort (pts): Mar and Jun cohorts are the strong ones; May is weak.
const bias = [-3, -1, -2, 3, 0, -5, 5, 1, 2, 3, 4, 0]
const wobble = [0, 1.2, -0.8, 0.6, -1.1, 0.9, -0.4, 1.3, -0.7, 0.5, -1.2, 0.8]

/** Net MRR retention, % of month-0 MRR. cohorts[i][m] for m <= 11 - i. */
export const cohorts: number[][] = cohortLabels.map((_, i) =>
  Array.from({ length: 12 - i }, (_, m) => {
    if (m === 0) return 100
    const v = curve[m] + bias[i] * Math.min(1, m / 4) + wobble[(i + m) % wobble.length]
    return Math.round(v)
  }),
)

export const cohortAverage: number[] = Array.from({ length: 12 }, (_, m) => {
  const col = cohorts.filter((r) => r.length > m).map((r) => r[m])
  return Math.round(col.reduce((a, b) => a + b, 0) / col.length)
})

/* ---------------- accounts ---------------- */

export interface Account {
  name: string
  segment: string
  plan: PlanKey
  mrr: number
  delta: number
  seats: number
  seatCap: number
  health: number
  renewal: string
  renewalDays: number
  hue: number
  glyph: string
}

export const accounts: Account[] = [
  { name: 'Halvorsen Research', segment: 'Market research · Oslo', plan: 'enterprise', mrr: 14.8, delta: 2.1, seats: 412, seatCap: 450, health: 92, renewal: 'Mar 14, 2027', renewalDays: 107, hue: 262, glyph: 'H' },
  { name: 'Copperline Bio', segment: 'Life sciences · Boston', plan: 'enterprise', mrr: 12.2, delta: 3.2, seats: 318, seatCap: 400, health: 88, renewal: 'Nov 2, 2027', renewalDays: 340, hue: 24, glyph: 'C' },
  { name: 'Vireo Insight Group', segment: 'UX research · Toronto', plan: 'enterprise', mrr: 9.6, delta: 0, seats: 244, seatCap: 260, health: 74, renewal: 'Jan 9, 2027', renewalDays: 43, hue: 152, glyph: 'V' },
  { name: 'Saltmarsh Analytics', segment: 'Policy research · Leeds', plan: 'scale', mrr: 8.9, delta: -0.6, seats: 236, seatCap: 300, health: 51, renewal: 'Dec 18, 2026', renewalDays: 21, hue: 200, glyph: 'S' },
  { name: 'Bramble & Finch', segment: 'Brand strategy · Austin', plan: 'scale', mrr: 7.4, delta: 1.4, seats: 196, seatCap: 200, health: 83, renewal: 'Jun 30, 2027', renewalDays: 215, hue: 330, glyph: 'B' },
  { name: 'Ostrava Field Lab', segment: 'Academic · Prague', plan: 'enterprise', mrr: 6.1, delta: 0, seats: 160, seatCap: 220, health: 66, renewal: 'Feb 1, 2027', renewalDays: 66, hue: 45, glyph: 'O' },
]

/** Share of MRR held by the top N accounts (sorted by MRR). */
export const concentration = [
  { top: 1, share: 3.1 },
  { top: 5, share: 11.0 },
  { top: 10, share: 16.8 },
  { top: 25, share: 31.5 },
  { top: 50, share: 46.2 },
  { top: 100, share: 64.9 },
  { top: 200, share: 86.3 },
  { top: 389, share: 100 },
]
