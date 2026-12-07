import { useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { extent, formatter, linearScale, usePointerHover, type LinearScale } from './core'
import { curvePath, nearestIndex, runsOf, tableColumns, valueFormat, xModel, xText, type ChartUnit, type Pt, type XValue } from './util-a'
import { PLOT_FOCUS, clamp, crisp, emptyState, fitLabel, ink, signedPct, textW, tint, useFontsReady } from './util-b'

export interface SmallMultiplesSeries {
  id: string
  label: string
  /** One value per x position; `null` leaves a gap. */
  values: (number | null | undefined)[]
  color?: string
}

export interface SmallMultiplesProps {
  /** X positions shared by every panel: dates are spaced by time, strings and numbers evenly. */
  x: XValue[]
  series: SmallMultiplesSeries[]
  /** `shared`: one y scale for all panels, so heights compare. `independent`: each panel fits its own range, so shapes compare. */
  scale?: 'shared' | 'independent'
  /** Fixed column count; by default as many as fit `minPanelWidth`. */
  columns?: number
  minPanelWidth?: number
  /** Height of each panel's plot area, px (the header and x labels add about 56 px). */
  panelHeight?: number
  /** Fill under each panel's own line. */
  area?: boolean
  /** Draw the other series faintly behind each panel's line. */
  context?: boolean
  /** What the change chip compares the shown value with: the first value, or the one before it. */
  change?: 'first' | 'previous'
  /** Whether a rise is good (`up`, green) or bad (`down`, red). */
  positive?: 'up' | 'down'
  /** Panel order: as given, or by the last value (largest first). */
  sort?: 'none' | 'last'
  /** Force each value axis to include zero. */
  zero?: boolean
  /** Colour for every panel's line, unless a series sets its own. */
  color?: string
  unit?: ChartUnit
  locale?: string
  currency?: string
  /** Overrides every value label. */
  format?: (v: number) => string
  dateFormat?: Intl.DateTimeFormatOptions
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

/**
 * Grid for `count` panels across `width` px: as many columns of at least
 * `minPanelWidth` as fit (at least one, never more than `count`), or exactly
 * `columns` when given. Returns the columns, rows and each panel's width.
 */
// oxlint-disable-next-line react/only-export-components -- layout helper exported with its chart (public API)
export function smallMultiplesGrid(count: number, width: number, minPanelWidth = 200, gap = 20, columns?: number): { cols: number; rows: number; panelW: number } {
  if (count <= 0 || width <= 0) return { cols: 1, rows: 0, panelW: Math.max(0, width) }
  const fit = Math.floor((width + gap) / (Math.max(1, minPanelWidth) + gap))
  const cols = clamp(Math.round(columns ?? fit), 1, count)
  return { cols, rows: Math.ceil(count / cols), panelW: Math.max(0, (width - gap * (cols - 1)) / cols) }
}

/**
 * The value at index `i` (or the last defined value when `i` is null) and its
 * change against the first defined value or the defined value just before it.
 * `ratio` is null when the base is zero or missing.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function seriesChange(values: (number | null | undefined)[], i: number | null = null, mode: 'first' | 'previous' = 'first') {
  const ok = (v: number | null | undefined): v is number => v != null && Number.isFinite(v)
  let at = i
  if (at == null) {
    at = -1
    for (let k = values.length - 1; k >= 0; k--)
      if (ok(values[k])) {
        at = k
        break
      }
  }
  const value = at >= 0 && ok(values[at]) ? values[at] : null
  let baseAt = -1
  if (mode === 'first') baseAt = values.findIndex(ok)
  else
    for (let k = (at ?? 0) - 1; k >= 0; k--)
      if (ok(values[k])) {
        baseAt = k
        break
      }
  const base = baseAt >= 0 && baseAt !== at ? (values[baseAt] as number) : null
  const delta = value != null && base != null ? value - base : null
  const ratio = delta != null && base ? delta / Math.abs(base) : null
  return { index: at, value, baseIndex: base != null ? baseAt : -1, base, delta, ratio }
}

/** Flat rows for CSV export or a data table: one row per x position, one column per series. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function smallMultiplesToRows(x: XValue[], series: Pick<SmallMultiplesSeries, 'label' | 'values'>[]): Record<string, unknown>[] {
  return x.map((v, i) => ({ x: xText(v), ...Object.fromEntries(series.map((s) => [s.label, s.values[i] ?? null])) }))
}

const finite = (vs: (number | null | undefined)[]) => vs.filter((v): v is number => v != null && Number.isFinite(v))

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

/**
 * Small multiples: one small line (or area) panel per series in a responsive
 * grid, so a dozen series stay readable where one crowded chart would not. Each
 * panel carries its name, its latest value and a change chip, with the other
 * series drawn faintly behind as context. The y scale is shared (heights
 * compare) or independent (shapes compare; context lines are then rescaled to
 * each panel's range).
 *
 * Data: `x: (Date | string | number)[]` and `series: { id, label, values: (number | null)[] }[]`.
 *
 * Interaction: hovering any panel moves one crosshair through every panel at the
 * same x, and each header switches to the value and change there; the hovered
 * panel's series lights up in the other panels' context. With the plot focused,
 * Left / Right step along x, Up / Down move between panels, Esc clears.
 * Comfortable size: 2–24 panels of up to a few hundred points.
 */
export function SmallMultiples({
  x,
  series,
  scale = 'shared',
  columns,
  minPanelWidth = 200,
  panelHeight = 84,
  area = true,
  context = true,
  change = 'first',
  positive = 'up',
  sort = 'none',
  zero = false,
  color = 'var(--accent)',
  unit = 'number',
  locale,
  currency,
  format,
  dateFormat,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Small multiples',
}: SmallMultiplesProps) {
  useFontsReady()
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const n = x.length
  const shared = scale === 'shared'

  const panels = useMemo(() => {
    const list = series.map((s) => ({ ...s, values: s.values.slice(0, n), color: s.color ?? color }))
    if (sort === 'last') list.sort((a, b) => (seriesChange(b.values).value ?? -Infinity) - (seriesChange(a.values).value ?? -Infinity))
    return list
  }, [series, n, color, sort])
  const P = panels.length
  const all = panels.flatMap((s) => finite(s.values))
  const vf = valueFormat(f, unit, all, format)
  const empty = !n || !all.length

  /* ---------- geometry ---------- */
  const gapX = 20
  const gapY = 18
  const headH = 44
  const footH = 18
  const panelH = headH + panelHeight + footH
  const grid = smallMultiplesGrid(P, width, minPanelWidth, gapX, columns)
  const H = grid.rows * panelH + Math.max(0, grid.rows - 1) * gapY

  const sharedDomain = extent(all)
  const domainOf = (vals: number[]): [number, number] => {
    const [a, b] = shared ? sharedDomain : extent(vals)
    return [a, b]
  }
  const scales: LinearScale[] = panels.map((s) => linearScale(domainOf(finite(s.values)), [headH + panelHeight, headH + 4], { zero, ticks: 3 }))
  const tickText = (sc: LinearScale) => vf.axis(sc.ticks)
  const padOf = (p: number) => {
    const sc = scales[p]
    if (shared && p % grid.cols !== 0) return 0
    const t = tickText(sc)
    return Math.max(...sc.ticks.map((v) => textW(t(v), 10, 400, true))) + 8
  }
  const pads = panels.map((_, p) => padOf(p))
  const origin = (p: number) => ({ x: (p % grid.cols) * (grid.panelW + gapX), y: Math.floor(p / grid.cols) * (panelH + gapY) })
  const xms = panels.map((_, p) => xModel(x, pads[p] + 3, Math.max(pads[p] + 10, grid.panelW - 6), f, { dateFormat }))

  /* ---------- interaction ---------- */
  const { point, bind, clear } = usePointerHover<HTMLDivElement>()
  const [key, setKey] = useState<{ i: number; p: number } | null>(null)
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

  let hover: { i: number; p: number } | null = null
  if (point && !empty && P) {
    const col = clamp(Math.floor((point.x + gapX / 2) / (grid.panelW + gapX)), 0, grid.cols - 1)
    const row = clamp(Math.floor((point.y + gapY / 2) / (panelH + gapY)), 0, Math.max(0, grid.rows - 1))
    const p = Math.min(P - 1, row * grid.cols + col)
    const o = origin(p)
    hover = { p, i: nearestIndex(xms[p].pos, point.x - o.x) }
  }
  const cur = hover ?? (key && key.i < n && key.p < P ? key : null)
  const idx = cur?.i ?? null

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (empty || !P) return
    const k = cur ?? { i: n - 1, p: 0 }
    let next: { i: number; p: number } | null
    if (e.key === 'ArrowRight') next = cur ? { ...k, i: Math.min(n - 1, k.i + 1) } : k
    else if (e.key === 'ArrowLeft') next = cur ? { ...k, i: Math.max(0, k.i - 1) } : k
    else if (e.key === 'ArrowDown') next = cur ? { ...k, p: Math.min(P - 1, k.p + 1) } : k
    else if (e.key === 'ArrowUp') next = cur ? { ...k, p: Math.max(0, k.p - 1) } : k
    else if (e.key === 'Home') next = { ...k, i: 0 }
    else if (e.key === 'End') next = { ...k, i: n - 1 }
    else if (e.key === 'Escape') next = null
    else return
    e.preventDefault()
    clear()
    setKey(next)
  }

  const tableRows = useMemo(() => smallMultiplesToRows(x, series).slice(0, 500), [x, series])
  if (!P) return emptyState(emptyLabel, 200)

  const xl = (i: number) => xms[0]?.label(i) ?? ''
  const focus = cur ? panels[cur.p] : null
  const fc = focus ? seriesChange(focus.values, cur!.i, change) : null
  const live =
    focus && fc && cur
      ? `${xl(cur.i)}. ${focus.label} ${fc.value != null ? vf.value(fc.value) : 'no value'}${fc.ratio != null ? `, ${signedPct(f, fc.ratio)} ${change === 'first' ? `since ${xl(fc.baseIndex)}` : 'on the previous point'}` : ''}. Panel ${cur.p + 1} of ${P}.`
      : ''
  const good = (r: number) => (positive === 'up' ? r >= 0 : r <= 0)

  return (
    <figure aria-label={ariaLabel} className={cn('w-full select-none', className)}>
      <div
        ref={ref}
        {...bind}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          if (!empty && e.target === e.currentTarget && e.currentTarget.matches(':focus-visible')) setKey((k) => k ?? { i: n - 1, p: 0 })
        }}
        onBlur={() => setKey(null)}
        role="group"
        aria-label={`${ariaLabel}. ${P} panels${empty ? '' : `, ${xl(0)} to ${xl(n - 1)}`}, ${shared ? 'one shared scale' : 'each on its own scale'}. Use the arrow keys: left and right move in time, up and down between panels.`}
        className={cn('relative w-full', PLOT_FOCUS)}
        style={{ height: Math.max(H, 120), ...bind.style }}
      >
        {width > 0 && (
          <svg width={width} height={Math.max(H, 120)} className="block overflow-visible" aria-hidden>
            <defs>
              {panels.map((s, p) => (
                <clipPath key={s.id} id={`${uid}-c${p}`}>
                  <rect x={pads[p] - 2} y={headH - 2} width={Math.max(0, grid.panelW - pads[p] + 4)} height={panelHeight + 6} className="anim-grow-x" style={{ transformBox: 'fill-box' }} />
                </clipPath>
              ))}
            </defs>
            {panels.map((s, p) => {
              const o = origin(p)
              const ys = scales[p]
              const xm = xms[p]
              const t = tickText(ys)
              const x0 = pads[p]
              const x1 = grid.panelW
              const top = headH
              const bottom = headH + panelHeight
              const on = cur?.p === p
              const ch = seriesChange(s.values, idx, change)
              const lastI = seriesChange(s.values).index
              const pt = (i: number, v: number): Pt => [xm.pos[i], ys(v)]
              const own = runsOf(s.values)
              const ownLo = ys.domain[0]
              const ownHi = ys.domain[1]
              const chipText = ch.ratio != null ? signedPct(f, ch.ratio) : null
              const chipW = chipText ? textW(chipText, 10.5, 600, true) + 12 : 0
              const chipC = ch.ratio == null || ch.ratio === 0 ? 'var(--fg-3)' : good(ch.ratio) ? 'var(--green)' : 'var(--red)'
              const titleW = Math.max(20, x1 - chipW - 8)
              return (
                <g key={s.id} transform={`translate(${o.x},${o.y})`}>
                  <rect x={-6} y={-6} width={grid.panelW + 12} height={panelH + 8} rx={10} fill={on ? 'var(--surface-3)' : 'transparent'} style={{ transition: 'fill .12s' }} />
                  {/* header */}
                  <text x={0} y={12} className={cn('text-[12px] font-medium', on ? 'fill-fg' : 'fill-fg-2')}>
                    {fitLabel(s.label, titleW, 12, 500)}
                  </text>
                  {chipText && (
                    <g>
                      <rect x={x1 - chipW} y={1} width={chipW} height={16} rx={8} fill={tint(chipC, 14)} />
                      <text x={x1 - chipW / 2} y={12.5} textAnchor="middle" className="num text-[10.5px] font-semibold" fill={ink(chipC, 80)}>
                        {chipText}
                      </text>
                    </g>
                  )}
                  <text x={0} y={34} className="num fill-fg text-[16px] font-semibold">
                    {ch.value != null ? vf.short(ch.value) : '–'}
                  </text>
                  {/* grid */}
                  {ys.ticks.map((v, k) => (
                    <g key={k}>
                      <line x1={x0} x2={x1} y1={crisp(ys(v))} y2={crisp(ys(v))} stroke={k === 0 ? 'var(--border-strong)' : 'var(--border)'} strokeDasharray={k === 0 ? undefined : '2 4'} />
                      {(!shared || p % grid.cols === 0) && (
                        <text x={x0 - 6} y={ys(v) + 3.5} textAnchor="end" className="num fill-fg-4 text-[10px]">
                          {t(v)}
                        </text>
                      )}
                    </g>
                  ))}
                  <g clipPath={`url(#${uid}-c${p})`}>
                    {/* context */}
                    {context &&
                      panels.map((c, q) => {
                        if (q === p) return null
                        const cv = finite(c.values)
                        if (!cv.length) return null
                        const [clo, chi] = shared ? [0, 0] : extent(cv)
                        const map = (v: number) => (shared ? v : chi === clo ? (ownLo + ownHi) / 2 : ownLo + ((v - clo) / (chi - clo)) * (ownHi - ownLo))
                        const lit = cur != null && cur.p === q
                        return runsOf(c.values).map((run, r) =>
                          run.length > 1 ? (
                            <path
                              key={`${c.id}-${r}`}
                              d={curvePath(
                                run.map((d) => pt(d.i, map(d.v))),
                                'linear',
                              )}
                              fill="none"
                              stroke={lit ? c.color : 'var(--fg)'}
                              strokeOpacity={lit ? 0.55 : 0.09}
                              strokeWidth={lit ? 1.5 : 1}
                              strokeLinejoin="round"
                            />
                          ) : null,
                        )
                      })}
                    {/* own series */}
                    {own.map((run, r) => {
                      const pts = run.map((d) => pt(d.i, d.v))
                      if (run.length === 1) return <circle key={r} cx={pts[0][0]} cy={pts[0][1]} r={2.5} fill={s.color} />
                      return (
                        <g key={r}>
                          {area && <path d={`${curvePath(pts, 'linear')}L${pts[pts.length - 1][0]},${bottom}L${pts[0][0]},${bottom}Z`} fill={tint(s.color, on ? 20 : 13)} />}
                          <path d={curvePath(pts, 'linear')} fill="none" stroke={s.color} strokeWidth={on ? 2.25 : 1.75} strokeLinejoin="round" strokeLinecap="round" />
                        </g>
                      )
                    })}
                  </g>
                  {lastI >= 0 && idx == null && (
                    <circle cx={xm.pos[lastI]} cy={ys(s.values[lastI] as number)} r={3} fill={s.color} stroke="var(--surface)" strokeWidth={1.5} className="anim-fade" style={{ animationDelay: '600ms' }} />
                  )}
                  {/* crosshair */}
                  {idx != null && (
                    <g>
                      <line x1={crisp(xm.pos[idx])} x2={crisp(xm.pos[idx])} y1={top} y2={bottom} stroke="var(--fg-3)" strokeOpacity={on ? 0.9 : 0.5} />
                      {ch.value != null && <circle cx={xm.pos[idx]} cy={ys(ch.value)} r={on ? 4.25 : 3.25} fill={s.color} stroke="var(--surface)" strokeWidth={1.75} />}
                    </g>
                  )}
                  {/* x labels */}
                  {n === 0 ? null : idx == null ? (
                    <>
                      <text x={xm.pos[0]} y={bottom + 14} textAnchor="start" className="fill-fg-4 text-[10px]">
                        {xm.label(0)}
                      </text>
                      {n > 1 && textW(xm.label(0), 10) + textW(xm.label(n - 1), 10) + 12 < x1 - x0 && (
                        <text x={xm.pos[n - 1]} y={bottom + 14} textAnchor="end" className="fill-fg-4 text-[10px]">
                          {xm.label(n - 1)}
                        </text>
                      )}
                    </>
                  ) : (
                    <text x={clamp(xm.pos[idx], x0 + textW(xm.label(idx), 10) / 2, Math.max(x0, x1 - textW(xm.label(idx), 10) / 2))} y={bottom + 14} textAnchor="middle" className={cn('text-[10px]', on ? 'fill-fg-2 font-medium' : 'fill-fg-3')}>
                      {xm.label(idx)}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        <div className="sr-only" aria-live="polite">
          {live}
        </div>
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows, vf.value)} rows={tableRows} />
    </figure>
  )
}
