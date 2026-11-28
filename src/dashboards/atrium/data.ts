/* Northloop people data. Every total here reconciles to 412 people. */

export interface Team {
  name: string
  n: number
}
export interface Dept {
  id: string
  name: string
  short: string
  hue: number
  color: string
  delta: number
  teams: Team[]
}

/** Harmonious, slightly muted hues sharing lightness and chroma. */
const c = (l: number, ch: number, h: number) => `oklch(${l} ${ch} ${h})`

export const depts: Dept[] = [
  {
    id: 'eng', name: 'Engineering', short: 'Eng', hue: 262, color: c(0.6, 0.13, 266), delta: 7,
    teams: [
      { name: 'Platform', n: 38 }, { name: 'Payments', n: 29 }, { name: 'Mobile', n: 26 },
      { name: 'Data', n: 24 }, { name: 'Infrastructure', n: 19 }, { name: 'Security', n: 12 },
    ],
  },
  {
    id: 'prod', name: 'Product', short: 'Prod', hue: 295, color: c(0.63, 0.12, 300), delta: 2,
    teams: [{ name: 'Core product', n: 14 }, { name: 'Growth', n: 11 }, { name: 'Analytics', n: 9 }],
  },
  {
    id: 'design', name: 'Design', short: 'Design', hue: 345, color: c(0.67, 0.13, 350), delta: 1,
    teams: [{ name: 'Product design', n: 13 }, { name: 'Brand', n: 5 }, { name: 'Research', n: 4 }],
  },
  {
    id: 'sales', name: 'Sales', short: 'Sales', hue: 38, color: c(0.68, 0.14, 38), delta: 4,
    teams: [
      { name: 'Enterprise', n: 24 }, { name: 'Mid-market', n: 22 }, { name: 'Sales development', n: 15 }, { name: 'Sales ops', n: 7 },
    ],
  },
  {
    id: 'mktg', name: 'Marketing', short: 'Mktg', hue: 70, color: c(0.76, 0.14, 72), delta: 0,
    teams: [{ name: 'Demand gen', n: 12 }, { name: 'Product marketing', n: 10 }, { name: 'Content', n: 9 }],
  },
  {
    id: 'cs', name: 'Customer success', short: 'CS', hue: 165, color: c(0.68, 0.11, 168), delta: 3,
    teams: [{ name: 'Support', n: 24 }, { name: 'Onboarding', n: 12 }, { name: 'Account management', n: 10 }],
  },
  {
    id: 'ops', name: 'Operations', short: 'Ops', hue: 220, color: c(0.66, 0.08, 222), delta: 0,
    teams: [{ name: 'Finance', n: 15 }, { name: 'IT', n: 10 }, { name: 'Legal', n: 8 }, { name: 'Workplace', n: 8 }],
  },
  {
    id: 'people', name: 'People', short: 'People', hue: 110, color: c(0.72, 0.1, 128), delta: 1,
    teams: [{ name: 'Talent', n: 11 }, { name: 'People ops', n: 7 }, { name: 'Learning', n: 4 }],
  },
]

export const deptTotal = (d: Dept) => d.teams.reduce((a, t) => a + t.n, 0)
export const HEADCOUNT = depts.reduce((a, d) => a + deptTotal(d), 0) // 412
export const deptById = Object.fromEntries(depts.map((d) => [d.id, d])) as Record<string, Dept>

/* ------------------------------------------------------------------ */
/*  Headcount flow, Dec 2025 – Nov 2026. 375 → 412.                   */
/* ------------------------------------------------------------------ */
const months = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']
const hires = [5, 4, 6, 3, 5, 4, 6, 4, 6, 9, 10, 8] // 70
const exits = [3, 2, 4, 2, 3, 2, 3, 3, 2, 3, 3, 3] // 33
const plan = [378, 381, 384, 387, 390, 393, 396, 399, 402, 405, 409, 413]
export const flow = (() => {
  let hc = 375
  return months.map((m, i) => {
    hc += hires[i] - exits[i]
    return { m, hires: hires[i], exits: exits[i], hc, plan: plan[i], year: i === 0 ? 2025 : 2026 }
  })
})()

/* ------------------------------------------------------------------ */
/*  Hiring pipeline                                                   */
/* ------------------------------------------------------------------ */
export const stages = ['Applied', 'Screen', 'Interview', 'Onsite', 'Offer', 'Hired'] as const
export type Priority = 'Urgent' | 'High' | 'Medium' | 'Low'
export interface Role {
  title: string
  team: string
  dept: string
  owner: string
  priority: Priority
  opened: number
  counts: number[]
  /** Average days candidates have sat in each stage. */
  days: (number | null)[]
  /** Named candidates shown as avatars in late stages. */
  candidates: string[]
}
/** Days after which a stage is considered stalled. */
export const stageSla = [3, 5, 7, 5, 4, 0]

export const roles: Role[] = [
  {
    title: 'Senior backend engineer', team: 'Payments', dept: 'eng', owner: 'Dana Whitfield', priority: 'Urgent', opened: 34,
    counts: [86, 24, 11, 4, 1, 0], days: [2.1, 3.4, 6.2, 4.0, 1.5, null],
    candidates: ['Tomás Ferreira', 'Hanna Viklund', 'Owen Pryce', 'Leah Okafor', 'Iris Bauer'],
  },
  {
    title: 'Staff site reliability engineer', team: 'Infrastructure', dept: 'eng', owner: 'Marcus Obi', priority: 'High', opened: 51,
    counts: [41, 12, 6, 2, 0, 0], days: [1.8, 4.2, 9.6, 5.1, null, null],
    candidates: ['Niko Laine', 'Ruth Adeyemi'],
  },
  {
    title: 'Product designer', team: 'Growth', dept: 'design', owner: 'Lena Vogel', priority: 'Medium', opened: 22,
    counts: [124, 31, 9, 3, 1, 1], days: [2.6, 3.1, 5.4, 3.2, 2.0, null],
    candidates: ['Maya Lindqvist', 'Jules Arnaud', 'Pia Kowal', 'Ezra Mendel', 'Clara Ibsen'],
  },
  {
    title: 'Enterprise account executive', team: 'EMEA', dept: 'sales', owner: 'Rafael Prado', priority: 'High', opened: 28,
    counts: [63, 18, 8, 3, 2, 0], days: [1.9, 2.7, 4.8, 6.3, 3.0, null],
    candidates: ['Greta Holm', 'Mikkel Strand', 'Lucía Romero', 'Ben Asante', 'Anouk Visser'],
  },
  {
    title: 'Data engineer', team: 'Data', dept: 'eng', owner: 'Kenji Morita', priority: 'Medium', opened: 17,
    counts: [57, 15, 7, 2, 0, 0], days: [2.4, 5.8, 4.1, 2.5, null, null],
    candidates: ['Arjun Mehta', 'Freya Dahl'],
  },
  {
    title: 'Customer success manager', team: 'Onboarding', dept: 'cs', owner: 'Amara Nwosu', priority: 'Low', opened: 40,
    counts: [92, 22, 10, 4, 1, 1], days: [3.2, 2.9, 3.6, 2.8, 1.0, null],
    candidates: ['Theo Marchetti', 'Elin Berg', 'Ivy Chen', 'Paul Novak', 'Mira Costa', 'Ada Kim'],
  },
  {
    title: 'Talent partner', team: 'Talent', dept: 'people', owner: 'Sofia Brandt', priority: 'Low', opened: 12,
    counts: [38, 9, 4, 1, 0, 0], days: [1.6, 2.2, 3.9, 1.0, null, null],
    candidates: ['Elena Russo'],
  },
]

/* ------------------------------------------------------------------ */
/*  Tenure distributions (years) as gaussian mixtures per department. */
/* ------------------------------------------------------------------ */
export const tenureModel: Record<string, { mix: [number, number, number][]; median: number }> = {
  eng: { mix: [[0.55, 1.6, 1.0], [0.45, 4.2, 1.6]], median: 2.8 },
  prod: { mix: [[0.5, 1.8, 1.1], [0.5, 3.9, 1.3]], median: 2.9 },
  design: { mix: [[0.7, 1.4, 0.9], [0.3, 3.6, 1.2]], median: 1.9 },
  sales: { mix: [[0.8, 1.0, 0.8], [0.2, 3.2, 1.4]], median: 1.3 },
  mktg: { mix: [[0.6, 2.2, 1.2], [0.4, 4.8, 1.4]], median: 2.7 },
  cs: { mix: [[0.65, 1.3, 0.9], [0.35, 3.4, 1.5]], median: 1.8 },
  ops: { mix: [[0.35, 2.4, 1.3], [0.65, 5.6, 1.8]], median: 4.4 },
  people: { mix: [[0.6, 1.9, 1.0], [0.4, 4.4, 1.5]], median: 2.5 },
}

/* ------------------------------------------------------------------ */
/*  Level × gender mix (sums to 412: women 176, men 230, non-binary 6) */
/* ------------------------------------------------------------------ */
export const levels = [
  { level: 'Executive', w: 2, m: 3, nb: 0 },
  { level: 'Director', w: 6, m: 7, nb: 0 },
  { level: 'Manager', w: 16, m: 18, nb: 0 },
  { level: 'Principal', w: 5, m: 9, nb: 0 },
  { level: 'Staff', w: 20, m: 31, nb: 1 },
  { level: 'Senior', w: 51, m: 71, nb: 2 },
  { level: 'Mid-level', w: 49, m: 61, nb: 2 },
  { level: 'Associate', w: 27, m: 30, nb: 1 },
]

/* ------------------------------------------------------------------ */
/*  Engagement                                                        */
/* ------------------------------------------------------------------ */
export const enps = { promoters: 56, passives: 30, detractors: 14, responses: 358, history: [24, 31, 35, 38, 42] }
