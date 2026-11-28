import { useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { polar } from '../radial'
import { ExportMirror, Tip, TipRow, TipTitle } from './ui'
import { CATEGORICAL, FOCUS_RING, mix, stepIndex, TAU, techFormat, usePointer } from './util'

export interface DendroNode {
  name: string
  children?: DendroNode[]
  /** Leaf measure (e.g. requests/s); internal nodes sum their leaves. */
  value?: number
  /** Colour for a top-level branch; inherited by its subtree. */
  color?: string
  /** One line of context shown in the tooltip, e.g. an owner. */
  note?: string
}

interface P {
  id: number
  name: string
  depth: number
  angle: number
  radius: number
  parent: number
  leaf: boolean
  value: number
  leaves: number
  branch: number
  note?: string
}

/** One row per leaf with its path from the root and value (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function radialDendrogramToRows(root: DendroNode) {
  const rows: { path: string; leaf: string; value: number; note: string }[] = []
  const walk = (n: DendroNode, trail: string[]) => {
    if (!n.children?.length) rows.push({ path: trail.join(' / '), leaf: n.name, value: n.value ?? 0, note: n.note ?? '' })
    else for (const c of n.children) walk(c, [...trail, n.name])
  }
  walk(root, [])
  return rows
}

/**
 * Radial cluster tree (dendrogram): leaves are spread evenly round the circle,
 * every internal node sits at the mean angle of its children and at a radius
 * set by its depth, so all leaves share the outer ring. Links are curved in
 * polar space; dashed rings mark each depth. Hover a node to trace its path to
 * the root. Optional radial bars show each leaf's value.
 *
 * Data: one `DendroNode` root with nested `children`; leaves carry `value`.
 *
 * Pointer, touch and keyboard: hover or tap a node to trace its path; focus the chart and use
 * ←/→ to step round the leaves, ↑ to climb to the parent, ↓ to go back down, Esc to clear.
 * Scale: comfortable to ~300 leaves (one rotated label each).
 */
export function RadialDendrogram({
  root,
  height = 560,
  levels,
  values = true,
  format: formatProp,
  unit = '',
  branchGap = 1,
  legend = true,
  locale,
  currency,
  ariaLabel,
  className,
}: {
  root: DendroNode
  height?: number
  /** Names for each depth ring, root first, e.g. ['Platform', 'Domain', 'Group', 'Service']. */
  levels?: string[]
  /** Draw a radial bar for each leaf's value. */
  values?: boolean
  format?: (v: number) => string
  unit?: string
  /** Empty leaf slots between top-level branches. */
  branchGap?: number
  legend?: boolean
  /** BCP 47 locale for the default value format and shares. */
  locale?: string
  /** ISO 4217 code: the default value format becomes compact currency. */
  currency?: string
  /** Accessible name; defaults to a description of the tree. */
  ariaLabel?: string
  className?: string
}) {
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const tf = techFormat(locale, currency)
  const format = formatProp ?? tf.value
  const legendRef = useRef<HTMLDivElement>(null)
  const [keyed, setKeyed] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const [hoverBranch, setHoverBranch] = useState<number | null>(null)

  const tree = useMemo(() => {
    const nodes: P[] = []
    const colors: string[] = []
    let maxDepth = 0
    let maxLabel = 0
    const walk = (n: DendroNode, depth: number, parent: number, branch: number): number => {
      const id = nodes.length
      nodes.push({ id, name: n.name, depth, angle: 0, radius: 0, parent, leaf: !n.children?.length, value: 0, leaves: 0, branch, note: n.note })
      maxDepth = Math.max(maxDepth, depth)
      if (!n.children?.length) {
        nodes[id].value = n.value ?? 0
        nodes[id].leaves = 1
        maxLabel = Math.max(maxLabel, n.name.length)
      } else {
        n.children.forEach((c, ci) => {
          const b = depth === 0 ? ci : branch
          if (depth === 0) colors[ci] = c.color ?? CATEGORICAL[ci % CATEGORICAL.length]
          const cid = walk(c, depth + 1, id, b)
          nodes[id].value += nodes[cid].value
          nodes[id].leaves += nodes[cid].leaves
        })
      }
      return id
    }
    walk(root, 0, -1, -1)
    const leaves = nodes.filter((n) => n.leaf)
    const branches = colors.length
    const topGap = levels ? Math.max(branchGap, 3) : branchGap
    const slots = leaves.length + (branches - 1) * branchGap + topGap
    const step = TAU / slots
    // The wrap-around gap is centred on 12 o'clock so ring labels can sit there.
    let a = -Math.PI / 2 + (step * topGap) / 2 + step / 2
    let prev = -2
    for (const l of leaves) {
      if (prev !== -2 && l.branch !== prev) a += step * branchGap
      l.angle = a
      a += step
      prev = l.branch
    }
    const kids = new Map<number, P[]>()
    for (const n of nodes) if (n.parent >= 0) (kids.get(n.parent) ?? kids.set(n.parent, []).get(n.parent)!).push(n)
    const angle = (n: P): number => {
      if (n.leaf) return n.angle
      const k = kids.get(n.id)!
      const as = k.map(angle)
      n.angle = (as[0] + as[as.length - 1]) / 2
      return n.angle
    }
    angle(nodes[0])
    const maxLeaf = Math.max(1, ...leaves.map((l) => l.value))
    return { nodes, colors, maxDepth, maxLabel, maxLeaf, kids, step }
  }, [root, branchGap, levels])

  const H = height
  const size = Math.min(W, H)
  const cx = W / 2
  const cy = H / 2
  const BAR = values ? 24 : 0
  const labelR = tree.maxLabel * 6.1 + 14 + BAR
  const R = Math.max(60, size / 2 - labelR)
  const rOf = (d: number) => Math.pow(d / tree.maxDepth, 0.8) * R

  const path = useMemo(() => {
    if (hover == null) return null
    const s = new Set<number>()
    let p = hover
    while (p >= 0) {
      s.add(p)
      p = tree.nodes[p].parent
    }
    return s
  }, [hover, tree])
  const sub = useMemo(() => {
    if (hover == null) return null
    const s = new Set<number>()
    const add = (id: number) => {
      s.add(id)
      for (const k of tree.kids.get(id) ?? []) add(k.id)
    }
    add(hover)
    return s
  }, [hover, tree])

  const col = (n: P) => (n.branch >= 0 ? tree.colors[n.branch] : 'var(--fg-3)')
  const link = (n: P) => {
    const p = tree.nodes[n.parent]
    const r0 = rOf(p.depth)
    const r1 = rOf(n.depth)
    const rm = (r0 + r1) / 2
    const [x0, y0] = polar(cx, cy, r0, p.angle)
    const [c1x, c1y] = polar(cx, cy, rm, p.angle)
    const [c2x, c2y] = polar(cx, cy, rm, n.angle)
    const [x1, y1] = polar(cx, cy, r1, n.angle)
    return `M${x0},${y0}C${c1x},${c1y} ${c2x},${c2y} ${x1},${y1}`
  }
  const state = (n: P) => {
    if (hover != null) return path!.has(n.id) ? 'hot' : sub!.has(n.id) ? 'sub' : 'dim'
    if (hoverBranch != null) return n.branch === hoverBranch || n.depth === 0 ? 'on' : 'dim'
    return 'on'
  }

  const hn = hover != null ? tree.nodes[hover] : null
  const crumbs = (() => {
    if (!hn) return []
    const out: string[] = []
    let p = hn.parent
    while (p > 0) {
      out.unshift(tree.nodes[p].name)
      p = tree.nodes[p].parent
    }
    return out
  })()

  const leaves = tree.nodes.filter((n) => n.leaf)
  const label = ariaLabel ?? `Radial dendrogram of ${leaves.length} leaves in ${tree.colors.length} branches`
  const goTo = (id: number | null) => {
    setKeyed(id != null)
    setHover(id)
    if (id != null) {
      const n = tree.nodes[id]
      const [x, y] = polar(cx, cy, rOf(n.depth), n.angle)
      setPos([x, y])
    }
  }

  return (
    <div className={cn('relative flex min-w-0 flex-col', className)} role="figure" aria-label={label}>
      <div
        ref={ref}
        tabIndex={0}
        aria-label={`${label}. Arrow keys move through the leaves; up goes to the parent.`}
        className={cn('relative w-full rounded-lg select-none', FOCUS_RING)}
        style={{ height: H, touchAction: 'pan-y' }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') setKeyed(false)
          onMove(e)
        }}
        onPointerDown={(e) => {
          setKeyed(false)
          onMove(e)
        }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          const cur = hover != null ? tree.nodes[hover] : null
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            return goTo(cur && cur.parent >= 0 ? cur.parent : 0)
          }
          if (e.key === 'ArrowDown' && cur && !cur.leaf) {
            e.preventDefault()
            return goTo(tree.kids.get(cur.id)?.[0]?.id ?? cur.id)
          }
          const li = cur ? (cur.leaf ? leaves.indexOf(cur) : leaves.findIndex((l) => sub?.has(l.id))) : null
          const k = stepIndex(e.key, leaves.length, li === -1 ? null : li, { next: ['ArrowRight', 'ArrowDown'], prev: ['ArrowLeft'] })
          if (k === undefined) return
          e.preventDefault()
          goTo(k == null ? null : leaves[k].id)
        }}
        onBlur={() => goTo(null)}
      >
        {W > 0 && (
          <svg width={W} height={H} className="absolute inset-0 overflow-visible">
            <rect width={W} height={H} fill="transparent" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(null)} onPointerDown={() => setHover(null)} />
            {/* depth rings */}
            {Array.from({ length: tree.maxDepth }, (_, i) => i + 1).map((d) => (
              <g key={d}>
                <circle cx={cx} cy={cy} r={rOf(d)} fill="none" stroke="var(--border-strong)" strokeDasharray={d === tree.maxDepth ? undefined : '2 4'} strokeOpacity={d === tree.maxDepth ? 0.6 : 1} />
                {levels?.[d] && d < tree.maxDepth && (
                  <text x={cx} y={cy - rOf(d) + 3.5} textAnchor="middle" paintOrder="stroke" stroke="var(--surface)" strokeWidth={4} className="fill-fg-3 text-[9.5px] font-medium tracking-[0.06em] uppercase">
                    {levels[d]}
                  </text>
                )}
              </g>
            ))}

            {/* links */}
            <g fill="none" className="anim-fade">
              {tree.nodes.map((n) => {
                if (n.parent < 0) return null
                const st = state(n)
                return (
                  <path
                    key={n.id}
                    d={link(n)}
                    stroke={st === 'hot' ? col(n) : mix(col(n), 60, 'var(--fg-4)')}
                    strokeWidth={st === 'hot' ? 2.4 : n.depth === 1 ? 1.8 : 1.1}
                    strokeOpacity={st === 'dim' ? 0.14 : st === 'hot' ? 1 : st === 'sub' ? 0.85 : 0.62}
                    style={{ transition: 'stroke-opacity .2s' }}
                  />
                )
              })}
            </g>

            {/* leaf value bars */}
            {values &&
              tree.nodes.map((n) => {
                if (!n.leaf) return null
                const len = 3 + (n.value / tree.maxLeaf) * (BAR - 8)
                const [x0, y0] = polar(cx, cy, R + 6, n.angle)
                const [x1, y1] = polar(cx, cy, R + 6 + len, n.angle)
                const st = state(n)
                return (
                  <line
                    key={'v' + n.id}
                    x1={x0}
                    y1={y0}
                    x2={x1}
                    y2={y1}
                    stroke={col(n)}
                    strokeWidth={Math.max(2, Math.min(5, tree.step * R * 0.45))}
                    strokeLinecap="round"
                    strokeOpacity={st === 'dim' ? 0.15 : st === 'hot' ? 1 : 0.7}
                  />
                )
              })}

            {/* nodes */}
            {tree.nodes.map((n) => {
              const [x, y] = polar(cx, cy, rOf(n.depth), n.angle)
              const st = state(n)
              const c = col(n)
              if (n.depth === 0)
                return (
                  <g key={n.id} onPointerEnter={() => setHover(n.id)} onPointerDown={() => setHover(n.id)}>
                    <circle cx={cx} cy={cy} r={6} fill="var(--fg)" stroke="var(--surface)" strokeWidth={2} />
                    <circle cx={cx} cy={cy} r={11} fill="none" stroke="var(--fg-4)" strokeDasharray="1.5 2.5" />
                  </g>
                )
              return (
                <g key={n.id} style={{ opacity: st === 'dim' ? 0.25 : 1, transition: 'opacity .2s' }} onPointerEnter={() => setHover(n.id)} onPointerDown={() => setHover(n.id)}>
                  {n.leaf ? (
                    <circle cx={x} cy={y} r={st === 'hot' ? 4 : 2.6} fill={c} stroke="var(--surface)" strokeWidth={1} />
                  ) : (
                    <circle cx={x} cy={y} r={n.depth === 1 ? 4.5 : 3.4} fill="var(--surface)" stroke={c} strokeWidth={st === 'hot' ? 2.2 : 1.6} />
                  )}
                  <circle cx={x} cy={y} r={9} fill="transparent" />
                  {keyed && hover === n.id && <circle cx={x} cy={y} r={8} fill="none" stroke="var(--accent)" strokeOpacity={0.8} strokeWidth={2} pointerEvents="none" />}
                </g>
              )
            })}

            {/* leaf labels */}
            {tree.nodes.map((n) => {
              if (!n.leaf) return null
              const deg = (n.angle * 180) / Math.PI
              const left = Math.cos(n.angle) < 0
              const r = R + 8 + BAR
              const [x, y] = polar(cx, cy, r, n.angle)
              const st = state(n)
              return (
                <text
                  key={'t' + n.id}
                  x={x}
                  y={y}
                  dy="0.32em"
                  transform={`rotate(${left ? deg + 180 : deg} ${x} ${y})`}
                  textAnchor={left ? 'end' : 'start'}
                  className={cn('font-mono text-[10.5px]', st === 'hot' ? 'fill-fg font-semibold' : 'fill-fg-2')}
                  style={{ opacity: st === 'dim' ? 0.3 : 1, transition: 'opacity .2s' }}
                  onPointerEnter={() => setHover(n.id)}
                  onPointerDown={() => setHover(n.id)}
                >
                  {n.name}
                </text>
              )
            })}

            {/* depth-1 labels sit just outside their node */}
            {tree.nodes.map((n) => {
              if (n.depth !== 1) return null
              const [x, y] = polar(cx, cy, rOf(1) + 9, n.angle)
              const c = Math.cos(n.angle)
              const st = state(n)
              return (
                <text
                  key={'d' + n.id}
                  x={x}
                  y={y + Math.sin(n.angle) * 6}
                  dy="0.35em"
                  textAnchor={c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle'}
                  paintOrder="stroke"
                  stroke="var(--surface)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  className="pointer-events-none fill-fg text-[11px] font-semibold"
                  style={{ opacity: st === 'dim' ? 0.3 : 1 }}
                >
                  {n.name}
                </text>
              )
            })}
          </svg>
        )}

        {hn && W > 0 && (
          <Tip x={pos[0]} y={pos[1]} width={W} height={H} w={220} h={140}>
            <TipTitle color={hn.depth > 0 ? col(hn) : undefined} sub={crumbs.length ? crumbs.join(' / ') : levels?.[hn.depth]}>
              <span className={hn.leaf ? 'font-mono' : undefined}>{hn.name}</span>
            </TipTitle>
            {levels?.[hn.depth] && crumbs.length > 0 && <TipRow label="Level" value={levels[hn.depth]} />}
            <TipRow label={hn.leaf ? 'Value' : 'Total'} value={format(hn.value) + unit} strong />
            {!hn.leaf && <TipRow label="Leaves" value={hn.leaves} />}
            {hn.depth > 0 && <TipRow label="Share of root" value={tf.pct(hn.value / (tree.nodes[0].value || 1), 1)} />}
            {hn.note && <div className="mt-1 text-[11.5px] text-fg-3">{hn.note}</div>}
          </Tip>
        )}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5" onPointerLeave={() => setHoverBranch(null)}>
          {tree.nodes
            .filter((n) => n.depth === 1)
            .map((n) => (
              <span
                key={n.id}
                onPointerEnter={() => setHoverBranch(n.branch)}
                className={cn('inline-flex cursor-default items-center gap-1.5 text-[11.5px] text-fg-2 transition-opacity', hoverBranch != null && hoverBranch !== n.branch && 'opacity-40')}
              >
                <span className="size-2 rounded-full" style={{ background: col(n) }} />
                {n.name}
                <span className="num text-fg-3">
                  {n.leaves} · {format(n.value)}
                  {unit}
                </span>
              </span>
            ))}
        </div>
      )}
      {legend && W > 0 && <ExportMirror target={legendRef} />}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'path', label: 'Path' },
          { key: 'leaf', label: 'Leaf' },
          { key: 'value', label: unit ? `Value (${unit.trim()})` : 'Value', format: (v) => format(v as number) + unit },
        ]}
        rows={radialDendrogramToRows(root)}
      />
    </div>
  )
}
