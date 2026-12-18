/**
 * Marey chart geometry (polyline, stats, interpolation, crossings), cycle-time maths
 * (inclusive day counts, nearest-rank percentiles, aging zones, dot stacking) and the token
 * heatmap's probability maths and text layout, against values worked by hand.
 */
import { describe, expect, it } from 'vitest'
import { clockTime, mareyCrossings, mareyPoints, mareyPositionAt, mareyTimeAt, mareyToRows, mareyTripStats, type MareyStation, type MareyTrip } from '@/components/charts/tech/MareyChart'
import { agingZone, cycleDays, cyclePercentiles, cycleRank, cycleTimeToRows, packColumn, stackOffsets } from '@/components/charts/tech/CycleTimeScatter'
import { layoutTokens, perplexity, tokenDistribution, tokenEntropy, tokenHeatmapToRows, tokenProb } from '@/components/charts/tech/TokenHeatmap'
import { lineTrips, lineStations, workItems, answerTokens, answerAttention } from '@/pages/charts/advanced/tech-d-data'

const st: MareyStation[] = [
  { id: 'a', name: 'A', km: 0 },
  { id: 'b', name: 'B', km: 10 },
  { id: 'c', name: 'C', km: 30 },
]
const kmOf = (id: string) => st.find((s) => s.id === id)?.km

// local: A 0 → B arr 10 dep 12 → C arr 32
const local: MareyTrip = { id: 'L', service: 'k', stops: [{ station: 'a', dep: 0 }, { station: 'b', arr: 10, dep: 12 }, { station: 'c', arr: 32 }] }
// express: A 4 → C 24 (passes B)
const express: MareyTrip = { id: 'E', service: 'z', stops: [{ station: 'a', dep: 4 }, { station: 'c', arr: 24 }] }
// southbound: C 0 → A 30
const south: MareyTrip = { id: 'S', stops: [{ station: 'c', dep: 0 }, { station: 'a', arr: 30 }] }

describe('Marey geometry', () => {
  it('a dwell adds a second point at departure', () => {
    expect(mareyPoints(local, kmOf)).toEqual([
      { t: 0, km: 0, stop: 0 },
      { t: 10, km: 10, stop: 1 },
      { t: 12, km: 10, stop: 1 },
      { t: 32, km: 30, stop: 2 },
    ])
  })
  it('stats: 32 min for 30 km is 56.25 km/h with 2 min dwell', () => {
    const s = mareyTripStats(local, kmOf)
    expect(s.duration).toBe(32)
    expect(s.distance).toBe(30)
    expect(s.speed).toBeCloseTo(56.25, 10)
    expect(s.dwell).toBe(2)
    expect(s.calls).toBe(3)
    expect(s.direction).toBe(1)
    expect(mareyTripStats(south, kmOf).direction).toBe(-1)
  })
  it('position and time interpolate between calls', () => {
    const p = mareyPoints(local, kmOf)
    expect(mareyPositionAt(p, 5)).toBe(5)
    expect(mareyPositionAt(p, 11)).toBe(10)
    expect(mareyPositionAt(p, 22)).toBe(20)
    expect(mareyPositionAt(p, 40)).toBeNull()
    expect(mareyTimeAt(p, 10)).toBe(10)
    expect(mareyTimeAt(p, 20)).toBe(22)
  })
  it('express overtakes the local; the southbound train meets both', () => {
    // express: km = 1.5 (t − 4) reaches B (km 10) at t = 32/3, while the local stands there (10–12).
    const x = mareyCrossings([local, express], kmOf)
    expect(x).toHaveLength(1)
    expect(x[0].kind).toBe('overtake')
    expect(x[0].t).toBeCloseTo(32 / 3, 10)
    expect(x[0].km).toBeCloseTo(10, 10)
    // south: km = 30 − t. Meets the express where 1.5 (t − 4) = 30 − t → t = 14.4; misses the local's first
    // leg (t = 15 is past its end at 10) and its dwell, then meets it where 10 + (t − 12) = 30 − t → t = 16.
    const m = mareyCrossings([local, express, south], kmOf, ['meet'])
    expect(m.map((c) => +c.t.toFixed(6))).toEqual([14.4, 16])
    expect(mareyCrossings([local, express, south], kmOf, ['overtake'])).toHaveLength(1)
  })
  it('clock times and rows', () => {
    expect(clockTime(452)).toBe('07:32')
    expect(clockTime(452.5, true)).toBe('07:32:30')
    expect(clockTime(1445)).toBe('00:05')
    expect(mareyToRows(st, [express])).toEqual([
      { trip: 'E', service: 'z', station: 'A', km: 0, arrival: '', departure: '00:04', pass: '', note: '' },
      { trip: 'E', service: 'z', station: 'C', km: 30, arrival: '00:24', departure: '', pass: '', note: '' },
    ])
  })
  it('the sample timetable: K trains take ~31 min, expresses overtake them', () => {
    const km = (id: string) => lineStations.find((s) => s.id === id)?.km
    const k = lineTrips.find((t) => t.id === 'k-n-8401')!
    const s = mareyTripStats(k, km)
    expect(s.calls).toBe(15)
    expect(s.duration).toBeGreaterThan(28)
    expect(s.duration).toBeLessThan(34)
    expect(mareyCrossings(lineTrips, km, ['overtake']).length).toBeGreaterThan(5)
  })
})

describe('cycle time', () => {
  it('counts the start and the finish day', () => {
    expect(cycleDays('2026-12-01', '2026-12-01')).toBe(1)
    expect(cycleDays('2026-11-28', '2026-12-03')).toBe(6)
  })
  it('nearest-rank percentiles', () => {
    // sorted 1 2 3 4 5 6 7 8 9 10 → 50th rank 5 → 5; 85th rank ⌈8.5⌉ = 9 → 9; 95th rank 10 → 10
    expect(cyclePercentiles([7, 1, 3, 10, 2, 9, 4, 8, 6, 5])).toEqual([5, 9, 10])
    expect(cyclePercentiles([4], [0.5, 0.85])).toEqual([4, 4])
    expect(cyclePercentiles([]).every(Number.isNaN)).toBe(true)
    expect(cycleRank([1, 2, 2, 5], 2)).toBe(0.75)
  })
  it('aging zones cut at the percentiles (inclusive)', () => {
    expect([3, 5, 6, 9, 10, 11].map((a) => agingZone(a, [5, 9, 10]))).toEqual([0, 0, 1, 1, 2, 3])
  })
  it('stacks equal keys side by side, centred', () => {
    expect(stackOffsets(['a', 'b', 'a', 'a', 'c', 'c'])).toEqual([-1, 0, 0, 1, -0.5, 0.5])
  })
  it('packs a column without overlaps', () => {
    const ys = [100, 101, 102, 140]
    const xs = packColumn(ys, 4, 60)
    expect(xs[0]).toBe(0)
    expect(xs[3]).toBe(0)
    for (let i = 0; i < ys.length; i++) for (let j = i + 1; j < ys.length; j++) expect(Math.hypot(xs[i] - xs[j], ys[i] - ys[j])).toBeGreaterThanOrEqual(9 - 0.01)
  })
  it('rows carry cycle time or age', () => {
    const rows = cycleTimeToRows(
      [
        { id: 'A', start: '2026-12-01', end: '2026-12-04', type: 'bug' },
        { id: 'B', start: '2026-12-08', state: 'review' },
      ],
      '2026-12-11',
    )
    expect(rows[0]).toMatchObject({ cycleDays: 4, ageDays: null, state: 'done' })
    expect(rows[1]).toMatchObject({ cycleDays: null, ageDays: 4, state: 'review' })
  })
  it('the sample board: 20 in progress, 100+ finished', () => {
    expect(workItems.filter((i) => !i.end)).toHaveLength(20)
    expect(workItems.filter((i) => i.end).length).toBeGreaterThan(100)
  })
})

describe('token heatmap', () => {
  it('perplexity of p = ½ everywhere is 2', () => {
    expect(perplexity([{ logprob: Math.log(0.5) }, { logprob: Math.log(0.5) }])).toBeCloseTo(2, 12)
    expect(perplexity([{ logprob: Math.log(0.25) }, { logprob: 0 }])).toBeCloseTo(2, 12) // exp(ln4 / 2)
    expect(tokenProb(Math.log(0.3))).toBeCloseTo(0.3, 12)
  })
  it('entropy: a fair coin is 1 bit; leftover mass counts as one outcome', () => {
    expect(tokenEntropy({ text: 'a', logprob: Math.log(0.5), top: [{ text: 'b', logprob: Math.log(0.5) }] })).toBeCloseTo(1, 12)
    // 0.5, 0.25 and 0.25 left over → 1.5 bits
    expect(tokenEntropy({ text: 'a', logprob: Math.log(0.5), top: [{ text: 'a', logprob: Math.log(0.5) }, { text: 'b', logprob: Math.log(0.25) }] })).toBeCloseTo(1.5, 12)
    expect(tokenEntropy({ text: 'a', logprob: 0 })).toBe(0)
    const d = tokenDistribution({ text: 'x', logprob: Math.log(0.1), top: [{ text: 'y', logprob: Math.log(0.7) }] })
    expect(d.items.map((i) => i.text)).toEqual(['y', 'x'])
    expect(d.rest).toBeCloseTo(0.2, 12)
  })
  it('lays tokens out like text', () => {
    // charW 10, padX 0, maxW 60: "Hello" 50 · " big" (gap 10 + 30) wraps · " cat" 30+10+30 = 70 wraps too · "\n" ends the line
    const b = layoutTokens(['Hello', ' big', ' cat', '\n', 'Go'], 60, 10, 20, 0)
    expect(b.map((x) => [x.x, x.y, x.w, x.label])).toEqual([
      [0, 0, 50, 'Hello'],
      [0, 20, 30, 'big'],
      [0, 40, 30, 'cat'],
      [30, 40, 10, ''],
      [0, 60, 20, 'Go'],
    ])
  })
  it('two newlines leave a blank line', () => {
    const b = layoutTokens(['ab', ' cd', '\n\n', 'ef'], 100, 10, 20, 0)
    expect(b.map((x) => [x.x, x.line])).toEqual([
      [0, 0],
      [30, 0],
      [50, 0],
      [0, 2],
    ])
  })
  it('rows and sample data are consistent', () => {
    const r = tokenHeatmapToRows(answerTokens.slice(0, 1))
    expect(r[0]).toMatchObject({ position: 1, token: 'Bergen', p: 0.96 })
    expect(r[0].alternatives).toBe('In 2.0% | On 1.0%')
    for (const row of answerAttention) expect(row.reduce((a, v) => a + v, 0)).toBeCloseTo(1, 2)
  })
})
