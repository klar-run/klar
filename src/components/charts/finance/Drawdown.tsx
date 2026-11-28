import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ringCircle } from '../bi/interaction'
import { AxisTag, Stat, Tip } from './parts'
import { clamp, day, daysBetween, fixed, fmtDate, monthLabel, niceDomain, plotPointer, scale, signed, stepKey, ticks } from './util'

/** One observation of the strategy (and optionally its benchmark), oldest first. */
export interface EquityPoint {
  /** ISO date, YYYY-MM-DD. */
  t: string
  value: number
  benchmark?: number
}

export interface DrawdownEpisode {
  peak: number
  trough: number
  /** Index where the prior peak is regained; null while still underwater. */
  recovery: number | null
  depth: number
}

export interface DrawdownProps {
  data: EquityPoint[]
  /** Total height including the statistics strip. */
  height?: number
  label?: string
  benchmarkLabel?: string
  /** Shade the N deepest drawdown episodes (the deepest is annotated). */
  episodes?: number
  /** Statistics strip (CAGR, vol, Sharpe, max drawdown, Calmar). */
  stats?: boolean
  /** Annual risk-free rate for Sharpe, as a fraction. */
  riskFree?: number
  /** Observations per year, for annualising (252 for daily). */
  periodsPerYear?: number
  format?: (v: number) => string
  /** Equity axis labels (default: whole numbers). */
  formatAxis?: (v: number) => string
  color?: string
  /** BCP 47 locale for numbers and dates (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of the period and maximum drawdown. */
  ariaLabel?: string
  className?: string
}

/** Finds drawdown episodes: peak → trough → recovery. */
// oxlint-disable-next-line react/only-export-components -- episode finder lives next to its chart
export function drawdownEpisodes(values: number[]): DrawdownEpisode[] {
  const out: DrawdownEpisode[] = []
  let peak = 0
  let cur: DrawdownEpisode | null = null
  values.forEach((v, i) => {
    if (v >= values[peak]) {
      if (cur) {
        cur.recovery = i
        out.push(cur)
        cur = null
      }
      peak = i
    } else {
      if (!cur) cur = { peak, trough: i, recovery: null, depth: 0 }
      if (v < values[cur.trough]) cur.trough = i
      cur.depth = values[cur.trough] / values[peak] - 1
    }
  })
  if (cur) out.push(cur)
  return out
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function drawdownToRows(data: EquityPoint[]) {
  const dd = underwater(data.map((d) => d.value))
  const hasB = data.every((d) => d.benchmark != null)
  const bdd = hasB ? underwater(data.map((d) => d.benchmark!)) : []
  return data.map((d, i) => ({ date: d.t, value: d.value, drawdown: dd[i], ...(hasB ? { benchmark: d.benchmark, benchmarkDrawdown: bdd[i] } : {}) }))
}

/** Loop min/max (spread arguments overflow the call stack past ~100k points). */
const minOf = (a: number[]) => a.reduce((m, v) => (v < m ? v : m), Infinity)
const maxOf = (a: number[]) => a.reduce((m, v) => (v > m ? v : m), -Infinity)

/** Above this many points, lines keep the first/min/max/last point of each half-pixel column. */
const MAX_POINTS = 5000
function decimate(vals: number[], x: (i: number) => number): number[] {
  if (vals.length <= MAX_POINTS) return vals.map((_, i) => i)
  const out: number[] = []
  let col = NaN
  let lo = 0
  let hi = 0
  let first = 0
  const flush = (last: number) => {
    for (const k of [first, lo, hi, last].sort((p, q) => p - q)) if (out[out.length - 1] !== k) out.push(k)
  }
  vals.forEach((v, i) => {
    const c = Math.floor(x(i) * 2)
    if (c !== col) {
      if (i) flush(i - 1)
      col = c
      first = lo = hi = i
    } else {
      if (v < vals[lo]) lo = i
      if (v > vals[hi]) hi = i
    }
  })
  flush(vals.length - 1)
  return out
}

const underwater = (vs: number[]) => {
  let peak = -Infinity
  return vs.map((v) => ((peak = Math.max(peak, v)), v / peak - 1))
}

/**
 * Drawdown chart: the equity curve against a dashed benchmark on top, and the
 * underwater curve (distance below the running peak) beneath it, sharing a time
 * axis. The deepest episodes are shaded from peak to recovery and the maximum
 * drawdown is annotated with its depth, time to trough and time to recover.
 * Data: `EquityPoint[]` (`{ t, value, benchmark? }`), oldest first.
 *
 * Size: comfortable to ~5,000 points at full resolution; longer series are
 * drawn decimated (min/max per half pixel, same shape) and stay responsive at 1M points.
 *
 * Keyboard: focus the plot, ←/→ step observations (Shift ×21 ≈ a month), Home/End, Esc clears.
 * Touch: tap to read a date; drag sideways to scrub.
 */
export function Drawdown({
  data,
  height = 460,
  label = 'Strategy',
  benchmarkLabel = 'Benchmark',
  episodes = 3,
  stats = true,
  riskFree = 0,
  periodsPerYear = 252,
  format: formatProp,
  formatAxis: formatAxisProp,
  color = 'var(--accent)',
  locale,
  ariaLabel,
  className,
}: DrawdownProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const [kbd, setKbd] = useState(false)
  const n = data.length
  const hasB = data.every((d) => d.benchmark != null)

  const m = useMemo(() => {
    const vs = data.map((d) => d.value)
    const bs = hasB ? data.map((d) => d.benchmark!) : []
    const dd = underwater(vs)
    const peakAt: number[] = []
    vs.forEach((v, i) => peakAt.push(i && v < vs[peakAt[i - 1]] ? peakAt[i - 1] : i))
    const bdd = hasB ? underwater(bs) : []
    const eps = drawdownEpisodes(vs)
    // the deepest few, ignoring routine wobbles under 5%
    const top = [...eps].sort((p, q) => p.depth - q.depth).slice(0, episodes).filter((e, k) => k === 0 || e.depth < -0.05)
    const rets = vs.slice(1).map((v, i) => Math.log(v / vs[i]))
    const mean = rets.reduce((s, r) => s + r, 0) / rets.length
    const sd = Math.sqrt(rets.reduce((s, r) => s + (r - mean) ** 2, 0) / (rets.length - 1))
    const years = daysBetween(data[0].t, data[n - 1].t) / 365.25
    const cagr = Math.pow(vs[n - 1] / vs[0], 1 / years) - 1
    const vol = sd * Math.sqrt(periodsPerYear)
    const sharpe = (mean * periodsPerYear - riskFree) / vol
    const maxDD = minOf(dd)
    const bCagr = hasB ? Math.pow(bs[n - 1] / bs[0], 1 / years) - 1 : 0
    const bMax = hasB ? minOf(bdd) : 0
    const lo = Math.min(minOf(vs), hasB ? minOf(bs) : Infinity)
    const hi = Math.max(maxOf(vs), hasB ? maxOf(bs) : -Infinity)
    return { vs, bs, dd, bdd, peakAt, top, cagr, vol, sharpe, maxDD, calmar: cagr / Math.abs(maxDD), bCagr, bMax, lo, hi }
  }, [data, hasB, episodes, n, periodsPerYear, riskFree])

  const STRIP = stats ? 34 : 0
  const svgH = height - STRIP - (stats ? 10 : 0)
  const padL = 44
  const padR = 64
  const padT = 18
  const axisH = 24
  const gap = 18
  const inner = svgH - padT - axisH - gap
  const eqH = Math.round(inner * 0.6)
  const ddH = inner - eqH
  const ddTop = padT + eqH + gap
  const plotW = Math.max(0, width - padL - padR)

  const x = scale(0, n - 1, padL, padL + plotW)
  const [eLo, eHi] = niceDomain(m.lo * 0.98, m.hi * 1.01, 4)
  const y = scale(eLo, eHi, padT + eqH, padT)
  const [ddLo] = niceDomain(Math.min(m.maxDD, m.bMax) * 1.12, 0, 4)
  const yd = scale(ddLo, 0, ddTop + ddH, ddTop)

  const line = (vals: number[], yy: (v: number) => number) =>
    decimate(vals, x)
      .map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${yy(vals[i]).toFixed(1)}`)
      .join('')
  const eqLine = width ? line(m.vs, y) : ''
  const bLine = width && hasB ? line(m.bs, y) : ''
  const ddLine = width ? line(m.dd, yd) : ''
  const bddLine = width && hasB ? line(m.bdd, yd) : ''

  /* Quarter ticks. */
  const qTicks = useMemo(() => {
    const out: { i: number; label: string; year: boolean }[] = []
    let prev = -1
    data.forEach((d, i) => {
      const dt = day(d.t)
      const q = dt.getUTCFullYear() * 4 + Math.floor(dt.getUTCMonth() / 3)
      if (q !== prev && i > 0) {
        const mo = dt.getUTCMonth()
        out.push({ i, label: mo === 0 ? `${dt.getUTCFullYear()}` : monthLabel(mo, locale), year: mo === 0 })
      }
      prev = q
    })
    return out
  }, [data, locale])

  const ptr = plotPointer(
    width,
    (px) => {
      setKbd(false)
      if (px < padL - 4 || px > padL + plotW + 4) return setHover(null)
      setHover(clamp(Math.round(((px - padL) / plotW) * (n - 1)), 0, n - 1))
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    const next = stepKey(e, hover, n, { big: 21, from: n - 1 })
    if (next === undefined) return
    e.preventDefault()
    setKbd(next != null)
    setHover(next)
  }

  const worst = m.top[0]
  const peakToTrough = worst ? daysBetween(data[worst.peak].t, data[worst.trough].t) : 0
  const toRecover = worst && worst.recovery != null ? daysBetween(data[worst.trough].t, data[worst.recovery].t) : null
  const endOf = (e: DrawdownEpisode) => e.recovery ?? n - 1

  /* Days since the last high-water mark. */
  const sincePeak = (i: number) => daysBetween(data[m.peakAt[i]].t, data[i].t)

  const pct = (v: number, d = 1) => signed(v * 100, d, '%', locale)
  const fx = (v: number, d: number) => fixed(v, d, locale)
  const format = formatProp ?? ((v: number) => fx(v, 1))
  const formatAxis = formatAxisProp ?? ((v: number) => fx(v, 0))
  const fmtD = (t: string, withYear = true) => fmtDate(t, withYear, locale)

  return (
    <div className={cn('flex flex-col', className)}>
      {stats && (
        <div className="mb-2.5 flex h-[34px] items-center gap-x-5 overflow-hidden border-b border-border pb-2">
          <Stat label="CAGR" color={m.cagr >= 0 ? 'var(--green)' : 'var(--red)'}>
            {pct(m.cagr)}
          </Stat>
          <Stat label="Vol">{fx(m.vol * 100, 1)}%</Stat>
          <Stat label="Sharpe">{fx(m.sharpe, 2)}</Stat>
          <Stat label="Max DD" color="var(--red)">
            {pct(m.maxDD)}
          </Stat>
          <Stat label="Calmar">{fx(m.calmar, 2)}</Stat>
          {hasB && (
            <span className="ml-auto hidden items-center gap-4 text-fg-3 @3xl/app:flex">
              <Stat label={`${benchmarkLabel} CAGR`}>{pct(m.bCagr)}</Stat>
              <Stat label="Max DD">{pct(m.bMax)}</Stat>
            </span>
          )}
        </div>
      )}

      <div
        ref={ref}
        role="img"
        aria-label={ariaLabel ?? `${label} equity curve and drawdown from ${fmtD(data[0].t)} to ${fmtD(data[n - 1].t)}; maximum drawdown ${pct(m.maxDD)}`}
        tabIndex={0}
        className="relative w-full outline-none"
        {...ptr}
        style={{ ...ptr.style, height: svgH, cursor: 'crosshair' }}
        onKeyDown={onKey}
        onBlur={() => {
          setHover(null)
          setKbd(false)
        }}
      >
        {width > 0 && (
          <svg width={width} height={svgH} className="block">
            <defs>
              <linearGradient id={`${uid}-eq`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.22} />
                <stop offset="1" stopColor={color} stopOpacity={0} />
              </linearGradient>
              <linearGradient id={`${uid}-dd`} x1="0" x2="0" y1={ddTop} y2={yd(m.maxDD)} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="var(--red)" stopOpacity={0.08} />
                <stop offset="1" stopColor="var(--red)" stopOpacity={0.5} />
              </linearGradient>
              <pattern id={`${uid}-hatch`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} x2={0} y1={0} y2={6} stroke="var(--red)" strokeOpacity={0.16} strokeWidth={1.5} />
              </pattern>
            </defs>

            {/* episode shading */}
            {m.top.map((e, k) => (
              <g key={e.peak} pointerEvents="none">
                <rect
                  x={x(e.peak)}
                  y={padT}
                  width={Math.max(1, x(endOf(e)) - x(e.peak))}
                  height={ddTop + ddH - padT}
                  fill={k === 0 ? `url(#${uid}-hatch)` : 'var(--fg)'}
                  opacity={k === 0 ? 1 : 0.025}
                />
                {k === 0 && (
                  <rect x={x(e.peak)} y={padT} width={Math.max(1, x(endOf(e)) - x(e.peak))} height={ddTop + ddH - padT} fill="var(--red)" opacity={0.04} />
                )}
              </g>
            ))}

            {/* equity grid */}
            {ticks(eLo, eHi, 4).map((t) => (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} stroke="var(--border)" strokeDasharray="2 4" />
                <text x={padL - 8} y={y(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {formatAxis(t)}
                </text>
              </g>
            ))}
            {/* drawdown grid */}
            {ticks(ddLo, 0, 3).map((t) => (
              <g key={t}>
                <line
                  x1={padL}
                  x2={padL + plotW}
                  y1={Math.round(yd(t)) + 0.5}
                  y2={Math.round(yd(t)) + 0.5}
                  stroke={t === 0 ? 'var(--border-strong)' : 'var(--border)'}
                  strokeDasharray={t === 0 ? undefined : '2 4'}
                />
                <text x={padL - 8} y={yd(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {t === 0 ? '0%' : `${fx(t * 100, 0)}%`}
                </text>
              </g>
            ))}
            <text x={padL + 4} y={padT + 4} className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
              Growth of 100
            </text>
            <text x={padL + 4} y={ddTop + ddH - 6} className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
              Underwater
            </text>

            {/* equity */}
            <path d={`${eqLine}L${x(n - 1)},${padT + eqH}L${x(0)},${padT + eqH}Z`} fill={`url(#${uid}-eq)`} className="anim-fade" />
            {hasB && <path d={bLine} fill="none" stroke="var(--fg-3)" strokeWidth={1.25} strokeDasharray="4 3" />}
            <path d={eqLine} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" className="anim-fade" />

            {/* underwater */}
            <path d={`${ddLine}L${x(n - 1)},${yd(0)}L${x(0)},${yd(0)}Z`} fill={`url(#${uid}-dd)`} className="anim-fade" />
            {hasB && <path d={bddLine} fill="none" stroke="var(--fg-3)" strokeWidth={1} strokeDasharray="3 3" />}
            <path d={ddLine} fill="none" stroke="var(--red)" strokeWidth={1.25} strokeLinejoin="round" />

            {/* max drawdown annotation */}
            {worst && (
              <g pointerEvents="none">
                <line x1={x(worst.peak)} x2={x(endOf(worst))} y1={yd(worst.depth)} y2={yd(worst.depth)} stroke="var(--red)" strokeDasharray="2 3" opacity={0.7} />
                <circle cx={x(worst.trough)} cy={yd(worst.depth)} r={3.5} fill="var(--surface)" stroke="var(--red)" strokeWidth={2} />
                <circle cx={x(worst.peak)} cy={y(m.vs[worst.peak])} r={3} fill="var(--surface)" stroke={color} strokeWidth={1.75} />
                {worst.recovery != null && <circle cx={x(worst.recovery)} cy={y(m.vs[worst.recovery])} r={3} fill="var(--surface)" stroke={color} strokeWidth={1.75} />}
                {(() => {
                  const right = x(worst.trough) < padL + plotW - 180
                  const tx = x(worst.trough) + (right ? 10 : -10)
                  return (
                    <g transform={`translate(${tx}, ${yd(worst.depth) + 4})`}>
                      <text textAnchor={right ? 'start' : 'end'} className="num fill-fg text-[11.5px] font-semibold" stroke="var(--surface)" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                        Max drawdown {pct(worst.depth)}
                      </text>
                    </g>
                  )
                })()}
                {/* episode caption, top of the band */}
                <g transform={`translate(${x(worst.peak) + 6}, ${padT + 18})`} stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
                  <text className="fill-fg-2 text-[10.5px] font-medium">
                    <tspan className="num">{fmtD(data[worst.peak].t, false)}</tspan>
                    <tspan className="fill-fg-4"> → </tspan>
                    <tspan className="num">{worst.recovery != null ? fmtD(data[worst.recovery].t, false) : 'today'}</tspan>
                  </text>
                  <text y={14} className="num fill-fg-3 text-[10.5px]">
                    {peakToTrough}d to trough · {toRecover != null ? `${toRecover}d to recover` : 'not yet recovered'}
                  </text>
                </g>
              </g>
            )}

            {/* time axis */}
            <line x1={padL} x2={padL + plotW} y1={svgH - axisH + 0.5} y2={svgH - axisH + 0.5} stroke="var(--border-strong)" />
            {qTicks.map((t) => (
              <g key={t.i}>
                <line x1={x(t.i)} x2={x(t.i)} y1={svgH - axisH} y2={svgH - axisH + 4} stroke="var(--fg-4)" />
                <text x={x(t.i)} y={svgH - 7} textAnchor="middle" className={cn('num text-[11px]', t.year ? 'fill-fg-2 font-medium' : 'fill-fg-3')}>
                  {t.label}
                </text>
              </g>
            ))}

            {/* end tags */}
            {(() => {
              const tags = [{ y: y(m.vs[n - 1]), text: format(m.vs[n - 1]), fill: color, color: 'var(--surface)' }]
              if (hasB) tags.push({ y: y(m.bs[n - 1]), text: format(m.bs[n - 1]), fill: 'var(--surface-4)', color: 'var(--fg)' })
              if (tags.length === 2 && Math.abs(tags[0].y - tags[1].y) < 19) {
                const mid = (tags[0].y + tags[1].y) / 2
                const s = tags[0].y < tags[1].y ? -1 : 1
                tags[0].y = mid + s * 9.5
                tags[1].y = mid - s * 9.5
              }
              return tags.map((t, k) => <AxisTag key={k} x={padL + plotW + 6} y={t.y} text={t.text} fill={t.fill} color={t.color} w={50} />)
            })()}
            <AxisTag x={padL + plotW + 6} y={yd(m.dd[n - 1])} text={`${fx(m.dd[n - 1] * 100, 1)}%`} fill="color-mix(in oklab, var(--red) 22%, var(--surface))" color="var(--red)" w={50} />

            {/* crosshair */}
            {hover != null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={padT} y2={ddTop + ddH} stroke="var(--fg-3)" strokeDasharray="3 3" />
                {hasB && <circle cx={x(hover)} cy={y(m.bs[hover])} r={3} fill="var(--surface)" stroke="var(--fg-3)" strokeWidth={1.5} />}
                <circle cx={x(hover)} cy={y(m.vs[hover])} r={3.5} fill="var(--surface)" stroke={color} strokeWidth={2} />
                <circle cx={x(hover)} cy={yd(m.dd[hover])} r={3.5} fill="var(--surface)" stroke="var(--red)" strokeWidth={2} />
                {kbd && <circle {...ringCircle(x(hover), y(m.vs[hover]), 4)} />}
                <AxisTag x={clamp(x(hover), padL + 40, padL + plotW - 40)} y={svgH - axisH / 2} text={fmtD(data[hover].t)} fill="var(--fg)" align="center" w={84} />
              </g>
            )}
          </svg>
        )}
        {hover != null && width > 0 && (
          <Tip
            x={x(hover)}
            y={padT + 26}
            anchor="top"
            width={width}
            w={200}
            title={fmtD(data[hover].t)}
            rows={[
              { label, value: format(m.vs[hover]), color, strong: true },
              ...(hasB ? [{ label: benchmarkLabel, value: format(m.bs[hover]), color: 'var(--fg-3)', dashed: true }] : []),
              { label: 'Drawdown', value: m.dd[hover] < -1e-9 ? pct(m.dd[hover], 2) : 'At peak', color: 'var(--red)' },
              ...(hasB ? [{ label: `${benchmarkLabel} DD`, value: pct(m.bdd[hover], 2) }] : []),
            ]}
            footer={m.dd[hover] < -1e-9 ? `${sincePeak(hover)} days below the prior peak` : 'New high-water mark'}
          />
        )}
      </div>
      <ChartDataTable
        caption={`${label} value and drawdown by date${hasB ? `, with ${benchmarkLabel}` : ''}`}
        columns={[
          { key: 'date', label: 'Date', format: (v) => fmtD(String(v)) },
          { key: 'value', label, format: (v) => format(Number(v)) },
          { key: 'drawdown', label: 'Drawdown', format: (v) => pct(Number(v), 2) },
          ...(hasB
            ? [
                { key: 'benchmark', label: benchmarkLabel, format: (v: unknown) => format(Number(v)) },
                { key: 'benchmarkDrawdown', label: `${benchmarkLabel} drawdown`, format: (v: unknown) => pct(Number(v), 2) },
              ]
            : []),
        ]}
        rows={n > 3000 ? drawdownToRows(data).filter((_, i) => i % Math.ceil(n / 3000) === 0 || i === n - 1) : drawdownToRows(data)}
      />
    </div>
  )
}
