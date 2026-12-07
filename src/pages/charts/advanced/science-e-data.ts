/*
 * Demo datasets for the science-e charts. Deterministic (seeded) and fictional, shaped like the real thing:
 * three fraud models scored on the same card transactions, a camera-trap image classifier and a
 * moderation filter, query embeddings in three clusters plus geyser eruptions, and the items five
 * language models fail on a reasoning eval.
 */
import type { ClassifierScores } from '@/components/charts/science/RocPrCurve'
import type { ContourGroup } from '@/components/charts/science/ContourDensity'
import type { UpSetSet } from '@/components/charts/science/UpSetPlot'
import { rng } from '@/components/charts/science/util'

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))

/* ------------------------------------------------------------------ */
/*  Fraud: 6,000 card transactions, 2.6% fraud, three models           */
/* ------------------------------------------------------------------ */

const FRAUD_N = 6000

export const fraudModels: ClassifierScores[] = (() => {
  const r = rng(2611)
  const labels: number[] = []
  const shared: number[] = []
  const easy: boolean[] = []
  for (let i = 0; i < FRAUD_N; i++) {
    labels.push(r.uniform() < 0.026 ? 1 : 0)
    shared.push(r.normal()) // how "fraud-like" a transaction looks to any model
    easy.push(r.uniform() < 0.55) // card-testing bursts are easy; account takeovers are not
  }
  const model = (id: string, label: string, k: number, base: number, noise: number, round?: number): ClassifierScores => ({
    id,
    label,
    labels,
    scores: labels.map((y, i) => {
      const s = sigmoid(base + k * y * (easy[i] ? 3.6 : 1.3) + 0.7 * shared[i] + noise * r.normal())
      return round ? Math.round(s * round) / round : +s.toFixed(4)
    }),
  })
  return [
    model('gbm', 'Gradient boosting', 1.3, -3, 0.7),
    model('logreg', 'Logistic regression', 1.0, -3, 0.9),
    model('rules', 'Rules engine v3', 0.62, -2.6, 1.05, 20),
  ]
})()

/* ------------------------------------------------------------------ */
/*  Confusion: camera-trap species classifier + a moderation filter    */
/* ------------------------------------------------------------------ */

export const trapClasses = ['Moose', 'Reindeer', 'Roe deer', 'Lynx', 'Wolverine', 'Red fox']

/* rows = actual species, columns = predicted; 1,807 held-out frames from the Jämtland grid */
export const trapMatrix = [
  [371, 22, 14, 0, 3, 2],
  [19, 481, 31, 1, 2, 4],
  [12, 37, 298, 3, 1, 14],
  [0, 2, 6, 97, 7, 16],
  [2, 1, 0, 6, 54, 11],
  [1, 3, 12, 11, 9, 254],
]

export const moderationClasses = ['Safe', 'Toxic']
export const moderationMatrix = [
  [4712, 88],
  [61, 339],
]

/* ------------------------------------------------------------------ */
/*  Contours: query embeddings (2-D projection) and geyser eruptions   */
/* ------------------------------------------------------------------ */

function cluster(seed: number, n: number, cx: number, cy: number, sx: number, sy: number, angle: number, tail = 0): [number, number][] {
  const r = rng(seed)
  const c = Math.cos((angle * Math.PI) / 180)
  const s = Math.sin((angle * Math.PI) / 180)
  return Array.from({ length: n }, () => {
    let u = r.normal() * sx
    const v = r.normal() * sy
    if (tail && r.uniform() < tail) u += Math.abs(r.normal()) * sx * 1.8
    return [+(cx + u * c - v * s).toFixed(3), +(cy + u * s + v * c).toFixed(3)] as [number, number]
  })
}

export const embeddingGroups: ContourGroup[] = [
  { id: 'billing', label: 'Billing', points: cluster(301, 760, 2.4, 7.2, 1.15, 0.75, -18, 0.12) },
  {
    id: 'technical',
    label: 'Technical',
    points: [...cluster(302, 520, 7.8, 3.6, 1.55, 0.8, 32), ...cluster(303, 260, 10.4, 6.4, 0.8, 0.7, 70)],
  },
  { id: 'ood', label: 'Out of distribution', points: cluster(304, 240, 5.2, 4.6, 2.6, 2.2, 10) },
]

export const eruptionGroups: ContourGroup[] = [
  {
    id: 'eruptions',
    label: 'Eruptions',
    points: (() => {
      const r = rng(272)
      return Array.from({ length: 272 }, () => {
        const long = r.uniform() < 0.64
        const z = r.normal()
        const d = long ? 4.35 + 0.42 * z : 2.02 + 0.27 * z
        const w = long ? 80 + 4.6 * z + 4.2 * r.normal() : 54.5 + 3.1 * z + 4.8 * r.normal()
        return [+Math.max(1.5, d).toFixed(2), Math.round(w)] as [number, number]
      })
    })(),
  },
]

/* ------------------------------------------------------------------ */
/*  UpSet: which of 2,000 reasoning items each model fails             */
/* ------------------------------------------------------------------ */

const TOPICS = ['arithmetic', 'code', 'multi-hop', 'long-context'] as const

/* skill and per-topic weakness (added difficulty) per model */
const EVAL_MODELS: { name: string; skill: number; weak: Partial<Record<(typeof TOPICS)[number], number>> }[] = [
  { name: 'Norrsken-70B', skill: 1.55, weak: { 'long-context': 0.35 } },
  { name: 'Fjord-34B', skill: 1.15, weak: { code: 0.9 } },
  { name: 'Aurora-13B', skill: 0.7, weak: { 'multi-hop': 0.6 } },
  { name: 'Linnea-8B', skill: 0.45, weak: { 'long-context': 1.1 } },
  { name: 'Saga-3B', skill: 0.0, weak: { arithmetic: 0.5 } },
]

export const evalFailures: UpSetSet[] = (() => {
  const r = rng(2000)
  const items = Array.from({ length: 2000 }, (_, i) => ({ id: `R-${String(i + 1).padStart(4, '0')}`, d: r.normal() * 1.1, topic: TOPICS[Math.floor(r.uniform() * 4)] }))
  return EVAL_MODELS.map((m) => ({
    name: m.name,
    members: items.filter((it) => r.uniform() < sigmoid(2.6 * (it.d + (m.weak[it.topic] ?? 0) - m.skill) - 0.4)).map((it) => it.id),
  }))
})()
