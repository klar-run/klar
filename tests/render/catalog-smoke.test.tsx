// @vitest-environment jsdom
/**
 * Smoke test: every chart in the atlas catalog mounts inside <ThemeScope> without throwing,
 * in both themes. The list comes from the live catalog (tests/catalog-source.ts), so charts
 * added later are covered without touching this file.
 */
import { createElement, Suspense } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ThemeScope } from '@/components/ThemeScope'
import { catalog } from '../catalog-source'
import { installDomMocks } from '../helpers/dom'

beforeAll(() => installDomMocks())
afterEach(() => cleanup())

describe('catalog', () => {
  it('has charts, with unique ids and the fields the atlas and the MCP rely on', () => {
    expect(catalog.length).toBeGreaterThan(50)
    const ids = catalog.map((e) => e.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    for (const e of catalog) {
      expect(e.id, 'id').toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(e.name, `${e.id} name`).toBeTruthy()
      expect(e.description.length, `${e.id} description`).toBeGreaterThan(20)
      expect(e.file, `${e.id} file`).toMatch(/^src\/(components\/charts|dashboards)\//)
      expect(e.exportName, `${e.id} exportName`).toMatch(/^[A-Za-z][A-Za-z0-9]*$/)
      expect(typeof e.render, `${e.id} render`).toMatch(/function|object/)
    }
  })
})

describe.each(['light', 'dark'] as const)('every catalog entry renders (%s)', (theme) => {
  it.each(catalog.map((e) => [e.id, e] as const))('%s', async (_id, entry) => {
    const errors: unknown[] = []
    const spy = vi.spyOn(console, 'error').mockImplementation((...args) => void errors.push(args[0]))
    try {
      const { container } = render(
        <ThemeScope theme={theme} accent="#3366ff">
          <Suspense fallback={null}>{createElement(entry.render as () => React.ReactNode)}</Suspense>
        </ThemeScope>,
      )
      // Let effects, measurements and any lazy specimen settle.
      await new Promise((r) => setTimeout(r, 0))
      const scope = container.querySelector('.klar')!
      expect(scope).toBeTruthy()
      expect(scope.classList.contains('dark')).toBe(theme === 'dark')
      expect(scope.children.length, 'rendered something').toBeGreaterThan(0)
      // Charts are SVG, canvas or (for the meters and matrices) plain elements; all leave real markup.
      expect(scope.querySelectorAll('*').length, 'drew a chart').toBeGreaterThan(3)
      // No NaN leaked into SVG geometry.
      const bad = [...scope.querySelectorAll('svg *')].filter((el) =>
        ['d', 'x', 'y', 'cx', 'cy', 'r', 'width', 'height', 'x1', 'x2', 'y1', 'y2', 'transform', 'points'].some((a) => /NaN|undefined/.test(el.getAttribute(a) ?? '')),
      )
      expect(bad.map((el) => el.outerHTML.slice(0, 160)), 'NaN in SVG attributes').toEqual([])
      // React reports render errors and invalid DOM through console.error.
      const real = errors.filter((e) => !/not wrapped in act|inside a test was not wrapped/.test(String(e)))
      expect(real.map((e) => String(e).slice(0, 300)), 'console.error during render').toEqual([])
    } finally {
      spy.mockRestore()
    }
  })
})
