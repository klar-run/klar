import { useState, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { smoothPath } from '../lines'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout } from './Readout'
import { markHover, ringRect, useChartNav, type NavPos } from './interaction'
import { biNumbers, dodge, niceDomain, niceTicks, signed, textW, trimTick } from './util'

export interface TornadoPoint {
  /** Input value. */
  input: number
  /** Change of the input from its base value (0.1 = +10%). */
  pct: number
  /** Model result at that input, all other inputs at base. */
  result: number
}

export interface TornadoRow {
  key: string
  label: string
  /** Input value at the low end and the model result there. */
  low: { input: number; result: number }
  high: { input: number; result: number }
  /** Input value in the base case. */
  baseInput?: number
  /** Formats the input values for the range label ("2% → 6%"). */
  inputFormat?: (v: number) => string
  /** Sweep from low to high for the spider view (from `tornadoFromModel`). */
  sweep?: TornadoPoint[]
}

export interface TornadoRange {
  key: string
  label: string
  low: number
  high: number
  inputFormat?: (v: number) => string
}

/**
 * One-at-a-time sensitivity: runs `model` at the base inputs, then for each range sets
 * that one input to its low and high value (all others at base). Rows come back sorted
 * by swing |high − low|, largest first, each with a sweep of `steps` points from low
 * through base to high for the spider view.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function tornadoFromModel<K extends string>(
  model: (inputs: Record<K, number>) => number,
  base: Record<K, number>,
  ranges: (TornadoRange & { key: K })[],
  { steps = 9 }: { steps?: number } = {},
): { base: number; rows: TornadoRow[] } {
  const baseResult = model({ ...base })
  const half = Math.max(1, Math.floor(steps / 2))
  const rows = ranges.map((r): TornadoRow => {
    const b = base[r.key]
    const at = (v: number) => model({ ...base, [r.key]: v })
    const pct = (v: number) => (b !== 0 ? (v - b) / Math.abs(b) : r.high !== r.low ? ((v - r.low) / (r.high - r.low)) * 2 - 1 : 0)
    const xs: number[] = []
    for (let i = 0; i <= half; i++) xs.push(r.low + ((b - r.low) * i) / half)
    for (let i = 1; i <= half; i++) xs.push(b + ((r.high - b) * i) / half)
    return {
      key: r.key,
      label: r.label,
      low: { input: r.low, result: at(r.low) },
      high: { input: r.high, result: at(r.high) },
      baseInput: b,
      inputFormat: r.inputFormat,
      sweep: xs.map((v) => ({ input: v, pct: pct(v), result: v === b ? baseResult : at(v) })),
    }
  })
  return { base: baseResult, rows: sortBySwing(rows) }
}

const swing = (r: TornadoRow) => Math.abs(r.high.result - r.low.result)
const sortBySwing = (rows: TornadoRow[]) => rows.map((r, i) => ({ r, i })).sort((a, b) => swing(b.r) - swing(a.r) || a.i - b.i).map((x) => x.r)

/** Flat rows for CSV export: one per input, sorted by swing, with its share of the summed squared swings. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function tornadoChartToRows(rows: TornadoRow[], base: number, sort = true) {
  const list = sort ? sortBySwing(rows) : rows
  const ss = list.reduce((s, r) => s + swing(r) ** 2, 0) || 1
  return list.map((r) => ({
    input: r.label,
    lowInput: r.low.input,
    highInput: r.high.input,
    lowResult: r.low.result,
    highResult: r.high.result,
    lowDelta: r.low.result - base,
    highDelta: r.high.result - base,
    swing: swing(r),
    varianceShare: swing(r) ** 2 / ss,
  }))
}

const SPIDER = ['var(--accent)', 'var(--blue)', 'var(--teal)', 'var(--violet)', 'var(--pink)']

/**
 * Tornado chart for sensitivity analysis: each input's low and high case as bars
 * either side of the base-case result, sorted by swing, with the input range
 * ("Churn 0.8% → 1.8%"), the result at each bar end and the swing (with its share of
 * the total squared swing) on the right. `mode="spider"` redraws the same analysis as
 * lines of result against % change of each input (the most sensitive inputs coloured).
 *
 * Data: `rows` (`TornadoRow[]`, e.g. from `tornadoFromModel(model, base, ranges)`)
 * and the `base` result.
 *
 * Interaction: hover, tap or drag over rows (tornado) or near points (spider); Tab to
 * the chart, then ↑/↓ step through inputs, ←/→ along a spider line, Esc clears.
 * Comfortable with 3–15 inputs.
 */
export function TornadoChart({
  rows: rowsIn,
  base,
  mode = 'tornado',
  sort = true,
  height: heightIn,
  format: formatIn,
  resultLabel = 'Result',
  baseLabel = 'Base case',
  lowColor = 'var(--blue)',
  highColor = 'var(--accent)',
  legend = true,
  locale,
  className,
  ariaLabel,
}: {
  rows: TornadoRow[]
  /** Model result with every input at base. */
  base: number
  mode?: 'tornado' | 'spider'
  /** Sort by swing, largest at the top (default true). */
  sort?: boolean
  /** Default: 64 + 40 px per input (tornado), 420 (spider). */
  height?: number
  /** Result values (default compact). */
  format?: (v: number) => string
  /** Name of the result, e.g. "NPV". */
  resultLabel?: string
  baseLabel?: string
  /** Bar colour when the input is at its low value. */
  lowColor?: string
  highColor?: string
  legend?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<NavPos | null>(null)
  const nums = biNumbers(locale)
  const format = formatIn ?? nums.short
  const rows = sort ? sortBySwing(rowsIn) : rowsIn
  const n = rows.length
  const spider = mode === 'spider' && rows.some((r) => r.sweep?.length)
  const ss = rows.reduce((s, r) => s + swing(r) ** 2, 0) || 1
  const inF = (r: TornadoRow) => r.inputFormat ?? ((v: number) => nums.group(v, 2))
  const rangeTxt = (r: TornadoRow) => `${inF(r)(r.low.input)} → ${inF(r)(r.high.input)}`
  const label = ariaLabel ?? `Tornado chart: sensitivity of ${resultLabel} to ${n} inputs around a base case of ${format(base)}`
  const steps = Math.max(0, ...rows.map((r) => r.sweep?.length ?? 0))

  const legendH = legend ? 30 : 0
  const height = heightIn ?? (spider ? 440 : 64 + n * 40 + legendH)
  const H = height - legendH
  const nav = useChartNav({
    count: n,
    cross: spider ? steps : 0,
    axis: 'y',
    onMove: (p) => setHover(spider ? { i: p.i, j: Math.min(p.j, (rows[p.i].sweep?.length ?? 1) - 1) } : { i: p.i, j: 0 }),
    onClear: () => setHover(null),
    start: hover,
  })
  const hr = hover != null ? rows[hover.i] : null

  /* ================= tornado ================= */
  const LW = Math.min(210, Math.max(120, ...rows.map((r) => Math.max(textW(r.label, 12.5, 500), textW(rangeTxt(r), 11)))) + 18)
  const RW = 92
  const top = 46
  const x0 = LW + 46
  const x1 = Math.max(x0 + 20, width - RW - 50)
  const ext = rows.flatMap((r) => [r.low.result, r.high.result]).concat(base)
  const [lo, hi] = niceDomain(Math.min(...ext), Math.max(...ext), 6, 0.02)
  const X = (v: number) => x0 + ((v - lo) / (hi - lo || 1)) * (x1 - x0)
  const rowH = (H - top - 8) / Math.max(1, n)
  const cy = (i: number) => top + rowH * i + rowH / 2
  const bh = Math.min(20, rowH * 0.5)

  /* ================= spider ================= */
  const pts = rows.flatMap((r) => r.sweep ?? [])
  const sl = 62
  const sr = 170
  const sTop = 22
  const sBot = H - 34
  const [pLo, pHi] = pts.length ? niceDomain(Math.min(...pts.map((p) => p.pct)), Math.max(...pts.map((p) => p.pct)), 6, 0.02) : [-1, 1]
  const [rLo, rHi] = pts.length ? niceDomain(Math.min(...pts.map((p) => p.result), base), Math.max(...pts.map((p) => p.result), base), 5, 0.04) : [lo, hi]
  const SX = (p: number) => sl + ((p - pLo) / (pHi - pLo || 1)) * (width - sl - sr)
  const SY = (v: number) => sBot - ((v - rLo) / (rHi - rLo || 1)) * (sBot - sTop)
  const colour = (i: number) => (i < SPIDER.length ? SPIDER[i] : 'var(--fg-4)')
  const pctTxt = (p: number) => signed(p * 100, (v) => nums.fixed(v, 0)) + '%'

  const onSpiderMove = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    const mx = e.clientX - b.left
    const my = e.clientY - b.top
    let best: NavPos | null = null
    let bd = 28 * 28
    rows.forEach((r, i) =>
      (r.sweep ?? []).forEach((p, j) => {
        const d = (SX(p.pct) - mx) ** 2 + (SY(p.result) - my) ** 2
        if (d < bd) {
          bd = d
          best = { i, j }
        }
      }),
    )
    if (best || e.pointerType === 'mouse') setHover(best)
  }

  const deltaTxt = (v: number) => signed(v - base, format)

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {width > 0 && !spider && (
        <svg width={width} height={H} className="overflow-visible">
          {/* axis */}
          {niceTicks(lo, hi, 6).map((t) => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={top - 6} y2={H - 6} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={X(t)} y={top - 12} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                {trimTick(format(t))}
              </text>
            </g>
          ))}
          <text x={8} y={top - 12} className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
            Input · low → high
          </text>
          <text x={width - 8} y={top - 12} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium tracking-[0.04em] uppercase">
            Swing
          </text>

          {rows.map((r, i) => {
            const on = hover?.i === i
            const dim = hover != null && !on
            const y = cy(i)
            const bx = X(base)
            const sides = [
              { k: 'low' as const, v: r.low.result, c: lowColor },
              { k: 'high' as const, v: r.high.result, c: highColor },
            ].sort((a, b) => Math.abs(b.v - base) - Math.abs(a.v - base))
            const share = swing(r) ** 2 / ss
            return (
              <g key={r.key} style={{ opacity: dim ? 0.5 : 1, transition: 'opacity .15s' }}>
                {on && <rect x={4} y={y - rowH / 2 + 2} width={width - 8} height={rowH - 4} rx={7} fill="color-mix(in oklab, var(--accent) 7%, transparent)" />}
                <text x={12} y={y - 2} className={cn('text-[12.5px]', on ? 'fill-fg font-semibold' : 'fill-fg font-medium')}>
                  {r.label}
                </text>
                <text x={12} y={y + 13} className="num fill-fg-3 text-[11px]">
                  {rangeTxt(r)}
                </text>
                {sides.map((s, si) => {
                  const a = Math.min(bx, X(s.v))
                  const w = Math.abs(X(s.v) - bx)
                  // the inner (shorter) bar on the same side is drawn narrower, in front
                  const same = Math.sign(sides[0].v - base) === Math.sign(sides[1].v - base)
                  const hh = same && si === 1 ? bh * 0.55 : bh
                  return (
                    <rect
                      key={s.k}
                      x={a}
                      y={y - hh / 2}
                      width={Math.max(1, w)}
                      height={hh}
                      rx={2}
                      fill={s.c}
                      fillOpacity={s.k === 'low' ? 0.85 : 1}
                      className="anim-grow-x"
                      style={{ transformBox: 'view-box', transformOrigin: `${bx}px 0`, animationDelay: `${i * 40}ms` }}
                    />
                  )
                })}
                {/* result labels at the bar ends */}
                {(() => {
                  const out: { v: number; c: string }[] = []
                  const left = [r.low, r.high].filter((s) => s.result < base).sort((a, b) => a.result - b.result)
                  const right = [r.low, r.high].filter((s) => s.result >= base).sort((a, b) => b.result - a.result)
                  if (left[0]) out.push({ v: left[0].result, c: left[0] === r.low ? lowColor : highColor })
                  if (right[0]) out.push({ v: right[0].result, c: right[0] === r.low ? lowColor : highColor })
                  return out.map((o) => {
                    const rgt = o.v >= base
                    return (
                      <text key={o.v} x={X(o.v) + (rgt ? 6 : -6)} y={y + 4} textAnchor={rgt ? 'start' : 'end'} className="num fill-fg-2 text-[11px] font-medium">
                        {format(o.v)}
                      </text>
                    )
                  })
                })()}
                {/* swing */}
                <text x={width - 8} y={y - 1} textAnchor="end" className="num fill-fg text-[12px] font-semibold">
                  {format(swing(r))}
                </text>
                <rect x={width - 8 - 44} y={y + 7} width={44} height={3} rx={1.5} fill="color-mix(in oklab, var(--fg) 10%, transparent)" />
                <rect x={width - 8 - 44} y={y + 7} width={Math.max(1.5, 44 * share)} height={3} rx={1.5} fill="var(--fg-3)" />
                <text x={width - 8 - 50} y={y + 11} textAnchor="end" className="num fill-fg-3 text-[10px]">
                  {Math.round(share * 100)}%
                </text>
                <rect x={0} y={y - rowH / 2} width={width} height={rowH} fill="transparent" {...markHover(setHover, { i, j: 0 }, { leave: false })} />
              </g>
            )
          })}

          {/* base-case line */}
          <line x1={X(base)} x2={X(base)} y1={top - 4} y2={H - 4} stroke="var(--fg)" strokeWidth={1.5} pointerEvents="none" />
          <g pointerEvents="none">
            <rect x={X(base) - (textW(`${baseLabel} ${format(base)}`, 11, 600) + 16) / 2} y={4} width={textW(`${baseLabel} ${format(base)}`, 11, 600) + 16} height={19} rx={9.5} fill="var(--fg)" />
            <text x={X(base)} y={17.5} textAnchor="middle" className="num text-[11px] font-semibold" fill="var(--surface)">
              {`${baseLabel} ${format(base)}`}
            </text>
          </g>
          {nav.pos && hover != null && <rect {...ringRect(6, cy(hover.i) - rowH / 2 + 4, width - 12, rowH - 8, { rx: 7, pad: 0 })} />}
        </svg>
      )}

      {width > 0 && spider && (
        <svg width={width} height={H} className="overflow-visible" onPointerMove={onSpiderMove} onPointerDown={onSpiderMove}>
          {niceTicks(rLo, rHi, 5).map((t) => (
            <g key={t}>
              <line x1={sl} x2={width - sr + 8} y1={SY(t)} y2={SY(t)} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={sl - 10} y={SY(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {trimTick(format(t))}
              </text>
            </g>
          ))}
          {niceTicks(pLo, pHi, 6).map((t) => (
            <g key={t}>
              <line x1={SX(t)} x2={SX(t)} y1={sTop} y2={sBot} stroke={Math.abs(t) < 1e-9 ? 'var(--fg-3)' : 'var(--border)'} strokeDasharray={Math.abs(t) < 1e-9 ? undefined : '2 4'} />
              <text x={SX(t)} y={sBot + 17} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                {Math.abs(t) < 1e-9 ? '0%' : pctTxt(t)}
              </text>
            </g>
          ))}
          <text x={(sl + width - sr) / 2} y={sBot + 32} textAnchor="middle" className="fill-fg-3 text-[11px]">
            Change of input from base
          </text>
          <text x={sl - 10} y={sTop - 10} textAnchor="end" className="fill-fg-3 text-[11px]">
            {resultLabel}
          </text>
          <line x1={sl} x2={width - sr + 8} y1={SY(base)} y2={SY(base)} stroke="var(--fg-3)" strokeDasharray="4 3" />
          {rows
            .map((r, i) => ({ r, i }))
            .reverse()
            .map(({ r, i }) => {
              const p = (r.sweep ?? []).map((q) => [SX(q.pct), SY(q.result)] as [number, number])
              const on = hover?.i === i
              const dim = hover != null && !on
              return (
                <g key={r.key} style={{ opacity: dim ? 0.3 : 1, transition: 'opacity .15s' }}>
                  <path d={smoothPath(p)} fill="none" stroke={colour(i)} strokeWidth={on ? 2.75 : i < SPIDER.length ? 2 : 1.25} strokeLinecap="round" className="anim-fade" />
                  {(on || i < SPIDER.length) &&
                    p.map(([x, y], j) => (j % 2 === 0 || on ? <circle key={j} cx={x} cy={y} r={on && hover?.j === j ? 5 : 2.5} fill="var(--surface)" stroke={colour(i)} strokeWidth={1.5} /> : null))}
                </g>
              )
            })}
          {/* end labels, dodged */}
          {(() => {
            const ends = rows.map((r) => {
              const l = r.sweep?.[r.sweep.length - 1]
              return l ? SY(l.result) : 0
            })
            const ys = dodge(ends, 14, sTop, sBot)
            return rows.map((r, i) => {
              const l = r.sweep?.[r.sweep.length - 1]
              if (!l) return null
              const x = SX(l.pct)
              const on = hover?.i === i
              return (
                <g key={r.key} opacity={hover != null && !on ? 0.4 : 1}>
                  <path d={`M${x + 4},${SY(l.result)}L${width - sr + 14},${ys[i]}`} stroke={colour(i)} strokeOpacity={0.35} fill="none" />
                  <text x={width - sr + 18} y={ys[i] + 4} className={cn('text-[11.5px]', on ? 'font-semibold' : 'font-medium')} fill={i < SPIDER.length ? `color-mix(in oklab, ${colour(i)} 70%, var(--fg))` : 'var(--fg-3)'}>
                    {r.label.length > 24 ? r.label.slice(0, 23) + '…' : r.label}
                  </text>
                </g>
              )
            })
          })()}
          <circle cx={SX(0)} cy={SY(base)} r={4.5} fill="var(--fg)" stroke="var(--surface)" strokeWidth={2} />
          <text x={SX(0) + 8} y={SY(base) - 8} className="num fill-fg text-[11px] font-semibold" stroke="var(--surface)" strokeWidth={4} paintOrder="stroke">
            {`${baseLabel} ${format(base)}`}
          </text>
          {nav.pos && hover && hr?.sweep?.[hover.j] && (
            <circle cx={SX(hr.sweep[hover.j].pct)} cy={SY(hr.sweep[hover.j].result)} r={9} fill="none" stroke="var(--accent)" strokeWidth={2} />
          )}
        </svg>
      )}

      {hr && hover != null && !spider && (
        <Readout
          x={X(base)}
          y={cy(hover.i)}
          containerWidth={width}
          containerHeight={H}
          avoid={{ x0: 0, x1: width, y0: cy(hover.i) - rowH / 2, y1: cy(hover.i) + rowH / 2, vertical: true }}
          eyebrow={`Sensitivity · #${hover.i + 1} by swing`}
          title={hr.label}
          rows={[
            { label: `Low ${inF(hr)(hr.low.input)}`, value: `${format(hr.low.result)} (${deltaTxt(hr.low.result)})`, color: lowColor },
            { label: `High ${inF(hr)(hr.high.input)}`, value: `${format(hr.high.result)} (${deltaTxt(hr.high.result)})`, color: highColor },
            { label: 'Swing', value: format(swing(hr)) },
            { label: 'Share of squared swing', value: `${nums.fixed((swing(hr) ** 2 / ss) * 100, 1)}%`, muted: true },
          ]}
          foot={hr.baseInput != null ? `Base ${inF(hr)(hr.baseInput)} · ${resultLabel} ${format(base)}` : undefined}
          width={236}
        />
      )}
      {hr && hover != null && spider && hr.sweep?.[hover.j] && (
        <Readout
          x={SX(hr.sweep[hover.j].pct)}
          y={SY(hr.sweep[hover.j].result)}
          containerWidth={width}
          containerHeight={H}
          avoid={{ x0: SX(hr.sweep[hover.j].pct) - 10, x1: SX(hr.sweep[hover.j].pct) + 10, y0: SY(hr.sweep[hover.j].result) - 10, y1: SY(hr.sweep[hover.j].result) + 10 }}
          eyebrow="Sensitivity"
          title={hr.label}
          headline={format(hr.sweep[hover.j].result)}
          rows={[
            { label: 'Input', value: inF(hr)(hr.sweep[hover.j].input), color: colour(hover.i) },
            { label: 'Change from base', value: pctTxt(hr.sweep[hover.j].pct) },
            { label: `${resultLabel} vs base`, value: deltaTxt(hr.sweep[hover.j].result) },
          ]}
          width={210}
        />
      )}
      {nav.pos && hr && (
        <div className="sr-only" aria-live="polite">
          {`${hr.label}: low ${inF(hr)(hr.low.input)} gives ${format(hr.low.result)}, high ${inF(hr)(hr.high.input)} gives ${format(hr.high.result)}, swing ${format(swing(hr))}`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'input', label: 'Input' },
          { key: 'lowInput', label: 'Low input', format: (v, row) => inF(rows.find((r) => r.label === row.input) ?? rows[0])(v as number) },
          { key: 'highInput', label: 'High input', format: (v, row) => inF(rows.find((r) => r.label === row.input) ?? rows[0])(v as number) },
          { key: 'lowResult', label: `${resultLabel} at low`, format: (v) => format(v as number) },
          { key: 'highResult', label: `${resultLabel} at high`, format: (v) => format(v as number) },
          { key: 'swing', label: 'Swing', format: (v) => format(v as number) },
        ]}
        rows={tornadoChartToRows(rows, base, false)}
      />
      {legend && width > 0 && (
        <ExportLegend
          width={width}
          height={22}
          x={8}
          items={
            spider
              ? rows.slice(0, SPIDER.length).map((r, i) => ({ label: r.label, color: colour(i), mark: 'line' as const }))
              : [
                  { label: 'Input at its low value', color: lowColor, mark: 'bar' },
                  { label: 'Input at its high value', color: highColor, mark: 'bar' },
                  { label: `${baseLabel} ${format(base)}`, color: 'var(--fg)', mark: 'tick' },
                ]
          }
        />
      )}
      {legend && (
        <div className="absolute inset-x-0 bottom-0 flex h-[22px] flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[11.5px] text-fg-3">
          {spider ? (
            <>
              <span>Each line moves one input from its low to its high value, all others at base</span>
              <span className="ml-auto inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-fg" />
                {`${baseLabel} ${format(base)}`}
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-3.5 rounded-[2px]" style={{ background: lowColor, opacity: 0.85 }} />
                Input at its low value
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-3.5 rounded-[2px]" style={{ background: highColor }} />
                Input at its high value
              </span>
              <span className="ml-auto">Swing = |high − low| · % = share of squared swings</span>
            </>
          )}
        </div>
      )}
    </div>
  )
}
