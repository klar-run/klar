/* Sentinel · Ledgerline Pay production — fictional but self-consistent telemetry.
 * Now = Thu 27 Nov 14:30 UTC. Heat window = 08:30–14:30 in 2-minute columns. */
import { seeded } from '@/lib/format'

export type Health = 'ok' | 'warn' | 'down'
export const healthColor: Record<Health, string> = { ok: 'var(--accent)', warn: 'var(--amber)', down: 'var(--red)' }

/* ------------------------------------------------------------------ */
/*  Latency heat                                                      */
/* ------------------------------------------------------------------ */

export const COLS = 180 // 6h / 2 min
export const BUCKETS = 26
export const LAT_MIN = 10 // ms
export const LAT_MAX = 5000
export const START_MIN = 8 * 60 + 30
export const DEPLOYS_AT = [
  { col: 104, label: 'payments-core v2026.11.27-3', time: '11:58' },
  { col: 150, label: 'card-auth v4.18.1', time: '13:31' },
]
export const INCIDENT = { from: 156, to: COLS, mitigated: 176, label: 'INC-2291 · card-auth latency' }

export const bucketEdge = (i: number) => LAT_MIN * Math.pow(LAT_MAX / LAT_MIN, i / BUCKETS)
export const colTime = (c: number) => {
  const m = START_MIN + c * 2
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

function erf(x: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x))
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return x >= 0 ? y : -y
}
const lnCdf = (ms: number, mu: number, sigma: number) => 0.5 * (1 + erf((Math.log(ms) - mu) / (sigma * Math.SQRT2)))

export interface HeatCol {
  counts: number[]
  volume: number
  p50: number
  p99: number
}

function buildHeat(): { cols: HeatCol[]; max: number } {
  const rnd = seeded(2291)
  const cols: HeatCol[] = []
  let max = 0
  for (let c = 0; c < COLS; c++) {
    const day = 0.82 + 0.22 * Math.sin(((c - 40) / COLS) * Math.PI) + (rnd() - 0.5) * 0.06
    const volume = 18400 * 120 * day
    const postDeploy = c >= 104 ? 0.04 : 0
    const mix: [number, number, number][] = [
      [0.955, Math.log(46 * (1 + postDeploy) * (1 + 0.05 * Math.sin(c / 9))), 0.4],
      [0.045, Math.log(250), 0.42],
    ]
    if (c >= INCIDENT.from) {
      const ramp = Math.min(1, (c - INCIDENT.from) / 6)
      const relief = c >= INCIDENT.mitigated ? 0.45 : 1
      const w = 0.1 * ramp * relief
      mix.push([w, Math.log(c >= INCIDENT.mitigated ? 760 : 1150), 0.32])
      mix[0][0] -= w
    }
    const cdf = (ms: number) => mix.reduce((a, [w, mu, s]) => a + w * lnCdf(ms, mu, s), 0)
    const counts: number[] = []
    for (let b = 0; b < BUCKETS; b++) {
      const p = cdf(bucketEdge(b + 1)) - cdf(bucketEdge(b))
      const expected = volume * p
      // sparse tails: low-probability buckets flicker in and out like real traffic
      const keep = expected > 4000 || rnd() < Math.min(1, expected / 4000 + 0.15)
      const v = keep ? Math.max(0, expected * (0.7 + rnd() * 0.6)) : 0
      counts.push(v < 40 ? 0 : v)
      max = Math.max(max, v)
    }
    const quant = (q: number) => {
      let lo = LAT_MIN
      let hi = LAT_MAX
      for (let k = 0; k < 40; k++) {
        const mid = Math.sqrt(lo * hi)
        if (cdf(mid) < q) lo = mid
        else hi = mid
      }
      return lo
    }
    cols.push({ counts, volume, p50: quant(0.5) * (0.97 + rnd() * 0.06), p99: quant(0.99) * (0.94 + rnd() * 0.12) })
  }
  return { cols, max }
}

export const heat = buildHeat()

/* ------------------------------------------------------------------ */
/*  Services                                                          */
/* ------------------------------------------------------------------ */

export interface Service {
  id: string
  name: string
  health: Health
  rps: number
  err: number // %
  p99: number // ms
  uptime: number // 90d %
  x: number
  y: number
  external?: boolean
}

export const services: Service[] = [
  { id: 'clients', name: 'Clients', health: 'ok', rps: 18400, err: 0, p99: 0, uptime: 100, x: 0.05, y: 0.5, external: true },
  { id: 'api-gateway', name: 'api-gateway', health: 'ok', rps: 18400, err: 0.04, p99: 38, uptime: 99.991, x: 0.21, y: 0.5 },
  { id: 'payments-core', name: 'payments-core', health: 'ok', rps: 9200, err: 0.09, p99: 286, uptime: 99.986, x: 0.44, y: 0.5 },
  { id: 'risk-engine', name: 'risk-engine', health: 'ok', rps: 6800, err: 0.05, p99: 92, uptime: 99.993, x: 0.68, y: 0.12 },
  { id: 'card-auth', name: 'card-auth', health: 'warn', rps: 5900, err: 2.1, p99: 1240, uptime: 99.941, x: 0.68, y: 0.38 },
  { id: 'ledger', name: 'ledger', health: 'ok', rps: 8700, err: 0.02, p99: 64, uptime: 99.998, x: 0.68, y: 0.64 },
  { id: 'notifications', name: 'notifications', health: 'ok', rps: 3100, err: 0.11, p99: 140, uptime: 99.972, x: 0.68, y: 0.9 },
  { id: 'networks', name: 'Card networks', health: 'warn', rps: 5900, err: 1.6, p99: 980, uptime: 99.9, x: 0.93, y: 0.38, external: true },
  { id: 'reporting', name: 'reporting', health: 'ok', rps: 1600, err: 0.0, p99: 410, uptime: 99.995, x: 0.93, y: 0.66 },
  { id: 'webhooks', name: 'webhooks', health: 'ok', rps: 2400, err: 0.18, p99: 220, uptime: 99.964, x: 0.93, y: 0.9 },
]
export const serviceById = Object.fromEntries(services.map((s) => [s.id, s])) as Record<string, Service>
export const internalServices = services.filter((s) => !s.external)

export interface Edge {
  from: string
  to: string
  rps: number
  health: Health
  note?: string
}
export const edges: Edge[] = [
  { from: 'clients', to: 'api-gateway', rps: 18400, health: 'ok' },
  { from: 'api-gateway', to: 'payments-core', rps: 9200, health: 'ok' },
  { from: 'api-gateway', to: 'reporting', rps: 1100, health: 'ok' },
  { from: 'payments-core', to: 'risk-engine', rps: 6800, health: 'ok' },
  { from: 'payments-core', to: 'card-auth', rps: 5900, health: 'warn', note: 'p99 1.24 s' },
  { from: 'payments-core', to: 'ledger', rps: 8700, health: 'ok' },
  { from: 'payments-core', to: 'notifications', rps: 3100, health: 'ok' },
  { from: 'card-auth', to: 'networks', rps: 5900, health: 'down', note: '2.1% err · eu-west-1' },
  { from: 'ledger', to: 'reporting', rps: 500, health: 'ok' },
  { from: 'notifications', to: 'webhooks', rps: 2400, health: 'ok' },
]

/* 90-day uptime strips — deterministic incidents per service. */
export function uptimeDays(id: string): Health[] {
  const rnd = seeded(id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0) * 7)
  const s = serviceById[id]
  const gap = 100 - s.uptime
  return Array.from({ length: 90 }, (_, i) => {
    if (id === 'card-auth' && i === 89) return 'warn'
    const r = rnd()
    if (r < gap * 0.25) return 'down'
    if (r < gap * 1.6) return 'warn'
    return 'ok'
  })
}

/* ------------------------------------------------------------------ */
/*  KPIs, budget, incidents, deploys                                  */
/* ------------------------------------------------------------------ */

const rnd = seeded(77)
export const rpsSpark = heat.cols.filter((_, i) => i % 6 === 0).map((c) => c.volume / 120)
export const p99Spark = heat.cols.filter((_, i) => i % 6 === 0).map((c) => c.p99)
export const errSpark = Array.from({ length: 30 }, (_, i) => (i >= 26 ? 0.34 + rnd() * 0.12 : 0.07 + rnd() * 0.05))

/** Error budget: SLO 99.95% over 30 days = 21.6 min; 7.8 min burned (99.982%). */
export const budget = { slo: 99.95, allowedMin: 21.6, usedMin: 7.8 }
export const budgetRemaining = 1 - budget.usedMin / budget.allowedMin

/** Burn rate (×) for the last 24h in 30-min steps. */
export const burn = (() => {
  const r = seeded(9)
  return Array.from({ length: 48 }, (_, i) => {
    if (i >= 46) return i === 47 ? 4.1 : 7.4
    if (i === 45) return 3.2
    return Math.max(0.15, 0.55 + Math.sin(i / 5) * 0.25 + (r() - 0.5) * 0.35)
  })
})()

export const incidentUpdates = [
  { time: '14:22', state: 'Monitoring', tone: 'teal' as const, who: 'Hana Sato', text: 'Failover to the secondary acquirer route. p99 down from 1.24 s to 780 ms; error rate recovering.' },
  { time: '14:05', state: 'Identified', tone: 'amber' as const, who: 'Mateo Ruiz', text: 'Connection pool exhaustion on card-auth eu-west-1 after acquirer round-trips doubled. Rolled back v4.18.1 pool settings.' },
  { time: '13:51', state: 'Investigating', tone: 'orange' as const, who: 'Priya Raman', text: 'Paged card-auth on-call. 2.1% of authorisations exceeding 1 s; checkout success down 0.8 pt.' },
  { time: '13:42', state: 'Triggered', tone: 'red' as const, who: 'Sentinel', text: 'Alert card-auth p99 > 800 ms for 5 min (eu-west-1).' },
]

export const deploys = [
  { service: 'card-auth', version: 'v4.18.1', sha: '7be02d1', msg: 'Tune acquirer connection pool and retry budget', who: 'Hana Sato', when: '13:31', ago: '59m', status: 'rolledback' as const, delta: 1.94 },
  { service: 'payments-core', version: 'v2026.11.27-3', sha: 'a41f9c2', msg: 'Idempotency keys for partial captures', who: 'Mateo Ruiz', when: '11:58', ago: '2h', status: 'healthy' as const, delta: -0.01 },
  { service: 'risk-engine', version: 'v3.9.0', sha: 'e93c1aa', msg: 'Velocity rules v12 for EU cards', who: 'Priya Raman', when: '09:47', ago: '4h', status: 'healthy' as const, delta: 0.0 },
  { service: 'webhooks', version: 'v1.22.4', sha: '0c5d7e8', msg: 'Exponential backoff with jitter on 5xx', who: 'Jonas Weber', when: 'Wed 17:12', ago: '21h', status: 'healthy' as const, delta: -0.06 },
  { service: 'ledger', version: 'v8.2.0', sha: '5fa2b19', msg: 'Partition journal by settlement day', who: 'Amara Okafor', when: 'Wed 15:40', ago: '23h', status: 'healthy' as const, delta: 0.0 },
]
