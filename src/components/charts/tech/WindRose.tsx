import { useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { polar, sectorPath } from '../radial'
import { ExportMirror } from './ui'
import { FOCUS_RING, mix, niceStep, stepIndex, TAU, techFormat } from './util'

export interface WindSector {
  /** Compass label, e.g. `NNE`. Sectors run clockwise from north. */
  label: string
  /** Observations per band, inner band first. */
  values: number[]
}

export interface WindBand {
  label: string
  color?: string
}

// oxlint-disable-next-line react/only-export-components -- public constant exported with its chart
export const COMPASS_16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

/** Sequential ramp from a pale accent to deep violet, for ordered bands. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function bandRamp(n: number) {
  const stops = [
    mix('var(--accent)', 40, 'var(--surface)'),
    mix('var(--accent)', 68, 'var(--surface)'),
    'var(--accent)',
    mix('var(--accent)', 45, 'var(--blue)'),
    'var(--blue)',
    mix('var(--blue)', 50, 'var(--violet)'),
    'var(--violet)',
    mix('var(--violet)', 60, 'var(--pink)'),
  ]
  if (n >= stops.length) return stops
  return Array.from({ length: n }, (_, i) => stops[Math.round((i / Math.max(1, n - 1)) * (stops.length - 1))])
}

/** One row per direction with the share of all observations in each band (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function windRoseToRows(sectors: WindSector[], bands: WindBand[], calm = 0) {
  const all = sectors.reduce((a, s) => a + s.values.reduce((x, v) => x + v, 0), 0) + calm || 1
  return [
    ...sectors.map((s) => {
      const row: Record<string, string | number> = { direction: s.label, total: s.values.reduce((a, v) => a + v, 0) / all }
      bands.forEach((b, i) => (row[b.label] = (s.values[i] ?? 0) / all))
      return row
    }),
    { direction: 'Calm', total: calm / all },
  ]
}

/**
 * Wind rose: polar stacked bars, one wedge per direction, stacked by band
 * (speed, latency…) and scaled to percent of all observations, with calm
 * readings in the hub. Concentric rings mark frequency; a side readout shows
 * the hovered (or prevailing) direction band by band.
 *
 * Data: `sectors` clockwise from north, each with `values` per band (counts);
 * `bands` in the same order; optional `calm` count.
 *
 * Pointer, touch and keyboard: hover or tap a wedge; focus the chart and use ←/→ (or ↑/↓) to
 * turn through the directions, Esc to return to the prevailing one. Scale: 4–36 directions,
 * up to 8 bands.
 */
export function WindRose({
  sectors,
  bands,
  calm = 0,
  height = 420,
  unit = '',
  title = 'Direction',
  calmLabel = 'Calm',
  readout = true,
  locale,
  ariaLabel,
  className,
}: {
  sectors: WindSector[]
  bands: WindBand[]
  /** Observations too weak to have a direction. */
  calm?: number
  height?: number
  /** Unit for band labels in the legend, e.g. `m/s`. */
  unit?: string
  /** Readout heading, e.g. "Wind from". */
  title?: string
  calmLabel?: string
  readout?: boolean
  /** BCP 47 locale for percentages and degrees. */
  locale?: string
  /** Accessible name; defaults to a description with the prevailing direction. */
  ariaLabel?: string
  className?: string
}) {
  const [ref, { width: W }] = useMeasure()
  const tf = techFormat(locale)
  const num = (v: number, d: number) => tf.fixed(v, d)
  const readRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const n = sectors.length
  const ramp = bandRamp(bands.length)
  const colorOf = (b: number) => bands[b].color ?? ramp[b]

  const stats = useMemo(() => {
    const totals = sectors.map((s) => s.values.reduce((a, v) => a + v, 0))
    const all = totals.reduce((a, v) => a + v, 0) + calm || 1
    const pcts = sectors.map((s) => s.values.map((v) => (v / all) * 100))
    const maxP = Math.max(...pcts.map((p) => p.reduce((a, v) => a + v, 0)))
    const step = niceStep(maxP, 5)
    const ringMax = Math.ceil(maxP / step) * step
    const bandTot = bands.map((_, b) => sectors.reduce((a, s) => a + (s.values[b] ?? 0), 0) / all * 100)
    const prevailing = totals.indexOf(Math.max(...totals))
    const quiet = totals.indexOf(Math.min(...totals))
    return { totals, all, pcts, ringMax, step, bandTot, prevailing, quiet, calmPct: (calm / all) * 100 }
  }, [sectors, bands, calm])

  const H = height
  // Side panel when the box is wide; otherwise the readout sits under the rose.
  const stacked = readout && W > 0 && W - 210 < H * 0.85
  const side = readout && !stacked
  const panelW = side ? 196 : 0
  const READ_H = stacked ? 112 : 0
  const svgW = stacked || !readout ? W : Math.min(H, W - panelW - 28)
  const svgH = stacked ? H - READ_H - 16 : H
  const D = Math.min(svgW, svgH)
  const cx = svgW / 2
  const cy = svgH / 2
  const R = D / 2 - 26
  const r0 = Math.max(14, R * 0.09)
  const rad = (p: number) => r0 + (p / stats.ringMax) * (R - r0)
  const half = (TAU / n) * 0.4
  const angleOf = (i: number) => -Math.PI / 2 + (i * TAU) / n
  const rings: number[] = []
  for (let v = stats.step; v <= stats.ringMax + 1e-9; v += stats.step) rings.push(v)
  const ringA = angleOf(stats.quiet) + TAU / n / 2

  const show = hover ?? stats.prevailing
  const deg = num((show * 360) / n, 1).replace(/[.,]0$/, '')
  const showTot = stats.pcts[show].reduce((a, v) => a + v, 0)
  const domBand = stats.pcts[show].indexOf(Math.max(...stats.pcts[show]))

  const label = ariaLabel ?? `Rose of ${n} directions by ${bands.length} bands; prevailing ${sectors[stats.prevailing].label}`

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      tabIndex={0}
      className={cn('relative flex w-full rounded-lg select-none', FOCUS_RING, stacked ? 'flex-col gap-4' : 'items-center gap-7', className)}
      style={{ height: H }}
      onKeyDown={(e) => {
        const k = stepIndex(e.key, n, hover)
        if (k === undefined) return
        e.preventDefault()
        setHover(k)
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg width={svgW} height={svgH} className="shrink-0 overflow-visible" style={{ touchAction: 'pan-y' }} onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}>
          {/* dial */}
          <circle cx={cx} cy={cy} r={R + 10} fill="none" stroke="var(--border-strong)" />
          {Array.from({ length: n * 4 }, (_, k) => {
            const a = -Math.PI / 2 + (k * TAU) / (n * 4)
            const major = k % 4 === 0
            const [x0, y0] = polar(cx, cy, R + 10, a)
            const [x1, y1] = polar(cx, cy, R + (major ? 4 : 7), a)
            return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke={major ? 'var(--fg-3)' : 'var(--fg-4)'} strokeWidth={major ? 1 : 0.6} />
          })}
          {rings.map((v) => (
            <circle key={v} cx={cx} cy={cy} r={rad(v)} fill="none" stroke="var(--border-strong)" strokeDasharray={v === stats.ringMax ? undefined : '2 3'} />
          ))}
          {sectors.map((_, i) => {
            const [x, y] = polar(cx, cy, R, angleOf(i))
            const [x0, y0] = polar(cx, cy, r0, angleOf(i))
            return <line key={'sp' + i} x1={x0} y1={y0} x2={x} y2={y} stroke="var(--border)" />
          })}

          {/* wedges */}
          <g className="anim-fade">
            {sectors.map((s, i) => {
              let acc = 0
              const a = angleOf(i)
              const on = hover == null || hover === i
              return (
                <g key={s.label + i} style={{ opacity: on ? 1 : 0.32, transition: 'opacity .18s' }} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
                  {stats.pcts[i].map((p, b) => {
                    const ra = rad(acc)
                    acc += p
                    const rb = rad(acc)
                    if (rb - ra < 0.2) return null
                    return <path key={b} d={sectorPath(cx, cy, ra + 0.4, rb, a - half, a + half)} fill={colorOf(b)} stroke="var(--surface)" strokeWidth={0.75} />
                  })}
                  {/* hit area */}
                  <path d={sectorPath(cx, cy, r0, R + 10, a - TAU / n / 2, a + TAU / n / 2)} fill="transparent" />
                  {hover === i && (
                    <path d={sectorPath(cx, cy, r0, rad(acc) + 0.5, a - half - 0.01, a + half + 0.01)} fill="none" stroke="var(--fg)" strokeWidth={1.2} />
                  )}
                </g>
              )
            })}
          </g>

          {/* ring labels along the quietest bearing */}
          {rings.map((v, k) => {
            if (rings.length > 5 && k % 2 === 0) return null
            const [x, y] = polar(cx, cy, rad(v), ringA)
            return (
              <text key={'rl' + v} x={x} y={y} dy="0.32em" textAnchor="middle" paintOrder="stroke" stroke="var(--surface)" strokeWidth={3.5} className="num pointer-events-none fill-fg-3 text-[10px]">
                {v % 1 ? num(v, 1) : locale ? num(v, 0) : v}%
              </text>
            )
          })}

          {/* calm hub */}
          <circle cx={cx} cy={cy} r={r0} fill="var(--surface-2)" stroke="var(--border-strong)" />
          <text x={cx} y={cy} dy="0.34em" textAnchor="middle" className="num pointer-events-none fill-fg-2 text-[10px] font-semibold">
            {num(stats.calmPct, 1)}
          </text>

          {/* compass labels */}
          {sectors.map((s, i) => {
            const card = i % (n / 4) === 0
            const inter = !card && i % (n / 8) === 0
            if (!card && !inter && n > 8 && hover !== i) return null
            const [x, y] = polar(cx, cy, R + 19, angleOf(i))
            return (
              <text
                key={'c' + i}
                x={x}
                y={y}
                dy="0.34em"
                textAnchor="middle"
                className={cn(
                  'pointer-events-none',
                  card ? 'fill-fg text-[12px] font-semibold' : inter ? 'fill-fg-2 text-[10.5px] font-medium' : 'fill-fg-3 text-[10px]',
                  hover === i && 'fill-fg',
                )}
              >
                {s.label}
              </text>
            )
          })}
        </svg>
      )}

      {readout && W > 0 && (
        <div
          ref={readRef}
          aria-live="polite"
          className={cn('min-w-0', stacked ? 'grid grid-cols-[150px_1fr] gap-6 border-t border-border pt-4' : 'flex flex-1 flex-col self-stretch py-2')}
          style={side ? { maxWidth: panelW + 40 } : { height: READ_H }}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium tracking-[0.04em] text-fg-3 uppercase">{hover == null ? 'Prevailing' : title}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={cn('leading-none font-medium tracking-tight text-fg', stacked ? 'text-[26px]' : 'text-[30px]')}>{sectors[show].label}</span>
              <span className="num text-[13px] text-fg-3">{deg}°</span>
            </div>
            <div className="num mt-1.5 text-[12.5px] text-fg-2">
              <span className="font-semibold text-fg">{num(showTot, 1)}%</span> of observations
            </div>
            <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-surface-3">
              {stats.pcts[show].map((p, b) => (
                <span key={b} style={{ width: `${(p / (showTot || 1)) * 100}%`, background: colorOf(b) }} />
              ))}
            </div>
            {stacked && (
              <div className="num mt-2 text-[11.5px] text-fg-3">
                {calmLabel} {num(stats.calmPct, 1)}% · in the hub
              </div>
            )}
          </div>
          <div className={cn('min-w-0', !stacked && 'mt-3')}>
            <div className={cn('grid gap-x-6', stacked ? 'grid-cols-2' : 'grid-cols-1')}>
              {(stacked ? [0, 1] : [0]).map((c) => (
                <div key={c} className="mb-1 flex justify-between text-[10.5px] font-medium tracking-[0.04em] text-fg-4 uppercase">
                  <span>{unit ? `Band · ${unit}` : 'Band'}</span>
                  <span>Here · All</span>
                </div>
              ))}
              {(stacked ? bands.map((_, k) => (k % 2 === 0 ? k / 2 : Math.ceil(bands.length / 2) + (k - 1) / 2)) : bands.map((_, k) => k)).map((k) => {
                const b = bands[k]
                if (!b) return null
                return (
                  <div key={b.label} className={cn('flex items-center justify-between gap-3 text-[12px] leading-[1.6]', k === domBand && 'font-medium')}>
                    <span className="flex items-center gap-1.5 text-fg-2">
                      <span className="size-2 rounded-[2px]" style={{ background: colorOf(k) }} />
                      {b.label}
                    </span>
                    <span className="num text-fg">
                      {num(stats.pcts[show][k], 1)}
                      <span className="ml-2 inline-block w-8 text-right text-fg-3">{num(stats.bandTot[k], 1)}</span>
                    </span>
                  </div>
                )
              })}
            </div>
            {!stacked && (
              <div className="mt-1 flex items-center justify-between border-t border-border pt-1.5 text-[12px] text-fg-3">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full border border-border-strong bg-surface-2" />
                  {calmLabel} (hub)
                </span>
                <span className="num">{num(stats.calmPct, 1)}%</span>
              </div>
            )}
          </div>
        </div>
      )}
      {readout && W > 0 && <ExportMirror target={readRef} />}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'direction', label: title },
          { key: 'total', label: 'All bands', format: (v) => tf.pct(v as number, 1) },
          ...bands.map((b) => ({ key: b.label, label: unit ? `${b.label} ${unit}` : b.label, format: (v: unknown) => (v == null ? '' : tf.pct(v as number, 1)) })),
        ]}
        rows={windRoseToRows(sectors, bands, calm)}
      />
    </div>
  )
}
