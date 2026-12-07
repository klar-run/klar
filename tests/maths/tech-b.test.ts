/**
 * Burndown (working-day ideal line, least-squares velocity, forecast date), cumulative
 * flow (arrival / departure curves, horizontal lag, Little's law) and latency CDF
 * (R type 7 quantiles, ECDF) against values worked out by hand.
 *
 * Quantile references: R 4.x `quantile(x, probs, type = 7)` (the default), e.g.
 * `quantile(1:10, c(.5, .9, .95, .99, .999))` = 5.5, 9.1, 9.55, 9.91, 9.991.
 */
import { describe, expect, it } from 'vitest'
import { burndownModel, burndownToRows, type BurnDay } from '@/components/charts/tech/Burndown'
import { cumulativeFlowToRows, flowCurves, flowLag, littlesLaw, type FlowDay } from '@/components/charts/tech/CumulativeFlow'
import { ecdf, latencyCdfToRows, latencyQuantiles, percentileName, sortSamples } from '@/components/charts/tech/LatencyCDF'
import { dayNumber, isoOf, linearFit } from '@/components/charts/tech/tech-b-util'
import { quantile } from '@/components/charts/science/util'
import { seeded } from '@/lib/format'

/* Sprint Mon 2026-11-30 → Fri 2026-12-11: 12 calendar days, 10 working days. */
const START = '2026-11-30'
const END = '2026-12-11'
const day = (k: number) => isoOf(dayNumber(START) + k)

describe('linearFit', () => {
  it('ordinary least squares', () => {
    // x̄ = 2.5, ȳ = 3.75, Sxy = 3.5, Sxx = 5 → slope 0.7, intercept 2
    const f = linearFit([1, 2, 3, 4], [2, 4, 5, 4])
    expect(f.slope).toBeCloseTo(0.7, 12)
    expect(f.intercept).toBeCloseTo(2, 12)
  })
  it('degenerate input has slope 0', () => {
    expect(linearFit([], [])).toEqual({ slope: 0, intercept: 0 })
    expect(linearFit([3], [7])).toEqual({ slope: 0, intercept: 7 })
    expect(linearFit([2, 2, 2], [1, 2, 3])).toEqual({ slope: 0, intercept: 2 })
  })
})

describe('burndownModel: ideal line', () => {
  it('falls only on working days and is flat over the weekend', () => {
    const m = burndownModel([], { start: START, end: END, startScope: 50 })
    expect(m.days).toBe(12)
    expect(m.totalWork).toBe(10)
    expect(m.ideal).toHaveLength(13)
    // boundary b = end of day b − 1; 5 points per working day
    expect(m.ideal.slice(0, 6)).toEqual([50, 45, 40, 35, 30, 25])
    expect(m.ideal[6]).toBe(25) // Saturday
    expect(m.ideal[7]).toBe(25) // Sunday
    expect(m.ideal[8]).toBe(20) // Monday of week two
    expect(m.ideal[12]).toBe(0)
  })

  it('treats holidays as non-working', () => {
    const m = burndownModel([], { start: START, end: END, startScope: 45, holidays: ['2026-12-03'] })
    expect(m.totalWork).toBe(9)
    expect(m.isWorking(3)).toBe(false)
    expect(m.ideal[3]).toBeCloseTo(30, 12) // 45 × (1 − 3/9)
    expect(m.ideal[4]).toBeCloseTo(30, 12) // the holiday stays flat
    expect(m.ideal[5]).toBeCloseTo(25, 12)
  })

  it('respects a custom working week', () => {
    // Sunday to Thursday
    const m = burndownModel([], { start: START, end: END, startScope: 10, workdays: [0, 1, 2, 3, 4] })
    // Mon–Thu, Sun, Mon–Thu
    expect(m.totalWork).toBe(9)
    expect(m.isWorking(4)).toBe(false) // Friday Dec 4
    expect(m.isWorking(6)).toBe(true) // Sunday Dec 6
  })
})

describe('burndownModel: velocity and forecast', () => {
  const steady: BurnDay[] = [36, 32, 28, 24, 20].map((r, k) => ({ date: day(k), remaining: r, scope: 40 }))

  it('fits completed work against working days', () => {
    const m = burndownModel(steady, { start: START, end: END, startScope: 40 })
    expect(m.velocity).toBeCloseTo(4, 12)
    expect(m.points.map((p) => p.completed)).toEqual([0, 4, 8, 12, 16, 20])
  })

  it('walks the working days ahead to the forecast date', () => {
    // 20 left at 4 a day = 5 working days: Mon Dec 7 … Fri Dec 11
    const m = burndownModel(steady, { start: START, end: END, startScope: 40 })
    expect(m.forecast).toMatchObject({ date: '2026-12-11', late: 0, at: 12 })
    expect(m.forecast!.workDaysLeft).toBeCloseTo(5, 12)
    // the projection is flat over the weekend
    expect(m.projection[0]).toEqual([5, 20])
    expect(m.projection.find(([b]) => b === 7)![1]).toBeCloseTo(20, 12)
    expect(m.projection.find(([b]) => b === 8)![1]).toBeCloseTo(16, 12)
    expect(m.projection[m.projection.length - 1]).toEqual([12, 0])
  })

  it('counts lateness in working days', () => {
    const m = burndownModel(steady, { start: START, end: '2026-12-09', startScope: 40 })
    expect(m.forecast!.late).toBe(2) // finishes Fri, deadline Wed
    const early = burndownModel(steady, { start: START, end: '2026-12-15', startScope: 40 })
    expect(early.forecast!.late).toBe(-2) // Mon 14 and Tue 15 to spare
  })

  it('marks scope steps without disturbing velocity', () => {
    const days: BurnDay[] = [
      { date: day(0), remaining: 36, scope: 40 },
      { date: day(1), remaining: 32 },
      { date: day(2), remaining: 34, scope: 46, note: 'Hotfix' },
      { date: day(3), remaining: 30 },
      { date: day(4), remaining: 26 },
    ]
    const m = burndownModel(days, { start: START, end: END })
    expect(m.startScope).toBe(40)
    expect(m.changes).toEqual([{ b: 3, date: day(2), delta: 6, scope: 46, note: 'Hotfix' }])
    expect(m.velocity).toBeCloseTo(4, 12)
    // 26 / 4 = 6.5 working days from Mon Dec 7: half-way through Tue Dec 15
    expect(m.forecast!.at).toBeCloseTo(15.5, 12)
    expect(m.forecast!.date).toBe('2026-12-15')
    expect(m.forecast!.late).toBe(2)
  })

  it('fits only the last `window` working days', () => {
    const days: BurnDay[] = [
      { date: day(0), remaining: 18, scope: 20 },
      { date: day(1), remaining: 16, scope: 20 },
      { date: day(2), remaining: 10, scope: 20 },
    ]
    // working-day clock 1, 2, 3 with completed 2, 4, 10: slope = 8 / 2 = 4
    expect(burndownModel(days, { start: START, end: END, window: 2 }).velocity).toBeCloseTo(4, 12)
    // with the start point (0, 0) too: x̄ = 1.5, ȳ = 4, Sxy = 6 + 1 + 0 + 9 = 16, Sxx = 5 → 3.2
    expect(burndownModel(days, { start: START, end: END, window: 5 }).velocity).toBeCloseTo(3.2, 12)
  })

  it('weekend snapshots are kept but left out of the fit', () => {
    const days: BurnDay[] = [...steady, { date: day(5), remaining: 20, scope: 40 }, { date: day(6), remaining: 20, scope: 40 }]
    const m = burndownModel(days, { start: START, end: END, startScope: 40 })
    expect(m.points).toHaveLength(8)
    expect(m.velocity).toBeCloseTo(4, 12)
    expect(m.forecast!.date).toBe('2026-12-11')
  })

  it('no progress gives no forecast; nothing left finishes on the last snapshot', () => {
    const flat = burndownModel([{ date: day(0), remaining: 40, scope: 40 }, { date: day(1), remaining: 40, scope: 40 }], { start: START, end: END })
    expect(flat.forecast).toBeNull()
    expect(flat.projection).toEqual([])
    const done = burndownModel([{ date: day(0), remaining: 5, scope: 10 }, { date: day(1), remaining: 0, scope: 10 }], { start: START, end: END })
    expect(done.forecast).toMatchObject({ at: 2, date: day(1), late: -8, workDaysLeft: 0 })
  })

  it('empty data is safe', () => {
    const m = burndownModel([], { end: END })
    expect(m.points).toHaveLength(1)
    expect(m.forecast).toMatchObject({ workDaysLeft: 0 })
    expect(m.ideal.every(Number.isFinite)).toBe(true)
  })

  it('rows: one per calendar day of the sprint', () => {
    const rows = burndownToRows(steady, { start: START, end: END, startScope: 40 })
    expect(rows).toHaveLength(12)
    expect(rows[0]).toEqual({ date: START, workingDay: true, ideal: 36, remaining: 36, completed: 4, scope: 40, note: '' })
    expect(rows[5]).toMatchObject({ date: '2026-12-05', workingDay: false, ideal: 20, remaining: null })
    expect(rows[11]).toMatchObject({ date: END, ideal: 0 })
  })
})

describe('cumulative flow', () => {
  const states = ['backlog', 'progress', 'review', 'done'].map((id) => ({ id, label: id }))

  it('arrivals and departures from the commitment point', () => {
    const data: FlowDay[] = [
      { date: '2026-01-05', counts: [5, 2, 1, 0] },
      { date: '2026-01-06', counts: [6, 2, 2, 1] },
    ]
    const c = flowCurves(data, 1, 3)
    expect(c.arrivals).toEqual([3, 5])
    expect(c.departures).toEqual([0, 1])
    expect(c.wip).toEqual([3, 4])
  })

  it('horizontal lag interpolates the arrivals curve', () => {
    const A = [2, 4, 6, 8, 10]
    const D = [0, 1, 3, 5, 7]
    expect(flowLag(A, D, 4)).toBeCloseTo(1.5, 12) // A(x) = 7 at x = 2.5
    expect(flowLag(A, D, 2)).toBeCloseTo(1.5, 12) // A(x) = 3 at x = 0.5
    expect(flowLag(A, D, 0)).toBeNull() // entered before the data starts
    expect(flowLag(A, D, 1)).toBeNull()
    // uneven day spacing (a weekend gap between index 2 and 3)
    expect(flowLag(A, D, 4, [0, 1, 2, 5, 6])).toBeCloseTo(2.5, 12) // x = 2 + 0.5 × 3
    expect(flowLag([], [], 0)).toBeNull()
  })

  it("Little's law over a window", () => {
    const c = { arrivals: [2, 4, 6, 8, 10], departures: [0, 1, 3, 5, 7], wip: [2, 3, 3, 3, 3] }
    const l = littlesLaw(c, [0, 1, 2, 3, 4])
    expect(l.avgWip).toBeCloseTo(2.8, 12)
    expect(l.throughput).toBeCloseTo(1.75, 12)
    expect(l.arrivalRate).toBeCloseTo(2, 12)
    expect(l.cycleTime).toBeCloseTo(1.6, 12)
    const tail = littlesLaw(c, [0, 1, 2, 3, 4], 2, 4)
    expect(tail.avgWip).toBe(3)
    expect(tail.throughput).toBe(2)
    expect(tail.cycleTime).toBe(1.5)
    expect(littlesLaw({ arrivals: [], departures: [], wip: [] }, []).cycleTime).toBeNull()
    expect(littlesLaw({ arrivals: [1, 1], departures: [0, 0], wip: [1, 1] }, [0, 1]).cycleTime).toBeNull()
  })

  it('steady flow: Little’s law and the horizontal lag agree', () => {
    // 2 items start a day and each takes exactly 3 days
    const t = Array.from({ length: 11 }, (_, i) => i)
    const arrivals = t.map((x) => 2 * x + 6)
    const departures = t.map((x) => 2 * x)
    const c = { arrivals, departures, wip: arrivals.map((a, i) => a - departures[i]) }
    const l = littlesLaw(c, t)
    expect(l.avgWip).toBe(6)
    expect(l.throughput).toBe(2)
    expect(l.cycleTime).toBe(3)
    expect(flowLag(arrivals, departures, 10)).toBeCloseTo(3, 12)
  })

  it('rows carry each state, WIP and the curves', () => {
    const rows = cumulativeFlowToRows(states, [{ date: '2026-01-05', counts: [5, 2, 1, 4] }], 'progress', 'done')
    expect(rows).toEqual([{ date: '2026-01-05', backlog: 5, progress: 2, review: 1, done: 4, wip: 3, arrivals: 7, departures: 4 }])
  })
})

describe('latency quantiles and ECDF', () => {
  it('R type 7 on 1:10', () => {
    const q = latencyQuantiles([10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
    ;[5.5, 9.1, 9.55, 9.91, 9.991].forEach((v, i) => expect(q[i]).toBeCloseTo(v, 10))
  })

  it('R type 7 on an unsorted sample', () => {
    // quantile(c(12, 3, 7, 20, 15), c(.25, .5, .9)) = 7, 12, 18
    expect(latencyQuantiles([12, 3, 7, 20, 15], [0.25, 0.5, 0.9])).toEqual([7, 12, 18])
    expect(latencyQuantiles([42], [0.5, 0.99])).toEqual([42, 42])
    expect(latencyQuantiles([], [0.5])[0]).toBeNaN()
  })

  it('agrees with the science collection quantile', () => {
    const rnd = seeded(7)
    const xs = Array.from({ length: 997 }, () => Math.exp(4 + rnd() * 2))
    const s = sortSamples(xs)
    const ps = [0.5, 0.9, 0.95, 0.99, 0.999]
    expect(latencyQuantiles(xs, ps)).toEqual(ps.map((p) => quantile(s, p)))
  })

  it('ECDF is the share of samples at or under x', () => {
    const s = [1, 2, 2, 3]
    expect(ecdf(s, 0.5)).toBe(0)
    expect(ecdf(s, 1)).toBe(0.25)
    expect(ecdf(s, 2)).toBe(0.75)
    expect(ecdf(s, 2.5)).toBe(0.75)
    expect(ecdf(s, 3)).toBe(1)
    expect(ecdf([], 3)).toBe(0)
  })

  it('sortSamples drops non-finite and, on a log axis, non-positive values', () => {
    expect(sortSamples([3, NaN, -1, 0, 2, Infinity])).toEqual([-1, 0, 2, 3])
    expect(sortSamples([3, NaN, -1, 0, 2], true)).toEqual([2, 3])
  })

  it('percentile names and rows', () => {
    expect([0.5, 0.9, 0.95, 0.99, 0.999].map(percentileName)).toEqual(['p50', 'p90', 'p95', 'p99', 'p99.9'])
    const rows = latencyCdfToRows([{ label: 'a', values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }, { label: 'b', values: [] }], [0.5, 0.9], 8)
    expect(rows[0]).toEqual({ series: 'a', samples: 10, mean: 5.5, p50: 5.5, p90: 9.1, underSlo: 0.8 })
    expect(rows[1]).toEqual({ series: 'b', samples: 0, mean: null, p50: null, p90: null, underSlo: null })
  })
})
