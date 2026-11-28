/* ------------------------------------------------------------------ */
/*  Halo · Solène Q4 holiday push. All numbers are internally         */
/*  consistent: campaign sums = channel totals = KPI totals.          */
/*  Reporting window: last 30 days, Oct 29 – Nov 27, 2026.            */
/* ------------------------------------------------------------------ */

export type ChannelId = 'search' | 'social' | 'creators' | 'video' | 'email' | 'affiliates'

export interface Channel {
  id: ChannelId
  name: string
  short: string
  color: string
}

export const channels: Channel[] = [
  { id: 'search', name: 'Paid search', short: 'Search', color: 'var(--sky)' },
  { id: 'social', name: 'Paid social', short: 'Social', color: 'var(--violet)' },
  { id: 'creators', name: 'Creators', short: 'Creators', color: 'var(--pink)' },
  { id: 'video', name: 'Video / CTV', short: 'Video', color: 'var(--amber)' },
  { id: 'email', name: 'Email & SMS', short: 'Email', color: 'var(--teal)' },
  { id: 'affiliates', name: 'Affiliates', short: 'Affiliates', color: 'var(--blue)' },
]

export const channelById = Object.fromEntries(channels.map((c) => [c.id, c])) as Record<ChannelId, Channel>

/** Campaign results over the last 30 days ($K). */
export interface Campaign {
  id: string
  name: string
  short: string
  channel: ChannelId
  spend: number
  revenue: number
  orders: number
}

export const campaigns: Campaign[] = [
  { id: 'brand', name: 'Brand search · Solène', short: 'Brand search', channel: 'search', spend: 12.8, revenue: 98.6, orders: 1342 },
  { id: 'vitc', name: 'Non-brand · Vitamin C serum', short: 'Vitamin C non-brand', channel: 'search', spend: 22.0, revenue: 92.3, orders: 1108 },
  { id: 'shop', name: 'Shopping · Holiday bundles', short: 'Shopping bundles', channel: 'search', spend: 17.6, revenue: 60.6, orders: 642 },
  { id: 'glow', name: 'Glow Ritual · Reels', short: 'Glow Ritual Reels', channel: 'social', spend: 19.6, revenue: 89.6, orders: 1096 },
  { id: 'advent', name: 'Advent gift sets · Carousel', short: 'Advent carousel', channel: 'social', spend: 14.6, revenue: 49.0, orders: 452 },
  { id: 'prosp', name: 'Prospecting · Broad 25–44', short: 'Broad prospecting', channel: 'social', spend: 14.4, revenue: 21.8, orders: 284 },
  { id: 'seed', name: 'Creator seeding · Barrier cream', short: 'Barrier cream seeding', channel: 'creators', spend: 10.2, revenue: 59.2, orders: 702 },
  { id: 'ugc', name: 'UGC whitelisting · Serum', short: 'UGC whitelisting', channel: 'creators', spend: 21.6, revenue: 61.6, orders: 756 },
  { id: 'ctv', name: 'CTV · “Skin, in season”', short: 'CTV Skin, in season', channel: 'video', spend: 21.2, revenue: 32.1, orders: 361 },
  { id: 'yt', name: 'YouTube pre-roll · Cleanser', short: 'YouTube pre-roll', channel: 'video', spend: 6.1, revenue: 22.5, orders: 298 },
  { id: 'vip', name: 'Early access · VIP list', short: 'VIP early access', channel: 'email', spend: 3.8, revenue: 41.2, orders: 498 },
  { id: 'winback', name: 'Winback · 90-day lapsed', short: 'Winback 90-day', channel: 'email', spend: 5.3, revenue: 35.2, orders: 431 },
  { id: 'guides', name: 'Affiliate · Gift guides', short: 'Gift guides', channel: 'affiliates', spend: 7.2, revenue: 52.8, orders: 588 },
  { id: 'loyal', name: 'Loyalty partners', short: 'Loyalty partners', channel: 'affiliates', spend: 7.8, revenue: 26.4, orders: 322 },
]

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const r1 = (n: number) => Math.round(n * 10) / 10

export const channelTotals = channels.map((c) => {
  const cs = campaigns.filter((k) => k.channel === c.id)
  const spend = r1(sum(cs.map((k) => k.spend)))
  const revenue = r1(sum(cs.map((k) => k.revenue)))
  return { ...c, spend, revenue, roas: revenue / spend }
})

export const totals = {
  spend: r1(sum(channelTotals.map((c) => c.spend))), // 184.2
  revenue: r1(sum(channelTotals.map((c) => c.revenue))), // 742.9
}
export const blendedRoas = totals.revenue / totals.spend // 4.03
export const targetRoas = 3.5
export const medianSpend = (() => {
  const s = campaigns.map((c) => c.spend).sort((a, b) => a - b)
  const m = s.length / 2
  return s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2
})() // 13.6

/* ---------------- Sankey: channel → product line ---------------- */

export type ProductId = 'serums' | 'cleansers' | 'moisturizers' | 'bundles'
export const products: { id: ProductId; name: string; hero: string }[] = [
  { id: 'serums', name: 'Serums', hero: 'Vitamin C 15%' },
  { id: 'cleansers', name: 'Cleansers', hero: 'Cloud foam' },
  { id: 'moisturizers', name: 'Moisturizers', hero: 'Barrier cream' },
  { id: 'bundles', name: 'Gift sets & bundles', hero: 'Advent 12-day' },
]

/** Share of each channel's attributed revenue by product line (rows sum to 1). */
const productMix: Record<ChannelId, [number, number, number, number]> = {
  search: [0.42, 0.18, 0.22, 0.18],
  social: [0.36, 0.14, 0.2, 0.3],
  creators: [0.48, 0.1, 0.27, 0.15],
  video: [0.3, 0.22, 0.18, 0.3],
  email: [0.28, 0.12, 0.18, 0.42],
  affiliates: [0.25, 0.1, 0.15, 0.5],
}

export const flows = channelTotals.flatMap((c) =>
  products.map((p, i) => ({ from: c.id, to: p.id, value: c.revenue * productMix[c.id][i] })),
)
export const productTotals = products.map((p) => ({
  ...p,
  revenue: sum(flows.filter((f) => f.to === p.id).map((f) => f.value)),
}))

/* ---------------- Daily series (Oct 29 – Nov 27) ---------------- */

const startDay = new Date(2026, 9, 29)
export const days = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(startDay)
  d.setDate(d.getDate() + i)
  return d
})
const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const dayLabel = (d: Date) => `${mon[d.getMonth()]} ${d.getDate()}`

const normalize = (xs: number[], total: number) => {
  const s = sum(xs)
  return xs.map((x) => (x / s) * total)
}

// Revenue $K/day — Halloween dip, advent launch, push start, VIP early access, Black Friday (so far).
export const dailyRevenue = normalize(
  [17.8, 18.6, 16.9, 15.8, 17.2, 21.4, 22.6, 21.1, 20.4, 18.9, 19.6, 21.0, 24.8, 26.1, 25.3, 24.2, 22.7, 23.9, 25.6, 26.4, 33.8, 31.2, 27.5, 25.1, 26.0, 27.4, 28.9, 30.6, 29.8, 41.5],
  totals.revenue,
)
export const dailySpend = normalize(
  [4.6, 4.7, 4.4, 4.2, 4.5, 5.3, 5.5, 5.4, 5.2, 4.9, 5.0, 5.3, 6.6, 6.9, 6.8, 6.5, 6.2, 6.4, 6.7, 6.9, 7.8, 7.4, 6.9, 6.6, 6.8, 7.1, 7.4, 7.8, 7.6, 9.2],
  totals.spend,
)
// Previous period (Sep 29 – Oct 28): flatter, no holiday tailwind.
export const prevRevenue = normalize(
  [19.4, 20.1, 21.3, 20.6, 18.2, 17.6, 19.9, 20.8, 21.4, 20.2, 19.1, 17.4, 18.8, 20.3, 21.6, 22.1, 21.0, 19.6, 18.4, 19.9, 21.2, 22.4, 21.8, 20.6, 19.2, 18.6, 20.4, 21.5, 22.0, 21.3],
  612.4,
)

export const events = [
  { index: 5, label: 'Advent sets live', short: 'Advent' },
  { index: 12, label: 'Holiday push starts', short: 'Push' },
  { index: 20, label: 'VIP early access', short: 'VIP' },
  { index: 29, label: 'Black Friday', short: 'BF' },
]

/* ---------------- KPIs ---------------- */

export const prev = { spend: 158.9, revenue: 612.4, newCustomers: 3820 }
export const newCustomers = 4836
export const cac = (totals.spend * 1000) / newCustomers // 38.09
export const prevCac = (prev.spend * 1000) / prev.newCustomers // 41.60
export const newByChannel: Record<ChannelId, number> = {
  search: 1412,
  social: 1208,
  creators: 806,
  video: 402,
  email: 318,
  affiliates: 690,
}
export const weeklyCac = [
  { w: 'Oct 29', v: 44.2 },
  { w: 'Nov 5', v: 41.8 },
  { w: 'Nov 12', v: 39.6 },
  { w: 'Nov 19', v: 37.4 },
  { w: 'Nov 26', v: 36.1 },
]
export const monthlyPlan = 205

/* ---------------- Holiday push budgets (Nov 10 – Dec 21) ---------------- */

export const push = { day: 18, of: 42, start: 'Nov 10', end: 'Dec 21' }
export const pacing: { channel: ChannelId; budget: number; planned: number; actual: number }[] = [
  { channel: 'search', budget: 88, planned: 38.5, actual: 41.2 },
  { channel: 'social', budget: 82, planned: 36.0, actual: 37.9 },
  { channel: 'creators', budget: 54, planned: 24.0, actual: 21.1 },
  { channel: 'video', budget: 46, planned: 20.5, actual: 21.4 },
  { channel: 'email', budget: 14, planned: 6.2, actual: 6.0 },
  { channel: 'affiliates', budget: 28, planned: 12.0, actual: 11.3 },
]

/* ---------------- Flight plan, Oct 1 – Dec 31 ---------------- */

export type FlightStatus = 'live' | 'scheduled' | 'ended' | 'over'
export interface Flight {
  name: string
  channel: ChannelId
  start: [number, number] // [month 10..12, day]
  end: [number, number]
  budget: number
  spent: number
  status: FlightStatus
  owner: string
}

export const flights: Flight[] = [
  { name: 'Brand search · Solène', channel: 'search', start: [10, 1], end: [12, 31], budget: 42, spent: 30.1, status: 'live', owner: 'Inès Morel' },
  { name: 'Creator seeding · Barrier cream', channel: 'creators', start: [10, 6], end: [11, 22], budget: 26, spent: 25.4, status: 'ended', owner: 'Amara Diallo' },
  { name: 'Non-brand · Vitamin C serum', channel: 'search', start: [10, 14], end: [12, 20], budget: 58, spent: 36.2, status: 'live', owner: 'Inès Morel' },
  { name: 'Glow Ritual · Reels', channel: 'social', start: [10, 20], end: [12, 14], budget: 56, spent: 41.6, status: 'over', owner: 'Theo Laurent' },
  { name: 'Advent gift sets · Carousel', channel: 'social', start: [11, 3], end: [12, 21], budget: 36, spent: 15.8, status: 'live', owner: 'Theo Laurent' },
  { name: 'CTV · “Skin, in season”', channel: 'video', start: [11, 10], end: [12, 21], budget: 46, spent: 21.4, status: 'live', owner: 'Ingrid Sørensen' },
  { name: 'Affiliate · Gift guides', channel: 'affiliates', start: [11, 10], end: [12, 18], budget: 22, spent: 9.6, status: 'live', owner: 'Sofia Brandt' },
  { name: 'Early access · VIP list', channel: 'email', start: [11, 18], end: [11, 26], budget: 4, spent: 3.8, status: 'ended', owner: 'Lena Okafor' },
  { name: 'Black Friday · Sitewide 25%', channel: 'social', start: [11, 27], end: [12, 1], budget: 38, spent: 6.9, status: 'live', owner: 'Theo Laurent' },
  { name: 'Winback · 90-day lapsed', channel: 'email', start: [12, 2], end: [12, 23], budget: 8, spent: 0, status: 'scheduled', owner: 'Lena Okafor' },
  { name: 'Last-minute gifting · Shopping', channel: 'search', start: [12, 8], end: [12, 20], budget: 24, spent: 0, status: 'scheduled', owner: 'Inès Morel' },
]

export const milestones = [
  { at: [11, 27] as [number, number], label: 'Black Friday', short: 'BF' },
  { at: [11, 30] as [number, number], label: 'Cyber Monday', short: 'CM' },
  { at: [12, 18] as [number, number], label: 'Last ship day', short: 'Ship' },
]
export const today: [number, number] = [11, 27]

/** Day of quarter (0-based) for [month, day] with Oct 1 = 0. */
export const dayOfQ = ([m, d]: [number, number]) => (m === 10 ? 0 : m === 11 ? 31 : 61) + d - 1
export const quarterDays = 92

/* ---------------- Creatives ---------------- */

export type ThumbKind = 'dropper' | 'jar' | 'gift' | 'foam'
export interface Creative {
  name: string
  product: string
  channel: ChannelId
  format: string
  duration?: string
  thumb: ThumbKind
  hook: number // % 3-second view rate
  ctr: number // %
  cpa: number // $
  spend: number // $K
  hold: number[] // retention curve 0..1
  badge?: { label: string; tone: 'green' | 'amber' | 'red' | 'violet' }
}

export const benchmarks = { hook: 30, ctr: 1.5, cpa: 42 }

export const creatives: Creative[] = [
  { name: 'Golden hour dropper', product: 'Vitamin C serum 15%', channel: 'social', format: 'Reel 9:16', duration: '0:15', thumb: 'dropper', hook: 41.2, ctr: 2.8, cpa: 31.4, spend: 14.6, hold: [1, 0.74, 0.58, 0.49, 0.44, 0.4, 0.37, 0.35], badge: { label: 'Top performer', tone: 'green' } },
  { name: 'Barrier cream, unboxed', product: 'Barrier repair cream', channel: 'creators', format: 'UGC 9:16', duration: '0:22', thumb: 'jar', hook: 36.4, ctr: 2.1, cpa: 34.9, spend: 9.8, hold: [1, 0.7, 0.52, 0.45, 0.4, 0.36, 0.33, 0.31] },
  { name: 'Twelve days of glow', product: 'Advent gift set', channel: 'social', format: 'Carousel · 5 cards', thumb: 'gift', hook: 22.1, ctr: 1.6, cpa: 44.2, spend: 11.2, hold: [1, 0.62, 0.41, 0.3, 0.24, 0.2, 0.18, 0.17], badge: { label: 'Fatigue · freq 4.1', tone: 'amber' } },
  { name: 'Cloud foam, macro', product: 'Cloud foam cleanser', channel: 'video', format: 'Bumper 16:9', duration: '0:06', thumb: 'foam', hook: 28.7, ctr: 0.9, cpa: 52.8, spend: 6.4, hold: [1, 0.81, 0.69, 0.6, 0.55, 0.51, 0.48, 0.46], badge: { label: 'Above target CPA', tone: 'red' } },
]
