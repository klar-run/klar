import { useId } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { smoothPath } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { depts, deptTotal, tenureModel } from './data'

const MAX_Y = 8
const STEPS = 96
const gauss = (x: number, m: number, s: number) => Math.exp(-((x - m) ** 2) / (2 * s * s)) / s

/* Densities (normalised to their own peak) and simple stats for each department. */
const ridges = depts.map((d) => {
  const { mix, median } = tenureModel[d.id]
  const raw = Array.from({ length: STEPS + 1 }, (_, i) => {
    const x = (i / STEPS) * MAX_Y
    // fade in from zero so nobody has negative tenure
    const ramp = Math.min(1, x / 0.35)
    return mix.reduce((a, [w, m, s]) => a + w * gauss(x, m, s), 0) * ramp
  })
  const peak = Math.max(...raw)
  const sum = raw.reduce((a, v) => a + v, 0)
  const cdf = (x: number) => raw.slice(0, Math.round((x / MAX_Y) * STEPS) + 1).reduce((a, v) => a + v, 0) / sum
  return { d, n: deptTotal(d), median, ys: raw.map((v) => v / peak), cdf, under1: Math.round(cdf(1) * 100), over5: Math.round((1 - cdf(5)) * 100) }
})

const sales = ridges.find((r) => r.d.id === 'sales')!

/** One row per department: headcount, median tenure, first-year and 5+ year shares. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function tenureRidgelineToRows(data: typeof ridges = ridges) {
  return data.map((r) => ({ department: r.d.name, people: r.n, medianYears: r.median, firstYearPct: r.under1, fivePlusPct: r.over5 }))
}

/** Keyboard steps along the year axis: 0.5y … 8y. */
const X_STEPS = MAX_Y * 2

/**
 * Overlapping tenure densities per department with the median marked.
 * Hover, drag, tap or use the arrow keys (up/down: department, left/right: years).
 * Comfortable for 4–12 departments; densities are pre-sampled at 96 steps.
 */
export function TenureRidgeline({ ariaLabel = 'Tenure distribution by department' }: { ariaLabel?: string } = {}) {
  const [ref, { width }] = useMeasure()
  const gid = useId().replace(/:/g, '')
  const nav = useChartHover(ridges.length, { axis: 'y', cross: X_STEPS })

  const labelW = 118
  const statW = 64
  const rowH = 34
  const overlap = 1.55
  const top = rowH * overlap - rowH + 6
  const H = top + rowH * ridges.length + 26
  const plotW = Math.max(0, width - labelW - statW)
  const sx = (v: number) => labelW + (v / MAX_Y) * plotW

  const paths = ridges.map((r, i) => {
    const base = top + rowH * (i + 1)
    const pts = r.ys.map((v, k) => [sx((k / STEPS) * MAX_Y), base - v * rowH * overlap] as [number, number])
    const line = smoothPath(pts)
    const mk = Math.round((r.median / MAX_Y) * STEPS)
    return { base, line, area: `${line}L${sx(MAX_Y)},${base}L${sx(0)},${base}Z`, medX: sx(r.median), medY: base - r.ys[mk] * rowH * overlap }
  })

  const fromPoint = (x: number, y: number) => {
    if (x < labelW - 8 || x > labelW + plotW) return null
    const row = Math.max(0, Math.min(ridges.length - 1, Math.floor((y - top + rowH * 0.15) / rowH)))
    return { row, x: Math.max(0, Math.min(MAX_Y, ((x - labelW) / plotW) * MAX_Y)) }
  }
  const hover = nav.point ? fromPoint(nav.point.x, nav.point.y) : nav.key ? { row: nav.key.i, x: (nav.key.j + 1) / 2 } : null

  const hr = hover ? ridges[hover.row] : null

  return (
    <Card className="p-6">
      <CardHeader
        title="Tenure by department"
        subtitle="Distribution of years at Northloop · median marked"
        action={<Segmented size="xs" items={['Density', 'Cohorts']} />}
      />
      <div className="mt-4 grid grid-cols-3 divide-x divide-border rounded-xl bg-surface-2 ring-1 ring-border">
        <MiniStat k="Company median" v="2.6 years" />
        <MiniStat k="Longest tenure" v="Operations · 4.4y" />
        <MiniStat k="First-year share, Sales" v={`${sales.under1}%`} warn />
      </div>
      <div
        ref={ref}
        {...nav.bind}
        onKeyDown={(e) => {
          // Escape clears the readout; with nothing to clear it falls through to the page.
          if (e.key === 'Escape') {
            if (!nav.key && !nav.point) return
            e.stopPropagation()
          }
          nav.bind.onKeyDown(e)
        }}
        role="group"
        aria-label={`${ariaLabel}. Use up and down arrows for departments, left and right for years.`}
        className={cn('relative mt-3', FOCUS_RING)}
      >
        {width > 0 && (
          <svg width={width} height={H} className="block" role="img" aria-label={`${ariaLabel}. Medians: ${ridges.map((r) => `${r.d.name} ${r.median.toFixed(1)} years`).join(', ')}.`}>
            <defs>
              {ridges.map((r) => (
                <linearGradient key={r.d.id} id={`${gid}-${r.d.id}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={r.d.color} stopOpacity={0.62} />
                  <stop offset="100%" stopColor={r.d.color} stopOpacity={0.06} />
                </linearGradient>
              ))}
            </defs>
            {/* year grid */}
            {Array.from({ length: MAX_Y + 1 }, (_, y) => (
              <g key={y}>
                <line x1={sx(y)} x2={sx(y)} y1={6} y2={H - 22} stroke="var(--border)" strokeDasharray={y ? '2 4' : undefined} />
                <text x={sx(y)} y={H - 6} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                  {y === MAX_Y ? `${y}y+` : `${y}y`}
                </text>
              </g>
            ))}
            {ridges.map((r, i) => {
              const p = paths[i]
              const on = !hover || hover.row === i
              return (
                <g key={r.d.id} style={{ opacity: on ? 1 : 0.28, transition: 'opacity .2s' }}>
                  <path d={p.area} fill="var(--surface)" />
                  <path d={p.area} fill={`url(#${gid}-${r.d.id})`} />
                  <path d={p.line} fill="none" stroke={r.d.color} strokeWidth={1.75} />
                  <line x1={sx(0)} x2={sx(MAX_Y)} y1={p.base} y2={p.base} stroke="var(--border-strong)" />
                  <line x1={p.medX} x2={p.medX} y1={p.base} y2={p.medY} stroke={r.d.color} strokeWidth={1.25} strokeDasharray="2 2.5" />
                  <circle cx={p.medX} cy={p.medY} r={3.25} fill="var(--surface)" stroke={r.d.color} strokeWidth={2} />
                  <text x={labelW - 12} y={p.base - 3} textAnchor="end" className="fill-fg-2 text-[12px] font-medium">
                    {r.d.name}
                  </text>
                  <text x={width} y={p.base - 3} textAnchor="end" className="num fill-fg text-[12px] font-semibold">
                    {r.median.toFixed(1)}y
                  </text>
                </g>
              )
            })}
            {hover && (
              <g pointerEvents="none">
                <line x1={sx(hover.x)} x2={sx(hover.x)} y1={6} y2={H - 22} stroke="var(--fg-2)" strokeDasharray="3 3" />
              </g>
            )}
          </svg>
        )}
        {hr && hover && (
          <div
            className="pointer-events-none absolute z-20 min-w-[188px] rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
            style={{
              left: sx(hover.x),
              top: top + rowH * hover.row,
              transform: `translate(${sx(hover.x) > width - 220 ? 'calc(-100% - 12px)' : '12px'}, -50%)`,
            }}
          >
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-fg">
              <span className="size-2 rounded-full" style={{ background: hr.d.color }} />
              {hr.d.name}
              <span className="num ml-auto font-normal text-fg-3">{hr.n} people</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
              <span className="text-fg-3">Under {hover.x.toFixed(1)}y</span>
              <span className="num text-right font-semibold">{Math.round(hr.cdf(hover.x) * 100)}%</span>
              <span className="text-fg-3">Median</span>
              <span className="num text-right font-semibold">{hr.median.toFixed(1)} years</span>
              <span className="text-fg-3">First year</span>
              <span className="num text-right font-semibold">{hr.under1}%</span>
              <span className="text-fg-3">5+ years</span>
              <span className="num text-right font-semibold">{hr.over5}%</span>
            </div>
          </div>
        )}
        <span className="sr-only" aria-live="polite">
          {hr && hover ? `${hr.d.name}: ${Math.round(hr.cdf(hover.x) * 100)}% under ${hover.x.toFixed(1)} years, median ${hr.median.toFixed(1)} years` : ''}
        </span>
        <ChartDataTable
          caption={ariaLabel}
          columns={[
            { key: 'department', label: 'Department' },
            { key: 'people', label: 'People' },
            { key: 'medianYears', label: 'Median tenure', format: (v) => `${(v as number).toFixed(1)} years` },
            { key: 'firstYearPct', label: 'First year', format: (v) => `${v}%` },
            { key: 'fivePlusPct', label: '5+ years', format: (v) => `${v}%` },
          ]}
          rows={tenureRidgelineToRows()}
        />
      </div>
    </Card>
  )
}

function MiniStat({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-2.5">
      <div className="truncate text-[11.5px] text-fg-3">{k}</div>
      <div className={`num mt-0.5 truncate text-[15px] font-semibold ${warn ? 'text-red' : 'text-fg'}`}>{v}</div>
    </div>
  )
}
