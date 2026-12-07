import { useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, Tip, TipRow, TipRule, TipTitle } from './ui'
import { CATEGORICAL, FOCUS_RING, clamp, fitText, mix, stepIndex, techFormat } from './util'

export interface ArcNode {
  id: string
  label?: string
  /** Group (layer, team, package family); colours the node and its outgoing arcs. */
  group?: string
}

export interface ArcLink {
  source: string
  target: string
  /** Arc weight, e.g. import count. Defaults to 1. */
  weight?: number
  /** Link type; the second entry of `kinds` is drawn below the line. */
  kind?: string
}

export interface ArcGroup {
  id: string
  label: string
  color?: string
}

export interface ArcKind {
  id: string
  label: string
}

/** Node order along the line. */
export type ArcOrder = 'input' | 'group' | 'degree' | 'name'

export interface ArcDiagramProps {
  nodes: ArcNode[]
  links: ArcLink[]
  groups?: ArcGroup[]
  /** Link types: the first above the line, the second (if any) below it. Links without a kind are the first. */
  kinds?: ArcKind[]
  order?: ArcOrder
  /** Readout wording: "imports" (source → target) instead of "links with". */
  directed?: boolean
  height?: number
  /** Formats weights (default: grouped integer). */
  format?: (v: number) => string
  /** Unit after weights in the readout, e.g. ' imports'. */
  unit?: string
  legend?: boolean
  /** BCP 47 locale for the default format. */
  locale?: string
  /** Accessible name; defaults to a summary of the diagram. */
  ariaLabel?: string
  className?: string
}

/** Distinct neighbours (degree) and summed link weight (strength) of each node. */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function arcDegrees(nodes: ArcNode[], links: ArcLink[]) {
  const idx = new Map(nodes.map((n, i) => [n.id, i]))
  const nb = nodes.map(() => new Set<number>())
  const strength = nodes.map(() => 0)
  for (const l of links) {
    const s = idx.get(l.source)
    const t = idx.get(l.target)
    if (s == null || t == null || s === t) continue
    nb[s].add(t)
    nb[t].add(s)
    strength[s] += l.weight ?? 1
    strength[t] += l.weight ?? 1
  }
  return { degree: nb.map((s) => s.size), strength }
}

/**
 * Order of the nodes along the line (indices into `nodes`): `group` keeps groups
 * together in first-appearance order, busiest first inside each; `degree` puts the
 * most connected first; `name` is alphabetical; `input` keeps the given order.
 * Ties fall back to strength, then name.
 */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function arcOrder(nodes: ArcNode[], links: ArcLink[], by: ArcOrder = 'group'): number[] {
  const idx = nodes.map((_, i) => i)
  if (by === 'input') return idx
  const { degree, strength } = arcDegrees(nodes, links)
  const name = (i: number) => nodes[i].label ?? nodes[i].id
  const busy = (a: number, b: number) => degree[b] - degree[a] || strength[b] - strength[a] || name(a).localeCompare(name(b))
  if (by === 'name') return idx.sort((a, b) => name(a).localeCompare(name(b)))
  if (by === 'degree') return idx.sort(busy)
  const gs = [...new Set(nodes.map((n) => n.group ?? ''))]
  return idx.sort((a, b) => gs.indexOf(nodes[a].group ?? '') - gs.indexOf(nodes[b].group ?? '') || busy(a, b))
}

/** Evenly spaced centres of `n` nodes across [x0, x1] (half a step from each end). */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function arcPositions(n: number, x0: number, x1: number) {
  const step = n > 0 ? (x1 - x0) / n : 0
  return Array.from({ length: n }, (_, i) => x0 + (i + 0.5) * step)
}

/**
 * A semicircle between two points on a horizontal line at `y`: radius half the
 * distance, centred between them, above (or below) the line. `flatten` (0–1] scales the
 * height so the longest arc fits its field; 1 is a true semicircle.
 */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function arcPath(xa: number, xb: number, y: number, side: 'above' | 'below' = 'above', flatten = 1) {
  const x0 = Math.min(xa, xb)
  const x1 = Math.max(xa, xb)
  const r = (x1 - x0) / 2
  const ry = r * clamp(flatten, 0, 1)
  const apex = side === 'above' ? y - ry : y + ry
  // In SVG (y down), sweep 1 runs clockwise: left → over the top → right.
  const d = r > 0 ? `M${x0},${y}A${r},${ry} 0 0 ${side === 'above' ? 1 : 0} ${x1},${y}` : `M${x0},${y}`
  return { d, cx: x0 + r, r, ry, apex }
}

/** One row per link: both ends, their groups, the kind and the weight. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function arcDiagramToRows(nodes: ArcNode[], links: ArcLink[]) {
  const by = new Map(nodes.map((n) => [n.id, n]))
  return links
    .filter((l) => by.has(l.source) && by.has(l.target))
    .map((l) => ({ source: l.source, sourceGroup: by.get(l.source)!.group ?? '', target: l.target, targetGroup: by.get(l.target)!.group ?? '', kind: l.kind ?? '', weight: l.weight ?? 1 }))
}

type Hover = { t: 'node'; p: number } | { t: 'link'; k: number }

/**
 * Arc diagram: nodes in a row on one line, every link a semicircle between its ends,
 * with a second link type (if given) mirrored below the line. Arc thickness follows
 * weight and node size follows degree. Ordering decides what you see: grouped,
 * clusters show up as nests of short arcs and the long arcs are the cross-group
 * dependencies; by degree, the hubs come first. Arcs are flattened together only
 * when the longest would not fit the height.
 *
 * Data: `nodes` ({ id, label?, group? }), `links` ({ source, target, weight?, kind? }),
 * optional `groups` for names and colours and `kinds` for the two link types.
 * Comfortable to ~60 nodes and a few hundred links.
 *
 * Interaction: hover or tap a node to isolate its arcs and neighbours, or an arc to read
 * the pair. Focus the chart and use ←/→ to step along the nodes, Home/End, Esc clears.
 */
export function ArcDiagram({
  nodes,
  links,
  groups,
  kinds,
  order = 'group',
  directed = true,
  height = 420,
  format: formatProp,
  unit = '',
  legend = true,
  locale,
  ariaLabel,
  className,
}: ArcDiagramProps) {
  const [ref, { width: W }] = useMeasure()
  const legendRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const [ring, setRing] = useState(false)
  const tf = techFormat(locale)
  const format = formatProp ?? tf.int
  const N = nodes.length
  const H = height

  const groupList = useMemo(() => {
    const ids = [...new Set(nodes.map((n) => n.group).filter((g): g is string => g != null))]
    return ids.map((id, i) => {
      const g = groups?.find((q) => q.id === id)
      return { id, label: g?.label ?? id, color: g?.color ?? CATEGORICAL[i % CATEGORICAL.length], count: nodes.filter((n) => n.group === id).length }
    })
  }, [nodes, groups])
  const colorOf = (g?: string) => (g == null ? 'var(--accent)' : (groupList.find((q) => q.id === g)?.color ?? 'var(--fg-3)'))

  const below = kinds && kinds.length > 1 ? kinds[1].id : null
  const g = useMemo(() => {
    const idx = new Map(nodes.map((n, i) => [n.id, i]))
    const E = links
      .map((l) => ({ s: idx.get(l.source)!, t: idx.get(l.target)!, w: l.weight ?? 1, down: below != null && l.kind === below, kind: l.kind }))
      .filter((e) => e.s != null && e.t != null && e.s !== e.t && Number.isFinite(e.w))
    const { degree, strength } = arcDegrees(nodes, links)
    const ord = arcOrder(nodes, links, order)
    const at = new Array<number>(N)
    ord.forEach((o, p) => (at[o] = p))
    const maxW = E.reduce((m, e) => Math.max(m, e.w), 1e-9)
    const maxDeg = degree.reduce((m, d) => Math.max(m, d), 1)
    return { E, degree, strength, ord, at, maxW, maxDeg }
  }, [nodes, links, order, below, N])

  /* Geometry */
  const padR = 14
  const longest = nodes.reduce((a, n) => Math.max(a, (n.label ?? n.id).length), 0)
  const step0 = N > 0 ? (W - padR * 2) / N : 0
  const fs = step0 < 16 ? 9.5 : 10.5
  const flat = longest * fs * 0.62 <= step0 - 6
  /* Rotated labels run down-left from their node: leave room on the left for the first ones. */
  const overhang = g.ord.reduce((m, o, p) => Math.max(m, Math.min(longest, (nodes[o].label ?? nodes[o].id).length) * fs * 0.62 * 0.72 - (p + 0.5) * step0), 0)
  const padX = flat ? padR : clamp(overhang + 8, padR, W * 0.15)
  const xs = arcPositions(N, padX, Math.max(padX, W - padR))
  const step = N > 0 ? (W - padX - padR) / N : 0
  const showLabels = step >= 9
  const labelBand = !showLabels ? 10 : flat ? 26 : clamp(longest * fs * 0.62 * 0.72 + 18, 36, 110)
  const padT = 12
  const padB = below ? 10 : 4
  const field = Math.max(20, H - padT - padB - labelBand)
  const upH = below ? field * 0.6 : field
  const downH = below ? field - upH : 0
  const base = padT + upH
  const base2 = base + labelBand
  const xOf = (i: number) => xs[g.at[i]] ?? 0
  const maxR = (down: boolean) => g.E.filter((e) => e.down === down).reduce((m, e) => Math.max(m, Math.abs(xOf(e.s) - xOf(e.t)) / 2), 1e-9)
  const kUp = Math.min(1, (upH - 6) / maxR(false))
  const kDown = below ? Math.min(1, (downH - 6) / maxR(true)) : 1
  const rad = (i: number) => Math.min(Math.max(2, step / 2 - 1), 2.5 + Math.sqrt(g.degree[i]) * 1.7)
  const sw = (w: number) => 0.8 + 4.4 * (w / g.maxW)

  /* Hover state */
  const hn = hover?.t === 'node' ? g.ord[hover.p] : null
  const hl = hover?.t === 'link' ? g.E[hover.k] : null
  const nbrs = useMemo(() => {
    const s = new Set<number>()
    if (hn != null) for (const e of g.E) if (e.s === hn || e.t === hn) s.add(e.s === hn ? e.t : e.s)
    return s
  }, [hn, g.E])
  const litNode = (i: number) => (hn != null ? i === hn || nbrs.has(i) : hl ? i === hl.s || i === hl.t : true)
  const litEdge = (e: (typeof g.E)[number], k: number) => (hn != null ? e.s === hn || e.t === hn : hl ? hover?.t === 'link' && hover.k === k : true)

  const name = (i: number) => nodes[i].label ?? nodes[i].id
  const kindLabel = (down: boolean) => (down ? (kinds?.[1]?.label ?? 'Below') : (kinds?.[0]?.label ?? 'Links'))
  const label = ariaLabel ?? `Arc diagram of ${N} nodes and ${g.E.length} links${below ? ` (${kindLabel(false)} above, ${kindLabel(true)} below)` : ''}, ordered by ${order}`

  /** Hover the node column under the pointer; `clear` drops a node readout outside the row (mouse moves, taps). */
  const pick = (px: number, py: number, clear: boolean) => {
    if (N === 0 || step <= 0) return
    const inRow = py >= base - 14 && py <= (below ? base2 + 14 : base + labelBand)
    if (!inRow) {
      if (clear && hover) setHover(null)
      return
    }
    const p = clamp(Math.floor((px - padX) / step), 0, N - 1)
    setRing(false)
    setHover({ t: 'node', p })
  }
  const local = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const el = e.currentTarget as HTMLElement
    const r = el.getBoundingClientRect()
    const s = r.width / (el.offsetWidth || r.width) || 1
    return [(e.clientX - r.left) / s, (e.clientY - r.top) / s] as const
  }

  /* Readout */
  const tip = (() => {
    if (hn != null) {
      const inc = g.E.filter((e) => e.s === hn || e.t === hn).sort((a, b) => b.w - a.w)
      return {
        x: xOf(hn),
        y: base + 8,
        body: (
          <>
            <TipTitle color={colorOf(nodes[hn].group)} sub={groupList.find((q) => q.id === nodes[hn].group)?.label}>
              <span className="font-mono">{name(hn)}</span>
            </TipTitle>
            <TipRow label="Degree" value={g.degree[hn]} strong />
            <TipRow label="Weighted" value={format(g.strength[hn]) + unit} />
            {inc.length > 0 && <TipRule />}
            {inc.slice(0, 5).map((e, k) => {
              const other = e.s === hn ? e.t : e.s
              return (
                <TipRow
                  key={k}
                  color={colorOf(nodes[other].group)}
                  label={
                    <span className="font-mono text-[11.5px]">
                      {directed ? (e.s === hn ? '→ ' : '← ') : ''}
                      {name(other)}
                      {below && <span className="text-fg-4"> · {e.down ? kindLabel(true) : kindLabel(false)}</span>}
                    </span>
                  }
                  value={format(e.w) + unit}
                />
              )
            })}
            {inc.length > 5 && <div className="mt-0.5 text-[11px] text-fg-3">+{inc.length - 5} more</div>}
          </>
        ),
      }
    }
    if (hl) {
      const a = arcPath(xOf(hl.s), xOf(hl.t), hl.down ? base2 : base, hl.down ? 'below' : 'above', hl.down ? kDown : kUp)
      return {
        x: a.cx,
        y: hl.down ? a.apex - 10 : a.apex,
        body: (
          <>
            <TipTitle color={colorOf(nodes[hl.s].group)} sub={kindLabel(hl.down)}>
              <span className="font-mono">
                {name(hl.s)} <span className="text-fg-3">{directed ? '→' : '↔'}</span> {name(hl.t)}
              </span>
            </TipTitle>
            <TipRow label="Weight" value={format(hl.w) + unit} strong />
            <TipRow label="Share of all" value={tf.pct(hl.w / Math.max(1e-9, g.E.filter((e) => e.down === hl.down).reduce((s, e) => s + e.w, 0)))} />
          </>
        ),
      }
    }
    return null
  })()

  const sentence =
    hn != null
      ? `${name(hn)}: degree ${g.degree[hn]}, linked to ${[...nbrs].map(name).slice(0, 6).join(', ') || 'nothing'}`
      : hl
        ? `${name(hl.s)} ${directed ? 'to' : 'and'} ${name(hl.t)}, ${format(hl.w)}${unit}`
        : ''

  /* Group runs, for the faint brackets under the labels. */
  const runs: { g: string; a: number; b: number }[] = []
  g.ord.forEach((o, p) => {
    const gg = nodes[o].group
    if (gg == null) return
    const last = runs[runs.length - 1]
    if (last && last.g === gg && last.b === p - 1) last.b = p
    else runs.push({ g: gg, a: p, b: p })
  })

  const edges = (down: boolean) =>
    g.E.map((e, k) => {
      if (e.down !== down) return null
      const a = arcPath(xOf(e.s), xOf(e.t), down ? base2 : base, down ? 'below' : 'above', down ? kDown : kUp)
      const lit = litEdge(e, k)
      const focus = hover != null && lit
      const c = colorOf(nodes[e.s].group)
      return (
        <g key={k}>
          <path
            d={a.d}
            fill="none"
            stroke={focus ? c : down ? mix(c, 85, 'var(--fg-3)') : c}
            strokeWidth={sw(e.w) + (focus ? 0.6 : 0)}
            strokeOpacity={hover ? (lit ? 0.9 : 0.06) : down ? 0.62 : 0.5}
            strokeDasharray={down ? '5 3' : undefined}
            strokeLinecap="round"
            style={{ transition: 'stroke-opacity .18s' }}
            pointerEvents="none"
          />
          <path
            d={a.d}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(7, sw(e.w) + 4)}
            onPointerEnter={(ev) => {
              if (ev.pointerType === 'mouse') setHover({ t: 'link', k })
            }}
            onPointerDown={(ev) => {
              ev.stopPropagation()
              setHover({ t: 'link', k })
            }}
            onPointerLeave={(ev) => {
              if (ev.pointerType === 'mouse') setHover(null)
            }}
          />
        </g>
      )
    })

  return (
    <div className={cn('relative flex min-w-0 flex-col', className)}>
      <div
        ref={ref}
        role="figure"
        aria-label={label}
        tabIndex={0}
        className={cn('relative w-full rounded-lg select-none', FOCUS_RING)}
        style={{ height: H, touchAction: 'pan-y' }}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch' && e.buttons === 0) return
          if ((e.target as Element).tagName === 'path') return
          const [px, py] = local(e)
          pick(px, py, e.pointerType === 'mouse')
        }}
        onPointerDown={(e) => {
          const [px, py] = local(e)
          pick(px, py, true)
        }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          const cur = hover?.t === 'node' ? hover.p : null
          const k = stepIndex(e.key, N, cur, { wrap: false })
          if (k === undefined) return
          e.preventDefault()
          setRing(k != null)
          setHover(k == null ? null : { t: 'node', p: k })
        }}
        onBlur={() => {
          setHover(null)
          setRing(false)
        }}
      >
        {W > 0 && (
          <svg width={W} height={H} className="block">
            {/* baselines */}
            <line x1={padX} x2={W - padR} y1={base + 0.5} y2={base + 0.5} stroke="var(--border-strong)" />
            {below && <line x1={padX} x2={W - padR} y1={base2 + 0.5} y2={base2 + 0.5} stroke="var(--border-strong)" />}
            {below && (
              <>
                <text x={padX} y={padT + 8} className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
                  {kindLabel(false)}
                </text>
                <text x={padX} y={H - padB - 2} className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
                  {kindLabel(true)}
                </text>
              </>
            )}

            {/* hovered column */}
            {hn != null && <rect x={xOf(hn) - step / 2} y={base - 10} width={step} height={(below ? base2 : base + labelBand) - base + 14} rx={4} fill="var(--fg)" opacity={0.05} pointerEvents="none" />}

            <g className="anim-fade">
              {edges(false)}
              {below && edges(true)}
            </g>

            {/* guides through the label band */}
            {below &&
              g.ord.map((o, p) => (
                <line key={`gd-${o}`} x1={xs[p]} x2={xs[p]} y1={base + rad(o) + 2} y2={base2} stroke="var(--border)" strokeDasharray="1 2.5" opacity={litNode(o) ? 1 : 0.3} pointerEvents="none" />
              ))}

            {/* nodes */}
            {g.ord.map((o, p) => {
              const c = colorOf(nodes[o].group)
              const lit = litNode(o)
              return (
                <g key={o} opacity={lit ? 1 : 0.25} style={{ transition: 'opacity .18s' }} pointerEvents="none">
                  <circle cx={xs[p]} cy={base} r={rad(o)} fill={c} stroke="var(--surface)" strokeWidth={1.5} />
                  {below && <circle cx={xs[p]} cy={base2} r={Math.max(1.5, rad(o) * 0.55)} fill={c} />}
                  {hn === o && <circle cx={xs[p]} cy={base} r={rad(o) + 3} fill="none" stroke="var(--fg)" strokeWidth={1.2} />}
                  {ring && hn === o && <circle cx={xs[p]} cy={base} r={rad(o) + 6} fill="none" stroke="var(--accent)" strokeWidth={2} data-focus-ring="" />}
                </g>
              )
            })}

            {/* labels */}
            {g.ord.map((o, p) => {
              const show = showLabels || hn === o
              if (!show) return null
              const strong = hn === o || (hl != null && (hl.s === o || hl.t === o))
              const near = hn != null && nbrs.has(o)
              const cls = cn('font-mono', strong ? 'fill-fg font-semibold' : near ? 'fill-fg font-medium' : 'fill-fg-2')
              const y0 = base + rad(o) + 6
              const txt = fitText(name(o), flat ? step - 4 : (labelBand - 14) / 0.72, fs * 0.62)
              return flat ? (
                <text key={`l-${o}`} x={xs[p]} y={y0 + fs} textAnchor="middle" className={cls} style={{ fontSize: fs }} opacity={litNode(o) ? 1 : 0.35} pointerEvents="none">
                  {txt}
                </text>
              ) : (
                <text
                  key={`l-${o}`}
                  transform={`translate(${xs[p] + fs * 0.3}, ${y0 + 2}) rotate(-45)`}
                  textAnchor="end"
                  className={cls}
                  style={{ fontSize: fs }}
                  opacity={litNode(o) ? 1 : 0.35}
                  pointerEvents="none"
                >
                  {txt}
                </text>
              )
            })}

            {/* group brackets above the line */}
            {runs.map((r) => (
              <rect
                key={`run-${r.g}-${r.a}`}
                x={xs[r.a] - step / 2 + 2}
                y={base + 3}
                width={Math.max(1, (r.b - r.a + 1) * step - 4)}
                height={2}
                rx={1}
                fill={colorOf(r.g)}
                opacity={0.55}
                pointerEvents="none"
              />
            ))}
          </svg>
        )}

        {tip && W > 0 && (
          <Tip x={tip.x} y={tip.y} width={W} height={H} w={240} h={200}>
            {tip.body}
          </Tip>
        )}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {groupList.map((q) => (
            <span key={q.id} className="inline-flex items-center gap-1.5 text-[11.5px] text-fg-2">
              <span className="size-2 rounded-full" style={{ background: q.color }} />
              {q.label}
              <span className="num text-fg-3">{q.count}</span>
            </span>
          ))}
          <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg-3">
            {below && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-[2px] w-3.5 rounded-full bg-fg-3" />
                  Above: {kindLabel(false)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 border-t-2 border-dashed border-fg-3" />
                  Below: {kindLabel(true)}
                </span>
              </>
            )}
            <span>Size = degree · width = {unit ? unit.trim() : 'weight'}</span>
          </span>
        </div>
      )}
      {legend && W > 0 && <ExportMirror target={legendRef} />}
      {sentence && (
        <div className="sr-only" aria-live="polite">
          {sentence}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'source', label: 'Source' },
          { key: 'target', label: 'Target', align: 'left' },
          ...(below ? [{ key: 'kind', label: 'Kind', align: 'left' as const }] : []),
          { key: 'weight', label: unit ? `Weight (${unit.trim()})` : 'Weight', format: (v) => format(Number(v)) },
        ]}
        rows={arcDiagramToRows(nodes, links)}
      />
    </div>
  )
}
