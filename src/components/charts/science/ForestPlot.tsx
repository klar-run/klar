import { useMemo, useRef, useState } from 'react'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, FocusRect, pValue, SciTip, sciFormat, stepKey, Sym } from './parts'
import { chi2Sf, clamp, logTicks, normCdf, scaleLinear, scaleLog, ticks as niceTicks } from './util'

export interface ForestStudy {
  label: string
  /** Second line, e.g. "2019 · 41/212 vs 58/207". */
  detail?: string
  n?: number
  estimate: number
  /** 95% confidence limits. */
  lo: number
  hi: number
}

export interface ForestPlotProps {
  studies: ForestStudy[]
  /** Effect measure shown in headers, e.g. "RR", "OR", "HR", "MD". */
  measure?: string
  /** Ratio measures pool on the log scale and draw a log axis. */
  log?: boolean
  model?: 'random' | 'fixed'
  /** Labels under the axis either side of the null line. */
  favours?: [string, string]
  /** Axis domain (in effect units). */
  domain?: [number, number]
  format?: (v: number) => string
  /** Height of one study row, px. Ignored when `height` is set. */
  rowHeight?: number
  /** Total height; rows stretch (24–44px) to fill it. */
  height?: number
  /** Hide the n column below this width. */
  compactBelow?: number
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description with the pooled estimate. */
  ariaLabel?: string
  className?: string
}

const Z = 1.959964

/** Inverse-variance pooling with DerSimonian–Laird τ², Cochran's Q and I². */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function metaAnalysis(studies: ForestStudy[], log = true, model: 'random' | 'fixed' = 'random') {
  const tf = (v: number) => (log ? Math.log(v) : v)
  const y = studies.map((s) => tf(s.estimate))
  const se = studies.map((s) => (tf(s.hi) - tf(s.lo)) / (2 * Z))
  const w = se.map((s) => 1 / (s * s))
  const sw = w.reduce((a, b) => a + b, 0)
  const fixed = w.reduce((a, wi, i) => a + wi * y[i], 0) / sw
  const Q = w.reduce((a, wi, i) => a + wi * (y[i] - fixed) ** 2, 0)
  const df = studies.length - 1
  const c = sw - w.reduce((a, wi) => a + wi * wi, 0) / sw
  const tau2 = model === 'random' ? Math.max(0, (Q - df) / (c || 1)) : 0
  const wr = se.map((s) => 1 / (s * s + tau2))
  const swr = wr.reduce((a, b) => a + b, 0)
  const pooled = wr.reduce((a, wi, i) => a + wi * y[i], 0) / swr
  const pse = Math.sqrt(1 / swr)
  const z = pooled / pse
  const inv = (v: number) => (log ? Math.exp(v) : v)
  return {
    weights: wr.map((x) => x / swr),
    se,
    estimate: inv(pooled),
    lo: inv(pooled - Z * pse),
    hi: inv(pooled + Z * pse),
    z,
    p: 2 * (1 - normCdf(Math.abs(z))),
    Q,
    df,
    pQ: chi2Sf(Q, df),
    I2: Q > 0 ? Math.max(0, (Q - df) / Q) : 0,
    tau2,
  }
}

/** One row per study plus the pooled estimate (effect, 95% CI, weight) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function forestPlotToRows(studies: ForestStudy[], { log = true, model = 'random' }: { log?: boolean; model?: 'random' | 'fixed' } = {}) {
  const m = metaAnalysis(studies, log, model)
  return [
    ...studies.map((s, i) => ({ study: s.label, n: s.n ?? null, estimate: s.estimate, lower95: s.lo, upper95: s.hi, weight: m.weights[i] })),
    { study: model === 'random' ? 'Random effects (DerSimonian–Laird)' : 'Fixed effect (inverse variance)', n: studies.reduce((a, s) => a + (s.n ?? 0), 0) || null, estimate: m.estimate, lower95: m.lo, upper95: m.hi, weight: 1 },
  ]
}

/**
 * Meta-analysis forest plot: one row per study with a weight-sized square and CI whisker,
 * a pooled diamond, the line of no effect, a side table (n, estimate [95% CI], weight) and a
 * heterogeneity note. Data: `studies[]` of `{ label, n?, estimate, lo, hi }`.
 *
 * Pointer, touch and keyboard: hover or tap a study row for its readout; Tab reaches the rows and
 * ↑/↓ move between them, Esc clears. Scale: comfortable to ~60 studies (one row each).
 */
export function ForestPlot({
  studies,
  measure = 'RR',
  log = true,
  model = 'random',
  favours = ['Favours treatment', 'Favours control'],
  domain,
  format: formatProp,
  rowHeight: rowProp = 28,
  height: heightProp,
  compactBelow = 560,
  locale,
  ariaLabel,
  className,
}: ForestPlotProps) {
  const [ref, { width: W }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const [ring, setRing] = useState<number | null>(null)
  const footRef = useRef<HTMLDivElement>(null)
  const nf = sciFormat(locale)
  const format = formatProp ?? ((v: number) => nf.fixed(v, 2))
  const fP = (p: number) => pValue(p, nf, locale)
  const meta = useMemo(() => metaAnalysis(studies, log, model), [studies, log, model])
  const nullV = log ? 1 : 0

  const showN = W >= compactBelow && studies.some((s) => s.n != null)
  const labelW = clamp(W * 0.25, 120, 210)
  const nW = showN ? 48 : 0
  const estW = 124
  const wW = 50
  const px0 = labelW + nW + 14
  const px1 = Math.max(px0 + 60, W - estW - wW - 14)

  const [d0, d1] = useMemo(() => {
    if (domain) return domain
    const lo = Math.min(...studies.map((s) => s.lo), meta.lo)
    const hi = Math.max(...studies.map((s) => s.hi), meta.hi)
    if (log) {
      const c = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 4, 5, 10, 20]
      return [[...c].reverse().find((v) => v <= Math.min(lo, 1)) ?? lo, c.find((v) => v >= Math.max(hi, 1)) ?? hi] as [number, number]
    }
    const span = (hi - lo) * 0.08
    return [Math.min(lo - span, 0), Math.max(hi + span, 0)] as [number, number]
  }, [domain, studies, meta, log])
  const sx = log ? scaleLog([d0, d1], [px0, px1]) : scaleLinear([d0, d1], [px0, px1])
  const xt = log ? logTicks(d0, d1).filter((v) => [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 4, 5, 10, 20].includes(v)) : niceTicks(d0, d1, 6)

  const HEAD = 34
  const rowHeight = heightProp ? clamp((heightProp - 172) / studies.length, 24, 44) : rowProp
  const rowsTop = HEAD + 6
  const pooledY = rowsTop + studies.length * rowHeight + 22
  const axisY = pooledY + 24
  const height = axisY + 86
  const wMax = Math.max(...meta.weights)
  const colX = { n: labelW + nW - 4, est: W - wW - 10, w: W - 2 }

  const diamond = (cy: number) => {
    const h = 8
    return `M${sx(meta.lo)},${cy}L${sx(meta.estimate)},${cy - h}L${sx(meta.hi)},${cy}L${sx(meta.estimate)},${cy + h}Z`
  }
  const ci = (e: number, l: number, h: number) => `${format(e)} [${format(l)}, ${format(h)}]`
  const hs = hover != null && hover < studies.length ? studies[hover] : null
  const label = ariaLabel ?? `Forest plot of ${studies.length} studies, pooled ${measure} ${ci(meta.estimate, meta.lo, meta.hi)}`

  return (
    <figure
      ref={ref}
      className={className}
      style={{ position: 'relative', height: W ? height : 360, margin: 0 }}
      aria-label={label}
      onKeyDown={(e) => {
        const n = stepKey(e, studies.length, hover, { next: ['ArrowDown'], prev: ['ArrowUp'] })
        if (n === undefined) return
        e.preventDefault()
        if (n == null) {
          setHover(null)
          setRing(null)
          return
        }
        ref.current?.querySelectorAll<SVGGElement>('[data-study]')[n]?.focus()
      }}
    >
      {W > 0 && (
        <svg width={W} height={height} className="block overflow-visible" style={{ touchAction: 'pan-y' }} onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}>
          {/* header */}
          <g className="fill-fg-3 text-[11px] font-medium">
            <text x={0} y={HEAD - 12}>Study</text>
            {showN && (
              <text x={colX.n} y={HEAD - 12} textAnchor="end">
                n
              </text>
            )}
            <text x={(px0 + px1) / 2} y={HEAD - 12} textAnchor="middle">
              {measure} (95% CI){log ? ' · log scale' : ''}
            </text>
            <text x={colX.est} y={HEAD - 12} textAnchor="end">
              {measure} [95% CI]
            </text>
            <text x={colX.w} y={HEAD - 12} textAnchor="end">
              Weight
            </text>
          </g>
          <line x1={0} x2={W} y1={HEAD - 0.5} y2={HEAD - 0.5} stroke="var(--border-strong)" />

          {/* gridlines + null + pooled reference */}
          {xt.map((t) => (
            <line key={t} x1={sx(t)} x2={sx(t)} y1={HEAD} y2={axisY} stroke="var(--border)" strokeDasharray="2 4" />
          ))}
          <line x1={sx(meta.estimate)} x2={sx(meta.estimate)} y1={HEAD + 2} y2={pooledY} stroke="var(--accent)" strokeOpacity={0.55} strokeDasharray="3 3" />
          <line x1={sx(nullV)} x2={sx(nullV)} y1={HEAD} y2={axisY} stroke="var(--fg-2)" strokeWidth={1.25} />

          {studies.map((s, i) => {
            const cy = rowsTop + i * rowHeight + rowHeight / 2
            const on = hover === i
            const side = 4 + 11 * Math.sqrt(meta.weights[i] / wMax)
            const l = Math.max(px0, sx(s.lo))
            const h = Math.min(px1, sx(s.hi))
            return (
              <g
                key={i}
                data-study=""
                onPointerEnter={() => setHover(i)}
                onPointerDown={() => setHover(i)}
                tabIndex={0}
                role="img"
                aria-label={`${s.label}: ${measure} ${ci(s.estimate, s.lo, s.hi)}, weight ${nf.fixed(meta.weights[i] * 100, 1)}%`}
                onFocus={(e) => {
                  setHover(i)
                  setRing(e.currentTarget.matches(':focus-visible') ? i : null)
                }}
                onBlur={() => {
                  setHover(null)
                  setRing(null)
                }}
                className="outline-none"
                style={{ outline: 'none' }}
              >
                <rect x={-6} y={cy - rowHeight / 2} width={W + 12} height={rowHeight} rx={6} fill={on ? 'color-mix(in oklab, var(--accent) 7%, transparent)' : i % 2 ? 'color-mix(in oklab, var(--fg) 1.8%, transparent)' : 'transparent'} />
                <text x={0} y={s.detail ? cy - 2 : cy + 4} className={`text-[12px] font-medium ${on ? 'fill-fg' : 'fill-fg'}`}>
                  {s.label}
                </text>
                {s.detail && (
                  <text x={0} y={cy + 10} className="num fill-fg-3 text-[10.5px]">
                    {s.detail}
                  </text>
                )}
                {showN && (
                  <text x={colX.n} y={cy + 4} textAnchor="end" className="num fill-fg-2 text-[11.5px]">
                    {s.n != null ? nf.int(s.n) : null}
                  </text>
                )}
                <line x1={l} x2={h} y1={cy} y2={cy} stroke={on ? 'var(--fg)' : 'var(--fg-2)'} strokeWidth={1.25} />
                {sx(s.lo) < px0 && <path d={`M${px0 + 5},${cy - 3.5}L${px0},${cy}L${px0 + 5},${cy + 3.5}`} fill="none" stroke="var(--fg-2)" strokeWidth={1.25} />}
                {sx(s.hi) > px1 && <path d={`M${px1 - 5},${cy - 3.5}L${px1},${cy}L${px1 - 5},${cy + 3.5}`} fill="none" stroke="var(--fg-2)" strokeWidth={1.25} />}
                {sx(s.lo) >= px0 && <line x1={l} x2={l} y1={cy - 3} y2={cy + 3} stroke="var(--fg-2)" strokeWidth={1.25} />}
                {sx(s.hi) <= px1 && <line x1={h} x2={h} y1={cy - 3} y2={cy + 3} stroke="var(--fg-2)" strokeWidth={1.25} />}
                <rect x={sx(s.estimate) - side / 2} y={cy - side / 2} width={side} height={side} rx={1.5} fill={on ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 82%, var(--fg))'} stroke="var(--surface)" strokeWidth={on ? 1.5 : 0} />
                <text x={colX.est} y={cy + 4} textAnchor="end" className="num fill-fg text-[11.5px]">
                  {ci(s.estimate, s.lo, s.hi)}
                </text>
                <text x={colX.w} y={cy + 4} textAnchor="end" className="num fill-fg-2 text-[11.5px]">
                  {nf.fixed(meta.weights[i] * 100, 1)}%
                </text>
                {ring === i && <FocusRect x={-6} y={cy - rowHeight / 2} width={W + 12} height={rowHeight} rx={6} />}
              </g>
            )
          })}

          {/* pooled */}
          <line x1={0} x2={W} y1={pooledY - 17.5} y2={pooledY - 17.5} stroke="var(--border)" />
          <text x={0} y={pooledY - 1} className="fill-fg text-[12px] font-semibold">
            {model === 'random' ? 'Random effects' : 'Fixed effect'}
          </text>
          <text x={0} y={pooledY + 11} className="fill-fg-3 text-[10.5px]">
            {model === 'random' ? 'DerSimonian–Laird' : 'Inverse variance'}
          </text>
          {showN && (
            <text x={colX.n} y={pooledY + 4} textAnchor="end" className="num fill-fg text-[11.5px] font-semibold">
              {nf.int(studies.reduce((a, s) => a + (s.n ?? 0), 0))}
            </text>
          )}
          <path d={diamond(pooledY)} fill="var(--accent)" stroke="color-mix(in oklab, var(--accent) 70%, var(--fg))" strokeWidth={1} className="anim-fade" />
          <text x={colX.est} y={pooledY + 4} textAnchor="end" className="num fill-fg text-[11.5px] font-semibold">
            {ci(meta.estimate, meta.lo, meta.hi)}
          </text>
          <text x={colX.w} y={pooledY + 4} textAnchor="end" className="num fill-fg text-[11.5px] font-semibold">
            100%
          </text>

          {/* axis */}
          <line x1={px0} x2={px1} y1={axisY + 0.5} y2={axisY + 0.5} stroke="var(--border-strong)" />
          {xt.map((t) => (
            <g key={t} transform={`translate(${sx(t)},${axisY})`}>
              <line y2={4} stroke="var(--fg-4)" />
              <text y={17} textAnchor="middle" className={`num text-[11px] ${t === nullV ? 'fill-fg-2 font-semibold' : 'fill-fg-3'}`}>
                {nf.str(t)}
              </text>
            </g>
          ))}
          <g className="text-[11px] font-medium">
            <text x={sx(nullV) - 8} y={axisY + 36} textAnchor="end" className="fill-fg-2">
              ← {favours[0]}
            </text>
            <text x={sx(nullV) + 8} y={axisY + 36} className="fill-fg-2">
              {favours[1]} →
            </text>
          </g>
        </svg>
      )}

      {W > 0 && (
        <div ref={footRef} className="num absolute bottom-0 left-0 text-[11px] leading-[16px] text-fg-3">
          <div>
            Heterogeneity: {model === 'random' && (
              <>
                <Sym>τ</Sym>² = {nf.fixed(meta.tau2, 3)};{' '}
              </>
            )}
            <Sym>χ</Sym>² = {nf.fixed(meta.Q, 2)}, df = {meta.df} (<Sym>p</Sym> {fP(meta.pQ)}); <Sym>I</Sym>² ={' '}
            <span className="font-semibold text-fg-2">{Math.round(meta.I2 * 100)}%</span>
          </div>
          <div>
            Test for overall effect: <Sym>Z</Sym> = {nf.fixed(Math.abs(meta.z), 2)} (<Sym>p</Sym> <span className="font-semibold text-fg-2">{fP(meta.p)}</span>)
          </div>
        </div>
      )}

      {W > 0 && <ExportMirror target={footRef} />}

      {W > 0 && hs && hover != null && (
        <SciTip
          x={px0 - 14}
          y={hover < studies.length / 2 ? rowsTop + (hover + 1) * rowHeight + 4 : rowsTop + hover * rowHeight - 4}
          anchor={hover < studies.length / 2 ? 'top' : 'bottom'}
          W={W}
          width={206}
          title={hs.label}
          subtitle={`weight ${nf.fixed(meta.weights[hover] * 100, 1)}%`}
          rows={[
            { label: measure, value: format(hs.estimate), sub: `[${format(hs.lo)}, ${format(hs.hi)}]` },
            { label: log ? 'SE (log)' : 'SE', value: nf.fixed(meta.se[hover], 3) },
            {
              label: 'p',
              value: (() => {
                const z = (log ? Math.log(hs.estimate) : hs.estimate) / meta.se[hover]
                return fP(2 * (1 - normCdf(Math.abs(z)))).replace('= ', '')
              })(),
            },
            { label: log ? 'Ratio to pooled' : 'Diff. from pooled', value: log ? `${nf.fixed(hs.estimate / meta.estimate, 2)}×` : format(hs.estimate - meta.estimate) },
          ]}
        />
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'study', label: 'Study' },
          { key: 'n', label: 'n', format: (v) => (v == null ? '' : nf.int(v as number)) },
          { key: 'estimate', label: measure, format: (v) => format(v as number) },
          { key: 'ci', label: '95% CI', format: (_, r) => `${format(r.lower95 as number)}, ${format(r.upper95 as number)}` },
          { key: 'weight', label: 'Weight', format: (v) => `${nf.fixed((v as number) * 100, 1)}%` },
        ]}
        rows={forestPlotToRows(studies, { log, model })}
      />
    </figure>
  )
}
