import { seeded } from '@/lib/format'

/* ------------------------------------------------------------------ */
/*  Synapse · Model operations — deterministic data                   */
/* ------------------------------------------------------------------ */

export const MONO = "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, monospace"

export interface Model {
  id: string
  label: string
  role: string
  color: string
  /** share of 24h tokens */
  share: number
}

export const models: Model[] = [
  { id: 'atlas-mini', label: 'atlas-mini', role: 'Chat · small', color: '#6d7cf7', share: 0.38 },
  { id: 'atlas-large', label: 'atlas-large', role: 'Chat · frontier', color: '#9b6cf8', share: 0.27 },
  { id: 'nova-embed', label: 'nova-embed', role: 'Embeddings', color: '#22b8dc', share: 0.21 },
  { id: 'orion-vision', label: 'orion-vision', role: 'Vision', color: '#e2589f', share: 0.09 },
  { id: 'legacy-chat', label: 'legacy-chat', role: 'Deprecated', color: '#8a90a6', share: 0.05 },
]
export const modelById = Object.fromEntries(models.map((m) => [m.id, m]))

/** Stream order bottom → top (largest in the middle). */
export const streamOrder = ['orion-vision', 'nova-embed', 'atlas-mini', 'atlas-large', 'legacy-chat']

export const TOKENS_24H = 4.82e9
export const SLOTS = 48 // 30-minute buckets over 24h

const diurnal = (i: number) => {
  const h = i / 2
  // quiet overnight, morning ramp, lunch dip, afternoon peak
  return 0.35 + 0.65 * Math.exp(-((h - 15) ** 2) / 28) + 0.32 * Math.exp(-((h - 10) ** 2) / 6) - 0.08 * Math.exp(-((h - 12.5) ** 2) / 1.2)
}

const g = (h: number, mu: number, sd: number) => Math.exp(-((h - mu) ** 2) / (2 * sd * sd))
const shape: Record<string, (i: number, r: () => number) => number> = {
  // interactive chat follows the working day
  'atlas-mini': (i, r) => (0.22 + 1.0 * g(i / 2, 13, 3.2) + 0.45 * g(i / 2, 9.5, 1.4)) * (0.92 + r() * 0.16),
  // frontier model: afternoon peak plus a 14:30 batch job
  'atlas-large': (i, r) => (0.28 + 0.9 * g(i / 2, 16, 2.6) + 0.7 * g(i / 2, 14.5, 0.6)) * (0.9 + r() * 0.2),
  // nightly re-index at 03:00
  'nova-embed': (i, r) => (0.3 + 1.7 * g(i / 2, 3, 1.1) + 0.35 * g(i / 2, 12, 3)) * (0.9 + r() * 0.2),
  // vision: morning document uploads
  'orion-vision': (i, r) => (0.14 + 1.25 * g(i / 2, 11, 1.4) + 0.45 * g(i / 2, 17.5, 1.8)) * (0.85 + r() * 0.3),
  // migrating away through the day
  'legacy-chat': (i, r) => (1.5 - i / 48) * (0.3 + 0.7 * g(i / 2, 12, 4)) * (0.85 + r() * 0.3),
}

export const tokens: Record<string, number[]> = Object.fromEntries(
  models.map((m, mi) => {
    const r = seeded(31 + mi * 7)
    const raw = Array.from({ length: SLOTS }, (_, i) => shape[m.id](i, r))
    const sum = raw.reduce((a, b) => a + b, 0)
    return [m.id, raw.map((v) => (v / sum) * TOKENS_24H * m.share)]
  }),
)

export const slotLabel = (i: number) => {
  const h = Math.floor(i / 2)
  return `${String(h).padStart(2, '0')}:${i % 2 ? '30' : '00'}`
}

/* Latency percentiles, 15-minute buckets ------------------------------ */

export const LAT_N = 96
export const INCIDENT = { from: 56, to: 64, label: 'INC-2291', detail: 'Vector store failover' }
export const SLO = 2.5

const lr = seeded(902)
export const latency = Array.from({ length: LAT_N }, (_, i) => {
  const load = diurnal(i / 2)
  const inc = i >= INCIDENT.from && i <= INCIDENT.to ? Math.sin(((i - INCIDENT.from) / (INCIDENT.to - INCIDENT.from)) * Math.PI) : 0
  const j = () => 0.94 + lr() * 0.12
  const p50 = (0.48 + load * 0.2) * j() + inc * 0.35
  const p75 = p50 + (0.28 + load * 0.16) * j() + inc * 0.6
  const p90 = p75 + (0.34 + load * 0.22) * j() + inc * 1.0
  const p99 = p90 + (0.62 + load * 0.4) * j() + inc * 1.55
  return { p50, p75, p90, p99 }
})
export const latLabel = (i: number) => {
  const m = i * 15
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/* KPI micro series --------------------------------------------------- */

export const tokensHourly = Array.from({ length: 24 }, (_, h) =>
  models.reduce((a, m) => a + tokens[m.id][h * 2] + tokens[m.id][h * 2 + 1], 0),
)

/* Trace waterfall ------------------------------------------------------ */

export type Service = 'gateway' | 'auth' | 'retrieval' | 'rerank' | 'model' | 'guardrails'

export const serviceColor: Record<Service, string> = {
  gateway: '#8a90a6',
  auth: '#f0a53a',
  retrieval: '#22b8dc',
  rerank: '#2cc6a0',
  model: '#9b6cf8',
  guardrails: '#e2589f',
}

export interface Span {
  id: string
  name: string
  service: Service
  depth: number
  start: number
  end: number
  meta: string
}

export const trace = {
  id: 'req_7Hq2c9Lx4f91',
  product: 'Helpdesk copilot',
  route: 'POST /v1/answer',
  status: 200,
  total: 1412,
  ttft: 548,
  outTokens: 412,
  inTokens: 3184,
  cost: 0.0231,
}

export const spans: Span[] = [
  { id: 'gw', name: 'gateway.request', service: 'gateway', depth: 0, start: 0, end: 1412, meta: 'POST /v1/answer · 200' },
  { id: 'auth', name: 'auth.verify_key', service: 'auth', depth: 1, start: 4, end: 22, meta: 'key helpdesk-prod · cache hit' },
  { id: 'rag', name: 'retrieval.run', service: 'retrieval', depth: 1, start: 25, end: 318, meta: '3 stages · 8 chunks kept' },
  { id: 'emb', name: 'embed.query', service: 'retrieval', depth: 2, start: 27, end: 71, meta: 'nova-embed · 24 tokens' },
  { id: 'vec', name: 'vector.search', service: 'retrieval', depth: 2, start: 74, end: 262, meta: 'kb-support-v6 · k=40 · 3 shards' },
  { id: 'rr', name: 'rerank.cross_encoder', service: 'rerank', depth: 2, start: 264, end: 316, meta: '40 → 8 passages' },
  { id: 'llm', name: 'model.generate', service: 'model', depth: 1, start: 322, end: 1318, meta: 'atlas-large · 3,184 in / 412 out' },
  { id: 'gr', name: 'guardrails.check', service: 'guardrails', depth: 1, start: 1321, end: 1389, meta: 'pii · toxicity · schema — pass' },
  { id: 'resp', name: 'response.flush', service: 'gateway', depth: 1, start: 1391, end: 1412, meta: '2.1 KB · gzip' },
]

/* Live traces (aside) ------------------------------------------------- */

export const live = [
  { id: 'req_7Hq2c9Lx4f91', t: '14:32:07.418', product: 'Helpdesk copilot', model: 'atlas-large', ms: 1412, tokens: 3596, status: 200 },
  { id: 'req_7Hq2c8Rb0e22', t: '14:32:07.391', product: 'Search answers', model: 'atlas-mini', ms: 486, tokens: 1204, status: 200 },
  { id: 'req_7Hq2c8Kd3a07', t: '14:32:07.355', product: 'Doc ingest', model: 'nova-embed', ms: 92, tokens: 8192, status: 200 },
  { id: 'req_7Hq2c8Fv5c13', t: '14:32:07.322', product: 'Studio writer', model: 'atlas-large', ms: 3088, tokens: 6410, status: 200 },
  { id: 'req_7Hq2c7Zp1d44', t: '14:32:07.290', product: 'Mobile assistant', model: 'atlas-mini', ms: 612, tokens: 980, status: 200 },
  { id: 'req_7Hq2c7Wm8b90', t: '14:32:07.244', product: 'Insights SQL', model: 'atlas-large', ms: 2214, tokens: 4122, status: 429 },
  { id: 'req_7Hq2c7Qa6f31', t: '14:32:07.207', product: 'Helpdesk copilot', model: 'orion-vision', ms: 1876, tokens: 2650, status: 200 },
  { id: 'req_7Hq2c7Lc2e18', t: '14:32:07.181', product: 'Search answers', model: 'atlas-mini', ms: 402, tokens: 1088, status: 200 },
  { id: 'req_7Hq2c7Gt9a55', t: '14:32:07.140', product: 'Legacy widget', model: 'legacy-chat', ms: 1540, tokens: 1710, status: 200 },
  { id: 'req_7Hq2c6Yh4c62', t: '14:32:07.102', product: 'Studio writer', model: 'atlas-mini', ms: 734, tokens: 1530, status: 200 },
  { id: 'req_7Hq2c6Rk7d09', t: '14:32:07.066', product: 'Insights SQL', model: 'atlas-large', ms: 2602, tokens: 3900, status: 500 },
  { id: 'req_7Hq2c6Mn3b76', t: '14:32:07.031', product: 'Doc ingest', model: 'nova-embed', ms: 81, tokens: 8192, status: 200 },
]

/* Cost by model, month to date ---------------------------------------- */

export const cost = [
  { id: 'atlas-large', tokens: 31.2e9, per1m: 0.72, spend: 22_464, trend: [62, 66, 64, 71, 74, 72, 79] },
  { id: 'orion-vision', tokens: 10.4e9, per1m: 0.68, spend: 7_072, trend: [18, 20, 19, 24, 27, 30, 29] },
  { id: 'atlas-mini', tokens: 45.6e9, per1m: 0.12, spend: 5_472, trend: [40, 42, 47, 45, 50, 53, 55] },
  { id: 'legacy-chat', tokens: 4.7e9, per1m: 0.615, spend: 2_890, trend: [22, 19, 17, 15, 12, 10, 9] },
  { id: 'nova-embed', tokens: 26.1e9, per1m: 0.02, spend: 522, trend: [11, 12, 30, 12, 13, 31, 12] },
]
export const SPEND = cost.reduce((a, c) => a + c.spend, 0) // 38,420
export const BUDGET = 50_000

/* Eval radar ----------------------------------------------------------- */

export const evalAxes = ['Faithfulness', 'Relevance', 'Toxicity safety', 'Format adherence', 'Latency', 'Cost']
export const evalNext = [0.94, 0.91, 0.98, 0.96, 0.72, 0.64] // atlas-large v3.2
export const evalPrev = [0.88, 0.89, 0.97, 0.84, 0.81, 0.7] // atlas-large v3.1

/* Quotas per key ------------------------------------------------------ */

export const quotas = [
  { key: 'helpdesk-prod', used: 1.64, limit: 2, unit: 'M TPM' },
  { key: 'studio-batch', used: 0.91, limit: 1, unit: 'M TPM' },
  { key: 'search-prod', used: 0.64, limit: 1, unit: 'M TPM' },
  { key: 'internal-tools', used: 0.11, limit: 0.5, unit: 'M TPM' },
]

/* Products × model usage, 24h tokens in millions -------------------
   Rows sum to each product's volume; columns sum to the model totals
   (38 / 27 / 21 / 9 / 5 % of 4.82B). */

export const products = [
  { name: 'Helpdesk copilot', tokens: 1460 },
  { name: 'Search answers', tokens: 1120 },
  { name: 'Studio writer', tokens: 860 },
  { name: 'Insights SQL', tokens: 410 },
  { name: 'Doc ingest', tokens: 680 },
  { name: 'Mobile assistant', tokens: 290 },
]
/** columns follow `models` order: atlas-mini, atlas-large, nova-embed, orion-vision, legacy-chat */
export const usage: number[][] = [
  [554, 560, 180, 126, 40],
  [690, 110, 300, 0, 20],
  [230, 470, 40, 90, 30],
  [120, 140, 30, 0, 120],
  [0, 0, 462, 218, 0],
  [238, 21, 0, 0, 31],
]
