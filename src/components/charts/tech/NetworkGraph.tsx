import { useId, useMemo, useRef, useState, type FocusEvent } from 'react'
import { cn } from '@/lib/cn'
import { seeded } from '@/lib/format'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, Tip, TipRow, TipRule, TipTitle } from './ui'
import { CATEGORICAL, FOCUS_RING, mix, stepIndex, TAU, techFormat, usePointer } from './util'

export interface NetNode {
  id: string
  label?: string
  /** Community / cluster id; nodes are coloured by it. */
  group: string
}

export interface NetLink {
  source: string
  target: string
  /** Edge weight, e.g. requests per second. Defaults to 1. */
  weight?: number
}

export interface NetGroup {
  id: string
  label: string
  color?: string
}

interface Placed {
  x: number
  y: number
}

/** Seeded Fruchterman–Reingold layout with a weak pull toward community centres. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function forceLayout(
  nodes: NetNode[],
  links: NetLink[],
  { seed = 7, iterations = 360, aspect = 1.6 }: { seed?: number; iterations?: number; aspect?: number } = {},
): Placed[] {
  const rnd = seeded(seed)
  const N = nodes.length
  const idx = new Map(nodes.map((n, i) => [n.id, i]))
  const groups = [...new Set(nodes.map((n) => n.group))]
  const gi = nodes.map((n) => groups.indexOf(n.group))
  const Wd = aspect
  const Hd = 1
  // Communities start on a ring so the layout settles into readable clusters.
  const p = nodes.map((_, i) => {
    const a = (gi[i] / groups.length) * TAU + 0.4
    return {
      x: Wd / 2 + Math.cos(a) * Wd * 0.28 + (rnd() - 0.5) * 0.25,
      y: Hd / 2 + Math.sin(a) * Hd * 0.28 + (rnd() - 0.5) * 0.25,
    }
  })
  const E = links
    .map((l) => ({ s: idx.get(l.source)!, t: idx.get(l.target)!, w: l.weight ?? 1 }))
    .filter((e) => e.s != null && e.t != null && e.s !== e.t)
  const maxW = Math.max(1, ...E.map((e) => e.w))
  const k = Math.sqrt((Wd * Hd) / N) * 0.82
  const dx = new Float64Array(N)
  const dy = new Float64Array(N)
  for (let it = 0; it < iterations; it++) {
    dx.fill(0)
    dy.fill(0)
    for (let i = 0; i < N; i++)
      for (let j = i + 1; j < N; j++) {
        let ex = p[i].x - p[j].x
        let ey = p[i].y - p[j].y
        let d2 = ex * ex + ey * ey
        if (d2 < 1e-6) {
          ex = (rnd() - 0.5) * 1e-3
          ey = (rnd() - 0.5) * 1e-3
          d2 = 1e-6
        }
        const d = Math.sqrt(d2)
        const f = (k * k) / d
        dx[i] += (ex / d) * f
        dy[i] += (ey / d) * f
        dx[j] -= (ex / d) * f
        dy[j] -= (ey / d) * f
      }
    for (const e of E) {
      const ex = p[e.s].x - p[e.t].x
      const ey = p[e.s].y - p[e.t].y
      const d = Math.sqrt(ex * ex + ey * ey) || 1e-3
      const f = ((d * d) / k) * (0.55 + 0.45 * (e.w / maxW)) * (gi[e.s] === gi[e.t] ? 1.1 : 0.6)
      dx[e.s] -= (ex / d) * f
      dy[e.s] -= (ey / d) * f
      dx[e.t] += (ex / d) * f
      dy[e.t] += (ey / d) * f
    }
    // community centroids
    const cxs = groups.map(() => [0, 0, 0])
    for (let i = 0; i < N; i++) {
      cxs[gi[i]][0] += p[i].x
      cxs[gi[i]][1] += p[i].y
      cxs[gi[i]][2]++
    }
    const t = 0.1 * (1 - it / iterations) + 0.004
    for (let i = 0; i < N; i++) {
      const c = cxs[gi[i]]
      dx[i] += (c[0] / c[2] - p[i].x) * k * 1.3
      dy[i] += (c[1] / c[2] - p[i].y) * k * 1.3
      dx[i] += (Wd / 2 - p[i].x) * k * 0.45
      dy[i] += (Hd / 2 - p[i].y) * k * 0.45 * aspect
      const d = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 1
      const m = Math.min(d, t)
      p[i].x += (dx[i] / d) * m
      p[i].y += (dy[i] / d) * m
    }
  }
  return p
}

/** One row per link with both ends' communities (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function networkGraphToRows(nodes: NetNode[], links: NetLink[]) {
  const by = new Map(nodes.map((n) => [n.id, n]))
  return links
    .filter((l) => by.has(l.source) && by.has(l.target))
    .map((l) => ({ source: l.source, sourceGroup: by.get(l.source)!.group, target: l.target, targetGroup: by.get(l.target)!.group, weight: l.weight ?? 1 }))
}

/**
 * Node-link graph with a deterministic force layout (seeded, run once). Node
 * size follows degree, colour follows community, edges are gently curved and
 * weighted. Hover a node to isolate its neighbourhood; the busiest hubs are
 * always labelled.
 *
 * Data: `nodes` ({ id, label, group }), `links` ({ source, target, weight }),
 * and optional `groups` for community names and colours.
 *
 * Pointer, touch and keyboard: hover or tap a node to isolate it; Tab moves through the
 * labelled hubs (←/→ also cycle them), Esc clears.
 * Scale: the layout is O(n² × iterations). Comfortable to ~300 nodes; above that the
 * iteration count is reduced so the layout stays under roughly 10⁸ pair steps (it may settle less).
 */
export function NetworkGraph({
  nodes,
  links,
  groups,
  height = 440,
  seed = 7,
  iterations = 360,
  directed = false,
  hubLabels = 7,
  format: formatProp,
  unit = '',
  legend = true,
  locale,
  currency,
  ariaLabel,
  className,
}: {
  nodes: NetNode[]
  links: NetLink[]
  groups?: NetGroup[]
  height?: number
  seed?: number
  iterations?: number
  /** Draw arrowheads from source to target. */
  directed?: boolean
  /** How many of the highest-degree nodes keep a permanent label. */
  hubLabels?: number
  /** Formats edge weights. */
  format?: (v: number) => string
  unit?: string
  legend?: boolean
  /** BCP 47 locale for the default weight format. */
  locale?: string
  /** ISO 4217 code: weights are formatted as compact currency. */
  currency?: string
  /** Accessible name; defaults to a description of the graph. */
  ariaLabel?: string
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const tf = techFormat(locale, currency)
  const format = formatProp ?? (currency ? tf.value : tf.int)
  const legendRef = useRef<HTMLDivElement>(null)
  const [ring, setRing] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [hoverGroup, setHoverGroup] = useState<string | null>(null)
  const H = height
  const aspect = W > 0 ? Math.round((W / H) * 5) / 5 : 1.6

  const groupList = useMemo(() => {
    const ids = [...new Set(nodes.map((n) => n.group))]
    return ids.map((id, i) => {
      const g = groups?.find((q) => q.id === id)
      return { id, label: g?.label ?? id, color: g?.color ?? CATEGORICAL[i % CATEGORICAL.length], count: nodes.filter((n) => n.group === id).length }
    })
  }, [nodes, groups])
  const colorOf = (g: string) => groupList.find((q) => q.id === g)?.color ?? 'var(--fg-3)'

  const graph = useMemo(() => {
    const idx = new Map(nodes.map((n, i) => [n.id, i]))
    const E = links
      .map((l) => ({ s: idx.get(l.source)!, t: idx.get(l.target)!, w: l.weight ?? 1 }))
      .filter((e) => e.s != null && e.t != null && e.s !== e.t)
    const deg = nodes.map(() => 0)
    const strength = nodes.map(() => 0)
    const nb = nodes.map(() => new Set<number>())
    for (const e of E) {
      deg[e.s]++
      deg[e.t]++
      strength[e.s] += e.w
      strength[e.t] += e.w
      nb[e.s].add(e.t)
      nb[e.t].add(e.s)
    }
    const hubs = new Set(
      nodes
        .map((_, i) => i)
        .sort((a, b) => deg[b] - deg[a] || strength[b] - strength[a])
        .slice(0, hubLabels),
    )
    const maxW = Math.max(1, ...E.map((e) => e.w))
    return { E, deg, strength, nb, hubs, maxW }
  }, [nodes, links, hubLabels])

  // Large graphs: cap the O(n²) work so the page never hangs (unchanged for typical sizes).
  const its = Math.max(30, Math.min(iterations, Math.floor(1e8 / Math.max(1, nodes.length * nodes.length))))
  const placed = useMemo(() => forceLayout(nodes, links, { seed, iterations: its, aspect }), [nodes, links, seed, its, aspect])

  // Fit into the box.
  const pad = 26
  const xs = placed.map((q) => q.x)
  const ys = placed.map((q) => q.y)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // Fill the box, allowing a little anisotropy so the graph doesn't float in a square.
  const fx = (W - pad * 2) / (maxX - minX || 1)
  const fy = (H - pad * 2 - 10) / (maxY - minY || 1)
  const sx = Math.min(fx, fy * 1.3)
  const sy = Math.min(fy, fx * 1.3)
  const ox = (W - (maxX - minX) * sx) / 2
  const oy = (H - 10 - (maxY - minY) * sy) / 2
  const P = placed.map((q) => [ox + (q.x - minX) * sx, oy + (q.y - minY) * sy] as [number, number])
  const rad = (i: number) => 3.2 + Math.sqrt(graph.deg[i]) * 2.5

  const on = (i: number) =>
    hover != null ? i === hover || graph.nb[hover].has(i) : hoverGroup ? nodes[i].group === hoverGroup : true

  const edgePath = (si: number, ti: number) => {
    const [x0, y0] = P[si]
    const [x1, y1] = P[ti]
    const mx = (x0 + x1) / 2
    const my = (y0 + y1) / 2
    const dx = x1 - x0
    const dy = y1 - y0
    const len = Math.sqrt(dx * dx + dy * dy) || 1
    const bend = 0.14 * len
    const qx = mx - (dy / len) * bend
    const qy = my + (dx / len) * bend
    // Pull the ends back to the node rims so arrowheads sit on the edge.
    const ux = x1 - qx
    const uy = y1 - qy
    const ul = Math.sqrt(ux * ux + uy * uy) || 1
    const r1 = rad(ti) + (directed ? 3 : 1)
    const ex = x1 - (ux / ul) * r1
    const ey = y1 - (uy / ul) * r1
    const vx = x0 - qx
    const vy = y0 - qy
    const vl = Math.sqrt(vx * vx + vy * vy) || 1
    const sx = x0 - (vx / vl) * (rad(si) + 1)
    const sy = y0 - (vy / vl) * (rad(si) + 1)
    return `M${sx},${sy}Q${qx},${qy} ${ex},${ey}`
  }

  const hn = hover != null ? nodes[hover] : null
  const neighbours =
    hover != null
      ? graph.E.filter((e) => e.s === hover || e.t === hover)
          .map((e) => ({ other: e.s === hover ? e.t : e.s, w: e.w, out: e.s === hover }))
          .sort((a, b) => b.w - a.w)
      : []
  const hubOrder = [...graph.hubs].sort((a, b) => (P[a]?.[0] ?? 0) - (P[b]?.[0] ?? 0))
  const label = ariaLabel ?? `Network of ${nodes.length} nodes and ${graph.E.length} links in ${groupList.length} communities`
  const focusNode = (i: number | null, kb: boolean) => {
    setHover(i)
    setRing(kb ? i : null)
    if (i != null && P[i]) setPos([P[i][0] + 6, P[i][1] + 6])
  }

  return (
    <div className={cn('relative flex min-w-0 flex-col', className)} role="figure" aria-label={label}>
      <div
        ref={ref}
        tabIndex={0}
        aria-label={`${label}. Tab or arrow keys move through the hubs.`}
        className={cn('relative w-full rounded-lg select-none', FOCUS_RING)}
        style={{ height: H, touchAction: 'pan-y' }}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          const cur = hover != null ? hubOrder.indexOf(hover) : null
          const k = stepIndex(e.key, hubOrder.length, cur === -1 ? null : cur)
          if (k === undefined) return
          e.preventDefault()
          if (k == null) return focusNode(null, false)
          ;(ref.current?.querySelector(`[data-hub="${hubOrder[k]}"]`) as SVGGElement | null)?.focus()
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) focusNode(null, false)
        }}
      >
        {W > 0 && (
          <svg width={W} height={H} className="absolute inset-0 overflow-visible">
            <defs>
              {['dim', 'hot'].map((k) => (
                <marker key={k} id={`${uid}-${k}`} viewBox="0 0 8 8" refX={6.5} refY={4} markerWidth={k === 'hot' ? 8 : 6.5} markerHeight={k === 'hot' ? 8 : 6.5} markerUnits="userSpaceOnUse" orient="auto">
                  <path d="M1,1.2 L6.6,4 L1,6.8 Z" fill={k === 'hot' ? 'var(--fg-2)' : 'var(--fg-4)'} />
                </marker>
              ))}
              <radialGradient id={`${uid}-glow`}>
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.1} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </radialGradient>
            </defs>

            <rect width={W} height={H} fill="transparent" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(null)} onPointerDown={() => setHover(null)} />
            <ellipse cx={W / 2} cy={H / 2} rx={W * 0.45} ry={H * 0.48} fill={`url(#${uid}-glow)`} />

            {/* edges */}
            <g className="anim-fade">
              {graph.E.map((e, k) => {
                const inc = hover != null && (e.s === hover || e.t === hover)
                const same = nodes[e.s].group === nodes[e.t].group
                const live = hover != null ? inc : hoverGroup ? nodes[e.s].group === hoverGroup || nodes[e.t].group === hoverGroup : true
                const c = inc ? colorOf(nodes[hover!].group) : same ? mix(colorOf(nodes[e.s].group), 55, 'var(--fg-4)') : 'var(--fg-4)'
                return (
                  <path
                    key={k}
                    d={edgePath(e.s, e.t)}
                    fill="none"
                    stroke={c}
                    strokeWidth={(inc ? 1.4 : 0.8) + (e.w / graph.maxW) * 2.2}
                    strokeOpacity={live ? (inc ? 0.95 : same ? 0.6 : 0.42) : 0.07}
                    strokeLinecap="round"
                    markerEnd={directed ? `url(#${uid}-${inc ? 'hot' : 'dim'})` : undefined}
                    style={{ transition: 'stroke-opacity .2s' }}
                  />
                )
              })}
            </g>

            {/* nodes */}
            {nodes.map((n, i) => {
              const [x, y] = P[i]
              const r = rad(i)
              const lit = on(i)
              const c = colorOf(n.group)
              return (
                <g
                  key={n.id}
                  transform={`translate(${x},${y})`}
                  style={{ opacity: lit ? 1 : 0.18, transition: 'opacity .2s', outline: 'none' }}
                  onPointerEnter={() => setHover(i)}
                  onPointerDown={() => setHover(i)}
                  {...(graph.hubs.has(i)
                    ? {
                        'data-hub': i,
                        tabIndex: 0,
                        role: 'img',
                        'aria-label': `${n.label ?? n.id}, ${groupList.find((g) => g.id === n.group)?.label ?? n.group}, degree ${graph.deg[i]}`,
                        onFocus: (e: FocusEvent<SVGGElement>) => focusNode(i, e.currentTarget.matches(':focus-visible')),
                      }
                    : {})}
                >
                  {graph.hubs.has(i) && <circle r={r + 4.5} fill={mix(c, 16)} stroke={mix(c, 40)} strokeWidth={0.75} />}
                  <circle r={r} fill={c} stroke="var(--surface)" strokeWidth={1.6} />
                  {hover === i && <circle r={r + 3} fill="none" stroke="var(--fg)" strokeWidth={1.2} />}
                  <circle r={Math.max(r + 6, 10)} fill="transparent" />
                  {ring === i && <circle r={r + 8} fill="none" stroke="var(--accent)" strokeOpacity={0.75} strokeWidth={2} pointerEvents="none" />}
                </g>
              )
            })}

            {/* labels: hubs always, the neighbourhood on hover */}
            {nodes.map((n, i) => {
              const show = hover != null ? on(i) : graph.hubs.has(i) && on(i)
              if (!show) return null
              const [x, y] = P[i]
              const r = rad(i) + (graph.hubs.has(i) ? 4.5 : 0)
              const strong = graph.hubs.has(i) || i === hover
              return (
                <text
                  key={'l' + n.id}
                  x={x}
                  y={y + r + 12}
                  textAnchor="middle"
                  paintOrder="stroke"
                  stroke="var(--surface)"
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  className={cn('pointer-events-none font-mono text-[10.5px]', strong ? 'fill-fg font-medium' : 'fill-fg-2')}
                >
                  {n.label ?? n.id}
                </text>
              )
            })}
          </svg>
        )}

        {hn && hover != null && W > 0 && (
          <Tip x={pos[0]} y={pos[1]} width={W} height={H} w={250} h={210} className="w-[250px]">
            <TipTitle color={colorOf(hn.group)} sub={groupList.find((g) => g.id === hn.group)?.label}>
              <span className="font-mono">{hn.label ?? hn.id}</span>
            </TipTitle>
            <TipRow label="Degree" value={graph.deg[hover]} strong />
            <TipRow label="Weighted degree" value={format(graph.strength[hover]) + unit} />
            {directed && (
              <TipRow
                label="Calls out / in"
                value={`${neighbours.filter((q) => q.out).length} / ${neighbours.filter((q) => !q.out).length}`}
              />
            )}
            <TipRule />
            {neighbours.slice(0, 5).map((q) => (
              <TipRow
                key={q.other + (q.out ? 'o' : 'i')}
                color={colorOf(nodes[q.other].group)}
                label={
                  <span className="font-mono text-[11.5px]">
                    {directed ? (q.out ? '→ ' : '← ') : ''}
                    {nodes[q.other].label ?? nodes[q.other].id}
                  </span>
                }
                value={format(q.w) + unit}
              />
            ))}
            {neighbours.length > 5 && <div className="mt-0.5 text-[11px] text-fg-3">+{neighbours.length - 5} more</div>}
          </Tip>
        )}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5" onPointerLeave={() => setHoverGroup(null)}>
          {groupList.map((g) => (
            <span
              key={g.id}
              onPointerEnter={() => setHoverGroup(g.id)}
              className={cn('inline-flex cursor-default items-center gap-1.5 text-[11.5px] text-fg-2 transition-opacity', hoverGroup && hoverGroup !== g.id && 'opacity-40')}
            >
              <span className="size-2 rounded-full" style={{ background: g.color }} />
              {g.label}
              <span className="num text-fg-3">{g.count}</span>
            </span>
          ))}
          <span className="ml-auto flex items-center gap-3 text-[11px] text-fg-3">
            <span className="flex items-center gap-1.5">
              <svg width={22} height={10}>
                <circle cx={4} cy={5} r={2.5} fill="var(--fg-4)" />
                <circle cx={15} cy={5} r={4.5} fill="var(--fg-4)" />
              </svg>
              Size = degree
            </span>
            <span className="flex items-center gap-1.5">
              <svg width={18} height={10}>
                <line x1={1} y1={7} x2={17} y2={3} stroke="var(--fg-4)" strokeWidth={2.4} strokeLinecap="round" />
              </svg>
              Width = {unit ? unit.trim() : 'weight'}
            </span>
          </span>
        </div>
      )}
      {legend && W > 0 && <ExportMirror target={legendRef} />}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'source', label: 'Source' },
          { key: 'target', label: 'Target' },
          { key: 'weight', label: unit ? `Weight (${unit.trim()})` : 'Weight', format: (v) => format(v as number) + unit },
        ]}
        rows={networkGraphToRows(nodes, links)}
      />
    </div>
  )
}
