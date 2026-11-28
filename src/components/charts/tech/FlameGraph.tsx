import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronRight, RotateCcw, Search, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, Tip, TipRow, TipRule, TipTitle } from './ui'
import { fitText, FOCUS_RING, mix, niceStep, techFormat, usePointer } from './util'

export interface FlameNode {
  /** Function name, e.g. `orders.(*Repo).Find`. */
  name: string
  /** Package or module; frames are coloured by it. */
  module?: string
  /** Self samples: time spent in this frame itself, not in its callees. */
  self?: number
  children?: FlameNode[]
}

interface Frame {
  id: number
  name: string
  module: string
  self: number
  total: number
  depth: number
  /** Start and end in samples, from the left edge of the root. */
  x0: number
  x1: number
  parent: number
}

/* Warm palette ordered for contrast: modules are coloured by drawn area (summed frame
   width), so the most visible modules get hues far apart and neighbours in the order differ
   in hue or lightness (orange, red, amber, pink, magenta, olive, brick, peach, …). */
const WARM = [
  'var(--orange)',
  'var(--red)',
  'var(--amber)',
  'var(--pink)',
  mix('var(--violet)', 55, 'var(--pink)'),
  mix('var(--amber)', 55, 'var(--lime)'),
  mix('var(--red)', 55, 'var(--fg)'),
  mix('var(--orange)', 45, 'var(--surface)'),
  mix('var(--pink)', 50, 'var(--orange)'),
  mix('var(--pink)', 55, 'var(--surface)'),
  mix('var(--violet)', 80, 'var(--pink)'),
  mix('var(--red)', 50, 'var(--amber)'),
]

/** One row per frame with its call path, module, self and total samples (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function flameGraphToRows(root: FlameNode) {
  const { frames } = flatten(root, 'none')
  const pathOf = (id: number): string => (frames[id].parent >= 0 ? pathOf(frames[id].parent) + ' > ' : '') + frames[id].name
  return frames.map((f) => ({ path: pathOf(f.id), frame: f.name, module: f.module, depth: f.depth, self: f.self, total: f.total }))
}

function flatten(root: FlameNode, sort: 'total' | 'name' | 'none') {
  const frames: Frame[] = []
  const totalOf = new Map<FlameNode, number>()
  const tot = (n: FlameNode): number => {
    const t = (n.self ?? 0) + (n.children ?? []).reduce((a, c) => a + tot(c), 0)
    totalOf.set(n, t)
    return t
  }
  tot(root)
  let maxDepth = 0
  const walk = (n: FlameNode, depth: number, x0: number, parent: number) => {
    const id = frames.length
    const total = totalOf.get(n)!
    frames.push({ id, name: n.name, module: n.module ?? 'other', self: n.self ?? 0, total, depth, x0, x1: x0 + total, parent })
    maxDepth = Math.max(maxDepth, depth)
    let kids = n.children ?? []
    if (sort === 'total') kids = [...kids].sort((a, b) => totalOf.get(b)! - totalOf.get(a)!)
    else if (sort === 'name') kids = [...kids].sort((a, b) => a.name.localeCompare(b.name))
    let x = x0
    for (const c of kids) {
      walk(c, depth + 1, x, id)
      x += totalOf.get(c)!
    }
  }
  walk(root, 0, 0, -1)
  return { frames, maxDepth }
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3)

/**
 * Flame graph (icicle by default) of a sampled call tree. Each frame is a bar
 * whose width is its total samples; callees sit beneath (or above, in `flame`
 * orientation) their caller. Click a frame to zoom into it, use the breadcrumb
 * or Esc to zoom out, and type in the search box to highlight matching frames.
 *
 * Data: one root `FlameNode` with nested `children`; each node carries its
 * `self` samples and a `module` used for colour.
 *
 * Pointer, touch and keyboard: hover or tap a frame (tap also zooms); focus the graph and use
 * ←/→ for siblings, ↑/↓ for caller / callee, Enter to zoom, Esc to clear or zoom out.
 * Scale: comfortable to ~20k frames; frames narrower than 0.7 px are skipped when drawing.
 */
export function FlameGraph({
  root,
  rowHeight = 20,
  orientation = 'icicle',
  sort = 'total',
  colors,
  format: formatProp,
  ruler: rulerProp,
  toolbar = true,
  legend = true,
  defaultQuery = '',
  locale,
  ariaLabel,
  className,
}: {
  root: FlameNode
  rowHeight?: number
  /** `icicle` puts the root on top (most profilers); `flame` grows upward. */
  orientation?: 'icicle' | 'flame'
  /** Order of siblings. */
  sort?: 'total' | 'name' | 'none'
  /** Colour per module; unlisted modules take the warm palette in order of appearance. */
  colors?: Record<string, string>
  /** Formats a sample count in the tooltip. */
  format?: (samples: number) => string
  /** Formats the ruler ticks (sample offsets). */
  ruler?: (samples: number) => string
  toolbar?: boolean
  legend?: boolean
  defaultQuery?: string
  /** BCP 47 locale for sample counts and shares. */
  locale?: string
  /** Accessible name; defaults to a description of the profile. */
  ariaLabel?: string
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const tf = techFormat(locale)
  const format = formatProp ?? ((v: number) => `${tf.int(v)} samples`)
  const ruler = rulerProp ?? ((v: number) => tf.int(v))
  const legendRef = useRef<HTMLDivElement>(null)
  const [keyed, setKeyed] = useState(false)
  const { frames, maxDepth } = useMemo(() => flatten(root, sort), [root, sort])
  const rootTotal = frames[0]?.total || 1

  const modules = useMemo(() => {
    const self = new Map<string, number>()
    for (const f of frames) self.set(f.module, (self.get(f.module) ?? 0) + f.self)
    const order: string[] = []
    for (const f of frames) if (!order.includes(f.module)) order.push(f.module)
    // Rank by drawn area (ties keep order of appearance) so the most visible modules get the most distinct hues.
    const area = new Map<string, number>()
    for (const f of frames) area.set(f.module, (area.get(f.module) ?? 0) + f.total)
    const ranked = order.map((m, i) => ({ m, i })).sort((a, b) => (area.get(b.m) ?? 0) - (area.get(a.m) ?? 0) || a.i - b.i)
    const col = new Map<string, string>()
    let k = 0
    for (const { m } of ranked) col.set(m, colors?.[m] ?? WARM[k++ % WARM.length])
    const list = order.map((m) => ({ id: m, color: col.get(m)!, self: self.get(m) ?? 0 })).filter((m) => m.self > 0).sort((a, b) => b.self - a.self)
    return { col, list }
  }, [frames, colors])

  const [focus, setFocus] = useState(0)
  const [view, setView] = useState<[number, number]>([0, rootTotal])
  const viewRef = useRef(view)
  useEffect(() => {
    viewRef.current = view
  }, [view])
  const raf = useRef(0)
  const [hover, setHover] = useState<number | null>(null)
  const [query, setQuery] = useState(defaultQuery)
  const [hoverModule, setHoverModule] = useState<string | null>(null)

  // A new profile resets the zoom (state adjusted during render, not in an effect).
  const [seenTotal, setSeenTotal] = useState(rootTotal)
  if (seenTotal !== rootTotal) {
    setSeenTotal(rootTotal)
    setFocus(0)
    setView([0, rootTotal])
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const zoomTo = useCallback(
    (id: number) => {
      const f = frames[id]
      if (!f) return
      setFocus(id)
      cancelAnimationFrame(raf.current)
      const [a0, b0] = viewRef.current
      const t0 = performance.now()
      const step = (t: number) => {
        const k = ease(Math.min(1, (t - t0) / 420))
        setView([a0 + (f.x0 - a0) * k, b0 + (f.x1 - b0) * k])
        if (k < 1) raf.current = requestAnimationFrame(step)
      }
      raf.current = requestAnimationFrame(step)
    },
    [frames],
  )

  const q = query.trim().toLowerCase()
  const match = useMemo(() => {
    if (!q) return null
    const set = new Set<number>()
    for (const f of frames) if (f.name.toLowerCase().includes(q) || f.module.toLowerCase().includes(q)) set.add(f.id)
    // Samples covered by matches, without double counting nested matches.
    let covered = 0
    for (const id of set) {
      let p = frames[id].parent
      let nested = false
      while (p >= 0) {
        if (set.has(p)) {
          nested = true
          break
        }
        p = frames[p].parent
      }
      if (!nested) covered += frames[id].total
    }
    return { set, covered }
  }, [q, frames])

  const path = useMemo(() => {
    const out: Frame[] = []
    let p = focus
    while (p >= 0) {
      out.unshift(frames[p])
      p = frames[p].parent
    }
    return out
  }, [focus, frames])

  const RULER = 22
  const rows = maxDepth + 1
  const H = RULER + rows * rowHeight
  const [v0, v1] = view
  const span = v1 - v0 || 1
  const px = (x: number) => ((x - v0) / span) * W
  const yOf = (d: number) => (orientation === 'icicle' ? RULER + d * rowHeight : RULER + (maxDepth - d) * rowHeight)
  const focusFrame = frames[focus]

  const ticks = useMemo(() => {
    if (!W) return []
    const step = niceStep(span, Math.max(3, Math.floor(W / 130)))
    const out: number[] = []
    for (let t = Math.ceil(v0 / step) * step; t <= v1 + 1e-6; t += step) out.push(t)
    return out
  }, [v0, v1, span, W])

  const fillOf = (f: Frame) => {
    const base = modules.col.get(f.module)!
    const vary = 64 + ((f.name.length * 7 + f.depth * 3) % 5) * 6
    if (match) return match.set.has(f.id) ? mix('var(--accent)', 78, 'var(--surface)') : mix('var(--fg-4)', 22, 'var(--surface)')
    if (hoverModule && hoverModule !== f.module) return mix(base, 18, 'var(--surface)')
    return mix(base, vary, 'var(--surface)')
  }

  const hf = hover != null ? frames[hover] : null
  const parentOf = (f: Frame) => (f.parent >= 0 ? frames[f.parent] : null)

  const crumbs = path.length > 5 ? [path[0], null, ...path.slice(-3)] : path
  const tableRows = useMemo(() => flameGraphToRows(root).slice(0, 2000), [root])

  return (
    <div className={cn('relative flex min-w-0 flex-col', className)}>
      {toolbar && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <nav aria-label="Zoom path" className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden font-mono text-[11.5px]">
            {crumbs.map((f, i) =>
              f == null ? (
                <span key={'gap' + i} className="flex items-center gap-1 text-fg-4">
                  …<ChevronRight size={12} />
                </span>
              ) : (
                <span key={f.id} className="flex min-w-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => zoomTo(f.id)}
                    className={cn(
                      'max-w-[220px] truncate rounded-md px-1.5 py-0.5 transition-colors',
                      f.id === focus ? 'bg-surface-3 font-medium text-fg' : 'text-fg-3 hover:bg-surface-2 hover:text-fg-2',
                    )}
                  >
                    {f.name}
                  </button>
                  {i < crumbs.length - 1 && <ChevronRight size={12} className="shrink-0 text-fg-4" />}
                </span>
              ),
            )}
            {focus !== 0 && (
              <span className="num ml-1 shrink-0 rounded-md px-1.5 py-0.5 text-[11px] text-fg-3" style={{ background: mix('var(--accent)', 12) }}>
                {tf.pct(focusFrame.total / rootTotal, 1)} of profile
              </span>
            )}
          </nav>
          <div className="flex items-center gap-2">
            {match && (
              <span className="num text-[11.5px] whitespace-nowrap text-fg-3">
                <span className="font-semibold text-fg">{match.set.size}</span> frames ·{' '}
                <span className="font-semibold" style={{ color: mix('var(--accent)', 85, 'var(--fg)') }}>
                  {tf.pct(match.covered / rootTotal, 1)}
                </span>{' '}
                of samples
              </span>
            )}
            <label className="flex h-8 w-[210px] items-center gap-2 rounded-[10px] border border-border bg-surface-2 px-2.5 text-fg-3 transition-colors focus-within:border-border-strong focus-within:bg-surface">
              <Search size={13} className="shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search frames"
                aria-label="Search frames"
                className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-fg outline-none placeholder:font-sans placeholder:text-fg-3"
              />
              {query && (
                <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="text-fg-3 hover:text-fg">
                  <X size={13} />
                </button>
              )}
            </label>
            <button
              type="button"
              onClick={() => zoomTo(0)}
              disabled={focus === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-border bg-surface px-2.5 text-[12px] font-medium text-fg-2 shadow-btn transition-colors hover:bg-surface-2 disabled:opacity-40"
            >
              <RotateCcw size={12} /> Reset
            </button>
          </div>
        </div>
      )}

      <div
        ref={ref}
        role="figure"
        aria-label={ariaLabel ?? `Flame graph of ${tf.int(rootTotal)} samples, focused on ${focusFrame?.name}`}
        tabIndex={0}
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
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          const cur = hover != null ? frames[hover] : null
          const visible = (f: Frame) => f.x1 > v0 && f.x0 < v1 && px(Math.min(v1, f.x1)) - px(Math.max(v0, f.x0)) >= 0.7
          const show = (f: Frame | undefined) => {
            if (!f) return
            e.preventDefault()
            setKeyed(true)
            setHover(f.id)
            setPos([Math.max(0, px(Math.max(v0, f.x0))) + 8, yOf(f.depth) + rowHeight - 4])
          }
          if (e.key === 'Escape') {
            if (hover != null) {
              e.preventDefault()
              return setHover(null)
            }
            if (focusFrame && focusFrame.parent >= 0) zoomTo(focusFrame.parent)
            return
          }
          if (e.key === 'Enter' && cur) {
            e.preventDefault()
            return zoomTo(cur.id)
          }
          const down = orientation === 'icicle' ? 'ArrowDown' : 'ArrowUp'
          const up = orientation === 'icicle' ? 'ArrowUp' : 'ArrowDown'
          if (!cur && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return show(focusFrame)
          if (!cur) return
          if (e.key === up) return show(cur.parent >= 0 ? frames[cur.parent] : undefined)
          if (e.key === down) return show(frames.filter((f) => f.parent === cur.id && visible(f)).sort((a, b) => a.x0 - b.x0)[0])
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            const row = frames.filter((f) => f.depth === cur.depth && visible(f)).sort((a, b) => a.x0 - b.x0)
            const i = row.findIndex((f) => f.id === cur.id)
            return show(row[i + (e.key === 'ArrowRight' ? 1 : -1)])
          }
        }}
      >
        {W > 0 && (
          <svg width={W} height={H} className="absolute inset-0 overflow-hidden">
            <defs>
              <clipPath id={`${uid}-c`}>
                <rect x={0} y={0} width={W} height={H} />
              </clipPath>
              <pattern id={`${uid}-h`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={6} height={6} fill="var(--surface-2)" />
                <line x1={0} y1={0} x2={0} y2={6} stroke="var(--border-strong)" strokeWidth={2} />
              </pattern>
            </defs>

            {/* ruler */}
            <rect x={0} y={0} width={W} height={RULER - 4} rx={5} fill="var(--surface-2)" />
            {ticks.map((t) => {
              const x = px(t)
              return (
                <g key={t}>
                  <line x1={x} x2={x} y1={RULER - 9} y2={H} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : '1 3'} />
                  <text x={x + 4} y={12.5} className="num fill-fg-3 text-[10.5px]">
                    {ruler(t)}
                  </text>
                </g>
              )
            })}

            <g clipPath={`url(#${uid}-c)`}>
              {frames.map((f) => {
                if (f.x1 <= v0 || f.x0 >= v1) return null
                const a = Math.max(0, px(f.x0))
                const b = Math.min(W, px(f.x1))
                const w = b - a
                if (w < 0.7) return null
                const y = yOf(f.depth)
                const ancestor = f.depth < focusFrame.depth
                const on = hover === f.id
                const label = w > 30 ? fitText(f.name, w - 10, 6.55) : ''
                const matched = match?.set.has(f.id)
                return (
                  <g
                    key={f.id}
                    onPointerEnter={() => setHover(f.id)}
                    onClick={() => zoomTo(f.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={a + 0.5}
                      y={y + 0.5}
                      width={Math.max(0.5, w - 1)}
                      height={rowHeight - 1.5}
                      rx={Math.min(3.5, w / 3)}
                      fill={ancestor ? `url(#${uid}-h)` : fillOf(f)}
                      stroke={on ? (keyed ? 'var(--accent)' : 'var(--fg)') : matched ? 'var(--accent)' : 'none'}
                      strokeWidth={on ? (keyed ? 2 : 1.25) : 1}
                    />
                    {label && (
                      <text
                        x={a + 6}
                        y={y + rowHeight / 2 + 3.6}
                        className={cn('font-mono text-[11px]', ancestor ? 'fill-fg-3' : 'fill-fg')}
                        style={{ opacity: match && !matched ? 0.45 : 1 }}
                      >
                        {label}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          </svg>
        )}

        {hf && W > 0 && (
          <Tip x={pos[0]} y={pos[1]} width={W} height={H} w={260} h={190}>
            <TipTitle color={modules.col.get(hf.module)} sub={hf.module}>
              <span className="font-mono text-[12px]">{hf.name}</span>
            </TipTitle>
            <TipRow label="Total" value={<>{format(hf.total)} <span className="text-fg-3">· {tf.pct(hf.total / rootTotal, 2)}</span></>} strong />
            <TipRow label="Self" value={<>{format(hf.self)} <span className="text-fg-3">· {tf.pct(hf.self / rootTotal, 2)}</span></>} />
            {parentOf(hf) && <TipRow label="Of caller" value={tf.pct(hf.total / parentOf(hf)!.total, 1)} />}
            {focus !== 0 && <TipRow label="Of zoomed frame" value={tf.pct(hf.total / focusFrame.total, 1)} />}
            <TipRule />
            <div className="flex items-center justify-between gap-4 text-[11px] text-fg-3">
              <span className="num">Depth {hf.depth}</span>
              <span>{hf.id === focus ? 'Esc to zoom out' : keyed ? 'Enter to zoom' : 'Click to zoom'}</span>
            </div>
          </Tip>
        )}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5" onPointerLeave={() => setHoverModule(null)}>
          <span className="text-[11px] font-medium tracking-[0.04em] text-fg-3 uppercase">Self time by module</span>
          {modules.list.map((m) => (
            <span
              key={m.id}
              onPointerEnter={() => setHoverModule(m.id)}
              className={cn('inline-flex cursor-default items-center gap-1.5 font-mono text-[11px] text-fg-2 transition-opacity', hoverModule && hoverModule !== m.id && 'opacity-40')}
            >
              <span className="size-2 rounded-[2px]" style={{ background: mix(m.color, 80, 'var(--surface)') }} />
              {m.id}
              <span className="num font-sans text-fg-3">{tf.pct(m.self / rootTotal, 1)}</span>
            </span>
          ))}
        </div>
      )}
      {legend && W > 0 && <ExportMirror target={legendRef} />}

      <ChartDataTable
        caption={ariaLabel ?? `Flame graph of ${tf.int(rootTotal)} samples`}
        columns={[
          { key: 'path', label: 'Call path' },
          { key: 'module', label: 'Module' },
          { key: 'self', label: 'Self samples', format: (v) => tf.int(v as number) },
          { key: 'total', label: 'Total samples', format: (v) => tf.int(v as number) },
        ]}
        rows={tableRows}
      />
    </div>
  )
}
