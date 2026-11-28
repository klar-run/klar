import { seeded } from '@/lib/format'

/* ------------------------------------------------------------------ */
/*  Lumen Clinic · Dr. Okafor's refractive & cataract practice.       */
/*  Every number here reconciles with the others:                     */
/*  196 consults · 17 premium wins ($86K) · 48 of 63 marked booked.   */
/* ------------------------------------------------------------------ */

export const TOTAL_CONSULTS = 196

export const conversion = [
  { id: 'refractive', label: 'Refractive', won: 17, of: 23, revenue: '$56K' },
  { id: 'cataract', label: 'All cataract', won: 14, of: 17, revenue: '$21K', highlight: true },
  { id: 'basic', label: 'Basic-plus', won: 1, of: 17, revenue: '$4K' },
  { id: 'premium', label: 'Premium IOL', won: 0, of: 14, revenue: '$0' },
]

export const mix = [
  { label: 'Refractive', value: 131, color: 'var(--green)' },
  { label: 'Std. cataract', value: 32, color: 'var(--orange)' },
  { label: 'Premium IOL', value: 3, color: 'var(--violet)' },
  { label: 'Basic-plus', value: 1, color: 'var(--blue)' },
  { label: 'Other', value: 29, color: 'hatch' },
]

export const refractive = [
  { name: 'Implantable contact lens', n: 11, usd: 56, pct: 65 },
  { name: 'LASIK', n: 3, usd: 15, pct: 17 },
  { name: 'Refractive lens exchange', n: 1, usd: 6, pct: 7 },
  { name: 'PRK', n: 1, usd: 5, pct: 6 },
  { name: 'LACS multifocal', n: 1, usd: 4, pct: 5 },
]

/** Outcome petals, clockwise from 12 o'clock. Marked 63 = 48 + 9 + 6;
 *  funnel = 63 marked + 3 screened out + 78 unmarked = 144 consults. */
export const FUNNEL_TOTAL = 144
export const outcomes = [
  { id: 'marked', label: 'Marked', value: 63, color: 'var(--green)', tone: 'good' },
  { id: 'scheduled', label: 'Scheduled', value: 48, color: 'var(--lime)', tone: 'good' },
  { id: 'follow', label: 'Follow up', value: 9, color: 'var(--amber)', tone: 'warn' },
  { id: 'lost', label: 'Lost', value: 6, color: 'var(--red)', tone: 'bad' },
  { id: 'nocand', label: 'No candidate', value: 3, color: 'var(--orange)', tone: 'bad' },
  { id: 'unmarked', label: 'Unmarked', value: 78, color: '#a3c93a', tone: 'neutral' },
] as const

export const outcomeNotes: Record<string, string> = {
  marked: 'Consults with an outcome logged',
  scheduled: 'Surgery date booked',
  follow: 'Second visit or call pending',
  lost: 'Declined or went elsewhere',
  nocand: 'Not a surgical candidate',
  unmarked: 'Outcome not yet logged',
}

export type LeadMode = 'Volume' | 'Premium' | 'Booked'
export const leadAxes = ['Unknown', 'Web', 'Referral', 'Social', 'Direct']
export const leadRows = ['Other / unknown', 'Website', 'Referral', 'Social media', 'Direct']
/** Volume sums to 196, premium to 17, booked to 48. */
export const leads: Record<LeadMode, number[]> = {
  Volume: [85, 55, 38, 14, 4],
  Premium: [4, 6, 5, 1, 1],
  Booked: [18, 14, 12, 3, 1],
}
export const leadPct: Record<LeadMode, number[]> = {
  Volume: [43, 28, 20, 7, 2],
  Premium: [24, 35, 29, 6, 6],
  Booked: [38, 29, 25, 6, 2],
}

/* ------------------------------------------------------------------ */
/*  Counselors: 72 + 58 + 41 + 25 = 196 consults.                     */
/* ------------------------------------------------------------------ */

export type Outcome = 'scheduled' | 'follow' | 'lost' | 'open'

export interface Counselor {
  name: string
  role: string
  consults: number
  conv: number
  premiumAsk: number
  median: number
  focus: { label: string; tone: 'green' | 'amber' | 'red' | 'violet' }
  trend: number
  dots: { min: number; out: Outcome; lane: number }[]
}

function sampleDots(seed: number, center: number, spread: number, mixw: [number, number, number, number]) {
  const rnd = seeded(seed)
  const outs: Outcome[] = []
  const total = mixw.reduce((a, b) => a + b, 0)
  ;(['scheduled', 'follow', 'lost', 'open'] as Outcome[]).forEach((o, i) => {
    for (let k = 0; k < Math.round((mixw[i] / total) * 24); k++) outs.push(o)
  })
  while (outs.length < 24) outs.push('open')
  outs.length = 24
  return outs.map((out) => {
    const g = (rnd() + rnd() + rnd() - 1.5) / 1.5
    const min = Math.min(14.6, Math.max(1.2, center + g * spread + (out === 'lost' ? -1.6 : out === 'scheduled' ? 0.8 : 0)))
    return { min, out, lane: rnd() }
  })
}

export const counselors: Counselor[] = [
  {
    name: 'Amara Osei',
    role: 'Lead counselor',
    consults: 72,
    conv: 84,
    premiumAsk: 78,
    median: 7.8,
    focus: { label: 'On track', tone: 'green' },
    trend: 6,
    dots: sampleDots(11, 7.6, 2.4, [15, 4, 2, 3]),
  },
  {
    name: 'Lucas Brandt',
    role: 'Counselor',
    consults: 58,
    conv: 77,
    premiumAsk: 64,
    median: 6.9,
    focus: { label: 'Coach: premium ask', tone: 'violet' },
    trend: 2,
    dots: sampleDots(23, 6.8, 2.6, [13, 4, 3, 4]),
  },
  {
    name: 'Priya Nair',
    role: 'Counselor',
    consults: 41,
    conv: 69,
    premiumAsk: 52,
    median: 5.1,
    focus: { label: 'Coach: pacing', tone: 'amber' },
    trend: -3,
    dots: sampleDots(37, 5.0, 2.2, [11, 5, 4, 4]),
  },
  {
    name: 'Tomás Reyes',
    role: 'Counselor · new',
    consults: 25,
    conv: 58,
    premiumAsk: 36,
    median: 4.2,
    focus: { label: 'Shadow Amara', tone: 'red' },
    trend: -8,
    dots: sampleDots(51, 4.3, 2.0, [9, 5, 6, 4]),
  },
]

/* ------------------------------------------------------------------ */
/*  Consult rhythm: weekday × hour, normalised to 196 consults.       */
/* ------------------------------------------------------------------ */

export const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]

export const rhythm = (() => {
  const rnd = seeded(97)
  const dayW = [1.0, 1.35, 1.1, 1.25, 0.8, 0.45]
  const hourW = [0.35, 0.9, 1.4, 1.25, 0.45, 0.6, 1.05, 1.15, 0.85, 0.4]
  const raw: number[][] = days.map((_, d) =>
    hours.map((h, i) => (d === 5 && h >= 13 ? 0 : dayW[d] * hourW[i] * (0.7 + rnd() * 0.6))),
  )
  const sum = raw.flat().reduce((a, b) => a + b, 0)
  const scaled = raw.map((r) => r.map((v) => (v / sum) * TOTAL_CONSULTS))
  const floors = scaled.map((r) => r.map(Math.floor))
  let left = TOTAL_CONSULTS - floors.flat().reduce((a, b) => a + b, 0)
  const rema = scaled
    .flatMap((r, d) => r.map((v, h) => ({ d, h, rem: v - Math.floor(v) })))
    .sort((a, b) => b.rem - a.rem)
  for (const c of rema) {
    if (left <= 0) break
    floors[c.d][c.h] += 1
    left--
  }
  const conv = days.map((_, d) => hours.map((_, i) => Math.round(52 + rnd() * 38 + (i >= 1 && i <= 3 ? 6 : 0) - (d === 4 ? 8 : 0))))
  return days.map((day, d) =>
    hours.map((hour, i) => ({ day, hour, n: floors[d][i], conv: Math.min(96, conv[d][i]), closed: d === 5 && hour >= 13 })),
  )
})()
