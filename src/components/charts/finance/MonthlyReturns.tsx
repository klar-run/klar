import { useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { markHover, ringRect, useChartNav, type NavPos } from '../bi/interaction'
import { ExportMirror } from '../science/parts'
import { Stat, Tip } from './parts'
import { clamp, diverging, fixed, monthLabel, signed } from './util'

/** One calendar month of returns. */
export interface MonthlyReturn {
  year: number
  /** 0-based month (0 = January). */
  month: number
  /** Return over the month as a fraction (0.012 = +1.2%). */
  value: number
  /** The benchmark's return over the same month, as a fraction. */
  benchmark?: number
}

/** A price or equity observation, for `monthlyFromPrices`. */
export interface PricePoint {
  /** ISO date, YYYY-MM-DD. */
  t: string
  value: number
  benchmark?: number
}

/** Compounded result of one calendar year. */
export interface AnnualReturn {
  year: number
  /** Π(1 + r) − 1 over the year's months (not their sum). */
  value: number
  benchmark?: number
  /** Compounded fund return minus compounded benchmark return. */
  excess?: number
  /** Months with data (12 for a full year, fewer for the year to date). */
  months: number
}

/** Summary statistics of a monthly return series. */
export interface MonthlyStats {
  months: number
  /** Compound annual growth rate: (Π(1 + r))^(12 / n) − 1. */
  cagr: number
  /** Sample standard deviation of the monthly returns × √12. */
  vol: number
  best: number
  /** Index of the best month in the input. */
  bestAt: number
  worst: number
  worstAt: number
  /** Share of months with a return above zero. */
  positive: number
  /** Deepest fall of the compounded series below its running peak (≤ 0). */
  maxDrawdown: number
  /** Π(1 + r) − 1 over the whole series. */
  total: number
}

export interface MonthlyReturnsProps {
  data: MonthlyReturn[]
  /** 'returns' colours the fund's own months; 'excess' colours fund minus benchmark. */
  mode?: 'returns' | 'excess'
  label?: string
  benchmarkLabel?: string
  /** Statistics strip above the grid (CAGR, volatility, best/worst, % positive, max drawdown). */
  stats?: boolean
  /** Bottom row with each calendar month's average across the years. */
  averages?: boolean
  /** Most recent year on top. */
  newestFirst?: boolean
  /** Colour ramp legend under the grid. */
  legend?: boolean
  /** Total height; by default it follows the number of years (≈30px a row). */
  height?: number
  /** Cell text for a fraction (default: percent with one decimal, no % sign). */
  format?: (v: number) => string
  negColor?: string
  posColor?: string
  /** BCP 47 locale for numbers and month names (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of the period and CAGR. */
  ariaLabel?: string
  className?: string
}

/** Π(1 + r) − 1: returns compound, they do not add. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function compound(returns: number[]) {
  let g = 1
  for (const r of returns) g *= 1 + r
  return g - 1
}

/**
 * Monthly returns from a price or equity series (oldest first): each month's last
 * observation against the previous month's last. The first observation is the base;
 * when it is alone in its month it stands for the prior month-end and that month is
 * skipped. The benchmark is carried when every point has one.
 */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function monthlyFromPrices(points: PricePoint[]): MonthlyReturn[] {
  if (points.length < 2) return []
  const hasB = points.every((p) => p.benchmark != null)
  const ends: { year: number; month: number; value: number; benchmark?: number; count: number }[] = []
  for (const p of points) {
    const [y, m] = p.t.split('-').map(Number)
    const last = ends[ends.length - 1]
    if (last && last.year === y && last.month === m - 1) {
      last.value = p.value
      last.benchmark = p.benchmark
      last.count++
    } else ends.push({ year: y, month: m - 1, value: p.value, benchmark: p.benchmark, count: 1 })
  }
  const base = points[0]
  const out: MonthlyReturn[] = []
  ends.forEach((e, i) => {
    if (i === 0 && e.count === 1) return
    const prev = i === 0 ? { value: base.value, benchmark: base.benchmark } : ends[i - 1]
    const r: MonthlyReturn = { year: e.year, month: e.month, value: prev.value ? e.value / prev.value - 1 : 0 }
    if (hasB) r.benchmark = prev.benchmark ? e.benchmark! / prev.benchmark - 1 : 0
    out.push(r)
  })
  return out
}

/** Calendar-year returns compounded from the months, oldest first. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function annualReturns(data: MonthlyReturn[]): AnnualReturn[] {
  const by = new Map<number, MonthlyReturn[]>()
  for (const d of data) {
    const a = by.get(d.year)
    if (a) a.push(d)
    else by.set(d.year, [d])
  }
  return [...by.keys()]
    .sort((a, b) => a - b)
    .map((year) => {
      const ms = by.get(year)!.slice().sort((a, b) => a.month - b.month)
      const value = compound(ms.map((m) => m.value))
      const hasB = ms.every((m) => m.benchmark != null)
      const out: AnnualReturn = { year, value, months: ms.length }
      if (hasB) {
        out.benchmark = compound(ms.map((m) => m.benchmark!))
        out.excess = value - out.benchmark
      }
      return out
    })
}

/** Deepest drawdown of the series compounded from 1 (the start counts as a peak). */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function maxDrawdownOf(returns: number[]) {
  let eq = 1
  let peak = 1
  let dd = 0
  for (const r of returns) {
    eq *= 1 + r
    if (eq > peak) peak = eq
    else dd = Math.min(dd, eq / peak - 1)
  }
  return dd
}

/** CAGR, annualised volatility, best/worst month, % positive and max drawdown of monthly returns. */
// oxlint-disable-next-line react/only-export-components -- maths helper exported with its chart (public API)
export function monthlyStats(returns: number[], periodsPerYear = 12): MonthlyStats {
  const n = returns.length
  if (!n) return { months: 0, cagr: 0, vol: 0, best: 0, bestAt: -1, worst: 0, worstAt: -1, positive: 0, maxDrawdown: 0, total: 0 }
  const total = compound(returns)
  const cagr = total <= -1 ? -1 : Math.pow(1 + total, periodsPerYear / n) - 1
  const mean = returns.reduce((s, r) => s + r, 0) / n
  const sd = n > 1 ? Math.sqrt(returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1)) : 0
  let bestAt = 0
  let worstAt = 0
  returns.forEach((r, i) => {
    if (r > returns[bestAt]) bestAt = i
    if (r < returns[worstAt]) worstAt = i
  })
  return {
    months: n,
    cagr,
    vol: sd * Math.sqrt(periodsPerYear),
    best: returns[bestAt],
    bestAt,
    worst: returns[worstAt],
    worstAt,
    positive: returns.filter((r) => r > 0).length / n,
    maxDrawdown: maxDrawdownOf(returns),
    total,
  }
}

/** One row per month: return, benchmark, excess and the year to date at that month. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function monthlyReturnsToRows(data: MonthlyReturn[]) {
  const sorted = [...data].sort((a, b) => a.year - b.year || a.month - b.month)
  const hasB = sorted.length > 0 && sorted.every((d) => d.benchmark != null)
  let year = NaN
  let ytd = 1
  return sorted.map((d) => {
    if (d.year !== year) {
      year = d.year
      ytd = 1
    }
    ytd *= 1 + d.value
    return {
      year: d.year,
      month: monthLabel(d.month),
      return: d.value,
      ...(hasB ? { benchmark: d.benchmark!, excess: d.value - d.benchmark! } : {}),
      ytd: ytd - 1,
    }
  })
}

/** Robust colour scale: the 95th percentile of |v| so one crash month does not wash out the rest. */
function scaleOf(vs: number[]) {
  const a = vs.map(Math.abs).sort((p, q) => p - q)
  if (!a.length) return 0.01
  return Math.max(1e-4, a[Math.min(a.length - 1, Math.floor(a.length * 0.95))])
}

/**
 * Monthly returns table: a year × month grid of returns as diverging-coloured cells
 * with their values, the compounded calendar-year (or year-to-date) return in its own
 * column, the benchmark's year beside it, and a bottom row of each month's average.
 * The `excess` mode colours fund minus benchmark instead. A statistics strip sums up
 * the series: CAGR, annualised volatility, best and worst month, share of positive
 * months and the maximum drawdown of the compounded monthly series.
 *
 * Data: `MonthlyReturn[]` (`{ year, month, value, benchmark? }`, fractions), or build it
 * from a price series with `monthlyFromPrices`. Comfortable from 1 to ~30 years.
 *
 * Interaction: hover or tap a cell to read the month, its benchmark, the excess, the
 * year to date and the growth since the start; the row and column light up. Focus the
 * grid and use the arrows to move between cells, Home/End for the first/last year, Esc clears.
 */
export function MonthlyReturns({
  data,
  mode = 'returns',
  label = 'Fund',
  benchmarkLabel = 'Benchmark',
  stats = true,
  averages = true,
  newestFirst = false,
  legend = true,
  height: heightProp,
  format: formatProp,
  negColor = 'var(--red)',
  posColor = 'var(--green)',
  locale,
  ariaLabel,
  className,
}: MonthlyReturnsProps) {
  const [ref, { width }] = useMeasure()
  const stripRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<NavPos | null>(null)

  const fx = (v: number, d: number) => fixed(v, d, locale)
  const pct = (v: number, d = 1) => signed(v * 100, d, '%', locale)
  const format = formatProp ?? ((v: number) => (Math.abs(v) < 0.0005 ? fx(0, 1) : signed(v * 100, 1, '', locale).replace('+', '')))

  const m = useMemo(() => {
    const sorted = [...data].sort((a, b) => a.year - b.year || a.month - b.month)
    const hasB = sorted.length > 0 && sorted.every((d) => d.benchmark != null)
    const excess = mode === 'excess' && hasB
    const y0 = sorted.length ? sorted[0].year : 0
    const y1 = sorted.length ? sorted[sorted.length - 1].year : -1
    const years = Array.from({ length: Math.max(0, y1 - y0 + 1) }, (_, k) => y0 + k)
    if (newestFirst) years.reverse()
    const cell = new Map<string, MonthlyReturn>()
    for (const d of sorted) cell.set(`${d.year}-${d.month}`, d)
    const annual = new Map(annualReturns(sorted).map((a) => [a.year, a]))
    const shown = (d: MonthlyReturn) => (excess ? d.value - d.benchmark! : d.value)
    const annualShown = (a: AnnualReturn) => (excess ? a.excess! : a.value)
    // growth since the start, after each month
    const growth = new Map<string, number>()
    const ytd = new Map<string, number>()
    let g = 1
    let yr = NaN
    let yg = 1
    for (const d of sorted) {
      if (d.year !== yr) {
        yr = d.year
        yg = 1
      }
      g *= 1 + d.value
      yg *= 1 + d.value
      growth.set(`${d.year}-${d.month}`, g - 1)
      ytd.set(`${d.year}-${d.month}`, yg - 1)
    }
    const avg = Array.from({ length: 12 }, (_, mo) => {
      const vs = sorted.filter((d) => d.month === mo).map(shown)
      return vs.length ? { mean: vs.reduce((s, v) => s + v, 0) / vs.length, pos: vs.filter((v) => v > 0).length, n: vs.length } : null
    })
    const s = monthlyStats(sorted.map((d) => d.value))
    const bs = hasB ? monthlyStats(sorted.map((d) => d.benchmark!)) : null
    const scale = scaleOf(sorted.map(shown))
    const aScale = scaleOf([...annual.values()].map(annualShown))
    return { sorted, hasB, excess, years, cell, annual, shown, annualShown, growth, ytd, avg, s, bs, scale, aScale }
  }, [data, mode, newestFirst])

  const nY = m.years.length
  const showBench = m.hasB && !m.excess
  const nA = showBench ? 2 : 1
  const rows = nY + (averages && nY > 1 ? 1 : 0)
  const headH = 24
  const rowH = heightProp ? clamp((heightProp - (stats ? 52 : 0) - (legend ? 34 : 0) - headH) / Math.max(1, rows), 14, 44) : 30
  const svgH = headH + rows * rowH + (averages && nY > 1 ? 6 : 0) + 2
  const labelW = width < 480 ? 36 : 44
  const gap = width < 480 ? 6 : 10
  const aW = clamp(width * 0.075, 38, 62)
  const cellW = Math.max(0, (width - labelW - gap - nA * aW) / 12)
  const xM = (j: number) => labelW + j * cellW
  const xA = (k: number) => labelW + 12 * cellW + gap + k * aW
  const rowY = (i: number) => headH + i * rowH + (i >= nY ? 6 : 0)
  const showText = cellW >= 27 && rowH >= 15
  const fs = cellW < 36 ? 10 : 11
  const cross = 12 + nA

  const color = (v: number, s: number) => diverging(clamp(v / s, -1, 1) * 0.92, { neg: negColor, pos: posColor, mid: 'var(--surface-2)', gamma: 0.75 })
  const ink = (v: number, s: number) => (Math.abs(v / s) > 0.7 ? 'var(--surface)' : 'var(--fg)')

  // the averages row has no year columns: keyboard steps past December stay on December
  const nav = useChartNav({ count: rows, cross, axis: 'y', onMove: (p) => setHover(p.i >= nY ? { i: p.i, j: Math.min(11, p.j) } : p), onClear: () => setHover(null), start: hover })
  const h = hover && hover.i < rows && hover.j < cross ? hover : null

  /* What the hovered cell holds. */
  const at = (p: NavPos) => {
    if (p.i >= nY) return { kind: 'avg' as const, mo: p.j }
    const year = m.years[p.i]
    if (p.j >= 12) return { kind: 'year' as const, year, a: m.annual.get(year) }
    return { kind: 'month' as const, year, mo: p.j, d: m.cell.get(`${year}-${p.j}`) }
  }
  const sel = h ? at(h) : null
  const yearName = (a: AnnualReturn | undefined, year: number) => (a && a.months < 12 && year === m.years.reduce((x, y) => Math.max(x, y), -Infinity) ? `${year} YTD` : `${year}`)

  const sentence = (() => {
    if (!sel) return ''
    if (sel.kind === 'month')
      return sel.d
        ? `${monthLabel(sel.mo, locale)} ${sel.year}: ${label} ${pct(sel.d.value)}${sel.d.benchmark != null ? `, ${benchmarkLabel} ${pct(sel.d.benchmark)}, excess ${pct(sel.d.value - sel.d.benchmark)}` : ''}`
        : `${monthLabel(sel.mo, locale)} ${sel.year}: no data`
    if (sel.kind === 'year')
      return sel.a
        ? `${yearName(sel.a, sel.year)}: ${label} ${pct(sel.a.value)}${sel.a.benchmark != null ? `, ${benchmarkLabel} ${pct(sel.a.benchmark)}` : ''}, compounded over ${sel.a.months} months`
        : `${sel.year}: no data`
    const a = m.avg[sel.mo]
    return a ? `Average ${monthLabel(sel.mo, locale)}: ${pct(a.mean, 2)}, positive in ${a.pos} of ${a.n} years` : ''
  })()

  const first = m.sorted[0]
  const last = m.sorted[m.sorted.length - 1]
  const period = first ? `${monthLabel(first.month, locale)} ${first.year} to ${monthLabel(last.month, locale)} ${last.year}` : 'no data'
  const name = ariaLabel ?? `Monthly returns of ${label}, ${period}${first ? `; CAGR ${pct(m.s.cagr)}, maximum drawdown ${pct(m.s.maxDrawdown)}` : ''}`
  const when = (i: number) => (i >= 0 && m.sorted[i] ? `${monthLabel(m.sorted[i].month, locale)} ${m.sorted[i].year}` : '–')

  /* Readout anchor. */
  const tip = (() => {
    if (!h || !sel) return null
    const x = h.j < 12 ? xM(h.j) + cellW : xA(h.j - 12) + aW
    const y = rowY(h.i) + rowH / 2
    if (sel.kind === 'month') {
      const d = sel.d
      const key = `${sel.year}-${sel.mo}`
      return {
        x: h.j < 12 ? x : xA(h.j - 12),
        y,
        title: `${monthLabel(sel.mo, locale)} ${sel.year}`,
        rows: d
          ? [
              { label, value: pct(d.value, 2), color: d.value >= 0 ? posColor : negColor, strong: true },
              ...(d.benchmark != null
                ? [
                    { label: benchmarkLabel, value: pct(d.benchmark, 2), color: 'var(--fg-3)' },
                    { label: 'Excess', value: pct(d.value - d.benchmark, 2) },
                  ]
                : []),
              { label: 'Year to date', value: pct(m.ytd.get(key) ?? 0, 1) },
            ]
          : [{ label: 'No data', value: '–' }],
        footer: d ? `${pct(m.growth.get(key) ?? 0, 1)} since ${when(0)}` : undefined,
      }
    }
    if (sel.kind === 'year') {
      const a = sel.a
      const ms = m.sorted.filter((d) => d.year === sel.year)
      const best = ms.reduce<MonthlyReturn | null>((b, d) => (!b || d.value > b.value ? d : b), null)
      const worst = ms.reduce<MonthlyReturn | null>((b, d) => (!b || d.value < b.value ? d : b), null)
      return {
        x: xA(h.j - 12),
        y,
        title: yearName(a, sel.year),
        rows: a
          ? [
              { label, value: pct(a.value, 2), color: a.value >= 0 ? posColor : negColor, strong: true },
              ...(a.benchmark != null
                ? [
                    { label: benchmarkLabel, value: pct(a.benchmark, 2), color: 'var(--fg-3)' },
                    { label: 'Excess', value: pct(a.excess!, 2) },
                  ]
                : []),
              ...(best && worst ? [{ label: `Best ${monthLabel(best.month, locale)}`, value: pct(best.value) }, { label: `Worst ${monthLabel(worst.month, locale)}`, value: pct(worst.value) }] : []),
            ]
          : [{ label: 'No data', value: '–' }],
        footer: a ? `Compounded over ${a.months} month${a.months === 1 ? '' : 's'}, not summed` : undefined,
      }
    }
    const a = m.avg[sel.mo]
    return {
      x,
      y,
      title: `Average ${monthLabel(sel.mo, locale)}${m.excess ? ' · excess' : ''}`,
      rows: a
        ? [
            { label: 'Mean', value: pct(a.mean, 2), strong: true },
            { label: 'Positive', value: `${a.pos} of ${a.n}` },
          ]
        : [{ label: 'No data', value: '–' }],
      footer: undefined,
    }
  })()

  const sTxt = m.s
  const legendStops = Array.from({ length: 9 }, (_, k) => -1 + k / 4)

  return (
    <div className={cn('relative flex flex-col', className)}>
      {stats && (
        <div ref={stripRef} className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-border pb-2.5">
          <Stat label="CAGR" color={sTxt.cagr >= 0 ? posColor : negColor}>
            {pct(sTxt.cagr)}
          </Stat>
          <Stat label="Vol">{fx(sTxt.vol * 100, 1)}%</Stat>
          <Stat label={`Best ${when(sTxt.bestAt)}`}>{pct(sTxt.best)}</Stat>
          <Stat label={`Worst ${when(sTxt.worstAt)}`}>{pct(sTxt.worst)}</Stat>
          <Stat label="Positive">{fx(sTxt.positive * 100, 0)}%</Stat>
          <Stat label="Max DD" color={negColor}>
            {pct(sTxt.maxDrawdown)}
          </Stat>
          {m.bs && (
            <span className="ml-auto flex items-center gap-4 text-fg-3">
              <Stat label={`${benchmarkLabel} CAGR`}>{pct(m.bs.cagr)}</Stat>
              <Stat label="Max DD">{pct(m.bs.maxDrawdown)}</Stat>
            </span>
          )}
        </div>
      )}

      <div
        ref={ref}
        role="figure"
        aria-label={name}
        {...nav.root}
        className="relative w-full select-none"
        style={{ ...nav.root.style, height: svgH }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      >
        {width > 0 && cellW > 0 && (
          <svg width={width} height={svgH} className="block">
            {/* crosshair */}
            {h && (
              <g pointerEvents="none">
                <rect x={0} y={rowY(h.i)} width={width} height={rowH} rx={4} fill="var(--fg)" opacity={0.05} />
                <rect
                  x={h.j < 12 ? xM(h.j) : xA(h.j - 12)}
                  y={0}
                  width={h.j < 12 ? cellW : aW}
                  height={svgH}
                  rx={4}
                  fill="var(--fg)"
                  opacity={0.05}
                />
              </g>
            )}

            {/* header */}
            {Array.from({ length: 12 }, (_, j) => (
              <text
                key={j}
                x={xM(j) + cellW / 2}
                y={15}
                textAnchor="middle"
                className={cn('text-[11px]', h && h.j === j ? 'fill-fg font-semibold' : 'fill-fg-3')}
              >
                {cellW < 24 ? monthLabel(j, locale).slice(0, 1) : monthLabel(j, locale)}
              </text>
            ))}
            {Array.from({ length: nA }, (_, k) => (
              <text
                key={k}
                x={xA(k) + aW / 2}
                y={15}
                textAnchor="middle"
                className={cn('text-[10.5px] font-medium tracking-[0.04em] uppercase', h && h.j === 12 + k ? 'fill-fg' : 'fill-fg-3')}
              >
                {k === 0 ? (m.excess ? 'Δ Year' : 'Year') : aW < 50 ? 'Bm' : 'Bench'}
              </text>
            ))}
            <line x1={xA(0) - gap / 2} x2={xA(0) - gap / 2} y1={headH - 2} y2={svgH - 2} stroke="var(--border)" />

            {/* year rows */}
            {m.years.map((year, i) => {
              const y = rowY(i)
              const a = m.annual.get(year)
              return (
                <g key={year}>
                  <text x={labelW - 8} y={y + rowH / 2 + 3.8} textAnchor="end" className={cn('num text-[11px]', h && h.i === i ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                    {year}
                  </text>
                  {Array.from({ length: 12 }, (_, j) => {
                    const d = m.cell.get(`${year}-${j}`)
                    const x = xM(j)
                    const on = h && h.i === i && h.j === j
                    if (!d)
                      return (
                        <rect
                          key={j}
                          x={x + 1.5}
                          y={y + 1.5}
                          width={Math.max(0, cellW - 3)}
                          height={Math.max(0, rowH - 3)}
                          rx={3}
                          fill="none"
                          stroke="var(--border)"
                          strokeDasharray="2 3"
                          {...markHover(setHover, { i, j })}
                        />
                      )
                    const v = m.shown(d)
                    return (
                      <g key={j} {...markHover(setHover, { i, j })}>
                        <rect
                          x={x + 1}
                          y={y + 1}
                          width={Math.max(0, cellW - 2)}
                          height={Math.max(0, rowH - 2)}
                          rx={3}
                          fill={color(v, m.scale)}
                          className="anim-fade"
                          style={{ animationDelay: `${(i * 12 + j) * 4}ms` }}
                        />
                        {showText && (
                          <text x={x + cellW / 2} y={y + rowH / 2 + 3.6} textAnchor="middle" pointerEvents="none" className="num font-medium" style={{ fontSize: fs }} fill={ink(v, m.scale)}>
                            {format(v)}
                          </text>
                        )}
                        {on && <rect x={x + 1} y={y + 1} width={Math.max(0, cellW - 2)} height={Math.max(0, rowH - 2)} rx={3} fill="none" stroke="var(--fg)" strokeWidth={1.5} pointerEvents="none" />}
                      </g>
                    )
                  })}
                  {/* annual columns */}
                  {Array.from({ length: nA }, (_, k) => {
                    const x = xA(k)
                    const j = 12 + k
                    const on = h && h.i === i && h.j === j
                    const v = a ? (k === 0 ? m.annualShown(a) : a.benchmark!) : null
                    const partial = a && a.months < 12
                    return (
                      <g key={j} {...markHover(setHover, { i, j })}>
                        {v == null ? (
                          <rect x={x + 1.5} y={y + 1.5} width={Math.max(0, aW - 3)} height={Math.max(0, rowH - 3)} rx={3} fill="none" stroke="var(--border)" strokeDasharray="2 3" />
                        ) : (
                          <>
                            <rect
                              x={x + 1}
                              y={y + 1}
                              width={Math.max(0, aW - 2)}
                              height={Math.max(0, rowH - 2)}
                              rx={3}
                              fill={k === 0 ? color(v, m.aScale) : 'var(--surface-2)'}
                              stroke={partial ? 'var(--fg-4)' : undefined}
                              strokeDasharray={partial ? '3 2' : undefined}
                            />
                            {rowH >= 15 && (
                              <text
                                x={x + aW / 2}
                                y={y + rowH / 2 + 3.6}
                                textAnchor="middle"
                                pointerEvents="none"
                                className={cn('num', k === 0 ? 'font-semibold' : 'font-medium')}
                                style={{ fontSize: aW < 46 ? 10 : 11 }}
                                fill={k === 0 ? ink(v, m.aScale) : 'var(--fg-2)'}
                              >
                                {format(v)}
                              </text>
                            )}
                          </>
                        )}
                        {on && <rect x={x + 1} y={y + 1} width={Math.max(0, aW - 2)} height={Math.max(0, rowH - 2)} rx={3} fill="none" stroke="var(--fg)" strokeWidth={1.5} pointerEvents="none" />}
                      </g>
                    )
                  })}
                </g>
              )
            })}

            {/* averages */}
            {averages && nY > 1 && (
              <g>
                <line x1={0} x2={xA(0) - gap / 2} y1={rowY(nY) - 3.5} y2={rowY(nY) - 3.5} stroke="var(--border)" />
                <text x={labelW - 8} y={rowY(nY) + rowH / 2 + 3.6} textAnchor="end" className={cn('text-[10.5px] font-medium tracking-[0.04em] uppercase', h && h.i === nY ? 'fill-fg' : 'fill-fg-3')}>
                  Avg
                </text>
                {m.avg.map((a, j) => {
                  const x = xM(j)
                  const y = rowY(nY)
                  const on = h && h.i === nY && h.j === j
                  return (
                    <g key={j} {...markHover(setHover, { i: nY, j })}>
                      <rect x={x + 1} y={y + 1} width={Math.max(0, cellW - 2)} height={Math.max(0, rowH - 2)} rx={3} fill="var(--surface-2)" />
                      {a && (
                        <rect
                          x={x + 1}
                          y={y + rowH - 4}
                          width={Math.max(0, cellW - 2)}
                          height={3}
                          rx={1.5}
                          fill={a.mean >= 0 ? posColor : negColor}
                          opacity={0.25 + 0.75 * clamp(Math.abs(a.mean) / m.scale, 0, 1)}
                          pointerEvents="none"
                        />
                      )}
                      {a && showText && (
                        <text x={x + cellW / 2} y={y + rowH / 2 + 2.6} textAnchor="middle" pointerEvents="none" className="num fill-fg-2 font-medium" style={{ fontSize: fs }}>
                          {format(a.mean)}
                        </text>
                      )}
                      {on && <rect x={x + 1} y={y + 1} width={Math.max(0, cellW - 2)} height={Math.max(0, rowH - 2)} rx={3} fill="none" stroke="var(--fg)" strokeWidth={1.5} pointerEvents="none" />}
                    </g>
                  )
                })}
              </g>
            )}

            {nav.pos && h && (
              <rect
                {...ringRect(h.j < 12 ? xM(h.j) + 1 : xA(h.j - 12) + 1, rowY(h.i) + 1, (h.j < 12 ? cellW : aW) - 2, rowH - 2, { rx: 4, pad: 1.5 })}
              />
            )}
          </svg>
        )}
        {tip && width > 0 && <Tip x={tip.x} y={tip.y} width={width} w={208} title={tip.title} rows={tip.rows} footer={tip.footer} />}
      </div>

      {legend && (
        <div ref={legendRef} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-fg-3">
          <span className="inline-flex items-center gap-2">
            <span className="num">{pct(-m.scale, 1)}</span>
            <span className="flex h-2.5 w-28 overflow-hidden rounded-full">
              {legendStops.slice(0, -1).map((s, k) => (
                <span key={k} className="flex-1" style={{ background: color(((s + legendStops[k + 1]) / 2) * m.scale, m.scale) }} />
              ))}
            </span>
            <span className="num">{pct(m.scale, 1)}</span>
          </span>
          <span>{m.excess ? `${label} minus ${benchmarkLabel}, % a month` : 'Monthly return, %'}</span>
          <span className="ml-auto">Years compounded · dashed = year to date</span>
        </div>
      )}
      {stats && width > 0 && <ExportMirror target={stripRef} />}
      {legend && width > 0 && <ExportMirror target={legendRef} />}
      {h && sentence && (
        <div className="sr-only" aria-live="polite">
          {sentence}
        </div>
      )}
      <ChartDataTable
        caption={`${label} monthly returns, ${period}${m.hasB ? `, with ${benchmarkLabel}` : ''}`}
        columns={[
          { key: 'year', label: 'Year', align: 'left' },
          { key: 'month', label: 'Month', align: 'left' },
          { key: 'return', label, format: (v) => pct(Number(v), 2) },
          ...(m.hasB
            ? [
                { key: 'benchmark', label: benchmarkLabel, format: (v: unknown) => pct(Number(v), 2) },
                { key: 'excess', label: 'Excess', format: (v: unknown) => pct(Number(v), 2) },
              ]
            : []),
          { key: 'ytd', label: 'Year to date', format: (v) => pct(Number(v), 2) },
        ]}
        rows={monthlyReturnsToRows(data)}
      />
    </div>
  )
}
