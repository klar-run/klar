/**
 * Adjacency matrix weights and orderings (reverse Cuthill–McKee worked by hand) and the
 * arc diagram's ordering and semicircle geometry.
 */
import { describe, expect, it } from 'vitest'
import { adjacencyMatrixToRows, adjacencyWeights, matrixBandwidth, matrixOrder, reverseCuthillMcKee, type MatrixNode } from '@/components/charts/tech/AdjacencyMatrix'
import { arcDegrees, arcDiagramToRows, arcOrder, arcPath, arcPositions, type ArcNode } from '@/components/charts/tech/ArcDiagram'

const pattern = (n: number, edges: [number, number][]) => {
  const W = Array.from({ length: n }, () => Array<number>(n).fill(0))
  for (const [a, b] of edges) W[a][b] = W[b][a] = 1
  return W
}

describe('adjacencyWeights', () => {
  const nodes: MatrixNode[] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  it('sums repeated pairs; directed fills only source → target', () => {
    const W = adjacencyWeights(nodes, [
      { source: 'a', target: 'b', weight: 3 },
      { source: 'a', target: 'b', weight: 2 },
      { source: 'c', target: 'a' },
      { source: 'x', target: 'a', weight: 9 },
    ])
    expect(W).toEqual([
      [0, 5, 0],
      [0, 0, 0],
      [1, 0, 0],
    ])
  })
  it('undirected links fill both cells, self-loops once', () => {
    const W = adjacencyWeights(nodes, [{ source: 'a', target: 'c', weight: 4 }, { source: 'b', target: 'b', weight: 2 }], false)
    expect(W[0][2]).toBe(4)
    expect(W[2][0]).toBe(4)
    expect(W[1][1]).toBe(2)
    expect(adjacencyMatrixToRows(nodes, [{ source: 'a', target: 'c', weight: 4 }], false)).toEqual([{ source: 'a', target: 'c', weight: 4 }])
  })
})

describe('reverse Cuthill–McKee', () => {
  it('a shuffled path A–C–E–B–D comes out as a path (bandwidth 1)', () => {
    // indices: A0 B1 C2 D3 E4; path 0–2–4–1–3. Start at the lowest-degree node, 0.
    // BFS: 0, 2, 4, 1, 3 → reversed 3, 1, 4, 2, 0.
    const W = pattern(5, [
      [0, 2],
      [2, 4],
      [4, 1],
      [1, 3],
    ])
    const ord = reverseCuthillMcKee(W)
    expect(ord).toEqual([3, 1, 4, 2, 0])
    expect(matrixBandwidth(W, [0, 1, 2, 3, 4])).toBe(3)
    expect(matrixBandwidth(W, ord)).toBe(1)
  })

  it('neighbours are visited by ascending degree', () => {
    // hub 0 with leaves 1, 2 and 3; 3 also links to 4. Degrees 3,1,1,2,1.
    // Start 1 (lowest degree, lowest index) → 0 → its neighbours by degree: 2 (1), 3 (2) → 4.
    const W = pattern(5, [
      [0, 1],
      [0, 2],
      [0, 3],
      [3, 4],
    ])
    expect(reverseCuthillMcKee(W)).toEqual([4, 3, 2, 0, 1])
  })

  it('handles disconnected parts and isolated nodes, and reads direction-free', () => {
    const W = [
      [0, 0, 0, 0],
      [0, 0, 0, 7],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]
    const ord = reverseCuthillMcKee(W)
    expect([...ord].sort()).toEqual([0, 1, 2, 3])
    // isolated 0 and 2 (degree 0) go first in BFS, so last after reversal; 1 and 3 sit together
    expect(Math.abs(ord.indexOf(1) - ord.indexOf(3))).toBe(1)
    expect(reverseCuthillMcKee([])).toEqual([])
  })

  it('two interleaved blocks are pulled apart into the diagonal', () => {
    // even nodes form one clique, odd nodes another
    const edges: [number, number][] = []
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (i % 2 === j % 2) edges.push([i, j])
    const W = pattern(8, edges)
    const ord = reverseCuthillMcKee(W)
    const parity = ord.map((o) => o % 2)
    expect(parity.slice(0, 4).every((p) => p === parity[0])).toBe(true)
    expect(matrixBandwidth(W, ord)).toBe(3)
    expect(matrixBandwidth(W, [0, 1, 2, 3, 4, 5, 6, 7])).toBe(6)
  })
})

describe('matrixOrder', () => {
  const nodes: MatrixNode[] = [
    { id: 'orders', group: 'b' },
    { id: 'auth', group: 'a' },
    { id: 'cart', group: 'b' },
    { id: 'users', group: 'a' },
  ]
  // orders→cart 10, auth→users 3, cart→users 1
  const W = [
    [0, 0, 10, 0],
    [0, 0, 0, 3],
    [0, 0, 0, 1],
    [0, 0, 0, 0],
  ]
  it('by name, degree and group', () => {
    expect(matrixOrder(nodes, W, 'name')).toEqual([1, 2, 0, 3])
    // strengths (in + out): orders 10, auth 3, cart 11, users 4
    expect(matrixOrder(nodes, W, 'degree')).toEqual([2, 0, 3, 1])
    // groups in first-appearance order (b, a), busiest first inside each
    expect(matrixOrder(nodes, W, 'group')).toEqual([2, 0, 3, 1])
    expect(matrixOrder(nodes, W, 'input')).toEqual([0, 1, 2, 3])
  })
})

describe('arc diagram layout', () => {
  const nodes: ArcNode[] = [
    { id: 'web', group: 'apps' },
    { id: 'ui', group: 'core' },
    { id: 'admin', group: 'apps' },
    { id: 'tokens', group: 'core' },
    { id: 'lint', group: 'tools' },
  ]
  const links = [
    { source: 'web', target: 'ui', weight: 5 },
    { source: 'admin', target: 'ui', weight: 3 },
    { source: 'ui', target: 'tokens', weight: 8 },
    { source: 'web', target: 'tokens', weight: 1 },
    { source: 'web', target: 'ui', weight: 2, kind: 'cochange' },
  ]

  it('degree counts distinct neighbours, strength sums weights', () => {
    const d = arcDegrees(nodes, links)
    expect(d.degree).toEqual([2, 3, 1, 2, 0])
    expect(d.strength).toEqual([8, 18, 3, 9, 0])
  })

  it('orders by group, degree and name', () => {
    // groups apps, core, tools; inside: busiest first
    expect(arcOrder(nodes, links, 'group')).toEqual([0, 2, 1, 3, 4])
    // degree 3 (ui), then web and tokens at 2 — tokens has more strength (9 > 8)
    expect(arcOrder(nodes, links, 'degree')).toEqual([1, 3, 0, 2, 4])
    expect(arcOrder(nodes, links, 'name')).toEqual([2, 4, 3, 1, 0])
    expect(arcOrder(nodes, links, 'input')).toEqual([0, 1, 2, 3, 4])
  })

  it('positions are evenly spaced, half a step in from the ends', () => {
    expect(arcPositions(4, 0, 100)).toEqual([12.5, 37.5, 62.5, 87.5])
    expect(arcPositions(1, 10, 30)).toEqual([20])
    expect(arcPositions(0, 0, 100)).toEqual([])
  })

  it('arcs are semicircles centred between their ends, above or below', () => {
    const a = arcPath(80, 20, 100)
    expect(a).toMatchObject({ cx: 50, r: 30, ry: 30, apex: 70 })
    expect(a.d).toBe('M20,100A30,30 0 0 1 80,100')
    const b = arcPath(20, 80, 100, 'below', 0.5)
    expect(b).toMatchObject({ cx: 50, r: 30, ry: 15, apex: 115 })
    expect(b.d).toBe('M20,100A30,15 0 0 0 80,100')
    expect(arcPath(40, 40, 10).d).toBe('M40,10')
  })

  it('rows keep the kind and both groups', () => {
    expect(arcDiagramToRows(nodes, links)[4]).toEqual({ source: 'web', sourceGroup: 'apps', target: 'ui', targetGroup: 'core', kind: 'cochange', weight: 2 })
  })
})
