import { useId } from 'react'
import { Card, CardHeader, Legend, SelectButton } from '@/components/ui'
import { smoothPath, Tooltip } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { flow } from './data'

/** One row per month: headcount, plan, hires and exits. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function headcountFlowToRows(data: typeof flow = flow) {
  return data.map((f) => ({ month: `${f.m} ${f.year}`, headcount: f.hc, plan: f.plan, hires: f.hires, exits: f.exits }))
}

/**
 * Headcount area on top, hires (up) and exits (down) as diverging bars below.
 * Hover, drag, tap or use the arrow keys to read a month. Comfortable for 6–24 months.
 */
export function HeadcountFlow({ ariaLabel = 'Headcount growth, hires and exits by month' }: { ariaLabel?: string } = {}) {
  const [ref, { width }] = useMeasure()
  const gid = useId().replace(/:/g, '')
  const nav = useChartHover(flow.length)

  const H = 280
  const padL = 34
  const padR = 8
  const lineTop = 14
  const lineBot = 138
  const axisY = 214
  const barMax = 52
  const lo = 370
  const hi = 420
  const n = flow.length
  const step = (width - padL - padR) / n
  const cx = (i: number) => padL + step * (i + 0.5)
  const ly = (v: number) => lineBot - ((v - lo) / (hi - lo)) * (lineBot - lineTop)
  const maxBar = 10
  const bh = (v: number) => (v / maxBar) * barMax
  const bw = Math.min(16, step * 0.38)
  const p = nav.point
  const hover = p ? (step > 0 && p.x >= padL && p.x < padL + step * n ? Math.floor((p.x - padL) / step) : null) : (nav.key?.i ?? null)

  const pts = flow.map((f, i) => [cx(i), ly(f.hc)] as [number, number])
  const planPts = flow.map((f, i) => [cx(i), ly(f.plan)] as [number, number])
  const line = smoothPath(pts)
  const last = flow[n - 1]
  const totalHires = flow.reduce((a, f) => a + f.hires, 0)
  const totalExits = flow.reduce((a, f) => a + f.exits, 0)

  return (
    <Card className="flex flex-col p-6">
      <CardHeader title="Headcount growth" subtitle="Dec 2025 – Nov 2026" action={<SelectButton>12 months</SelectButton>} />
      <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-2">
        <div className="flex items-baseline gap-2">
          <span className="num text-[30px] leading-none font-medium tracking-[-0.04em]">+{last.hc - 375}</span>
          <span className="text-[13px] text-fg-3">net in 12 months</span>
        </div>
        <div className="flex gap-4 text-[12.5px] text-fg-3">
          <span>
            <span className="num font-semibold text-fg">{totalHires}</span> hires
          </span>
          <span>
            <span className="num font-semibold text-fg">{totalExits}</span> exits
          </span>
        </div>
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
        aria-label={`${ariaLabel}. Use arrow keys to read each month.`}
        className={cn('relative mt-3 flex-1', FOCUS_RING)}
        style={{ ...nav.bind.style, minHeight: H }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="block" role="img" aria-label={`${ariaLabel}: ${flow[0].hc} to ${last.hc} people, ${totalHires} hires and ${totalExits} exits.`}>
            <defs>
              <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            {[380, 400, 420].map((v) => (
              <g key={v}>
                <line x1={padL} x2={width - padR} y1={ly(v)} y2={ly(v)} stroke="var(--border)" strokeDasharray="2 4" />
                <text x={padL - 8} y={ly(v)} textAnchor="end" dominantBaseline="central" className="num fill-fg-3 text-[10.5px]">
                  {v}
                </text>
              </g>
            ))}
            {/* hover column */}
            {hover != null && <rect x={cx(hover) - step / 2 + 2} y={4} width={step - 4} height={H - 26} rx={8} fill="var(--surface-3)" />}
            <path d={`${line}L${cx(n - 1)},${lineBot + 8}L${cx(0)},${lineBot + 8}Z`} fill={`url(#${gid})`} />
            <path d={smoothPath(planPts)} fill="none" stroke="var(--fg-4)" strokeWidth={1.25} strokeDasharray="4 4" />
            <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.25} strokeLinecap="round" />
            {flow.map((f, i) => (
              <circle
                key={i}
                cx={cx(i)}
                cy={ly(f.hc)}
                r={i === n - 1 || hover === i ? 4 : 2.25}
                fill={i === n - 1 || hover === i ? 'var(--accent)' : 'var(--surface)'}
                stroke="var(--accent)"
                strokeWidth={1.5}
              />
            ))}
            <g transform={`translate(${cx(n - 1)},${ly(last.hc) - 14})`}>
              <rect x={-36} y={-11} width={36} height={20} rx={6} fill="var(--invert)" />
              <text x={-18} y={0} textAnchor="middle" dominantBaseline="central" className="num fill-invert-fg text-[11px] font-semibold">
                {last.hc}
              </text>
            </g>

            {/* diverging flow bars */}
            <text x={padL - 8} y={axisY - barMax / 2} textAnchor="end" dominantBaseline="central" className="fill-fg-3 text-[10px]">
              in
            </text>
            <text x={padL - 8} y={axisY + barMax / 2} textAnchor="end" dominantBaseline="central" className="fill-fg-3 text-[10px]">
              out
            </text>
            <line x1={padL} x2={width - padR} y1={axisY} y2={axisY} stroke="var(--border-strong)" />
            {flow.map((f, i) => (
              <g key={i}>
                <rect
                  className="anim-grow-y"
                  style={{ transformOrigin: `0 ${axisY}px`, transformBox: 'view-box', animationDelay: `${i * 30}ms` }}
                  x={cx(i) - bw / 2}
                  y={axisY - 2 - bh(f.hires)}
                  width={bw}
                  height={bh(f.hires)}
                  rx={Math.min(4, bw / 2)}
                  fill={i >= n - 3 ? 'var(--green)' : 'color-mix(in oklab, var(--green) 55%, var(--surface))'}
                />
                <rect
                  x={cx(i) - bw / 2}
                  y={axisY + 2}
                  width={bw}
                  height={bh(f.exits)}
                  rx={Math.min(4, bw / 2)}
                  fill={i >= n - 3 ? 'color-mix(in oklab, var(--red) 80%, var(--surface))' : 'color-mix(in oklab, var(--red) 42%, var(--surface))'}
                />
                <text x={cx(i)} y={H - 6} textAnchor="middle" className={`text-[11px] ${hover === i ? 'fill-fg font-medium' : 'fill-fg-3'}`}>
                  {f.m}
                </text>
              </g>
            ))}
            {/* quarter bracket */}
            <path
              d={`M${cx(n - 3) - step / 2 + 4},${axisY - barMax - 12}v-4h${step * 3 - 8}v4`}
              fill="none"
              stroke="var(--fg-4)"
            />
            <text x={cx(n - 2)} y={axisY - barMax - 20} textAnchor="middle" className="fill-fg-2 text-[10.5px] font-medium">
              Q4 · +18 net
            </text>
          </svg>
        )}
        {hover != null && width > 0 && (
          <Tooltip
            x={cx(hover)}
            y={ly(flow[hover].hc)}
            containerWidth={width}
            title={`${flow[hover].m} ${flow[hover].year}`}
            rows={[
              { label: 'Headcount', value: flow[hover].hc, color: 'var(--accent)' },
              { label: 'Hires', value: `+${flow[hover].hires}`, color: 'var(--green)' },
              { label: 'Exits', value: `−${flow[hover].exits}`, color: 'var(--red)' },
              { label: 'Plan', value: flow[hover].plan, color: 'var(--fg-4)' },
            ]}
          />
        )}
        <span className="sr-only" aria-live="polite">
          {hover != null ? `${flow[hover].m} ${flow[hover].year}: headcount ${flow[hover].hc}, ${flow[hover].hires} hires, ${flow[hover].exits} exits, plan ${flow[hover].plan}` : ''}
        </span>
        <ChartDataTable
          caption={ariaLabel}
          columns={[
            { key: 'month', label: 'Month' },
            { key: 'headcount', label: 'Headcount' },
            { key: 'plan', label: 'Plan' },
            { key: 'hires', label: 'Hires' },
            { key: 'exits', label: 'Exits' },
          ]}
          rows={headcountFlowToRows()}
        />
      </div>
      <Legend
        className="mt-3"
        items={[
          { label: 'Headcount', color: 'var(--accent)' },
          { label: 'Plan', color: 'var(--fg-4)' },
          { label: 'Hires', color: 'var(--green)' },
          { label: 'Exits', color: 'var(--red)' },
        ]}
      />
    </Card>
  )
}
