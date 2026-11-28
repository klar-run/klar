/** BI helpers, the basic-chart foundation (scales, ticks, locale formatting) and lib/format. */
import { describe, expect, it } from 'vitest'
import { dodge, niceDomain as biDomain, niceTicks as biTicks, signed, textW, trimTick, wrap2 } from '@/components/charts/bi/util'
import { bandScale, extent, formatter, linearScale, niceTicks } from '@/components/charts/basic/core'
import { fmt, seeded, series } from '@/lib/format'

describe('bi/util', () => {
  it('niceTicks cover the range on round steps', () => {
    expect(biTicks(0, 100)).toEqual([0, 20, 40, 60, 80, 100])
    expect(biTicks(0, 1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(biTicks(0, 10, 4)).toEqual([0, 2.5, 5, 7.5, 10])
    expect(biTicks(3, 47)).toEqual([10, 20, 30, 40])
    expect(biTicks(5, 5)).toEqual([5]) // degenerate range
    for (const t of biTicks(-37, 212, 6)) {
      expect(t).toBeGreaterThanOrEqual(-37)
      expect(t).toBeLessThanOrEqual(212)
    }
  })

  it('niceDomain pads the data and lands on tick values', () => {
    const [lo, hi] = biDomain(12, 88)
    expect(lo).toBeLessThanOrEqual(12)
    expect(hi).toBeGreaterThanOrEqual(88)
    expect(lo % 20).toBe(0)
    expect(hi % 20).toBe(0)
  })

  it('dodge leaves labels alone when they already fit', () => {
    expect(dodge([10, 40, 80], 12, 0, 100)).toEqual([10, 40, 80])
  })

  it('dodge separates colliding labels by at least the gap, centred on their mean', () => {
    const out = dodge([50, 52, 54], 12, 0, 200)
    expect(out).toEqual([40, 52, 64]) // mean 52, spread ±12
    const out2 = dodge([30, 31], 10, 0, 100)
    expect(out2[1] - out2[0]).toBeCloseTo(10, 12)
    expect((out2[0] + out2[1]) / 2).toBeCloseTo(30.5, 12)
  })

  it('dodge keeps input order, the minimum gap and the bounds on a crowded axis', () => {
    const rnd = seeded(21)
    for (let round = 0; round < 40; round++) {
      const n = 3 + Math.floor(rnd() * 8)
      const gap = 11
      const lo = 5
      const hi = 5 + gap * (n - 1) + rnd() * 80 // always enough room
      const want = Array.from({ length: n }, () => lo + rnd() * (hi - lo))
      const out = dodge(want, gap, lo, hi)
      const order = want.map((_, i) => i).sort((a, b) => want[a] - want[b])
      order.forEach((k, j) => {
        expect(out[k]).toBeGreaterThanOrEqual(lo - 1e-9)
        expect(out[k]).toBeLessThanOrEqual(hi + 1e-9)
        if (j > 0) expect(out[k] - out[order[j - 1]]).toBeGreaterThanOrEqual(gap - 1e-9)
      })
    }
  })

  it('dodge slides a stack back inside the bounds', () => {
    const out = dodge([98, 99, 100], 10, 0, 100)
    expect(out).toEqual([80, 90, 100])
    expect(dodge([0, 1], 10, 0, 100)).toEqual([0, 10])
  })

  it('text helpers', () => {
    expect(textW('abcd', 10)).toBeCloseTo(22.4, 10)
    expect(textW('abcd', 10, 600)).toBeCloseTo(24, 10)
    expect(signed(4.2, (v) => v.toFixed(1))).toBe('+4.2')
    expect(signed(-4.2, (v) => v.toFixed(1))).toBe('−4.2')
    expect(trimTick('$40.0M')).toBe('$40M')
    expect(trimTick('80.0%')).toBe('80%')
    expect(trimTick('12.5%')).toBe('12.5%')
    expect(wrap2('Short', 200)).toEqual(['Short'])
    const lines = wrap2('Enterprise platform and services revenue', 120)
    expect(lines).toHaveLength(2)
    for (const l of lines) expect(textW(l, 11)).toBeLessThanOrEqual(120)
  })
})

describe('basic/core scales', () => {
  it('niceTicks bracket the data on 1-2-5 steps', () => {
    expect(niceTicks(0, 100)).toEqual([0, 20, 40, 60, 80, 100])
    expect(niceTicks(3, 47)).toEqual([0, 10, 20, 30, 40, 50])
    expect(niceTicks(0, 1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(niceTicks(-12, 37, 5)).toEqual([-20, -10, 0, 10, 20, 30, 40])
    expect(niceTicks(0.1, 0.3, 4)).toEqual([0.1, 0.15, 0.2, 0.25, 0.3])
    expect(niceTicks(5, 5)).toEqual([5, 6, 7, 8, 9, 10]) // equal bounds widen to [5, 10] instead of dividing by zero
    expect(niceTicks(NaN, 3)).toEqual([0])
    const t = niceTicks(1234, 98765, 6)
    expect(t[0]).toBeLessThanOrEqual(1234)
    expect(t.at(-1)!).toBeGreaterThanOrEqual(98765)
  })

  it('linearScale maps, exposes its nice domain and inverts exactly', () => {
    const s = linearScale([3, 47], [400, 0])
    expect(s.domain).toEqual([0, 50])
    expect(s.range).toEqual([400, 0])
    expect(s.ticks).toEqual([0, 10, 20, 30, 40, 50])
    expect(s(0)).toBe(400)
    expect(s(50)).toBe(0)
    expect(s(25)).toBe(200)
    for (const v of [0, 3, 12.5, 47, 50, 63]) expect(s.invert(s(v))).toBeCloseTo(v, 10)
    for (const px of [0, 1, 137.25, 400]) expect(s(s.invert(px))).toBeCloseTo(px, 10)
  })

  it('linearScale options: zero and nice = false', () => {
    const z = linearScale([20, 80], [0, 100], { zero: true })
    expect(z.domain[0]).toBe(0)
    const neg = linearScale([-30, -5], [0, 100], { zero: true })
    expect(neg.domain[1]).toBe(0)
    const raw = linearScale([3, 47], [0, 440], { nice: false })
    expect(raw.domain).toEqual([3, 47])
    expect(raw.ticks).toEqual([10, 20, 30, 40]) // only ticks inside the raw domain
    expect(raw(3)).toBe(0)
    expect(raw(47)).toBe(440)
    expect(raw.invert(220)).toBeCloseTo(25, 10)
  })

  it('bandScale places bands and finds the band under a pixel', () => {
    const b = bandScale(4, [0, 400], 0.25)
    expect(b.step).toBe(100)
    expect(b.bandwidth).toBe(75)
    expect(b(0)).toBe(12.5) // half the gap on each side
    expect(b(3)).toBe(312.5)
    expect(b.indexAt(0)).toBe(0)
    expect(b.indexAt(99.9)).toBe(0)
    expect(b.indexAt(100)).toBe(1)
    expect(b.indexAt(250)).toBe(2)
    expect(b.indexAt(399)).toBe(3)
    expect(b.indexAt(-50)).toBe(0) // clamped
    expect(b.indexAt(9999)).toBe(3)
    for (let i = 0; i < 4; i++) expect(b.indexAt(b(i) + b.bandwidth / 2)).toBe(i)
    const off = bandScale(5, [40, 540])
    for (let i = 0; i < 5; i++) expect(off.indexAt(off(i) + 1)).toBe(i)
    expect(bandScale(0, [0, 100]).step).toBe(0)
  })

  it('extent ignores non-finite values', () => {
    expect(extent([3, NaN, -2, Infinity, 9])).toEqual([-2, 9])
    expect(extent([])).toEqual([0, 1])
  })
})

describe('basic/core formatter', () => {
  // Intl output uses U+00A0 / U+202F spaces; normalise them so the expectations stay readable.
  const plain = (s: string) => s.replace(/[  ]/g, ' ')

  it('en-US / USD', () => {
    const f = formatter()
    expect(f.number(12480)).toBe('12,480')
    expect(f.number(3.14159, 2)).toBe('3.14')
    expect(f.percent(0.345, 1)).toBe('34.5%')
    expect(f.currency(1234.5, 2)).toBe('$1,234.50')
    expect(f.currency(1234.5)).toBe('$1,235')
    expect(f.compact(12500)).toBe('12.5K')
    expect(f.currencyCompact(1_200_000)).toBe('$1.2M')
    expect(f.delta(4.2)).toBe('+4.2')
    expect(f.delta(-4.2)).toBe('−4.2')
    expect(f.delta(0)).toBe('0.0')
    expect(f.date('2026-11-27T12:00:00Z', { month: 'short', day: 'numeric', timeZone: 'UTC' })).toBe('Nov 27')
  })

  it("de-DE / EUR: '1.234,50 €'", () => {
    const f = formatter('de-DE', 'EUR')
    expect(plain(f.currency(1234.5, 2))).toBe('1.234,50 €')
    expect(f.number(1234567.891, 2)).toBe('1.234.567,89')
    expect(plain(f.percent(0.345, 1))).toBe('34,5 %')
    expect(f.delta(-4.25, 2)).toBe('−4,25')
    expect(plain(f.currencyCompact(1_200_000))).toBe('1,2 Mio. €')
    expect(f.date('2026-11-27T12:00:00Z', { month: 'short', day: 'numeric', timeZone: 'UTC' })).toBe('27. Nov.')
  })

  it('other locales and caching', () => {
    expect(plain(formatter('fr-FR', 'EUR').currency(1234.5, 2))).toBe('1 234,50 €')
    expect(formatter('en-GB', 'GBP').currency(99)).toBe('£99')
    expect(formatter('ja-JP', 'JPY').currency(1500)).toMatch(/^[¥￥]1,500$/)
    expect(formatter('de-DE', 'EUR')).toBe(formatter('de-DE', 'EUR')) // one instance per locale|currency
    expect(formatter('de-DE', 'EUR')).not.toBe(formatter('de-DE', 'USD'))
  })
})

describe('lib/format', () => {
  it('seeded is the Lehmer / Park–Miller "minimal standard" generator', () => {
    // Park & Miller (1988): with seed 1 the first values are 16807, 282475249, 1622650073, and
    // the 10,000th is 1043618065 — the published check value for a correct implementation.
    const M = 2147483647
    const r = seeded(1)
    expect(Math.round(r() * M)).toBe(16807)
    expect(Math.round(r() * M)).toBe(282475249)
    expect(Math.round(r() * M)).toBe(1622650073)
    let last = 0
    for (let i = 3; i < 10000; i++) last = r()
    expect(Math.round(last * M)).toBe(1043618065)
  })

  it('seeded is deterministic, in (0, 1) and seed-dependent', () => {
    const a = seeded(42)
    const b = seeded(42)
    const xs = Array.from({ length: 2000 }, () => a())
    expect(Array.from({ length: 2000 }, () => b())).toEqual(xs)
    expect(Math.min(...xs)).toBeGreaterThan(0)
    expect(Math.max(...xs)).toBeLessThan(1)
    expect(xs.reduce((s, v) => s + v, 0) / xs.length).toBeCloseTo(0.5, 1)
    expect(seeded(43)()).not.toBe(xs[0])
    expect(Number.isFinite(seeded(0)())).toBe(true) // seed 0 is remapped, not stuck
    expect(Number.isFinite(seeded(-5)())).toBe(true)
  })

  it('series is deterministic, the requested length and never negative', () => {
    const a = series(60, { seed: 4, base: 40, spread: 30, trend: 0.5 })
    expect(series(60, { seed: 4, base: 40, spread: 30, trend: 0.5 })).toEqual(a)
    expect(a).toHaveLength(60)
    expect(Math.min(...a)).toBeGreaterThanOrEqual(0)
    expect(series(60, { seed: 5, base: 40, spread: 30, trend: 0.5 })).not.toEqual(a)
    expect(Math.min(...series(80, { seed: 2, base: 1, spread: 50 }))).toBeGreaterThanOrEqual(0) // clamped at zero
    // No noise and no smoothing: exactly base + trend · i.
    expect(series(4, { spread: 0, smooth: 0, base: 10, trend: 2 })).toEqual([10, 12, 14, 16])
    // An upward trend shows up in the tail.
    const up = series(200, { seed: 1, base: 10, spread: 4, trend: 1 })
    expect(up[199]).toBeGreaterThan(up[0] + 100)
  })

  it('fmt', () => {
    expect(fmt.int(12480.4)).toBe('12,480')
    expect(fmt.usd(24580)).toBe('$24,580')
    expect(fmt.usd(24580.5, 2)).toBe('$24,580.50')
    expect(fmt.short(96_000)).toBe('96K')
    expect(fmt.short(1_200_000)).toBe('1.2M')
    expect(fmt.short(3_450_000_000)).toBe('3.5B')
    expect(fmt.short(950)).toBe('950')
    expect(fmt.usdShort(1_200_000)).toBe('$1.2M')
    expect(fmt.pct(12.345, 1)).toBe('12.3%')
  })
})
