/* Demo datasets for the tech-b charts (burndown, cumulative flow, latency CDF).
   Deterministic: closed forms and seeded() only. Teams, services and releases are fictional. */
import { seeded } from '@/lib/format'
import type { BurnDay } from '@/components/charts/tech/Burndown'
import type { FlowDay, FlowState } from '@/components/charts/tech/CumulativeFlow'
import type { LatencySeries } from '@/components/charts/tech/LatencyCDF'

const DAY = 86400000
const iso = (y: number, m: number, d: number, plus = 0) => new Date(Date.UTC(y, m - 1, d) + plus * DAY).toISOString().slice(0, 10)
const isWeekend = (s: string) => {
  const w = new Date(s + 'T00:00:00Z').getUTCDay()
  return w === 0 || w === 6
}

/* ------------------------------------------------------------------ */
/*  Burndown: Checkout team, sprint 31 (two weeks, story points)       */
/* ------------------------------------------------------------------ */

export const sprint = { start: '2026-11-30', end: '2026-12-11', startScope: 42 }

/** End-of-day snapshots through Monday of week two (weekends carried flat). */
export const sprintDays: BurnDay[] = [
  { date: '2026-11-30', remaining: 40, scope: 42 },
  { date: '2026-12-01', remaining: 36, scope: 42 },
  { date: '2026-12-02', remaining: 38, scope: 47, note: 'Payment retry hotfix pulled in' },
  { date: '2026-12-03', remaining: 35, scope: 47 },
  { date: '2026-12-04', remaining: 30, scope: 47 },
  { date: '2026-12-05', remaining: 30, scope: 47 },
  { date: '2026-12-06', remaining: 30, scope: 47 },
  { date: '2026-12-07', remaining: 24, scope: 44, note: 'CSV export split to sprint 32' },
]

/* ------------------------------------------------------------------ */
/*  Burnup: Ledger 4.0 release, Oct 19 – Dec 18 2026 (story points)    */
/* ------------------------------------------------------------------ */

/** Christmas Eve and Day are off, so a forecast that slips past the deadline skips them. */
export const release = { start: '2026-10-19', end: '2026-12-18', startScope: 180, holidays: ['2026-12-24', '2026-12-25'] }

const SCOPE_STEPS: Record<string, { delta: number; note: string }> = {
  '2026-10-30': { delta: 24, note: 'PSD3 consent flow added' },
  '2026-11-20': { delta: 16, note: 'Audit findings from Aksel’s review' },
  '2026-11-27': { delta: -12, note: 'Legacy CSV export dropped' },
}

/** Daily snapshots through Dec 7 (week seven): about 4.1 points a working day against a growing scope. */
export const releaseDays: BurnDay[] = (() => {
  const rnd = seeded(431)
  const out: BurnDay[] = []
  let scope = release.startScope
  let done = 0
  for (let k = 0; k < 50; k++) {
    const date = iso(2026, 10, 19, k)
    const step = SCOPE_STEPS[date]
    if (step) scope += step.delta
    if (!isWeekend(date)) done += Math.round((3.2 + rnd() * 1.9 + (k > 28 ? 0.3 : 0)) * 2) / 2
    done = Math.min(done, scope)
    out.push({ date, remaining: scope - done, scope, note: step?.note })
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Cumulative flow: Fjordvik platform team, 10 weeks                  */
/* ------------------------------------------------------------------ */

export const flowStates: FlowState[] = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'ready', label: 'Ready' },
  { id: 'progress', label: 'In progress' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Done' },
]

/**
 * Sep 28 – Dec 6 2026, end-of-day counts. Review stalls in weeks five and six (two
 * reviewers out), so the review band swells and departures flatten, then a review
 * swarm in week seven drains it.
 */
export const flowDays: FlowDay[] = (() => {
  const rnd = seeded(2026)
  const take = (rate: number, max: number) => Math.max(0, Math.min(max, Math.floor(rate + rnd())))
  let backlog = 26
  let ready = 8
  let prog = 6
  let review = 3
  let done = 0
  const out: FlowDay[] = []
  for (let k = 0; k < 70; k++) {
    const date = iso(2026, 9, 28, k)
    if (!isWeekend(date)) {
      const week = Math.floor(k / 7)
      const stall = week === 4 || week === 5
      const swarm = week === 6
      // downstream first, so an item moves at most one state a day
      const finish = take(stall ? 0.7 : swarm ? 3.6 : 2.15, review)
      review -= finish
      done += finish
      const toReview = take(stall ? 2.3 : 2.1, prog)
      prog -= toReview
      review += toReview
      const start = take(prog > 9 ? 1.2 : 2.4, ready)
      ready -= start
      prog += start
      const refine = take(ready < 6 ? 3 : 2, backlog)
      backlog -= refine
      ready += refine
      backlog += take(2.55, 99)
    }
    out.push({ date, counts: [backlog, ready, prog, review, done] })
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Latency CDF: checkout-api POST /orders, before and after v4.12     */
/* ------------------------------------------------------------------ */

function lognormalMix(seed: number, n: number, median: number, sigma: number, tailShare: number, tailMedian: number, tailSigma: number) {
  const rnd = seeded(seed)
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const u1 = Math.max(1e-12, rnd())
    const u2 = rnd()
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
    const tail = rnd() < tailShare
    const v = tail ? tailMedian * Math.exp(tailSigma * z) : median * Math.exp(sigma * z)
    out.push(Math.round(Math.max(3, v) * 10) / 10)
  }
  return out
}

/**
 * 12,000 sampled requests in the 24 h either side of the v4.12 rollout. The new
 * connection pool lowers the median, but a cold-cache path on inventory lookups
 * fattens the tail, so p99 and the SLO share get worse.
 */
export const latencyBeforeAfter: LatencySeries[] = [
  { label: 'v4.11 · before', values: lognormalMix(4111, 12000, 92, 0.45, 0.02, 380, 0.5), color: 'var(--violet)' },
  { label: 'v4.12 · after', values: lognormalMix(4120, 12000, 78, 0.42, 0.035, 520, 0.55), color: 'var(--accent)' },
]

export const latencySlo = 300
