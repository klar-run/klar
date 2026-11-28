import { useId, useMemo } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ChartTooltip, extent, formatter } from './core'
import { FOCUS_RING, boxesHit, clamp, crisp, fitTicks, ink, stepPathD, tableColumns, textW, useChartHover, valueFormat, xModel, xText, yScale, type Box, type ChartUnit, type Pt, type XValue } from './util-a'

export interface StepLineDatum {
  /** When the value changed. Dates are spaced in proportion to time. */
  x: XValue
  /** The value from this moment on (`after`) or up to this moment (`before`). */
  value: number
  /** Optional note for the readout, e.g. "Annual plan launched". */
  note?: string
}

export interface StepLineProps {
  /** Changes in time order. */
  data: StepLineDatum[]
  /** `after`: a value holds from its x until the next change. `before`: it holds up to its x. */
  mode?: 'after' | 'before'
  /** Extends the last step to this date (for example today). */
  until?: Date
  area?: boolean
  /** Dots where the value changes. */
  markers?: boolean
  /** Value printed at each change; `auto` keeps only the ones that fit without touching the line or each other. */
  valueLabels?: boolean | 'auto'
  zero?: boolean
  color?: string
  /** Name of the measure, shown above the axis and in the readout. */
  yLabel?: string
  height?: number
  unit?: ChartUnit
  locale?: string
  currency?: string
  format?: (v: number) => string
  dateFormat?: Intl.DateTimeFormatOptions
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Flat rows for CSV export or a data table. */
export function stepLineToRows(data: StepLineDatum[]): Record<string, unknown>[] {
  const notes = data.some((d) => d.note)
  return data.map((d) => ({ x: xText(d.x), value: d.value, ...(notes ? { note: d.note ?? '' } : {}) }))
}

/**
 * Step line for values that stay put and then jump: list prices, plan limits,
 * interest rates, stock levels. Each change gets a marker and, where there is
 * room, its value; hovering reads the value in force at that moment, how long
 * it held and how it changed from the one before.
 * Data: `{ x: Date | string | number, value, note? }[]` in time order.
 * Scale: comfortable to a few thousand changes; markers and labels switch off
 * on their own when steps get narrower than a few pixels.
 */
export function StepLine({
  data,
  mode = 'after',
  until,
  area = true,
  markers = true,
  valueLabels = 'auto',
  zero = false,
  color = 'var(--accent)',
  yLabel,
  height = 300,
  unit = 'number',
  locale,
  currency,
  format,
  dateFormat,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Step line chart',
}: StepLineProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width, height: h }] = useMeasure()
  const f = formatter(locale, currency)
  const rows = useMemo(() => data.filter((d) => d.value != null && isFinite(d.value)), [data])
  const n = rows.length
  const hover = useChartHover(n)
  const vals = rows.map((d) => d.value)
  const vf = valueFormat(f, unit, vals, format)
  const empty = n === 0

  /* ---- geometry ---- */
  const padT = (yLabel ? 24 : 10) + 12
  const padB = 28
  const [lo, hi] = extent(vals)
  const spread = hi - lo || Math.abs(hi) || 1
  const y = yScale(zero || empty ? [lo, hi] : [lo - spread * 0.12, hi + spread * 0.12], padT, Math.max(padT + 20, h - padB), { zero })
  const tick = vf.axis(y.ticks)
  const bottom = y.range[0]
  const x0 = crisp(Math.max(26, ...y.ticks.map((t) => textW(tick(t), 11))) + 12)
  const lastText = n ? vf.short(vals[n - 1]) : ''
  const x1 = Math.max(x0 + 10, width - 10)
  const xm = xModel(rows.map((d) => d.x), x0, x1, f, { dateFormat, until, inset: 8 })
  const endX = until && xm.time ? xm.at(until.getTime()) : n ? xm.pos[n - 1] : x0
  const startX = n ? xm.pos[0] : x0

  /* each value's horizontal run */
  const runs = rows.map((d, i) => {
    const a = mode === 'after' ? xm.pos[i] : i > 0 ? xm.pos[i - 1] : xm.pos[0]
    const b = mode === 'after' ? (i < n - 1 ? xm.pos[i + 1] : endX) : xm.pos[i]
    return { a, b, y: y(d.value) }
  })
  const pts: Pt[] = rows.map((d, i) => [xm.pos[i], y(d.value)])
  const linePts: Pt[] = n > 0 && mode === 'after' && endX > (pts[n - 1]?.[0] ?? 0) ? [...pts, [endX, pts[n - 1][1]]] : pts
  const d = stepPathD(linePts, mode)
  const dense = n > 1 && (endX - startX) / n < 7
  const changed = (i: number) => i === 0 || rows[i].value !== rows[i - 1].value
  /* where a value's marker sits: at the start of its run */
  const mark = (i: number): Pt => [mode === 'after' ? runs[i].a : runs[i].b, runs[i].y]

  /* ---- value labels: first candidate spot that touches neither the line nor another label ---- */
  const labels: { i: number; x: number; y: number; text: string }[] = []
  if (valueLabels !== false && !dense && !empty) {
    const obstacles: Box[] = []
    runs.forEach((r, i) => {
      obstacles.push({ x: r.a, y: r.y - 2, w: Math.max(0, r.b - r.a), h: 4 })
      if (i > 0) {
        const px = mode === 'after' ? r.a : runs[i - 1].b
        obstacles.push({ x: px - 2, y: Math.min(r.y, runs[i - 1].y), w: 4, h: Math.abs(r.y - runs[i - 1].y) })
      }
    })
    const placed: Box[] = []
    const order = [...rows.keys()].filter(changed).sort((p, q) => (q === n - 1 ? 1 : 0) - (p === n - 1 ? 1 : 0) || (p === 0 ? -1 : 0) - (q === 0 ? -1 : 0) || runs[q].b - runs[q].a - (runs[p].b - runs[p].a))
    for (const i of order) {
      const text = vf.short(rows[i].value)
      const w = textW(text, 11, 600) + 2
      const [mx, my] = mark(i)
      const r = runs[i]
      const mid = (r.a + r.b) / 2 - w / 2
      const spots: Box[] = [
        { x: mx + 6, y: my - 19, w, h: 13 },
        { x: mid, y: my - 19, w, h: 13 },
        { x: mx + 6, y: my + 6, w, h: 13 },
        { x: mid, y: my + 6, w, h: 13 },
        { x: mx - 6 - w, y: my - 19, w, h: 13 },
        { x: mx - 6 - w, y: my + 6, w, h: 13 },
      ]
      const spot = spots.find((b) => b.x >= x0 + 2 && b.x + b.w <= width && b.y >= 0 && b.y + b.h <= bottom - 2 && !obstacles.some((o) => boxesHit(b, o, 1)) && !placed.some((o) => boxesHit(b, o, 4)))
      if (spot) {
        placed.push(spot)
        labels.push({ i, x: spot.x, y: spot.y + 10.5, text })
      }
    }
  }

  /* ---- hover ---- */
  let idx: number | null = null
  if (!empty && hover.point) {
    const px = hover.point.x
    idx = mode === 'after' ? Math.max(0, runs.findLastIndex((r) => r.a <= px)) : (() => { const k = runs.findIndex((r) => r.b >= px); return k < 0 ? n - 1 : k })()
  } else if (!empty && hover.key) idx = hover.key.i
  const hr = idx != null ? runs[idx] : null
  const hd = idx != null ? rows[idx] : null
  const hx = hr ? clamp(hover.point?.x ?? (hr.a + hr.b) / 2, Math.min(hr.a, hr.b), Math.max(hr.a, hr.b)) : 0
  const prev = idx != null && idx > 0 ? rows[idx - 1].value : null
  const dur = (() => {
    if (idx == null || !xm.time) return null
    const a = mode === 'after' ? (rows[idx].x as Date).getTime() : idx > 0 ? (rows[idx - 1].x as Date).getTime() : null
    const b = mode === 'after' ? (idx < n - 1 ? (rows[idx + 1].x as Date).getTime() : until ? until.getTime() : null) : (rows[idx].x as Date).getTime()
    if (a == null || b == null || b <= a) return null
    const hours = (b - a) / 3600e3
    const [v, u] = hours < 48 ? [Math.round(hours), 'hour'] : hours < 24 * 120 ? [Math.round(hours / 24), 'day'] : hours < 24 * 365 * 2 ? [Math.round(hours / (24 * 30.44)), 'month'] : [Math.round((hours / (24 * 365.25)) * 10) / 10, 'year']
    try {
      return new Intl.NumberFormat(locale, { style: 'unit', unit: u as string, unitDisplay: 'long' }).format(v as number)
    } catch {
      return `${v} ${u}s`
    }
  })()
  const span = idx == null ? '' : mode === 'after' ? `${xm.label(idx)} – ${idx < n - 1 ? xm.label(idx + 1) : until && xm.time ? f.date(until, dateFormat ?? { month: 'short', day: 'numeric', year: 'numeric' }) : '…'}` : idx > 0 ? `${xm.label(idx - 1)} – ${xm.label(idx)}` : xm.label(idx)

  const tableRows = useMemo(() => stepLineToRows(rows).slice(0, 500), [rows])
  const summary = empty ? emptyLabel : `${n} changes from ${xm.label(0)} to ${xm.label(n - 1)}. Lowest ${vf.value(lo)}, highest ${vf.value(hi)}, latest ${lastText}.`

  return (
    <figure aria-label={ariaLabel} className={cn('flex w-full flex-col select-none', className)} style={{ height }}>
      <div ref={ref} role="img" aria-label={`${ariaLabel}. ${summary} Use arrow keys to read values.`} className={cn('relative min-h-0 flex-1', FOCUS_RING)} {...hover.bind}>
        {width > 0 && h > 0 && (
          <svg width={width} height={h} overflow="visible" className="block">
            <defs>
              <linearGradient id={`${uid}-fill`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.2} />
                <stop offset="1" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
              <clipPath id={`${uid}-wipe`}>
                <rect x={x0 - 8} y={0} width={width - x0 + 16} height={bottom + 2} className="anim-grow-x" style={{ transformBox: 'fill-box' }} />
              </clipPath>
            </defs>
            {yLabel && (
              <text x={0} y={11} className="fill-fg-3 text-[11px]">
                {yLabel}
              </text>
            )}
            <AxisY scale={y} x0={x0} x1={x1} format={tick} />

            {!empty && (
              <g clipPath={`url(#${uid}-wipe)`}>
                {area && n > 0 && <path d={`${d}V${bottom}H${linePts[0][0]}Z`} fill={`url(#${uid}-fill)`} />}
                {hr && <rect x={Math.min(hr.a, hr.b)} y={hr.y} width={Math.abs(hr.b - hr.a)} height={Math.max(0, bottom - hr.y)} fill={color} fillOpacity={0.1} />}
                <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" style={{ transition: 'd 320ms ease' }} />
                {hr && <line x1={hr.a} x2={hr.b} y1={hr.y} y2={hr.y} stroke={color} strokeWidth={3.5} strokeLinecap="round" />}
                {n === 1 && endX === startX && <circle cx={pts[0][0]} cy={pts[0][1]} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />}
                {markers &&
                  !dense &&
                  rows.map((_, i) => {
                    if (!changed(i)) return null
                    const [mx, my] = mark(i)
                    return <circle key={i} cx={mx} cy={my} r={idx === i ? 4.5 : 3.25} fill={idx === i ? color : 'var(--surface)'} stroke={idx === i ? 'var(--surface)' : color} strokeWidth={2} />
                  })}
              </g>
            )}
            {mode === 'after' && until && xm.time && n > 0 && (
              <g className="anim-fade" style={{ animationDelay: '700ms' }}>
                <circle cx={endX} cy={pts[n - 1][1]} r={3.25} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
              </g>
            )}
            <g className="anim-fade" style={{ animationDelay: '520ms' }}>
              {labels.map((l) => (
                <text key={l.i} x={l.x} y={l.y} className="num text-[11px] font-semibold" fill={l.i === idx ? 'var(--fg)' : ink(color, 70)}>
                  {l.text}
                </text>
              ))}
            </g>

            {hr && <line x1={crisp(hx)} x2={crisp(hx)} y1={hr.y} y2={bottom} stroke="var(--fg-3)" strokeDasharray="2 3" />}
            <AxisX labels={fitTicks(xm.ticks, 0, width)} y={bottom + 19} />
            {xm.time && xm.ticks.map((t, k) => <line key={k} x1={crisp(t.x)} x2={crisp(t.x)} y1={bottom} y2={bottom + 4} stroke="var(--border-strong)" />)}
          </svg>
        )}
        {empty && width > 0 && <div className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-3">{emptyLabel}</div>}
        {hd && hr && idx != null && (
          <ChartTooltip
            x={hx}
            y={clamp(hr.y - 8, 48, Math.max(48, h - 60))}
            containerWidth={width}
            width={200}
            title={span}
            rows={[
              { label: yLabel ?? 'Value', color, value: vf.value(hd.value) },
              ...(prev != null ? [{ label: 'Change', value: prev === hd.value ? '–' : `${hd.value > prev ? '+' : '−'}${vf.value(Math.abs(hd.value - prev))}${prev !== 0 ? ` (${f.delta(((hd.value - prev) / Math.abs(prev)) * 100, 1)}%)` : ''}`, strong: false }] : []),
              ...(dur ? [{ label: mode === 'after' && idx === n - 1 ? 'In force for' : 'Held for', value: dur, strong: false }] : []),
            ]}
            footer={hd.note}
          />
        )}
      </div>
      <ChartDataTable caption={ariaLabel} columns={tableColumns(tableRows, vf.value)} rows={tableRows} />
    </figure>
  )
}
