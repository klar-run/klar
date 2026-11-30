import { describe, expect, it } from 'vitest'
import { fromCsv, fromJson, toCsv, toJson, toLiteral } from '../src/pages/charts/try/codec'

const fmt = (v: number) => `${v}%`
const original = [
  { label: 'A', value: 1, at: new Date('2026-01-05'), format: fmt },
  { label: 'B', value: 2, at: new Date('2026-02-05'), format: fmt },
]

describe('try-your-data codec', () => {
  it('round-trips JSON, restoring Dates and hidden functions by position', () => {
    const text = toJson(original)
    expect(text).not.toContain('format')
    expect(text).toContain('"2026-01-05"')
    const back = fromJson(text.replace('"value": 2', '"value": 9'), original).value as typeof original
    expect(back[1].value).toBe(9)
    expect(back[1].at).toBeInstanceOf(Date)
    expect(back[1].format).toBe(fmt)
  })
  it('gives new rows the first row’s functions', () => {
    const back = fromJson('[{"label":"A","value":1},{"label":"B","value":2},{"label":"C","value":3}]', original).value as typeof original
    expect(back[2].format).toBe(fmt)
  })
  it('reports JSON errors instead of throwing', () => {
    expect(fromJson('[{', original).error).toBeTruthy()
  })
  it('round-trips CSV with types taken from the original columns', () => {
    const csv = toCsv(original)
    expect(csv.split('\n')[0]).toBe('label,value,at')
    const back = fromCsv(csv + '\nC,3,2026-03-05', original).value as typeof original
    expect(back).toHaveLength(3)
    expect(back[2]).toMatchObject({ label: 'C', value: 3 })
    expect(back[2].at).toBeInstanceOf(Date)
  })
  it('reads quoted cells, tabs and semicolons', () => {
    expect((fromCsv('label;value\n"x; y";4', original).value as typeof original)[0]).toMatchObject({ label: 'x; y', value: 4 })
    expect((fromCsv('label\tvalue\nz\t5', original).value as typeof original)[0]).toMatchObject({ label: 'z', value: 5 })
  })
  it('packs long number arrays onto few lines', () => {
    const text = toJson({ values: Array.from({ length: 60 }, (_, i) => i * 101) })
    expect(text.split('\n').length).toBeLessThan(12)
    expect(JSON.parse(text).values).toHaveLength(60)
  })
  it('writes Dates as new Date() in copied code', () => {
    expect(toLiteral(original)).toContain("new Date('2026-01-05')")
  })
})
