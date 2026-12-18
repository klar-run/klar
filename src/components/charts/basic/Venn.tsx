import { useId, useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ChartTooltip, PALETTE, formatter } from './core'
import { clamp, textW, valueFormat, type ChartUnit } from './util-a'
import { PLOT_FOCUS, tipRows, useActive, useFontsReady } from './util-b'

export interface VennSet {
  id: string
  label: string
  /** Everything in the set, overlaps included. */
  size: number
  color?: string
}

export interface VennOverlap {
  /** Two or three set ids. */
  sets: string[]
  /** Size of the intersection (inclusive: the triple overlap counts towards each pair). */
  size: number
}

export interface VennCircle {
  x: number
  y: number
  r: number
}

export interface VennRegion {
  /** The sets this region is inside, in set order. */
  sets: string[]
  /** Items in exactly these sets and no other. */
  size: number
}

export interface VennProps {
  /** Two or three sets (extra sets are ignored). */
  sets: VennSet[]
  overlaps: VennOverlap[]
  /** Euler: circle and overlap areas proportional to the counts. Off: the classic symmetric diagram. */
  proportional?: boolean
  height?: number
  unit?: ChartUnit
  format?: (v: number) => string
  /** Show each region's share of the union under its count. */
  shares?: boolean
  /** Name of what is counted, for the readout ("Customers"). */
  valueLabel?: string
  locale?: string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/** Area where two circles of radius r1 and r2, centres d apart, overlap (the lens). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function circleOverlap(r1: number, r2: number, d: number): number {
  if (r1 <= 0 || r2 <= 0 || d >= r1 + r2) return 0
  if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2
  const a1 = r1 * r1 * Math.acos(clamp((d * d + r1 * r1 - r2 * r2) / (2 * d * r1), -1, 1))
  const a2 = r2 * r2 * Math.acos(clamp((d * d + r2 * r2 - r1 * r1) / (2 * d * r2), -1, 1))
  const k = 0.5 * Math.sqrt(Math.max(0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2)))
  return a1 + a2 - k
}

/**
 * Centre distance at which two circles overlap by `area` (bisection: the lens
 * shrinks monotonically as the circles move apart). Disjoint sets come back a
 * little more than r1 + r2 apart; a full overlap puts the smaller circle inside.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function distanceForOverlap(r1: number, r2: number, area: number): number {
  const lo0 = Math.abs(r1 - r2)
  const hi0 = r1 + r2
  if (area <= 0) return hi0 + 0.12 * Math.min(r1, r2)
  if (area >= Math.PI * Math.min(r1, r2) ** 2) return lo0
  let lo = lo0
  let hi = hi0
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (circleOverlap(r1, r2, mid) > area) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

const keyOf = (ids: string[]) => ids.join('&')

/** Every non-empty combination of the set indices, singles first. */
const subsets = (n: number) => {
  const out: number[][] = []
  for (let m = 1; m < 1 << n; m++) out.push([...Array(n).keys()].filter((i) => m & (1 << i)))
  return out.sort((a, b) => a.length - b.length || a[0] - b[0] || (a[1] ?? 0) - (b[1] ?? 0))
}

/**
 * Exclusive region sizes from the set sizes and the inclusive overlaps, by
 * inclusion–exclusion: |only S| = Σ over T ⊇ S of (−1)^(|T|−|S|) |∩T|. Missing
 * overlaps count as 0. Regions come singles first, then pairs, then the triple.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function vennExclusive(sets: { id: string; size: number }[], overlaps: VennOverlap[]): VennRegion[] {
  const ids = sets.map((s) => s.id)
  const inclusive = new Map<string, number>()
  sets.forEach((s) => inclusive.set(s.id, s.size))
  for (const o of overlaps) {
    const idx = o.sets.map((id) => ids.indexOf(id)).filter((i) => i >= 0)
    if (idx.length !== o.sets.length || idx.length < 2) continue
    inclusive.set(keyOf([...new Set(idx)].sort((a, b) => a - b).map((i) => ids[i])), o.size)
  }
  const all = subsets(ids.length)
  return all.map((S) => {
    let size = 0
    for (const T of all) {
      if (!S.every((i) => T.includes(i))) continue
      size += (-1) ** (T.length - S.length) * (inclusive.get(keyOf(T.map((i) => ids[i]))) ?? 0)
    }
    return { sets: S.map((i) => ids[i]), size }
  })
}

/**
 * Circles for two or three sets. Proportional (Euler) layouts give each circle
 * area = size and set every pair's centre distance so its lens area equals the
 * pair's overlap (exact for two sets); the third circle is then placed by the
 * triangle those distances make, which fixes the triple overlap only
 * approximately (see `vennRegionAreas` to measure it). Classic layouts use equal
 * circles one radius apart. Units are abstract: scale to fit.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function vennLayout(sets: { id: string; size: number }[], overlaps: VennOverlap[], proportional = true): VennCircle[] {
  const n = Math.min(3, sets.length)
  if (!n) return []
  const inc = (a: number, b: number) => overlaps.find((o) => o.sets.length === 2 && o.sets.includes(sets[a].id) && o.sets.includes(sets[b].id))?.size ?? 0
  const rs = proportional ? sets.slice(0, n).map((s) => Math.sqrt(Math.max(0, s.size) / Math.PI)) : sets.slice(0, n).map(() => 1)
  const dist = (a: number, b: number) => (proportional ? distanceForOverlap(rs[a], rs[b], inc(a, b)) : 1)
  if (n === 1) return [{ x: 0, y: 0, r: rs[0] }]
  const dAB = dist(0, 1)
  if (n === 2) return [{ x: 0, y: 0, r: rs[0] }, { x: dAB, y: 0, r: rs[1] }]
  const dAC = dist(0, 2)
  const dBC = dist(1, 2)
  /* law of cosines; when the distances break the triangle inequality, lay C on the line */
  const cx = dAB > 0 ? (dAB * dAB + dAC * dAC - dBC * dBC) / (2 * dAB) : dAC
  const cy = Math.sqrt(Math.max(0, dAC * dAC - cx * cx))
  return [
    { x: 0, y: 0, r: rs[0] },
    { x: dAB, y: 0, r: rs[1] },
    { x: cx, y: cy, r: rs[2] },
  ]
}

/** Bounding box of a set of circles. */
const bounds = (cs: VennCircle[]) => ({
  x0: Math.min(...cs.map((c) => c.x - c.r)),
  x1: Math.max(...cs.map((c) => c.x + c.r)),
  y0: Math.min(...cs.map((c) => c.y - c.r)),
  y1: Math.max(...cs.map((c) => c.y + c.r)),
})

/**
 * Area of every exclusive region of the drawn circles, measured on a `grid` ×
 * `grid` lattice over their bounding box, in the same order as `vennExclusive`.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function vennRegionAreas(circles: VennCircle[], grid = 220): number[] {
  const n = circles.length
  if (!n) return []
  const b = bounds(circles)
  const dx = (b.x1 - b.x0) / grid
  const dy = (b.y1 - b.y0) / grid
  const counts = new Array<number>(1 << n).fill(0)
  for (let i = 0; i < grid; i++) {
    const x = b.x0 + (i + 0.5) * dx
    for (let j = 0; j < grid; j++) {
      const y = b.y0 + (j + 0.5) * dy
      let m = 0
      for (let k = 0; k < n; k++) if ((x - circles[k].x) ** 2 + (y - circles[k].y) ** 2 <= circles[k].r ** 2) m |= 1 << k
      counts[m]++
    }
  }
  return subsets(n).map((S) => counts[S.reduce((m, i) => m | (1 << i), 0)] * dx * dy)
}

/**
 * The point inside a region farthest from every circle's edge (searched on a
 * grid, then refined): where its label sits, and how much room it has.
 */
function regionPole(circles: VennCircle[], inside: number[]): { x: number; y: number; room: number } | null {
  const host = circles[inside[0]]
  const test = (x: number, y: number) => {
    let room = Infinity
    for (let k = 0; k < circles.length; k++) {
      const c = circles[k]
      const d = Math.hypot(x - c.x, y - c.y)
      const isIn = d <= c.r
      if (isIn !== inside.includes(k)) return -1
      room = Math.min(room, Math.abs(c.r - d))
    }
    return room
  }
  let best: { x: number; y: number; room: number } | null = null
  const scan = (cx: number, cy: number, half: number, steps: number) => {
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps; j++) {
        const x = cx - half + (2 * half * i) / steps
        const y = cy - half + (2 * half * j) / steps
        const room = test(x, y)
        if (room > 0 && (!best || room > best.room)) best = { x, y, room }
      }
  }
  scan(host.x, host.y, host.r, 48)
  const b0 = best as { x: number; y: number; room: number } | null
  if (b0) scan(b0.x, b0.y, host.r / 24, 16)
  return best
}

/** Flat rows for CSV export or a data table: one per exclusive region. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function vennToRows(sets: VennSet[], overlaps: VennOverlap[]): Record<string, unknown>[] {
  const ss = sets.slice(0, 3)
  const regions = vennExclusive(ss, overlaps)
  const union = regions.reduce((a, r) => a + r.size, 0)
  return regions.map((r) => ({ region: regionName(r.sets, ss), size: r.size, share: union ? r.size / union : 0 }))
}

function regionName(ids: string[], sets: { id: string; label: string }[]) {
  const names = ids.map((id) => sets.find((s) => s.id === id)?.label ?? id)
  if (ids.length === sets.length && ids.length > 1) return sets.length === 2 ? `Both: ${names.join(' & ')}` : 'All three'
  return ids.length === 1 ? `${names[0]} only` : `${names.join(' & ')} only`
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

/**
 * Venn / Euler diagram for two or three sets. Proportional by default: each
 * circle's area is its set size and each pairwise lens is the overlap, solved
 * numerically (two sets are exact; with three, the triple overlap follows from
 * the pairwise distances and its measured error is reported when it is visible).
 * Each region shows its exclusive count, and its share of everyone, at the point
 * with the most room; set names sit outside their circles. Turn `proportional`
 * off for the classic symmetric diagram when the regions matter more than areas.
 *
 * Data: `sets: { id, label, size }[]` (sizes include overlaps) and
 * `overlaps: { sets: [ids], size }[]` (inclusive intersections, as counted).
 *
 * Interaction: hover or tap a region to read its exclusive count, its share of
 * the union and of each set; the arrow keys step through the regions; Esc clears.
 * Comfortable size: 2–3 sets. For more, use an UpSet plot.
 */
export function Venn({
  sets,
  overlaps,
  proportional = true,
  height = 420,
  unit = 'number',
  format,
  shares = true,
  valueLabel = 'Count',
  locale,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Venn diagram',
}: VennProps) {
  useFontsReady()
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const f = formatter(locale)
  const ss = useMemo(() => sets.slice(0, 3).map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] })), [sets])
  const n = ss.length
  const regions = useMemo(() => vennExclusive(ss, overlaps), [ss, overlaps])
  const union = regions.reduce((a, r) => a + Math.max(0, r.size), 0)
  const vf = valueFormat(f, unit, regions.map((r) => r.size).concat(ss.map((s) => s.size)), format)
  const circles = useMemo(() => vennLayout(ss, overlaps, proportional), [ss, overlaps, proportional])

  /* measured fit: only worth mentioning for a proportional three-set layout */
  const fitError = useMemo(() => {
    if (!proportional || n < 3 || !union) return 0
    const areas = vennRegionAreas(circles, 200)
    return areas.reduce((a, v, i) => a + Math.abs(v - Math.max(0, regions[i].size)), 0) / (2 * union)
  }, [circles, regions, proportional, n, union])

  /* ---- fit to pixels ---- */
  const H = height
  const labelPad = 30
  const b = circles.length ? bounds(circles) : { x0: 0, x1: 1, y0: 0, y1: 1 }
  const sideRoom = Math.max(0, ...ss.map((s) => Math.max(textW(s.label, 12.5, 600), textW(vf.value(s.size), 11.5)))) + 18
  const k = Math.min((width - 2 * sideRoom) / Math.max(1e-9, b.x1 - b.x0), (H - 2 * labelPad - 8) / Math.max(1e-9, b.y1 - b.y0))
  const scale = Math.max(0, k)
  const ox = width / 2 - ((b.x0 + b.x1) / 2) * scale
  const oy = H / 2 - ((b.y0 + b.y1) / 2) * scale + (n === 3 ? 4 : 0)
  const P = circles.map((c) => ({ x: ox + c.x * scale, y: oy + c.y * scale, r: c.r * scale }))
  const centroid = P.length ? { x: P.reduce((a, c) => a + c.x, 0) / P.length, y: P.reduce((a, c) => a + c.y, 0) / P.length } : { x: 0, y: 0 }

  const sig = P.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)},${c.r.toFixed(1)}`).join('|')
  const poles = useMemo(
    () => regions.map((r) => regionPole(P, r.sets.map((id) => ss.findIndex((s) => s.id === id)))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- P is rebuilt each render; sig is its value
    [regions, ss, sig],
  )
  const listed = regions.map((r, i) => ({ r, i })).filter(({ i }) => poles[i] != null)

  const { active: activeIx, pointer, keys } = useActive(ref, listed.length, (p) => {
    const ids = ss.filter((_, k2) => (p.x - P[k2].x) ** 2 + (p.y - P[k2].y) ** 2 <= P[k2].r ** 2).map((s) => s.id)
    if (!ids.length) return null
    const at = listed.findIndex(({ r }) => keyOf(r.sets) === keyOf(ids))
    return at >= 0 ? at : null
  })
  const active = activeIx != null ? listed[activeIx].i : null

  const tableRows = useMemo(() => vennToRows(sets, overlaps), [sets, overlaps])
  if (n < 2 || !union) {
    return (
      <div role="status" className="flex w-full items-center justify-center rounded-xl border border-dashed border-border-strong text-[12.5px] text-fg-3" style={{ height: Math.min(H, 240) }}>
        {emptyLabel}
      </div>
    )
  }

  const regionFill = (ids: string[]) => {
    const cols = ids.map((id) => ss.find((s) => s.id === id)!.color)
    if (cols.length === 1) return cols[0]
    if (cols.length === 2) return `color-mix(in oklab, ${cols[0]}, ${cols[1]})`
    return `color-mix(in oklab, color-mix(in oklab, ${cols[0]}, ${cols[1]}) 67%, ${cols[2]})`
  }
  const ar = active != null ? regions[active] : null
  const ap = active != null ? poles[active] : null
  const live = ar ? `${regionName(ar.sets, ss)}: ${vf.value(ar.size)}, ${f.percent(ar.size / union, 1)} of all.` : ''

  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. ${n} sets, ${vf.value(union)} in all. Use the arrow keys to read each region.`}
        className={cn('relative w-full', PLOT_FOCUS)}
        style={{ height: H, ...pointer.style }}
      >
        {width > 0 && scale > 0 && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            <defs>
              {P.map((c, i) => (
                <clipPath key={i} id={`${uid}-c${i}`}>
                  <circle cx={c.x} cy={c.y} r={c.r} />
                </clipPath>
              ))}
              {regions.map((r, ri) => {
                const out = ss.map((s, i) => ({ s, i })).filter(({ s }) => !r.sets.includes(s.id))
                return (
                  <mask key={ri} id={`${uid}-m${ri}`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={H}>
                    <rect x={0} y={0} width={width} height={H} fill="white" />
                    {out.map(({ i }) => (
                      <circle key={i} cx={P[i].x} cy={P[i].y} r={P[i].r} fill="black" />
                    ))}
                  </mask>
                )
              })}
            </defs>

            {/* washes: each set a light tint, so overlaps read darker on their own */}
            {P.map((c, i) => (
              <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={ss[i].color} fillOpacity={0.14} className="anim-fade" style={{ animationDelay: `${i * 80}ms` }} />
            ))}

            {/* the hovered region, filled with the blend of its sets */}
            {ar &&
              active != null &&
              (() => {
                const inside = ar.sets.map((id) => ss.findIndex((s) => s.id === id))
                const inner = <rect x={0} y={0} width={width} height={H} fill={regionFill(ar.sets)} fillOpacity={0.34} mask={`url(#${uid}-m${active})`} />
                return inside.reduceRight((acc, i) => <g clipPath={`url(#${uid}-c${i})`}>{acc}</g>, inner)
              })()}

            {/* outlines */}
            {P.map((c, i) => (
              <circle key={i} cx={c.x} cy={c.y} r={c.r} fill="none" stroke={ss[i].color} strokeWidth={1.75} strokeOpacity={ar && !ar.sets.includes(ss[i].id) ? 0.45 : 1} style={{ transition: 'stroke-opacity .15s' }} />
            ))}

            {/* region counts */}
            {regions.map((r, ri) => {
              const pole = poles[ri]
              if (!pole) return null
              const text = vf.short(r.size)
              const need = Math.max(textW(text, 14, 600), shares ? textW('00.0%', 10.5) : 0) / 2 + 3
              if (pole.room < Math.min(need, 16) && active !== ri) return null
              const on = active === ri
              const small = pole.room < need
              return (
                <g key={ri} className="anim-fade" style={{ animationDelay: '220ms' }} pointerEvents="none">
                  <text x={pole.x} y={pole.y + (shares && !small ? -1 : 4.5)} textAnchor="middle" className={cn('num', small ? 'text-[11.5px]' : 'text-[14px]', on ? 'fill-fg font-bold' : 'fill-fg font-semibold')} stroke="var(--surface)" strokeWidth={small ? 3 : 0} paintOrder="stroke" strokeLinejoin="round">
                    {text}
                  </text>
                  {shares && !small && (
                    <text x={pole.x} y={pole.y + 13} textAnchor="middle" className="num fill-fg-3 text-[10.5px] font-medium">
                      {f.percent(r.size / union, r.size / union < 0.1 ? 1 : 0)}
                    </text>
                  )}
                </g>
              )
            })}

            {/* set names outside their circles */}
            {P.map((c, i) => {
              let ux = c.x - centroid.x
              let uy = c.y - centroid.y
              const len = Math.hypot(ux, uy)
              if (len < 1e-6) {
                ux = 0
                uy = -1
              } else {
                ux /= len
                uy /= len
              }
              /* mostly sideways or vertical: snap so labels read straight */
              const side = Math.abs(ux) > 0.45
              const lx = c.x + ux * (c.r + 10)
              const ly = c.y + uy * (c.r + (side ? 6 : 16))
              const anchor = side ? (ux > 0 ? 'start' : 'end') : 'middle'
              const tx = side ? lx : c.x
              const ty = side ? clamp(ly, 16, H - 20) : uy < 0 ? clamp(c.y - c.r - 22, 12, H) : clamp(c.y + c.r + 18, 0, H - 18)
              const dim = ar && !ar.sets.includes(ss[i].id)
              return (
                <g key={i} opacity={dim ? 0.45 : 1} style={{ transition: 'opacity .15s' }}>
                  <text x={tx} y={ty} textAnchor={anchor} className="text-[12.5px] font-semibold" style={{ fill: `color-mix(in oklab, ${ss[i].color} 70%, var(--fg))` }}>
                    {ss[i].label}
                  </text>
                  <text x={tx} y={ty + 15} textAnchor={anchor} className="num fill-fg-3 text-[11.5px]">
                    {vf.value(ss[i].size)}
                  </text>
                </g>
              )
            })}
          </svg>
        )}
        {fitError > 0.015 && (
          <div className="pointer-events-none absolute right-0 bottom-0 text-[10.5px] text-fg-4">Areas within {f.percent(Math.max(0.01, fitError), 0)} of the counts</div>
        )}
        {ar && ap && active != null && width > 0 && (
          <ChartTooltip
            /* open away from the middle, so the tooltip never sits on the neighbouring regions */
            x={ap.x < centroid.x - 4 && ap.x - 252 > 0 ? ap.x - 252 : ap.x + Math.min(ap.room, 40)}
            y={ap.y}
            containerWidth={width}
            width={220}
            title={
              <span className="flex items-center gap-1.5">
                {ar.sets.map((id) => (
                  <span key={id} className="size-2 rounded-full" style={{ background: ss.find((s) => s.id === id)!.color }} />
                ))}
                <span className="ml-0.5">{regionName(ar.sets, ss)}</span>
              </span>
            }
            rows={tipRows([
              { label: valueLabel, value: vf.value(ar.size) },
              { label: 'Share of all', value: f.percent(ar.size / union, 1), strong: false },
              ...ar.sets.map((id) => {
                const s = ss.find((q) => q.id === id)!
                return { label: `of ${s.label}`, value: s.size ? f.percent(ar.size / s.size, 1) : '–', color: s.color, strong: false }
              }),
            ])}
          />
        )}
        <div className="sr-only" aria-live="polite">
          {live}
        </div>
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'region', label: 'Region', align: 'left' },
          { key: 'size', label: valueLabel, align: 'right', format: (v) => vf.value(v as number) },
          { key: 'share', label: 'Share of all', align: 'right', format: (v) => f.percent(v as number, 1) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
