import { useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, useChartNav } from './interaction'
import { biNumbers, textW, wrap2 } from './util'
import { innerRadius, insetPolygon, polygonCentroid, roundedPath, shapePolygon, voronoiMap, type Pt } from './voronoi-geom'

/* ------------------------------------------------------------------ */
/*  Hierarchy                                                         */
/* ------------------------------------------------------------------ */

export interface VoronoiDatum {
  name: string
  /** Leaf value (ignored on nodes with children, whose value is the sum). */
  value?: number
  children?: VoronoiDatum[]
}

export interface VoronoiNode {
  /** Index in the flat list (0 = root). */
  id: number
  name: string
  value: number
  depth: number
  parent: number
  children: number[]
  /** Index of the top-level branch (−1 for the root). */
  group: number
  /** Names from the root's child down to this node. */
  path: string[]
  /** The node's cell (convex), in layout pixels. */
  polygon: Pt[]
  /** Its centroid. */
  site: Pt
}

export type VoronoiShape = 'circle' | 'square' | 'hexagon'

function sumOf(d: VoronoiDatum): number {
  return d.children?.length ? d.children.reduce((s, c) => s + sumOf(c), 0) : Math.max(0, d.value ?? 0)
}

/**
 * Voronoi treemap layout: the root fills `clip` (a convex polygon), and every node's
 * children share its cell as a weighted Voronoi map whose cell areas are proportional to
 * their values (`voronoiMap`), recursively. Each level is inset by `padding` px inside its
 * parent. Returns a flat list, root first, children sorted by value. Zero leaves are dropped.
 */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function voronoiTreemap(root: VoronoiDatum, clip: Pt[], { padding = 0, seed = 11 }: { padding?: number; seed?: number } = {}): VoronoiNode[] {
  const out: VoronoiNode[] = []
  const build = (d: VoronoiDatum, depth: number, parent: number, group: number, path: string[]): number => {
    const id = out.length
    out.push({ id, name: d.name, value: 0, depth, parent, children: [], group, path, polygon: [], site: [0, 0] })
    const node = out[id]
    if (d.children?.length) {
      const kids = d.children
        .map((c) => ({ c, v: sumOf(c) }))
        .filter((k) => k.v > 0)
        .sort((p, q) => q.v - p.v)
      kids.forEach((k, i) => {
        const cid = build(k.c, depth + 1, id, depth === 0 ? i : group, [...path, k.c.name])
        node.children.push(cid)
        node.value += out[cid].value
      })
    } else node.value = Math.max(0, d.value ?? 0)
    return id
  }
  build(root, 0, -1, -1, [])
  out[0].polygon = clip
  out[0].site = polygonCentroid(clip)
  for (const nd of out) {
    if (!nd.children.length || nd.polygon.length < 3) continue
    const room = nd.depth === 0 ? nd.polygon : insetPolygon(nd.polygon, padding)
    if (room.length < 3) continue
    const kids = nd.children.map((c) => out[c])
    const m = voronoiMap(
      kids.map((k) => k.value),
      room,
      { seed: seed + nd.id * 31 },
    )
    kids.forEach((k, i) => {
      k.polygon = m.cells[i] ?? []
      k.site = k.polygon.length ? polygonCentroid(k.polygon) : m.sites[i]
    })
  }
  return out
}

/** Flat rows for CSV export: every node with its level, path, value and shares of parent and total. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function voronoiTreemapToRows(root: VoronoiDatum) {
  const rows: { path: string; name: string; level: number; value: number; shareOfParent: number; shareOfTotal: number }[] = []
  const total = sumOf(root)
  const walk = (d: VoronoiDatum, path: string[], parentValue: number, level: number) => {
    const v = sumOf(d)
    if (level > 0) rows.push({ path: path.join(' / '), name: d.name, level, value: v, shareOfParent: parentValue > 0 ? v / parentValue : 0, shareOfTotal: total > 0 ? v / total : 0 })
    for (const c of d.children ?? []) if (sumOf(c) > 0) walk(c, [...path, c.name], v, level + 1)
  }
  walk(root, [], total, 0)
  return rows
}

/** Subtree at a path of names below the root (the root itself for an empty path). */
function subtree(root: VoronoiDatum, path: string[]): VoronoiDatum {
  let d = root
  for (const name of path) d = d.children?.find((c) => c.name === name) ?? d
  return d
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

const PALETTE = ['var(--blue)', 'var(--teal)', 'var(--violet)', 'var(--amber)', 'var(--pink)', 'var(--sky)', 'var(--green)', 'var(--orange)']

/**
 * Voronoi treemap: a hierarchy as nested organic cells inside a circle, rounded square or
 * hexagon. Every cell's area is proportional to its value (a weighted Voronoi / power
 * diagram fitted by iteration, typically within 0.5% of the target areas), and each
 * branch is split again inside its parent's cell. Top-level branches set the hue; leaves
 * get lighter or deeper by size. Names and values sit in the cells that can hold them.
 *
 * Data: one `VoronoiDatum` root ({ name, value?, children? }); parents sum their leaves.
 *
 * Interaction: hover or tap a cell for its value and share of parent and total; click to
 * open its branch full size, click the breadcrumb or the background to go back. Tab to
 * the chart, then ←/→ step through the cells, Enter opens the keyed cell's branch,
 * Backspace goes up, Esc clears. Comfortable with up to ~12 cells per parent and ~120 leaves.
 */
export function VoronoiTreemap({
  data,
  shape = 'circle',
  height = 560,
  padding = 3,
  colors,
  format: formatIn,
  valueLabel = 'Value',
  labels = true,
  legend = true,
  locale,
  className,
  ariaLabel,
}: {
  data: VoronoiDatum
  /** Outline of the whole map (default circle). */
  shape?: VoronoiShape
  height?: number
  /** Gap between a branch's edge and its cells, px. */
  padding?: number
  /** Colours of the top-level branches, in order of size (default the theme palette). */
  colors?: string[]
  format?: (v: number) => string
  /** Name of the value, e.g. "Revenue". */
  valueLabel?: string
  labels?: boolean
  legend?: boolean
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const nums = biNumbers(locale)
  const format = formatIn ?? nums.short
  const pal = colors?.length ? colors : PALETTE
  const [focusPath, setFocusPath] = useState<string[]>([])
  const [hover, setHover] = useState<number | null>(null)

  // the top-level order (and so the colours) always comes from the whole tree
  const topNames = useMemo(
    () =>
      (data.children ?? [])
        .map((c) => ({ n: c.name, v: sumOf(c) }))
        .filter((c) => c.v > 0)
        .sort((a, b) => b.v - a.v)
        .map((c) => c.n),
    [data],
  )
  const total = sumOf(data)

  const legendH = legend ? 30 : 0
  const crumbH = 30
  const H = height - legendH
  const plotH = Math.max(60, H - crumbH)
  const boxW = Math.max(60, shape === 'square' ? Math.min(width, plotH * 1.6) : shape === 'hexagon' ? Math.min(width, plotH * 0.87) : Math.min(width, plotH))
  const boxH = plotH
  const ox = (width - boxW) / 2
  const oy = crumbH

  const view = useMemo(() => subtree(data, focusPath), [data, focusPath])
  const nodes = useMemo(
    () => (width > 0 ? voronoiTreemap(view, shapePolygon(shape, boxW - 4, boxH - 4).map(([x, y]) => [x + 2, y + 2] as Pt), { padding }) : []),
    [view, shape, boxW, boxH, padding, width],
  )
  const groupOf = (n: VoronoiNode) => {
    const top = focusPath.length ? focusPath[0] : n.path[0]
    return top == null ? -1 : topNames.indexOf(top)
  }
  const colorOf = (n: VoronoiNode) => (groupOf(n) < 0 ? 'var(--fg-3)' : pal[groupOf(n) % pal.length])
  const leaves = nodes.filter((n) => n.depth > 0 && !n.children.length && n.polygon.length)
  const firstLevel = nodes.filter((n) => n.depth === 1 && n.polygon.length)
  const label = ariaLabel ?? `Voronoi treemap of ${view.name}: ${leaves.length} cells, ${valueLabel.toLowerCase()} ${format(sumOf(view))}`

  // leaf shade by size rank within its parent, so neighbours differ
  const shade = useMemo(() => {
    const m = new Map<number, number>()
    for (const n of nodes) {
      if (!n.children.length) continue
      const k = n.children.length
      n.children.forEach((c, r) => m.set(c, k > 1 ? r / (k - 1) : 0))
    }
    return m
  }, [nodes])
  const leafFill = (n: VoronoiNode) => {
    const t = shade.get(n.id) ?? 0
    const pct = n.depth === 1 && !n.children.length ? 62 - t * 30 : 72 - t * 36
    return `color-mix(in oklab, ${colorOf(n)} ${Math.round(pct)}%, var(--surface))`
  }

  const nav = useChartNav({
    count: leaves.length,
    onMove: (p) => setHover(leaves[p.i]?.id ?? null),
    onClear: () => setHover(null),
    start: hover != null && leaves.some((l) => l.id === hover) ? { i: leaves.findIndex((l) => l.id === hover), j: 0 } : null,
  })
  const drillTo = (n: VoronoiNode | null) => {
    setHover(null)
    if (!n) return setFocusPath(focusPath.slice(0, -1))
    // open the first-level branch that holds n (relative to the current view)
    let b = n
    while (b.depth > 1) b = nodes[b.parent]
    if (!b.children.length) return
    setFocusPath([...focusPath, b.name])
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && hover != null) {
      e.preventDefault()
      drillTo(nodes[hover])
      return
    }
    if (e.key === 'Backspace' && focusPath.length) {
      e.preventDefault()
      drillTo(null)
      return
    }
    nav.root.onKeyDown(e)
  }

  const hn = hover != null ? nodes[hover] : null
  const branchOf = (n: VoronoiNode) => {
    let b = n
    while (b.depth > 1) b = nodes[b.parent]
    return b.id
  }
  const hb = hn ? branchOf(hn) : null

  const crumbs = [data.name, ...focusPath]
  let acc = 4
  const crumbX = crumbs.map((c, i) => {
    const x = acc
    const v = sumOf(subtree(data, focusPath.slice(0, i)))
    acc += textW(c, 12, 600) + textW(format(v), 12) + 34
    return x
  })

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      onKeyDown={onKeyDown}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {width > 0 && nodes.length > 0 && (
        <svg width={width} height={H} className="overflow-visible">
          {/* breadcrumb */}
          <g>
            {crumbs.map((c, i) => {
              const last = i === crumbs.length - 1
              const v = sumOf(subtree(data, focusPath.slice(0, i)))
              return (
                <g key={i} transform={`translate(${crumbX[i]} 18)`} className={cn(!last && 'cursor-pointer')} onClick={!last ? () => setFocusPath(focusPath.slice(0, i)) : undefined}>
                  <text className={cn('text-[12px] font-semibold', last ? 'fill-fg' : 'fill-fg-2')}>
                    {c}
                    <tspan className="num fill-fg-3 font-normal">{`  ${format(v)}`}</tspan>
                  </text>
                  {!last && <path d={`M${crumbX[i + 1] - crumbX[i] - 18},-8l4,4l-4,4`} fill="none" stroke="var(--fg-4)" strokeWidth={1.25} />}
                </g>
              )
            })}
            <text x={width - 6} y={18} textAnchor="end" className="fill-fg-3 text-[11px]">
              {focusPath.length ? 'Click outside to go back' : 'Click a cell to open its branch'}
            </text>
          </g>
          <rect x={0} y={crumbH} width={width} height={plotH} fill="transparent" onClick={() => focusPath.length && drillTo(null)} className={cn(focusPath.length > 0 && 'cursor-zoom-out')} />

          <g transform={`translate(${ox} ${oy})`} key={`${focusPath.join('/')}|${shape}`} className="anim-fade">
            {/* the outline */}
            <path d={roundedPath(nodes[0].polygon, shape === 'square' ? 0 : 8)} fill="color-mix(in oklab, var(--fg) 4%, var(--surface))" stroke="var(--border-strong)" />
            {/* branch grounds (visible as the padding around their cells) */}
            {nodes
              .filter((n) => n.depth > 0 && n.children.length && n.polygon.length)
              .map((n) => (
                <path key={n.id} d={roundedPath(n.polygon, 6)} fill={`color-mix(in oklab, ${colorOf(n)} ${n.depth === 1 ? 16 : 24}%, var(--surface))`} stroke="var(--surface)" strokeWidth={2} />
              ))}
            {/* leaves */}
            {leaves.map((n) => {
              const dim = hb != null && branchOf(n) !== hb
              const on = hover === n.id
              return (
                <path
                  key={n.id}
                  d={roundedPath(n.polygon, 4)}
                  fill={leafFill(n)}
                  stroke={on ? 'var(--fg)' : 'var(--surface)'}
                  strokeWidth={on ? 2 : 1.25}
                  opacity={dim ? 0.4 : 1}
                  style={{ transition: 'opacity .15s' }}
                  className={cn(n.depth > 1 || nodes[n.parent]?.children.length ? 'cursor-pointer' : undefined)}
                  onClick={(e) => {
                    e.stopPropagation()
                    drillTo(n)
                  }}
                  {...markHover(setHover, n.id)}
                />
              )
            })}
            {/* first-level outlines on top so branches read as wholes */}
            {firstLevel
              .filter((n) => n.children.length)
              .map((n) => (
                <path key={`o${n.id}`} d={roundedPath(n.polygon, 6)} fill="none" stroke="var(--surface)" strokeWidth={3.5} pointerEvents="none" />
              ))}
            {hn && <path d={roundedPath(hn.polygon, 4)} fill="none" stroke="var(--fg)" strokeWidth={2} pointerEvents="none" />}

            {/* labels where they fit */}
            {labels && (
              <g pointerEvents="none">
                {leaves.map((n) => {
                  const c = polygonCentroid(n.polygon)
                  const r = innerRadius(n.polygon, c)
                  const dim = hb != null && branchOf(n) !== hb
                  const share = n.value / (total || 1)
                  const fs = Math.max(10.5, Math.min(15, r / 3.4 + 4))
                  const room = r * 2.15
                  // the name on one line, else two, else a smaller size; the value below when there is room
                  let lines = [n.name]
                  let size = fs
                  if (textW(n.name, size, 500) > room) {
                    lines = wrap2(n.name, room, size)
                    if (lines.some((l) => l.endsWith('…')) && size > 10.5) {
                      size = 10.5
                      lines = textW(n.name, size, 500) <= room ? [n.name] : wrap2(n.name, room, size)
                    }
                  }
                  const fits = r >= 13 && !lines.some((l) => l.endsWith('…')) && lines.length * size * 1.15 < r * 1.9
                  const long = `${format(n.value)} · ${nums.fixed(share * 100, 1)}%`
                  const v = textW(long, size - 1.5) * 1.08 < r * 1.8 ? long : format(n.value)
                  const withValue = fits && (lines.length + 1) * size * 1.15 < r * 1.75 && textW(v, size - 1.5) * 1.08 < r * 1.9
                  if (!fits) {
                    if (r < 11 || textW(format(n.value), 10) > r * 2) return null
                    return (
                      <text key={n.id} x={c[0]} y={c[1] + 3.5} textAnchor="middle" className="num text-[10px]" fill="color-mix(in oklab, var(--fg) 70%, transparent)" opacity={dim ? 0.4 : 1}>
                        {format(n.value)}
                      </text>
                    )
                  }
                  const lh = size * 1.12
                  const block = lines.length * lh + (withValue ? lh : 0)
                  const top = c[1] - block / 2 + size * 0.8
                  return (
                    <g key={n.id} opacity={dim ? 0.4 : 1}>
                      {lines.map((l, k) => (
                        <text key={k} x={c[0]} y={top + k * lh} textAnchor="middle" className="fill-fg font-medium" style={{ fontSize: size }}>
                          {l}
                        </text>
                      ))}
                      {withValue && (
                        <text x={c[0]} y={top + lines.length * lh + 1} textAnchor="middle" className="num fill-fg-2" style={{ fontSize: size - 1.5 }}>
                          {v}
                        </text>
                      )}
                    </g>
                  )
                })}
              </g>
            )}
          </g>
        </svg>
      )}

      {hn && width > 0 && (
        <Readout
          x={ox + hn.site[0]}
          y={oy + hn.site[1]}
          containerWidth={width}
          containerHeight={H}
          avoid={(() => {
            const xs = hn.polygon.map((p) => p[0] + ox)
            const ys = hn.polygon.map((p) => p[1] + oy)
            const cx = ox + hn.site[0]
            const cy = oy + hn.site[1]
            return {
              x0: Math.max(cx - 70, Math.min(...xs)),
              x1: Math.min(cx + 70, Math.max(...xs)),
              y0: Math.max(cy - 60, Math.min(...ys)),
              y1: Math.min(cy + 60, Math.max(...ys)),
            }
          })()}
          eyebrow={[view.name, ...hn.path.slice(0, -1)].join(' › ')}
          title={hn.name}
          headline={format(hn.value)}
          rows={[
            ...(hn.parent > 0 ? [{ label: `Share of ${nodes[hn.parent].name}`, value: `${nums.fixed((hn.value / (nodes[hn.parent].value || 1)) * 100, 1)}%`, color: colorOf(hn) }] : []),
            { label: `Share of ${data.name}`, value: `${nums.fixed((hn.value / (total || 1)) * 100, 1)}%`, color: hn.parent > 0 ? undefined : colorOf(hn) },
            ...(hn.parent >= 0 && nodes[hn.parent].children.length > 1
              ? [{ label: `Rank in ${hn.parent > 0 ? nodes[hn.parent].name : view.name}`, value: `#${nodes[hn.parent].children.indexOf(hn.id) + 1} of ${nodes[hn.parent].children.length}`, muted: true }]
              : []),
          ]}
          foot={hn.depth > 1 || nodes[hn.parent]?.children.length ? (focusPath.length && hn.depth === 1 && !hn.children.length ? undefined : 'Click to open this branch') : undefined}
          width={236}
        />
      )}
      {nav.pos && hn && (
        <div className="sr-only" aria-live="polite">
          {`${hn.path.join(', ')}: ${valueLabel} ${format(hn.value)}, ${nums.fixed((hn.value / (total || 1)) * 100, 1)}% of total`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'path', label: 'Path' },
          { key: 'level', label: 'Level' },
          { key: 'value', label: valueLabel, format: (v) => format(v as number) },
          { key: 'shareOfParent', label: 'Share of parent', format: (v) => `${nums.fixed((v as number) * 100, 1)}%` },
          { key: 'shareOfTotal', label: 'Share of total', format: (v) => `${nums.fixed((v as number) * 100, 1)}%` },
        ]}
        rows={voronoiTreemapToRows(data)}
      />
      {legend && width > 0 && (
        <ExportLegend
          width={width}
          height={22}
          x={8}
          items={[...topNames.slice(0, 8).map((n, i) => ({ label: n, color: pal[i % pal.length] })), { label: `Area = ${valueLabel.toLowerCase()}`, color: 'var(--fg-3)', mark: 'ring' as const }]}
        />
      )}
      {legend && (
        <div className="absolute inset-x-0 bottom-0 flex h-[22px] items-center gap-x-4 overflow-hidden px-2 text-[11.5px] whitespace-nowrap text-fg-3">
          {topNames.slice(0, 8).map((n, i) => {
            const v = sumOf(data.children!.find((c) => c.name === n)!)
            const on = focusPath[0] === n
            return (
              <button
                key={n}
                type="button"
                className={cn('inline-flex items-center gap-1.5 hover:text-fg', on && 'font-medium text-fg')}
                onClick={() => {
                  setHover(null)
                  setFocusPath(on ? [] : [n])
                }}
              >
                <span className="size-2.5 rounded-[3px]" style={{ background: pal[i % pal.length] }} />
                {n}
                <span className="num text-fg-4">{`${nums.fixed((v / (total || 1)) * 100, 0)}%`}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
