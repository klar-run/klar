import { useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, usePlotPointer } from '../science/parts'
import { Readout } from './Readout'
import { useChartNav } from './interaction'
import { biNumbers, textW } from './util'
import { dateLabel, monthTicks, sgn } from './bi-b-util'

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/**
 * Fold a value into `bands` stacked horizon bands of `size` each: band k holds the part of
 * |v| between k·size and (k + 1)·size, signed like v; anything past the top band is clipped.
 *   horizonBands(0.25, 0.1, 3) → [0.1, 0.1, 0.05]
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function horizonBands(v: number, size: number, bands: number): number[] {
  const a = Math.abs(v)
  const s = v < 0 ? -1 : 1
  return Array.from({ length: bands }, (_, k) => s * Math.max(0, Math.min(size, a - k * size)) || 0)
}

/** Smallest of 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 (× 10ᵏ) at or above v. */
function niceBand(v: number) {
  if (!(v > 0)) return 1
  const e = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / e
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k >= f - 1e-9) ?? 10) * e
}

const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN)
const sd = (a: number[]) => {
  if (a.length < 2) return 0
  const m = mean(a)
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1))
}

/** Per-series summary used by the labels and sorting: trailing mean ("latest"), volatility (sd) and range. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function horizonStats(values: (number | null)[], latestWindow = 7) {
  const v = values.filter((x): x is number => x != null && Number.isFinite(x))
  const latest = mean(v.slice(-latestWindow))
  const prior = mean(v.slice(-latestWindow * 5, -latestWindow * 4))
  return { latest, prior, change: latest - prior, volatility: sd(v), min: Math.min(...v), max: Math.max(...v) }
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

export interface HorizonSeries {
  id: string
  name: string
  /** One value per date (null = missing). */
  values: (number | null)[]
}

export type HorizonSort = 'name' | 'latest' | 'volatility' | 'none'

export interface HorizonChartProps {
  series: HorizonSeries[]
  /** Shared ISO dates, one per value. */
  dates: string[]
  /** Number of folded bands (2–4). */
  bands?: 2 | 3 | 4
  /** `mirror` flips negatives up from the baseline; `offset` hangs them from the top of the row. */
  mode?: 'mirror' | 'offset'
  /** Value span of one band (default: a nice step covering the 98th percentile of |v|). */
  bandSize?: number
  rowHeight?: number
  /** Initial sort (the header buttons change it). */
  sort?: HorizonSort
  /** Trailing window (in periods) behind the "latest" figure and sort. */
  latestWindow?: number
  /** Formats a value, e.g. `(v) => v.toFixed(1) + '%'`. */
  format?: (v: number) => string
  /** What a value means, e.g. "vs plan". */
  valueLabel?: string
  /** Heading of the label column, e.g. "Store". */
  rowNoun?: string
  positiveColor?: string
  negativeColor?: string
  locale?: string
  className?: string
  ariaLabel?: string
}

const LABEL_W = 132
const VALUE_W = 60
const SPARK_W = 64
const VOL_W = 44
const HEAD_H = 30
const AXIS_H = 26

/**
 * Horizon chart: many series in tight rows, each folded into 2–4 bands whose colour
 * deepens with magnitude, positives in blue and negatives in red (mirrored up from the
 * baseline or offset down from the top). A shared time axis runs underneath; a scrub
 * line crosses every row and prints each row's value where it cuts. Row labels carry
 * the trailing "latest" value and a 13-week sparkline; the header sorts rows by name,
 * latest value or volatility.
 * Data: `series: { id, name, values }[]` aligned with `dates: string[]`.
 *
 * Interaction: hover, tap or drag to scrub; Tab to the chart, then ←/→ move in time
 * (Home/End), ↑/↓ move between rows, Esc clears. Comfortable with 10–60 rows of up to
 * ~2,000 periods each (draws a few hundred SVG paths).
 */
export function HorizonChart({
  series,
  dates,
  bands = 3,
  mode = 'mirror',
  bandSize,
  rowHeight = 22,
  sort: sortIn = 'none',
  latestWindow = 7,
  format: formatIn,
  valueLabel = '',
  rowNoun = 'Series',
  positiveColor = 'var(--blue)',
  negativeColor = 'var(--red)',
  locale,
  className,
  ariaLabel,
}: HorizonChartProps) {
  const [ref, { width }] = useMeasure()
  const legendRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const nums = biNumbers(locale)
  const format = formatIn ?? ((v: number) => sgn(v, (a) => nums.fixed(a, 1)))
  const [sort, setSort] = useState<{ key: HorizonSort; desc: boolean }>({ key: sortIn, desc: sortIn !== 'name' })
  const [hover, setHover] = useState<{ t: number; r: number } | null>(null)

  const T = dates.length
  const B = Math.max(2, Math.min(4, bands))
  const stats = useMemo(() => series.map((s) => horizonStats(s.values, latestWindow)), [series, latestWindow])
  const size = useMemo(() => {
    if (bandSize) return bandSize
    const abs: number[] = []
    for (const s of series) for (const v of s.values) if (v != null && Number.isFinite(v)) abs.push(Math.abs(v))
    abs.sort((a, b) => a - b)
    const q = abs[Math.floor(abs.length * 0.97)] ?? 1
    return niceBand(q / B)
  }, [series, bandSize, B])

  const order = useMemo(() => {
    const idx = series.map((_, i) => i)
    const dir = sort.desc ? -1 : 1
    if (sort.key === 'name') idx.sort((a, b) => dir * series[a].name.localeCompare(series[b].name, locale))
    else if (sort.key === 'latest') idx.sort((a, b) => dir * (stats[a].latest - stats[b].latest))
    else if (sort.key === 'volatility') idx.sort((a, b) => dir * (stats[a].volatility - stats[b].volatility))
    return idx
  }, [series, stats, sort, locale])
  const rowOf = useMemo(() => {
    const m = new Array<number>(series.length)
    order.forEach((s, r) => (m[s] = r))
    return m
  }, [order, series.length])

  /* geometry */
  const rh = rowHeight
  const gap = 2
  const plotX = LABEL_W
  const pw = Math.max(40, width - LABEL_W - VALUE_W - SPARK_W - VOL_W - 16)
  const plotTop = HEAD_H
  const plotH = series.length * (rh + gap) - gap
  const svgH = plotTop + plotH + AXIS_H
  const x = (t: number) => plotX + (T > 1 ? (t / (T - 1)) * pw : pw / 2)
  const rowY = (r: number) => plotTop + r * (rh + gap)

  const tone = (neg: boolean, k: number) => `color-mix(in oklab, ${neg ? negativeColor : positiveColor} ${Math.round(B === 1 ? 100 : 30 + (k / (B - 1)) * 70)}%, var(--surface-2))`

  /* band paths per series (geometry local to the row: y from 0 at the top to rh) */
  const paths = useMemo(() => {
    if (!width) return [] as { pos: string[]; neg: string[] }[]
    const xs = Array.from({ length: T }, (_, t) => (T > 1 ? (t / (T - 1)) * pw : pw / 2))
    return series.map((s) => {
      const pos: string[] = []
      const neg: string[] = []
      for (let k = 0; k < B; k++) {
        for (const sign of [1, -1]) {
          let d = ''
          let open = false
          let lastX = 0
          const base = sign < 0 && mode === 'offset' ? 0 : rh
          for (let t = 0; t < T; t++) {
            const v = s.values[t]
            const h = v != null && Number.isFinite(v) && sign * v > 0 ? (Math.max(0, Math.min(size, Math.abs(v) - k * size)) / size) * rh : 0
            const yv = sign < 0 && mode === 'offset' ? h : rh - h
            if (h > 0) {
              if (!open) {
                const x0 = t > 0 ? (xs[t - 1] + xs[t]) / 2 : xs[t]
                d += `M${x0.toFixed(1)},${base}L${xs[t].toFixed(1)},${yv.toFixed(1)}`
                open = true
              } else d += `L${xs[t].toFixed(1)},${yv.toFixed(1)}`
              lastX = xs[t]
            } else if (open) {
              const x1 = (lastX + xs[t]) / 2
              d += `L${x1.toFixed(1)},${base}Z`
              open = false
            }
          }
          if (open) d += `L${lastX.toFixed(1)},${base}Z`
          ;(sign > 0 ? pos : neg).push(d)
        }
      }
      return { pos, neg }
    })
  }, [series, width, pw, T, B, size, rh, mode])

  const ticks = monthTicks(dates, T > 1 ? pw / (T - 1) : pw, locale, 56)

  /* 13-period sparkline of weekly means for the label column */
  const sparks = useMemo(
    () =>
      series.map((s) => {
        const v = s.values.slice(-91)
        const wk: number[] = []
        for (let i = 0; i < v.length; i += 7) {
          const c = v.slice(i, i + 7).filter((q): q is number => q != null)
          if (c.length) wk.push(mean(c))
        }
        return wk
      }),
    [series],
  )
  const sparkMax = Math.max(1e-9, ...sparks.flat().map(Math.abs))

  const pointer = usePlotPointer<SVGSVGElement>(
    (px, py) => {
      if (px < plotX - 4 || px > plotX + pw + 4 || py < plotTop - 6 || py > plotTop + plotH + 4) return setHover(null)
      const t = Math.max(0, Math.min(T - 1, Math.round(((px - plotX) / pw) * (T - 1))))
      const r = Math.max(0, Math.min(series.length - 1, Math.floor((py - plotTop) / (rh + gap))))
      setHover({ t, r })
    },
    () => setHover(null),
  )
  const nav = useChartNav({
    count: T,
    cross: series.length,
    crossDown: true,
    onMove: (p) => setHover({ t: p.i, r: p.j }),
    onClear: () => setHover(null),
    start: hover ? { i: hover.t, j: hover.r } : { i: T - 1, j: 0 },
  })

  const hs = hover ? order[hover.r] : null
  const hv = hover && hs != null ? series[hs].values[hover.t] : null

  const label =
    ariaLabel ??
    `Horizon chart of ${series.length} ${rowNoun.toLowerCase()}${series.length === 1 ? '' : 's'} over ${T} periods${valueLabel ? `, ${valueLabel}` : ''}; ${B} bands of ${nums.fixed(size, 1)} each, blue above zero and red below`

  const sortBtn = (key: HorizonSort, text: string, align: 'left' | 'right' = 'left') => {
    const on = sort.key === key
    return (
      <button
        type="button"
        onClick={() => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' }))}
        className={cn(
          'inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition-colors hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent',
          on ? 'text-fg' : 'text-fg-3',
          align === 'right' && 'flex-row-reverse',
        )}
        aria-pressed={on}
        aria-label={`Sort by ${key === 'volatility' ? 'volatility' : text}${on ? (sort.desc ? ', descending' : ', ascending') : ''}`}
      >
        {text}
        {on ? sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" /> : <span className="size-3" />}
      </button>
    )
  }

  /* inline value labels at the scrub line: right of it, or left near the end */
  const flip = hover ? x(hover.t) > plotX + pw - 54 : false

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height: svgH + 34 }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {/* sortable header */}
      <div ref={headRef} className="absolute inset-x-0 top-0 flex h-[26px] items-center" data-export="skip">
        <div style={{ width: LABEL_W }} className="-ml-1.5 flex items-center">
          {sortBtn('name', rowNoun)}
        </div>
        <div className="flex-1" />
        <div className="flex items-center" style={{ width: VALUE_W + SPARK_W + VOL_W + 16 }}>
          <div className="flex justify-end" style={{ width: VALUE_W + 12 }}>
            {sortBtn('latest', 'Latest', 'right')}
          </div>
          <div className="text-center text-[11px] text-fg-4" style={{ width: SPARK_W + 4 }}>
            13 wk
          </div>
          <div className="-mr-1.5 flex flex-1 justify-end">{sortBtn('volatility', 'σ', 'right')}</div>
        </div>
      </div>

      {width > 0 && (
        <svg width={width} height={svgH} className="block overflow-visible" {...pointer}>
          {/* header date over the scrub */}
          {hover && (
            <g pointerEvents="none">
              {(() => {
                const t = dateLabel(dates[hover.t], 'weekday', locale)
                const w = textW(t, 10.5, 600) + 16
                const left = Math.max(plotX, Math.min(plotX + pw - w, x(hover.t) - w / 2))
                return (
                  <g transform={`translate(${left},${plotTop - 22})`}>
                    <rect width={w} height={18} rx={9} fill="var(--fg)" />
                    <text x={w / 2} y={12.5} textAnchor="middle" className="num text-[10.5px] font-semibold" fill="var(--surface)">
                      {t}
                    </text>
                  </g>
                )
              })()}
            </g>
          )}

          {/* rows */}
          {series.map((s, si) => {
            const r = rowOf[si]
            const st = stats[si]
            const hot = hover?.r === r
            const sp = sparks[si]
            const sx = (k: number) => plotX + pw + 22 + VALUE_W + (sp.length > 1 ? (k / (sp.length - 1)) * (SPARK_W - 10) : 0)
            const sy = (v: number) => rh / 2 - (v / sparkMax) * (rh / 2 - 3)
            const lastSp = sp[sp.length - 1] ?? 0
            return (
              <g key={s.id} style={{ transform: `translateY(${rowY(r)}px)`, transition: 'transform 420ms cubic-bezier(.2,.7,.2,1)' }}>
                {hot && <rect x={-6} y={-1} width={width + 6} height={rh + 2} rx={5} fill="color-mix(in oklab, var(--fg) 4%, transparent)" />}
                <text x={0} y={rh / 2 + 4} className={cn('text-[12px]', hot ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                  {clip(s.name, LABEL_W - 12)}
                </text>
                <rect x={plotX} y={0} width={pw} height={rh} fill="var(--surface-2)" />
                <g transform={`translate(${plotX},0)`}>
                  {paths[si]?.pos.map((d, k) => (d ? <path key={`p${k}`} d={d} fill={tone(false, k)} /> : null))}
                  {paths[si]?.neg.map((d, k) => (d ? <path key={`n${k}`} d={d} fill={tone(true, k)} /> : null))}
                </g>
                {/* latest value */}
                <text x={plotX + pw + 12 + VALUE_W - 4} y={rh / 2 + 4} textAnchor="end" className="num text-[12px] font-semibold" fill={Number.isFinite(st.latest) ? (st.latest < 0 ? `color-mix(in oklab, ${negativeColor} 80%, var(--fg))` : `color-mix(in oklab, ${positiveColor} 75%, var(--fg))`) : 'var(--fg-3)'}>
                  {Number.isFinite(st.latest) ? format(st.latest) : '—'}
                </text>
                {/* sparkline */}
                {sp.length > 1 && (
                  <g>
                    <line x1={sx(0)} x2={sx(sp.length - 1)} y1={rh / 2} y2={rh / 2} stroke="var(--border-strong)" strokeDasharray="1 2" />
                    <path d={sp.map((v, k) => `${k ? 'L' : 'M'}${sx(k).toFixed(1)},${sy(v).toFixed(1)}`).join('')} fill="none" stroke="var(--fg-3)" strokeWidth={1.1} strokeLinejoin="round" />
                    <circle cx={sx(sp.length - 1)} cy={sy(lastSp)} r={2.2} fill={lastSp < 0 ? negativeColor : positiveColor} />
                  </g>
                )}
                <text x={width - 2} y={rh / 2 + 4} textAnchor="end" className={cn('num text-[11px]', sort.key === 'volatility' ? 'fill-fg-2' : 'fill-fg-3')}>
                  {nums.fixed(st.volatility, 1)}
                </text>
              </g>
            )
          })}

          {/* month separators over the bands */}
          {ticks.map((t) => (
            <line key={t.i} x1={x(t.i)} x2={x(t.i)} y1={plotTop} y2={plotTop + plotH} stroke="var(--surface)" strokeOpacity={t.major ? 0.9 : 0.5} strokeWidth={t.major ? 1.5 : 1} pointerEvents="none" />
          ))}

          {/* time axis */}
          <line x1={plotX} x2={plotX + pw} y1={plotTop + plotH + 4.5} y2={plotTop + plotH + 4.5} stroke="var(--border-strong)" />
          {ticks.map((t) => (
            <g key={t.i} transform={`translate(${x(t.i)},${plotTop + plotH + 4})`}>
              <line y1={0} y2={t.major ? 6 : 4} stroke={t.major ? 'var(--fg-3)' : 'var(--fg-4)'} />
              <text y={18} textAnchor="middle" className={cn('num text-[11px]', t.major ? 'fill-fg-2 font-medium' : 'fill-fg-3')}>
                {t.label}
              </text>
            </g>
          ))}

          {/* scrub */}
          {hover && (
            <g pointerEvents="none">
              <line x1={x(hover.t)} x2={x(hover.t)} y1={plotTop - 4} y2={plotTop + plotH + 4} stroke="var(--fg)" strokeWidth={1} />
              {series.map((s, si) => {
                const r = rowOf[si]
                const v = s.values[hover.t]
                const hot = hover.r === r
                return (
                  <text
                    key={s.id}
                    x={x(hover.t) + (flip ? -6 : 6)}
                    y={rowY(r) + rh / 2 + 3.8}
                    textAnchor={flip ? 'end' : 'start'}
                    className={cn('num text-[10.5px]', hot ? 'font-bold' : 'font-semibold')}
                    fill={hot ? 'var(--fg)' : 'var(--fg-2)'}
                    stroke="var(--surface)"
                    strokeWidth={3}
                    strokeOpacity={0.92}
                    paintOrder="stroke"
                  >
                    {v == null ? '—' : format(v)}
                  </text>
                )
              })}
              {nav.pos && <rect x={x(hover.t) - 4} y={rowY(hover.r) - 2} width={8} height={rh + 4} rx={3} fill="none" stroke="var(--accent)" strokeWidth={2} data-focus-ring="" />}
            </g>
          )}
        </svg>
      )}

      {/* band legend */}
      <div ref={legendRef} className="absolute bottom-0 flex h-[26px] items-center gap-5 text-[11px] text-fg-3" style={{ left: plotX }}>
        {[false, true].map((neg) => (
          <span key={String(neg)} className="inline-flex items-center gap-1.5">
            <span>{neg ? 'Below' : 'Above'}</span>
            <span className="inline-flex overflow-hidden rounded-[3px]">
              {Array.from({ length: B }, (_, k) => (
                <span key={k} className="h-2.5 w-5" style={{ background: tone(neg, k) }} />
              ))}
            </span>
            <span className="num">{format(neg ? -size : size)} per band</span>
          </span>
        ))}
        <span>{mode === 'mirror' ? 'Negatives mirrored up' : 'Negatives hang from the top'}</span>
        {valueLabel && <span>· {valueLabel}</span>}
      </div>

      {hover && hs != null && (
        <Readout
          x={x(hover.t)}
          y={rowY(hover.r)}
          containerWidth={width}
          containerHeight={svgH + 34}
          avoid={{ x0: x(hover.t) - 60, x1: x(hover.t) + 60, y0: rowY(hover.r) - 2, y1: rowY(hover.r) + rh + 2, cy: rowY(hover.r) + rh / 2 }}
          eyebrow={dateLabel(dates[hover.t], 'weekday', locale)}
          title={series[hs].name}
          headline={hv == null ? '—' : format(hv)}
          rows={[
            ...(hv != null
              ? [
                  {
                    label: 'Band',
                    value: `${Math.min(B, Math.floor(Math.abs(hv) / size) + 1)} of ${B}${Math.abs(hv) > B * size ? ' · clipped' : ''}`,
                    color: tone(hv < 0, Math.min(B - 1, Math.floor(Math.abs(hv) / size))),
                  },
                ]
              : []),
            { label: `Latest · ${latestWindow}-day mean`, value: format(stats[hs].latest) },
            { label: 'Change vs 4 weeks ago', value: format(stats[hs].change), muted: true },
            { label: 'Volatility (sd)', value: nums.fixed(stats[hs].volatility, 1), muted: true },
          ]}
          foot={valueLabel || undefined}
          width={210}
        />
      )}
      {nav.pos && hover && hs != null && (
        <div className="sr-only" aria-live="polite">
          {`${series[hs].name}, ${dateLabel(dates[hover.t], 'day', locale)}: ${hv == null ? 'no data' : format(hv)}`}
        </div>
      )}
      {width > 0 && <ExportMirror target={legendRef} />}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'series', label: rowNoun },
          { key: 'latest', label: `Latest (${latestWindow}-period mean)`, format: (v) => format(v as number) },
          { key: 'change', label: 'Change vs 4 weeks ago', format: (v) => sgn(v as number, (a) => nums.fixed(a, 1)) },
          { key: 'volatility', label: 'Volatility (sd)', format: (v) => nums.fixed(v as number, 1) },
          { key: 'min', label: 'Min', format: (v) => format(v as number) },
          { key: 'max', label: 'Max', format: (v) => format(v as number) },
        ]}
        rows={order.map((i) => ({ series: series[i].name, ...stats[i] }))}
      />
    </div>
  )
}

const clip = (s: string, max: number) => {
  if (textW(s, 12) <= max) return s
  while (s.length > 1 && textW(s + '…', 12) > max) s = s.slice(0, -1)
  return s + '…'
}

/** Flat long-format rows for CSV: one per series and date. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function horizonChartToRows(series: HorizonSeries[], dates: string[]) {
  return series.flatMap((s) => dates.map((date, t) => ({ series: s.name, date, value: s.values[t] ?? null })))
}
