import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartLegend, ChartTooltip, PALETTE, bandScale, extent, formatter, linearScale, usePointerHover } from './core'
import { exportLegend, useLegend } from './util-a'
import { PLOT_FOCUS, autoFormat, crisp, emptyState, fitLabel, gridX, quantileSorted, textW, tickFormat, tint, tipRows, useFontsReady } from './util-b'

export interface BeeswarmDatum {
  /** Name of the observation, shown in the readout (a person, an account, a run). */
  label: string
  value: number
  /** Row (horizontal) or column (vertical) the dot belongs to. */
  group?: string
  /** Colours the dot; matches a `categories` id. */
  category?: string
}

export interface BeeswarmCategory {
  id: string
  label: string
  color?: string
}

export interface BeeswarmProps {
  data: BeeswarmDatum[]
  /** Group order; defaults to the order groups first appear in `data`. */
  groups?: string[]
  /** Colour dots by a second field; the legend toggles each category. */
  categories?: BeeswarmCategory[]
  /** `horizontal` (default): one row per group, values along x. `vertical`: one column per group. */
  orientation?: 'horizontal' | 'vertical'
  /** Preferred dot radius in px; shrinks when a swarm would not fit its row or column. Auto from the count by default. */
  radius?: number
  /** Space between neighbouring dots, px. */
  gap?: number
  /** A tick at each group's median, with its value printed beside the group. */
  showMedian?: boolean
  /** Number of observations under each group label. */
  showN?: boolean
  /** A value marked across all groups (a target, a limit). */
  reference?: { value: number; label?: string }
  /** Force the value axis to include zero. */
  zero?: boolean
  /** Name of the measure, used in the readout and the data table. */
  valueLabel?: string
  /** Vertical: total height. Horizontal: derived from the swarms (or `rowHeight`) when omitted. */
  height?: number
  /** Horizontal: fixed height per group row. */
  rowHeight?: number
  legend?: boolean
  locale?: string
  /** ISO currency code; when set, values are formatted as money. */
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/* ------------------------------------------------------------------ */
/*  Layout                                                            */
/* ------------------------------------------------------------------ */

/**
 * Collision-free swarm. Each dot keeps its exact position `positions[i]` on the
 * value axis and gets an offset across it: dots are placed in value order (ties
 * by input order), each at the offset nearest the axis where it touches no dot
 * already placed, i.e. every pair of centres ends up at least `2r + gap` apart.
 * Candidates are 0 and the two tangent positions beside every neighbour within
 * reach, so the result is deterministic. Returns offsets in input order.
 */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function swarmLayout(positions: number[], r: number, gap = 0): number[] {
  const n = positions.length
  const out = new Array<number>(n).fill(0)
  const D = Math.max(0, 2 * r + gap)
  if (!n || D === 0) return out
  const D2 = D * D
  const eps = D2 * 1e-9
  const order = positions.map((_, i) => i).sort((a, b) => positions[a] - positions[b] || a - b)
  const px: number[] = []
  const py: number[] = []
  let lo = 0
  for (const i of order) {
    const x = positions[i]
    while (lo < px.length && x - px[lo] >= D) lo++
    const cands = [0]
    for (let j = lo; j < px.length; j++) {
      const dx = x - px[j]
      const h = Math.sqrt(Math.max(0, D2 - dx * dx))
      cands.push(py[j] + h, py[j] - h)
    }
    cands.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
    let y = cands[cands.length - 1]
    for (const c of cands) {
      let ok = true
      for (let j = lo; j < px.length; j++) {
        const dx = x - px[j]
        const dy = c - py[j]
        if (dx * dx + dy * dy < D2 - eps) {
          ok = false
          break
        }
      }
      if (ok) {
        y = c
        break
      }
    }
    px.push(x)
    py.push(y)
    out[i] = y
  }
  return out
}

/**
 * Lays out several swarms with one shared radius: starts at `r` and shrinks it
 * (down to `minR`) until every swarm stays within `half` px of its centre line
 * (dot edges included). `half = Infinity` keeps `r`. Returns the radius used,
 * the offsets per group and the widest reach |offset| + r.
 */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function fitSwarm(groups: number[][], half: number, r: number, gap = 1, minR = 1.25): { r: number; offsets: number[][]; reach: number } {
  let rad = Math.max(minR, r)
  for (let guard = 0; guard < 40; guard++) {
    const offsets = groups.map((g) => swarmLayout(g, rad, gap))
    const reach = Math.max(0, ...offsets.map((o) => Math.max(0, ...o.map(Math.abs)))) + (offsets.some((o) => o.length) ? rad : 0)
    if (reach <= half || rad <= minR) return { r: rad, offsets, reach }
    rad = Math.max(minR, rad * 0.88)
  }
  const offsets = groups.map((g) => swarmLayout(g, rad, gap))
  return { r: rad, offsets, reach: Math.max(0, ...offsets.map((o) => Math.max(0, ...o.map(Math.abs)))) + rad }
}

/** Flat rows for CSV export or a data table: one per observation. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function beeswarmToRows(data: BeeswarmDatum[], categories?: BeeswarmCategory[]): Record<string, unknown>[] {
  const name = new Map((categories ?? []).map((c) => [c.id, c.label]))
  return data.map((d) => ({ label: d.label, group: d.group ?? '', ...(categories ? { category: d.category != null ? (name.get(d.category) ?? d.category) : '' } : {}), value: d.value }))
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

interface Dot {
  /** Index into `data`. */
  i: number
  g: number
  /** Pixel position along the value axis and across it. */
  along: number
  across: number
  color: string
}

/**
 * Beeswarm: every observation as a dot on one value axis, packed beside its
 * neighbours so no two dots overlap and each sits at its exact value. Groups
 * become rows (or columns) with a median tick and the median printed beside
 * them; a second field can colour the dots, with a legend that filters them.
 * Shows the shape of a distribution and every individual in it at once, where a
 * box plot only shows the summary.
 *
 * Data: `{ label, value, group?, category? }[]`, plus optional `groups` order and
 * `categories: { id, label, color? }[]`.
 *
 * Interaction: hover or tap a dot to read its label, value, group and rank in the
 * group. With the plot focused the arrow keys along the value axis step through a
 * group's dots in value order, the arrow keys across it move between groups;
 * Home and End jump to a group's ends, Esc clears.
 * Comfortable size: a few hundred dots (a thousand still lays out in a frame),
 * up to about ten groups.
 */
export function Beeswarm({
  data,
  groups,
  categories,
  orientation = 'horizontal',
  radius,
  gap = 1,
  showMedian = true,
  showN = true,
  reference,
  zero = false,
  valueLabel = 'Value',
  height,
  rowHeight,
  legend = true,
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Beeswarm',
}: BeeswarmProps) {
  useFontsReady()
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const horizontal = orientation === 'horizontal'
  const cats = useMemo(() => (categories ?? []).map((c, i) => ({ ...c, color: c.color ?? PALETTE[i % PALETTE.length] })), [categories])
  const lg = useLegend(cats.map((c) => c.id))
  const catOf = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats])

  const names = useMemo(() => groups ?? [...new Set(data.map((d) => d.group ?? ''))], [groups, data])
  const G = names.length
  const shownIdx = useMemo(
    () => data.map((_, i) => i).filter((i) => Number.isFinite(data[i].value) && !(data[i].category != null && lg.hidden.has(data[i].category!))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, lg.hidden],
  )
  const members = useMemo(() => {
    const at = new Map(names.map((g, k) => [g, k]))
    const out: number[][] = names.map(() => [])
    for (const i of shownIdx) {
      const k = at.get(data[i].group ?? '')
      if (k != null) out[k].push(i)
    }
    for (const m of out) m.sort((a, b) => data[a].value - data[b].value || a - b)
    return out
  }, [names, shownIdx, data])
  const vals = members.flatMap((m) => m.map((i) => data[i].value))
  const medians = members.map((m) => (m.length ? quantileSorted(m.map((i) => data[i].value), 0.5) : null))
  const total = vals.length

  const fmt = format ?? autoFormat(f, vals, currency, locale)
  const tfmt = tickFormat(f, fmt)
  const r0 = radius ?? (total <= 80 ? 5.5 : total <= 250 ? 4.5 : total <= 600 ? 3.5 : 2.5)
  const [lo, hi] = extent(reference ? [...vals, reference.value] : vals)

  /* ---------- geometry ---------- */
  const headH = showMedian ? 24 : 8
  const axisH = horizontal ? 26 : showN ? 42 : 28

  // horizontal
  const labelW = Math.min(Math.min(180, width * 0.3), Math.max(0, ...names.map((g) => textW(g, 12.5, 500))))
  const medW = showMedian ? Math.max(textW('Median', 10.5), ...medians.map((m) => (m != null ? textW(fmt(m), 11.5, 600, true) : 0))) + 16 : 8
  const hx0 = labelW + 22
  const hx1 = Math.max(hx0 + 30, width - medW)
  const xs = linearScale([lo, hi], [hx0, hx1], { zero, ticks: Math.max(2, Math.min(7, Math.floor((hx1 - hx0) / 84))) })

  // vertical
  const H0 = height ?? 380
  const ys = linearScale([lo, hi], [H0 - axisH - 6, headH + 6], { zero, ticks: Math.max(2, Math.min(7, Math.floor((H0 - axisH - headH) / 50))) })
  const padL = Math.max(textW('Median', 10.5), ...ys.ticks.map((t) => textW(tfmt(t), 11, 400, true))) + 14
  const band = bandScale(G, [padL + 4, Math.max(padL + 30, width - 4)], 0)

  const scale = horizontal ? xs : ys
  const along = members.map((m) => m.map((i) => scale(data[i].value)))
  const fixedHalf = horizontal ? (rowHeight != null || height != null ? ((height != null ? (height - headH - axisH) / Math.max(1, G) : rowHeight!) - 10) / 2 : Infinity) : band.step / 2 - 5
  const sig = width > 0 ? along.map((a) => a.join(',')).join('|') : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fit = useMemo(() => fitSwarm(along, Math.max(4, fixedHalf === Infinity ? 90 : fixedHalf), r0, gap), [sig, fixedHalf, r0, gap])
  const rowH = horizontal ? (height != null ? (height - headH - axisH) / Math.max(1, G) : (rowHeight ?? Math.max(showN ? 40 : 32, Math.ceil(fit.reach * 2) + 12))) : 0
  const H = horizontal ? (height ?? headH + rowH * G + axisH) : H0

  const colorOf = (i: number) => {
    const c = data[i].category
    return (c != null ? catOf.get(c)?.color : undefined) ?? 'var(--accent)'
  }
  const dots: Dot[] = members.flatMap((m, g) =>
    m.map((i, k) => {
      const mid = horizontal ? headH + rowH * (g + 0.5) : band(g) + band.step / 2
      return { i, g, along: along[g][k], across: mid + (fit.offsets[g]?.[k] ?? 0), color: colorOf(i) }
    }),
  )
  const start = members.map((_, g) => members.slice(0, g).reduce((s, m) => s + m.length, 0))

  /* ---------- interaction ---------- */
  const { point, bind, clear } = usePointerHover<HTMLDivElement>()
  const [key, setKey] = useState<number | null>(null)
  const hasPoint = point != null
  useEffect(() => {
    if (!hasPoint) return
    const away = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) clear()
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPoint])

  let hit: number | null = null
  if (point) {
    let best = Math.max(10, fit.r * 2.6) ** 2
    for (let k = 0; k < dots.length; k++) {
      const d = dots[k]
      const dx = (horizontal ? d.along : d.across) - point.x
      const dy = (horizontal ? d.across : d.along) - point.y
      const dd = dx * dx + dy * dy
      if (dd < best) {
        best = dd
        hit = k
      }
    }
  }
  const active = hit ?? (key != null && key < dots.length ? key : null)
  const groupOf = (k: number) => dots[k].g
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!dots.length) return
    const cur = active
    const fwdAlong = horizontal ? 'ArrowRight' : 'ArrowUp'
    const backAlong = horizontal ? 'ArrowLeft' : 'ArrowDown'
    const fwdAcross = horizontal ? 'ArrowDown' : 'ArrowRight'
    const backAcross = horizontal ? 'ArrowUp' : 'ArrowLeft'
    const firstNonEmpty = members.findIndex((m) => m.length)
    let next: number | null | undefined
    if (cur == null && e.key !== 'Escape') next = start[firstNonEmpty]
    else if (cur == null) next = null
    else {
      const g = groupOf(cur)
      const pos = cur - start[g]
      const len = members[g].length
      const jump = (dir: 1 | -1) => {
        for (let h = g + dir; h >= 0 && h < G; h += dir) {
          if (!members[h].length) continue
          const frac = len > 1 ? pos / (len - 1) : 0.5
          return start[h] + Math.round(frac * (members[h].length - 1))
        }
        return cur
      }
      if (e.key === fwdAlong) next = start[g] + Math.min(len - 1, pos + 1)
      else if (e.key === backAlong) next = start[g] + Math.max(0, pos - 1)
      else if (e.key === fwdAcross) next = jump(1)
      else if (e.key === backAcross) next = jump(-1)
      else if (e.key === 'Home') next = start[g]
      else if (e.key === 'End') next = start[g] + len - 1
      else if (e.key === 'Escape') next = null
    }
    if (next === undefined || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape'].includes(e.key)) return
    e.preventDefault()
    clear()
    setKey(next)
  }

  const tableRows = useMemo(() => beeswarmToRows(data, categories).slice(0, 1000), [data, categories])
  if (!G || !data.length) return emptyState(emptyLabel, height ?? 220)

  const a = active != null ? dots[active] : null
  const ad = a ? data[a.i] : null
  const rank = a && active != null ? active - start[a.g] + 1 : 0
  const live = a && ad ? `${ad.label}: ${fmt(ad.value)}${names[a.g] ? `, ${names[a.g]}` : ''}, ${rank} of ${members[a.g].length} in value order.` : ''
  const showLegend = legend && cats.length > 0
  const catLabel = ad?.category != null ? catOf.get(ad.category)?.label : undefined

  const medianMark = (g: number) => {
    const m = medians[g]
    if (m == null) return null
    const p = scale(m)
    const halfSpan = Math.max(8, Math.min(horizontal ? rowH / 2 - 3 : band.step / 2 - 3, fit.reach + 5))
    const mid = horizontal ? headH + rowH * (g + 0.5) : band(g) + band.step / 2
    return horizontal ? (
      <line key={`m${g}`} x1={crisp(p)} x2={crisp(p)} y1={mid - halfSpan} y2={mid + halfSpan} stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" opacity={0.85} />
    ) : (
      <line key={`m${g}`} x1={mid - halfSpan} x2={mid + halfSpan} y1={crisp(p)} y2={crisp(p)} stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" opacity={0.85} />
    )
  }

  const dotsSvg = (
    <g>
      {dots.map((d, k) => {
        const c = data[d.i].category
        const dim = lg.active != null && c !== lg.active
        const [cx, cy] = horizontal ? [d.along, d.across] : [d.across, d.along]
        return (
          <circle
            key={d.i}
            cx={cx}
            cy={cy}
            r={fit.r}
            fill={d.color}
            fillOpacity={dim ? 0.18 : active === k ? 1 : 0.82}
            className="anim-fade"
            style={{ animationDelay: `${d.g * 70 + Math.min(240, (k - start[d.g]) * 2)}ms`, transition: 'fill-opacity 160ms' }}
          />
        )
      })}
      {a && (
        <g>
          <circle cx={horizontal ? a.along : a.across} cy={horizontal ? a.across : a.along} r={fit.r + 5} fill={tint(a.color, 18)} />
          <circle cx={horizontal ? a.along : a.across} cy={horizontal ? a.across : a.along} r={fit.r + 1} fill={a.color} stroke="var(--surface)" strokeWidth={1.75} />
        </g>
      )}
    </g>
  )

  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      {showLegend && (
        <ChartLegend
          className="mb-3"
          items={cats.map((c) => ({ id: c.id, label: c.label, color: c.color, mark: 'dot' }))}
          active={lg.active}
          hidden={lg.hidden}
          onHover={lg.setActive}
          onToggle={lg.toggle}
        />
      )}
      <div
        ref={ref}
        {...bind}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          if (dots.length && e.target === e.currentTarget && e.currentTarget.matches(':focus-visible')) setKey((k) => k ?? start[Math.max(0, members.findIndex((m) => m.length))])
        }}
        onBlur={() => setKey(null)}
        role="group"
        aria-label={`${ariaLabel}. ${total} observations in ${G} group${G === 1 ? '' : 's'}. Use the arrow keys to read each dot.`}
        className={cn('relative w-full', PLOT_FOCUS)}
        style={{ height: H, ...bind.style }}
      >
        {width > 0 && horizontal && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {showLegend && exportLegend(cats.map((c) => ({ label: c.label, color: c.color })))}
            {names.map((g, k) => (
              <rect key={g + k} x={0} y={headH + rowH * k + 1} width={width} height={Math.max(0, rowH - 2)} rx={8} fill={a?.g === k ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
            ))}
            {gridX(xs, headH, headH + rowH * G)}
            {names.slice(1).map((_, k) => (
              <line key={k} x1={hx0} x2={hx1} y1={crisp(headH + rowH * (k + 1))} y2={crisp(headH + rowH * (k + 1))} stroke="var(--border)" />
            ))}
            {showMedian && (
              <text x={width - 4} y={13} textAnchor="end" className="fill-fg-4 text-[10.5px]">
                Median
              </text>
            )}
            {reference && (
              <g>
                <line x1={crisp(xs(reference.value))} x2={crisp(xs(reference.value))} y1={headH - 4} y2={headH + rowH * G} stroke="var(--fg-3)" strokeDasharray="5 3" />
                {reference.label && (
                  <text x={xs(reference.value)} y={13} textAnchor="middle" className="fill-fg-2 text-[11px] font-medium">
                    {reference.label}
                  </text>
                )}
              </g>
            )}
            {names.map((g, k) => {
              const cy = headH + rowH * (k + 0.5)
              const on = a?.g === k
              return (
                <g key={g + k}>
                  <text x={8} y={cy + (showN ? -1 : 4)} className={cn('text-[12.5px]', on ? 'fill-fg font-medium' : 'fill-fg-2')}>
                    {fitLabel(g, labelW + 1, 12.5, 500)}
                  </text>
                  {showN && (
                    <text x={8} y={cy + 13} className="num fill-fg-4 text-[10.5px]">
                      n = {f.number(members[k].length)}
                    </text>
                  )}
                  {showMedian && medians[k] != null && (
                    <text x={width - 4} y={cy + 4} textAnchor="end" className={cn('num text-[11.5px] font-semibold', on ? 'fill-fg' : 'fill-fg-2')}>
                      {fmt(medians[k]!)}
                    </text>
                  )}
                </g>
              )
            })}
            {dotsSvg}
            {showMedian && names.map((_, g) => medianMark(g))}
            <AxisX y={H - 7} labels={xs.ticks.map((t) => ({ x: xs(t), text: tfmt(t) }))} minGap={14} />
          </svg>
        )}

        {width > 0 && !horizontal && (
          <svg width={width} height={H} className="block overflow-visible" aria-hidden>
            {showLegend && exportLegend(cats.map((c) => ({ label: c.label, color: c.color })))}
            {names.map((g, k) => (
              <rect key={g + k} x={band(k) + 3} y={0} width={Math.max(0, band.step - 6)} height={H} rx={8} fill={a?.g === k ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
            ))}
            <AxisY scale={ys} x0={padL} x1={width} format={tfmt} />
            {showMedian && (
              <text x={padL - 10} y={13} textAnchor="end" className="fill-fg-4 text-[10.5px]">
                Median
              </text>
            )}
            {reference && (
              <g>
                <line x1={padL} x2={width} y1={crisp(ys(reference.value))} y2={crisp(ys(reference.value))} stroke="var(--fg-3)" strokeDasharray="5 3" />
                {reference.label && (
                  <text x={width - 2} y={ys(reference.value) - 6} textAnchor="end" className="fill-fg-2 text-[11px] font-medium" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
                    {reference.label}
                  </text>
                )}
              </g>
            )}
            {dotsSvg}
            {showMedian && names.map((_, g) => medianMark(g))}
            {showMedian &&
              medians.map((m, k) =>
                m != null ? (
                  <text key={k} x={band(k) + band.step / 2} y={13} textAnchor="middle" className={cn('num text-[11.5px] font-semibold', a?.g === k ? 'fill-fg' : 'fill-fg-2')}>
                    {fmt(m)}
                  </text>
                ) : null,
              )}
            <AxisX y={H - axisH + 18} labels={names.map((g, k) => ({ x: band(k) + band.step / 2, text: fitLabel(g, band.step - 8, 11) }))} minGap={4} charWidth={5.6} />
            {showN &&
              members.map((m, k) => (
                <text key={k} x={band(k) + band.step / 2} y={H - axisH + 33} textAnchor="middle" className="num fill-fg-4 text-[10.5px]">
                  n = {f.number(m.length)}
                </text>
              ))}
          </svg>
        )}

        {a && ad && width > 0 && (
          <ChartTooltip
            x={(horizontal ? a.along : a.across) + fit.r + 2}
            y={horizontal ? a.across : a.along}
            containerWidth={width}
            width={184}
            title={ad.label}
            rows={tipRows([
              { label: valueLabel, value: fmt(ad.value), color: a.color },
              ...(names[a.g] ? [{ label: 'Group', value: names[a.g], strong: false }] : []),
              ...(catLabel ? [{ label: 'Category', value: catLabel, strong: false }] : []),
              { label: 'Rank in group', value: `${rank} of ${members[a.g].length}`, strong: false },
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
          { key: 'label', label: 'Observation' },
          { key: 'group', label: 'Group' },
          ...(categories ? [{ key: 'category', label: 'Category' }] : []),
          { key: 'value', label: valueLabel, format: (v: unknown) => fmt(v as number) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
