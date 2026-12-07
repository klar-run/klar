import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, ringCircle, useChartNav } from './interaction'
import { biNumbers, textW } from './util'

/* ------------------------------------------------------------------ */
/*  Packing maths                                                     */
/* ------------------------------------------------------------------ */

export interface PackCircle {
  x: number
  y: number
  r: number
}

/** Deterministic Park–Miller shuffle (Welzl's expected-linear time needs a random order). */
function shuffle<T>(a: T[], seed = 1): T[] {
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const enclosesNot = (a: PackCircle, b: PackCircle) => {
  const dr = a.r - b.r
  const dx = b.x - a.x
  const dy = b.y - a.y
  return dr < 0 || dr * dr < dx * dx + dy * dy
}
const enclosesWeak = (a: PackCircle, b: PackCircle) => {
  const dr = a.r - b.r + Math.max(a.r, b.r, 1) * 1e-9
  const dx = b.x - a.x
  const dy = b.y - a.y
  return dr > 0 && dr * dr > dx * dx + dy * dy
}
const enclosesWeakAll = (a: PackCircle, B: PackCircle[]) => B.every((b) => enclosesWeak(a, b))

const basis1 = (a: PackCircle): PackCircle => ({ x: a.x, y: a.y, r: a.r })
function basis2(a: PackCircle, b: PackCircle): PackCircle {
  const x21 = b.x - a.x
  const y21 = b.y - a.y
  const r21 = b.r - a.r
  const l = Math.sqrt(x21 * x21 + y21 * y21)
  if (!(l > 0)) return a.r >= b.r ? basis1(a) : basis1(b)
  return { x: (a.x + b.x + (x21 / l) * r21) / 2, y: (a.y + b.y + (y21 / l) * r21) / 2, r: (l + a.r + b.r) / 2 }
}
/** Circle internally tangent to three circles (Apollonius, the enclosing solution). */
function basis3(a: PackCircle, b: PackCircle, c: PackCircle): PackCircle {
  const { x: x1, y: y1, r: r1 } = a
  const { x: x2, y: y2, r: r2 } = b
  const { x: x3, y: y3, r: r3 } = c
  const a2 = x1 - x2
  const a3 = x1 - x3
  const b2 = y1 - y2
  const b3 = y1 - y3
  const c2 = r2 - r1
  const c3 = r3 - r1
  const d1 = x1 * x1 + y1 * y1 - r1 * r1
  const d2 = d1 - x2 * x2 - y2 * y2 + r2 * r2
  const d3 = d1 - x3 * x3 - y3 * y3 + r3 * r3
  const ab = a3 * b2 - a2 * b3
  if (Math.abs(ab) < 1e-12) {
    // collinear centres: the pair furthest apart decides
    const cands = [basis2(a, b), basis2(a, c), basis2(b, c)]
    return cands.sort((p, q) => q.r - p.r)[0]
  }
  const xa = (b2 * d3 - b3 * d2) / (ab * 2) - x1
  const xb = (b3 * c2 - b2 * c3) / ab
  const ya = (a3 * d2 - a2 * d3) / (ab * 2) - y1
  const yb = (a2 * c3 - a3 * c2) / ab
  const A = xb * xb + yb * yb - 1
  const B = 2 * (r1 + xa * xb + ya * yb)
  const C = xa * xa + ya * ya - r1 * r1
  const r = -(Math.abs(A) > 1e-6 ? (B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A) : C / B)
  return { x: x1 + xa + xb * r, y: y1 + ya + yb * r, r }
}
const basis = (B: PackCircle[]) => (B.length === 1 ? basis1(B[0]) : B.length === 2 ? basis2(B[0], B[1]) : basis3(B[0], B[1], B[2]))

function extendBasis(B: PackCircle[], p: PackCircle): PackCircle[] {
  if (enclosesWeakAll(p, B)) return [p]
  for (const b of B) if (enclosesNot(p, b) && enclosesWeakAll(basis2(b, p), B)) return [b, p]
  for (let i = 0; i < B.length - 1; i++)
    for (let j = i + 1; j < B.length; j++)
      if (
        enclosesNot(basis2(B[i], B[j]), p) &&
        enclosesNot(basis2(B[i], p), B[j]) &&
        enclosesNot(basis2(B[j], p), B[i]) &&
        enclosesWeakAll(basis3(B[i], B[j], p), B)
      )
        return [B[i], B[j], p]
  // numerical corner case: fall back to the pair/point that is largest
  return [p]
}

/**
 * Smallest circle enclosing a set of circles (Welzl's move-to-front algorithm in its
 * iterative form, as in d3.packEnclose; deterministic shuffle). Returns null for none.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function encloseCircles(circles: PackCircle[]): PackCircle | null {
  const list = shuffle(circles.slice())
  let B: PackCircle[] = []
  let e: PackCircle | null = null
  let guard = 0
  for (let i = 0; i < list.length; ) {
    const p = list[i]
    if (e && enclosesWeak(e, p)) i++
    else {
      B = extendBasis(B, p)
      e = basis(B)
      i = 0
    }
    if (++guard > 1e6) break
  }
  return e
}

/** Place c tangent to a and b (counter-clockwise from a to b). */
function place(b: PackCircle, a: PackCircle, c: PackCircle) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const d2 = dx * dx + dy * dy
  if (d2) {
    let a2 = a.r + c.r
    a2 *= a2
    let b2 = b.r + c.r
    b2 *= b2
    if (a2 > b2) {
      const x = (d2 + b2 - a2) / (2 * d2)
      const y = Math.sqrt(Math.max(0, b2 / d2 - x * x))
      c.x = b.x - x * dx - y * dy
      c.y = b.y - x * dy + y * dx
    } else {
      const x = (d2 + a2 - b2) / (2 * d2)
      const y = Math.sqrt(Math.max(0, a2 / d2 - x * x))
      c.x = a.x + x * dx - y * dy
      c.y = a.y + x * dy + y * dx
    }
  } else {
    c.x = a.x + c.r
    c.y = a.y
  }
}

const intersects = (a: PackCircle, b: PackCircle) => {
  const dr = a.r + b.r - 1e-6
  const dx = b.x - a.x
  const dy = b.y - a.y
  return dr > 0 && dr * dr > dx * dx + dy * dy
}

interface ChainNode {
  c: PackCircle
  next: ChainNode
  prev: ChainNode
}

/** Distance² from the origin of the weighted midpoint of a front-chain pair. */
function score(n: ChainNode) {
  const a = n.c
  const b = n.next.c
  const ab = a.r + b.r || 1
  const dx = (a.x * b.r + b.x * a.r) / ab
  const dy = (a.y * b.r + b.y * a.r) / ab
  return dx * dx + dy * dy
}

/**
 * Packs circles (given `r`) side by side without overlap, in place, using the
 * front-chain algorithm of Wang et al. (2006) as in d3.packSiblings: each circle is
 * placed tangent to the pair of the front chain closest to the origin, and the chain
 * is cut back past any circle it would overlap. Circles are then translated so their
 * smallest enclosing circle is centred on the origin; its radius is returned.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function packSiblings(circles: PackCircle[]): number {
  const n = circles.length
  if (!n) return 0
  let a0 = circles[0]
  a0.x = 0
  a0.y = 0
  if (n === 1) return a0.r
  const b0 = circles[1]
  a0.x = -b0.r
  b0.x = a0.r
  b0.y = 0
  if (n === 2) {
    const e = encloseCircles([a0, b0])!
    for (const c of circles) {
      c.x -= e.x
      c.y -= e.y
    }
    return e.r
  }
  const c0 = circles[2]
  place(b0, a0, c0)

  const mk = (c: PackCircle) => ({ c }) as ChainNode
  let a = mk(a0)
  let b = mk(b0)
  let c = mk(c0)
  a.next = c.prev = b
  b.next = a.prev = c
  c.next = b.prev = a

  pack: for (let i = 3; i < n; ++i) {
    place(a.c, b.c, circles[i])
    c = mk(circles[i])
    // nearest intersecting circle on the front chain, by distance along the chain
    let j = b.next
    let k = a.prev
    let sj = b.c.r
    let sk = a.c.r
    do {
      if (sj <= sk) {
        if (intersects(j.c, c.c)) {
          b = j
          a.next = b
          b.prev = a
          --i
          continue pack
        }
        sj += j.c.r
        j = j.next
      } else {
        if (intersects(k.c, c.c)) {
          a = k
          a.next = b
          b.prev = a
          --i
          continue pack
        }
        sk += k.c.r
        k = k.prev
      }
    } while (j !== k.next)

    // insert c between a and b
    c.prev = a
    c.next = b
    a.next = b.prev = b = c

    // new closest pair to the centroid
    let aa = score(a)
    while ((c = c.next) !== b) {
      const ca = score(c)
      if (ca < aa) {
        a = c
        aa = ca
      }
    }
    b = a.next
  }

  const chain: PackCircle[] = [b.c]
  for (let x = b.next; x !== b; x = x.next) chain.push(x.c)
  const e = encloseCircles(chain)!
  for (const ci of circles) {
    ci.x -= e.x
    ci.y -= e.y
  }
  return e.r
}

/* ------------------------------------------------------------------ */
/*  Hierarchy                                                         */
/* ------------------------------------------------------------------ */

export interface PackDatum {
  name: string
  /** Leaf value (ignored on nodes with children, whose value is the sum). */
  value?: number
  children?: PackDatum[]
}

export interface PackNode {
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
  x: number
  y: number
  r: number
}

/**
 * Circle-packing layout: leaf area ∝ value, siblings packed with `packSiblings` and
 * each parent the smallest circle enclosing its children plus `padding`. Returns a flat
 * list (root first, children sorted by value) centred on (0, 0) with the root's
 * radius `size / 2`. Zero and negative leaves are dropped.
 */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function packHierarchy(root: PackDatum, { size = 1, padding = 0 }: { size?: number; padding?: number } = {}): PackNode[] {
  const out: PackNode[] = []
  const build = (d: PackDatum, depth: number, parent: number, group: number, path: string[]): number => {
    const id = out.length
    const node: PackNode = { id, name: d.name, value: 0, depth, parent, children: [], group, path, x: 0, y: 0, r: 0 }
    out.push(node)
    if (d.children?.length) {
      const kids = d.children
        .map((c) => ({ c, v: sumOf(c) }))
        .filter((k) => k.v > 0)
        .sort((p, q) => q.v - p.v)
      for (let i = 0; i < kids.length; i++) {
        const cid = build(kids[i].c, depth + 1, id, depth === 0 ? i : group, depth === 0 ? [kids[i].c.name] : [...path, kids[i].c.name])
        node.children.push(cid)
        node.value += out[cid].value
      }
    } else node.value = Math.max(0, d.value ?? 0)
    return id
  }
  build(root, 0, -1, -1, [])

  // pack bottom-up with a padding p (in layout units); returns the root radius
  const pack = (p: number) => {
    for (let i = out.length - 1; i >= 0; i--) {
      const nd = out[i]
      if (!nd.children.length) {
        nd.r = Math.sqrt(nd.value)
        continue
      }
      const kids = nd.children.map((c) => out[c])
      for (const k of kids) k.r += p
      const r = packSiblings(kids)
      for (const k of kids) k.r -= p
      nd.r = r + p
    }
    return out[0].r
  }
  // place children relative to the parent centre (top-down), then scale
  const position = (scale: number) => {
    const root0 = out[0]
    root0.x = 0
    root0.y = 0
    for (const nd of out) for (const c of nd.children) {
      const k = out[c]
      k.x = nd.x + k.x * scale
      k.y = nd.y + k.y * scale
    }
    for (const nd of out) nd.r *= scale
  }
  if (!(out[0].value > 0)) {
    out[0].r = size / 2
    return out
  }
  // Padding is in output px, but the scale depends on the padded pack: start from the
  // unpadded pack (as d3 does) and iterate to the fixed point so gaps are `padding` px.
  let r1 = pack(0)
  if (padding > 0)
    for (let it = 0; it < 12; it++) {
      const prev = r1
      r1 = pack((padding * prev) / (size / 2 || 1))
      if (Math.abs(r1 - prev) <= 1e-9 * r1) break
    }
  position(size / 2 / (r1 || 1))
  return out
}

function sumOf(d: PackDatum): number {
  return d.children?.length ? d.children.reduce((s, c) => s + sumOf(c), 0) : Math.max(0, d.value ?? 0)
}

/** Flat rows for CSV export: every node with its level, path, value and shares of parent and total. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function circlePackingToRows(root: PackDatum) {
  const nodes = packHierarchy(root)
  const total = nodes[0]?.value || 0
  return nodes.slice(1).map((n) => {
    const p = nodes[n.parent]
    return {
      path: n.path.join(' / '),
      name: n.name,
      level: n.depth,
      value: n.value,
      shareOfParent: p && p.value > 0 ? n.value / p.value : 0,
      shareOfTotal: total > 0 ? n.value / total : 0,
      children: n.children.length,
    }
  })
}

const PALETTE = ['var(--blue)', 'var(--teal)', 'var(--violet)', 'var(--pink)', 'var(--amber)', 'var(--sky)', 'var(--green)', 'var(--orange)']
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * Circle packing (zoomable): a hierarchy drawn as nested circles, each leaf's area
 * proportional to its value and every parent the smallest circle around its children.
 * Branches are coloured by their top-level group, deeper levels drawn stronger; names
 * and values appear where they fit. Click a circle to zoom into it (animated), click
 * the background or a breadcrumb to zoom back out.
 *
 * Data: one `PackDatum` root ({ name, value?, children? }); parents sum their leaves.
 *
 * Interaction: hover or tap a circle for its value and share of parent and total; click
 * to zoom. Tab to the chart, then ←/→ step through the circles inside the current view,
 * Enter zooms into the keyed circle, Backspace zooms out, Esc clears. Comfortable with
 * up to ~400 leaves over 2–4 levels.
 */
export function CirclePacking({
  data,
  height = 520,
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
  data: PackDatum
  height?: number
  /** Gap between sibling circles and their parent's edge, px. */
  padding?: number
  /** Colours of the top-level branches, in order of size (default the theme palette). */
  colors?: string[]
  format?: (v: number) => string
  /** Name of the value, e.g. "Spend". */
  valueLabel?: string
  /** Draw names inside circles where they fit (default true). */
  labels?: boolean
  legend?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const nums = biNumbers(locale)
  const format = formatIn ?? nums.short
  const pal = colors?.length ? colors : PALETTE
  const legendH = legend ? 30 : 0
  const crumbH = 30
  const H = height - legendH
  const plotH = Math.max(40, H - crumbH)
  const size = Math.max(40, Math.min(width - 8, plotH - 8))
  const nodes = useMemo(() => (width > 0 ? packHierarchy(data, { size, padding }) : []), [data, size, padding, width])
  const total = nodes[0]?.value ?? 0
  const label = ariaLabel ?? `Circle packing of ${data.name}: ${Math.max(0, nodes.length - 1)} nodes, ${valueLabel.toLowerCase()} ${format(total)}`

  const [focus, setFocus] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const [view, setView] = useState<PackCircle>({ x: 0, y: 0, r: size / 2 })
  const viewRef = useRef(view)
  const raf = useRef(0)
  useEffect(() => {
    viewRef.current = view
  }, [view])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  // new data or a new size resets the zoom (state adjusted during render)
  const [seen, setSeen] = useState({ nodes })
  if (seen.nodes !== nodes) {
    setSeen({ nodes })
    const f = nodes[focus] ? focus : 0
    if (f !== focus) setFocus(0)
    const t = nodes[f] ?? { x: 0, y: 0, r: size / 2 }
    setView({ x: t.x, y: t.y, r: t.r })
    setHover(null)
  }

  const zoomTo = (id: number) => {
    const t = nodes[id]
    if (!t) return
    setFocus(id)
    setHover(null)
    cancelAnimationFrame(raf.current)
    const v0 = viewRef.current
    let t0 = -1
    const step = (now: number) => {
      if (t0 < 0) t0 = now
      const k = ease(Math.min(1, (now - t0) / 650))
      setView({ x: v0.x + (t.x - v0.x) * k, y: v0.y + (t.y - v0.y) * k, r: v0.r + (t.r - v0.r) * k })
      if (k < 1) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }

  const fnode = nodes[focus] ?? nodes[0]
  const kids = fnode ? fnode.children : []
  const nav = useChartNav({
    count: kids.length,
    onMove: (p) => setHover(kids[p.i] ?? null),
    onClear: () => setHover(null),
    start: hover != null && kids.includes(hover) ? { i: kids.indexOf(hover), j: 0 } : null,
  })
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && hover != null && nodes[hover]?.children.length) {
      e.preventDefault()
      zoomTo(hover)
      return
    }
    if (e.key === 'Backspace' && fnode && fnode.parent >= 0) {
      e.preventDefault()
      zoomTo(fnode.parent)
      return
    }
    nav.root.onKeyDown(e)
  }

  const cx = width / 2
  // top-aligned under the breadcrumb when the plot is taller than wide
  const cy = crumbH + Math.min(plotH, width) / 2
  const k = (Math.min(width - 8, plotH - 8) / 2) / (view.r || 1)
  const SX = (x: number) => cx + (x - view.x) * k
  const SY = (y: number) => cy + (y - view.y) * k
  const colorOf = (n: PackNode) => (n.group < 0 ? 'var(--fg-3)' : pal[n.group % pal.length])
  const maxDepth = nodes.reduce((m, n) => Math.max(m, n.depth), 0)
  const fill = (n: PackNode) => {
    if (n.depth === 0) return 'color-mix(in oklab, var(--fg) 3%, var(--surface))'
    const t = maxDepth > 1 ? (n.depth - 1) / (maxDepth - 1) : 1
    const pct = n.children.length ? 10 + t * 18 : 46 + t * 20
    return `color-mix(in oklab, ${colorOf(n)} ${Math.round(pct)}%, var(--surface))`
  }
  const isAncestor = (a: number, b: number) => {
    for (let p = b; p >= 0; p = nodes[p].parent) if (p === a) return true
    return false
  }
  const hn = hover != null ? nodes[hover] : null
  const inBranch = (n: PackNode) => hn == null || isAncestor(hn.id, n.id) || isAncestor(n.id, hn.id)

  // breadcrumb: root → focus
  const crumbs: PackNode[] = []
  for (let p = focus; p >= 0 && nodes[p]; p = nodes[p].parent) crumbs.unshift(nodes[p])
  let acc = 4
  const crumbX = crumbs.map((c) => {
    const x = acc
    acc += textW(c.name, 12, 600) + textW(format(c.value), 12) + 34
    return x
  })

  const visible = nodes.filter((n) => SX(n.x) + n.r * k > -2 && SX(n.x) - n.r * k < width + 2 && n.r * k >= 0.6)
  const labelled = labels
    ? visible.filter((n) => n.depth > fnode?.depth && n.depth <= (fnode?.depth ?? 0) + 2 && (n.depth === (fnode?.depth ?? 0) + 1 || !n.children.length))
    : []

  const onBackground = () => {
    if (fnode && fnode.parent >= 0) zoomTo(fnode.parent)
  }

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
              return (
                <g key={c.id} transform={`translate(${crumbX[i]} 18)`} className={cn(!last && 'cursor-pointer')} onClick={!last ? () => zoomTo(c.id) : undefined}>
                  <text className={cn('text-[12px] font-semibold', last ? 'fill-fg' : 'fill-fg-2')}>
                    {c.name}
                    <tspan className="num fill-fg-3 font-normal">{`  ${format(c.value)}`}</tspan>
                  </text>
                  {!last && <path d={`M${crumbX[i + 1] - crumbX[i] - 18},-8l4,4l-4,4`} fill="none" stroke="var(--fg-4)" strokeWidth={1.25} />}
                </g>
              )
            })}
            {focus !== 0 && (
              <text x={width - 6} y={18} textAnchor="end" className="fill-fg-3 text-[11px]">
                Click outside to zoom out
              </text>
            )}
          </g>
          <rect x={0} y={crumbH} width={width} height={plotH} fill="transparent" onClick={onBackground} className={cn(focus !== 0 && 'cursor-zoom-out')} />

          <g className="anim-fade">
            {visible.map((n) => {
              const on = hover === n.id
              const r = n.r * k
              const zoomable = n.children.length > 0 && n.id !== focus
              const dim = hn != null && !inBranch(n)
              return (
                <circle
                  key={n.id}
                  cx={SX(n.x)}
                  cy={SY(n.y)}
                  r={Math.max(0, r)}
                  fill={fill(n)}
                  stroke={on ? 'var(--fg)' : n.depth === 0 ? 'var(--border-strong)' : `color-mix(in oklab, ${colorOf(n)} ${n.children.length ? 45 : 70}%, var(--surface))`}
                  strokeWidth={on ? 1.75 : n.children.length ? 1 : 0.75}
                  opacity={dim ? 0.35 : 1}
                  style={{ transition: 'opacity .15s' }}
                  className={cn(zoomable ? 'cursor-zoom-in' : n.id === focus && focus !== 0 ? 'cursor-zoom-out' : undefined)}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (zoomable) zoomTo(n.id)
                    else if (n.id === focus) onBackground()
                    else if (!n.children.length && n.parent >= 0 && n.parent !== focus) zoomTo(n.parent)
                  }}
                  {...(n.depth > 0 ? markHover(setHover, n.id) : {})}
                />
              )
            })}
          </g>

          {/* labels where they fit */}
          <g pointerEvents="none">
            {labelled.map((n) => {
              const r = n.r * k
              const x = SX(n.x)
              const y = SY(n.y)
              const dim = hn != null && !inBranch(n)
              const fs = n.children.length ? 12 : Math.max(10, Math.min(13, r / 3.2))
              const v = format(n.value)
              if (n.children.length) {
                // parent with children: name on a pill near the top edge
                const t = n.name
                const tw = textW(t, fs, 600) + 12
                if (r < 34 || tw > r * 1.7) return null
                return (
                  <g key={n.id} opacity={dim ? 0.35 : 1}>
                    <rect x={x - tw / 2} y={y - r + 6} width={tw} height={18} rx={9} fill="var(--surface)" fillOpacity={0.88} />
                    <text x={x} y={y - r + 18.5} textAnchor="middle" className="text-[12px] font-semibold" fill={`color-mix(in oklab, ${colorOf(n)} 55%, var(--fg))`}>
                      {t}
                    </text>
                  </g>
                )
              }
              const nameW = textW(n.name, fs, 500)
              if (r < 13 || nameW > r * 1.8) return null
              const two = r > 24 && textW(v, fs - 1) < r * 1.7
              return (
                <g key={n.id} opacity={dim ? 0.35 : 1}>
                  <text x={x} y={two ? y - 1 : y + fs * 0.35} textAnchor="middle" className="fill-fg font-medium" style={{ fontSize: fs }}>
                    {n.name}
                  </text>
                  {two && (
                    <text x={x} y={y + fs} textAnchor="middle" className="num fill-fg-2" style={{ fontSize: fs - 1 }}>
                      {v}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
          {nav.pos && hn && <circle {...ringCircle(SX(hn.x), SY(hn.y), hn.r * k)} />}
        </svg>
      )}

      {hn && width > 0 && (
        <Readout
          x={SX(hn.x)}
          y={SY(hn.y)}
          containerWidth={width}
          containerHeight={H}
          avoid={{
            x0: Math.max(0, SX(hn.x) - Math.min(hn.r * k, 60)),
            x1: Math.min(width, SX(hn.x) + Math.min(hn.r * k, 60)),
            y0: SY(hn.y) - Math.min(hn.r * k, 60),
            y1: SY(hn.y) + Math.min(hn.r * k, 60),
          }}
          eyebrow={hn.path.length > 1 ? hn.path.slice(0, -1).join(' › ') : data.name}
          title={hn.name}
          headline={format(hn.value)}
          rows={[
            ...(hn.parent > 0 ? [{ label: `Share of ${nodes[hn.parent].name}`, value: `${nums.fixed((hn.value / (nodes[hn.parent].value || 1)) * 100, 1)}%`, color: colorOf(hn) }] : []),
            { label: `Share of ${data.name}`, value: `${nums.fixed((hn.value / (total || 1)) * 100, 1)}%`, color: hn.parent > 0 ? undefined : colorOf(hn) },
            ...(hn.children.length ? [{ label: 'Items inside', value: nums.int(hn.children.length), muted: true }] : []),
          ]}
          foot={hn.children.length && hn.id !== focus ? 'Click to zoom in' : undefined}
          width={232}
        />
      )}
      {nav.pos && hn && (
        <div className="sr-only" aria-live="polite">
          {`${hn.path.join(', ')}: ${valueLabel} ${format(hn.value)}, ${nums.fixed((hn.value / (total || 1)) * 100, 1)}% of total${hn.children.length ? `, ${hn.children.length} items inside, press Enter to zoom in` : ''}`}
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
        rows={circlePackingToRows(data)}
      />
      {legend && width > 0 && nodes.length > 0 && (
        <ExportLegend
          width={width}
          height={22}
          x={8}
          items={[...nodes[0].children.slice(0, 8).map((c) => ({ label: nodes[c].name, color: colorOf(nodes[c]) })), { label: `Area = ${valueLabel.toLowerCase()}`, color: 'var(--fg-3)', mark: 'ring' as const }]}
        />
      )}
      {legend && nodes.length > 0 && (
        <div className="absolute inset-x-0 bottom-0 flex h-[22px] items-center gap-x-4 overflow-hidden px-2 text-[11.5px] whitespace-nowrap text-fg-3">
          {nodes[0].children.slice(0, 8).map((c) => (
            <button
              key={c}
              type="button"
              className={cn('inline-flex items-center gap-1.5 hover:text-fg', focus === c && 'text-fg')}
              onClick={() => zoomTo(focus === c ? 0 : c)}
              onPointerEnter={() => setHover(c)}
              onPointerLeave={() => setHover(null)}
            >
              <span className="size-2.5 rounded-full" style={{ background: colorOf(nodes[c]) }} />
              {nodes[c].name}
            </button>
          ))}
          {width >= 640 && (
            <span className="ml-auto inline-flex items-center gap-1.5">
              <svg width={22} height={12} aria-hidden>
                <circle cx={4} cy={8} r={3} fill="none" stroke="var(--fg-3)" />
                <circle cx={15} cy={6} r={5.5} fill="none" stroke="var(--fg-3)" />
              </svg>
              {`Area = ${valueLabel.toLowerCase()}`}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
