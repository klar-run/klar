import { useId, useState, type PointerEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import { Tooltip } from '@/components/charts'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { stages } from './data'

const baseM = (v: number) => `$${v.toFixed(1)}M`

/** Flat rows (one per stage, $M) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function stageFlowToRows(data: typeof stages = stages) {
  return data.map((s, i) => ({
    stage: s.label,
    reachedM: s.reached,
    openM: s.open,
    deals: s.deals,
    lostM: s.lost,
    lostDeals: s.lostDeals,
    advancedPct: i < data.length - 1 ? Math.round((data[i + 1].reached / s.reached) * 100) : null,
  }))
}

/**
 * Stage flow: one continuous tapered band, thickness = $ that reached each
 * stage this quarter. Lost value peels off the underside as thin ribbons.
 *
 * Hover, tap (drag to scrub) or focus + arrow keys reads a stage.
 * Comfortable with 3–8 stages (~140px per column).
 */
export function StageFlow({
  height = 360,
  className,
  locale,
  currency,
  ariaLabel = 'Pipeline stage flow, Q4 FY26',
}: {
  height?: number
  className?: string
  /** Number locale, e.g. 'de-DE'. Default output is en-US. */
  locale?: string
  currency?: string
  ariaLabel?: string
}) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [pointer, setHover] = useState<number | null>(null)
  const nav = useChartHover(stages.length)
  const hover = pointer ?? nav.key?.i ?? null
  const lf = locale || currency ? formatter(locale, currency) : null
  const m = (v: number) => (lf ? lf.currencyCompact(v * 1e6) : baseM(v))
  const pc = (v: number) => (lf ? lf.percent(v / 100) : `${v}%`)

  const n = stages.length
  const padX = 4
  const colW = (width - padX * 2) / n
  const xc = (i: number) => padX + colW * (i + 0.5)
  const pw = colW * 0.44
  const labelH = 78
  const maxT = Math.min(132, height * 0.36)
  const k = maxT / stages[0].reached
  const yc = labelH + 16 + maxT / 2
  const yEnd = height - 40
  const t = (i: number) => Math.max(10, stages[i].reached * k)

  // band outline
  let top = `M${padX + 2},${yc - t(0) / 2}`
  let bot = ''
  for (let i = 0; i < n; i++) {
    const x1 = i === n - 1 ? width - padX : xc(i) + pw / 2
    top += `L${x1},${yc - t(i) / 2}`
    if (i < n - 1) {
      const a = xc(i) + pw / 2
      const b = xc(i + 1) - pw / 2
      const mid = (a + b) / 2
      top += `C${mid},${yc - t(i) / 2} ${mid},${yc - t(i + 1) / 2} ${b},${yc - t(i + 1) / 2}`
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    const x1 = i === n - 1 ? width - padX : xc(i) + pw / 2
    const x0 = i === 0 ? padX + 2 : xc(i) - pw / 2
    if (i === n - 1) bot += `L${x1},${yc + t(i) / 2}`
    bot += `L${x0},${yc + t(i) / 2}`
    if (i > 0) {
      const a = xc(i - 1) + pw / 2
      const mid = (a + x0) / 2
      bot += `C${mid},${yc + t(i) / 2} ${mid},${yc + t(i - 1) / 2} ${a},${yc + t(i - 1) / 2}`
    }
  }
  const band = `${top}${bot}Z`
  const wonStart = (xc(n - 1) - pw / 2) / Math.max(1, width)

  const ribbons = stages.slice(0, -1).map((s, i) => {
    const tl = Math.max(2.5, s.lost * k)
    const yb = yc + t(i) / 2
    const xs = xc(i) - pw * 0.15
    const xe = xc(i) + pw / 2 + 6
    const r = Math.min(26, (yEnd - yb) * 0.6)
    const d =
      `M${xs},${yb}` +
      `L${xs + tl * 1.4},${yb - tl}` +
      `L${xe + tl - r},${yb - tl}` +
      `Q${xe + tl},${yb - tl} ${xe + tl},${yb - tl + r}` +
      `L${xe + tl},${yEnd}` +
      `L${xe},${yEnd}` +
      `L${xe},${yb + Math.max(0, r - tl)}` +
      `Q${xe},${yb} ${xe - Math.max(0, r - tl)},${yb}` +
      `Z`
    return { d, xe, tl, s }
  })

  const h = hover != null ? stages[hover] : null
  const colAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const sx = e.currentTarget.offsetWidth ? r.width / e.currentTarget.offsetWidth : 1
    return Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / (sx || 1) - padX) / (colW || 1))))
  }

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${m(stages[0].reached)} entered, ${m(stages[n - 1].reached)} won. Use arrow keys to read each stage.`}
      tabIndex={0}
      className={cn('relative w-full select-none', FOCUS_RING, className)}
      style={{ height, touchAction: 'pan-y' }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onPointerDown={(e) => e.pointerType !== 'mouse' && setHover(colAt(e))}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' && e.buttons > 0) setHover(colAt(e))
        else if (e.pointerType === 'mouse' && nav.key) nav.bind.onBlur()
      }}
      onKeyDown={(e) => {
        // Escape clears the readout first; with nothing selected it reaches the page.
        if (e.key === 'Escape' && hover != null) e.stopPropagation()
        setHover(null)
        nav.bind.onKeyDown(e)
      }}
      onBlur={() => {
        setHover(null)
        nav.bind.onBlur()
      }}
    >
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'stage', label: 'Stage' },
          { key: 'reachedM', label: 'Entered', align: 'right', format: (v) => m(v as number) },
          { key: 'openM', label: 'Open now', align: 'right', format: (v) => m(v as number) },
          { key: 'deals', label: 'Deals', align: 'right' },
          { key: 'lostM', label: 'Lost', align: 'right', format: (v) => m(v as number) },
          { key: 'advancedPct', label: 'Advanced', align: 'right', format: (v) => (v == null ? '–' : pc(v as number)) },
        ]}
        rows={stageFlowToRows()}
      />
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            <linearGradient id={`${gid}-band`} gradientUnits="userSpaceOnUse" x1={0} x2={width} y1={0} y2={0}>
              <stop offset="0" stopColor="color-mix(in oklab, var(--accent) 40%, var(--surface))" />
              <stop offset={wonStart - 0.04} stopColor="var(--accent)" />
              <stop offset={wonStart} stopColor="color-mix(in oklab, var(--accent) 50%, var(--green))" />
              <stop offset={wonStart + 0.06} stopColor="var(--green)" />
              <stop offset="1" stopColor="var(--green)" />
            </linearGradient>
            <linearGradient id={`${gid}-lost`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--red)" stopOpacity={0.62} />
              <stop offset="1" stopColor="var(--red)" stopOpacity={0.12} />
            </linearGradient>
          </defs>

          {/* column guides */}
          {stages.map((_, i) =>
            i > 0 ? (
              <line key={i} x1={padX + colW * i} x2={padX + colW * i} y1={4} y2={yEnd + 30} stroke="var(--border)" strokeDasharray="2 4" />
            ) : null,
          )}
          {hover != null && <rect x={padX + colW * hover + 3} y={0} width={colW - 6} height={height} rx={12} fill="color-mix(in oklab, var(--fg) 3.5%, transparent)" />}

          {/* lost baseline */}
          <line x1={padX} x2={width - padX} y1={yEnd} y2={yEnd} stroke="color-mix(in oklab, var(--red) 35%, var(--border))" strokeDasharray="1 3" strokeLinecap="round" />

          {/* band */}
          <g className="anim-fade">
            <path d={band} fill={`url(#${gid}-band)`} />
            <path d={top} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={1} />
          </g>

          {/* lost ribbons */}
          {ribbons.map((r, i) => (
            <path
              key={i}
              d={r.d}
              fill={`url(#${gid}-lost)`}
              className="anim-fade"
              style={{ animationDelay: `${400 + i * 80}ms`, opacity: hover != null && hover !== i ? 0.35 : 1, transition: 'opacity .2s' }}
            />
          ))}

          {/* in-band entered values */}
          {stages.map((s, i) => (
            <text key={s.key} x={xc(i)} y={yc + 4} textAnchor="middle" className="num text-[11.5px] font-semibold" fill={i <= 1 ? 'var(--fg)' : '#fff'}>
              {m(s.reached)}
            </text>
          ))}

          {/* hit areas */}
          {stages.map((_, i) => (
            <rect key={i} x={padX + colW * i} y={0} width={colW} height={height} fill="transparent" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)} />
          ))}

          {/* Headers, chips and lost labels for exported SVG/PNG only (HTML shows on screen). */}
          <g className="hidden" aria-hidden>
            {stages.map((s, i) => (
              <g key={s.key}>
                <text x={padX + colW * i + 12} y={14} fontSize={12.5} fontWeight={500} fill="var(--fg-2)">
                  {i + 1}  {s.label}
                </text>
                <text x={padX + colW * i + 12} y={46} fontSize={22} fontWeight={500} fill={s.key === 'won' ? 'var(--green)' : 'var(--fg)'}>
                  {m(s.open)}
                </text>
                <text x={padX + colW * i + 12} y={64} fontSize={11.5} fill="var(--fg-3)">
                  {s.deals} deals {s.key === 'won' ? 'won' : 'open'}
                </text>
                {i < n - 1 && (
                  <text x={padX + colW * (i + 1)} y={yc - 14} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="var(--fg)">
                    {pc(Math.round((stages[i + 1].reached / s.reached) * 100))} →
                  </text>
                )}
              </g>
            ))}
            {ribbons.map((r, i) => (
              <text key={i} x={r.xe - 2} y={yEnd + 18} fontSize={12} fontWeight={600} fill="var(--red)">
                −{m(r.s.lost)}
                <tspan x={r.xe - 2} dy={14} fontSize={11} fontWeight={400} fill="var(--fg-3)">
                  {r.s.lostDeals} lost
                </tspan>
              </text>
            ))}
          </g>
        </svg>
      )}

      {/* stage headers */}
      {width > 0 &&
        stages.map((s, i) => (
          <div key={s.key} className="pointer-events-none absolute top-0 px-3" style={{ left: padX + colW * i, width: colW }}>
            <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-fg-2">
              <span className="num grid size-[18px] place-items-center rounded-md bg-surface-3 text-[10.5px] text-fg-3">{i + 1}</span>
              <span className="truncate">{s.label}</span>
            </div>
            <div className={cn('num mt-2 text-[22px] leading-none font-medium tracking-[-0.03em]', s.key === 'won' && 'text-green')}>{m(s.open)}</div>
            <div className="num mt-1.5 text-[11.5px] text-fg-3">
              {s.deals} deals {s.key === 'won' ? 'won' : 'open'}
            </div>
          </div>
        ))}

      {/* conversion chips */}
      {width > 0 &&
        stages.slice(0, -1).map((s, i) => {
          const conv = Math.round((stages[i + 1].reached / s.reached) * 100)
          return (
            <span
              key={s.key}
              className="num pointer-events-none absolute flex h-6 -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-border bg-surface pr-2 pl-2.5 text-[11.5px] font-semibold text-fg shadow-btn"
              style={{ left: padX + colW * (i + 1), top: yc }}
            >
              {lf ? pc(conv) : <>{conv}%</>}
              <ArrowRight size={11} className="text-fg-3" />
            </span>
          )
        })}

      {/* lost labels */}
      {width > 0 &&
        ribbons.map((r, i) => (
          <div key={i} className="pointer-events-none absolute leading-tight" style={{ left: r.xe - 2, top: yEnd + 6 }}>
            <div className="num text-[12px] font-semibold text-red">−{m(r.s.lost)}</div>
            <div className="num text-[11px] text-fg-3">{r.s.lostDeals} lost</div>
          </div>
        ))}

      {h && hover != null && width > 0 && (
        <Tooltip
          x={xc(hover) + pw / 2}
          y={yc - 40}
          containerWidth={width}
          title={`${h.label} · Q4 FY26`}
          rows={[
            { label: 'Entered stage', value: m(h.reached), color: 'var(--accent)' },
            ...(h.key === 'won'
              ? [{ label: 'Deals won', value: h.deals }]
              : [
                  { label: 'Open now', value: `${m(h.open)} · ${h.deals}` },
                  { label: 'Lost', value: `${m(h.lost)} · ${h.lostDeals}`, color: 'var(--red)' },
                  { label: 'Advanced', value: pc(Math.round((stages[hover + 1].reached / h.reached) * 100)) },
                ]),
          ]}
        />
      )}
    </div>
  )
}
