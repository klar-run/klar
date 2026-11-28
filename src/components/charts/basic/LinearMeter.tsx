import { useId } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ChartTooltip, formatter } from './core'
import { PLOT_FOCUS, autoFormat, clamp, crisp, fitLabel, ink, signed, textW, tint, useActive, useFontsReady, tipRows } from './util-b'

export interface LinearMeterZone {
  /** Upper bound of the zone; zones are listed in ascending order and the last one runs to `max`. */
  to: number
  color?: string
  /** Name shown in the readout, e.g. "At risk". */
  label?: string
}

export interface LinearMeterProps {
  label: string
  /** Secondary text after the label, e.g. the owner or the period. */
  sublabel?: string
  value: number
  min?: number
  /** End of the track. Defaults to a round figure past the target and the value. */
  max?: number
  /** Goal, drawn as a pin across the track. */
  target?: number
  targetLabel?: string
  /** Value in the comparison period, drawn as a ring on the track. */
  previous?: number
  previousLabel?: string
  /** Threshold zones tinted behind the fill; the fill takes the colour of the zone it reaches. */
  zones?: LinearMeterZone[]
  /** Split the track into this many blocks. */
  segments?: number
  /** Lower is better: reverses the default zone colours and the meaning of "met". */
  invert?: boolean
  /** Fill colour when there are no zones (or to override them). */
  color?: string
  /** Tick labels for the ends, zone edges and target under the track. */
  showScale?: boolean
  size?: 'sm' | 'md' | 'lg'
  locale?: string
  currency?: string
  format?: (v: number) => string
  className?: string
  ariaLabel?: string
}

/** Rows for CSV export; pass several meters to export a list. */
export function linearMeterToRows(meters: Pick<LinearMeterProps, 'label' | 'value' | 'target' | 'previous' | 'min' | 'max'>[]) {
  return meters.map((m) => ({
    label: m.label,
    value: m.value,
    target: m.target ?? null,
    progress: m.target ? m.value / m.target : null,
    previous: m.previous ?? null,
    min: m.min ?? 0,
    max: m.max ?? null,
  }))
}

const ZONE_DEFAULTS = ['var(--red)', 'var(--amber)', 'var(--green)', 'var(--teal)']

/**
 * Linear meter: progress to a goal on a scaled track. Threshold zones tint the
 * track and colour the fill, a pin marks the target, a ring marks the previous
 * period, and the track can be split into blocks. The label, value, target and
 * share of target sit on one line above, so several stack into a compact list.
 * Data: a single `value` with optional `target`, `previous`, `zones`.
 */
export function LinearMeter({
  label,
  sublabel,
  value,
  min = 0,
  max,
  target,
  targetLabel = 'Target',
  previous,
  previousLabel = 'Previous',
  zones,
  segments,
  invert = false,
  color,
  showScale = false,
  size = 'md',
  locale,
  currency,
  format,
  className,
  ariaLabel,
}: LinearMeterProps) {
  useFontsReady()
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const fmt = format ?? autoFormat(f, [value, target ?? value, previous ?? value], currency, locale)

  const top = Math.max(value, target ?? -Infinity, previous ?? -Infinity, zones?.length ? zones[zones.length - 1].to : -Infinity)
  const hi = max ?? (target != null && top <= target ? target : niceCeil(top * 1.08, min))
  const span = hi - min || 1
  const x = (v: number) => ((clamp(v, min, hi) - min) / span) * width

  const zs = (zones ?? []).map((z, i, arr) => {
    const from = i === 0 ? min : arr[i - 1].to
    const to = i === arr.length - 1 ? hi : Math.min(hi, z.to)
    const palette = invert ? [...ZONE_DEFAULTS.slice(0, arr.length)].reverse() : ZONE_DEFAULTS.slice(Math.max(0, 3 - arr.length), 3)
    return { from, to, label: z.label, color: z.color ?? palette[Math.min(i, palette.length - 1)] ?? 'var(--accent)' }
  })
  const zone = zs.find((z, i) => value < z.to || i === zs.length - 1)
  const fill = color ?? zone?.color ?? 'var(--accent)'
  const met = target != null && (invert ? value <= target : value >= target)
  const pct = target ? value / target : (value - min) / span
  const over = value > hi

  const th = size === 'sm' ? 6 : size === 'lg' ? 12 : 8
  const headH = 22
  const ty = headH + 6
  const H = ty + th + 8 + (showScale ? 16 : 0)

  const { active, pointer, keys } = useActive(ref, 1, (p) => (p.y >= 0 && p.y <= H ? 0 : null))
  const on = active != null

  /* header metrics */
  const pctText = f.percent(pct, 0)
  const chipW = Math.round(textW(pctText, 11, 600, true) + 12)
  const valText = fmt(value)
  const ofText = target != null ? ` / ${fmt(target)}` : ''
  const ofW = textW(ofText, 12, 400, true)
  const valW = textW(valText, 14, 600, true)
  const rightW = chipW + 8 + ofW + valW
  const labelMax = Math.max(40, width - rightW - 16)
  const labelText = fitLabel(label, labelMax, 13, 500)
  const labelW = textW(labelText, 13, 500)
  const subText = sublabel && labelMax - labelW > 60 ? fitLabel(sublabel, labelMax - labelW - 8, 12) : ''
  const chipColor = target != null ? (met ? 'var(--green)' : fill) : fill

  const aria = ariaLabel ?? `${label}: ${valText}${target != null ? ` of ${fmt(target)} target, ${pctText}` : ''}`

  /* scale labels: ends, zone edges and target, dropping any that collide */
  const scale: { v: number; text: string; strong?: boolean }[] = []
  if (showScale && width > 0) {
    const want = [{ v: min, text: fmt(min) }, ...(target != null ? [{ v: target, text: fmt(target), strong: true }] : []), { v: hi, text: fmt(hi) }, ...zs.slice(0, -1).map((z) => ({ v: z.to, text: fmt(z.to) }))]
    const boxes: [number, number][] = []
    for (const s of want) {
      const w = textW(s.text, 10.5, s.strong ? 600 : 400, true)
      const a = clamp(x(s.v) - w / 2, 0, width - w)
      if (boxes.some(([b0, b1]) => a < b1 + 6 && a + w > b0 - 6)) continue
      boxes.push([a, a + w])
      scale.push(s)
    }
  }

  const segs = segments && segments > 1 ? Array.from({ length: segments }, (_, i) => i) : null
  const segW = segs ? (width - (segments! - 1) * 2) / segments! : 0

  return (
    <div className={cn('w-full', className)}>
    <div
      ref={ref}
      {...pointer}
      {...keys}
      role="meter"
      aria-label={aria}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={hi}
      aria-valuetext={`${valText}${target != null ? ` of ${fmt(target)}` : ''}`}
      className={cn('relative w-full select-none', PLOT_FOCUS)}
      style={{ height: H, ...pointer.style }}
    >
      {width > 0 && (
        <svg width={width} height={H} className="block overflow-visible" aria-hidden>
          <defs>
            <clipPath id={`${uid}-t`}>
              {segs ? segs.map((i) => <rect key={i} x={i * (segW + 2)} y={ty} width={segW} height={th} rx={Math.min(2.5, th / 2)} />) : <rect x={0} y={ty} width={width} height={th} rx={th / 2} />}
            </clipPath>
          </defs>

          {/* header */}
          <text x={0} y={14} className="fill-fg text-[13px] font-medium">
            {labelText}
            {subText && (
              <tspan dx={8} className="fill-fg-3 text-[12px] font-normal">
                {subText}
              </tspan>
            )}
          </text>
          <text x={width - chipW - 8} y={14} textAnchor="end" className="num">
            <tspan className="fill-fg text-[14px] font-semibold">{valText}</tspan>
            {ofText && <tspan className="fill-fg-3 text-[12px]">{ofText}</tspan>}
          </text>
          <rect x={width - chipW} y={1} width={chipW} height={18} rx={5} fill={tint(chipColor, 14)} />
          <text x={width - chipW / 2} y={14} textAnchor="middle" className="num text-[11px] font-semibold" fill={ink(chipColor, 80)}>
            {pctText}
          </text>

          {/* track */}
          <g clipPath={`url(#${uid}-t)`}>
            <rect x={0} y={ty} width={width} height={th} fill="var(--surface-3)" />
            {zs.map((z, i) => (
              <rect key={i} x={x(z.from) + (i ? 1 : 0)} y={ty} width={Math.max(0, x(z.to) - x(z.from) - (i ? 1 : 0))} height={th} fill={tint(z.color, 20)} />
            ))}
            <rect x={0} y={ty} width={Math.max(0, x(value))} height={th} rx={segs ? 0 : th / 2} fill={fill} className="anim-grow-x" style={{ transformBox: 'fill-box', transformOrigin: 'left' }} />
          </g>
          {over && <path d={`M${width + 4},${ty + th / 2 - 3.5}l4,3.5l-4,3.5`} fill="none" stroke={fill} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />}

          {/* previous period */}
          {previous != null && <circle cx={clamp(x(previous), 4, width - 4)} cy={ty + th / 2} r={Math.max(3, th / 2 - 0.5)} fill="var(--surface)" stroke="var(--fg-2)" strokeWidth={1.5} className="anim-fade" style={{ animationDelay: '350ms' }} />}

          {/* target pin */}
          {target != null && (
            <g className="anim-fade" style={{ animationDelay: '250ms' }}>
              <rect x={Math.round(clamp(x(target), 1, width - 1)) - 1} y={ty - 4} width={2} height={th + 8} rx={1} fill="var(--fg)" stroke="var(--surface)" strokeWidth={1} paintOrder="stroke" />
              <path d={`M${Math.round(clamp(x(target), 1, width - 1)) - 3.5},${ty - 7}h7l-3.5,4z`} fill="var(--fg)" />
            </g>
          )}

          {/* scale */}
          {scale.map((s) => {
            const w = textW(s.text, 10.5, s.strong ? 600 : 400, true)
            return (
              <g key={s.v}>
                {s.v !== min && s.v !== hi && !s.strong && <line x1={crisp(x(s.v))} x2={crisp(x(s.v))} y1={ty + th + 2} y2={ty + th + 5} stroke="var(--fg-4)" />}
                <text x={clamp(x(s.v) - w / 2, 0, width - w)} y={ty + th + 18} className={cn('num text-[10.5px]', s.strong ? 'fill-fg-2 font-semibold' : 'fill-fg-4')}>
                  {s.text}
                </text>
              </g>
            )
          })}
        </svg>
      )}

      {on && width > 0 && (
        <ChartTooltip
          x={clamp(x(value), 0, width)}
          y={ty + th / 2}
          containerWidth={width}
          width={196}
          title={label}
          rows={tipRows([
            { label: 'Value', value: valText, color: fill },
            ...(target != null
              ? [
                  { label: targetLabel, value: fmt(target), strong: false },
                  { label: met ? (invert ? 'Under by' : 'Over by') : invert ? 'Over by' : 'To go', value: fmt(Math.abs(target - value)), strong: false },
                ]
              : []),
            ...(previous != null ? [{ label: previousLabel, value: `${fmt(previous)} (${signed(value - previous, fmt)})`, strong: false }] : []),
          ])}
          footer={zone?.label ? <span style={{ color: ink(zone.color) }}>{zone.label}</span> : undefined}
        />
      )}
    </div>
      <ChartDataTable
        caption={aria}
        columns={[
          { key: 'label', label: 'Measure' },
          { key: 'value', label: 'Value', format: (v) => fmt(v as number) },
          { key: 'target', label: targetLabel, format: (v) => (v == null ? '–' : fmt(v as number)) },
          { key: 'progress', label: 'Share of target', format: (v) => (v == null ? '–' : f.percent(v as number, 0)) },
          { key: 'previous', label: previousLabel, format: (v) => (v == null ? '–' : fmt(v as number)) },
        ]}
        rows={linearMeterToRows([{ label, value, target, previous, min, max: hi }])}
      />
    </div>
  )
}

/** Smallest "round" number at or above v (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10 × 10ⁿ). */
function niceCeil(v: number, min: number) {
  const span = v - min
  if (!(span > 0)) return min + 1
  const mag = Math.pow(10, Math.floor(Math.log10(span)))
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
  const s = steps.find((k) => k * mag >= span - 1e-9) ?? 10
  return min + s * mag
}
