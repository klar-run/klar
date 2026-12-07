import { useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { FOCUS_RING, SciTip, sciFormat, usePlotPointer } from './parts'
import { clamp, ticks as niceTicks } from './util'

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

export interface UpSetSet {
  name: string
  /** Element ids in the set; duplicates are counted once. */
  members: string[]
}

export interface UpSetIntersection {
  /** Indices of the sets the elements are in (into the input `sets`), ascending. */
  sets: number[]
  /** Number of sets, i.e. `sets.length`. */
  degree: number
  /** Elements in exactly these sets and no other. */
  size: number
  elements: string[]
}

export interface UpSetResult {
  /** Input sets with their sizes (distinct members). */
  sets: { name: string; size: number; index: number }[]
  /** Exclusive intersections after sorting, the size filter and top-N. */
  intersections: UpSetIntersection[]
  /** Distinct elements in any set. */
  total: number
  /** Intersections dropped by `minSize` / `top`, and the elements in them. */
  hidden: { intersections: number; elements: number }
}

/** Turns a membership map (element → names of the sets it belongs to) into sets, in order of first appearance. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function membershipToSets(membership: Record<string, string[]>): UpSetSet[] {
  const out = new Map<string, string[]>()
  for (const [el, names] of Object.entries(membership))
    for (const n of names) {
      const s = out.get(n)
      if (s) s.push(el)
      else out.set(n, [el])
    }
  return [...out].map(([name, members]) => ({ name, members }))
}

/**
 * Exclusive set intersections, as in UpSet (Lex et al. 2014) and UpSetR: every element is counted once,
 * in the exact combination of sets that contain it (so the bars sum to the number of distinct elements).
 * `sortBy: 'size'` orders by size (ties: lower degree first, then set order); `'degree'` by degree, then
 * size. `minSize` drops small intersections, `top` keeps the first N after sorting.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function upsetIntersections(sets: UpSetSet[], opts: { sortBy?: 'size' | 'degree'; minSize?: number; top?: number } = {}): UpSetResult {
  const { sortBy = 'size', minSize = 1, top = Infinity } = opts
  const where = new Map<string, number[]>()
  const sized = sets.map((s, i) => {
    const uniq = new Set(s.members)
    for (const el of uniq) {
      const l = where.get(el)
      if (l) l.push(i)
      else where.set(el, [i])
    }
    return { name: s.name, size: uniq.size, index: i }
  })
  const groups = new Map<string, UpSetIntersection>()
  for (const [el, idx] of where) {
    const key = idx.join(',')
    const g = groups.get(key)
    if (g) {
      g.size++
      g.elements.push(el)
    } else groups.set(key, { sets: idx, degree: idx.length, size: 1, elements: [el] })
  }
  const lex = (a: number[], b: number[]) => {
    for (let k = 0; k < Math.min(a.length, b.length); k++) if (a[k] !== b[k]) return a[k] - b[k]
    return a.length - b.length
  }
  const all = [...groups.values()].sort((a, b) =>
    sortBy === 'degree' ? a.degree - b.degree || b.size - a.size || lex(a.sets, b.sets) : b.size - a.size || a.degree - b.degree || lex(a.sets, b.sets),
  )
  const kept = all.filter((g) => g.size >= Math.max(1, minSize)).slice(0, Math.max(0, top))
  const keptSet = new Set(kept)
  const dropped = all.filter((g) => !keptSet.has(g))
  return {
    sets: sized,
    intersections: kept,
    total: where.size,
    hidden: { intersections: dropped.length, elements: dropped.reduce((s, g) => s + g.size, 0) },
  }
}

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export interface UpSetPlotProps {
  /** The sets with their members. */
  sets?: UpSetSet[]
  /** Alternatively a membership matrix: element → names of its sets. Used when `sets` is absent. */
  membership?: Record<string, string[]>
  /** Intersection order: by size (default) or by degree, then size. */
  sortBy?: 'size' | 'degree'
  /** Hide intersections smaller than this (default 1). */
  minSize?: number
  /** Show at most this many intersections (default 40; fewer if the width runs out). */
  top?: number
  /** Order of the set rows: largest first (default) or as given. */
  setOrder?: 'size' | 'input'
  /** What the elements are, for the readout ("prompts", "genes"). */
  unit?: string
  height?: number
  locale?: string
  ariaLabel?: string
  className?: string
}

/** One row per exclusive intersection (all of them, sorted by size): its sets, degree, size and share of all elements, for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function upSetPlotToRows(sets: UpSetSet[], opts: { sortBy?: 'size' | 'degree' } = {}) {
  const r = upsetIntersections(sets, { sortBy: opts.sortBy })
  return r.intersections.map((g) => ({
    intersection: g.sets.map((i) => sets[i].name).join(' ∩ '),
    degree: g.degree,
    size: g.size,
    share: r.total ? g.size / r.total : 0,
  }))
}

const PAD_L = 8
const PAD_R = 10
const TOP = 26
const MIN_COL = 13
const textW = (s: string, px = 11) => s.length * px * 0.58 + 4

/**
 * UpSet plot of set intersections: bars on top give the size of each exclusive intersection (elements in
 * exactly that combination of sets), the dot matrix below shows which sets make the combination, joined by
 * a line, and bars on the left give each set's size. Sort by size or by degree, drop small intersections,
 * keep the top N; what is hidden is noted in the corner. Scales to many sets where a Venn diagram cannot.
 * Data: `sets: { name, members }[]` or a `membership` map (element → set names).
 *
 * Interaction: hover or tap a column for its combination (which sets, which not), size, share of all
 * elements and of each member set; its part of every member set's bar is marked. Hover a set row to light
 * the intersections it takes part in. Keyboard: focus the chart, ←/→ step through intersections, ↑/↓
 * through sets, Esc clears. Comfortable with 3–12 sets and up to ~60 intersections on a wide plate.
 */
export function UpSetPlot({
  sets: setsProp,
  membership,
  sortBy = 'size',
  minSize = 1,
  top = 40,
  setOrder = 'size',
  unit = 'elements',
  height = 460,
  locale,
  ariaLabel,
  className,
}: UpSetPlotProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const nf = sciFormat(locale)
  const [hover, setHover] = useState<{ kind: 'col'; i: number } | { kind: 'set'; i: number } | null>(null)

  const sets = useMemo(() => setsProp ?? (membership ? membershipToSets(membership) : []), [setsProp, membership])
  const res = useMemo(() => upsetIntersections(sets, { sortBy, minSize, top }), [sets, sortBy, minSize, top])
  /* row order: position r → set index */
  const rows = useMemo(() => {
    const r = res.sets.map((s) => s.index)
    if (setOrder === 'size') r.sort((a, b) => res.sets[b].size - res.sets[a].size || a - b)
    return r
  }, [res, setOrder])
  const rowOf = useMemo(() => {
    const m = new Map<number, number>()
    rows.forEach((s, r) => m.set(s, r))
    return m
  }, [rows])
  const S = rows.length

  /* ---------------- geometry ---------------- */
  const labelW = clamp(Math.max(0, ...sets.map((s) => textW(s.name))) + 10, 40, 170)
  const setBarW = W < 520 ? clamp(W * 0.14, 44, 70) : clamp(W * 0.14, 80, 160)
  const mx0 = PAD_L + setBarW + 6 + labelW
  const avail = Math.max(MIN_COL, W - mx0 - PAD_R)
  const maxCols = Math.max(1, Math.floor(avail / MIN_COL))
  const cols = res.intersections.slice(0, maxCols)
  const cutByWidth = res.intersections.length - cols.length
  const C = cols.length
  const colW = C ? clamp(avail / C, MIN_COL, 44) : MIN_COL
  const mx1 = mx0 + C * colW
  const rowH = clamp((height - TOP - 50 - 130) / Math.max(1, S), 14, 26)
  const my1 = height - 40
  const my0 = my1 - S * rowH
  const by0 = TOP
  const by1 = my0 - 8
  const maxI = Math.max(1, ...cols.map((c) => c.size))
  const maxS = Math.max(1, ...res.sets.map((s) => s.size))
  const yTicks = niceTicks(0, maxI, Math.max(2, Math.min(5, Math.floor((by1 - by0) / 34))))
  const yMax = Math.max(maxI, yTicks[yTicks.length - 1] ?? maxI)
  const by = (v: number) => by1 - (v / yMax) * (by1 - by0)
  const sTicks = niceTicks(0, maxS, setBarW >= 100 ? 3 : 2)
  const sMax = Math.max(maxS, sTicks[sTicks.length - 1] ?? maxS)
  const sbx1 = PAD_L + setBarW
  const sbw = (v: number) => (v / sMax) * (setBarW - 4)
  const dotR = clamp(Math.min(colW, rowH) * 0.3, 2.5, 6.5)
  const showVals = colW >= 20

  /* ---------------- interaction ---------------- */
  const pointer = usePlotPointer(
    (x, y) => {
      if (x >= mx0 && x < mx1 && y >= by0 - 14 && y < my1) return setHover({ kind: 'col', i: Math.floor((x - mx0) / colW) })
      if (x >= PAD_L && x < mx0 && y >= my0 && y < my1) return setHover({ kind: 'set', i: rows[Math.floor((y - my0) / rowH)] })
      setHover(null)
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (hover) {
        e.preventDefault()
        setHover(null)
      }
      return
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      if (!C) return
      e.preventDefault()
      const cur = hover?.kind === 'col' ? hover.i : null
      const i = e.key === 'Home' ? 0 : e.key === 'End' ? C - 1 : cur == null ? (e.key === 'ArrowRight' ? 0 : C - 1) : clamp(cur + (e.key === 'ArrowRight' ? 1 : -1), 0, C - 1)
      return setHover({ kind: 'col', i })
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!S) return
      e.preventDefault()
      const cur = hover?.kind === 'set' ? (rowOf.get(hover.i) ?? null) : null
      const r = cur == null ? (e.key === 'ArrowDown' ? 0 : S - 1) : clamp(cur + (e.key === 'ArrowDown' ? 1 : -1), 0, S - 1)
      setHover({ kind: 'set', i: rows[r] })
    }
  }

  const hc = hover?.kind === 'col' && hover.i < C ? cols[hover.i] : null
  const hs = hover?.kind === 'set' && hover.i < sets.length ? hover.i : null
  const colLit = (c: UpSetIntersection) => (hc ? hc === c : hs != null ? c.sets.includes(hs) : false)
  const anyLit = hc != null || hs != null
  const setLit = (s: number) => (hc ? hc.sets.includes(s) : hs === s)
  const nameOf = (c: UpSetIntersection) => (c.degree === 1 ? `Only ${sets[c.sets[0]].name}` : c.sets.map((i) => sets[i].name).join(' ∩ '))
  const notIn = (c: UpSetIntersection) => res.sets.filter((s) => !c.sets.includes(s.index)).map((s) => s.name)
  const label =
    ariaLabel ??
    `UpSet plot of ${S} sets and ${nf.int(res.total)} ${unit}; largest intersection${cols[0] ? `: ${nameOf(cols[0])}, ${nf.int(cols[0].size)}` : ' none'}`
  const tableRows = useMemo(() => upSetPlotToRows(sets, { sortBy }), [sets, sortBy])
  const hiddenN = res.hidden.intersections + cutByWidth
  const hiddenEl = res.hidden.elements + res.intersections.slice(C).reduce((s, g) => s + g.size, 0)
  const unique = (s: number) => res.intersections.find((g) => g.degree === 1 && g.sets[0] === s)?.size ?? 0

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          {/* intersection-size axis */}
          <text x={mx0 - 10} y={by0 - 12} textAnchor="end" className="fill-fg-3 text-[11px] font-medium">
            Intersection size
          </text>
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={mx0} x2={mx1} y1={by(t)} y2={by(t)} stroke="var(--border)" strokeDasharray={t ? '2 4' : undefined} />
              <text x={mx0 - 8} y={by(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {nf.int(t)}
              </text>
            </g>
          ))}

          {/* intersection bars */}
          <g>
            {cols.map((c, i) => {
              const lit = colLit(c)
              const x = mx0 + i * colW
              const bw = Math.max(2, Math.min(colW - 4, colW * 0.72))
              const h = Math.max(0, by1 - by(c.size))
              return (
                <g key={c.sets.join(',')} opacity={anyLit && !lit ? 0.38 : 1} style={{ transition: 'opacity 140ms' }}>
                  <rect
                    x={x + (colW - bw) / 2}
                    y={by(c.size)}
                    width={bw}
                    height={h}
                    rx={Math.min(2.5, bw / 3)}
                    fill={lit ? 'var(--accent)' : 'color-mix(in oklab, var(--fg) 72%, var(--surface))'}
                    className="anim-grow-y"
                    style={{ transformOrigin: `0 ${by1}px`, transformBox: 'view-box' }}
                  />
                  {showVals && textW(nf.int(c.size), 10) <= colW + 6 && (
                    <text x={x + colW / 2} y={by(c.size) - 4} textAnchor="middle" className={cn('num text-[10px]', lit ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                      {nf.int(c.size)}
                    </text>
                  )}
                </g>
              )
            })}
          </g>

          {/* row stripes */}
          {rows.map((s, r) => (
            <rect
              key={s}
              x={PAD_L}
              y={my0 + r * rowH}
              width={Math.max(0, mx1 - PAD_L)}
              height={rowH}
              fill={setLit(s) ? 'color-mix(in oklab, var(--accent) 9%, transparent)' : r % 2 === 0 ? 'var(--surface-2)' : 'transparent'}
              style={{ transition: 'fill 140ms' }}
            />
          ))}

          {/* set-size bars, growing left */}
          {rows.map((s, r) => {
            const y = my0 + r * rowH
            const bh = Math.min(rowH - 6, 12)
            const lit = setLit(s)
            const part = hc && hc.sets.includes(s) ? hc.size : 0
            return (
              <g key={s}>
                <rect x={sbx1 - sbw(res.sets[s].size)} y={y + (rowH - bh) / 2} width={sbw(res.sets[s].size)} height={bh} rx={2} fill={hs === s ? 'var(--accent)' : 'color-mix(in oklab, var(--fg) 45%, var(--surface))'} className="anim-grow-x" style={{ transformOrigin: `${sbx1}px 0`, transformBox: 'view-box' }} />
                {part > 0 && <rect x={sbx1 - sbw(part)} y={y + (rowH - bh) / 2} width={sbw(part)} height={bh} rx={2} fill="var(--accent)" />}
                <text x={sbx1 + 6} y={y + rowH / 2} dominantBaseline="central" className={cn('text-[11.5px]', lit ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                  {sets[s].name}
                </text>
              </g>
            )
          })}
          {/* set-size axis */}
          <g>
            <line x1={PAD_L + 4} x2={sbx1} y1={my1 + 0.5} y2={my1 + 0.5} stroke="var(--border-strong)" />
            {sTicks.map((t) => (
              <g key={t} transform={`translate(${sbx1 - sbw(t)},${my1})`}>
                <line y1={0} y2={4} stroke="var(--fg-4)" />
                <text y={15} textAnchor="middle" className="num fill-fg-4 text-[10px]">
                  {nf.int(t)}
                </text>
              </g>
            ))}
            <text x={sbx1} y={my1 + 30} textAnchor="end" className="fill-fg-3 text-[11px] font-medium">
              Set size
            </text>
          </g>

          {/* dot matrix */}
          <g>
            {cols.map((c, i) => {
              const cx = mx0 + (i + 0.5) * colW
              const lit = colLit(c)
              const rs = c.sets.map((s) => rowOf.get(s) ?? 0)
              const rMin = Math.min(...rs)
              const rMax = Math.max(...rs)
              const ink = lit ? 'var(--accent)' : 'var(--fg)'
              return (
                <g key={c.sets.join(',')} opacity={anyLit && !lit ? 0.45 : 1} style={{ transition: 'opacity 140ms' }}>
                  {rows.map((s, r) => (
                    <circle key={s} cx={cx} cy={my0 + (r + 0.5) * rowH} r={dotR} fill={c.sets.includes(s) ? ink : 'color-mix(in oklab, var(--fg) 12%, var(--surface))'} />
                  ))}
                  {rMax > rMin && <line x1={cx} x2={cx} y1={my0 + (rMin + 0.5) * rowH} y2={my0 + (rMax + 0.5) * rowH} stroke={ink} strokeWidth={Math.max(1.5, dotR * 0.55)} strokeLinecap="round" />}
                </g>
              )
            })}
          </g>

          {/* hovered column frame */}
          {hc && hover?.kind === 'col' && (
            <rect x={mx0 + hover.i * colW + 0.5} y={by0 - 6} width={colW - 1} height={my1 - by0 + 6} rx={4} fill="none" stroke="var(--accent)" strokeOpacity={0.5} pointerEvents="none" />
          )}

          {/* hidden note */}
          {hiddenN > 0 && (
            <text x={W - PAD_R} y={my1 + 30} textAnchor="end" className="num fill-fg-4 text-[10.5px]">
              +{nf.int(hiddenN)} smaller intersection{hiddenN === 1 ? '' : 's'} ({nf.int(hiddenEl)} {hiddenEl === 1 ? unit.replace(/s$/, '') : unit}) not shown
            </text>
          )}
          {C === 0 && (
            <text x={(mx0 + W) / 2} y={(by0 + by1) / 2} textAnchor="middle" className="fill-fg-3 text-[12px]">
              No intersections to show
            </text>
          )}
        </svg>
      )}

      {W > 0 && hc && hover?.kind === 'col' && (
        <SciTip
          x={mx0 + (hover.i + 0.5) * colW}
          y={by(hc.size)}
          W={W}
          width={236}
          anchor="top"
          title={nameOf(hc)}
          subtitle={`${hc.degree} set${hc.degree === 1 ? '' : 's'}`}
          rows={[
            { label: 'Size', value: nf.int(hc.size), sub: res.total ? nf.pct(hc.size / res.total, 1) : undefined },
            ...hc.sets.slice(0, 5).map((s) => ({ label: `Share of ${sets[s].name}`, value: res.sets[s].size ? nf.pct(hc.size / res.sets[s].size, 1) : '—' })),
          ]}
          foot={
            <>
              {notIn(hc).length ? (
                <div>
                  <span className="text-fg-2">Not in</span> {notIn(hc).join(', ')}
                </div>
              ) : (
                <div>In every set</div>
              )}
              {hc.elements.length > 0 && (
                <div className="mt-0.5 truncate text-fg-4">
                  e.g. {hc.elements.slice(0, 3).join(', ')}
                  {hc.elements.length > 3 ? ' …' : ''}
                </div>
              )}
            </>
          }
        />
      )}
      {W > 0 && hs != null && (
        <SciTip
          x={sbx1}
          y={my0 + ((rowOf.get(hs) ?? 0) + 0.5) * rowH}
          W={W}
          width={210}
          anchor="bottom"
          side="right"
          title={sets[hs].name}
          subtitle={`${nf.int(res.sets[hs].size)} ${unit}`}
          rows={[
            { label: `Only in ${sets[hs].name}`, value: nf.int(unique(hs)), sub: res.sets[hs].size ? nf.pct(unique(hs) / res.sets[hs].size, 0) : undefined },
            { label: 'Shared with others', value: nf.int(res.sets[hs].size - unique(hs)) },
            { label: 'Intersections', value: nf.int(res.intersections.filter((g) => g.sets.includes(hs)).length) },
          ]}
        />
      )}

      <div className="sr-only" aria-live="polite">
        {hc
          ? `${nameOf(hc)}: ${nf.int(hc.size)} ${unit}${notIn(hc).length ? `, not in ${notIn(hc).join(', ')}` : ', in every set'}`
          : hs != null
            ? `${sets[hs].name}: ${nf.int(res.sets[hs].size)} ${unit}, ${nf.int(unique(hs))} only in this set`
            : ''}
      </div>

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'intersection', label: 'Intersection (exclusive)' },
          { key: 'degree', label: 'Sets' },
          { key: 'size', label: 'Size', format: (v) => nf.int(v as number) },
          { key: 'share', label: 'Share of all', format: (v) => nf.pct(v as number, 1) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
