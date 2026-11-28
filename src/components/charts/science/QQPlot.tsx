import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, KeyMark, pValue, SCI_COLORS, SciTip, sciFormat, SvgChip, Sym, usePlotPointer } from './parts'
import { betaInv, lilliefors, ppoints, shapiroWilk, type Lilliefors, type ShapiroWilk } from './science-b-util'
import { linspace, logTicks, niceDomain, normCdf, normInv, quantile, scaleLinear, summarize, ticks as niceTicks } from './util'

// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export { shapiroWilk, lilliefors, type ShapiroWilk, type Lilliefors }

export interface QQGroup {
  id: string
  label: string
  values: number[]
  color?: string
}

export interface QQPlotProps {
  /** One to four samples, overlaid. Extra groups are ignored. */
  groups: QQGroup[]
  /** `qq`: sample against normal quantiles. `ecdf`: empirical CDF against the fitted normal CDF, with the KS distance. */
  mode?: 'qq' | 'ecdf'
  /** `log` tests and draws ln(value) (values ≤ 0 are dropped); the axis keeps the original units. */
  transform?: 'none' | 'log'
  height?: number
  /** Sample axis title, e.g. "Reaction time (ms)". */
  valueLabel?: string
  /** Formats a sample value in its original units. */
  format?: (v: number) => string
  /** Pointwise 95% envelope from the order statistics (default on). */
  envelope?: boolean
  /** Envelope coverage (default 0.95). */
  level?: number
  /** Stats panel with W, D and p per group (default on). */
  showStats?: boolean
  /** Labels the tails that leave the envelope (default on). */
  annotate?: boolean
  locale?: string
  ariaLabel?: string
  className?: string
}

export interface QQFit {
  n: number
  /** Ascending sample on the analysis scale (ln when `transform` is `log`). */
  sorted: number[]
  /** Plotting positions, R `ppoints`. */
  pp: number[]
  /** Theoretical normal quantiles of the plotting positions. */
  z: number[]
  /** Robust reference line through the first and third quartiles (R `qqline`). */
  slope: number
  intercept: number
  /** Pointwise envelope on the analysis scale, per rank. */
  lo: number[]
  hi: number[]
  sw: ShapiroWilk
  ks: Lilliefors
  skew: number
  kurtosis: number
  /** Ranks (0-based) above the envelope in the upper half / below it in the lower half, and vice versa. */
  upperOut: number[]
  lowerOut: number[]
  note: string
}

const Z25 = normInv(0.25)
const Z75 = normInv(0.75)

/**
 * Normal Q–Q maths for one sample: plotting positions, the quartile reference line, a pointwise
 * envelope from the order statistics (U₍ᵢ₎ ~ Beta(i, n − i + 1) mapped through the reference line),
 * Shapiro–Wilk (Royston AS R94) and Lilliefors tests, and a plain-language departure note.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function qqFit(values: number[], level = 0.95): QQFit {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = sorted.length
  const pp = ppoints(n)
  const z = pp.map(normInv)
  const q1 = quantile(sorted, 0.25)
  const q3 = quantile(sorted, 0.75)
  const slope = (q3 - q1) / (Z75 - Z25) || 1e-9
  const intercept = q1 - slope * Z25
  const a = (1 - level) / 2
  // exact at every rank up to 400, else on 160 ranks interpolated
  const grid = n <= 400 ? sorted.map((_, i) => i) : Array.from({ length: 160 }, (_, k) => Math.round((k * (n - 1)) / 159))
  const glo = grid.map((i) => intercept + slope * normInv(Math.max(1e-12, betaInv(a, i + 1, n - i))))
  const ghi = grid.map((i) => intercept + slope * normInv(Math.min(1 - 1e-12, betaInv(1 - a, i + 1, n - i))))
  const lo = new Array<number>(n)
  const hi = new Array<number>(n)
  for (let k = 0; k < grid.length; k++) {
    lo[grid[k]] = glo[k]
    hi[grid[k]] = ghi[k]
    if (k > 0)
      for (let i = grid[k - 1] + 1; i < grid[k]; i++) {
        const t = (i - grid[k - 1]) / (grid[k] - grid[k - 1])
        lo[i] = glo[k - 1] + t * (glo[k] - glo[k - 1])
        hi[i] = ghi[k - 1] + t * (ghi[k] - ghi[k - 1])
      }
  }
  const s = summarize(sorted)
  const sw = shapiroWilk(sorted)
  const ks = lilliefors(sorted)
  const upperOut: number[] = []
  const lowerOut: number[] = []
  for (let i = 0; i < n; i++) {
    if (i >= n / 2 && (sorted[i] > hi[i] || sorted[i] < lo[i])) upperOut.push(i)
    if (i < n / 2 && (sorted[i] < lo[i] || sorted[i] > hi[i])) lowerOut.push(i)
  }
  return { n, sorted, pp, z, slope, intercept, lo, hi, sw, ks, skew: s.skew, kurtosis: s.kurtosis, upperOut, lowerOut, note: departureNote(sw.p, s.skew, s.kurtosis) }
}

function departureNote(p: number, skew: number, kurt: number) {
  if (!(p < 0.05)) return 'Consistent with normal'
  const parts: string[] = []
  if (skew > 0.5) parts.push('right-skewed')
  else if (skew < -0.5) parts.push('left-skewed')
  if (kurt > 1) parts.push('heavy tails')
  else if (kurt < -0.8) parts.push('light tails')
  if (!parts.length) return 'Departs from normal'
  const t = parts.join(', ')
  return t[0].toUpperCase() + t.slice(1)
}

/** One row per observation: rank, value, theoretical quantile, reference-line value and envelope (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function qqPlotToRows(groups: QQGroup[], opts: { transform?: 'none' | 'log'; level?: number } = {}) {
  const log = opts.transform === 'log'
  const back = (v: number) => (log ? Math.exp(v) : v)
  return groups.slice(0, 4).flatMap((g) => {
    const f = qqFit(prep(g.values, log), opts.level)
    return f.sorted.map((v, i) => ({
      group: g.label,
      rank: i + 1,
      value: back(v),
      theoretical: f.z[i],
      percentile: f.pp[i] * 100,
      expected: back(f.intercept + f.slope * f.z[i]),
      envelopeLo: back(f.lo[i]),
      envelopeHi: back(f.hi[i]),
    }))
  })
}

const prep = (v: number[], log: boolean) => (log ? v.filter((x) => x > 0).map(Math.log) : v.filter(Number.isFinite))

const PAD_L = 64
const PAD_R = 14
const AXIS_H = 46
const TOP = 26
const MAX_DRAW = 2400

/**
 * Normal Q–Q plot: each sample's order statistics against standard normal quantiles, a robust
 * reference line through the quartiles and a pointwise 95% envelope from the order-statistic
 * (beta) distribution. Points that leave the envelope are emphasised and the tails labelled; a
 * panel gives Shapiro–Wilk W (Royston) and the Lilliefors D with p-values. `mode="ecdf"` switches
 * to the empirical CDF against the fitted normal CDF with the KS distance D marked where it occurs.
 * Data: up to four `groups` of `{ id, label, values }`, overlaid on one axis.
 *
 * Pointer, touch and keyboard: hover or tap a point (Q–Q) or scrub the axis (ECDF); focus the chart
 * and use ←/→ to step through the ranks of a group, ↑/↓ to change group, Esc to clear. Hovering a
 * row of the stats panel brings that group forward. Scale: exact envelope to 400 points a group,
 * interpolated beyond; more than 2,400 points in total are thinned for drawing (tests use all).
 */
export function QQPlot({
  groups: groupsProp,
  mode = 'qq',
  transform = 'none',
  height = 420,
  valueLabel,
  format: formatProp,
  envelope = true,
  level = 0.95,
  showStats = true,
  annotate = true,
  locale,
  ariaLabel,
  className,
}: QQPlotProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const statsRef = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const nf = sciFormat(locale)
  const log = transform === 'log'
  const back = (v: number) => (log ? Math.exp(v) : v)
  const format = formatProp ?? ((v: number) => nf.fixed(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2))
  const [hover, setHover] = useState<{ g: number; i: number } | null>(null)
  const [scrub, setScrub] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(null)

  const gs = useMemo(
    () => groupsProp.slice(0, 4).map((g, i) => ({ ...g, color: g.color ?? SCI_COLORS[i % SCI_COLORS.length] })),
    [groupsProp],
  )
  const fits = useMemo(() => gs.map((g) => qqFit(prep(g.values, log), level)), [gs, log, level])
  const total = fits.reduce((s, f) => s + f.n, 0)
  const stride = total > MAX_DRAW ? Math.ceil(total / MAX_DRAW) : 1
  const drawn = useMemo(
    () =>
      fits.map((f) => {
        if (stride === 1) return f.sorted.map((_, i) => i)
        const out: number[] = []
        for (let i = 0; i < f.n; i++) if (i < 12 || i >= f.n - 12 || i % stride === 0) out.push(i)
        return out
      }),
    [fits, stride],
  )

  const lead = focus ?? hover?.g ?? 0

  /* ---------------- geometry ---------------- */
  const x0 = PAD_L
  const x1 = Math.max(x0 + 80, W - PAD_R)
  const y1 = height - AXIS_H
  const top = TOP

  const allV = fits.flatMap((f) => (f.n ? [f.sorted[0], f.sorted[f.n - 1]] : []))
  const vMin = Math.min(...allV)
  const vMax = Math.max(...allV)
  const vPad = (vMax - vMin || 1) * 0.05
  const vDomain: [number, number] = log ? [vMin - vPad, vMax + vPad] : niceDomain(vMin - vPad, vMax + vPad, 5)
  const vTicks = log
    ? (() => {
        const a = Math.exp(vDomain[0])
        const b = Math.exp(vDomain[1])
        // decades span: 1-2-5 log ticks; within a decade: round linear values
        const lt = b / a > 12 ? logTicks(a, b) : niceTicks(a, b, 6)
        return lt.filter((t) => t > 0).map(Math.log)
      })()
    : null
  const vFmt = (t: number) => (log ? nf.str(+Math.exp(t).toPrecision(3)) : nf.str(t))

  const zMax = Math.max(2.5, Math.ceil(Math.max(...fits.map((f) => (f.n ? Math.abs(f.z[0]) : 0))) * 2 + 0.3) / 2)
  const isQQ = mode === 'qq'
  const sx = isQQ ? scaleLinear([-zMax, zMax], [x0, x1]) : scaleLinear(vDomain, [x0, x1])
  const sy = isQQ ? scaleLinear(vDomain, [y1, top]) : scaleLinear([0, 1], [y1, top])
  const xTicks = isQQ ? niceTicks(-zMax, zMax, 6) : (vTicks ?? niceTicks(vDomain[0], vDomain[1], Math.max(4, Math.floor((x1 - x0) / 80))))
  const yTicks = isQQ ? (vTicks ?? niceTicks(vDomain[0], vDomain[1], 5)) : [0, 0.25, 0.5, 0.75, 1]

  const dim = (g: number) => (focus != null && focus !== g ? 0.28 : 1)

  /* ---------------- pointer ---------------- */
  const pointer = usePlotPointer(
    (mx, my) => {
      if (isQQ) {
        let best: { g: number; i: number } | null = null
        let bd = 24 * 24
        fits.forEach((f, g) => {
          if (focus != null && focus !== g) return
          for (const i of drawn[g]) {
            const d = (sx(f.z[i]) - mx) ** 2 + (sy(f.sorted[i]) - my) ** 2
            if (d < bd) {
              bd = d
              best = { g, i }
            }
          }
        })
        setHover(best)
      } else {
        if (mx < x0 - 6 || mx > x1 + 6) return setScrub(null)
        setScrub(sx.invert(Math.min(x1, Math.max(x0, mx))))
      }
    },
    () => {
      setHover(null)
      setScrub(null)
    },
  )

  const onKey = (e: KeyboardEvent) => {
    const g = hover?.g ?? focus ?? 0
    const f = fits[g]
    if (e.key === 'Escape') {
      if (hover || scrub != null || focus != null) {
        setHover(null)
        setScrub(null)
        setFocus(null)
        e.preventDefault()
      }
      return
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (gs.length < 2) return
      e.preventDefault()
      const ng = (g + (e.key === 'ArrowUp' ? -1 : 1) + gs.length) % gs.length
      setFocus(ng)
      if (isQQ && hover) {
        const pp = fits[g].pp[hover.i]
        const nfit = fits[ng]
        setHover({ g: ng, i: Math.min(nfit.n - 1, Math.max(0, Math.round(pp * nfit.n - 0.5))) })
      }
      return
    }
    const next = ['ArrowRight'].includes(e.key) ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'Home' ? -1e9 : e.key === 'End' ? 1e9 : 0
    if (!next || !f?.n) return
    e.preventDefault()
    if (isQQ) {
      const cur = hover && hover.g === g ? hover.i : null
      const i = cur == null ? (next > 0 ? 0 : f.n - 1) : Math.min(f.n - 1, Math.max(0, cur + Math.sign(next) * (Math.abs(next) > 1 ? f.n : 1)))
      setHover({ g, i })
    } else {
      const k = scrub == null ? -1 : f.sorted.findIndex((v) => v >= scrub - 1e-12)
      const cur = k < 0 ? null : k
      const i = cur == null ? (next > 0 ? 0 : f.n - 1) : Math.min(f.n - 1, Math.max(0, cur + Math.sign(next) * (Math.abs(next) > 1 ? f.n : 1)))
      setScrub(f.sorted[i])
    }
  }

  /* ---------------- drawing helpers ---------------- */
  const envPath = (f: QQFit) => {
    if (!f.n) return ''
    const step = Math.max(1, Math.floor(f.n / 160))
    const idx: number[] = []
    for (let i = 0; i < f.n; i += step) idx.push(i)
    if (idx[idx.length - 1] !== f.n - 1) idx.push(f.n - 1)
    const up = idx.map((i) => `${sx(f.z[i]).toFixed(1)},${sy(f.hi[i]).toFixed(1)}`)
    const dn = idx.map((i) => `${sx(f.z[i]).toFixed(1)},${sy(f.lo[i]).toFixed(1)}`).reverse()
    return { band: `M${up.join('L')}L${dn.join('L')}Z`, hi: `M${up.join('L')}`, lo: `M${dn.join('L')}` }
  }
  const ecdfPath = (f: QQFit) => {
    let d = `M${x0},${sy(0).toFixed(1)}`
    for (let i = 0; i < f.n; i++) {
      const x = sx(f.sorted[i]).toFixed(1)
      d += `H${x}V${sy((i + 1) / f.n).toFixed(1)}`
    }
    return d + `H${x1}`
  }
  const cdfPath = (f: QQFit) =>
    'M' +
    linspace(vDomain[0], vDomain[1], 140)
      .map((v) => `${sx(v).toFixed(1)},${sy(normCdf((v - f.ks.mean) / f.ks.sd)).toFixed(1)}`)
      .join('L')

  const ecdfAt = (f: QQFit, v: number) => {
    let lo = 0
    let hi = f.n
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (f.sorted[m] <= v) lo = m + 1
      else hi = m
    }
    return lo / f.n
  }

  const hf = hover ? fits[hover.g] : null
  const hv = hover && hf ? hf.sorted[hover.i] : 0
  const hState = hover && hf ? (hv > hf.hi[hover.i] ? 'above' : hv < hf.lo[hover.i] ? 'below' : 'inside') : 'inside'

  const lf = fits[lead]
  const label =
    ariaLabel ??
    (isQQ ? 'Normal Q–Q plot' : 'Empirical CDF against fitted normal') +
      (log ? ' (log scale)' : '') +
      ' of ' +
      gs.map((g, i) => `${g.label}: Shapiro–Wilk W = ${nf.fixed(fits[i].sw.w, 3)}, p ${pValue(fits[i].sw.p, nf, locale)}`).join('; ')

  /* tail annotations for the lead group (Q–Q only) */
  const tails =
    isQQ && annotate && lf?.n && (gs.length === 1 || focus != null)
      ? ([
          lf.upperOut.length ? { i: lf.upperOut[lf.upperOut.length - 1], k: lf.upperOut.length, side: 'upper' as const } : null,
          lf.lowerOut.length ? { i: lf.lowerOut[0], k: lf.lowerOut.length, side: 'lower' as const } : null,
        ].filter(Boolean) as { i: number; k: number; side: 'upper' | 'lower' }[])
      : []

  /* stats panel goes in whichever corner covers the fewest marks */
  const corner = (() => {
    const pw = Math.min(x1 - x0 - 20, isQQ ? 340 : 230)
    const ph = 46 + 22 * gs.length
    const cands: { left: boolean; top: boolean | 'mid' }[] = isQQ
      ? [
          { left: true, top: true },
          { left: false, top: false },
          { left: false, top: 'mid' },
          { left: false, top: true },
          { left: true, top: false },
        ]
      : [
          { left: false, top: 'mid' },
          { left: false, top: false },
          { left: true, top: true },
        ]
    let best = cands[0]
    let bn = Infinity
    for (const c of cands) {
      const rx0 = c.left ? x0 + 10 : x1 - 10 - pw
      const ry0 = c.top === 'mid' ? (top + y1) / 2 - ph / 2 : c.top ? top + 10 : y1 - 10 - ph
      let k = 0
      fits.forEach((f) => {
        for (let i = 0; i < f.n; i += Math.max(1, Math.floor(f.n / 200))) {
          const X = isQQ ? sx(f.z[i]) : sx(f.sorted[i])
          const Y = isQQ ? sy(f.sorted[i]) : sy((i + 1) / f.n)
          if (X >= rx0 - 6 && X <= rx0 + pw + 6 && Y >= ry0 - 6 && Y <= ry0 + ph + 6) k++
        }
      })
      if (k < bn) {
        bn = k
        best = c
      }
    }
    return best
  })()
  const tableRows = useMemo(() => qqPlotToRows(gs, { transform, level }).slice(0, 2000), [gs, transform, level])
  const pctTicks = [0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99].filter((p) => Math.abs(normInv(p)) <= zMax)

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => {
        setHover(null)
        setScrub(null)
      }}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block overflow-visible">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0} y={top} width={x1 - x0} height={y1 - top} />
            </clipPath>
          </defs>

          <AxisY ticks={yTicks} scale={sy} x={x0} y0={top} y1={y1} grid={[x0, x1]} format={isQQ ? vFmt : (v) => nf.pct(v, 0)} />
          <text x={8} y={(top + y1) / 2} transform={`rotate(-90 8 ${(top + y1) / 2})`} textAnchor="middle" dominantBaseline="hanging" className="fill-fg-3 text-[11px] font-medium">
            {isQQ ? (valueLabel ?? 'Sample') : 'Cumulative proportion'}
          </text>
          <AxisX
            ticks={xTicks}
            scale={sx}
            y={y1}
            x0={x0}
            x1={x1}
            grid={[top, y1]}
            format={isQQ ? nf.str : vFmt}
            title={isQQ ? 'Theoretical normal quantile (z)' : valueLabel}
          />
          {/* percentile rail on the top edge (Q–Q) */}
          {isQQ && (
            <g pointerEvents="none">
              {pctTicks.map((p) => (
                <g key={p} transform={`translate(${sx(normInv(p))},${top})`}>
                  <line y1={-3} y2={0} stroke="var(--fg-4)" />
                  <text y={-7} textAnchor="middle" className="num fill-fg-4 text-[10px]">
                    {nf.pct(p, 0)}
                  </text>
                </g>
              ))}
            </g>
          )}

          <g clipPath={`url(#${uid}-clip)`} className="anim-fade">
            {isQQ &&
              fits.map((f, g) => {
                if (!f.n) return null
                const c = gs[g].color
                const env = envelope ? envPath(f) : null
                return (
                  <g key={g} opacity={dim(g)} style={{ transition: 'opacity 160ms' }} pointerEvents="none">
                    {env && (
                      <g className="anim-fade">
                        <path d={env.band} fill={c} fillOpacity={lead === g ? 0.12 : 0.07} />
                        <path d={env.hi} fill="none" stroke={c} strokeOpacity={0.45} strokeDasharray="3 3" />
                        <path d={env.lo} fill="none" stroke={c} strokeOpacity={0.45} strokeDasharray="3 3" />
                      </g>
                    )}
                    <line x1={sx(-zMax)} x2={sx(zMax)} y1={sy(f.intercept - f.slope * zMax)} y2={sy(f.intercept + f.slope * zMax)} stroke="var(--surface)" strokeWidth={4} strokeOpacity={0.8} />
                    <line x1={sx(-zMax)} x2={sx(zMax)} y1={sy(f.intercept - f.slope * zMax)} y2={sy(f.intercept + f.slope * zMax)} stroke={c} strokeWidth={1.5} />
                  </g>
                )
              })}

            {isQQ &&
              fits.map((f, g) => {
                const c = gs[g].color
                return (
                  <g key={g} opacity={dim(g)} style={{ transition: 'opacity 160ms' }} pointerEvents="none">
                    {drawn[g].map((i) => {
                      const v = f.sorted[i]
                      const out = v > f.hi[i] || v < f.lo[i]
                      return <circle key={i} cx={sx(f.z[i])} cy={sy(v)} r={out ? 3.4 : 2.9} fill={c} fillOpacity={out ? 0.95 : 0.55} stroke="var(--surface)" strokeWidth={out ? 1.1 : 0.8} />
                    })}
                  </g>
                )
              })}

            {!isQQ &&
              fits.map((f, g) => {
                if (!f.n) return null
                const c = gs[g].color
                const xs = sx(f.ks.at)
                return (
                  <g key={g} opacity={dim(g)} style={{ transition: 'opacity 160ms' }} pointerEvents="none">
                    <path d={cdfPath(f)} fill="none" stroke={c} strokeWidth={1.4} strokeDasharray="5 4" strokeOpacity={0.85} />
                    <path d={ecdfPath(f)} fill="none" stroke="var(--surface)" strokeWidth={4} strokeOpacity={0.7} />
                    <path d={ecdfPath(f)} fill="none" stroke={c} strokeWidth={1.6} />
                    <line x1={xs} x2={xs} y1={sy(f.ks.ecdf)} y2={sy(f.ks.fitted)} stroke="var(--fg)" strokeWidth={lead === g ? 2.25 : 1.5} />
                    {[f.ks.ecdf, f.ks.fitted].map((p, k) => (
                      <line key={k} x1={xs - 4} x2={xs + 4} y1={sy(p)} y2={sy(p)} stroke="var(--fg)" strokeWidth={1.5} />
                    ))}
                  </g>
                )
              })}

            {/* hover guides */}
            {isQQ && hover && hf && (
              <g pointerEvents="none">
                <line x1={sx(hf.z[hover.i])} x2={sx(hf.z[hover.i])} y1={sy(hv)} y2={y1} stroke="var(--fg-4)" strokeDasharray="1 3" />
                <line x1={x0} x2={sx(hf.z[hover.i])} y1={sy(hv)} y2={sy(hv)} stroke="var(--fg-4)" strokeDasharray="1 3" />
                <line
                  x1={sx(hf.z[hover.i])}
                  x2={sx(hf.z[hover.i])}
                  y1={sy(hv)}
                  y2={sy(hf.intercept + hf.slope * hf.z[hover.i])}
                  stroke={hState === 'inside' ? 'var(--fg-3)' : 'var(--red)'}
                  strokeWidth={1.5}
                  strokeDasharray="2 2"
                />
                <circle cx={sx(hf.z[hover.i])} cy={sy(hf.intercept + hf.slope * hf.z[hover.i])} r={2.5} fill="var(--fg)" />
                <circle cx={sx(hf.z[hover.i])} cy={sy(hv)} r={5} fill={gs[hover.g].color} stroke="var(--surface)" strokeWidth={2} />
                <circle cx={sx(hf.z[hover.i])} cy={sy(hv)} r={9} fill="none" stroke={gs[hover.g].color} strokeOpacity={0.5} />
              </g>
            )}
            {!isQQ && scrub != null && (
              <g pointerEvents="none">
                <line x1={sx(scrub)} x2={sx(scrub)} y1={top} y2={y1} stroke="var(--fg-3)" strokeDasharray="2 3" />
                {fits.map((f, g) =>
                  f.n && (focus == null || focus === g) ? (
                    <g key={g}>
                      <circle cx={sx(scrub)} cy={sy(normCdf((scrub - f.ks.mean) / f.ks.sd))} r={3} fill="var(--surface)" stroke={gs[g].color} strokeWidth={1.5} />
                      <circle cx={sx(scrub)} cy={sy(ecdfAt(f, scrub))} r={4} fill={gs[g].color} stroke="var(--surface)" strokeWidth={1.5} />
                    </g>
                  ) : null,
                )}
              </g>
            )}
          </g>

          {/* annotations: KS distance chip (ECDF) and tail notes (Q–Q) */}
          {!isQQ && lf?.n && (
            <SvgChip
              x={Math.min(x1 - 50, Math.max(x0 + 50, sx(lf.ks.at) + (sx(lf.ks.at) > (x0 + x1) / 2 ? -54 : 54)))}
              y={sy((lf.ks.ecdf + lf.ks.fitted) / 2)}
              text={`D = ${nf.fixed(lf.ks.d, 3)}`}
              color={gs[lead].color}
              strong
            />
          )}
          {tails.map((t) => {
            const px = sx(lf.z[t.i])
            const py = sy(lf.sorted[t.i])
            const txt = `${t.side === 'upper' ? 'Upper' : 'Lower'} tail ${lf.sorted[t.i] > lf.hi[t.i] ? 'above' : 'below'} envelope · ${t.k} pt${t.k > 1 ? 's' : ''}`
            const w = txt.length * 5.9 + 12
            const cx = t.side === 'upper' ? Math.max(x0 + w / 2 + 4, px - w / 2 - 14) : Math.min(x1 - w / 2 - 4, px + w / 2 + 14)
            const cy = Math.min(y1 - 14, Math.max(top + 12, py + (t.side === 'upper' ? 2 : -2)))
            return (
              <g key={t.side} pointerEvents="none" className="anim-fade">
                <line x1={t.side === 'upper' ? cx + w / 2 : cx - w / 2} x2={px + (t.side === 'upper' ? -6 : 6)} y1={cy} y2={py} stroke="var(--fg-3)" strokeWidth={1} />
                <SvgChip x={cx} y={cy} text={txt} color="var(--fg-2)" />
              </g>
            )
          })}
        </svg>
      )}

      {W > 0 && showStats && (
        <div
          ref={statsRef}
          className="absolute rounded-lg border border-border bg-surface/90 px-2.5 py-2 text-[11.5px] leading-[17px] shadow-btn backdrop-blur-sm"
          style={{ ...(corner.left ? { left: x0 + 10 } : { right: W - x1 + 10 }), ...(corner.top === 'mid' ? { top: (top + y1) / 2 - (46 + 22 * gs.length) / 2 } : corner.top ? { top: top + 10 } : { bottom: height - y1 + 10 }), maxWidth: Math.max(200, x1 - x0 - 20) }}
        >
          <div className="num grid items-baseline gap-x-2.5 gap-y-1" style={{ gridTemplateColumns: isQQ ? 'auto auto auto auto' : 'auto auto auto' }}>
            <span className="text-[10.5px] text-fg-3">{isQQ ? 'Shapiro–Wilk' : 'Lilliefors'}</span>
            <span className="text-right text-[10.5px] text-fg-3">
              <Sym>{isQQ ? 'W' : 'D'}</Sym>
            </span>
            <span className="text-[10.5px] text-fg-3">
              <Sym>p</Sym>
            </span>
            {isQQ && <span />}
            {gs.map((g, i) => {
              const f = fits[i]
              const off = focus != null && focus !== i
              const row = cn('transition-opacity', off && 'opacity-40')
              const hov = {
                onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && setFocus(i),
                onPointerLeave: (e: PointerEvent) => e.pointerType === 'mouse' && setFocus(null),
                onClick: () => setFocus((c) => (c === i ? null : i)),
              }
              return [
                <span key={`l${i}`} {...hov} className={cn(row, 'flex min-w-0 cursor-default items-center gap-1.5 font-medium text-fg')}>
                  <KeyMark color={g.color} kind="dot" />
                  <span className="truncate">{g.label}</span>
                </span>,
                <span key={`w${i}`} {...hov} className={cn(row, 'text-right text-fg-2')}>
                  {nf.fixed(isQQ ? f.sw.w : f.ks.d, 3)}
                </span>,
                <span key={`p${i}`} {...hov} className={cn(row, 'text-fg-2', (isQQ ? f.sw.p : f.ks.p) < 0.05 && 'font-semibold text-fg')}>
                  {pValue(isQQ ? f.sw.p : f.ks.p, nf, locale)}
                </span>,
                isQQ && (
                  <span key={`n${i}`} {...hov} className={cn(row, 'text-[10.5px]', f.sw.p < 0.05 ? 'text-fg-2' : 'text-fg-3')}>
                    {f.note}
                  </span>
                ),
              ]
            })}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 border-t border-border pt-1 text-[10.5px] text-fg-3">
            {isQQ ? (
              <>
                <span className="flex items-center gap-1.5">
                  <KeyMark color="var(--fg-2)" kind="line" /> Line through Q1–Q3
                </span>
                {envelope && (
                  <span className="flex items-center gap-1.5">
                    <KeyMark color="var(--fg-2)" kind="band" /> Pointwise {nf.pct(level, 0)} envelope
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5">
                  <KeyMark color="var(--fg-2)" kind="line" /> ECDF
                </span>
                <span className="flex items-center gap-1.5">
                  <KeyMark color="var(--fg-2)" kind="dash" /> Fitted normal
                </span>
              </>
            )}
            {(log || stride > 1) && (
              <span>
                {log ? 'Tests on ln values' : ''}
                {log && stride > 1 ? ' · ' : ''}
                {stride > 1 ? `1 in ${stride} points drawn` : ''}
              </span>
            )}
          </div>
        </div>
      )}
      {W > 0 && showStats && <ExportMirror target={statsRef} />}

      {W > 0 && isQQ && hover && hf && (
        <SciTip
          x={sx(hf.z[hover.i])}
          y={sy(hv)}
          W={W}
          width={212}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: gs[hover.g].color }} />
              {gs[hover.g].label}
            </span>
          }
          subtitle={`rank ${nf.int(hover.i + 1)} of ${nf.int(hf.n)}`}
          rows={[
            { label: 'Sample value', value: format(back(hv)) },
            { label: 'Theoretical z', value: nf.fixed(hf.z[hover.i], 2) },
            { label: 'Percentile', value: nf.pct(hf.pp[hover.i], 1) },
            { label: 'Expected on line', value: format(back(hf.intercept + hf.slope * hf.z[hover.i])) },
            {
              label: `${nf.pct(level, 0)} envelope`,
              value: <span style={{ color: hState === 'inside' ? undefined : 'var(--red)' }}>{hState === 'inside' ? 'Inside' : hState === 'above' ? 'Above' : 'Below'}</span>,
              sub: `${format(back(hf.lo[hover.i]))}–${format(back(hf.hi[hover.i]))}`,
            },
          ]}
        />
      )}
      {W > 0 && !isQQ && scrub != null && (
        <SciTip
          x={sx(scrub)}
          y={(top + y1) / 2}
          W={W}
          width={252}
          title={format(back(scrub))}
          subtitle="ECDF · normal"
          rows={fits.flatMap((f, g) => {
            if (!f.n || (focus != null && focus !== g)) return []
            const e = ecdfAt(f, scrub)
            const c = normCdf((scrub - f.ks.mean) / f.ks.sd)
            return [{ label: gs[g].label, color: gs[g].color, value: nf.pct(e, 1), sub: `${nf.pct(c, 1)} · ${e - c >= 0 ? '+' : '−'}${nf.fixed(Math.abs(e - c) * 100, 1)}` }]
          })}
          foot={
            <>
              Largest gap <Sym>D</Sym> = {nf.fixed(lf.ks.d, 3)} at {format(back(lf.ks.at))} ({gs[lead].label}); Lilliefors <Sym>p</Sym> {pValue(lf.ks.p, nf, locale)}
            </>
          }
        />
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'group', label: 'Group' },
          { key: 'rank', label: 'Rank' },
          { key: 'value', label: valueLabel ?? 'Value', format: (v) => format(v as number) },
          { key: 'theoretical', label: 'Theoretical z', format: (v) => nf.fixed(v as number, 3) },
          { key: 'expected', label: 'Reference line', format: (v) => format(v as number) },
          { key: 'envelopeLo', label: 'Envelope low', format: (v) => format(v as number) },
          { key: 'envelopeHi', label: 'Envelope high', format: (v) => format(v as number) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
