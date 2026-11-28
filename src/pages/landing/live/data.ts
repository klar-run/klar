/* Small, deterministic data sets for the landing's live charts. */
import type { BumpSeries, Candle, FlameNode, SurvivalArm } from '@/components/charts'
import { seeded } from '@/lib/format'

const gauss = (rnd: () => number) => {
  const u = Math.max(rnd(), 1e-9)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd())
}
const r2 = (v: number) => Math.round(v * 100) / 100

/* ---------- Line chart: net revenue by region, twelve months ---------- */

export const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, i, 1)))

export const regions = (() => {
  const rnd = seeded(71)
  const make = (base: number, growth: number, wobble: number) =>
    months.map((_, i) => Math.round(base * (1 + growth * i + Math.sin(i / 1.7) * wobble + (rnd() - 0.5) * wobble)))
  return [
    { id: 'emea', label: 'EMEA', values: make(184000, 0.052, 0.05), color: 'var(--accent)' },
    { id: 'amer', label: 'Americas', values: make(212000, 0.026, 0.04), color: 'var(--fg-3)' },
    { id: 'apac', label: 'APAC', values: make(96000, 0.071, 0.07), color: 'var(--teal)' },
  ]
})()

/* ---------- Candlestick: 90 sessions of a fictional ticker ---------- */

export const candles: Candle[] = (() => {
  const rnd = seeded(4127)
  const out: Candle[] = []
  const d = new Date(Date.UTC(2026, 6, 20))
  let prev = 142.6
  while (out.length < 90) {
    d.setUTCDate(d.getUTCDate() + 1)
    const wd = d.getUTCDay()
    if (wd === 0 || wd === 6) continue
    const i = out.length
    const mu = i < 30 ? 0.003 : i < 48 ? -0.004 : 0.0045
    const s = i < 48 ? 0.019 : 0.016
    const o = prev * Math.exp(0.3 * s * gauss(rnd))
    const c = prev * Math.exp(mu + s * gauss(rnd))
    const h = Math.max(o, c) * (1 + Math.abs(gauss(rnd)) * s * 0.45)
    const l = Math.min(o, c) * (1 - Math.abs(gauss(rnd)) * s * 0.45)
    const v = 180e6 * (0.75 + 0.5 * rnd()) * (Math.abs(c - prev) / prev > 0.025 ? 1.7 : 1)
    prev = c
    out.push({ t: d.toISOString().slice(0, 10), o: r2(o), h: r2(h), l: r2(l), c: r2(c), v: Math.round(v) })
  }
  return out
})()

/* ---------- Kaplan–Meier: a three-arm trial ---------- */

export const survivalArms: SurvivalArm[] = (() => {
  const arms = [
    { id: 'soc', label: 'Standard care', short: 'SoC', median: 13.4, color: 'var(--fg-3)' },
    { id: 'low', label: 'Velatinib 10 mg', short: '10 mg', median: 18, color: 'var(--teal)' },
    { id: 'high', label: 'Velatinib 20 mg', short: '20 mg', median: 24, color: 'var(--accent)' },
  ]
  const k = 1.25
  return arms.map((a, i) => {
    const rnd = seeded(3100 + i * 101)
    const lambda = a.median / Math.pow(Math.LN2, 1 / k)
    const subjects = Array.from({ length: 140 }, () => {
      const t = lambda * Math.pow(-Math.log(Math.max(rnd(), 1e-9)), 1 / k)
      const follow = 48 - rnd() * 20
      return t <= follow ? { time: r2(t), event: true } : { time: r2(follow), event: false }
    })
    return { id: a.id, label: a.label, short: a.short, color: a.color, subjects }
  })
})()

/* ---------- Flame graph: one request through an API ---------- */

const f = (name: string, module: string, self: number, ...children: FlameNode[]): FlameNode => ({ name, module, self, children })

export const profile: FlameNode = f(
  'orders-api',
  'app',
  0,
  f(
    'http.serve',
    'net/http',
    40,
    f(
      'router.dispatch',
      'app',
      30,
      f(
        'orders.create',
        'app',
        60,
        f('validate.order', 'app', 120, f('schema.check', 'app', 180)),
        f('db.tx', 'db', 40, f('pg.query', 'db', 520, f('pg.wire.read', 'db', 260)), f('pg.commit', 'db', 140)),
        f('pricing.quote', 'app', 90, f('rules.eval', 'app', 310), f('fx.rate', 'net', 160)),
        f('events.publish', 'queue', 70, f('kafka.send', 'queue', 210)),
      ),
      f('orders.list', 'app', 50, f('cache.get', 'cache', 130), f('pg.query', 'db', 240)),
    ),
    f('json.encode', 'runtime', 220),
  ),
  f('gc.mark', 'runtime', 260),
  f('scheduler', 'runtime', 90),
)

/* ---------- Bump chart: category rank of six apps ---------- */

export const quarters = ["Q1 '25", "Q2 '25", "Q3 '25", "Q4 '25", "Q1 '26", "Q2 '26", "Q3 '26", "Q4 '26"]

export const appRanks: BumpSeries[] = [
  { id: 'tasklane', label: 'Tasklane', ranks: [6, 5, 4, 3, 3, 2, 2, 1] },
  { id: 'notewell', label: 'Notewell', ranks: [1, 1, 2, 2, 1, 1, 1, 2] },
  { id: 'ledgerly', label: 'Ledgerly', ranks: [2, 3, 3, 4, 5, 4, 3, 3] },
  { id: 'pinboard', label: 'Pinboard', ranks: [3, 2, 1, 1, 2, 3, 4, 4] },
  { id: 'cadence', label: 'Cadence', ranks: [5, 6, 6, 5, 4, 5, 5, 5] },
  { id: 'loop', label: 'Loop', ranks: [4, 4, 5, 6, 6, 6, 6, 6] },
]
