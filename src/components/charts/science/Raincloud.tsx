import { useId, useMemo, useState } from 'react'
import { seeded } from '@/lib/format'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, FocusRect, SCI_COLORS, SciTip, sciFormat, stepKey, usePlotPointer } from './parts'
import { kde, linspace, niceDomain, scaleLinear, silverman, summarize, ticks as niceTicks, type Summary } from './util'

export interface RaincloudGroup {
  label: string
  values: number[]
  color?: string
  /** Optional second line under the label, e.g. a condition code. */
  note?: string
}

export interface RaincloudProps {
  groups: RaincloudGroup[]
  height?: number
  /** Value axis title, e.g. "Mean reaction time (ms)". */
  axisLabel?: string
  format?: (v: number) => string
  /** Fixed value domain; defaults to a nice range around the data. */
  domain?: [number, number]
  /** Mean ± 95% CI marker on the cloud baseline. */
  showMean?: boolean
  showPoints?: boolean
  /** Density scale: shared keeps areas comparable; group fills each row. */
  densityScale?: 'shared' | 'group'
  /** KDE bandwidth in data units (Silverman's rule by default). */
  bandwidth?: number
  /** Vertical reference line, e.g. a clinical threshold. */
  reference?: { value: number; label: string }
  /** Width of the label column, px. */
  labelWidth?: number
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description of the groups. */
  ariaLabel?: string
  className?: string
}

/** One summary row per group (n, mean with 95% CI, SD, quartiles, range) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function raincloudToRows(groups: RaincloudGroup[]) {
  return groups.map((g) => {
    const s = summarize(g.values)
    return { group: g.label, n: s.n, mean: s.mean, ciLow: s.ciLo, ciHigh: s.ciHi, sd: s.sd, min: s.min, q1: s.q1, median: s.median, q3: s.q3, max: s.max }
  })
}

/** Rain points drawn per group at most; larger groups show an even sample (the cloud and box use all values). */
const MAX_RAIN = 1500

const TOP = 6
const AXIS_H = 42
const PAD_R = 18

/**
 * Raincloud plot: for each group a half-violin (Gaussian KDE), a Tukey box plot and the
 * jittered raw observations, laid out horizontally. Data: `groups[]` of `{ label, values[] }`.
 *
 * Pointer, touch and keyboard: hover or tap a row for its summary; Tab reaches each group and
 * ↑/↓ move between groups, Esc clears.
 * Scale: comfortable to ~10 groups × 5,000 values; above 1,500 values per group the rain shows
 * an even sample (statistics always use every value).
 */
export function Raincloud({
  groups,
  height = 360,
  axisLabel,
  format: formatProp,
  domain,
  showMean = true,
  showPoints = true,
  densityScale = 'shared',
  bandwidth,
  reference,
  labelWidth = 104,
  locale,
  ariaLabel,
  className,
}: RaincloudProps) {
  const [ref, { width: W }] = useMeasure()
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const [ring, setRing] = useState<number | null>(null)
  const nf = sciFormat(locale)
  const format = formatProp ?? ((v: number) => nf.str(Math.round(v)))

  const stats = useMemo(() => {
    const all = groups.flatMap((g) => g.values)
    const [lo, hi] = domain ?? niceDomain(Math.min(...all), Math.max(...all), 6)
    const rows = groups.map((g, i) => {
      const s = summarize(g.values)
      const bw = bandwidth ?? silverman(g.values)
      // the cloud spans the data plus 2.5 bandwidths, clipped to the axis
      const xs = linspace(Math.max(lo, s.min - 2.5 * bw), Math.min(hi, s.max + 2.5 * bw), 120)
      const dens = kde(g.values, xs, bw)
      const rnd = seeded(97 + i * 31)
      const jitter = g.values.map(() => rnd())
      return { s, xs, dens, max: Math.max(...dens), jitter, color: g.color ?? SCI_COLORS[i % SCI_COLORS.length] }
    })
    const shared = Math.max(...rows.map((r) => r.max))
    return { lo, hi, rows, shared }
  }, [groups, domain, bandwidth])

  const plotH = height - TOP - AXIS_H
  const rowH = plotH / Math.max(1, groups.length)
  const x0 = labelWidth
  const x1 = Math.max(x0 + 40, W - PAD_R)
  const sx = scaleLinear([stats.lo, stats.hi], [x0, x1])
  const tks = niceTicks(stats.lo, stats.hi, Math.max(3, Math.floor((x1 - x0) / 80)))

  const geom = (i: number) => {
    const top = TOP + i * rowH
    const yb = top + rowH * 0.6 // box centre line
    return { top, yb, cloudTop: top + 6, cloudBase: yb - 8, rainTop: yb + 9, rainBot: top + rowH - 5 }
  }

  const pointer = usePlotPointer(
    (_, y) => {
      const i = Math.floor((y - TOP) / rowH)
      setHover(i >= 0 && i < groups.length ? i : null)
    },
    () => setHover(null),
  )

  const label = groups.map((g) => g.label).join(', ')
  const title = ariaLabel ?? `Raincloud plot of ${axisLabel ?? 'values'} for ${label}`

  return (
    <figure
      ref={ref}
      className={className}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={title}
      onKeyDown={(e) => {
        const n = stepKey(e, groups.length, hover, { next: ['ArrowDown', 'ArrowRight'], prev: ['ArrowUp', 'ArrowLeft'] })
        if (n === undefined) return
        e.preventDefault()
        if (n == null) {
          setHover(null)
          setRing(null)
          return
        }
        ref.current?.querySelectorAll<SVGGElement>('[data-group]')[n]?.focus()
      }}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            {stats.rows.map((r, i) => (
              <linearGradient key={i} id={`${uid}-c${i}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={r.color} stopOpacity={0.5} />
                <stop offset="100%" stopColor={r.color} stopOpacity={0.1} />
              </linearGradient>
            ))}
          </defs>

          <AxisX ticks={tks} scale={sx} y={TOP + plotH} x0={x0} x1={x1} format={format} title={axisLabel} grid={[TOP, TOP + plotH]} />

          {/* row separators */}
          {groups.map((_, i) =>
            i ? <line key={i} x1={0} x2={x1} y1={TOP + i * rowH + 0.5} y2={TOP + i * rowH + 0.5} stroke="var(--border)" /> : null,
          )}

          {reference && (
            <g pointerEvents="none">
              <line x1={sx(reference.value)} x2={sx(reference.value)} y1={TOP} y2={TOP + plotH} stroke="var(--fg-2)" strokeOpacity={0.6} strokeDasharray="4 3" />
            </g>
          )}

          {stats.rows.map((r, i) => {
            const g = geom(i)
            const s = r.s
            const dim = hover != null && hover !== i
            const cH = g.cloudBase - g.cloudTop
            const k = cH / (densityScale === 'shared' ? stats.shared : r.max)
            const pts = r.xs.map((x, j) => `${sx(x).toFixed(1)},${(g.cloudBase - r.dens[j] * k).toFixed(1)}`)
            const cloud = `M${sx(r.xs[0])},${g.cloudBase}L${pts.join('L')}L${sx(r.xs[r.xs.length - 1])},${g.cloudBase}Z`
            const ridge = `M${pts.join('L')}`
            const bh = 11
            const jitH = g.rainBot - g.rainTop
            return (
              <g
                key={i}
                data-group=""
                tabIndex={0}
                role="img"
                aria-label={`${groups[i].label}: n ${s.n}, median ${format(s.median)}`}
                onFocus={(e) => {
                  setHover(i)
                  setRing(e.currentTarget.matches(':focus-visible') ? i : null)
                }}
                onBlur={() => {
                  setHover(null)
                  setRing(null)
                }}
                className="outline-none"
                style={{ opacity: dim ? 0.32 : 1, transition: 'opacity 160ms', outline: 'none' }}
              >
                {hover === i && <rect x={0} y={g.top + 1} width={x1} height={rowH - 1} fill="color-mix(in oklab, var(--fg) 2.5%, transparent)" />}
                <path d={cloud} fill={`url(#${uid}-c${i})`} className="anim-fade" />
                <path d={ridge} fill="none" stroke={r.color} strokeWidth={1.5} strokeLinejoin="round" />
                <line x1={sx(r.xs[0])} x2={sx(r.xs[r.xs.length - 1])} y1={g.cloudBase + 0.5} y2={g.cloudBase + 0.5} stroke={r.color} strokeOpacity={0.45} />

                {/* box + whiskers */}
                <line x1={sx(s.whiskerLo)} x2={sx(s.q1)} y1={g.yb} y2={g.yb} stroke="var(--fg-3)" />
                <line x1={sx(s.q3)} x2={sx(s.whiskerHi)} y1={g.yb} y2={g.yb} stroke="var(--fg-3)" />
                <line x1={sx(s.whiskerLo)} x2={sx(s.whiskerLo)} y1={g.yb - 4} y2={g.yb + 4} stroke="var(--fg-3)" />
                <line x1={sx(s.whiskerHi)} x2={sx(s.whiskerHi)} y1={g.yb - 4} y2={g.yb + 4} stroke="var(--fg-3)" />
                <rect
                  x={sx(s.q1)}
                  y={g.yb - bh / 2}
                  width={Math.max(1, sx(s.q3) - sx(s.q1))}
                  height={bh}
                  rx={2.5}
                  fill={`color-mix(in oklab, ${r.color} 16%, var(--surface))`}
                  stroke={r.color}
                  strokeWidth={1.25}
                />
                <line x1={sx(s.median)} x2={sx(s.median)} y1={g.yb - bh / 2 - 1.5} y2={g.yb + bh / 2 + 1.5} stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" />

                {showMean && (
                  <g>
                    <line x1={sx(s.ciLo)} x2={sx(s.ciHi)} y1={g.cloudBase} y2={g.cloudBase} stroke="var(--fg)" strokeWidth={2.5} strokeLinecap="round" />
                    <circle cx={sx(s.mean)} cy={g.cloudBase} r={3.4} fill="var(--surface)" stroke="var(--fg)" strokeWidth={1.5} />
                  </g>
                )}

                {/* rain */}
                {showPoints &&
                  groups[i].values.map((v, j) => {
                    if (groups[i].values.length > MAX_RAIN && j % Math.ceil(groups[i].values.length / MAX_RAIN)) return null
                    const out = v < s.whiskerLo || v > s.whiskerHi
                    return (
                      <circle
                        key={j}
                        cx={sx(v)}
                        cy={g.rainTop + 2 + r.jitter[j] * Math.max(0, jitH - 4)}
                        r={out ? 2.5 : 2.1}
                        fill={out ? 'var(--surface)' : r.color}
                        fillOpacity={out ? 1 : 0.5}
                        stroke={r.color}
                        strokeOpacity={out ? 1 : 0}
                        strokeWidth={1.2}
                      />
                    )
                  })}

                {/* label column */}
                <text x={0} y={g.yb - 3} className="fill-fg text-[12.5px] font-semibold">
                  {groups[i].label}
                </text>
                <text x={0} y={g.yb + 12} className="num fill-fg-3 text-[11px]">
                  {groups[i].note ? `${groups[i].note} · ` : ''}n = {s.n}
                </text>
                <rect x={0} y={g.yb - 22} width={14} height={3} rx={1.5} fill={r.color} />

                {/* median tag */}
                <text
                  x={sx(s.q3) + 7}
                  y={g.yb - 4.5}
                  className="num fill-fg-2 text-[10.5px]" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}>
                  <tspan className="fill-fg-3">Mdn </tspan>
                  <tspan className="font-semibold">{format(s.median)}</tspan>
                </text>
                {ring === i && <FocusRect x={-4} y={g.top + 2} width={x1 + 8} height={rowH - 3} rx={8} />}
              </g>
            )
          })}

          {reference && (
            <text x={sx(reference.value) + 5} y={TOP + 10} className="fill-fg-2 text-[10.5px] font-medium" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}>
              {reference.label}
            </text>
          )}
        </svg>
      )}
      {W > 0 && hover != null && hover < groups.length && <GroupTip s={stats.rows[hover].s} color={stats.rows[hover].color} label={groups[hover].label} x={sx(stats.rows[hover].s.q3)} y={geom(hover).top + rowH / 2} W={W} format={format} />}
      <ChartDataTable
        caption={title}
        columns={[
          { key: 'group', label: 'Group' },
          { key: 'n', label: 'n' },
          { key: 'mean', label: 'Mean', format: (v) => format(v as number) },
          { key: 'ci', label: '95% CI', format: (_, r) => `${format(r.ciLow as number)}–${format(r.ciHigh as number)}` },
          { key: 'sd', label: 'SD', format: (v) => format(v as number) },
          { key: 'median', label: 'Median', format: (v) => format(v as number) },
          { key: 'iqr', label: 'IQR', format: (_, r) => `${format(r.q1 as number)}–${format(r.q3 as number)}` },
          { key: 'range', label: 'Range', format: (_, r) => `${format(r.min as number)}–${format(r.max as number)}` },
        ]}
        rows={raincloudToRows(groups)}
      />
    </figure>
  )
}

function GroupTip({ s, color, label, x, y, W, format }: { s: Summary; color: string; label: string; x: number; y: number; W: number; format: (v: number) => string }) {
  return (
    <SciTip
      x={Math.min(x + 18, W - 30)}
      y={y}
      W={W}
      width={208}
      title={
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[2px]" style={{ background: color }} />
          {label}
        </span>
      }
      subtitle={`n = ${s.n}`}
      rows={[
        { label: 'Median', value: format(s.median) },
        { label: 'IQR', value: `${format(s.q1)}–${format(s.q3)}`, sub: `(${format(s.iqr)})` },
        { label: 'Mean ± 95% CI', value: format(s.mean), sub: `± ${format((s.ciHi - s.ciLo) / 2)}` },
        { label: 'SD', value: format(s.sd) },
        { label: 'Range', value: `${format(s.min)}–${format(s.max)}` },
      ]}
    />
  )
}
