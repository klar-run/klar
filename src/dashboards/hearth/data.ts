import { seeded } from '@/lib/format'

/* ------------------------------------------------------------------ */
/*  Hearth · Nyberg household, November 2026. Today is Nov 27.        */
/*  Income $6,450 = 4,800 payroll + 1,200 freelance + 450 rental.     */
/*  Spending $3,920 = sum of the five categories below and of every   */
/*  transaction listed in the calendar for Nov 1–27.                  */
/* ------------------------------------------------------------------ */

export const TODAY = 27

export type CatId = 'home' | 'groceries' | 'transport' | 'dining' | 'kids'

export const categories: { id: CatId; label: string; spent: number; limit: number; color: string }[] = [
  { id: 'home', label: 'Home & utilities', spent: 1929, limit: 2000, color: 'var(--accent)' },
  { id: 'groceries', label: 'Groceries', spent: 812, limit: 900, color: 'var(--teal)' },
  { id: 'transport', label: 'Transport', spent: 410, limit: 350, color: 'var(--orange)' },
  { id: 'dining', label: 'Dining & fun', spent: 349, limit: 450, color: 'var(--violet)' },
  { id: 'kids', label: 'Kids & school', spent: 420, limit: 600, color: 'var(--pink)' },
]

export interface Txn {
  day: number
  name: string
  amount: number
  cat?: CatId
  kind: 'out' | 'in' | 'bill'
}

/** Spread a category total over given days with seeded weights; cents reconcile exactly. */
function spread(total: number, days: number[], names: string[], cat: CatId, seed: number): Txn[] {
  const rnd = seeded(seed)
  const w = days.map(() => 0.6 + rnd())
  const sw = w.reduce((a, b) => a + b, 0)
  const cents = Math.round(total * 100)
  const parts = w.map((x) => Math.floor((x / sw) * cents))
  parts[parts.length - 1] += cents - parts.reduce((a, b) => a + b, 0)
  return days.map((day, i) => ({ day, name: names[i % names.length], amount: parts[i] / 100, cat, kind: 'out' as const }))
}

export const txns: Txn[] = [
  // fixed bills (paid)
  { day: 1, name: 'Mortgage · Cedar Home Loans', amount: 1840, cat: 'home', kind: 'bill' },
  { day: 5, name: 'Phone & fibre', amount: 89, cat: 'home', kind: 'bill' },
  { day: 12, name: 'Streaming bundle', amount: 24, cat: 'dining', kind: 'bill' },
  { day: 15, name: 'Car insurance', amount: 118, cat: 'transport', kind: 'bill' },
  // everyday spending
  ...spread(812, [1, 4, 8, 11, 15, 18, 22, 25, 27], ['Green Basket market', 'Corner bakery', 'Fresh Fold grocers'], 'groceries', 7),
  ...spread(292, [3, 10, 17, 24], ['Harbor fuel'], 'transport', 13),
  ...spread(325, [2, 7, 14, 21, 26], ['Olive & Fig brunch', 'Pizza night', 'Cinema · 4 tickets', 'Ice-cream parlour', 'Bowling alley'], 'dining', 21),
  ...spread(420, [6, 9, 13, 19, 23], ['School trip fee', 'Art supplies', 'Football boots', 'Piano lesson', 'Book fair'], 'kids', 29),
  // income
  { day: 7, name: 'Payroll · Astrid', amount: 2400, kind: 'in' },
  { day: 14, name: 'Illustration commission', amount: 1200, kind: 'in' },
  { day: 21, name: 'Payroll · Astrid', amount: 2400, kind: 'in' },
]

/** Bills due this month, for calendar dots. */
export const billsDue: { day: number; name: string; amount: number; status: 'paid' | 'overdue' | 'upcoming' }[] = [
  { day: 1, name: 'Mortgage', amount: 1840, status: 'paid' },
  { day: 5, name: 'Phone & fibre', amount: 89, status: 'paid' },
  { day: 12, name: 'Streaming bundle', amount: 24, status: 'paid' },
  { day: 15, name: 'Car insurance', amount: 118, status: 'paid' },
  { day: 20, name: 'Electric & gas', amount: 142.6, status: 'overdue' },
  { day: 30, name: "Kids' swim lessons", amount: 96, status: 'upcoming' },
]

/** Expected but not yet received. */
export const expected: { day: number; name: string; amount: number }[] = [{ day: 30, name: 'Garage rental', amount: 450 }]

/* ------------------------------------------------------------------ */
/*  Savings projections (monthly balances).                           */
/* ------------------------------------------------------------------ */

/** Jun 2026 → Jul 2027; index 5 = Nov 2026 (now). */
export const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul']

export const goals = {
  emergency: {
    label: 'Emergency fund',
    target: 10000,
    targetIndex: 12,
    targetLabel: "Jun '27",
    actual: [5200, 5650, 6180, 6900, 7720, 8400],
    monthly: 229,
    color: 'var(--violet)',
  },
  lisbon: {
    label: 'Lisbon trip',
    target: 5000,
    targetIndex: 13,
    targetLabel: "Jul '27",
    actual: [300, 620, 900, 1250, 1700, 2100],
    monthly: 363,
    color: 'var(--red)',
  },
  laptop: {
    label: "Maja's laptop",
    target: 2000,
    targetIndex: 6,
    targetLabel: "Dec '26",
    actual: [420, 700, 1010, 1300, 1560, 1820],
    monthly: 180,
    color: 'var(--green)',
  },
}
export type GoalId = keyof typeof goals
