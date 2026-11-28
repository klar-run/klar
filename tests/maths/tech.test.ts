/** Tech collection: Sankey layout, force layout and the helpers. */
import { describe, expect, it } from 'vitest'
import { sankeyLayout, type SankeyLinkInput, type SankeyNodeInput } from '@/components/charts/tech/Sankey'
import { forceLayout, type NetLink, type NetNode } from '@/components/charts/tech/NetworkGraph'
import { ganttSummary } from '@/components/charts/tech/DependencyGantt'
import { fitText, hash, niceStep, pct } from '@/components/charts/tech/util'
import { seeded } from '@/lib/format'

describe('sankeyLayout', () => {
  const nodes: SankeyNodeInput[] = ['web', 'ads', 'email', 'signup', 'trial', 'paid', 'churn', 'lost'].map((id) => ({ id }))
  const links: SankeyLinkInput[] = [
    { source: 'web', target: 'signup', value: 600 },
    { source: 'ads', target: 'signup', value: 300 },
    { source: 'email', target: 'signup', value: 100 },
    { source: 'signup', target: 'trial', value: 700 },
    { source: 'signup', target: 'lost', value: 300 },
    { source: 'trial', target: 'paid', value: 450 },
    { source: 'trial', target: 'churn', value: 250 },
  ]
  const height = 420
  const padding = 14
  const lay = sankeyLayout(nodes, links, { height, padding })
  const node = (id: string) => lay.nodes.find((n) => n.id === id)!

  it('conserves flow: node value = inflow = outflow, and link widths add up', () => {
    expect(node('signup').vin).toBe(1000)
    expect(node('signup').vout).toBe(1000)
    expect(node('trial').vin).toBe(700)
    expect(node('trial').vout).toBe(700)
    for (const n of lay.nodes) {
      expect(n.value).toBe(Math.max(n.vin, n.vout))
      expect(n.y1 - n.y0).toBeCloseTo(n.value * lay.ky, 9) // height proportional to throughput
      expect(n.outs.reduce((a, l) => a + l.w, 0)).toBeCloseTo(n.vout * lay.ky, 9)
      expect(n.ins.reduce((a, l) => a + l.w, 0)).toBeCloseTo(n.vin * lay.ky, 9)
    }
    // Sources and sinks carry the same total.
    const total = (pick: (n: (typeof lay.nodes)[number]) => boolean) => lay.nodes.filter(pick).reduce((a, n) => a + n.value, 0)
    expect(total((n) => !n.ins.length)).toBe(1000)
    expect(total((n) => !n.outs.length)).toBe(1000)
  })

  it('assigns columns by longest path and justifies sinks to the right', () => {
    expect(['web', 'ads', 'email'].map((id) => node(id).col)).toEqual([0, 0, 0])
    expect(node('signup').col).toBe(1)
    expect(node('trial').col).toBe(2)
    expect(lay.maxCol).toBe(3)
    expect(['paid', 'churn', 'lost'].map((id) => node(id).col)).toEqual([3, 3, 3])
    const left = sankeyLayout(nodes, links, { height, padding, align: 'left' })
    expect(left.nodes.find((n) => n.id === 'lost')!.col).toBe(2) // stays next to its source
  })

  it('nodes in a column never overlap and stay inside the height', () => {
    for (const col of lay.cols) {
      const sorted = [...col].sort((a, b) => a.y0 - b.y0)
      sorted.forEach((n, i) => {
        expect(n.y0).toBeGreaterThanOrEqual(-1e-6)
        expect(n.y1).toBeLessThanOrEqual(height + 1e-6)
        if (i > 0) expect(n.y0).toBeGreaterThanOrEqual(sorted[i - 1].y1 + padding - 1e-6)
      })
    }
  })

  it('stacks links inside their nodes without overlap', () => {
    for (const n of lay.nodes) {
      for (const [side, list] of [['sy', n.outs], ['ty', n.ins]] as const) {
        let y = n.y0
        for (const l of list) {
          expect(l[side]).toBeCloseTo(y, 9)
          y += l.w
        }
        expect(y).toBeLessThanOrEqual(n.y1 + 1e-6)
      }
    }
  })

  it('ignores links that are non-positive or point at unknown nodes', () => {
    const r = sankeyLayout(nodes, [...links, { source: 'web', target: 'nowhere', value: 50 }, { source: 'ads', target: 'paid', value: 0 }], { height })
    expect(r.links).toHaveLength(links.length)
    expect(r.nodes.find((n) => n.id === 'web')!.vout).toBe(600)
  })

  it('respects a forced column', () => {
    const r = sankeyLayout([{ id: 'a' }, { id: 'b', column: 3 }], [{ source: 'a', target: 'b', value: 5 }], { height: 100 })
    expect(r.nodes[1].col).toBe(3)
    expect(r.maxCol).toBe(3)
  })

  it('holds its invariants on a random layered graph', () => {
    const rnd = seeded(9)
    const ns: SankeyNodeInput[] = []
    const ls: SankeyLinkInput[] = []
    const layers = [5, 7, 6, 4]
    layers.forEach((count, li) => {
      for (let i = 0; i < count; i++) ns.push({ id: `${li}-${i}` })
      if (li > 0) for (let i = 0; i < count; i++) for (let j = 0; j < layers[li - 1]; j++) if (rnd() < 0.45 || j === i % layers[li - 1]) ls.push({ source: `${li - 1}-${j}`, target: `${li}-${i}`, value: 1 + Math.floor(rnd() * 90) })
    })
    const r = sankeyLayout(ns, ls, { height: 600, padding: 10 })
    for (const col of r.cols) {
      const sorted = [...col].sort((a, b) => a.y0 - b.y0)
      sorted.forEach((n, i) => {
        expect(n.y0).toBeGreaterThanOrEqual(-1e-6)
        expect(n.y1).toBeLessThanOrEqual(600 + 1e-6)
        if (i > 0) expect(n.y0).toBeGreaterThanOrEqual(sorted[i - 1].y1 + 10 - 1e-6)
      })
    }
    for (const l of r.links) {
      expect(l.t.col).toBeGreaterThan(l.s.col) // flows left to right
      expect(l.w).toBeCloseTo(l.value * r.ky, 9)
    }
  })
})

describe('forceLayout', () => {
  const groups = ['api', 'data', 'edge']
  const nodes: NetNode[] = Array.from({ length: 36 }, (_, i) => ({ id: `n${i}`, group: groups[i % 3] }))
  const rnd = seeded(3)
  const links: NetLink[] = []
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const same = nodes[i].group === nodes[j].group
      if (rnd() < (same ? 0.35 : 0.03)) links.push({ source: nodes[i].id, target: nodes[j].id, weight: 1 + Math.floor(rnd() * 9) })
    }
  }
  const aspect = 1.6

  it('is deterministic for a seed and changes with it', () => {
    const a = forceLayout(nodes, links, { seed: 7, aspect })
    const b = forceLayout(nodes, links, { seed: 7, aspect })
    expect(b).toEqual(a)
    const c = forceLayout(nodes, links, { seed: 8, aspect })
    expect(c).not.toEqual(a)
  })

  it('returns one finite position per node, spread over a frame-sized area', () => {
    // forceLayout works in a nominal [0, aspect] × [0, 1] frame but does not clamp to it: the
    // repulsion can push nodes past the edges, and NetworkGraph rescales the bounding box to the
    // plot. So the contract here is finite coordinates with a sane extent; "inside the chart
    // bounds" is asserted on the rendered chart in tests/render/chart-behaviour.test.tsx.
    const p = forceLayout(nodes, links, { seed: 7, aspect })
    expect(p).toHaveLength(nodes.length)
    for (const q of p) {
      expect(Number.isFinite(q.x)).toBe(true)
      expect(Number.isFinite(q.y)).toBe(true)
    }
    const w = Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x))
    const h = Math.max(...p.map((q) => q.y)) - Math.min(...p.map((q) => q.y))
    expect(w).toBeGreaterThan(0.3)
    expect(h).toBeGreaterThan(0.3)
    expect(w).toBeLessThan(aspect * 3)
    expect(h).toBeLessThan(3)
  })

  it('keeps nodes apart and communities together', () => {
    const p = forceLayout(nodes, links, { seed: 7, aspect })
    const dist = (i: number, j: number) => Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y)
    let min = Infinity
    let within = 0
    let wn = 0
    let across = 0
    let an = 0
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        const d = dist(i, j)
        min = Math.min(min, d)
        if (nodes[i].group === nodes[j].group) (within += d), wn++
        else (across += d), an++
      }
    }
    expect(min).toBeGreaterThan(0.01) // no two nodes stacked on one point
    expect(within / wn).toBeLessThan(across / an)
  })

  it('tolerates dangling links, self-loops and a single node', () => {
    const p = forceLayout(nodes.slice(0, 4), [{ source: 'n0', target: 'missing' }, { source: 'n1', target: 'n1' }, { source: 'n0', target: 'n2' }])
    for (const q of p) expect(Number.isFinite(q.x) && Number.isFinite(q.y)).toBe(true)
    const one = forceLayout([{ id: 'solo', group: 'g' }], [])
    expect(one).toHaveLength(1)
    expect(Number.isFinite(one[0].x) && Number.isFinite(one[0].y)).toBe(true)
  })
})

describe('ganttSummary and helpers', () => {
  it('reports the plan span in calendar weeks', () => {
    const sum = ganttSummary([
      { id: 'a', name: 'A', stream: 's', start: '2026-01-05', end: '2026-01-07' },
      { id: 'b', name: 'B', stream: 's', start: '2026-01-08', end: '2026-01-16' },
      { id: 'm', name: 'Ship', stream: 's', start: '2026-01-19', milestone: true },
    ])
    expect(sum).toEqual({ start: 'Jan 5', end: 'Jan 19', weeks: 3 }) // 15 days inclusive
  })

  it('niceStep, fitText, pct and the FNV-1a hash', () => {
    expect(niceStep(100, 5)).toBe(20)
    expect(niceStep(1000, 4)).toBe(200)
    expect(niceStep(0.9, 5)).toBeCloseTo(0.2, 12)
    expect(fitText('Checkout service', 200)).toBe('Checkout service')
    expect(fitText('Checkout service', 66)).toBe('Checkout …')
    expect(fitText('Checkout service', 10)).toBe('')
    expect(pct(0.1234)).toBe('12.3%')
    // FNV-1a 32-bit test vectors (Fowler/Noll/Vo reference): "" → 0x811c9dc5, "a" → 0xe40c292c, "foobar" → 0xbf9cf968
    expect(hash('')).toBe(0x811c9dc5)
    expect(hash('a')).toBe(0xe40c292c)
    expect(hash('foobar')).toBe(0xbf9cf968)
  })
})
