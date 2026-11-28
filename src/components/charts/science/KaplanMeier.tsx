import { useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, pValue, SCI_COLORS, SciTip, sciFormat, stepKey, Sym, usePlotPointer } from './parts'
import { chi2Sf, clamp, scaleLinear } from './util'

export interface SurvivalSubject {
  /** Follow-up time (event or censoring). */
  time: number
  /** true = event observed, false = censored. */
  event: boolean
}

export interface SurvivalArm {
  id: string
  label: string
  /** Short name for the numbers-at-risk table, e.g. "SoC", "10 mg". */
  short?: string
  color?: string
  subjects: SurvivalSubject[]
}

export interface KaplanMeierProps {
  /** Two or three arms; the first is the reference for hazard ratios. */
  arms: SurvivalArm[]
  height?: number
  /** Time unit, e.g. "months". */
  unit?: string
  xMax?: number
  /** Tick spacing on the time axis (also the numbers-at-risk columns). */
  tickEvery?: number
  showCI?: boolean
  showCensor?: boolean
  showMedian?: boolean
  showRiskTable?: boolean
  /** Log-rank test and hazard ratios box. */
  showTest?: boolean
  /** Y axis title. */
  yLabel?: string
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description with the log-rank p. */
  ariaLabel?: string
  className?: string
}

interface Step {
  t: number
  s: number
  lo: number
  hi: number
}

export interface KmFit {
  steps: Step[]
  censored: { t: number; s: number }[]
  median: number | null
  medianLo: number | null
  medianHi: number | null
  n: number
  events: number
  atRisk: (t: number) => number
  eventsBy: (t: number) => number
  at: (t: number) => Step
}

/** Kaplan–Meier estimator with Greenwood variance and log(−log) 95% limits. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function kaplanMeier(subjects: SurvivalSubject[]): KmFit {
  const sorted = [...subjects].sort((a, b) => a.time - b.time)
  const n = sorted.length
  const steps: Step[] = [{ t: 0, s: 1, lo: 1, hi: 1 }]
  const censored: { t: number; s: number }[] = []
  let s = 1
  let gw = 0
  let i = 0
  while (i < n) {
    const t = sorted[i].time
    let d = 0
    let c = 0
    const atRisk = n - i
    while (i < n && sorted[i].time === t) {
      if (sorted[i].event) d++
      else c++
      i++
    }
    if (d > 0) {
      s *= 1 - d / atRisk
      if (atRisk > d) gw += d / (atRisk * (atRisk - d))
      let lo = s
      let hi = s
      if (s > 0 && s < 1) {
        const se = Math.sqrt(gw) / Math.abs(Math.log(s))
        lo = Math.pow(s, Math.exp(1.959964 * se))
        hi = Math.pow(s, Math.exp(-1.959964 * se))
      }
      steps.push({ t, s, lo, hi })
    }
    if (c > 0) censored.push({ t, s })
  }
  const first = (key: 's' | 'lo' | 'hi') => steps.find((p) => p[key] <= 0.5)?.t ?? null
  const times = sorted.map((p) => p.time)
  return {
    steps,
    censored,
    median: first('s'),
    medianLo: first('lo'),
    medianHi: first('hi'),
    n,
    events: sorted.filter((p) => p.event).length,
    atRisk: (t) => {
      let k = 0
      for (const x of times) if (x >= t) k++
      return k
    },
    eventsBy: (t) => sorted.filter((p) => p.event && p.time <= t).length,
    at: (t) => {
      let last = steps[0]
      for (const p of steps) {
        if (p.t > t) break
        last = p
      }
      return last
    },
  }
}

/** k-sample log-rank test. Returns χ², df, p and observed / expected events per arm. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function logRank(arms: SurvivalSubject[][]) {
  const k = arms.length
  const all = arms.flatMap((a, g) => a.map((p) => ({ ...p, g })))
  const times = [...new Set(all.filter((p) => p.event).map((p) => p.time))].sort((a, b) => a - b)
  const O = new Array(k).fill(0)
  const E = new Array(k).fill(0)
  const V = Array.from({ length: k }, () => new Array(k).fill(0))
  for (const t of times) {
    const nj = arms.map((a) => a.filter((p) => p.time >= t).length)
    const dj = arms.map((a) => a.filter((p) => p.event && p.time === t).length)
    const N = nj.reduce((a, b) => a + b, 0)
    const D = dj.reduce((a, b) => a + b, 0)
    if (N < 2) continue
    for (let j = 0; j < k; j++) {
      O[j] += dj[j]
      E[j] += (D * nj[j]) / N
      for (let l = 0; l < k; l++) V[j][l] += ((D * (N - D)) / (N - 1)) * (nj[j] / N) * ((j === l ? 1 : 0) - nj[l] / N)
    }
  }
  // chi² = (O−E)' V⁻¹ (O−E) on the first k−1 arms (Gauss–Jordan inverse)
  const m = k - 1
  const z = O.slice(0, m).map((o, j) => o - E[j])
  const A = V.slice(0, m).map((r, j) => [...r.slice(0, m), ...z.map((_, c) => (c === j ? 1 : 0))])
  for (let c = 0; c < m; c++) {
    let p = c
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
    ;[A[c], A[p]] = [A[p], A[c]]
    const piv = A[c][c] || 1e-12
    for (let x = 0; x < 2 * m; x++) A[c][x] /= piv
    for (let r = 0; r < m; r++)
      if (r !== c) {
        const fct = A[r][c]
        for (let x = 0; x < 2 * m; x++) A[r][x] -= fct * A[c][x]
      }
  }
  let chi2 = 0
  for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) chi2 += z[a] * A[a][m + b] * z[b]
  return { chi2, df: m, p: chi2Sf(chi2, m), O, E, V: V.map((r, j) => r[j]) }
}

/** Peto hazard ratio of `arm` vs `ref` from a two-sample log-rank, with 95% CI. */
function hazardRatio(arm: SurvivalSubject[], ref: SurvivalSubject[]) {
  const lr = logRank([arm, ref])
  const oe = lr.O[0] - lr.E[0]
  const v = lr.V[0] || 1e-9
  const b = oe / v
  return { hr: Math.exp(b), lo: Math.exp(b - 1.959964 / Math.sqrt(v)), hi: Math.exp(b + 1.959964 / Math.sqrt(v)) }
}

/**
 * Survival table for export: one row per arm and time-axis tick with the number at risk,
 * cumulative events and S(t) with its 95% limits.
 */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function kaplanMeierToRows(arms: SurvivalArm[], { tickEvery = 6, xMax }: { tickEvery?: number; xMax?: number } = {}) {
  const tMax = xMax ?? Math.ceil(Math.max(...arms.flatMap((a) => a.subjects.map((s) => s.time))) / tickEvery) * tickEvery
  const times = Array.from({ length: Math.floor(tMax / tickEvery) + 1 }, (_, i) => i * tickEvery)
  return arms.flatMap((a) => {
    const km = kaplanMeier(a.subjects)
    return times.map((t) => {
      const st = km.at(t)
      return { arm: a.label, time: t, atRisk: km.atRisk(t), events: km.eventsBy(t), survival: st.s, lower95: st.lo, upper95: st.hi }
    })
  })
}

const PAD_L = 82
const PAD_R = 16
const TOP = 16
const AXIS_H = 40
const ROW = 18

/**
 * Kaplan–Meier survival curves with log(−log) confidence bands, censor ticks, median survival
 * guides, a log-rank p annotation and a numbers-at-risk table under the time axis.
 * Data: `arms[]` of `{ label, subjects: { time, event }[] }`.
 *
 * Pointer, touch and keyboard: hover, tap or drag for S(t) at a time; focus the chart and use
 * ←/→ to step through the time-axis columns, Esc to clear.
 * Scale: comfortable to ~2,000 subjects per arm and 2–4 arms (the log-rank test walks every
 * event time across all subjects).
 */
export function KaplanMeier({
  arms,
  height = 440,
  unit = 'months',
  xMax,
  tickEvery = 6,
  showCI = true,
  showCensor = true,
  showMedian = true,
  showRiskTable = true,
  showTest = true,
  yLabel = 'Survival probability',
  locale,
  ariaLabel,
  className,
}: KaplanMeierProps) {
  const [ref, { width: W }] = useMeasure()
  const tableRef = useRef<HTMLDivElement>(null)
  const nf = sciFormat(locale)
  const fP = (p: number) => pValue(p, nf, locale)
  const [hoverT, setHoverT] = useState<number | null>(null)
  const [focus, setFocus] = useState<string | null>(null)

  const fits = useMemo(() => arms.map((a, i) => ({ arm: a, color: a.color ?? SCI_COLORS[i % SCI_COLORS.length], km: kaplanMeier(a.subjects) })), [arms])
  const test = useMemo(() => {
    const lr = logRank(arms.map((a) => a.subjects))
    const hrs = arms.map((a, i) => (i === 0 ? null : hazardRatio(a.subjects, arms[0].subjects)))
    return { ...lr, hrs }
  }, [arms])

  const tMax = xMax ?? Math.ceil(Math.max(...arms.flatMap((a) => a.subjects.map((s) => s.time))) / tickEvery) * tickEvery
  const riskH = showRiskTable ? 26 + arms.length * ROW : 0
  const x0 = PAD_L
  const x1 = Math.max(x0 + 60, W - PAD_R)
  const tableH = showTest ? 34 + arms.length * 21 : 0
  const y0 = TOP + tableH
  const y1 = height - AXIS_H - riskH
  const sx = scaleLinear([0, tMax], [x0, x1])
  const sy = scaleLinear([0, 1], [y1, y0])
  const xt = Array.from({ length: Math.floor(tMax / tickEvery) + 1 }, (_, i) => i * tickEvery)

  const stepPath = (steps: Step[], key: 's' | 'lo' | 'hi', end: number) => {
    let d = `M${sx(0)},${sy(steps[0][key])}`
    for (let i = 1; i < steps.length; i++) {
      if (steps[i].t > tMax) break
      d += `H${sx(steps[i].t).toFixed(1)}V${sy(steps[i][key]).toFixed(1)}`
    }
    return d + `H${sx(Math.min(end, tMax)).toFixed(1)}`
  }
  const bandPath = (steps: Step[], end: number) => {
    const vis = steps.filter((s) => s.t <= tMax)
    const pts: string[] = []
    vis.forEach((s, i) => {
      const nx = i + 1 < vis.length ? vis[i + 1].t : Math.min(end, tMax)
      pts.push(`${sx(s.t).toFixed(1)},${sy(s.hi).toFixed(1)}`, `${sx(nx).toFixed(1)},${sy(s.hi).toFixed(1)}`)
    })
    const low: string[] = []
    vis.forEach((s, i) => {
      const nx = i + 1 < vis.length ? vis[i + 1].t : Math.min(end, tMax)
      low.push(`${sx(s.t).toFixed(1)},${sy(s.lo).toFixed(1)}`, `${sx(nx).toFixed(1)},${sy(s.lo).toFixed(1)}`)
    })
    return `M${pts.join('L')}L${low.reverse().join('L')}Z`
  }

  const pointer = usePlotPointer(
    (x, y) => {
      if (x < x0 - 4 || x > x1 + 4 || y > y1 + 8 || y < y0 - 8) return setHoverT(null)
      setHoverT(clamp(sx.invert(x), 0, tMax))
    },
    () => setHoverT(null),
  )

  const fu = (km: KmFit) => Math.max(...km.steps.map((s) => s.t), ...km.censored.map((c) => c.t))
  const fmtT = (t: number) => (t < 10 ? nf.fixed(t, 1) : nf.fixed(t, 1).replace(/[.,]0$/, ''))
  const medians = fits.map((f) => f.km.median).filter((m): m is number => m != null && m <= tMax)
  const label = ariaLabel ?? `Kaplan–Meier survival curves for ${arms.map((a) => a.label).join(', ')}; log-rank p ${fP(test.p)}`
  /* Risk-table columns the hover column would crowd: hidden while it is shown. */
  const hx = hoverT != null ? sx(hoverT) : null
  const crowded = (t: number) => hx != null && Math.abs(sx(t) - hx) < 30

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        const cur = hoverT == null ? null : xt.findIndex((t) => t >= hoverT - 1e-9)
        const n = stepKey(e, xt.length, cur === -1 ? xt.length - 1 : cur, { next: ['ArrowRight'], prev: ['ArrowLeft'] })
        if (n === undefined) return
        e.preventDefault()
        setHoverT(n == null ? null : xt[n])
      }}
      onBlur={() => setHoverT(null)}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <AxisY ticks={[0, 0.25, 0.5, 0.75, 1]} scale={sy} x={x0} y0={y0} y1={y1} grid={[x0, x1]} format={(v) => nf.pct(v, 0)} baseline={false} />
          <text x={8} y={(y0 + y1) / 2} transform={`rotate(-90 8 ${(y0 + y1) / 2})`} textAnchor="middle" dominantBaseline="hanging" className="fill-fg-3 text-[11px] font-medium">
            {yLabel}
          </text>
          <AxisX ticks={xt} scale={sx} y={y1} x0={x0} x1={x1} format={nf.str} grid={[y0, y1]} />
          <text x={x1} y={y1 + 32} textAnchor="end" className="fill-fg-3 text-[11px] font-medium">
            Time since randomisation ({unit})
          </text>

          {/* median guides */}
          {showMedian && medians.length > 0 && (
            <g pointerEvents="none">
              <line x1={x0} x2={sx(Math.max(...medians))} y1={sy(0.5)} y2={sy(0.5)} stroke="var(--fg-3)" strokeDasharray="4 3" />
              {fits.map((f) =>
                f.km.median != null && f.km.median <= tMax ? (
                  <line key={f.arm.id} x1={sx(f.km.median)} x2={sx(f.km.median)} y1={sy(0.5)} y2={y1} stroke={f.color} strokeDasharray="4 3" strokeWidth={1.25} />
                ) : null,
              )}
            </g>
          )}

          {fits.map((f) => {
            const end = fu(f.km)
            const dim = focus != null && focus !== f.arm.id
            return (
              <g key={f.arm.id} style={{ opacity: dim ? 0.25 : 1, transition: 'opacity 160ms' }} onPointerEnter={(e) => e.pointerType === 'mouse' && setFocus(f.arm.id)} onPointerLeave={() => setFocus(null)}>
                {showCI && <path d={bandPath(f.km.steps, end)} fill={f.color} fillOpacity={0.12} className="anim-fade" />}
                <path d={stepPath(f.km.steps, 's', end)} fill="none" stroke={f.color} strokeWidth={2} strokeLinejoin="round" />
                {showCensor &&
                  f.km.censored
                    .filter((c) => c.t <= tMax)
                    .map((c, i) => <line key={i} x1={sx(c.t)} x2={sx(c.t)} y1={sy(c.s) - 4} y2={sy(c.s) + 4} stroke={f.color} strokeWidth={1.25} />)}
              </g>
            )
          })}

          {/* median value chips on the axis */}
          {showMedian &&
            fits.map((f) =>
              f.km.median != null && f.km.median <= tMax ? (
                <g key={f.arm.id} pointerEvents="none">
                  <circle cx={sx(f.km.median)} cy={sy(0.5)} r={3} fill="var(--surface)" stroke={f.color} strokeWidth={1.5} />
                </g>
              ) : null,
            )}

          {/* risk table */}
          {showRiskTable && (
            <g>
              <text x={0} y={y1 + AXIS_H + 14} className="fill-fg-2 text-[11px] font-semibold">
                No. at risk
              </text>
              {fits.map((f, j) => {
                const yy = y1 + AXIS_H + 26 + j * ROW + 8
                return (
                  <g key={f.arm.id}>
                    <rect x={0} y={yy - 7} width={8} height={2.5} rx={1} fill={f.color} />
                    <text x={12} y={yy - 2.5} className="fill-fg-2 text-[11px] font-medium">
                      {f.arm.short ?? (f.arm.label.length > 11 ? f.arm.label.slice(0, 10) + '…' : f.arm.label)}
                    </text>
                    {xt.map((t) => (
                      <text key={t} x={sx(t)} y={yy - 2.5} textAnchor="middle" className="num fill-fg-2 text-[11px]" style={{ opacity: crowded(t) ? 0 : 1, transition: 'opacity 120ms' }}>
                        {nf.str(f.km.atRisk(t))}
                      </text>
                    ))}
                  </g>
                )
              })}
              <line x1={0} x2={x1} y1={y1 + AXIS_H + 1.5} y2={y1 + AXIS_H + 1.5} stroke="var(--border)" />
            </g>
          )}

          {/* crosshair */}
          {hoverT != null && (
            <g pointerEvents="none">
              <line x1={sx(hoverT)} x2={sx(hoverT)} y1={y0} y2={y1} stroke="var(--fg)" strokeOpacity={0.5} />
              {fits.map((f) => (
                <circle key={f.arm.id} cx={sx(hoverT)} cy={sy(f.km.at(hoverT).s)} r={3.6} fill="var(--surface)" stroke={f.color} strokeWidth={2} />
              ))}
              {showRiskTable && (
                <g>
                  <rect x={sx(hoverT) - 17} y={y1 + AXIS_H + 22} width={34} height={arms.length * ROW + 4} rx={5} fill="var(--surface)" stroke="var(--border-strong)" />
                  {fits.map((f, j) => (
                    <text key={f.arm.id} x={sx(hoverT)} y={y1 + AXIS_H + 26 + j * ROW + 5.5} textAnchor="middle" className="num text-[11px] font-semibold" fill={f.color}>
                      {nf.str(f.km.atRisk(hoverT))}
                    </text>
                  ))}
                </g>
              )}
            </g>
          )}
        </svg>
      )}

      {/* summary table + test */}
      {W > 0 && showTest && (
        <div ref={tableRef} className="absolute inset-x-0 top-0 flex items-stretch gap-4" style={{ height: tableH - 14 }}>
          <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_auto_auto] content-start items-baseline gap-x-4 gap-y-[5px] text-[11.5px]">
            <span className="text-[10.5px] text-fg-3">Arm</span>
            <span className="text-right text-[10.5px] text-fg-3">Events</span>
            <span className="text-right text-[10.5px] text-fg-3">Median, {unit.slice(0, 2)} (95% CI)</span>
            <span className="text-right text-[10.5px] text-fg-3">HR (95% CI)</span>
            {fits.map((f, i) => {
              const hr = test.hrs[i]
              const dim = focus != null && focus !== f.arm.id
              return (
                <div
                  key={f.arm.id}
                  className="contents cursor-default"
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setFocus(f.arm.id)}
                  onPointerLeave={() => setFocus(null)}
                  style={{ opacity: dim ? 0.45 : 1 }}
                >
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-fg" style={{ opacity: dim ? 0.45 : 1 }}>
                    <span className="h-[3px] w-3.5 shrink-0 rounded-full" style={{ background: f.color }} />
                    <span className="truncate">{f.arm.label}</span>
                  </span>
                  <span className="num text-right text-fg-2" style={{ opacity: dim ? 0.45 : 1 }}>
                    {f.km.events}/{f.km.n}
                  </span>
                  <span className="num text-right text-fg" style={{ opacity: dim ? 0.45 : 1 }}>
                    {f.km.median != null ? fmtT(f.km.median) : 'NR'}
                    <span className="ml-1 text-fg-3">
                      ({f.km.medianLo != null ? fmtT(f.km.medianLo) : 'NR'}–{f.km.medianHi != null ? fmtT(f.km.medianHi) : 'NR'})
                    </span>
                  </span>
                  <span className="num text-right text-fg-2" style={{ opacity: dim ? 0.45 : 1 }}>
                    {hr ? `${nf.fixed(hr.hr, 2)} (${nf.fixed(hr.lo, 2)}–${nf.fixed(hr.hi, 2)})` : <span className="text-fg-3">reference</span>}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="flex w-[118px] shrink-0 flex-col justify-center rounded-lg border border-border bg-surface-2 px-3 py-2">
            <div className="text-[10.5px] text-fg-3">Log-rank test</div>
            <div className="num mt-0.5 text-[19px] leading-6 font-semibold tracking-tight text-fg">
              <Sym>p</Sym> {fP(test.p)}
            </div>
            <div className="num text-[10.5px] text-fg-3">
              <Sym>χ</Sym>² = {nf.fixed(test.chi2, 1)}, df {test.df}
            </div>
          </div>
        </div>
      )}

      {W > 0 && showTest && <ExportMirror target={tableRef} />}

      {W > 0 && hoverT != null && (
        <SciTip
          x={sx(hoverT)}
          y={sy(0.62)}
          W={W}
          width={226}
          title={`${fmtT(hoverT)} ${unit}`}
          subtitle="S(t) · 95% CI"
          rows={fits.map((f) => {
            const st = f.km.at(hoverT)
            return {
              label: f.arm.short ?? f.arm.label,
              color: f.color,
              value: nf.pct(st.s, 1),
              sub: `${Math.round(st.lo * 100)}–${Math.round(st.hi * 100)}`,
            }
          })}
          foot={<span className="num">Events so far · {fits.map((f) => `${f.arm.short ?? f.arm.label} ${f.km.eventsBy(hoverT)}`).join(' · ')}</span>}
        />
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'arm', label: 'Arm' },
          { key: 'time', label: `Time (${unit})`, format: (v) => nf.str(v as number) },
          { key: 'atRisk', label: 'At risk', format: (v) => nf.int(v as number) },
          { key: 'events', label: 'Events so far', format: (v) => nf.int(v as number) },
          { key: 'survival', label: 'S(t)', format: (v) => nf.pct(v as number, 1) },
          { key: 'ci', label: '95% CI', format: (_, r) => `${nf.pct(r.lower95 as number, 1)}–${nf.pct(r.upper95 as number, 1)}` },
        ]}
        rows={kaplanMeierToRows(arms, { tickEvery, xMax: tMax })}
      />
    </figure>
  )
}
