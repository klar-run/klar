import { useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { Readout } from './Readout'
import { markHover } from './interaction'
import { biNumbers, clamp, textW } from './util'

export type DecompRow = Record<string, string | number | null | undefined>

export interface DecompDimension {
  key: string
  label: string
}

/** One expansion: split by `dim`; `value` is the member picked in that split (then split again). */
export interface DecompStep {
  dim: string
  value?: string
  /** The dimension was picked by AI split (highest or lowest contributor). */
  ai?: 'high' | 'low'
}

export interface DecompNode {
  value: string
  total: number
  /** Fact rows in the node. */
  count: number
  /** Share of the parent node. */
  share: number
  shareOfTotal: number
}

export interface DecompLevel {
  dim: string
  ai?: 'high' | 'low'
  /** Member this level splits (null for the first split of the root). */
  parent: string | null
  parentTotal: number
  /** Sorted by total, largest first. */
  nodes: DecompNode[]
  selected: string | null
}

const val = (r: DecompRow, measure: string) => {
  const v = Number(r[measure])
  return Number.isFinite(v) ? v : 0
}

function groupBy(rows: DecompRow[], dim: string, measure: string, parentTotal: number, grand: number): DecompNode[] {
  const m = new Map<string, { total: number; count: number }>()
  for (const r of rows) {
    const k = String(r[dim] ?? '(blank)')
    const g = m.get(k) ?? { total: 0, count: 0 }
    g.total += val(r, measure)
    g.count++
    m.set(k, g)
  }
  return [...m.entries()]
    .map(([value, g]) => ({ value, total: g.total, count: g.count, share: parentTotal ? g.total / parentTotal : 0, shareOfTotal: grand ? g.total / grand : 0 }))
    .sort((a, b) => b.total - a.total || a.value.localeCompare(b.value))
}

/**
 * Decomposition of a measure along a path of dimensions: the grand total, then for each
 * step the members of its dimension within the rows the path has narrowed to so far
 * (sorted, with share of parent and of the grand total). A step whose `value` is not a
 * member (or is missing) ends the walk after that level.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function decompose(rows: DecompRow[], measure: string, path: DecompStep[]): { total: number; count: number; levels: DecompLevel[] } {
  const total = rows.reduce((s, r) => s + val(r, measure), 0)
  const levels: DecompLevel[] = []
  let cur = rows
  let parent: string | null = null
  let parentTotal = total
  for (const step of path) {
    const nodes = groupBy(cur, step.dim, measure, parentTotal, total)
    const hit = step.value != null ? nodes.find((n) => n.value === step.value) : undefined
    levels.push({ dim: step.dim, ai: step.ai, parent, parentTotal, nodes, selected: hit ? hit.value : null })
    if (!hit) break
    cur = cur.filter((r) => String(r[step.dim] ?? '(blank)') === hit.value)
    parent = hit.value
    parentTotal = hit.total
  }
  return { total, count: rows.length, levels }
}

/**
 * AI split (as in Power BI): of the dimensions not yet on the path, the one whose
 * largest member is largest (`high`) or whose smallest member is smallest (`low`),
 * within the rows the fully selected path narrows to. Null when none is left.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function aiSplit(rows: DecompRow[], measure: string, path: DecompStep[], dims: string[], mode: 'high' | 'low' = 'high'): string | null {
  let cur = rows
  for (const s of path) {
    if (s.value == null) break
    cur = cur.filter((r) => String(r[s.dim] ?? '(blank)') === s.value)
  }
  const used = new Set(path.map((s) => s.dim))
  let best: string | null = null
  let bestV = mode === 'high' ? -Infinity : Infinity
  for (const d of dims) {
    if (used.has(d)) continue
    const nodes = groupBy(cur, d, measure, 1, 1)
    if (!nodes.length) continue
    const v = mode === 'high' ? nodes[0].total : nodes[nodes.length - 1].total
    if (mode === 'high' ? v > bestV : v < bestV) {
      bestV = v
      best = d
    }
  }
  return best
}

/** Flat rows for CSV export: every member shown at every level of the path. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function decompositionTreeToRows(rows: DecompRow[], measure: string, path: DecompStep[]) {
  const d = decompose(rows, measure, path)
  return [
    { level: 0, dimension: 'Total', parent: '', member: 'Total', value: d.total, shareOfParent: 1, shareOfTotal: 1, selected: true },
    ...d.levels.flatMap((l, i) =>
      l.nodes.map((n) => ({
        level: i + 1,
        dimension: l.dim,
        parent: l.parent ?? 'Total',
        member: n.value,
        value: n.total,
        shareOfParent: n.share,
        shareOfTotal: n.shareOfTotal,
        selected: n.value === l.selected,
      })),
    ),
  ]
}

type Focus = { c: number; r: number }

const ROW = 46
const SPARK = 'M0,-5 C0.6,-1.2 1.2,-0.6 5,0 C1.2,0.6 0.6,1.2 0,5 C-0.6,1.2 -1.2,0.6 -5,0 C-1.2,-0.6 -0.6,-1.2 0,-5Z'

/**
 * Decomposition tree (as in Power BI): a KPI's total as the root, broken down one
 * dimension per column. Click (or Enter on) a member to expand it by the next
 * dimension; each column lists the members of the expanded parent as bars sorted by
 * value with their share, joined to the parent by curved connectors. Every column
 * header is a dimension picker (with "AI split" by highest or lowest contributor),
 * unless `fixedOrder`. A breadcrumb above shows the path and jumps back.
 *
 * Data: flat fact rows (`rows`), the `measure` key and the `dimensions` to split by.
 * `path` sets the initial expansion (uncontrolled); `onPathChange` reports changes.
 *
 * Keyboard: Tab to the tree, ↑/↓ move within a column, ←/→ between columns (to the
 * parent / the expanded child), Enter or Space expands or collapses, Esc clears.
 * Columns list up to as many members as fit; the rest are summed into "N more".
 */
export function DecompositionTree({
  rows,
  measure,
  measureLabel = 'Total',
  dimensions,
  path: pathIn = [],
  onPathChange,
  fixedOrder = false,
  expandBy = 'next',
  height = 520,
  format: formatIn,
  locale,
  className,
  ariaLabel,
}: {
  rows: DecompRow[]
  measure: string
  measureLabel?: string
  dimensions: DecompDimension[]
  /** Initial path, e.g. [{ dim: 'region', value: 'DACH' }, { dim: 'channel' }]. */
  path?: DecompStep[]
  onPathChange?: (path: DecompStep[]) => void
  /** Expand strictly in `dimensions` order; no pickers. */
  fixedOrder?: boolean
  /** Which dimension a click expands by: the next unused one, or the AI split. */
  expandBy?: 'next' | 'ai-high' | 'ai-low'
  height?: number
  format?: (v: number) => string
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [path, setPathState] = useState<DecompStep[]>(pathIn)
  const [hover, setHover] = useState<Focus | null>(null)
  const [focus, setFocus] = useState<Focus | null>(null)
  const nums = biNumbers(locale)
  const format = formatIn ?? nums.short
  const pct = (v: number) => `${nums.fixed(v * 100, v < 0.1 ? 1 : 0)}%`
  const dimLabel = (k: string) => dimensions.find((d) => d.key === k)?.label ?? k
  const label = ariaLabel ?? `Decomposition tree of ${measureLabel} by ${dimensions.map((d) => d.label).join(', ')}`

  const setPath = (p: DecompStep[]) => {
    setPathState(p)
    onPathChange?.(p)
  }
  const d = decompose(rows, measure, path)
  const levels = d.levels

  /** The dimension a newly selected member expands by. */
  const nextDim = (p: DecompStep[]): DecompStep | null => {
    const used = new Set(p.map((s) => s.dim))
    if (!fixedOrder && expandBy !== 'next') {
      const mode = expandBy === 'ai-high' ? 'high' : 'low'
      const k = aiSplit(rows, measure, p, dimensions.map((x) => x.key), mode)
      return k ? { dim: k, ai: mode } : null
    }
    const k = dimensions.find((x) => !used.has(x.key))?.key
    return k ? { dim: k } : null
  }

  /** Click on column c (0 = root), member `value`. */
  const activate = (c: number, value: string | null) => {
    if (c === 0) {
      if (path.length) setPath([])
      else {
        const n = nextDim([])
        if (n) setPath([n])
      }
      return
    }
    const L = c - 1
    const lvl = levels[L]
    if (!lvl || value == null) return
    if (lvl.selected === value) {
      // collapse below this member
      setPath([...path.slice(0, L), { ...path[L], value: undefined }])
      return
    }
    const head = [...path.slice(0, L), { ...path[L], value }]
    const keep = path[L + 1] && !fixedOrder && !path[L + 1].ai ? { dim: path[L + 1].dim } : null
    const n = keep ?? nextDim(head)
    setPath(n ? [...head, n] : head)
  }

  const changeDim = (L: number, choice: string) => {
    const head = path.slice(0, L)
    if (choice === '__ai-high' || choice === '__ai-low') {
      const mode = choice === '__ai-high' ? 'high' : 'low'
      const k = aiSplit(rows, measure, head, dimensions.map((x) => x.key), mode)
      if (k) setPath([...head, { dim: k, ai: mode }])
    } else setPath([...head, { dim: choice }])
  }

  /* ---------------- layout ---------------- */
  const crumbH = 30
  const headH = 40
  const top = crumbH + headH
  const bodyH = Math.max(ROW, height - top - 6)
  const maxN = Math.max(2, Math.floor(bodyH / ROW))
  const rootW = clamp(width * 0.15, 130, 170)
  const gap = clamp(width * 0.045, 30, 56)
  const cols = Math.max(1, levels.length)
  const slots = Math.max(cols, Math.min(dimensions.length, 3))
  const colW = clamp((width - rootW - gap * slots) / slots, 120, 250)
  const colX = (c: number) => (c === 0 ? 0 : rootW + gap + (c - 1) * (colW + gap))

  type Vis = { node: DecompNode | null; label: string; total: number; share: number; more?: number }
  const visible = (l: DecompLevel): Vis[] => {
    const nodes = l.nodes
    if (nodes.length <= maxN) return nodes.map((n) => ({ node: n, label: n.value, total: n.total, share: n.share }))
    const head = nodes.slice(0, maxN - 1)
    // keep the selected member visible even when it is small
    const sel = l.selected ? nodes.find((n) => n.value === l.selected) : null
    if (sel && !head.includes(sel)) head[head.length - 1] = sel
    const rest = nodes.filter((n) => !head.includes(n))
    const t = rest.reduce((s, n) => s + n.total, 0)
    return [
      ...head.map((n) => ({ node: n, label: n.value, total: n.total, share: n.share })),
      { node: null, label: `${rest.length} more`, total: t, share: l.parentTotal ? t / l.parentTotal : 0, more: rest.length },
    ]
  }
  const cols2 = levels.map(visible)

  // vertical placement: each column centred on its parent's row
  const rootY = top + bodyH / 2
  const ys: number[][] = []
  let parentY = rootY
  levels.forEach((l, i) => {
    const v = cols2[i]
    const h = v.length * ROW
    const y0 = clamp(parentY - h / 2, top, top + bodyH - h)
    ys.push(v.map((_, r) => y0 + r * ROW + ROW / 2))
    const si = v.findIndex((x) => x.node?.value === l.selected)
    parentY = si >= 0 ? ys[i][si] : parentY
  })
  const nodeY = (c: number, r: number) => (c === 0 ? rootY : ys[c - 1]?.[r] ?? rootY)
  const colCount = (c: number) => (c === 0 ? 1 : cols2[c - 1]?.length ?? 0)

  const active = hover ?? focus
  const info = (() => {
    if (!active) return null
    if (active.c === 0) return { title: measureLabel, dim: 'Total', total: d.total, share: 1, ofTotal: 1, count: d.count, rank: '', parent: '', more: undefined as number | undefined, expanded: path.length > 0 }
    const l = levels[active.c - 1]
    const v = cols2[active.c - 1]?.[active.r]
    if (!l || !v) return null
    return {
      title: v.label,
      dim: dimLabel(l.dim),
      total: v.total,
      share: v.share,
      ofTotal: d.total ? v.total / d.total : 0,
      count: v.node?.count ?? 0,
      rank: v.node ? `#${l.nodes.indexOf(v.node) + 1} of ${l.nodes.length}` : '',
      parent: l.parent ?? measureLabel,
      more: v.more,
      expanded: v.node != null && l.selected === v.node.value && levels.length > active.c,
    }
  })()

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as Element).tagName === 'SELECT') return
    const cur = focus ?? hover
    let next: Focus | null | undefined
    if (!cur) {
      if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(e.key)) next = { c: 0, r: 0 }
    } else if (e.key === 'ArrowDown') next = { c: cur.c, r: Math.min(colCount(cur.c) - 1, cur.r + 1) }
    else if (e.key === 'ArrowUp') next = { c: cur.c, r: Math.max(0, cur.r - 1) }
    else if (e.key === 'ArrowLeft' && cur.c > 0) {
      const pl = cur.c - 1 === 0 ? 0 : Math.max(0, cols2[cur.c - 2].findIndex((x) => x.node?.value === levels[cur.c - 2].selected))
      next = { c: cur.c - 1, r: pl }
    } else if (e.key === 'ArrowRight' && cur.c < levels.length) {
      const l = levels[cur.c]
      const sel = cols2[cur.c].findIndex((x) => x.node?.value === l.selected)
      next = { c: cur.c + 1, r: Math.max(0, sel) }
    } else if (e.key === 'Home') next = { c: cur.c, r: 0 }
    else if (e.key === 'End') next = { c: cur.c, r: colCount(cur.c) - 1 }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const v = cur.c === 0 ? null : cols2[cur.c - 1]?.[cur.r]
      if (cur.c === 0 || v?.node) activate(cur.c, v?.node?.value ?? null)
      setFocus(cur)
      setHover(null)
      return
    } else if (e.key === 'Escape') next = null
    if (next === undefined) return
    e.preventDefault()
    setHover(null)
    setFocus(next)
  }

  const fx = active ? colX(active.c) : 0
  const fw = active ? (active.c === 0 ? rootW : colW) : 0
  const fy = active ? nodeY(active.c, active.r) : 0

  // breadcrumb segments
  const crumbs: { text: string; sub?: string; to: number }[] = [{ text: measureLabel, sub: format(d.total), to: 0 }]
  levels.forEach((l, i) => {
    if (l.selected) crumbs.push({ text: `${dimLabel(l.dim)}: ${l.selected}`, sub: format(l.nodes.find((n) => n.value === l.selected)!.total), to: i + 1 })
    else crumbs.push({ text: `by ${dimLabel(l.dim)}`, to: -1 })
  })
  let cx = 0
  const crumbX = crumbs.map((c) => {
    const x = cx
    cx += textW(c.text, 12, 600) + (c.sub ? textW(c.sub, 12) + 8 : 0) + 30
    return x
  })

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={(e) => {
        if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
        setFocus(null)
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      className={cn('relative w-full select-none', className)}
      style={{ height, touchAction: 'pan-y' }}
    >
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          {/* breadcrumb */}
          <g>
            {crumbs.map((c, i) => {
              const last = i === crumbs.length - 1
              const click = c.to >= 0 && !last
              return (
                <g
                  key={i}
                  transform={`translate(${crumbX[i]} 14)`}
                  className={cn(click && 'cursor-pointer')}
                  onClick={click ? () => setPath(c.to === 0 ? (path[0] ? [{ dim: path[0].dim, ai: path[0].ai }] : []) : [...path.slice(0, c.to - 1), { ...path[c.to - 1] }, ...(path[c.to] ? [{ dim: path[c.to].dim, ai: path[c.to].ai }] : [])]) : undefined}
                >
                  <text className={cn('text-[12px] font-semibold', last ? 'fill-fg' : c.to < 0 ? 'fill-fg-3' : 'fill-fg-2')}>
                    {c.text}
                    {c.sub && <tspan className="num fill-fg-3 font-normal">{`  ${c.sub}`}</tspan>}
                  </text>
                  {!last && <path d={`M${crumbX[i + 1] - crumbX[i] - 17},-8l4,4l-4,4`} fill="none" stroke="var(--fg-4)" strokeWidth={1.25} transform="translate(0 0)" />}
                </g>
              )
            })}
          </g>
          <line x1={0} x2={width} y1={crumbH} y2={crumbH} stroke="var(--border)" />

          {/* column headers */}
          <text x={0} y={crumbH + 24} className="fill-fg-3 text-[10.5px] font-semibold tracking-[0.06em] uppercase">
            {measureLabel}
          </text>
          {levels.map((l, i) => {
            const x = colX(i + 1)
            const t = dimLabel(l.dim)
            const tw = textW(t, 10.5, 600) * 1.08 + t.length * 0.63
            return (
              <g key={`h${i}`}>
                {l.ai && <path d={SPARK} transform={`translate(${x + 5} ${crumbH + 20})`} fill="var(--accent)" />}
                <text x={x + (l.ai ? 14 : 0)} y={crumbH + 24} className="fill-fg-2 text-[10.5px] font-semibold tracking-[0.06em] uppercase">
                  {t}
                </text>
                {!fixedOrder && <path d={`M${x + (l.ai ? 14 : 0) + tw + 6},${crumbH + 18}l3.5,3.5l3.5,-3.5`} fill="none" stroke="var(--fg-3)" strokeWidth={1.4} />}
                {l.ai && (
                  <text x={x + 14} y={crumbH + 36} className="fill-fg-3 text-[10px]">
                    {`AI split · ${l.ai === 'high' ? 'highest' : 'lowest'} contributor`}
                  </text>
                )}
              </g>
            )
          })}

          {/* connectors */}
          {levels.map((l, i) => {
            const px = colX(i) + (i === 0 ? rootW : colW)
            const pr = i === 0 ? 0 : cols2[i - 1].findIndex((x) => x.node?.value === levels[i - 1].selected)
            const py = nodeY(i, pr) + 6
            const qx = colX(i + 1) - 4
            return cols2[i].map((v, r) => {
              const qy = nodeY(i + 1, r) + 6
              const sel = v.node != null && v.node.value === l.selected
              const m = (px + qx) / 2
              return (
                <path
                  key={`k${i}-${r}`}
                  d={`M${px + 4},${py}C${m},${py} ${m},${qy} ${qx},${qy}`}
                  fill="none"
                  stroke={sel ? 'var(--accent)' : 'color-mix(in oklab, var(--fg) 20%, transparent)'}
                  strokeWidth={sel ? 1.75 : 1}
                  className="anim-fade"
                />
              )
            })
          })}

          {/* root */}
          {(() => {
            const y = rootY
            const on = active?.c === 0
            return (
              <g {...markHover(setHover, { c: 0, r: 0 })} onClick={() => activate(0, null)} className="cursor-pointer">
                <rect x={-6} y={y - ROW / 2 - 8} width={rootW + 12} height={ROW + 16} rx={10} fill={on ? 'color-mix(in oklab, var(--accent) 9%, transparent)' : 'transparent'} />
                <text x={0} y={y - 27} className="fill-fg-2 text-[12px] font-medium">
                  {measureLabel}
                </text>
                <text x={0} y={y + 0} className="num fill-fg text-[19px] font-semibold tracking-tight" dy={-1}>
                  {format(d.total)}
                </text>
                <rect x={0} y={y + 4} width={rootW} height={6} rx={3} fill={path.length ? 'var(--accent)' : 'var(--fg-2)'} />
                <text x={0} y={y + 24} className="num fill-fg-3 text-[10.5px]">
                  {`${nums.int(d.count)} rows · ${path.length ? 'click to collapse' : 'click to split'}`}
                </text>
              </g>
            )
          })()}

          {/* levels */}
          {levels.map((l, i) => {
            const x = colX(i + 1)
            const vmax = Math.max(1e-9, ...cols2[i].filter((v) => v.node).map((v) => v.total))
            const barW = colW - 40
            return (
              <g key={`c${i}-${l.dim}-${l.parent}`} className="anim-fade">
                {cols2[i].map((v, r) => {
                  const y = nodeY(i + 1, r)
                  const sel = v.node != null && v.node.value === l.selected
                  const on = active?.c === i + 1 && active.r === r
                  const w = Math.max(2, (Math.max(0, v.total) / vmax) * barW)
                  const nameMax = colW - textW(format(v.total), 12, 600) - 10
                  let name = v.label
                  while (name.length > 2 && textW(name, 12, sel ? 600 : 400) > nameMax) name = name.slice(0, -2) + '…'
                  return (
                    <g
                      key={v.label}
                      {...(v.node ? markHover(setHover, { c: i + 1, r }) : {})}
                      onClick={v.node ? () => activate(i + 1, v.node!.value) : undefined}
                      className={cn(v.node && 'cursor-pointer')}
                    >
                      <rect x={x - 6} y={y - ROW / 2 + 2} width={colW + 12} height={ROW - 4} rx={8} fill={on ? 'color-mix(in oklab, var(--accent) 9%, transparent)' : sel ? 'color-mix(in oklab, var(--fg) 4.5%, transparent)' : 'transparent'} />
                      <text x={x} y={y - 2} className={cn('text-[12px]', v.more ? 'fill-fg-3 italic' : sel ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                        {name}
                      </text>
                      <text x={x + colW} y={y - 2} textAnchor="end" className={cn('num text-[12px]', sel ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}>
                        {format(v.total)}
                      </text>
                      <rect x={x} y={y + 4} width={barW} height={5} rx={2.5} fill="color-mix(in oklab, var(--fg) 7%, transparent)" />
                      <rect
                        x={x}
                        y={y + 4}
                        width={w}
                        height={5}
                        rx={2.5}
                        fill={sel ? 'var(--accent)' : v.more ? 'color-mix(in oklab, var(--fg) 18%, var(--surface))' : 'color-mix(in oklab, var(--fg) 42%, var(--surface))'}
                        className="anim-grow-x"
                        style={{ transformBox: 'fill-box', animationDelay: `${r * 30}ms` }}
                      />
                      <text x={x + colW} y={y + 10} textAnchor="end" className="num fill-fg-3 text-[10.5px]">
                        {pct(v.share)}
                      </text>
                    </g>
                  )
                })}
              </g>
            )
          })}

          {/* hint where the next split will appear */}
          {(() => {
            const last = levels[levels.length - 1]
            if (!last || last.selected) return null
            const used = new Set(path.map((p) => p.dim))
            const next = fixedOrder || expandBy === 'next' ? dimensions.find((x) => !used.has(x.key))?.label : 'AI split'
            const x = colX(levels.length + 1)
            if (!next || x + 120 > width) return null
            const y = top + bodyH / 2
            return (
              <g pointerEvents="none">
                <rect x={x} y={y - 22} width={Math.min(colW, 200)} height={44} rx={9} fill="none" stroke="var(--border-strong)" strokeDasharray="3 3" />
                <text x={x + 12} y={y - 3} className="fill-fg-3 text-[11.5px] font-medium">
                  {`Next: ${next}`}
                </text>
                <text x={x + 12} y={y + 12} className="fill-fg-4 text-[10.5px]">
                  Select a member to split it
                </text>
              </g>
            )
          })()}

          {/* focus ring */}
          {focus && active === focus && (
            <rect x={fx - 7} y={fy - ROW / 2 + (focus.c === 0 ? -9 : 1)} width={fw + 14} height={ROW + (focus.c === 0 ? 18 : -2)} rx={9} fill="none" stroke="var(--accent)" strokeWidth={2} pointerEvents="none" data-focus-ring="" />
          )}
        </svg>
      )}

      {/* dimension pickers: native selects laid over the SVG headers */}
      {!fixedOrder &&
        width > 0 &&
        levels.map((l, i) => {
          const used = new Set(path.slice(0, i).map((s) => s.dim))
          return (
            <select
              key={`s${i}`}
              aria-label={`Split level ${i + 1} by`}
              value={l.dim}
              onChange={(e) => changeDim(i, e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute cursor-pointer rounded-md opacity-0"
              style={{ left: colX(i + 1) - 4, top: crumbH + 8, width: Math.min(colW, 170), height: 24 }}
            >
              {dimensions
                .filter((x) => !used.has(x.key))
                .map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.label}
                  </option>
                ))}
              <option value="__ai-high">✦ AI split: highest contributor</option>
              <option value="__ai-low">✦ AI split: lowest contributor</option>
            </select>
          )
        })}

      {info && active && (
        <Readout
          x={fx + fw}
          y={fy}
          containerWidth={width}
          containerHeight={height}
          avoid={{ x0: fx - 6, x1: fx + fw + 6, y0: fy - ROW / 2, y1: fy + ROW / 2 }}
          align={active.c > 0 && active.c < levels.length ? 'left' : 'right'}
          eyebrow={info.dim}
          title={info.title}
          headline={format(info.total)}
          rows={
            active.c === 0
              ? [{ label: 'Fact rows', value: nums.int(info.count) }]
              : [
                  { label: `Share of ${info.parent}`, value: pct(info.share), color: 'var(--accent)' },
                  { label: `Share of ${measureLabel.toLowerCase()}`, value: pct(info.ofTotal) },
                  ...(info.rank ? [{ label: 'Rank', value: info.rank, muted: true }] : []),
                  ...(info.more ? [{ label: 'Members', value: String(info.more), muted: true }] : [{ label: 'Fact rows', value: nums.int(info.count), muted: true }]),
                ]
          }
          foot={info.more ? 'Smaller members, summed' : info.expanded ? 'Click or Enter to collapse' : active.c === 0 ? 'Click or Enter to split' : 'Click or Enter to expand'}
          width={214}
        />
      )}
      {focus && info && (
        <div className="sr-only" aria-live="polite">
          {`${info.dim} ${info.title}: ${format(info.total)}, ${pct(info.share)} of ${info.parent || 'total'}${info.expanded ? ', expanded' : ''}`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'member', label: 'Member' },
          { key: 'dimension', label: 'Dimension', format: (v) => (v === 'Total' ? 'Total' : dimLabel(String(v))) },
          { key: 'parent', label: 'Within' },
          { key: 'value', label: measureLabel, format: (v) => format(v as number) },
          { key: 'shareOfParent', label: 'Share of parent', format: (v) => pct(v as number) },
        ]}
        rows={decompositionTreeToRows(rows, measure, path)}
      />
    </div>
  )
}
