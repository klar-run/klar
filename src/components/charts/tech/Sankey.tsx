import { useId, useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { Tip, TipRow, TipRule, TipTitle } from './ui'
import { CATEGORICAL, stepIndex, techFormat, usePointer } from './util'

export interface SankeyNodeInput {
  id: string
  label?: string
  color?: string
  /** Force a column (0-based); otherwise it is derived from the longest path. */
  column?: number
}

export interface SankeyLinkInput {
  source: string
  target: string
  value: number
}

interface N {
  id: string
  label: string
  color: string
  col: number
  fixed: boolean
  value: number
  vin: number
  vout: number
  y0: number
  y1: number
  ins: L[]
  outs: L[]
}
interface L {
  i: number
  s: N
  t: N
  value: number
  w: number
  sy: number
  ty: number
}

/** Column assignment, relaxation ordering and link stacking for a Sankey; pixel units. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function sankeyLayout(
  nodesIn: SankeyNodeInput[],
  linksIn: SankeyLinkInput[],
  { height, padding = 14, iterations = 8, align = 'justify' }: { height: number; padding?: number; iterations?: number; align?: 'justify' | 'left' },
) {
  const nodes: N[] = nodesIn.map((n, i) => ({
    id: n.id,
    label: n.label ?? n.id,
    color: n.color ?? CATEGORICAL[i % CATEGORICAL.length],
    col: n.column ?? -1,
    fixed: n.column != null,
    value: 0,
    vin: 0,
    vout: 0,
    y0: 0,
    y1: 0,
    ins: [],
    outs: [],
  }))
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const links: L[] = []
  linksIn.forEach((l, i) => {
    const s = byId.get(l.source)
    const t = byId.get(l.target)
    if (!s || !t || l.value <= 0) return
    const k: L = { i, s, t, value: l.value, w: 0, sy: 0, ty: 0 }
    links.push(k)
    s.outs.push(k)
    t.ins.push(k)
    s.vout += l.value
    t.vin += l.value
  })
  for (const n of nodes) n.value = Math.max(n.vin, n.vout)

  // Columns: longest path from the sources.
  const depth = new Map<N, number>()
  const dep = (n: N, guard = 0): number => {
    if (depth.has(n)) return depth.get(n)!
    const d = n.ins.length && guard < 64 ? Math.max(...n.ins.map((l) => dep(l.s, guard + 1) + 1)) : 0
    depth.set(n, d)
    return d
  }
  for (const n of nodes) if (n.col < 0) n.col = dep(n)
  const maxCol = Math.max(0, ...nodes.map((n) => n.col))
  if (align === 'justify') for (const n of nodes) if (!n.outs.length && !n.fixed && n.ins.length) n.col = maxCol
  const cols: N[][] = Array.from({ length: maxCol + 1 }, () => [])
  for (const n of nodes) cols[n.col].push(n)

  const ky = Math.min(...cols.filter((c) => c.length).map((c) => (height - (c.length - 1) * padding) / (c.reduce((a, n) => a + n.value, 0) || 1)))
  for (const l of links) l.w = l.value * ky

  const place = (c: N[]) => {
    let y = 0
    for (const n of c) {
      const h = n.value * ky
      n.y0 = y
      n.y1 = y + h
      y += h + padding
    }
    // centre the column
    const extra = height - (y - padding)
    for (const n of c) {
      n.y0 += extra / 2
      n.y1 += extra / 2
    }
  }
  cols.forEach(place)

  const resolve = (c: N[]) => {
    c.sort((a, b) => a.y0 - b.y0)
    let y = 0
    for (const n of c) {
      const dy = y - n.y0
      if (dy > 0) {
        n.y0 += dy
        n.y1 += dy
      }
      y = n.y1 + padding
    }
    let over = y - padding - height
    if (over > 0) {
      for (let i = c.length - 1; i >= 0; i--) {
        const n = c[i]
        n.y0 -= over
        n.y1 -= over
        over = i > 0 ? Math.max(0, c[i - 1].y1 + padding - n.y0) : 0
      }
    }
  }
  const centre = (n: N) => (n.y0 + n.y1) / 2
  for (let it = 0, alpha = 1; it < iterations; it++, alpha *= 0.85) {
    for (let ci = 1; ci < cols.length; ci++) {
      for (const n of cols[ci]) {
        if (!n.ins.length) continue
        const w = n.ins.reduce((a, l) => a + l.value, 0)
        const target = n.ins.reduce((a, l) => a + centre(l.s) * l.value, 0) / w
        const dy = (target - centre(n)) * alpha
        n.y0 += dy
        n.y1 += dy
      }
      resolve(cols[ci])
    }
    for (let ci = cols.length - 2; ci >= 0; ci--) {
      for (const n of cols[ci]) {
        if (!n.outs.length) continue
        const w = n.outs.reduce((a, l) => a + l.value, 0)
        const target = n.outs.reduce((a, l) => a + centre(l.t) * l.value, 0) / w
        const dy = (target - centre(n)) * alpha
        n.y0 += dy
        n.y1 += dy
      }
      resolve(cols[ci])
    }
  }

  // Stack links on each node edge, ordered by the far end.
  for (const n of nodes) {
    n.outs.sort((a, b) => a.t.y0 - b.t.y0)
    n.ins.sort((a, b) => a.s.y0 - b.s.y0)
    let y = n.y0
    for (const l of n.outs) {
      l.sy = y
      y += l.w
    }
    y = n.y0
    for (const l of n.ins) {
      l.ty = y
      y += l.w
    }
  }
  return { nodes, links, cols, maxCol, ky }
}

type Hover = { kind: 'node'; id: string } | { kind: 'link'; i: number } | null

/** One row per link with node labels (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function sankeyToRows(nodes: SankeyNodeInput[], links: SankeyLinkInput[]) {
  const name = (id: string) => nodes.find((n) => n.id === id)?.label ?? id
  return links.filter((l) => l.value > 0).map((l) => ({ source: name(l.source), target: name(l.target), value: l.value }))
}

/**
 * Multi-level Sankey for any acyclic flow: nodes are placed in columns by
 * longest path (sinks justified right), ordered by weighted relaxation, and
 * links are stacked so ribbons don't cross needlessly. Hover a node to trace
 * every path through it; hover a ribbon for its value and shares.
 *
 * Data: `nodes` ({ id, label, color, column? }), `links` ({ source, target, value }).
 *
 * Labels sit beside their node on a surface plate so they read over ribbons in both themes.
 * Pointer, touch and keyboard: hover or tap a node or ribbon; Tab moves through the nodes
 * (arrow keys too), Esc clears. Scale: comfortable to ~60 nodes and ~300 links.
 */
export function Sankey({
  nodes,
  links,
  height = 420,
  nodeWidth = 10,
  nodePadding = 14,
  align = 'justify',
  columns,
  format: formatProp,
  labelWidth = 150,
  locale,
  currency,
  ariaLabel,
  className,
}: {
  nodes: SankeyNodeInput[]
  links: SankeyLinkInput[]
  height?: number
  nodeWidth?: number
  nodePadding?: number
  align?: 'justify' | 'left'
  /** Optional column headings, left to right. */
  columns?: string[]
  format?: (v: number) => string
  /** Room for the labels of the last column. */
  labelWidth?: number
  /** BCP 47 locale for the default value format and shares. */
  locale?: string
  /** ISO 4217 code: the default value format becomes compact currency. */
  currency?: string
  /** Accessible name; defaults to a description of the diagram. */
  ariaLabel?: string
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const tf = techFormat(locale, currency)
  const format = formatProp ?? tf.value
  const [ring, setRing] = useState<string | null>(null)
  const [hover, setHover] = useState<Hover>(null)
  const dark = useTheme().theme === 'dark'
  const HEAD = columns ? 30 : 0
  const plotH = height - HEAD

  const lay = useMemo(() => sankeyLayout(nodes, links, { height: plotH, padding: nodePadding, align }), [nodes, links, plotH, nodePadding, align])
  const total = lay.cols[0]?.reduce((a, n) => a + n.value, 0) || 1

  const x0 = 0
  const x1 = Math.max(x0 + 200, W - labelWidth - nodeWidth)
  const colX = (c: number) => (lay.maxCol ? x0 + ((x1 - x0) * c) / lay.maxCol : x0)

  // Transitive highlight through a node.
  const lit = useMemo(() => {
    if (!hover) return null
    const ls = new Set<number>()
    const ns = new Set<string>()
    if (hover.kind === 'link') {
      const l = lay.links.find((q) => q.i === hover.i)
      if (l) {
        ls.add(l.i)
        ns.add(l.s.id)
        ns.add(l.t.id)
      }
      return { ls, ns }
    }
    const n = lay.nodes.find((q) => q.id === hover.id)
    if (!n) return null
    ns.add(n.id)
    const up = (m: N) => m.ins.forEach((l) => (ls.has(l.i) ? 0 : (ls.add(l.i), ns.add(l.s.id), up(l.s))))
    const down = (m: N) => m.outs.forEach((l) => (ls.has(l.i) ? 0 : (ls.add(l.i), ns.add(l.t.id), down(l.t))))
    up(n)
    down(n)
    return { ls, ns }
  }, [hover, lay])

  const path = (l: L) => {
    const sx = colX(l.s.col) + nodeWidth
    const tx = colX(l.t.col)
    const mx = (sx + tx) / 2
    const a0 = HEAD + l.sy
    const a1 = a0 + l.w
    const b0 = HEAD + l.ty
    const b1 = b0 + l.w
    return `M${sx},${a0}C${mx},${a0} ${mx},${b0} ${tx},${b0}L${tx},${b1}C${mx},${b1} ${mx},${a1} ${sx},${a1}Z`
  }

  const hl = hover?.kind === 'link' ? lay.links.find((q) => q.i === hover.i) : null
  const hn = hover?.kind === 'node' ? lay.nodes.find((q) => q.id === hover.id) : null
  const order = [...lay.nodes].sort((a, b) => a.col - b.col || a.y0 - b.y0)
  const label = ariaLabel ?? `Sankey diagram with ${lay.nodes.length} nodes in ${lay.maxCol + 1} columns`
  const focusNode = (n: N | null, kb: boolean) => {
    setHover(n ? { kind: 'node', id: n.id } : null)
    setRing(n && kb ? n.id : null)
    if (n) setPos([colX(n.col) + nodeWidth + 4, HEAD + (n.y0 + n.y1) / 2])
  }

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      className={cn('relative w-full rounded-lg select-none', className)}
      style={{ height, touchAction: 'pan-y' }}
      onPointerMove={onMove}
      onPointerDown={onMove}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onKeyDown={(e) => {
        const cur = hover?.kind === 'node' ? order.findIndex((n) => n.id === hover.id) : null
        const k = stepIndex(e.key, order.length, cur === -1 ? null : cur)
        if (k === undefined) return
        e.preventDefault()
        if (k == null) return focusNode(null, false)
        ;(ref.current?.querySelector(`[data-node="${CSS.escape(order[k].id)}"]`) as SVGGElement | null)?.focus()
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) focusNode(null, false)
      }}
    >
      {W > 0 && (
        <svg width={W} height={height} className="absolute inset-0 overflow-visible">
          <defs>
            {lay.links.map((l) => (
              <linearGradient key={l.i} id={`${uid}-${l.i}`} gradientUnits="userSpaceOnUse" x1={colX(l.s.col) + nodeWidth} x2={colX(l.t.col)} y1={0} y2={0}>
                <stop offset="0%" stopColor={l.s.color} />
                <stop offset="100%" stopColor={l.t.color} />
              </linearGradient>
            ))}
            <clipPath id={`${uid}-rv`}>
              <rect x={0} y={0} width={W} height={height} className="anim-grow-x" />
            </clipPath>
          </defs>
          <rect width={W} height={height} fill="transparent" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(null)} onPointerDown={() => setHover(null)} />

          {columns?.map((c, i) => {
            if (i > lay.maxCol) return null
            const x = colX(i)
            const colTotal = lay.cols[i].reduce((a, n) => a + n.value, 0)
            return (
              <g key={c}>
                <text x={x} y={12} className="fill-fg-3 text-[11px] font-medium tracking-[0.04em] uppercase">
                  {c}
                  <tspan className="num fill-fg-2 font-semibold tracking-normal normal-case" dx={6}>
                    {format(colTotal)}
                  </tspan>
                </text>
                {i > 0 && i < lay.maxCol && <line x1={x + nodeWidth / 2} x2={x + nodeWidth / 2} y1={20} y2={height} stroke="var(--border)" strokeDasharray="2 4" />}
              </g>
            )
          })}

          <g clipPath={`url(#${uid}-rv)`}>
            {lay.links.map((l) => {
              const on = !lit || lit.ls.has(l.i)
              return (
                <path
                  key={l.i}
                  d={path(l)}
                  fill={`url(#${uid}-${l.i})`}
                  fillOpacity={lit ? (on ? (dark ? 0.72 : 0.6) : 0.06) : dark ? 0.42 : 0.34}
                  style={{ transition: 'fill-opacity .2s' }}
                  onPointerEnter={() => setHover({ kind: 'link', i: l.i })}
                  onPointerDown={() => setHover({ kind: 'link', i: l.i })}
                />
              )
            })}
          </g>

          {lay.nodes.map((n) => {
            const x = colX(n.col)
            const on = !lit || lit.ns.has(n.id)
            const h = Math.max(1, n.y1 - n.y0)
            const tx = x + nodeWidth + 8
            const cy = HEAD + (n.y0 + n.y1) / 2
            const two = h >= 26
            /* Labels of inner columns sit over ribbons: give them a surface plate. */
            const inner = n.col < lay.maxCol
            const share = tf.pct(n.value / total, 1)
            const w1 = n.label.length * 7 + (two ? 0 : 6 + format(n.value).length * 6.6)
            const w2 = two ? (format(n.value).length + share.length + 3) * 6.1 : 0
            const plateW = Math.max(w1, w2) + 11
            const plateY = two ? cy - 15 : cy - 9
            const plateH = two ? 33 : 18
            return (
              <g
                key={n.id}
                data-node={n.id}
                tabIndex={0}
                role="img"
                aria-label={`${n.label}: ${format(n.value)}, ${share} of total`}
                style={{ opacity: on ? 1 : 0.3, transition: 'opacity .2s', outline: 'none' }}
                onPointerEnter={() => setHover({ kind: 'node', id: n.id })}
                onPointerDown={() => setHover({ kind: 'node', id: n.id })}
                onFocus={(e) => focusNode(n, e.currentTarget.matches(':focus-visible'))}
              >
                {inner && <rect x={tx - 5} y={plateY} width={plateW} height={plateH} rx={5} fill="var(--surface)" fillOpacity={dark ? 0.78 : 0.82} pointerEvents="none" />}
                <rect x={x} y={HEAD + n.y0} width={nodeWidth} height={h} rx={2.5} fill={n.color} />
                <rect x={x - 4} y={HEAD + n.y0 - 3} width={nodeWidth + 8} height={h + 6} fill="transparent" />
                {ring === n.id && <rect x={x - 4} y={HEAD + n.y0 - 4} width={nodeWidth + 8} height={h + 8} rx={4} fill="none" stroke="var(--accent)" strokeOpacity={0.8} strokeWidth={2} pointerEvents="none" />}
                <text x={tx} y={two ? cy - 2 : cy + 4} textAnchor="start" paintOrder="stroke" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" className="cursor-default fill-fg text-[12px] font-medium">
                  {n.label}
                  {!two && (
                    <tspan className="num fill-fg-3 font-normal" dx={6}>
                      {format(n.value)}
                    </tspan>
                  )}
                </text>
                {two && (
                  <text x={tx} y={cy + 12} textAnchor="start" paintOrder="stroke" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" className="num cursor-default fill-fg-3 text-[11px]">
                    {format(n.value)} · {share}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      )}

      {hl && W > 0 && (
        <Tip x={pos[0]} y={pos[1]} width={W} height={height} w={240} h={130}>
          <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-fg">
            <span className="size-2 rounded-[3px]" style={{ background: hl.s.color }} />
            {hl.s.label}
            <ArrowRight size={12} className="text-fg-4" />
            <span className="size-2 rounded-[3px]" style={{ background: hl.t.color }} />
            {hl.t.label}
          </div>
          <div className="num mb-1.5 text-[20px] font-medium tracking-tight text-fg">{format(hl.value)}</div>
          <TipRow label={`of ${hl.s.label} out`} value={tf.pct(hl.value / hl.s.vout, 1)} />
          <TipRow label={`of ${hl.t.label} in`} value={tf.pct(hl.value / hl.t.vin, 1)} />
          <TipRow label="of total" value={tf.pct(hl.value / total, 1)} />
        </Tip>
      )}
      {hn && W > 0 && (
        <Tip x={pos[0]} y={pos[1]} width={W} height={height} w={240} h={200}>
          <TipTitle color={hn.color} sub={`${tf.pct(hn.value / total, 1)} of total`}>
            {hn.label}
          </TipTitle>
          {hn.vin > 0 && <TipRow label="In" value={format(hn.vin)} strong />}
          {hn.vout > 0 && <TipRow label="Out" value={format(hn.vout)} strong={!hn.vin} />}
          <TipRule />
          {(hn.outs.length ? hn.outs : hn.ins)
            .slice()
            .sort((a, b) => b.value - a.value)
            .slice(0, 5)
            .map((l) => {
              const o = hn.outs.length ? l.t : l.s
              return <TipRow key={l.i} color={o.color} label={(hn.outs.length ? '→ ' : '← ') + o.label} value={format(l.value)} />
            })}
        </Tip>
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'source', label: 'From' },
          { key: 'target', label: 'To' },
          { key: 'value', label: 'Value', format: (v) => format(v as number) },
        ]}
        rows={sankeyToRows(nodes, links)}
      />
    </div>
  )
}
