import { seeded } from '@/lib/format'

/* Cadence · Enterprise team · Q4 FY26 (Oct 1 – Dec 31). Today: Nov 27, day 58 of 92. */

export const QUOTA = 5.0 // $M
export const CLOSED = 3.6 // $M
export const ELAPSED = 58 / 92 // 0.63

export type StageKey = 'prospecting' | 'discovery' | 'demo' | 'proposal' | 'negotiation' | 'won'

/** reached = $M that entered the stage this quarter; open = $M sitting there now; lost = $M lost from it. */
export const stages: { key: StageKey; label: string; open: number; deals: number; lost: number; lostDeals: number; reached: number }[] = [
  { key: 'prospecting', label: 'Prospecting', open: 3.4, deals: 52, lost: 4.8, lostDeals: 41, reached: 25.0 },
  { key: 'discovery', label: 'Discovery', open: 3.0, deals: 41, lost: 1.9, lostDeals: 19, reached: 16.8 },
  { key: 'demo', label: 'Demo', open: 2.5, deals: 30, lost: 1.1, lostDeals: 11, reached: 11.9 },
  { key: 'proposal', label: 'Proposal', open: 2.0, deals: 21, lost: 0.5, lostDeals: 5, reached: 8.3 },
  { key: 'negotiation', label: 'Negotiation', open: 1.5, deals: 12, lost: 0.7, lostDeals: 8, reached: 5.8 },
  { key: 'won', label: 'Closed won', open: 3.6, deals: 31, lost: 0, lostDeals: 0, reached: 3.6 },
]

export const stageColor: Record<StageKey, string> = {
  prospecting: 'color-mix(in oklab, var(--accent) 28%, var(--surface-4))',
  discovery: 'color-mix(in oklab, var(--accent) 46%, var(--surface-4))',
  demo: 'color-mix(in oklab, var(--accent) 64%, var(--surface-4))',
  proposal: 'color-mix(in oklab, var(--accent) 82%, var(--surface-4))',
  negotiation: 'var(--accent)',
  won: 'var(--green)',
}

/* ---------------- reps ---------------- */

export interface Rep {
  name: string
  role: string
  quota: number // $M
  closed: number // $M
  weekly: number[] // $K booked per week, W1–W9
  photo?: boolean
}

export const reps: Rep[] = [
  { name: 'Amara Osei', role: 'Strategic AE · EMEA', quota: 1.0, closed: 0.94, weekly: [40, 0, 120, 85, 160, 90, 140, 115, 190], photo: true },
  { name: 'Lukas Brenner', role: 'Enterprise AE · DACH', quota: 0.9, closed: 0.71, weekly: [0, 60, 45, 110, 70, 95, 160, 40, 130] },
  { name: 'Hana Kobayashi', role: 'Enterprise AE · APAC', quota: 0.7, closed: 0.53, weekly: [25, 30, 0, 70, 95, 40, 85, 120, 65], photo: true },
  { name: 'Priya Natarajan', role: 'Enterprise AE · US East', quota: 0.9, closed: 0.66, weekly: [55, 20, 40, 0, 130, 110, 60, 155, 90] },
  { name: 'Diego Salvatierra', role: 'Enterprise AE · LATAM', quota: 0.8, closed: 0.47, weekly: [0, 45, 30, 60, 0, 85, 50, 120, 80], photo: true },
  { name: 'Rory Callahan', role: 'Enterprise AE · US West', quota: 0.7, closed: 0.29, weekly: [20, 0, 35, 0, 60, 25, 0, 90, 60] },
]

/* ---------------- forecast by week ---------------- */

export const weeks = Array.from({ length: 13 }, (_, i) => {
  const d = new Date(2026, 9, 2 + i * 7) // Fridays from Oct 2
  return { label: `W${i + 1}`, date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }
})

/** Cumulative team bookings ($M) W1–W9, derived from the reps' weekly bookings. */
export const closedCum: number[] = []
for (let i = 0, run = 0; i < 9; i++) {
  run += reps.reduce((a, r) => a + r.weekly[i], 0)
  closedCum.push(+(run / 1000).toFixed(3))
}
const commitCum = [0.35, 0.62, 0.88, 1.05]
const bestCum = [0.15, 0.32, 0.55, 0.7]
const pipeCum = [0.1, 0.25, 0.4, 0.6]

export const forecast = weeks.map((w, i) => {
  const past = i < closedCum.length
  const f = i - closedCum.length
  return {
    ...w,
    past,
    current: i === closedCum.length - 1,
    closed: past ? closedCum[i] : CLOSED,
    commit: past ? 0 : commitCum[f],
    best: past ? 0 : bestCum[f],
    pipeline: past ? 0 : pipeCum[f],
    target: +((QUOTA * (i + 1)) / 13).toFixed(2),
  }
})

/* ---------------- open deals (beeswarm) ---------------- */

const accountsA = ['Kestrel', 'Aldermoor', 'Brightwater', 'Northcote', 'Halcyon', 'Ironbark', 'Silverline', 'Juniper', 'Larkspur', 'Wrenfield', 'Ostrander', 'Peregrine', 'Quarry Hill', 'Redfern', 'Stonebridge', 'Tamarack', 'Umber', 'Vantage Row', 'Westmere', 'Yarrow', 'Ashgrove', 'Blackthorn', 'Cobalt Bay', 'Dunmore']
const accountsB = ['Freight', 'Health', 'Logistics', 'Capital', 'Foods', 'Energy', 'Systems', 'Labs', 'Retail', 'Insurance', 'Mobility', 'Group']
const products = ['Platform rollout', 'Seat expansion', 'Analytics add-on', 'Multi-region', 'Renewal + upsell', 'Pilot to annual', 'Security tier', 'New business']
export const owners = reps.map((r) => r.name)

export type Risk = 'healthy' | 'watch' | 'risk'
export interface Deal {
  id: number
  name: string
  account: string
  owner: string
  stage: StageKey
  amount: number // $K
  days: number // in stage
  risk: Risk
}

function buildDeals(): Deal[] {
  const rnd = seeded(2026)
  const out: Deal[] = []
  let id = 0
  for (const s of stages) {
    if (s.key === 'won') continue
    // log-normal-ish weights, then scale so the stage sums to its open value
    const w = Array.from({ length: s.deals }, () => Math.exp(rnd() * 2.6))
    const sum = w.reduce((a, b) => a + b, 0)
    const stale = s.key === 'prospecting' ? 0.32 : s.key === 'discovery' ? 0.24 : 0.16
    for (let i = 0; i < s.deals; i++) {
      const amount = Math.round((w[i] / sum) * s.open * 1000)
      const days = Math.round(rnd() < stale ? 31 + rnd() * 40 : 1 + Math.pow(rnd(), 1.3) * 29)
      const acct = `${accountsA[Math.floor(rnd() * accountsA.length)]} ${accountsB[Math.floor(rnd() * accountsB.length)]}`
      const r = rnd()
      const risk: Risk = days > 30 ? (r < 0.55 ? 'risk' : 'watch') : r < 0.12 ? 'watch' : r < 0.17 ? 'risk' : 'healthy'
      out.push({
        id: id++,
        name: products[Math.floor(rnd() * products.length)],
        account: acct,
        owner: owners[Math.floor(rnd() * owners.length)],
        stage: s.key,
        amount: Math.max(12, amount),
        days,
        risk,
      })
    }
  }
  return out
}

export const deals = buildDeals()

/* ---------------- aside + table ---------------- */

export const atRisk = [
  { account: 'Aldermoor Health', deal: 'Multi-region rollout', amount: 480, stage: 'negotiation' as StageKey, owner: 'Priya Natarajan', score: 4, reasons: ['Champion left', 'No reply 12 days'], hue: 152 },
  { account: 'Kestrel Freight', deal: 'Platform rollout', amount: 410, stage: 'proposal' as StageKey, owner: 'Lukas Brenner', score: 4, reasons: ['Close date pushed 2×'], hue: 24 },
  { account: 'Ironbark Energy', deal: 'Security tier', amount: 365, stage: 'proposal' as StageKey, owner: 'Rory Callahan', score: 3, reasons: ['Legal review stalled', '38 days in stage'], hue: 200 },
  { account: 'Westmere Capital', deal: 'Seat expansion', amount: 290, stage: 'demo' as StageKey, owner: 'Diego Salvatierra', score: 3, reasons: ['No economic buyer'], hue: 262 },
  { account: 'Juniper Retail', deal: 'Pilot to annual', amount: 220, stage: 'negotiation' as StageKey, owner: 'Hana Kobayashi', score: 2, reasons: ['Competitor in deal'], hue: 330 },
]

export const recentDeals = [
  { account: 'Halcyon Logistics', deal: 'Renewal + upsell', amount: 640, stage: 'won' as StageKey, owner: 'Amara Osei', close: 'Nov 26', activity: 'Contract countersigned', when: '2h ago', prob: 100, hue: 280 },
  { account: 'Peregrine Mobility', deal: 'Platform rollout', amount: 520, stage: 'negotiation' as StageKey, owner: 'Lukas Brenner', close: 'Dec 12', activity: 'Redlines returned by legal', when: '5h ago', prob: 85, hue: 12 },
  { account: 'Brightwater Foods', deal: 'Analytics add-on', amount: 185, stage: 'proposal' as StageKey, owner: 'Hana Kobayashi', close: 'Dec 18', activity: 'Proposal v2 viewed 4×', when: 'Yesterday', prob: 60, hue: 190 },
  { account: 'Stonebridge Insurance', deal: 'Security tier', amount: 340, stage: 'demo' as StageKey, owner: 'Priya Natarajan', close: 'Jan 9', activity: 'Technical demo booked', when: 'Yesterday', prob: 35, hue: 230 },
  { account: 'Tamarack Systems', deal: 'New business', amount: 95, stage: 'discovery' as StageKey, owner: 'Rory Callahan', close: 'Jan 22', activity: 'Discovery call · 3 stakeholders', when: 'Nov 25', prob: 20, hue: 95 },
]
