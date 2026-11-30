// @vitest-environment jsdom
/**
 * "Try your data": every chart whose specimen passes data through props resolves into
 * editable fields, and renders again from its own data after a trip through the editor
 * (JSON out, JSON back in). New charts are covered without touching this file; the
 * coverage floor below catches a change that quietly breaks the resolver.
 */
import { createElement } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ThemeScope } from '@/components/ThemeScope'
import { resolveDemo, type Demo } from '@/pages/charts/try/resolve'
import { fromJson, toJson } from '@/pages/charts/try/codec'
import { codeFor } from '@/pages/charts/try/TryData'
import { TryValues, liveSpecimen } from '@/pages/charts/try/live'
import { catalog } from '../catalog-source'
import { installDomMocks } from '../helpers/dom'

beforeAll(() => installDomMocks())
afterEach(() => cleanup())

const reusable = catalog.filter((e) => e.source === 'kit' || ['basic', 'finance', 'science', 'bi', 'tech'].includes(e.source))

const resolved = new Map<string, Demo>()
beforeAll(async () => {
  for (const e of catalog) {
    const r = await resolveDemo(e)
    if (r.ok) resolved.set(e.id, r.demo)
  }
})

describe('try your data', () => {
  it('has every lucide icon a specimen imports (try/icons.ts)', async () => {
    const { readFileSync, readdirSync } = await import('node:fs')
    const icons = await import('@/pages/charts/try/icons')
    const dirs = ['src/pages/charts/specimens', 'src/pages/charts/advanced']
    const used = dirs.flatMap((d) =>
      readdirSync(d)
        .filter((f) => f.endsWith('.tsx'))
        .flatMap((f) => [...readFileSync(`${d}/${f}`, 'utf8').matchAll(/import\s*\{([^}]*)\}\s*from\s*'lucide-react'/g)].flatMap((m) => m[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]))),
    ).filter(Boolean)
    expect(used.filter((n) => !(n in icons))).toEqual([])
  })

  it('swaps edited data into the specimen', async () => {
    const entry = catalog.find((e) => e.id === 'basic-horizontal-bar')!
    const demo = resolved.get(entry.id)!
    const Live = (await liveSpecimen(entry, demo))!
    const { getAllByText } = render(
      <ThemeScope theme="light">
        <TryValues value={{ data: [{ label: 'Nordic sales', value: 120, compare: 90 }] }}>{createElement(Live)}</TryValues>
      </ThemeScope>,
    )
    expect(getAllByText('Nordic sales').length).toBeGreaterThan(0)
  })

  it('covers most reusable charts', () => {
    const covered = reusable.filter((e) => resolved.has(e.id)).length
    expect(covered, `${covered} of ${reusable.length} reusable charts`).toBeGreaterThanOrEqual(79)
  })

  it('leaves dashboard charts alone (their data is built in)', () => {
    const dash = catalog.filter((e) => !reusable.includes(e))
    expect(dash.filter((e) => resolved.has(e.id)).map((e) => e.id)).toEqual([])
  })

  it.each(reusable.map((e) => [e.id, e] as const))('%s renders from edited data', (id, entry) => {
    const demo = resolved.get(id)
    if (!demo) return
    const values: Record<string, unknown> = {}
    for (const f of demo.fields) {
      if (f.kind !== 'data') continue
      const back = fromJson(toJson(f.value), f.value)
      expect(back.error, `${id}.${f.name}`).toBeUndefined()
      values[f.name] = back.value
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const { container } = render(<ThemeScope theme="dark">{createElement(demo.Component, { ...demo.props, ...values })}</ThemeScope>)
      expect(container.querySelector('svg, table, [role]'), id).toBeTruthy()
    } finally {
      spy.mockRestore()
    }
    const code = codeFor(entry, demo, values)
    expect(code).toContain(`<${entry.exportName}`)
  })

  it.each(reusable.map((e) => [e.id, e] as const))('%s: the specimen itself renders with edited values', async (id, entry) => {
    const demo = resolved.get(id)
    if (!demo) return
    const Live = await liveSpecimen(entry, demo)
    expect(Live, `${id} specimen builds`).toBeTruthy()
    const values: Record<string, unknown> = {}
    for (const f of demo.fields) if (f.kind === 'data') values[f.name] = fromJson(toJson(f.value), f.value).value
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const { container } = render(
        <ThemeScope theme="light">
          <TryValues value={values}>{createElement(Live!)}</TryValues>
        </ThemeScope>,
      )
      expect(container.querySelector('svg, table, [role]'), id).toBeTruthy()
    } finally {
      spy.mockRestore()
    }
  })
})
