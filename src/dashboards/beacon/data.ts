import { seeded } from '@/lib/format'

/* ------------------------------------------------------------------ */
/*  Beacon · Free trial activation — deterministic, consistent data   */
/* ------------------------------------------------------------------ */

export const SERIF = "'Iowan Old Style', 'Charter', 'Palatino', Georgia, ui-serif, serif"
export const MONO = "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, monospace"

/** 58 daily columns ending yesterday (26 Nov 2026). */
export const DAYS = 58
export const LAUNCH = 34 // Welcome flow v2 shipped on this column
const END = new Date(2026, 10, 26)

export const dates = Array.from({ length: DAYS }, (_, i) => {
  const d = new Date(END)
  d.setDate(END.getDate() - (DAYS - 1 - i))
  return d
})

const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const wk = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const dayLabel = (i: number) => `${mon[dates[i].getMonth()]} ${dates[i].getDate()}`
export const dayLong = (i: number) => `${wk[dates[i].getDay()]}, ${dayLabel(i)}`

const rnd = seeded(61)

/** Revenue from newly activated accounts, per day ($). */
export const total = dates.map((d, i) => {
  const dow = d.getDay()
  const weekend = dow === 0 || dow === 6 ? 0.46 : dow === 1 ? 0.92 : 1
  const lift = i >= LAUNCH ? 1.22 + (i - LAUNCH) * 0.006 : 1
  const base = 128_000 + Math.sin(i / 5.5) * 18_000
  return Math.round(base * weekend * lift * (0.82 + rnd() * 0.36))
})

/** Portion influenced by Beacon flows ($). Last 30 days sum to exactly $780K. */
const rawImpact = total.map((t, i) => t * (i >= LAUNCH ? 0.205 + rnd() * 0.05 : 0.085 + rnd() * 0.03))
const last30 = rawImpact.slice(DAYS - 30).reduce((a, b) => a + b, 0)
export const impact = rawImpact.map((v) => Math.round((v * 780_000) / last30))

export const GOAL = 180_000

/* Activation journey ------------------------------------------------ */

export const journey = [
  { id: 'signup', label: 'Signed up', users: 24_180, reason: '' },
  { id: 'setup', label: 'Completed setup', users: 20_940, reason: 'Skipped workspace setup' },
  { id: 'project', label: 'Created first project', users: 18_310, reason: 'No template matched' },
  { id: 'invite', label: 'Invited a teammate', users: 16_480, reason: 'Solo evaluators' },
  { id: 'active', label: 'Activated', users: 15_612, reason: 'Stalled before 3rd session' },
]

/* Attribution -------------------------------------------------------- */

export const attribution = [
  { name: 'Welcome flow v2', kind: 'flow', status: 'Running', count: 5_412, impact: 270_660, trend: [12, 14, 13, 18, 22, 27, 31, 34] },
  { name: 'Setup checklist', kind: 'checklist', status: 'Running', count: 4_590, impact: 229_320, trend: [20, 22, 21, 23, 25, 24, 27, 29] },
  { name: 'Product tour: Core features', kind: 'tour', status: 'Active', count: 3_716, impact: 185_640, trend: [24, 23, 25, 22, 24, 23, 24, 24] },
  { name: 'Nudge: Invite team', kind: 'nudge', status: 'Active', count: 1_894, impact: 94_380, trend: [4, 5, 7, 8, 9, 11, 12, 12] },
] as const

export const attributionTotal = attribution.reduce((a, r) => a + r.count, 0) // 15,612
