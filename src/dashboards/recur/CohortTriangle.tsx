import { Fragment, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { smoothPath } from '@/components/charts'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { cohortAverage, cohortLabels, cohorts, cohortSizes } from './data'

const LO = 86
const HI = 120

/** Violet sequential ramp; > 100% (net expansion) goes deepest. */
function cellStyle(v: number) {
  const t = Math.max(0, Math.min(1, (v - LO) / (HI - LO)))
  const pct = Math.round(7 + t * 85)
  return {
    background: `color-mix(in oklab, var(--accent) ${pct}%, var(--surface-2))`,
    color: t > 0.6 ? '#fff' : 'var(--fg)',
  }
}

/** Flat rows (one per cohort, one column per month, % of M0 MRR) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function cohortTriangleToRows(
  data: (number | null | undefined)[][] = cohorts,
  labels: string[] = cohortLabels,
  sizes: number[] = cohortSizes,
) {
  return data.map((row, i) => {
    const out: Record<string, unknown> = { cohort: labels[i], accounts: sizes[i] }
    row.forEach((v, m) => (out[`M${m}`] = v ?? null))
    return out
  })
}

/**
 * Revenue-retention triangle (HTML grid). Hover or tap a cell (drag to scrub
 * on touch); focus + arrow keys walk the cells, Escape clears. Comfortable up
 * to ~24 × 24 cohorts.
 */
export function CohortTriangle({
  className,
  locale,
  ariaLabel = 'Net revenue retention by monthly cohort',
}: {
  className?: string
  /** Number locale for the percentages, e.g. 'de-DE'. Default output is en-US. */
  locale?: string
  ariaLabel?: string
}) {
  const [hover, setHover] = useState<[number, number] | null>(null)
  const cols = 12
  const lf = locale ? formatter(locale) : null
  const pct = (v: number) => (lf ? lf.percent(v / 100) : `${v}%`)
  // Default path keeps the original `{v}%` text nodes so rendering is byte-identical.
  const pctNode = (v: number) => (lf ? lf.percent(v / 100) : <>{v}%</>)
  const valid = (i: number, m: number) => i >= 0 && i < cohorts.length && m >= 0 && m < cols && cohorts[i][m] != null
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const [i, m] = hover ?? [-1, -1]
    let next: [number, number] | null | undefined
    const rowEnd = (r: number) => {
      let k = cols - 1
      while (k > 0 && !valid(r, k)) k--
      return k
    }
    if (e.key === 'Escape') {
      if (hover == null) return // let the page handle Escape
      e.stopPropagation()
      next = null
    }
    else if (!hover && /^Arrow|Home|End/.test(e.key)) next = [0, 0]
    else if (e.key === 'ArrowRight') next = valid(i, m + 1) ? [i, m + 1] : [i, m]
    else if (e.key === 'ArrowLeft') next = [i, Math.max(0, m - 1)]
    else if (e.key === 'ArrowDown') next = i + 1 < cohorts.length ? [i + 1, Math.min(m, rowEnd(i + 1))] : [i, m]
    else if (e.key === 'ArrowUp') next = [Math.max(0, i - 1), m]
    else if (e.key === 'Home') next = [i, 0]
    else if (e.key === 'End') next = [i, rowEnd(i)]
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }
  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || e.buttons === 0) return
    const cell = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-cell]')
    if (cell && e.currentTarget.contains(cell)) {
      const [i, m] = cell.dataset.cell!.split(',').map(Number)
      setHover([i, m])
    }
  }
  return (
    <div
      role="figure"
      aria-label={`${ariaLabel}. ${cohorts.length} cohorts, ${cohortLabels[0]} to ${cohortLabels[cohortLabels.length - 1]}; month 11 average ${pct(cohortAverage[11])}. Use arrow keys to read cells.`}
      tabIndex={0}
      className={cn('relative', FOCUS_RING, className)}
      style={{ touchAction: 'pan-y' }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerMove={scrub}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      <ChartDataTable
        caption={`${ariaLabel} (% of month-0 MRR)`}
        columns={[
          { key: 'cohort', label: 'Cohort' },
          { key: 'accounts', label: 'Accounts', align: 'right' },
          ...Array.from({ length: cols }, (_, m) => ({ key: `M${m}`, label: `Month ${m}`, align: 'right' as const, format: (v: unknown) => (v == null ? '–' : pct(v as number)) })),
        ]}
        rows={cohortTriangleToRows()}
      />
      <div
        className="grid gap-[3px]"
        style={{ gridTemplateColumns: `minmax(104px, 128px) repeat(${cols}, minmax(0, 1fr))` }}
      >
        {/* header */}
        <div className="flex items-end pb-1.5 text-[11.5px] font-medium text-fg-3">Cohort · accts</div>
        {Array.from({ length: cols }, (_, m) => (
          <div
            key={m}
            className={cn(
              'num pb-1.5 text-center text-[11.5px] transition-colors',
              hover?.[1] === m ? 'font-semibold text-fg' : 'text-fg-3',
            )}
          >
            M{m}
          </div>
        ))}

        {cohorts.map((row, i) => (
          <Fragment key={i}>
            <div
              className={cn(
                'flex h-[30px] items-center justify-between gap-2 rounded-lg pr-2 pl-0.5 transition-colors',
                hover?.[0] === i && 'bg-surface-3',
              )}
            >
              <span className={cn('text-[12.5px] whitespace-nowrap', hover?.[0] === i ? 'font-semibold text-fg' : 'text-fg-2')}>
                {cohortLabels[i]}
              </span>
              <span className="num text-[11.5px] text-fg-3">{cohortSizes[i]}</span>
            </div>
            {Array.from({ length: cols }, (_, m) => {
              const v = row[m]
              if (v == null) {
                return (
                  <div key={m} className="grid h-[30px] place-items-center">
                    <span className="size-[3px] rounded-full bg-fg-4 opacity-50" />
                  </div>
                )
              }
              const on = hover && (hover[0] === i || hover[1] === m)
              const exact = hover && hover[0] === i && hover[1] === m
              return (
                <div
                  key={m}
                  data-cell={`${i},${m}`}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover([i, m])}
                  onPointerDown={() => setHover([i, m])}
                  className={cn(
                    'num anim-fade grid h-[30px] cursor-default place-items-center rounded-[7px] text-[11.5px] font-medium transition-[opacity,box-shadow] duration-150',
                    hover && !on && 'opacity-45',
                    exact && 'shadow-[0_0_0_2px_var(--surface),0_0_0_3.5px_var(--accent)]',
                  )}
                  style={{ ...cellStyle(v), animationDelay: `${(i + m) * 18}ms` }}
                >
                  {pctNode(v)}
                </div>
              )
            })}
          </Fragment>
        ))}

        {/* average */}
        <div className="col-span-full my-1 h-px bg-border" />
        <div className="flex h-[30px] items-center pl-0.5 text-[12.5px] font-semibold text-fg">Average</div>
        {cohortAverage.map((v, m) => (
          <div
            key={m}
            className={cn(
              'num grid h-[30px] place-items-center rounded-[7px] border text-[11.5px] font-semibold transition-colors',
              hover?.[1] === m ? 'border-accent text-fg' : 'border-border text-fg-2',
            )}
            style={{ background: `color-mix(in oklab, var(--accent) ${Math.round(Math.max(0, (v - LO) / (HI - LO)) * 22)}%, var(--surface))` }}
          >
            {pctNode(v)}
          </div>
        ))}
      </div>

      {hover && cohorts[hover[0]][hover[1]] != null && (
        <div className="pointer-events-none absolute -top-2 right-0 flex -translate-y-full items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[12px] shadow-pop">
          <span className="text-fg-3">
            {cohortLabels[hover[0]]} cohort · month {hover[1]}
          </span>
          <span className="num font-semibold">{pct(cohorts[hover[0]][hover[1]])} of M0 MRR</span>
          <span className="num text-fg-3">
            ({cohorts[hover[0]][hover[1]] - cohortAverage[hover[1]] >= 0 ? '+' : ''}
            {cohorts[hover[0]][hover[1]] - cohortAverage[hover[1]]} pts vs avg)
          </span>
        </div>
      )}
    </div>
  )
}

/** Legend ramp for the triangle. */
export function CohortRamp() {
  return (
    <div className="flex items-center gap-2 text-[11.5px] text-fg-3">
      <span className="num">{LO}%</span>
      <span className="flex gap-[2px]">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="h-2.5 w-3.5 rounded-[3px]" style={cellStyle(LO + ((HI - LO) * i) / 6)} />
        ))}
      </span>
      <span className="num">{HI}%+</span>
    </div>
  )
}

/** Flat rows for `exportCsv`: average, best (Jun 26) and weakest (May 26) cohort by month. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function retentionCurvesToRows() {
  return cohortAverage.map((v, m) => ({ month: `M${m}`, average: v, best: cohorts[6][m] ?? null, weakest: cohorts[5][m] ?? null }))
}

/** Side panel: average curve vs. best and weakest cohort. Static (no readout). */
export function RetentionCurves({ className, ariaLabel = 'Retention curves: average vs best and weakest cohort' }: { className?: string; ariaLabel?: string }) {
  const [ref, { width }] = useMeasure()
  const height = 150
  const pad = { l: 4, r: 30, t: 10, b: 18 }
  const iw = Math.max(0, width - pad.l - pad.r)
  const ih = height - pad.t - pad.b
  const lo = 84
  const hi = 122
  const x = (m: number) => pad.l + (m / 11) * iw
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih
  const best = cohorts[6] // Jun 26
  const weak = cohorts[5] // May 26
  const line = (r: number[]) => smoothPath(r.map((v, m) => [x(m), y(v)] as [number, number]))
  return (
    <div ref={ref} role="figure" aria-label={`${ariaLabel}. Average reaches ${cohortAverage[11]}% by month 11.`} className={cn('relative w-full', className)} style={{ height }}>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'month', label: 'Month' },
          { key: 'average', label: 'Average %', align: 'right' },
          { key: 'best', label: 'Jun 26 %', align: 'right' },
          { key: 'weakest', label: 'May 26 %', align: 'right' },
        ]}
        rows={retentionCurvesToRows()}
      />
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <line x1={pad.l} x2={pad.l + iw} y1={y(100)} y2={y(100)} stroke="var(--fg-4)" strokeDasharray="3 4" />
          <text x={pad.l + iw + 6} y={y(100) + 4} className="num fill-fg-3 text-[10.5px]">
            100%
          </text>
          <path d={line(weak)} fill="none" stroke="var(--fg-4)" strokeWidth={1.5} />
          <path d={line(best)} fill="none" stroke="color-mix(in oklab, var(--accent) 50%, transparent)" strokeWidth={1.5} strokeDasharray="4 3" />
          <path
            d={`${line(cohortAverage)}L${x(11)},${y(lo)}L${x(0)},${y(lo)}Z`}
            fill="color-mix(in oklab, var(--accent) 10%, transparent)"
          />
          <path d={line(cohortAverage)} fill="none" stroke="var(--accent)" strokeWidth={2.25} strokeLinecap="round" />
          <circle cx={x(11)} cy={y(cohortAverage[11])} r={4} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2} />
          <text x={x(11) + 7} y={y(cohortAverage[11]) + 4} className="num fill-fg text-[11px] font-semibold">
            {cohortAverage[11]}%
          </text>
          {/* crossover marker */}
          {(() => {
            const m = cohortAverage.findIndex((v, i) => i > 0 && v >= 100)
            return m > 0 ? (
              <g>
                <line x1={x(m)} x2={x(m)} y1={y(100)} y2={pad.t + ih} stroke="var(--accent)" strokeOpacity={0.4} />
                <circle cx={x(m)} cy={y(cohortAverage[m])} r={3} fill="var(--accent)" />
              </g>
            ) : null
          })()}
          {[0, 3, 6, 9, 11].map((m) => (
            <text key={m} x={x(m)} y={height - 3} textAnchor={m === 0 ? 'start' : 'middle'} className="num fill-fg-3 text-[10.5px]">
              M{m}
            </text>
          ))}
        </svg>
      )}
    </div>
  )
}
