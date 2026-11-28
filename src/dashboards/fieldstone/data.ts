/* Fieldstone store data — Thursday, Nov 26 2026, 3:42 PM store time. */
import { seeded } from '@/lib/format'

export const NOW = { hour: 15, minute: 42 }

/** Orders per hour today (hour 15 is in progress). Sums to 214. */
export const ordersToday = [5, 3, 2, 1, 1, 2, 4, 8, 13, 18, 22, 24, 26, 25, 31, 29]
/** 4-week average orders for every hour of a Thursday. */
export const ordersAvg = [4, 2, 1, 1, 1, 1, 3, 6, 10, 14, 17, 19, 20, 19, 20, 21, 22, 24, 27, 30, 28, 22, 14, 8]

export const TOTAL_ORDERS = ordersToday.reduce((a, b) => a + b, 0) // 214
export const REVENUE = 18240
export const AOV = REVENUE / TOTAL_ORDERS // 85.23

/* ------------------------------------------------------------------ */
/*  Products                                                          */
/* ------------------------------------------------------------------ */
export type Shape = 'bud' | 'mug' | 'bowl' | 'tall' | 'plate' | 'pitcher'
export interface Product {
  name: string
  glaze: string
  shape: Shape
  price: number
  units: number
  stock: number
  capacity: number
  /** Backdrop + body tints (oklch hues). */
  bg: [string, string]
  body: [string, string]
  trend: number[]
}
const r = seeded(9)
const trend = (base: number, slope: number) => Array.from({ length: 14 }, (_, i) => base + slope * i + (r() - 0.5) * base * 0.5)

export const products: Product[] = [
  {
    name: 'Morning mug, set of 2', glaze: 'Oat speckle', shape: 'mug', price: 36, units: 212, stock: 340, capacity: 500,
    bg: ['oklch(0.95 0.025 80)', 'oklch(0.88 0.04 70)'], body: ['oklch(0.93 0.02 85)', 'oklch(0.74 0.04 70)'], trend: trend(12, 0.9),
  },
  {
    name: 'Dune bud vase', glaze: 'Sand matte', shape: 'bud', price: 42, units: 126, stock: 18, capacity: 220,
    bg: ['oklch(0.93 0.035 55)', 'oklch(0.84 0.06 50)'], body: ['oklch(0.84 0.06 55)', 'oklch(0.6 0.08 45)'], trend: trend(7, 0.5),
  },
  {
    name: 'Basalt serving bowl', glaze: 'Charcoal satin', shape: 'bowl', price: 88, units: 64, stock: 42, capacity: 120,
    bg: ['oklch(0.92 0.02 230)', 'oklch(0.82 0.03 235)'], body: ['oklch(0.5 0.015 250)', 'oklch(0.28 0.01 250)'], trend: trend(4, 0.2),
  },
  {
    name: 'Linen dinner set', glaze: 'Celadon', shape: 'plate', price: 96, units: 58, stock: 120, capacity: 160,
    bg: ['oklch(0.94 0.03 160)', 'oklch(0.85 0.05 165)'], body: ['oklch(0.88 0.05 165)', 'oklch(0.66 0.07 170)'], trend: trend(3.5, 0.15),
  },
  {
    name: 'Tide tall vase', glaze: 'Ocean drip', shape: 'tall', price: 124, units: 41, stock: 9, capacity: 80,
    bg: ['oklch(0.93 0.03 200)', 'oklch(0.82 0.05 205)'], body: ['oklch(0.66 0.08 205)', 'oklch(0.42 0.07 220)'], trend: trend(2.4, 0.12),
  },
  {
    name: 'Ember pitcher', glaze: 'Terracotta', shape: 'pitcher', price: 72, units: 49, stock: 76, capacity: 140,
    bg: ['oklch(0.94 0.03 30)', 'oklch(0.85 0.06 35)'], body: ['oklch(0.7 0.11 40)', 'oklch(0.5 0.11 35)'], trend: trend(3.6, -0.05),
  },
]

/* ------------------------------------------------------------------ */
/*  US hex cartogram (odd rows shifted right), revenue last 30 days.  */
/* ------------------------------------------------------------------ */
export const hexLayout: [string, number, number][] = [
  ['ME', 0, 10],
  ['AK', 1, 0], ['WI', 1, 5], ['VT', 1, 9], ['NH', 1, 10],
  ['WA', 2, 1], ['ID', 2, 2], ['MT', 2, 3], ['ND', 2, 4], ['MN', 2, 5], ['IL', 2, 6], ['MI', 2, 7], ['NY', 2, 9], ['MA', 2, 10],
  ['OR', 3, 1], ['NV', 3, 2], ['WY', 3, 3], ['SD', 3, 4], ['IA', 3, 5], ['IN', 3, 6], ['OH', 3, 7], ['PA', 3, 8], ['NJ', 3, 9], ['CT', 3, 10], ['RI', 3, 11],
  ['CA', 4, 1], ['UT', 4, 2], ['CO', 4, 3], ['NE', 4, 4], ['MO', 4, 5], ['KY', 4, 6], ['WV', 4, 7], ['VA', 4, 8], ['MD', 4, 9], ['DE', 4, 10],
  ['AZ', 5, 2], ['NM', 5, 3], ['KS', 5, 4], ['AR', 5, 5], ['TN', 5, 6], ['NC', 5, 7], ['SC', 5, 8], ['DC', 5, 9],
  ['OK', 6, 4], ['LA', 6, 5], ['MS', 6, 6], ['AL', 6, 7], ['GA', 6, 8],
  ['HI', 7, 0], ['TX', 7, 4], ['FL', 7, 9],
]

export const stateNames: Record<string, string> = {
  CA: 'California', NY: 'New York', TX: 'Texas', WA: 'Washington', IL: 'Illinois', MA: 'Massachusetts', FL: 'Florida',
  OR: 'Oregon', CO: 'Colorado', NJ: 'New Jersey', PA: 'Pennsylvania', GA: 'Georgia', VA: 'Virginia', NC: 'North Carolina',
  MN: 'Minnesota', AZ: 'Arizona', MI: 'Michigan', OH: 'Ohio', MD: 'Maryland', DC: 'Washington, D.C.',
}

/** Revenue in $K over the last 30 days. */
const known: Record<string, number> = {
  CA: 84.6, NY: 61.2, TX: 38.4, WA: 31.9, MA: 24.7, IL: 22.8, FL: 21.3, OR: 19.6, CO: 16.2, NJ: 14.9, PA: 13.1,
  GA: 11.8, VA: 11.2, NC: 10.4, MN: 9.6, AZ: 9.1, MI: 8.7, OH: 8.2, MD: 7.9, DC: 6.8,
}
const rs = seeded(31)
export const revenueByState: Record<string, number> = Object.fromEntries(
  hexLayout.map(([s]) => [s, known[s] ?? +(1.2 + rs() * 5.4).toFixed(1)]),
)
export const stateDelta: Record<string, number> = { CA: 8.2, NY: 12.6, TX: 4.1, WA: -2.3, MA: 15.4, IL: 6.7 }

/* ------------------------------------------------------------------ */
/*  Funnel, channels, orders                                          */
/* ------------------------------------------------------------------ */
export const funnel = [
  { k: 'Sessions', v: 6294 },
  { k: 'Product views', v: 3840 },
  { k: 'Add to cart', v: 1012 },
  { k: 'Checkout', v: 486 },
  { k: 'Purchase', v: TOTAL_ORDERS },
]

export const channels = [
  { k: 'Organic search', share: 31, color: 'var(--accent)', delta: 3.2 },
  { k: 'Email', share: 22, color: 'oklch(0.72 0.1 175)', delta: 9.8 },
  { k: 'Paid social', share: 18, color: 'oklch(0.7 0.09 60)', delta: -4.1 },
  { k: 'Direct', share: 15, color: 'oklch(0.62 0.05 240)', delta: 1.4 },
  { k: 'Referral', share: 8, color: 'oklch(0.72 0.08 20)', delta: 0.6 },
  { k: 'Marketplace', share: 6, color: 'oklch(0.8 0.02 90)', delta: -1.1 },
]

export type Status = 'Paid' | 'Fulfilled' | 'Shipped' | 'Pending' | 'Refunded'
export const orders: { id: string; who: string; city: string; items: number[]; total: number; status: Status; ago: string; returning: boolean }[] = [
  { id: 'FS-20481', who: 'Margot Ellis', city: 'Portland, OR', items: [4, 1], total: 166, status: 'Paid', ago: '2 min ago', returning: true },
  { id: 'FS-20480', who: 'Kwame Asante', city: 'Brooklyn, NY', items: [0], total: 36, status: 'Paid', ago: '6 min ago', returning: false },
  { id: 'FS-20479', who: 'Sanna Koskinen', city: 'Austin, TX', items: [2, 3, 0], total: 220, status: 'Fulfilled', ago: '14 min ago', returning: true },
  { id: 'FS-20478', who: 'Luca Moretti', city: 'Seattle, WA', items: [5], total: 72, status: 'Pending', ago: '21 min ago', returning: false },
  { id: 'FS-20477', who: 'Grace Whitaker', city: 'Boston, MA', items: [1, 1], total: 84, status: 'Shipped', ago: '38 min ago', returning: true },
  { id: 'FS-20476', who: 'Diego Navarro', city: 'Oakland, CA', items: [3], total: 96, status: 'Refunded', ago: '52 min ago', returning: false },
]
