import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ringRect, useChartNav, type NavPos } from '../bi/interaction'
import { ExportMirror, Tip, TipRow, TipRule, TipTitle } from './ui'
import { CATEGORICAL, clamp, fitText, mix, techFormat } from './util'

export interface MatrixNode {
  id: string
  label?: string
  /** Group (team, layer, package); drawn as bands along both edges. */
  group?: string
}

export interface MatrixLink {
  source: string
  target: string
  /** Link weight, e.g. requests per minute. Defaults to 1; repeated pairs add up. */
  weight?: number
}

export interface MatrixGroup {
  id: string
  label: string
  color?: string
}

/** Row and column order: input, by name, by group, by total weight, or by RCM seriation. */
export type MatrixOrder = 'input' | 'name' | 'group' | 'degree' | 'cluster'

export interface AdjacencyMatrixProps {
  nodes: MatrixNode[]
  links: MatrixLink[]
  groups?: MatrixGroup[]
  /** Rows are sources, columns targets. With `false`, each link fills both cells. */
  directed?: boolean
  order?: MatrixOrder
  /** 'group' colours within-group cells by their group and cross-group cells neutral. */
  colorBy?: 'group' | 'single'
  /** Row and column totals beside and under the grid. */
  totals?: boolean
  height?: number
  /** Formats weights (default: grouped integer). */
  format?: (v: number) => string
  /** Unit after weights in the readout, e.g. ' req/min'. */
  unit?: string
  legend?: boolean
  /** BCP 47 locale for the default format. */
  locale?: string
  /** Accessible name; defaults to a summary of the matrix. */
  ariaLabel?: string
  className?: string
}

/** Weight matrix W[i][j] from links (source row i → target column j); undirected links fill both. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function adjacencyWeights(nodes: MatrixNode[], links: MatrixLink[], directed = true): number[][] {
  const idx = new Map(nodes.map((n, i) => [n.id, i]))
  const W = nodes.map(() => nodes.map(() => 0))
  for (const l of links) {
    const s = idx.get(l.source)
    const t = idx.get(l.target)
    if (s == null || t == null) continue
    const w = l.weight ?? 1
    if (!Number.isFinite(w)) continue
    W[s][t] += w
    if (!directed && s !== t) W[t][s] += w
  }
  return W
}

/**
 * Reverse Cuthill–McKee ordering of the (symmetrised) link pattern: breadth-first from
 * a lowest-degree node, visiting neighbours by ascending degree (ties by index), each
 * component in turn, then reversed. It pulls linked nodes next to each other so the
 * matrix's mass gathers along the diagonal (small bandwidth).
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function reverseCuthillMcKee(W: number[][]): number[] {
  const n = W.length
  const nb: number[][] = W.map((row, i) => row.map((_, j) => j).filter((j) => j !== i && (W[i][j] > 0 || W[j][i] > 0)))
  const deg = nb.map((a) => a.length)
  for (const a of nb) a.sort((p, q) => deg[p] - deg[q] || p - q)
  const seen = new Array<boolean>(n).fill(false)
  const order: number[] = []
  while (order.length < n) {
    let start = -1
    for (let i = 0; i < n; i++) if (!seen[i] && (start < 0 || deg[i] < deg[start])) start = i
    seen[start] = true
    const queue = [start]
    for (let h = 0; h < queue.length; h++) {
      const v = queue[h]
      order.push(v)
      for (const u of nb[v])
        if (!seen[u]) {
          seen[u] = true
          queue.push(u)
        }
    }
  }
  return order.reverse()
}

/** Largest |position(i) − position(j)| over linked pairs in an order (0 when nothing links). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function matrixBandwidth(W: number[][], order: number[]) {
  const pos = new Array<number>(order.length)
  order.forEach((o, p) => (pos[o] = p))
  let b = 0
  for (let i = 0; i < W.length; i++) for (let j = 0; j < W.length; j++) if (i !== j && W[i][j] > 0) b = Math.max(b, Math.abs(pos[i] - pos[j]))
  return b
}

/** Display order of the nodes (indices into `nodes`). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function matrixOrder(nodes: MatrixNode[], W: number[][], by: MatrixOrder = 'cluster'): number[] {
  const idx = nodes.map((_, i) => i)
  const name = (i: number) => nodes[i].label ?? nodes[i].id
  const byName = (a: number, b: number) => name(a).localeCompare(name(b))
  const strength = idx.map((i) => W[i].reduce((s, v, j) => s + v + (j === i ? 0 : W[j][i]), 0))
  if (by === 'name') return idx.sort(byName)
  if (by === 'degree') return idx.sort((a, b) => strength[b] - strength[a] || byName(a, b))
  if (by === 'group') {
    const gs = [...new Set(nodes.map((n) => n.group ?? ''))]
    return idx.sort((a, b) => gs.indexOf(nodes[a].group ?? '') - gs.indexOf(nodes[b].group ?? '') || strength[b] - strength[a] || byName(a, b))
  }
  if (by === 'cluster') return reverseCuthillMcKee(W)
  return idx
}

/** One row per non-empty (source, target) pair, weights summed. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function adjacencyMatrixToRows(nodes: MatrixNode[], links: MatrixLink[], directed = true) {
  const W = adjacencyWeights(nodes, links, directed)
  const out: { source: string; target: string; weight: number }[] = []
  nodes.forEach((a, i) =>
    nodes.forEach((b, j) => {
      if (W[i][j] > 0 && (directed || j >= i)) out.push({ source: a.id, target: b.id, weight: W[i][j] })
    }),
  )
  return out
}

/**
 * Adjacency matrix: every node is a row and a column, each cell a link from the row to
 * the column with its opacity following the weight. Group bands run along both edges,
 * row totals (outgoing) sit to the right and column totals (incoming) underneath.
 * Ordering matters most: by name, by group, by total weight, or by a reverse
 * Cuthill–McKee seriation that pulls linked nodes together so blocks and chains show
 * up along the diagonal. Unlike a node-link graph it never tangles, so it scales to
 * dense graphs.
 *
 * Data: `nodes` ({ id, label?, group? }), `links` ({ source, target, weight? }) and
 * optional `groups` for names and colours. Comfortable to ~80 nodes; readable to ~200
 * (labels hide below 7px cells).
 *
 * Interaction: hover or tap a cell to light its row and column and read both directions
 * of the pair and their shares of the totals. Focus the matrix and use the arrows to
 * move between cells, Home/End for the first/last row, Esc clears.
 */
export function AdjacencyMatrix({
  nodes,
  links,
  groups,
  directed = true,
  order = 'cluster',
  colorBy = 'group',
  totals = true,
  height = 560,
  format: formatProp,
  unit = '',
  legend = true,
  locale,
  ariaLabel,
  className,
}: AdjacencyMatrixProps) {
  const [ref, { width: W }] = useMeasure()
  const legendRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<NavPos | null>(null)
  const [pos, setPos] = useState<[number, number]>([0, 0])
  const tf = techFormat(locale)
  const format = formatProp ?? tf.int
  const N = nodes.length

  const groupList = useMemo(() => {
    const ids = [...new Set(nodes.map((n) => n.group).filter((g): g is string => g != null))]
    return ids.map((id, i) => {
      const g = groups?.find((q) => q.id === id)
      return { id, label: g?.label ?? id, color: g?.color ?? CATEGORICAL[i % CATEGORICAL.length], count: nodes.filter((n) => n.group === id).length }
    })
  }, [nodes, groups])
  const colorOf = (g?: string) => (g == null ? 'var(--fg-3)' : (groupList.find((q) => q.id === g)?.color ?? 'var(--fg-3)'))
  const hasGroups = groupList.length > 0

  const m = useMemo(() => {
    const w = adjacencyWeights(nodes, links, directed)
    const ord = matrixOrder(nodes, w, order === 'group' && !hasGroups ? 'degree' : order)
    const rowT = w.map((r) => r.reduce((s, v) => s + v, 0))
    const colT = nodes.map((_, j) => w.reduce((s, r) => s + r[j], 0))
    let max = 0
    let count = 0
    for (const r of w)
      for (const v of r) {
        if (v > max) max = v
        if (v > 0) count++
      }
    const total = rowT.reduce((s, v) => s + v, 0)
    return { w, ord, rowT, colT, max, count, total, maxT: Math.max(1e-9, ...rowT, ...colT) }
  }, [nodes, links, directed, order, hasGroups])

  const name = (i: number) => nodes[i].label ?? nodes[i].id
  const longest = nodes.reduce((a, n) => Math.max(a, (n.label ?? n.id).length), 0)
  const labelW = clamp(longest * 6.3 + 12, 36, W < 560 ? 92 : 132)
  const band = hasGroups ? 7 : 0
  const totW = totals ? (W < 560 ? 44 : 96) : 0
  const totH = totals ? 30 : 0
  const avail = Math.min((W - labelW - band - totW - 8) / Math.max(1, N), (height - labelW - band - totH - 8) / Math.max(1, N))
  const cell = Math.max(0, Math.floor(avail * 2) / 2)
  const grid = cell * N
  const ox = Math.max(0, (W - (labelW + band + grid + totW)) / 2)
  const gx = ox + labelW + band
  const gy = labelW + band
  const fs = Math.min(11, Math.max(8, cell * 0.8))
  const showLabels = cell >= 7

  const nav = useChartNav({ count: N, cross: N, axis: 'y', onMove: (p) => setHover(p), onClear: () => setHover(null), start: hover })
  const h = hover && hover.i < N && hover.j < N ? hover : null

  const locate = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    const r = el.getBoundingClientRect()
    const s = r.width / (el.offsetWidth || r.width) || 1
    const px = (e.clientX - r.left) / s
    const py = (e.clientY - r.top) / s
    setPos([px, py])
    const j = Math.floor((px - gx) / (cell || 1))
    const i = Math.floor((py - gy) / (cell || 1))
    if (cell > 0 && i >= 0 && j >= 0 && i < N && j < N) setHover({ i, j })
    else if (e.pointerType === 'mouse') setHover(null)
  }

  /* Contiguous group runs in the current order, for the edge bands. */
  const runs = useMemo(() => {
    const out: { g: string; a: number; b: number }[] = []
    m.ord.forEach((o, p) => {
      const g = nodes[o].group
      if (g == null) return
      const last = out[out.length - 1]
      if (last && last.g === g && last.b === p - 1) last.b = p
      else out.push({ g, a: p, b: p })
    })
    return out
  }, [m.ord, nodes])

  const cellColor = (s: number, t: number) => {
    if (colorBy === 'single' || !hasGroups) return 'var(--accent)'
    const gs = nodes[s].group
    return gs != null && gs === nodes[t].group ? colorOf(gs) : 'var(--fg-2)'
  }
  const opacity = (v: number) => 0.12 + 0.88 * Math.sqrt(v / (m.max || 1))

  const hs = h ? m.ord[h.i] : -1
  const ht = h ? m.ord[h.j] : -1
  const hv = h ? m.w[hs][ht] : 0
  const back = h ? m.w[ht][hs] : 0
  const arrow = directed ? '→' : '↔'
  const sentence = h ? `${name(hs)} ${arrow} ${name(ht)}: ${hv > 0 ? format(hv) + unit : 'no link'}${directed ? `; reverse ${back > 0 ? format(back) + unit : 'none'}` : ''}` : ''
  const label = ariaLabel ?? `Adjacency matrix of ${N} nodes and ${m.count} ${directed ? 'directed' : ''} links${order === 'cluster' ? ', ordered by Cuthill–McKee seriation' : `, ordered by ${order}`}`
  const tipX = h ? gx + (h.j + 1) * cell : pos[0]
  const tipY = h ? gy + (h.i + 1) * cell : pos[1]

  return (
    <div className={cn('relative flex min-w-0 flex-col', className)}>
      <div
        ref={ref}
        role="figure"
        aria-label={label}
        {...nav.root}
        className="relative w-full rounded-lg select-none"
        style={{ ...nav.root.style, height }}
        onPointerMove={(e) => {
          nav.root.onPointerMove(e)
          if (e.pointerType !== 'touch' || e.buttons > 0) locate(e)
        }}
        onPointerDown={locate}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      >
        {W > 0 && cell > 0 && (
          <svg width={W} height={height} className="block">
            {/* grid ground */}
            <rect x={gx} y={gy} width={grid} height={grid} rx={3} fill="var(--surface-2)" />
            {cell >= 6 &&
              Array.from({ length: Math.max(0, N - 1) }, (_, k) => (
                <g key={k} stroke="var(--border)" strokeWidth={0.5} opacity={0.7}>
                  <line x1={gx + (k + 1) * cell} x2={gx + (k + 1) * cell} y1={gy} y2={gy + grid} />
                  <line x1={gx} x2={gx + grid} y1={gy + (k + 1) * cell} y2={gy + (k + 1) * cell} />
                </g>
              ))}
            {/* diagonal */}
            <path d={`M${gx},${gy}L${gx + grid},${gy + grid}`} stroke="var(--border-strong)" strokeDasharray="2 3" />

            {/* group blocks on the diagonal */}
            {runs
              .filter((r) => r.b > r.a)
              .map((r) => (
                <rect
                  key={`${r.g}-${r.a}`}
                  x={gx + r.a * cell}
                  y={gy + r.a * cell}
                  width={(r.b - r.a + 1) * cell}
                  height={(r.b - r.a + 1) * cell}
                  fill={mix(colorOf(r.g), 6)}
                  stroke={mix(colorOf(r.g), 45)}
                  strokeWidth={1}
                  rx={2}
                  pointerEvents="none"
                />
              ))}

            {/* crosshair */}
            {h && (
              <g pointerEvents="none">
                <rect x={ox} y={gy + h.i * cell} width={labelW + band + grid + totW} height={cell} fill="var(--fg)" opacity={0.07} />
                <rect x={gx + h.j * cell} y={0} width={cell} height={gy + grid + totH} fill="var(--fg)" opacity={0.07} />
              </g>
            )}

            {/* cells */}
            <g className="anim-fade" pointerEvents="none">
              {m.ord.map((s, i) =>
                m.ord.map((t, j) => {
                  const v = m.w[s][t]
                  if (!(v > 0)) return null
                  const dim = h && h.i !== i && h.j !== j
                  const inset = cell >= 8 ? 1 : 0
                  return (
                    <rect
                      key={`${i}-${j}`}
                      x={gx + j * cell + inset}
                      y={gy + i * cell + inset}
                      width={Math.max(0.5, cell - inset * 2)}
                      height={Math.max(0.5, cell - inset * 2)}
                      rx={cell >= 10 ? 2 : 0}
                      fill={cellColor(s, t)}
                      fillOpacity={opacity(v) * (dim ? 0.45 : 1)}
                    />
                  )
                }),
              )}
            </g>
            {h && <rect x={gx + h.j * cell + 0.5} y={gy + h.i * cell + 0.5} width={Math.max(0, cell - 1)} height={Math.max(0, cell - 1)} rx={2} fill="none" stroke="var(--fg)" strokeWidth={1.5} pointerEvents="none" />}

            {/* group bands */}
            {runs.map((r) => (
              <g key={`b-${r.g}-${r.a}`} fill={colorOf(r.g)} pointerEvents="none">
                <rect x={gx - band} y={gy + r.a * cell + 0.5} width={band - 2} height={Math.max(0.5, (r.b - r.a + 1) * cell - 1)} rx={1.5} />
                <rect x={gx + r.a * cell + 0.5} y={gy - band} width={Math.max(0.5, (r.b - r.a + 1) * cell - 1)} height={band - 2} rx={1.5} />
              </g>
            ))}

            {/* labels */}
            {showLabels &&
              m.ord.map((o, i) => (
                <text
                  key={`r-${o}`}
                  x={gx - band - 6}
                  y={gy + (i + 0.5) * cell + fs * 0.35}
                  textAnchor="end"
                  className={cn('font-mono', h && h.i === i ? 'fill-fg font-semibold' : h && h.j === i ? 'fill-fg-2' : 'fill-fg-2')}
                  style={{ fontSize: fs }}
                >
                  {fitText(name(o), labelW - 10, fs * 0.62)}
                </text>
              ))}
            {showLabels &&
              m.ord.map((o, j) => (
                <text
                  key={`c-${o}`}
                  transform={`translate(${gx + (j + 0.5) * cell + fs * 0.35}, ${gy - band - 6}) rotate(-90)`}
                  className={cn('font-mono', h && h.j === j ? 'fill-fg font-semibold' : 'fill-fg-2')}
                  style={{ fontSize: fs }}
                >
                  {fitText(name(o), labelW - 10, fs * 0.62)}
                </text>
              ))}

            {/* totals */}
            {totals && (
              <g pointerEvents="none">
                {m.ord.map((o, i) => {
                  const v = m.rowT[o]
                  const bw = (totW - (cell >= 11 && totW >= 50 ? 46 : 8)) * (v / m.maxT)
                  return (
                    <g key={`rt-${o}`} opacity={h && h.i !== i ? 0.55 : 1}>
                      <rect x={gx + grid + 4} y={gy + i * cell + cell * 0.2} width={Math.max(v > 0 ? 1 : 0, bw)} height={Math.max(0.5, cell * 0.6)} rx={1} fill={mix(colorOf(nodes[o].group), 55, 'var(--fg-4)')} />
                      {cell >= 11 && totW >= 50 && (
                        <text x={gx + grid + totW} y={gy + (i + 0.5) * cell + 3.5} textAnchor="end" className="num fill-fg-3 text-[10px]">
                          {tf.value(v)}
                        </text>
                      )}
                    </g>
                  )
                })}
                {m.ord.map((o, j) => {
                  const v = m.colT[o]
                  const bh = (totH - 6) * (v / m.maxT)
                  return (
                    <rect
                      key={`ct-${o}`}
                      x={gx + j * cell + cell * 0.2}
                      y={gy + grid + 4}
                      width={Math.max(0.5, cell * 0.6)}
                      height={Math.max(v > 0 ? 1 : 0, bh)}
                      rx={1}
                      fill={mix(colorOf(nodes[o].group), 55, 'var(--fg-4)')}
                      opacity={h && h.j !== j ? 0.55 : 1}
                    />
                  )
                })}
                {totW >= 50 && (
                  <text x={gx + grid + totW} y={gy - band - 6} textAnchor="end" className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
                    {directed ? 'Out' : 'Total'}
                  </text>
                )}
                {directed && (
                  <text x={gx - band - 6} y={gy + grid + 14} textAnchor="end" className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
                    In
                  </text>
                )}
              </g>
            )}
            {nav.pos && h && <rect {...ringRect(gx + h.j * cell, gy + h.i * cell, cell, cell, { rx: 3, pad: 1.5 })} />}
          </svg>
        )}

        {h && W > 0 && (
          <Tip x={tipX} y={tipY} width={W} height={height} w={236} h={170}>
            <TipTitle color={hasGroups ? colorOf(nodes[hs].group) : undefined} sub={directed ? 'Row calls column' : undefined}>
              <span className="font-mono">
                {name(hs)} <span className="text-fg-3">{arrow}</span> {name(ht)}
              </span>
            </TipTitle>
            <TipRow label={directed ? 'This way' : 'Weight'} value={hv > 0 ? format(hv) + unit : '—'} strong />
            {directed && hs !== ht && <TipRow label="Reverse" value={back > 0 ? format(back) + unit : '—'} />}
            <TipRule />
            <TipRow label={`Share of ${fitText(name(hs), 90)} out`} value={m.rowT[hs] > 0 ? tf.pct(hv / m.rowT[hs]) : '—'} />
            <TipRow label={`Share of ${fitText(name(ht), 90)} in`} value={m.colT[ht] > 0 ? tf.pct(hv / m.colT[ht]) : '—'} />
            <TipRow label={`${directed ? 'Out' : 'Total'} / in`} value={`${tf.value(m.rowT[hs])} / ${tf.value(m.colT[ht])}`} />
          </Tip>
        )}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {groupList.map((g) => (
            <span key={g.id} className="inline-flex items-center gap-1.5 text-[11.5px] text-fg-2">
              <span className="size-2 rounded-[2px]" style={{ background: g.color }} />
              {g.label}
              <span className="num text-fg-3">{g.count}</span>
            </span>
          ))}
          <span className="ml-auto flex items-center gap-1.5 text-[11px] text-fg-3">
            <span className="flex gap-px">
              {[0.15, 0.4, 0.7, 1].map((o) => (
                <span key={o} className="size-2.5 rounded-[2px]" style={{ background: 'var(--fg-2)', opacity: o }} />
              ))}
            </span>
            Opacity = {unit ? unit.trim() : 'weight'} · {directed ? 'rows → columns' : 'undirected'}
          </span>
        </div>
      )}
      {legend && W > 0 && <ExportMirror target={legendRef} />}
      {h && (
        <div className="sr-only" aria-live="polite">
          {sentence}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'source', label: 'Source' },
          { key: 'target', label: 'Target', align: 'left' },
          { key: 'weight', label: unit ? `Weight (${unit.trim()})` : 'Weight', format: (v) => format(Number(v)) },
        ]}
        rows={adjacencyMatrixToRows(nodes, links, directed)}
      />
    </div>
  )
}
