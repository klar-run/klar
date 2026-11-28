import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ringRect } from '../bi/interaction'
import { clamp, diverging, fixed, plotPointer, signed } from './util'

export interface CorrAsset {
  id: string
  /** Longer name for the readout. */
  name?: string
}

export interface CorrelationMatrixProps {
  assets: (string | CorrAsset)[]
  /** Symmetric correlation matrix in the same order as `assets`. */
  matrix: number[][]
  height?: number
  /** 'cluster' reorders by average-linkage hierarchical clustering. */
  order?: 'input' | 'cluster'
  shape?: 'circle' | 'square'
  /** Draw the dendrogram beside the rows (cluster order only). */
  dendrogram?: boolean
  /** Outline this many clusters along the diagonal (cluster order only). */
  clusters?: number
  /** Window the correlations were measured over, for the readout (e.g. '252d'). */
  window?: string
  negColor?: string
  posColor?: string
  /** BCP 47 locale for numbers (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of the matrix. */
  ariaLabel?: string
  className?: string
}

/** Above this many assets, clustering (O(n³)) is skipped and input order is used. */
const MAX_CLUSTER = 400

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function correlationMatrixToRows(assets: (string | CorrAsset)[], matrix: number[][]) {
  const ids = assets.map((a) => (typeof a === 'string' ? a : a.id))
  const out: { a: string; b: string; r: number }[] = []
  for (let i = 0; i < ids.length; i++) for (let j = 0; j < i; j++) out.push({ a: ids[i], b: ids[j], r: matrix[i][j] })
  return out
}

interface Node {
  members: number[]
  h: number
  left?: Node
  right?: Node
}

/** Average-linkage agglomerative clustering on distance 1 − r. Returns the root. */
// oxlint-disable-next-line react/only-export-components -- clustering helper lives next to its chart
export function clusterCorrelation(m: number[][]): Node {
  let nodes: Node[] = m.map((_, i) => ({ members: [i], h: 0 }))
  const d = (a: Node, b: Node) => {
    let s = 0
    for (const i of a.members) for (const j of b.members) s += 1 - m[i][j]
    return s / (a.members.length * b.members.length)
  }
  while (nodes.length > 1) {
    let bi = 0
    let bj = 1
    let best = Infinity
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const v = d(nodes[i], nodes[j])
        if (v < best) {
          best = v
          bi = i
          bj = j
        }
      }
    const [a, b] = [nodes[bi], nodes[bj]]
    // larger branch first so tight blocks sit together top-left
    const [l, r] = a.members.length >= b.members.length ? [a, b] : [b, a]
    const merged: Node = { members: [...l.members, ...r.members], h: best, left: l, right: r }
    nodes = nodes.filter((_, k) => k !== bi && k !== bj)
    nodes.push(merged)
  }
  return nodes[0]
}

const leaves = (n: Node): number[] => (n.left && n.right ? [...leaves(n.left), ...leaves(n.right)] : n.members)

function cut(root: Node, k: number) {
  let parts = [root]
  while (parts.length < k) {
    const i = parts.reduce((b, p, j) => (p.h > parts[b].h ? j : b), 0)
    const p = parts[i]
    if (!p.left || !p.right) break
    parts = [...parts.slice(0, i), p.left, p.right, ...parts.slice(i + 1)]
  }
  return parts
}

const strength = (r: number) => {
  const a = Math.abs(r)
  const s = a >= 0.8 ? 'Very strong' : a >= 0.6 ? 'Strong' : a >= 0.4 ? 'Moderate' : a >= 0.2 ? 'Weak' : 'Negligible'
  return a < 0.2 ? s : `${s} ${r > 0 ? 'positive' : 'negative'}`
}

/**
 * Correlation matrix: the lower triangle of pairwise correlations, each cell a
 * circle (or square) sized by |r| and coloured on a diverging scale, optionally
 * reordered by hierarchical clustering with the dendrogram and cluster blocks
 * drawn in. Hover lights the row and column and reads out the pair; the empty
 * upper triangle holds the readout and colour legend.
 * Data: `assets` (ids or { id, name }) and a symmetric `matrix` of r values.
 *
 * Size: comfortable to ~60 assets (≈1,800 cells); usable to ~200. Clustering is
 * O(n³), so above 400 assets the input order is used instead (noted under the legend).
 *
 * Keyboard: focus the matrix, arrows move between cells of the lower triangle,
 * Home/End jump along the row, Esc clears.
 * Touch: tap a cell to read the pair; drag to scrub.
 */
export function CorrelationMatrix({
  assets,
  matrix,
  height = 460,
  order: orderProp = 'cluster',
  shape = 'circle',
  dendrogram = true,
  clusters = 4,
  window,
  negColor = 'var(--red)',
  posColor = 'var(--blue)',
  locale,
  ariaLabel,
  className,
}: CorrelationMatrixProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<[number, number] | null>(null)
  const [kbd, setKbd] = useState(false)
  const list = assets.map((a) => (typeof a === 'string' ? { id: a } : a))
  const N = assets.length
  const fx = (v: number, d: number) => fixed(v, d, locale)
  const sg = (v: number, d: number) => signed(v, d, '', locale)

  const tooBig = N > MAX_CLUSTER
  const order = tooBig ? 'input' : orderProp
  const tree = useMemo(() => (tooBig ? null : clusterCorrelation(matrix)), [matrix, tooBig])
  const ord = useMemo(() => (order === 'cluster' && tree ? leaves(tree) : Array.from({ length: N }, (_, i) => i)), [order, tree, N])
  const pos = useMemo(() => new Map(ord.map((o, p) => [o, p])), [ord])

  const showDendro = order === 'cluster' && dendrogram
  const dendroW = showDendro ? 34 : 0
  const labelW = 44
  const labelH = 22
  const cell = Math.floor(Math.min((width - dendroW - labelW - 4) / N, (height - labelH - 4) / N))
  const gx = dendroW + labelW
  const gy = 2
  const gridS = cell * N

  const pairs = useMemo(() => {
    const out: { i: number; j: number; r: number }[] = []
    for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) out.push({ i, j, r: matrix[i][j] })
    out.sort((a, b) => b.r - a.r)
    return out
  }, [matrix, N])

  const color = (r: number) => diverging(r, { neg: negColor, pos: posColor, mid: 'var(--surface-4)', gamma: 0.6 })

  const ptr = plotPointer(
    width,
    (px, py) => {
      setKbd(false)
      const c = Math.floor((px - gx) / cell)
      const r = Math.floor((py - gy) / cell)
      if (c < 0 || r < 0 || c >= N || r >= N || c >= r) return setHover(null)
      setHover([r, c])
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    if (N < 2) return
    const [r, c] = hover ?? [1, 0]
    let next: [number, number] | null | undefined
    if (!hover && e.key.startsWith('Arrow')) next = [1, 0]
    else if (e.key === 'ArrowDown') next = [Math.min(N - 1, r + 1), c]
    else if (e.key === 'ArrowUp') next = [Math.max(c + 1, r - 1), c]
    else if (e.key === 'ArrowRight') next = [r, Math.min(r - 1, c + 1)]
    else if (e.key === 'ArrowLeft') next = [r, Math.max(0, c - 1)]
    else if (e.key === 'Home') next = [r, 0]
    else if (e.key === 'End') next = [r, r - 1]
    else if (e.key === 'Escape') next = null
    if (next === undefined) return
    e.preventDefault()
    setKbd(next != null)
    setHover(next)
  }

  /* Dendrogram geometry */
  const dendro = useMemo(() => {
    if (!showDendro || !cell || !tree) return ''
    const maxH = tree.h || 1
    const xOf = (h: number) => dendroW - 2 - (h / maxH) * (dendroW - 6)
    let d = ''
    const walk = (n: Node): [number, number] => {
      if (!n.left || !n.right) return [xOf(0), gy + (pos.get(n.members[0])! + 0.5) * cell]
      const [xl, yl] = walk(n.left)
      const [xr, yr] = walk(n.right)
      const xn = xOf(n.h)
      d += `M${xl},${yl}H${xn}V${yr}H${xr}`
      return [xn, (yl + yr) / 2]
    }
    walk(tree)
    return d
  }, [tree, showDendro, cell, pos, dendroW])

  /* Cluster blocks: staircase outline of the lower-triangle block a..b. */
  const blocks = useMemo(() => {
    if (order !== 'cluster' || !clusters || !cell || !tree) return []
    return cut(tree, clusters)
      .map((p) => p.members.map((m) => pos.get(m)!))
      .filter((ps) => ps.length > 1)
      .map((ps) => {
        const a = ps.reduce((m, v) => Math.min(m, v), Infinity)
        const b = ps.reduce((m, v) => Math.max(m, v), -Infinity)
        const X = (k: number) => gx + k * cell
        const Y = (k: number) => gy + k * cell
        let d = `M${X(a)},${Y(a)}V${Y(b + 1)}H${X(b + 1)}`
        for (let k = b; k >= a; k--) d += `V${Y(k)}H${X(k)}`
        return d + 'Z'
      })
  }, [tree, order, clusters, cell, pos, gx])

  const h = hover ? { a: list[ord[hover[0]]], b: list[ord[hover[1]]], r: matrix[ord[hover[0]]][ord[hover[1]]] } : null
  const rank = h ? pairs.findIndex((p) => (p.i === Math.max(ord[hover![0]], ord[hover![1]]) && p.j === Math.min(ord[hover![0]], ord[hover![1]]))) + 1 : 0
  const top = pairs[0]
  const bottom = pairs[pairs.length - 1]
  const avg = pairs.reduce((s, p) => s + p.r, 0) / pairs.length

  /* Upper-triangle placement: the first x that clears every row a block spans. */
  const freeX = (yBottom: number) => gx + (Math.floor((yBottom - gy) / cell) + 1) * cell + 12
  const readH = 100
  const legY = gy + readH + 14
  const legH = 52
  const readX = freeX(gy + readH)
  const legX = freeX(legY + legH)
  const legendStops = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={ariaLabel ?? `Correlation matrix of ${N} assets${order === 'cluster' ? ', clustered' : ''}; average pairwise r ${fx(avg, 2)}`}
      tabIndex={0}
      className={cn('relative w-full outline-none', className)}
      {...ptr}
      style={{ ...ptr.style, height }}
      onKeyDown={onKey}
      onBlur={() => {
        setHover(null)
        setKbd(false)
      }}
    >
      {width > 0 && cell > 0 && (
        <svg width={width} height={height} className="block">
          <defs>
            <pattern id={`${uid}-diag`} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} x2={0} y1={0} y2={4} stroke="var(--fg-4)" strokeOpacity={0.35} strokeWidth={1} />
            </pattern>
          </defs>

          {/* row/col highlight */}
          {hover && (
            <g pointerEvents="none">
              <rect x={gx} y={gy + hover[0] * cell} width={(hover[0] + 1) * cell} height={cell} fill="var(--fg)" opacity={0.08} />
              <rect x={gx + hover[1] * cell} y={gy + hover[1] * cell} width={cell} height={(N - hover[1]) * cell} fill="var(--fg)" opacity={0.08} />
            </g>
          )}

          {/* cells */}
          {ord.map((oi, i) =>
            ord.slice(0, i + 1).map((oj, j) => {
              const x = gx + j * cell
              const y = gy + i * cell
              if (i === j)
                return <rect key={`${i}-${j}`} x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={2} fill={`url(#${uid}-diag)`} />
              const r = matrix[oi][oj]
              const on = hover && hover[0] === i && hover[1] === j
              const dim = hover && !on && hover[0] !== i && hover[1] !== j
              const s = Math.sqrt(Math.abs(r))
              return (
                <g key={`${i}-${j}`} opacity={dim ? 0.45 : 1} style={{ transition: 'opacity 140ms' }}>
                  <rect x={x + 0.5} y={y + 0.5} width={cell - 1} height={cell - 1} rx={2} fill="var(--surface-2)" stroke="var(--border)" strokeWidth={0.5} />
                  {shape === 'circle' ? (
                    <circle cx={x + cell / 2} cy={y + cell / 2} r={Math.max(1, (cell / 2 - 2) * s)} fill={color(r)} />
                  ) : (
                    <rect
                      x={x + cell / 2 - Math.max(2, (cell - 4) * s) / 2}
                      y={y + cell / 2 - Math.max(2, (cell - 4) * s) / 2}
                      width={Math.max(2, (cell - 4) * s)}
                      height={Math.max(2, (cell - 4) * s)}
                      rx={1.5}
                      fill={color(r)}
                    />
                  )}
                  {on && (
                    <>
                      <rect x={x + 0.5} y={y + 0.5} width={cell - 1} height={cell - 1} rx={2} fill="none" stroke="var(--fg)" strokeWidth={1.5} />
                    </>
                  )}
                </g>
              )
            }),
          )}

          {/* cluster blocks */}
          {blocks.map((d, k) => (
            <path key={k} d={d} fill="none" stroke="var(--fg-3)" strokeWidth={1} strokeLinejoin="round" pointerEvents="none" />
          ))}

          {/* labels */}
          {ord.map((o, i) => (
            <text
              key={o}
              x={gx - 7}
              y={gy + (i + 0.5) * cell + 3.8}
              textAnchor="end"
              className={cn('text-[11px]', hover && hover[0] === i ? 'fill-fg font-semibold' : hover && hover[1] === i ? 'fill-fg font-semibold' : 'fill-fg-2')}
            >
              {list[o].id}
            </text>
          ))}
          {ord.map((o, j) => (
            <text
              key={o}
              x={gx + (j + 0.5) * cell}
              y={gy + gridS + 15}
              textAnchor="middle"
              className={cn('text-[10px]', hover && (hover[1] === j || hover[0] === j) ? 'fill-fg font-semibold' : 'fill-fg-3')}
            >
              {list[o].id.length > 4 && cell < 34 ? list[o].id.slice(0, 4) : list[o].id}
            </text>
          ))}

          {showDendro && <path d={dendro} fill="none" stroke="var(--fg-3)" strokeWidth={1} pointerEvents="none" />}
          {kbd && hover && <rect {...ringRect(gx + hover[1] * cell + 0.5, gy + hover[0] * cell + 0.5, cell - 1, cell - 1, { rx: 3, pad: 1.5 })} />}
        </svg>
      )}

      {/* upper-triangle readout + legend */}
      {width > 0 && cell > 0 && (
        <>
          <div className="pointer-events-none absolute overflow-hidden" style={{ left: readX, top: gy, width: Math.max(0, width - readX), height: readH }}>
            {h ? (
              <>
                <div className="text-[11px] font-medium text-fg-3">
                  {h.a.id} <span className="text-fg-4">×</span> {h.b.id}
                  {window && <span className="text-fg-4"> · {window}</span>}
                </div>
                <div className="num mt-0.5 text-[28px] leading-8 font-semibold tracking-tight" style={{ color: Math.abs(h.r) < 0.2 ? 'var(--fg)' : h.r > 0 ? posColor : negColor }}>
                  {sg(h.r, 2)}
                </div>
                <div className="text-[11.5px] text-fg-2">{strength(h.r)}</div>
                <div className="num text-[11px] text-fg-3">
                  Rank {rank} of {pairs.length} pairs · r² {fx(h.r * h.r, 2)}
                </div>
              </>
            ) : (
              <>
                <div className="text-[11px] font-medium text-fg-3">Average pairwise r{window && <span className="text-fg-4"> · {window}</span>}</div>
                <div className="num mt-0.5 text-[28px] leading-8 font-semibold tracking-tight text-fg">{sg(avg, 2)}</div>
                <div className="num mt-1 flex flex-col gap-0.5 text-[11px] text-fg-3">
                  <span>
                    Highest <span className="text-fg-2">{list[top.i].id}×{list[top.j].id}</span>{' '}
                    <span className="font-medium" style={{ color: posColor }}>
                      {sg(top.r, 2)}
                    </span>
                  </span>
                  <span>
                    Lowest <span className="text-fg-2">{list[bottom.i].id}×{list[bottom.j].id}</span>{' '}
                    <span className="font-medium" style={{ color: bottom.r < 0 ? negColor : 'var(--fg-2)' }}>
                      {sg(bottom.r, 2)}
                    </span>
                  </span>
                </div>
              </>
            )}
          </div>
          <div className="pointer-events-none absolute" style={{ left: legX, top: legY, width: Math.min(220, Math.max(0, width - legX - 4)) }}>
            <div className="flex h-2.5 overflow-hidden rounded-full">
              {legendStops.slice(0, -1).map((s, k) => (
                <span key={k} className="flex-1" style={{ background: color((s + legendStops[k + 1]) / 2) }} />
              ))}
            </div>
            <div className="relative mt-1 h-3">
              {[-1, -0.5, 0, 0.5, 1].map((t) => (
                <span key={t} className="num absolute -translate-x-1/2 text-[10px] text-fg-3" style={{ left: `${((t + 1) / 2) * 100}%` }}>
                  {t === 0 ? '0' : sg(t, 1).replace(/[.,]0$/, '')}
                </span>
              ))}
              {h && (
                <span
                  className="absolute -top-[18px] h-[14px] w-[2px] -translate-x-1/2 rounded-full bg-fg"
                  style={{ left: `${clamp((h.r + 1) / 2, 0, 1) * 100}%` }}
                />
              )}
            </div>
            <div className="mt-1.5 text-[10.5px] leading-tight text-fg-4">
              Size by |r| · {order === 'cluster' ? `${clusters} clusters, average linkage` : tooBig ? `input order (clustering off above ${MAX_CLUSTER} assets)` : 'input order'}
            </div>
          </div>
        </>
      )}
      <ChartDataTable
        caption={`Pairwise correlations of ${N} assets${window ? `, ${window}` : ''}`}
        columns={[
          { key: 'a', label: 'Asset' },
          { key: 'b', label: 'With', align: 'left' },
          { key: 'r', label: 'r', format: (v) => sg(Number(v), 2) },
        ]}
        rows={N > 80 ? correlationMatrixToRows(assets, matrix).slice(0, 3200) : correlationMatrixToRows(assets, matrix)}
      />
    </div>
  )
}
