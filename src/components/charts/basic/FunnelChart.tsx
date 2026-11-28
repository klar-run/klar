import { useId } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ChartLegend, ChartTooltip, formatter } from './core'
import { PLOT_FOCUS, autoFormat, crisp, emptyState, fitLabel, ink, over, signedPct, textW, useActive, useFontsReady, tipRows } from './util-b'

export interface FunnelStage {
  label: string
  value: number
  /** Same stage in the comparison period; drawn as a dashed outline. */
  previous?: number
}

export interface FunnelChartProps {
  stages: FunnelStage[]
  height?: number
  color?: string
  /** Step conversion (from the previous stage) on each connector. */
  showConversion?: boolean
  /** How many were lost between two stages, under each connector. */
  showDropoff?: boolean
  /** Draw the `previous` values as an outline. */
  comparison?: boolean
  currentLabel?: string
  previousLabel?: string
  /** Caption after each stage's share of the first stage. */
  overallLabel?: string
  /** Word after the lost count, e.g. "lost" or "dropped". */
  dropLabel?: string
  locale?: string
  currency?: string
  format?: (v: number) => string
  emptyLabel?: string
  className?: string
  ariaLabel?: string
}

/** Rows for CSV export: value, step conversion, overall share and drop-off per stage. */
export function funnelChartToRows(stages: FunnelStage[]) {
  const first = stages[0]?.value || 0
  return stages.map((s, i) => {
    const prev = i > 0 ? stages[i - 1].value : null
    return {
      stage: s.label,
      value: s.value,
      conversionFromPrevious: prev ? s.value / prev : null,
      overall: first ? s.value / first : null,
      dropped: prev != null ? prev - s.value : null,
      ...(s.previous != null ? { previous: s.previous } : {}),
    }
  })
}

/**
 * Funnel chart: stages left to right as bars whose height is the stage's value,
 * joined by smooth tapered connectors. Each stage prints its value and its share
 * of the first stage; each connector carries the step conversion, with the
 * number lost beneath it and the lost share hatched. An optional comparison
 * period is drawn as a dashed outline on the same scale.
 * Data: `{ label, value, previous? }[]`, in funnel order.
 */
export function FunnelChart({
  stages,
  height = 340,
  color = 'var(--accent)',
  showConversion = true,
  showDropoff = true,
  comparison = true,
  currentLabel = 'Current',
  previousLabel = 'Previous',
  overallLabel = 'of top',
  dropLabel = 'lost',
  locale,
  currency,
  format,
  emptyLabel = 'No data',
  className,
  ariaLabel = 'Funnel chart',
}: FunnelChartProps) {
  useFontsReady()
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const f = formatter(locale, currency)
  const n = stages.length
  const fmt = format ?? autoFormat(f, stages.map((s) => s.value), currency, locale)
  const full = format ?? ((v: number) => (currency ? f.currency(v) : f.number(v)))
  const hasPrev = comparison && stages.some((s) => s.previous != null)

  const BAR = 0.4
  // The last column is only a bar wide, so its header needs room to finish.
  const lastHead = n ? Math.max(textW(stages[n - 1].label, 12, 500), textW(fmt(stages[n - 1].value), 17, 600, true), textW(`${f.percent(0.029, 1)} ${overallLabel}`, 11, 400, true)) + 12 : 0
  const colW0 = n > 1 ? width / (n - 1 + BAR) : width
  const colW = n > 1 ? (width - Math.max(0, lastHead - colW0 * BAR)) / (n - 1 + BAR) : width
  const barW = Math.max(6, Math.round(colW * BAR))
  const headH = 68
  const footH = showDropoff && n > 1 ? 30 : 8
  const plotH = Math.max(40, height - headH - footH)
  const cy = Math.round(headH + plotH / 2)
  const maxV = Math.max(1e-9, ...stages.map((s) => Math.max(s.value, hasPrev ? (s.previous ?? 0) : 0)))
  const hOf = (v: number) => Math.max(3, Math.round(((v / maxV) * plotH) / 2) * 2)
  const xOf = (i: number) => Math.round(i * colW)
  const first = stages[0]?.value || 0

  const { active, pointer, keys } = useActive(ref, n, (p) => {
    if (p.x < 0 || p.x > width) return null
    return Math.min(n - 1, Math.max(0, Math.floor((p.x + (colW - barW) / 2) / colW)))
  })

  if (!n) return emptyState(emptyLabel, height)

  const stageColor = (i: number) => over(color, n === 1 ? 100 : 100 - (i * 42) / (n - 1))
  const taper = (xa: number, ha: number, xb: number, hb: number) => {
    const mx = (xa + xb) / 2
    return `M${xa},${cy - ha / 2}C${mx},${cy - ha / 2} ${mx},${cy - hb / 2} ${xb},${cy - hb / 2}L${xb},${cy + hb / 2}C${mx},${cy + hb / 2} ${mx},${cy + ha / 2} ${xa},${cy + ha / 2}Z`
  }
  const wedge = (xa: number, ha: number, xb: number, hb: number, sign: 1 | -1) => {
    const mx = (xa + xb) / 2
    const ya = cy + (sign * ha) / 2
    const yb = cy + (sign * hb) / 2
    return `M${xa},${ya}C${mx},${ya} ${mx},${yb} ${xb},${yb}L${xb},${ya}Z`
  }
  const outline = (vals: number[]) => {
    let top = ''
    let bot = ''
    vals.forEach((v, i) => {
      const h = hOf(v)
      const x = xOf(i)
      if (i === 0) {
        top += `M${x},${cy - h / 2}H${x + barW}`
        bot = `H${x}Z`
      } else {
        const px = xOf(i - 1) + barW
        const ph = hOf(vals[i - 1])
        const mx = (px + x) / 2
        top += `C${mx},${cy - ph / 2} ${mx},${cy - h / 2} ${x},${cy - h / 2}H${x + barW}`
        bot = `H${x}C${mx},${cy + h / 2} ${mx},${cy + ph / 2} ${px},${cy + ph / 2}` + bot
      }
      if (i === vals.length - 1) top += `V${cy + h / 2}`
    })
    return top + bot
  }

  const a = active != null ? stages[active] : null
  const prevOf = active != null && active > 0 ? stages[active - 1].value : null

  return (
    <div role="figure" aria-label={ariaLabel} className={cn('w-full', className)}>
      {hasPrev && (
        <ChartLegend
          className="mb-3"
          items={[
            { id: 'cur', label: currentLabel, color, mark: 'bar' },
            { id: 'prev', label: previousLabel, color: 'var(--fg-3)', mark: 'dash' },
          ]}
        />
      )}
      <div
        ref={ref}
        {...pointer}
        {...keys}
        role="group"
        aria-label={`${ariaLabel}. Use the arrow keys to read each stage.`}
        className={cn('relative w-full select-none', PLOT_FOCUS)}
        style={{ height, ...pointer.style }}
      >
        {width > 0 && (
          <svg width={width} height={height} className="block overflow-visible" aria-hidden>
            <defs>
              <pattern id={`${uid}-h`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} y1={0} x2={0} y2={5} stroke="var(--fg-4)" strokeWidth={1.1} />
              </pattern>
              {stages.slice(0, -1).map((_, i) => (
                <linearGradient key={i} id={`${uid}-c${i}`} gradientUnits="userSpaceOnUse" x1={xOf(i) + barW} x2={xOf(i + 1)} y1={0} y2={0}>
                  <stop offset="0" stopColor={stageColor(i)} stopOpacity={0.42} />
                  <stop offset="1" stopColor={stageColor(i + 1)} stopOpacity={0.24} />
                </linearGradient>
              ))}
            </defs>

            {/* column rules */}
            {stages.map((_, i) => (
              <line key={i} x1={crisp(xOf(i))} x2={crisp(xOf(i))} y1={0} y2={headH - 12} stroke="var(--border-strong)" />
            ))}

            {stages.map((s, i) => {
              const x = xOf(i)
              const h = hOf(s.value)
              const dim = active != null && active !== i
              const next = stages[i + 1]
              const share = first ? s.value / first : 0
              const xn = xOf(i + 1)
              const lost = next ? s.value - next.value : 0
              const gap = xn - (x + barW)
              const dropText = `−${fmt(Math.abs(lost))}`
              const dropFull = `${dropText} ${dropLabel}`
              const head = colW - 12
              return (
                <g key={s.label + i}>
                  {/* header */}
                  <g opacity={dim ? 0.55 : 1} style={{ transition: 'opacity .15s' }}>
                    <text x={x + 9} y={13} className="fill-fg-2 text-[12px] font-medium">
                      {fitLabel(s.label, (i === n - 1 ? Math.max(barW, width - x) : head) - 4, 12, 500)}
                    </text>
                    <text x={x + 9} y={35} className="num fill-fg text-[17px] font-semibold tracking-tight">
                      {fmt(s.value)}
                    </text>
                    <text x={x + 9} y={51} className="num fill-fg-3 text-[11px]">
                      {i === 0 ? f.percent(1) : `${f.percent(share, share < 0.1 ? 1 : 0)} ${overallLabel}`}
                    </text>
                  </g>

                  {/* connector to the next stage */}
                  {next && (
                    <g opacity={active != null && active !== i && active !== i + 1 ? 0.4 : 1} style={{ transition: 'opacity .15s' }} className="anim-fade">
                      <path d={wedge(x + barW, h, xn, hOf(next.value), -1)} fill={`url(#${uid}-h)`} opacity={0.5} />
                      <path d={wedge(x + barW, h, xn, hOf(next.value), 1)} fill={`url(#${uid}-h)`} opacity={0.5} />
                      <path d={taper(x + barW, h, xn, hOf(next.value))} fill={`url(#${uid}-c${i})`} />
                      {showDropoff && (
                        <text x={(x + barW + xn) / 2} y={height - 9} textAnchor="middle" className="num text-[11px] font-medium" fill={ink('var(--red)', 80)}>
                          {textW(dropFull, 11, 500, true) <= gap + barW * 0.6 ? (
                            <>
                              {dropText}
                              <tspan className="fill-fg-3 font-normal"> {dropLabel}</tspan>
                            </>
                          ) : textW(dropText, 11, 500, true) <= gap + barW * 0.6 ? (
                            dropText
                          ) : null}
                        </text>
                      )}
                    </g>
                  )}

                  {/* stage bar */}
                  <rect
                    x={x}
                    y={cy - h / 2}
                    width={barW}
                    height={h}
                    rx={Math.min(4, h / 2)}
                    fill={stageColor(i)}
                    opacity={dim ? 0.5 : 1}
                    className="anim-grow-y"
                    style={{ transformBox: 'fill-box', transformOrigin: 'center', animationDelay: `${i * 70}ms`, transition: 'opacity .15s' }}
                  />
                </g>
              )
            })}

            {hasPrev && (
              <path
                d={outline(stages.map((s) => s.previous ?? 0))}
                fill="none"
                stroke="var(--fg-3)"
                strokeWidth={1.25}
                strokeDasharray="4 3"
                strokeLinejoin="round"
                className="anim-fade"
                style={{ animationDelay: '300ms' }}
              />
            )}

            {/* step conversion pills sit above everything */}
            {showConversion &&
              stages.slice(0, -1).map((s, i) => {
                const conv = s.value ? stages[i + 1].value / s.value : 0
                const convText = f.percent(conv, conv < 0.1 ? 1 : 0)
                const cw = Math.round(textW(convText, 11, 600, true) + 14)
                const xa = xOf(i) + barW
                const xn = xOf(i + 1)
                if (xn - xa < cw + 6) return null
                const px = Math.round((xa + xn) / 2 - cw / 2)
                return (
                  <g key={i} className="anim-fade" opacity={active != null && active !== i && active !== i + 1 ? 0.4 : 1} style={{ transition: 'opacity .15s', animationDelay: '350ms' }}>
                    <rect x={px + 0.5} y={cy - 10.5} width={cw} height={21} rx={10.5} fill="var(--surface)" stroke="var(--border-strong)" />
                    <text x={px + 0.5 + cw / 2} y={cy + 4} textAnchor="middle" className="num fill-fg text-[11px] font-semibold">
                      {convText}
                    </text>
                  </g>
                )
              })}
          </svg>
        )}

        {a && active != null && width > 0 && (
          <ChartTooltip
            x={xOf(active) + barW + 2}
            y={cy}
            containerWidth={width}
            width={200}
            title={a.label}
            rows={tipRows([
              { label: currentLabel, value: full(a.value), color: stageColor(active) },
              ...(first ? [{ label: `Share ${overallLabel}`, value: f.percent(a.value / first, 1), strong: false }] : []),
              ...(prevOf ? [{ label: `From ${stages[active - 1].label}`, value: f.percent(a.value / prevOf, 1), strong: false }] : []),
              ...(prevOf != null ? [{ label: dropLabel[0].toUpperCase() + dropLabel.slice(1), value: `−${full(prevOf - a.value)}`, strong: false }] : []),
              ...(hasPrev && a.previous != null ? [{ label: previousLabel, value: full(a.previous), strong: false }] : []),
            ])}
            footer={hasPrev && a.previous ? `${signedPct(f, (a.value - a.previous) / a.previous)} vs ${previousLabel.toLowerCase()}` : undefined}
          />
        )}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'stage', label: 'Stage' },
          { key: 'value', label: currentLabel, format: (v) => full(v as number) },
          { key: 'conversionFromPrevious', label: 'Conversion from previous stage', format: (v) => (v == null ? '–' : f.percent(v as number, 1)) },
          { key: 'overall', label: `Share ${overallLabel}`, format: (v) => (v == null ? '–' : f.percent(v as number, 1)) },
          { key: 'dropped', label: 'Lost from previous stage', format: (v) => (v == null ? '–' : full(v as number)) },
          ...(hasPrev ? [{ key: 'previous', label: previousLabel, format: (v: unknown) => (v == null ? '–' : full(v as number)) }] : []),
        ]}
        rows={funnelChartToRows(stages)}
      />
    </div>
  )
}
