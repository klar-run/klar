import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisY, ExportMirror, FOCUS_RING, SCI_COLORS, SciTip, sciFormat, SvgChip, Sym, usePlotPointer } from './parts'
import { invert, solve, spread } from './science-b-util'
import { linspace, mean, niceDomain, scaleLinear, sd, tInv, ticks as niceTicks } from './util'

export interface DosePoint {
  /** Concentration in the chart's unit; 0 is a vehicle control (drawn left of an axis break). */
  conc: number
  response: number
}

export interface DoseCompound {
  id: string
  label: string
  color?: string
  /** Every replicate as its own point. */
  points: DosePoint[]
  /** Hold parameters fixed in the fit, e.g. `{ bottom: 0, top: 100 }`. */
  fixed?: Partial<Pick<FourPLParams, 'bottom' | 'top' | 'hill'>>
}

export interface FourPLParams {
  /** Asymptote as x → 0 when hill > 0 (as x → ∞ when hill < 0). */
  bottom: number
  top: number
  /** Concentration at the half-way response. */
  ec50: number
  /** Hill slope: > 0 rising, < 0 falling (GraphPad convention; drc's b = −hill). */
  hill: number
}

export interface FourPLFit extends FourPLParams {
  logEC50: number
  /** Standard errors (null when fixed); `logEC50` in log10 units. */
  se: { bottom: number | null; top: number | null; logEC50: number; hill: number | null }
  /** 95% CIs. EC50 is asymmetric (from log10 EC50). */
  ci: { ec50: [number, number]; hill: [number, number] | null; top: [number, number] | null; bottom: [number, number] | null }
  n: number
  df: number
  sse: number
  /** Residual standard error. */
  s: number
  r2: number
  converged: boolean
  iterations: number
  predict: (x: number) => number
  /** Half-width of the 95% confidence band for the mean response at x (delta method). */
  band: (x: number) => number
}

/** Four-parameter logistic: bottom + (top − bottom) / (1 + (EC50 / x)^hill). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function fourPL(x: number, p: FourPLParams) {
  return p.bottom + (p.top - p.bottom) * sig(x, Math.log10(p.ec50), p.hill)
}

const LN10 = Math.LN10
function sig(x: number, logE: number, hill: number) {
  if (x <= 0) return hill > 0 ? 0 : hill < 0 ? 1 : 0.5
  const u = hill * LN10 * (Math.log10(x) - logE)
  return u >= 0 ? 1 / (1 + Math.exp(-u)) : Math.exp(u) / (1 + Math.exp(u))
}

/* θ = [bottom, top, logEC50, hill] */
function model(x: number, th: number[]) {
  return th[0] + (th[1] - th[0]) * sig(x, th[2], th[3])
}
function grad(x: number, th: number[]) {
  const s = sig(x, th[2], th[3])
  const ds = s * (1 - s)
  const L = x > 0 ? LN10 * (Math.log10(x) - th[2]) : 0
  const amp = th[1] - th[0]
  return [1 - s, s, x > 0 ? -amp * ds * th[3] * LN10 : 0, x > 0 ? amp * ds * L : 0]
}

/**
 * Least-squares 4PL fit by Levenberg–Marquardt (multi-start over Hill slopes), with the
 * covariance s²(JᵀJ)⁻¹, Wald 95% intervals on t(n − p) (EC50 through log10 EC50, so asymmetric)
 * and a delta-method confidence band. Points with conc 0 constrain the asymptote at x → 0.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function fitFourPL(points: DosePoint[], fixed: DoseCompound['fixed'] = {}): FourPLFit {
  const pts = points.filter((p) => Number.isFinite(p.conc) && Number.isFinite(p.response) && p.conc >= 0)
  const xs = pts.map((p) => p.conc)
  const ys = pts.map((p) => p.response)
  const n = pts.length
  const free = [fixed.bottom == null, fixed.top == null, true, fixed.hill == null]
  const fi = free.map((f, i) => (f ? i : -1)).filter((i) => i >= 0)
  const p = fi.length

  // starting values from the per-concentration means
  const byConc = new Map<number, number[]>()
  pts.forEach((q) => byConc.set(q.conc, [...(byConc.get(q.conc) ?? []), q.response]))
  const levels = [...byConc.entries()].map(([c, v]) => [c, mean(v)] as const).sort((a, b) => a[0] - b[0])
  const pos = levels.filter((l) => l[0] > 0)
  const lo = Math.min(...levels.map((l) => l[1]))
  const hi = Math.max(...levels.map((l) => l[1]))
  const lx = pos.map((l) => Math.log10(l[0]))
  const ly = pos.map((l) => l[1])
  const mx = mean(lx)
  const my = mean(ly)
  let cov = 0
  for (let i = 0; i < lx.length; i++) cov += (lx[i] - mx) * (ly[i] - my)
  const dir = cov < 0 ? -1 : 1
  const mid = (lo + hi) / 2
  let logE0 = mx
  for (let i = 1; i < pos.length; i++) {
    const [a, b] = [ly[i - 1] - mid, ly[i] - mid]
    if (a * b <= 0 && a !== b) {
      logE0 = lx[i - 1] + ((lx[i] - lx[i - 1]) * a) / (a - b)
      break
    }
  }

  const sseOf = (th: number[]) => {
    let s = 0
    for (let i = 0; i < n; i++) s += (ys[i] - model(xs[i], th)) ** 2
    return s
  }

  const run = (th0: number[]) => {
    const th = [...th0]
    let sse = sseOf(th)
    let lambda = 1e-3
    let it = 0
    let converged = false
    for (; it < 300; it++) {
      const A = fi.map(() => new Array<number>(p).fill(0))
      const g = new Array<number>(p).fill(0)
      for (let i = 0; i < n; i++) {
        const gr = grad(xs[i], th)
        const r = ys[i] - model(xs[i], th)
        for (let a = 0; a < p; a++) {
          g[a] += gr[fi[a]] * r
          for (let b = 0; b < p; b++) A[a][b] += gr[fi[a]] * gr[fi[b]]
        }
      }
      let stepped = false
      for (let tries = 0; tries < 12 && !stepped; tries++) {
        const M = A.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-12 : v)))
        const d = solve(M, g)
        if (!d) {
          lambda *= 10
          continue
        }
        const cand = [...th]
        fi.forEach((k, a) => (cand[k] += d[a]))
        const s2 = sseOf(cand)
        if (Number.isFinite(s2) && s2 <= sse) {
          const rel = (sse - s2) / Math.max(1e-300, sse)
          th.splice(0, 4, ...cand)
          sse = s2
          lambda = Math.max(1e-12, lambda / 10)
          stepped = true
          if (rel < 1e-14 || d.every((v) => Math.abs(v) < 1e-11)) converged = true
        } else lambda *= 10
      }
      if (!stepped || converged) {
        converged = true
        break
      }
    }
    return { th, sse, it, converged }
  }

  const base = [fixed.bottom ?? lo, fixed.top ?? hi, logE0, 0]
  const starts = fixed.hill != null ? [fixed.hill] : [0.6, 1, 1.6, 3].map((h) => h * dir)
  let best = run([base[0], base[1], base[2], starts[0]])
  for (const h of starts.slice(1)) {
    const r = run([base[0], base[1], base[2], h])
    if (r.sse < best.sse - 1e-12) best = r
  }
  const th = best.th
  const df = Math.max(1, n - p)
  const s2 = best.sse / df
  const JtJ = fi.map(() => new Array<number>(p).fill(0))
  for (let i = 0; i < n; i++) {
    const gr = grad(xs[i], th)
    for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) JtJ[a][b] += gr[fi[a]] * gr[fi[b]]
  }
  const inv = invert(JtJ) ?? JtJ.map((r, a) => r.map((_, b) => (a === b ? Infinity : 0)))
  const C = inv.map((r) => r.map((v) => v * s2))
  const seOf = (k: number) => {
    const a = fi.indexOf(k)
    return a < 0 ? null : Math.sqrt(Math.max(0, C[a][a]))
  }
  const tc = tInv(0.975, df)
  const ybar = mean(ys)
  const sst = ys.reduce((s, y) => s + (y - ybar) ** 2, 0)
  const ci = (k: number): [number, number] | null => {
    const e = seOf(k)
    return e == null ? null : [th[k] - tc * e, th[k] + tc * e]
  }
  const seLog = seOf(2) ?? 0
  return {
    bottom: th[0],
    top: th[1],
    logEC50: th[2],
    ec50: 10 ** th[2],
    hill: th[3],
    se: { bottom: seOf(0), top: seOf(1), logEC50: seLog, hill: seOf(3) },
    ci: { ec50: [10 ** (th[2] - tc * seLog), 10 ** (th[2] + tc * seLog)], hill: ci(3), top: ci(1), bottom: ci(0) },
    n,
    df,
    sse: best.sse,
    s: Math.sqrt(s2),
    r2: sst > 0 ? 1 - best.sse / sst : NaN,
    converged: best.converged,
    iterations: best.it,
    predict: (x) => model(x, th),
    band: (x) => {
      const gr = grad(x, th)
      let v = 0
      for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) v += gr[fi[a]] * C[a][b] * gr[fi[b]]
      return tc * Math.sqrt(Math.max(0, v))
    },
  }
}

/** One row per compound and concentration: replicate mean, SD, n and the fitted response (for CSV). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function doseResponseToRows(compounds: DoseCompound[]) {
  return compounds.flatMap((c) => {
    const f = fitFourPL(c.points, c.fixed)
    return summarizeLevels(c.points).map((l) => ({
      compound: c.label,
      conc: l.conc,
      n: l.n,
      mean: l.mean,
      sd: l.sd,
      fitted: f.predict(l.conc),
      ec50: f.ec50,
      hill: f.hill,
    }))
  })
}

function summarizeLevels(points: DosePoint[]) {
  const m = new Map<number, number[]>()
  points.forEach((p) => m.set(p.conc, [...(m.get(p.conc) ?? []), p.response]))
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([conc, v]) => ({ conc, n: v.length, mean: mean(v), sd: v.length > 1 ? sd(v) : 0, values: v }))
}

const PREFIX = ['fM', 'pM', 'nM', 'µM', 'mM', 'M']

/** "350 nM", "1.2 µM": steps the molar prefix so the number stays under 1,000. */
function concFormatter(unit: string, nf: ReturnType<typeof sciFormat>) {
  const k = PREFIX.indexOf(unit.replace('uM', 'µM'))
  return (v: number) => {
    if (v <= 0) return `0 ${unit}`
    let x = v
    let j = k
    if (k >= 0) {
      while (x >= 1000 && j < PREFIX.length - 1) {
        x /= 1000
        j++
      }
      while (x < 1 && j > 0 && x * 1000 >= 1) {
        x *= 1000
        j--
      }
    }
    const d = x >= 100 ? 0 : x >= 10 ? 1 : 2
    return `${nf.fixed(x, d).replace(/\.?0+$/, (m) => (m.includes('.') ? '' : m))} ${k >= 0 ? PREFIX[j] : unit}`
  }
}

const PAD_L = 56
const PAD_R = 16
const RAIL = 40
const AXIS_H = 48
const ZERO_W = 44
const ROW_H = 25

/**
 * Dose–response curves: a four-parameter logistic fitted by Levenberg–Marquardt to every replicate,
 * drawn on a log-concentration axis with replicate means ± SD (or every replicate), a 95% confidence
 * band (delta method), the EC50/IC50 marked on each curve with crosshair guides and its 95% CI, and a
 * legend table of the fitted parameters (EC50 [CI], Hill slope, top, bottom, R²). Vehicle controls
 * (conc 0) sit left of an axis break. Data: up to four `compounds` of `{ id, label, points[] }`.
 *
 * Pointer, touch and keyboard: hover, tap or drag to scrub along the concentration axis and read each
 * compound's predicted response with its CI; focus the chart and use ←/→ to step (1/10 decade),
 * ↑/↓ to bring a compound forward, Esc to clear. Hovering a table row highlights that compound.
 * Scale: up to four compounds, ~20 concentrations and any number of replicates.
 */
export function DoseResponse({
  compounds: compoundsProp,
  height = 500,
  concUnit = 'nM',
  responseLabel = 'Response (%)',
  potency,
  points = 'mean',
  showBand = true,
  table = true,
  formatResponse: formatResponseProp,
  locale,
  ariaLabel,
  className,
}: DoseResponseProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const tableRef = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const nf = sciFormat(locale)
  const fc = concFormatter(concUnit, nf)
  const fr = formatResponseProp ?? ((v: number) => nf.fixed(v, 1))
  const [scrub, setScrub] = useState<number | null>(null) // log10 conc
  const [focus, setFocus] = useState<number | null>(null)

  const cs = useMemo(() => compoundsProp.slice(0, 4).map((c, i) => ({ ...c, color: c.color ?? SCI_COLORS[i % SCI_COLORS.length] })), [compoundsProp])
  const fits = useMemo(() => cs.map((c) => fitFourPL(c.points, c.fixed)), [cs])
  const levels = useMemo(() => cs.map((c) => summarizeLevels(c.points)), [cs])
  const pot = potency ?? (fits.every((f) => f.hill < 0) ? 'IC50' : 'EC50')
  const potSub = pot.replace('50', '₅₀')

  const allPos = cs.flatMap((c) => c.points.filter((p) => p.conc > 0).map((p) => p.conc))
  const hasZero = cs.some((c) => c.points.some((p) => p.conc <= 0))
  const lmin = Math.floor(Math.log10(Math.min(...allPos)) * 2) / 2 - 0.15
  const lmax = Math.ceil(Math.log10(Math.max(...allPos)) * 2) / 2 + 0.15
  const yVals = levels.flatMap((ls) => ls.flatMap((l) => (points === 'mean' ? [l.mean - l.sd, l.mean + l.sd] : l.values)))
  const yd = niceDomain(Math.min(0, ...yVals), Math.max(...yVals), 6)

  const tableH = table ? 30 + ROW_H * cs.length : 0
  const x0 = PAD_L + (hasZero ? ZERO_W : 0)
  const x1 = Math.max(x0 + 120, W - PAD_R)
  const top = RAIL + 8
  const y1 = height - tableH - AXIS_H
  const sx = scaleLinear([lmin, lmax], [x0, x1])
  const sy = scaleLinear(yd, [y1, top])
  const zx = PAD_L + ZERO_W / 2 - 4
  const px = (c: number) => (c > 0 ? sx(Math.log10(c)) : zx)
  const yt = niceTicks(yd[0], yd[1], Math.max(4, Math.floor((y1 - top) / 48)))
  const decades: number[] = []
  for (let e = Math.ceil(lmin); e <= Math.floor(lmax); e++) decades.push(e)
  const minors: number[] = []
  for (let e = Math.floor(lmin); e <= Math.ceil(lmax); e++) for (let m = 2; m <= 9; m++) if (e + Math.log10(m) > lmin && e + Math.log10(m) < lmax) minors.push(e + Math.log10(m))

  const lead = focus ?? 0
  const dim = (i: number) => (focus != null && focus !== i ? 0.25 : 1)

  const grid = useMemo(() => linspace(lmin, lmax, 160), [lmin, lmax])
  const curve = (f: FourPLFit) => 'M' + grid.map((l) => `${sx(l).toFixed(1)},${sy(f.predict(10 ** l)).toFixed(1)}`).join('L')
  const bandPath = (f: FourPLFit) => {
    const up = grid.map((l) => `${sx(l).toFixed(1)},${sy(f.predict(10 ** l) + f.band(10 ** l)).toFixed(1)}`)
    const dn = grid.map((l) => `${sx(l).toFixed(1)},${sy(f.predict(10 ** l) - f.band(10 ** l)).toFixed(1)}`).reverse()
    return `M${up.join('L')}L${dn.join('L')}Z`
  }

  /* EC50 rail labels */
  const chips = fits.map((f) => `${potSub} ${fc(f.ec50)}`)
  const chipW = chips.map((c) => c.length * 5.9 + 12)
  const chipX = spread(
    fits.map((f) => Math.min(x1, Math.max(x0, sx(f.logEC50)))),
    Math.max(...chipW, 60) + 6,
    x0 + Math.max(...chipW) / 2,
    x1 - Math.max(...chipW) / 2,
  )

  const pointer = usePlotPointer(
    (mx) => {
      if (mx < x0 - 4 || mx > x1 + 4) return setScrub(null)
      setScrub(sx.invert(Math.min(x1, Math.max(x0, mx))))
    },
    () => setScrub(null),
  )

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (scrub != null || focus != null) {
        e.preventDefault()
        setScrub(null)
        setFocus(null)
      }
      return
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const k = cs.length
      setFocus((f) => (f == null ? (e.key === 'ArrowDown' ? 0 : k - 1) : (f + (e.key === 'ArrowDown' ? 1 : -1) + k) % k))
      return
    }
    const step = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      setScrub(e.key === 'Home' ? lmin : lmax)
      return
    }
    if (!step) return
    e.preventDefault()
    setScrub((s) => (s == null ? fits[lead].logEC50 : Math.min(lmax, Math.max(lmin, Math.round((s + step) * 10) / 10))))
  }

  const label =
    ariaLabel ??
    `Dose–response curves, four-parameter logistic fits: ${cs.map((c, i) => `${c.label} ${pot} ${fc(fits[i].ec50)}, Hill ${nf.fixed(fits[i].hill, 2)}`).join('; ')}`
  const rows = useMemo(() => doseResponseToRows(cs), [cs])

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setScrub(null)}
    >
      {W > 0 && (
        <svg width={W} height={height - tableH} {...pointer} className="block overflow-visible">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0} y={top - 4} width={x1 - x0} height={y1 - top + 8} />
            </clipPath>
          </defs>

          <AxisY ticks={yt} scale={sy} x={PAD_L} y0={top} y1={y1} grid={[PAD_L, x1]} format={nf.str} title={responseLabel} />

          {/* log axis */}
          <g pointerEvents="none">
            {decades.map((e) => (
              <line key={`g${e}`} x1={sx(e)} x2={sx(e)} y1={top} y2={y1} stroke="var(--border)" strokeDasharray="2 4" />
            ))}
            <line x1={x0} x2={x1} y1={y1 + 0.5} y2={y1 + 0.5} stroke="var(--border-strong)" />
            {minors.map((m) => (
              <line key={`m${m}`} x1={sx(m)} x2={sx(m)} y1={y1} y2={y1 + 2.5} stroke="var(--fg-4)" strokeOpacity={0.7} />
            ))}
            {decades.map((e) => (
              <g key={e} transform={`translate(${sx(e)},${y1})`}>
                <line y2={5} stroke="var(--fg-4)" />
                <text y={17} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                  {e >= 0 ? nf.int(10 ** e) : nf.str(+(10 ** e).toPrecision(1))}
                </text>
              </g>
            ))}
            <text x={x1} y={y1 + 36} textAnchor="end" className="fill-fg-3 text-[11px] font-medium">
              Concentration ({concUnit}, log scale)
            </text>
            {hasZero && (
              <g>
                <line x1={PAD_L} x2={x0 - 12} y1={y1 + 0.5} y2={y1 + 0.5} stroke="var(--border-strong)" />
                <path d={`M${x0 - 11},${y1 + 5}l4,-9M${x0 - 6},${y1 + 5}l4,-9`} stroke="var(--fg-3)" />
                <line x1={zx} x2={zx} y1={y1} y2={y1 + 5} stroke="var(--fg-4)" />
                <text x={zx} y={y1 + 17} textAnchor="middle" className="num fill-fg-3 text-[11px]">
                  0
                </text>
                <text x={zx} y={y1 + 30} textAnchor="middle" className="fill-fg-4 text-[10px]">
                  vehicle
                </text>
              </g>
            )}
          </g>

          {/* bands and curves */}
          <g clipPath={`url(#${uid}-clip)`} pointerEvents="none">
            {showBand &&
              fits.map((f, i) => (
                <path key={i} d={bandPath(f)} fill={cs[i].color} fillOpacity={0.13 * dim(i)} className="anim-fade" style={{ transition: 'fill-opacity 160ms' }} />
              ))}
            {fits.map((f, i) => (
              <g key={i} opacity={dim(i)} style={{ transition: 'opacity 160ms' }}>
                <path d={curve(f)} fill="none" stroke="var(--surface)" strokeWidth={4.5} strokeOpacity={0.85} />
                <path d={curve(f)} fill="none" stroke={cs[i].color} strokeWidth={focus === i ? 2.4 : 1.9} />
              </g>
            ))}
          </g>

          {/* replicate points / means ± SD */}
          <g pointerEvents="none" className="anim-fade">
            {levels.map((ls, i) => {
              const c = cs[i].color
              const j = (i - (cs.length - 1) / 2) * 3.2 // dodge compounds sharing a concentration
              return (
                <g key={i} opacity={dim(i)} style={{ transition: 'opacity 160ms' }}>
                  {ls.map((l) => {
                    const x = px(l.conc) + (l.conc > 0 ? j : j * 2.6)
                    if (points === 'replicates')
                      return l.values.map((v, k) => <circle key={`${l.conc}-${k}`} cx={x + (k - (l.values.length - 1) / 2) * 2.4} cy={sy(v)} r={2.6} fill={c} fillOpacity={0.6} stroke="var(--surface)" strokeWidth={0.8} />)
                    return (
                      <g key={l.conc}>
                        {l.sd > 0 && (
                          <>
                            <line x1={x} x2={x} y1={sy(l.mean - l.sd)} y2={sy(l.mean + l.sd)} stroke={c} strokeWidth={1.2} />
                            <line x1={x - 3} x2={x + 3} y1={sy(l.mean - l.sd)} y2={sy(l.mean - l.sd)} stroke={c} strokeWidth={1.2} />
                            <line x1={x - 3} x2={x + 3} y1={sy(l.mean + l.sd)} y2={sy(l.mean + l.sd)} stroke={c} strokeWidth={1.2} />
                          </>
                        )}
                        <circle cx={x} cy={sy(l.mean)} r={3.6} fill="var(--surface)" stroke={c} strokeWidth={1.6} />
                      </g>
                    )
                  })}
                </g>
              )
            })}
          </g>

          {/* EC50 markers, crosshairs and CIs */}
          <g pointerEvents="none">
            {fits.map((f, i) => {
              const c = cs[i].color
              const ex = sx(f.logEC50)
              const ey = sy(f.predict(f.ec50))
              if (ex < x0 - 1 || ex > x1 + 1) return null
              const on = focus === i
              const lo = Math.max(x0, sx(Math.log10(f.ci.ec50[0])))
              const hi = Math.min(x1, sx(Math.log10(f.ci.ec50[1])))
              return (
                <g key={i} opacity={dim(i)} style={{ transition: 'opacity 160ms' }}>
                  <path d={`M${chipX[i]},${RAIL - 8}L${chipX[i]},${RAIL - 2}L${ex},${top - 2}L${ex},${ey - 6}`} fill="none" stroke={c} strokeOpacity={0.55} strokeDasharray="2 3" />
                  <line x1={ex} x2={ex} y1={ey + 6} y2={y1} stroke={c} strokeOpacity={on ? 0.8 : 0.4} strokeDasharray="2 3" />
                  {on && <line x1={PAD_L} x2={ex - 6} y1={ey} y2={ey} stroke={c} strokeOpacity={0.8} strokeDasharray="2 3" />}
                  <line x1={lo} x2={hi} y1={ey} y2={ey} stroke={c} strokeWidth={5} strokeOpacity={0.28} strokeLinecap="round" />
                  <line x1={lo} x2={lo} y1={ey - 4} y2={ey + 4} stroke={c} strokeWidth={1.2} />
                  <line x1={hi} x2={hi} y1={ey - 4} y2={ey + 4} stroke={c} strokeWidth={1.2} />
                  <path d={`M${ex},${ey - 5}L${ex + 5},${ey}L${ex},${ey + 5}L${ex - 5},${ey}Z`} fill={c} stroke="var(--surface)" strokeWidth={1.5} />
                  <circle cx={ex} cy={y1} r={2} fill={c} />
                </g>
              )
            })}
            {fits.map((_, i) => (
              <g key={`c${i}`} opacity={dim(i)}>
                <SvgChip x={chipX[i]} y={RAIL - 18} text={chips[i]} color={cs[i].color} strong={focus === i} />
              </g>
            ))}
          </g>

          {/* scrub */}
          {scrub != null && (
            <g pointerEvents="none">
              <line x1={sx(scrub)} x2={sx(scrub)} y1={top} y2={y1} stroke="var(--fg-3)" strokeDasharray="2 3" />
              {fits.map((f, i) =>
                focus == null || focus === i ? <circle key={i} cx={sx(scrub)} cy={sy(f.predict(10 ** scrub))} r={4} fill={cs[i].color} stroke="var(--surface)" strokeWidth={1.75} /> : null,
              )}
            </g>
          )}
        </svg>
      )}

      {W > 0 && scrub != null && (
        <SciTip
          x={sx(scrub)}
          y={top + 8}
          anchor="top"
          W={W}
          width={238}
          title={fc(10 ** scrub)}
          subtitle={`log₁₀ ${nf.fixed(scrub, 2)}`}
          rows={fits.flatMap((f, i) =>
            focus == null || focus === i
              ? [{ label: cs[i].label, color: cs[i].color, value: fr(f.predict(10 ** scrub)), sub: `± ${fr(f.band(10 ** scrub))}` }]
              : [],
          )}
          foot="4PL fit ± 95% CI (delta method)"
        />
      )}

      {W > 0 && table && (
        <div ref={tableRef} className="absolute left-0 text-[11.5px]" style={{ top: height - tableH + 6, marginLeft: PAD_L - 40, width: Math.min(W - (PAD_L - 40), 760) }}>
          <div className="num grid items-baseline border-b border-border pb-1 text-[10.5px] font-medium text-fg-3" style={{ gridTemplateColumns: COLS }}>
            <span>Compound</span>
            <span className="text-right">
              {potSub} [95% CI]
            </span>
            <span className="text-right">Hill</span>
            <span className="text-right">Top</span>
            <span className="text-right">Bottom</span>
            <span className="text-right">
              <Sym>R</Sym>²
            </span>
          </div>
          {cs.map((c, i) => {
            const f = fits[i]
            return (
              <div
                key={c.id}
                className={cn('num grid items-baseline rounded-md transition-opacity', focus != null && focus !== i && 'opacity-45', focus === i && 'bg-surface-2')}
                style={{ gridTemplateColumns: COLS, height: ROW_H, alignContent: 'center' }}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setFocus(i)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setFocus(null)}
                onClick={() => setFocus((x) => (x === i ? null : i))}
              >
                <span className="flex min-w-0 items-center gap-1.5 pl-1 font-medium text-fg">
                  <svg width={12} height={8} aria-hidden className="shrink-0">
                    <line x1={0} x2={12} y1={4} y2={4} stroke={c.color} strokeWidth={2} />
                    <path d="M6,1L9,4L6,7L3,4Z" fill={c.color} />
                  </svg>
                  <span className="truncate">{c.label}</span>
                </span>
                <span className="text-right text-fg">
                  <span className="font-semibold">{fc(f.ec50)}</span>{' '}
                  <span className="text-fg-3">
                    [{ciText(fc(f.ci.ec50[0]), fc(f.ci.ec50[1]))}]
                  </span>
                </span>
                <span className="text-right text-fg-2">{nf.fixed(f.hill, 2)}</span>
                <span className="text-right text-fg-2">{fr(f.top)}</span>
                <span className="text-right text-fg-2">{fr(f.bottom)}</span>
                <span className="pr-1 text-right text-fg-2">{nf.fixed(f.r2, 3)}</span>
              </div>
            )
          })}
        </div>
      )}
      {W > 0 && table && <ExportMirror target={tableRef} />}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'compound', label: 'Compound' },
          { key: 'conc', label: `Concentration (${concUnit})`, format: (v) => nf.str(v as number) },
          { key: 'n', label: 'n' },
          { key: 'mean', label: 'Mean response', format: (v) => fr(v as number) },
          { key: 'sd', label: 'SD', format: (v) => fr(v as number) },
          { key: 'fitted', label: '4PL fit', format: (v) => fr(v as number) },
        ]}
        rows={rows}
      />
    </figure>
  )
}

/** "2.1–4.6 nM" when both ends share a unit, else "820 nM–1.4 µM". */
function ciText(a: string, b: string) {
  const ua = a.split(' ')[1]
  const ub = b.split(' ')[1]
  return ua === ub ? `${a.split(' ')[0]}–${b}` : `${a}–${b}`
}

const COLS = 'minmax(0,1.5fr) minmax(0,1.9fr) minmax(0,0.6fr) minmax(0,0.7fr) minmax(0,0.75fr) minmax(0,0.6fr)'

export interface DoseResponseProps {
  /** One to four compounds; extra ones are ignored. */
  compounds: DoseCompound[]
  /** Whole figure, including the parameter table. */
  height?: number
  /** Concentration unit; molar units step their prefix in labels (1,200 nM → 1.2 µM). */
  concUnit?: string
  responseLabel?: string
  /** Name of the potency (default IC50 when every curve falls, else EC50). */
  potency?: 'EC50' | 'IC50'
  /** `mean`: mean ± SD per concentration. `replicates`: every replicate. */
  points?: 'mean' | 'replicates'
  /** 95% confidence band of the fitted curve (default on). */
  showBand?: boolean
  /** Parameter table under the plot (default on). */
  table?: boolean
  formatResponse?: (v: number) => string
  locale?: string
  ariaLabel?: string
  className?: string
}
