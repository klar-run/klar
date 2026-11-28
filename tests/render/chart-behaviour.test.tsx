// @vitest-environment jsdom
/**
 * Maths that is not exported on its own, checked through the rendered chart:
 * hexagonal binning, marching-squares contours, the Gantt critical path and the
 * network graph's fit-to-box. Plus the CSV export and the accessible data table.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ThemeScope } from '@/components/ThemeScope'
import { HexbinDensity } from '@/components/charts/science/HexbinDensity'
import { DependencyGantt, type GanttTask } from '@/components/charts/tech/DependencyGantt'
import { NetworkGraph, type NetLink, type NetNode } from '@/components/charts/tech/NetworkGraph'
import { ChartDataTable } from '@/components/charts/a11y'
import { toCsv } from '@/components/charts/export'
import { rng } from '@/components/charts/science/util'
import { seeded } from '@/lib/format'
import { HEIGHT, installDomMocks, WIDTH } from '../helpers/dom'

beforeAll(() => installDomMocks())
afterEach(() => cleanup())

/** Point at (x, y): pointer events (mouse, touch and pen share them) plus the legacy mouse event. */
function hoverAt(el: Element, x: number, y: number) {
  fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerType: 'mouse' })
  fireEvent.pointerMove(el, { clientX: x, clientY: y, pointerType: 'mouse' })
  fireEvent.mouseMove(el, { clientX: x, clientY: y })
}

const scope = (ui: React.ReactNode) => render(<ThemeScope theme="light" accent="#3366ff">{ui}</ThemeScope>)

describe('HexbinDensity', () => {
  const r = rng(5)
  const points: [number, number][] = Array.from({ length: 600 }, () => [r.normal(50, 8), r.normal(20, 3)])

  it('bin counts conserve the number of points', () => {
    const { container } = scope(<HexbinDensity points={points} height={420} contours={[]} xDomain={[0, 100]} yDomain={[0, 40]} />)
    const svg = container.querySelector('svg')!
    const hexes = [...svg.querySelectorAll('g[clip-path] > path[transform]')]
    expect(hexes.length).toBeGreaterThan(40)
    expect(hexes.length).toBeLessThanOrEqual(points.length)
    let total = 0
    let max = 0
    for (const hex of hexes) {
      const [, x, y] = hex.getAttribute('transform')!.match(/translate\(([-\d.]+),([-\d.]+)\)/)!
      // Hovering a hexagon's centre must select that same hexagon and read out its count.
      hoverAt(svg, Number(x), Number(y))
      const tip = [...container.querySelectorAll('div.truncate')].map((d) => d.textContent ?? '').find((t) => /^[\d,]+ points?$/.test(t))
      expect(tip, `readout at ${x},${y}`).toBeTruthy()
      const n = Number(tip!.replace(/[^\d]/g, ''))
      total += n
      max = Math.max(max, n)
    }
    expect(total).toBe(points.length) // every point is in exactly one bin
    // The legend's top tick is the fullest bin.
    expect(container.textContent).toContain(`${points.length.toLocaleString('en-US')} points`)
    expect(max).toBeGreaterThan(1)
  })

  it('points outside the given domain are dropped, not clamped into edge bins', () => {
    const inside = points.filter(([x, y]) => x >= 45 && x <= 55 && y >= 18 && y <= 22).length
    const { container } = scope(<HexbinDensity points={points} height={420} contours={[]} xDomain={[45, 55]} yDomain={[18, 22]} />)
    const svg = container.querySelector('svg')!
    let total = 0
    for (const hex of svg.querySelectorAll('g[clip-path] > path[transform]')) {
      const [, x, y] = hex.getAttribute('transform')!.match(/translate\(([-\d.]+),([-\d.]+)\)/)!
      hoverAt(svg, Number(x), Number(y))
      const tip = [...container.querySelectorAll('div.truncate')].map((d) => d.textContent ?? '').find((t) => /^[\d,]+ points?$/.test(t))
      total += Number(tip!.replace(/[^\d]/g, ''))
    }
    expect(total).toBe(inside)
  })

  it('marching squares draws closed contours, nested by coverage', () => {
    // One compact cloud well inside the plot: every HDR contour must be a closed loop, so each
    // segment endpoint is shared by exactly two segments.
    const { container } = scope(<HexbinDensity points={points} height={420} contours={[0.5, 0.9]} xDomain={[0, 100]} yDomain={[0, 40]} />)
    const paths = [...container.querySelectorAll('g[clip-path] > path[fill="none"]')].filter((p) => /^M[-\d.]+,[-\d.]+L/.test(p.getAttribute('d') ?? ''))
    expect(paths).toHaveLength(2)
    const boxes = paths.map((p) => {
      const segs = [...p.getAttribute('d')!.matchAll(/M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)/g)]
      expect(segs.length).toBeGreaterThan(8)
      const ends = new Map<string, number>()
      const xs: number[] = []
      const ys: number[] = []
      for (const [, x1, y1, x2, y2] of segs) {
        for (const k of [`${x1},${y1}`, `${x2},${y2}`]) ends.set(k, (ends.get(k) ?? 0) + 1)
        xs.push(+x1, +x2)
        ys.push(+y1, +y2)
      }
      const open = [...ends.values()].filter((n) => n % 2 !== 0).length
      expect(open, 'dangling segment ends').toBe(0)
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
    })
    // The 90% region contains the 50% region.
    const [inner, outer] = boxes
    expect(outer.x0).toBeLessThanOrEqual(inner.x0)
    expect(outer.x1).toBeGreaterThanOrEqual(inner.x1)
    expect(outer.y0).toBeLessThanOrEqual(inner.y0)
    expect(outer.y1).toBeGreaterThanOrEqual(inner.y1)
  })
})

describe('DependencyGantt critical path', () => {
  /*
   * A small network worked by hand (January 2026; the 5th is a Monday):
   *   A  Mon 5 – Wed 7    3 working days
   *   B  Thu 8 – Mon 12   3 working days, after A (spans a weekend)
   *   C  Thu 8            1 working day, after A
   *   D  Tue 13 – Wed 14  2 working days, after B and C
   * Critical path A → B → D (8 working days). C can finish as late as Mon 12, so it has
   * 2 working days of slack: Fri 9 and Mon 12. Counting calendar days would say 4.
   */
  const tasks: GanttTask[] = [
    { id: 'a', name: 'Alpha', stream: 's', start: '2026-01-05', end: '2026-01-07' },
    { id: 'b', name: 'Bravo', stream: 's', start: '2026-01-08', end: '2026-01-12', deps: ['a'] },
    { id: 'c', name: 'Charlie', stream: 's', start: '2026-01-08', end: '2026-01-08', deps: ['a'] },
    { id: 'd', name: 'Delta', stream: 's', start: '2026-01-13', end: '2026-01-14', deps: ['b', 'c'] },
  ]
  const slackOf = (container: HTMLElement, name: string) => {
    const row = [...container.querySelectorAll('svg g')].find((g) => [...g.children].some((c) => c.tagName === 'text' && c.textContent === name))!
    fireEvent.mouseEnter(row)
    const label = [...container.querySelectorAll('div, span')].find((el) => el.textContent === 'Slack')!
    return label.parentElement!.textContent!.replace('Slack', '').trim()
  }

  it('finds the critical path and counts slack in working days', () => {
    const { container } = scope(<DependencyGantt tasks={tasks} />)
    expect(container.querySelector('[aria-label*="critical path"]')!.getAttribute('aria-label')).toContain('4 tasks; 3 on the critical path')
    expect(slackOf(container, 'Alpha')).toBe('0d · critical')
    expect(slackOf(container, 'Bravo')).toBe('0d · critical')
    expect(slackOf(container, 'Delta')).toBe('0d · critical')
    expect(slackOf(container, 'Charlie')).toBe('2d') // Fri 9 and Mon 12; the weekend is skipped
  })

  it('working-day durations skip weekends', () => {
    const { container } = scope(<DependencyGantt tasks={tasks} />)
    const row = [...container.querySelectorAll('svg g')].find((g) => [...g.children].some((c) => c.tagName === 'text' && c.textContent === 'Bravo'))!
    expect(row.textContent).toContain('3d') // Thu, Fri, Mon
  })

  it('a blackout removes working days from the slack', () => {
    const { container } = scope(<DependencyGantt tasks={tasks} blackouts={[{ start: '2026-01-09', end: '2026-01-09', label: 'Freeze' }]} />)
    expect(slackOf(container, 'Charlie')).toBe('1d') // only Mon 12 is left
  })
})

describe('NetworkGraph', () => {
  it('fits every node inside the chart box', () => {
    const groups = ['api', 'data', 'edge']
    const nodes: NetNode[] = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, group: groups[i % 3] }))
    const rnd = seeded(3)
    const links: NetLink[] = []
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (rnd() < (i % 3 === j % 3 ? 0.35 : 0.03)) links.push({ source: `n${i}`, target: `n${j}` })
    const height = 440
    const { container } = scope(<NetworkGraph nodes={nodes} links={links} height={height} />)
    // Each node is a <g transform="translate(x,y)"> holding its circles.
    const placed = [...container.querySelectorAll('svg g[transform^="translate("]')].filter((g) => g.querySelector(':scope > circle'))
    expect(placed.length).toBeGreaterThanOrEqual(nodes.length)
    for (const g of placed) {
      const [, x, y] = g.getAttribute('transform')!.match(/translate\(([-\d.e]+),\s*([-\d.e]+)\)/)!.map(Number)
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(WIDTH)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(Math.max(height, HEIGHT))
    }
  })
})

describe('toCsv', () => {
  it('writes a header and rows in the first row’s column order', () => {
    expect(toCsv([{ month: 'Jan', revenue: 120, margin: 0.31 }, { month: 'Feb', revenue: 98, margin: 0.28 }])).toBe('month,revenue,margin\r\nJan,120,0.31\r\nFeb,98,0.28')
  })

  it('honours an explicit column list (order and subset)', () => {
    const rows = [{ a: 1, b: 2, c: 3 }, { a: 4, b: 5, c: 6 }]
    expect(toCsv(rows, ['c', 'a'])).toBe('c,a\r\n3,1\r\n6,4')
    expect(toCsv(rows, ['a', 'missing'])).toBe('a,missing\r\n1,\r\n4,')
  })

  it('quotes commas, quotes and line breaks as RFC 4180 requires', () => {
    const csv = toCsv([{ name: 'Acme, Inc.', note: 'said "hi"', text: 'line 1\nline 2', cr: 'a\rb', plain: 'ok' }])
    expect(csv.split('\r\n')[0]).toBe('name,note,text,cr,plain')
    expect(csv.slice(csv.indexOf('\r\n') + 2)).toBe('"Acme, Inc.","said ""hi""","line 1\nline 2","a\rb",ok')
    expect(toCsv([{ 'a,b': 1 }])).toBe('"a,b"\r\n1') // headers are quoted too
  })

  it('writes empty cells for null and undefined, ISO dates, and no BOM', () => {
    const csv = toCsv([{ a: null, b: undefined, c: 0, d: false, e: new Date(Date.UTC(2026, 10, 27)) }])
    expect(csv).toBe('a,b,c,d,e\r\n,,0,false,2026-11-27T00:00:00.000Z')
    expect(csv.charCodeAt(0)).not.toBe(0xfeff) // the BOM is added by exportCsv, for Excel
    expect(toCsv([])).toBe('')
  })
})

describe('ChartDataTable', () => {
  const columns = [
    { key: 'month', label: 'Month' },
    { key: 'revenue', label: 'Revenue', format: (v: unknown) => `$${v}K` },
    { key: 'note', label: 'Note', align: 'left' as const },
  ]
  const rows = [
    { month: 'Jan', revenue: 120, note: 'launch' },
    { month: 'Feb', revenue: 98, note: null },
  ]

  it('renders a real table with caption, column headers and row headers', () => {
    const { container } = scope(<ChartDataTable caption="Revenue by month" columns={columns} rows={rows} />)
    const table = container.querySelector('table')!
    expect(table).toBeTruthy()
    expect(table.querySelector('caption')!.textContent).toBe('Revenue by month')
    const heads = [...table.querySelectorAll('thead th')]
    expect(heads.map((h) => h.textContent)).toEqual(['Month', 'Revenue', 'Note'])
    expect(heads.every((h) => h.getAttribute('scope') === 'col')).toBe(true)
    const body = [...table.querySelectorAll('tbody tr')]
    expect(body).toHaveLength(2)
    for (const tr of body) {
      expect(tr.children[0].tagName).toBe('TH') // first cell names the row
      expect(tr.children[0].getAttribute('scope')).toBe('row')
      expect([...tr.children].slice(1).every((c) => c.tagName === 'TD')).toBe(true)
    }
    expect(body[0].textContent).toBe('Jan$120Klaunch') // format applied
    expect(body[1].children[2].textContent).toBe('') // null → empty cell
  })

  it('is visually hidden by default and shown on request', () => {
    const hidden = scope(<ChartDataTable caption="c" columns={columns} rows={rows} />)
    expect(hidden.container.querySelector('table')!.parentElement!.className).toContain('sr-only')
    cleanup()
    const shown = scope(<ChartDataTable caption="c" columns={columns} rows={rows} visible />)
    expect(shown.container.querySelector('table')!.parentElement!.className).not.toContain('sr-only')
  })
})
