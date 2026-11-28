import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { smoothPath } from '@/components/charts/lines'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ringCircle } from '../bi/interaction'
import { Tip } from './parts'
import { clamp, fixed, niceDomain, plotPointer, scale, signed, stepKey, ticks } from './util'

export interface Tenor {
  /** Axis label, e.g. '3M', '10Y'. */
  label: string
  /** Maturity in years (1M = 1/12). */
  years: number
}

export interface YieldSeries {
  /** e.g. 'Today', '1M ago'. */
  label: string
  /** Yield in percent, one per tenor. */
  yields: number[]
  /** Optional colour; history curves default to fading neutrals. */
  color?: string
}

export interface YieldCurveProps {
  tenors: Tenor[]
  /** First curve is the current one; the rest are history, newest first. */
  curves: YieldSeries[]
  height?: number
  /** Maturity spacing: log (default) spreads the front end. */
  spacing?: 'log' | 'sqrt' | 'linear'
  /** Tenor whose yield the inversion is measured against (default '3M'). false hides shading. */
  reference?: string | false
  /** Spread to call out, as [short, long] tenor labels (default 2s10s). */
  spread?: [string, string] | false
  /** Change bars against the second curve. */
  change?: boolean
  format?: (v: number) => string
  /** BCP 47 locale for numbers (default en-US). */
  locale?: string
  /** Accessible name; defaults to the current curve's yields. */
  ariaLabel?: string
  className?: string
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function yieldCurveToRows(tenors: Tenor[], curves: YieldSeries[]) {
  return tenors.map((t, i) => ({ tenor: t.label, years: t.years, ...Object.fromEntries(curves.map((c) => [c.label, c.yields[i]])) }))
}

const HISTORY = [
  { stroke: 'var(--fg-2)', opacity: 0.7, dash: undefined },
  { stroke: 'var(--fg-3)', opacity: 0.55, dash: '4 3' },
  { stroke: 'var(--fg-4)', opacity: 0.5, dash: '2 3' },
]

/**
 * Yield curve: the term structure across maturities on a non-linear axis,
 * today against fading history curves, with inversion against a short
 * reference tenor shaded, a 2s10s (or any) spread callout, change bars in
 * basis points and a per-maturity hover readout.
 * Data: `tenors` ({ label, years }[]) and `curves` ({ label, yields[] }[]).
 *
 * Size: built for a term structure (≈ 6–30 tenors, 1–4 curves); a few hundred
 * tenors still render, but labels will crowd.
 *
 * Keyboard: focus the plot, ←/→ step maturities, Home/End, Esc clears.
 * Touch: tap a maturity to read it; drag sideways to scrub.
 */
export function YieldCurve({
  tenors,
  curves,
  height = 400,
  spacing = 'log',
  reference = '3M',
  spread = ['2Y', '10Y'],
  change = true,
  format: formatProp,
  locale,
  ariaLabel,
  className,
}: YieldCurveProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const [kbd, setKbd] = useState(false)
  const format = formatProp ?? ((v: number) => `${fixed(v, 2, locale)}%`)
  const sg = (v: number, d: number) => signed(v, d, '', locale)

  const STRIP = 34
  const svgH = height - STRIP - 8
  const padL = 46
  const padR = 92
  const padT = 16
  const axisH = 26
  const chgH = change && curves.length > 1 ? 66 : 0
  const curveH = svgH - padT - axisH - chgH
  const plotW = Math.max(0, width - padL - padR)
  const inset = 14

  const f = spacing === 'log' ? Math.log : spacing === 'sqrt' ? Math.sqrt : (v: number) => v
  const fx = scale(f(tenors[0].years), f(tenors[tenors.length - 1].years), padL + inset, padL + plotW - inset)
  const xs = tenors.map((t) => fx(f(t.years)))

  const all = curves.flatMap((c) => c.yields)
  const [lo, hi] = niceDomain(all.reduce((m, v) => Math.min(m, v), Infinity) - 0.08, all.reduce((m, v) => Math.max(m, v), -Infinity) + 0.08, 5)
  const y = scale(lo, hi, padT + curveH, padT)

  const cur = curves[0]
  const idx = (l: string) => tenors.findIndex((t) => t.label === l)
  const refI = reference ? idx(reference) : -1
  const sp = spread ? [idx(spread[0]), idx(spread[1])] : null
  const spreadOf = (c: YieldSeries) => (sp && sp[0] >= 0 && sp[1] >= 0 ? (c.yields[sp[1]] - c.yields[sp[0]]) * 100 : null)

  // cheap (a handful of tenors), so computed per render rather than memoised on unstable scales
  const paths = curves.map((c) => smoothPath(c.yields.map((v, i) => [xs[i], y(v)])))

  /* Inversion vs the reference tenor. */
  const inv = useMemo(() => {
    if (refI < 0) return null
    const r = cur.yields[refI]
    const below = cur.yields.map((v, i) => i > refI && v < r)
    const first = below.indexOf(true)
    if (first < 0) return { r, range: null as null | [number, number], deep: -1 }
    let last = first
    below.forEach((b, i) => {
      if (b) last = i
    })
    let deep = first
    for (let i = first; i <= last; i++) if (cur.yields[i] < cur.yields[deep]) deep = i
    return { r, range: [first, last] as [number, number], deep }
  }, [cur, refI])

  const hasChg = chgH > 0
  const prev = curves[1]
  const deltas = hasChg ? cur.yields.map((v, i) => (v - prev.yields[i]) * 100) : []
  const chgTop = padT + curveH + axisH
  // zero line sits where the up/down split of the changes needs it
  const up = Math.max(0, ...deltas)
  const dn = Math.max(0, ...deltas.map((d) => -d))
  const room = chgH - 30
  const kChg = room / Math.max(5, up + dn)
  const chgMid = chgTop + 14 + up * kChg
  const dy = (v: number) => v * kChg

  const ptr = plotPointer(
    width,
    (px) => {
      setKbd(false)
      if (px < padL || px > padL + plotW) return setHover(null)
      let best = 0
      xs.forEach((xx, i) => {
        if (Math.abs(xx - px) < Math.abs(xs[best] - px)) best = i
      })
      setHover(best)
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    const next = stepKey(e, hover, tenors.length, { big: 3, from: e.key === 'ArrowLeft' ? tenors.length - 1 : 0 })
    if (next === undefined) return
    e.preventDefault()
    setKbd(next != null)
    setHover(next)
  }

  const histStyle = (k: number) => HISTORY[Math.min(HISTORY.length - 1, k - 1)]
  const colorOf = (k: number) => (k === 0 ? cur.color ?? 'var(--accent)' : curves[k].color ?? histStyle(k).stroke)

  /* End labels (curves + the inversion reference), de-overlapped. */
  const ends = curves.map((c, k) => ({ k, y: y(c.yields[c.yields.length - 1]), v: c.yields[c.yields.length - 1] }))
  if (refI >= 0) ends.push({ k: -1, y: y(cur.yields[refI]), v: cur.yields[refI] })
  ends.sort((a, b) => a.y - b.y)
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="mb-2 flex h-[34px] items-center gap-x-5 overflow-hidden border-b border-border pb-2 text-[11.5px]">
        {curves.map((c, k) => {
          const s = spreadOf(c)
          const st = k ? histStyle(k) : null
          return (
            <span key={c.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              {k === 0 ? (
                <span className="h-[2.5px] w-3.5 rounded-full" style={{ background: colorOf(0) }} />
              ) : (
                <span className="w-3.5 border-t-[1.5px]" style={{ borderColor: colorOf(k), borderStyle: st!.dash ? 'dashed' : 'solid', opacity: st!.opacity + 0.2 }} />
              )}
              <span className={k === 0 ? 'font-medium text-fg' : 'text-fg-2'}>{c.label}</span>
              {s != null && (
                <span className="num text-fg-3">
                  {spread && `${spread[0].replace('Y', '')}s${spread[1].replace('Y', '')}s`}{' '}
                  <span className={cn('font-medium', k === 0 ? (s < 0 ? 'text-red' : 'text-fg') : 'text-fg-2')}>{sg(s, 0)}</span>
                </span>
              )}
            </span>
          )
        })}
        {inv && (
          <span className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap text-fg-3">
            <span className="size-2.5 rounded-[2px] border" style={{ borderColor: 'color-mix(in oklab, var(--red) 55%, transparent)', background: 'color-mix(in oklab, var(--red) 16%, transparent)' }} />
            Below {reference} yield
          </span>
        )}
      </div>

      <div
        ref={ref}
        role="img"
        aria-label={ariaLabel ?? `Yield curve, ${cur.label}: ${tenors.map((t, i) => `${t.label} ${format(cur.yields[i])}`).join(', ')}`}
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
              <clipPath id={`${uid}-above`}>
                <path d={`${paths[0]}L${padL + plotW},${padT - 40}L${padL},${padT - 40}Z`} />
              </clipPath>
              <pattern id={`${uid}-hatch`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} x2={0} y1={0} y2={5} stroke="var(--red)" strokeOpacity={0.35} strokeWidth={1} />
              </pattern>
              <linearGradient id={`${uid}-area`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={colorOf(0)} stopOpacity={0.16} />
                <stop offset="1" stopColor={colorOf(0)} stopOpacity={0} />
              </linearGradient>
            </defs>

            {/* grid */}
            {ticks(lo, hi, 5).map((t) => (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} stroke="var(--border)" />
                <text x={padL - 8} y={y(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {format(t)}
                </text>
              </g>
            ))}
            {xs.map((xx, i) => (
              <line key={i} x1={xx} x2={xx} y1={padT} y2={padT + curveH} stroke="var(--border)" strokeDasharray="1 3" />
            ))}

            {/* current-curve area */}
            <path d={`${paths[0]}L${xs[xs.length - 1]},${padT + curveH}L${xs[0]},${padT + curveH}Z`} fill={`url(#${uid}-area)`} className="anim-fade" />

            {/* inversion */}
            {inv && (
              <g pointerEvents="none">
                {inv.range && (
                  <g clipPath={`url(#${uid}-above)`}>
                    <rect x={xs[refI]} y={y(inv.r)} width={xs[xs.length - 1] - xs[refI]} height={padT + curveH - y(inv.r)} fill="var(--red)" opacity={0.1} />
                    <rect x={xs[refI]} y={y(inv.r)} width={xs[xs.length - 1] - xs[refI]} height={padT + curveH - y(inv.r)} fill={`url(#${uid}-hatch)`} />
                  </g>
                )}
                <line x1={xs[refI]} x2={padL + plotW} y1={y(inv.r)} y2={y(inv.r)} stroke="var(--red)" strokeOpacity={0.6} strokeDasharray="4 3" />
                {inv.range && (
                  <text x={xs[inv.deep]} y={y(cur.yields[inv.deep]) + 18} textAnchor="middle" className="text-[10.5px] font-medium" fill="var(--red)">
                    Inverted {tenors[inv.range[0]].label}–{tenors[inv.range[1]].label}
                  </text>
                )}
              </g>
            )}

            {/* history curves (oldest first) then today */}
            {curves
              .map((c, k) => ({ c, k }))
              .reverse()
              .map(({ c, k }) => {
                const st = k ? histStyle(k) : null
                return (
                  <g key={c.label} className="anim-fade">
                    <path
                      d={paths[k]}
                      fill="none"
                      stroke={colorOf(k)}
                      strokeWidth={k === 0 ? 2.25 : 1.5}
                      strokeOpacity={st ? st.opacity : 1}
                      strokeDasharray={st?.dash}
                      strokeLinecap="round"
                    />
                    {c.yields.map((v, i) => (
                      <circle
                        key={i}
                        cx={xs[i]}
                        cy={y(v)}
                        r={k === 0 ? (hover === i ? 4.5 : 3) : hover === i ? 3 : 1.75}
                        fill={k === 0 ? 'var(--surface)' : colorOf(k)}
                        stroke={k === 0 ? colorOf(0) : 'none'}
                        strokeWidth={2}
                        opacity={k === 0 ? 1 : (st?.opacity ?? 1) + 0.15}
                      />
                    ))}
                  </g>
                )
              })}

            {/* spread callout */}
            {sp && sp[0] >= 0 && sp[1] >= 0 && (() => {
              const [a, b] = sp
              const ya = y(cur.yields[a])
              const yb = y(cur.yields[b])
              const s = spreadOf(cur)!
              const xb = xs[b]
              const top = Math.min(ya, yb)
              const bot = Math.max(ya, yb)
              const lx = xb + 10
              return (
                <g pointerEvents="none">
                  <line x1={xs[a] + 5} x2={xb + 6} y1={ya} y2={ya} stroke="var(--fg-3)" strokeDasharray="2 3" />
                  <line x1={xb + 6} x2={xb + 6} y1={top} y2={bot} stroke="var(--fg-2)" />
                  <line x1={xb + 3} x2={xb + 9} y1={top} y2={top} stroke="var(--fg-2)" />
                  <line x1={xb + 3} x2={xb + 9} y1={bot} y2={bot} stroke="var(--fg-2)" />
                  <g transform={`translate(${lx}, ${(top + bot) / 2})`}>
                    <rect x={0} y={-10} width={92} height={20} rx={5} fill="var(--surface)" stroke="var(--border-strong)" />
                    <text x={8} y={3.8} className="text-[11px] font-medium fill-fg-3">
                      {spread && `${spread[0].replace('Y', '')}s${spread[1].replace('Y', '')}s`}
                      <tspan dx={5} className="num font-semibold" fill={s < 0 ? 'var(--red)' : 'var(--fg)'}>
                        {sg(s, 0)} bp
                      </tspan>
                    </text>
                  </g>
                </g>
              )
            })()}

            {/* end labels */}
            {ends.map((e) => (
              <g key={e.k} pointerEvents="none">
                <text
                  x={padL + plotW + 6}
                  y={e.y + 3.8}
                  className={cn('num text-[11px]', e.k === 0 ? 'font-semibold' : '')}
                  fill={e.k === 0 ? colorOf(0) : e.k === -1 ? 'var(--red)' : 'var(--fg-3)'}
                >
                  {format(e.v)}
                  <tspan className="fill-fg-4 font-normal" dx={4}>
                    {e.k === -1 ? reference : curves[e.k].label.replace(' ago', '')}
                  </tspan>
                </text>
              </g>
            ))}

            {/* maturity axis */}
            <line x1={padL} x2={padL + plotW} y1={padT + curveH + 0.5} y2={padT + curveH + 0.5} stroke="var(--border-strong)" />
            {tenors.map((t, i) => (
              <text
                key={t.label}
                x={xs[i]}
                y={padT + curveH + 17}
                textAnchor="middle"
                className={cn('num text-[11px]', hover === i ? 'fill-fg font-semibold' : 'fill-fg-2')}
              >
                {t.label}
              </text>
            ))}

            {/* change bars */}
            {hasChg && (
              <g>
                <text x={padL - 8} y={chgMid + 3.8} textAnchor="end" className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
                  Δ bp
                </text>
                <line x1={padL} x2={padL + plotW} y1={chgMid + 0.5} y2={chgMid + 0.5} stroke="var(--border-strong)" />
                <text x={padL + plotW + 6} y={chgMid + 3.8} className="fill-fg-4 text-[10.5px]">
                  vs {prev.label}
                </text>
                {deltas.map((d, i) => {
                  const h = dy(d)
                  const c = d > 0 ? 'var(--red)' : 'var(--green)'
                  const bw = 14
                  return (
                    <g key={i} className="anim-fade">
                      <rect
                        x={xs[i] - bw / 2}
                        y={h > 0 ? chgMid - h : chgMid}
                        width={bw}
                        height={Math.max(1, Math.abs(h))}
                        rx={2}
                        fill={c}
                        opacity={hover == null || hover === i ? 0.85 : 0.35}
                      />
                      <text
                        x={xs[i]}
                        y={h > 0 ? chgMid - h - 4 : chgMid - h + 11}
                        textAnchor="middle"
                        className={cn('num text-[10px]', hover === i ? 'fill-fg font-semibold' : 'fill-fg-3')}
                      >
                        {sg(d, 0)}
                      </text>
                    </g>
                  )
                })}
              </g>
            )}

            {/* hover guide */}
            {hover != null && (
              <line x1={xs[hover]} x2={xs[hover]} y1={padT} y2={padT + curveH} stroke="var(--fg-3)" strokeWidth={1} pointerEvents="none" />
            )}
            {hover != null && kbd && <circle {...ringCircle(xs[hover], y(cur.yields[hover]), 4.5)} />}
          </svg>
        )}
        {hover != null && width > 0 && (
          <Tip
            x={xs[hover]}
            y={clamp(y(cur.yields[hover]), padT + 60, padT + curveH - 50)}
            width={width - padR + 40}
            w={188}
            title={
              <span className="flex justify-between">
                <span className="font-semibold text-fg">{tenors[hover].label}</span>
                <span>{tenors[hover].years < 1 ? `${Math.round(tenors[hover].years * 12)} months` : `${tenors[hover].years} years`}</span>
              </span>
            }
            rows={curves.map((c, k) => ({
              label: c.label,
              color: colorOf(k),
              dashed: k > 0 && !!histStyle(k).dash,
              strong: k === 0,
              value: (
                <>
                  {format(c.yields[hover])}
                  {k > 0 && (
                    <span className="ml-1.5 text-fg-3">{sg((cur.yields[hover] - c.yields[hover]) * 100, 0)}</span>
                  )}
                </>
              ),
            }))}
            footer={
              refI >= 0 && hover !== refI
                ? `${sg((cur.yields[hover] - cur.yields[refI]) * 100, 0)} bp vs ${reference} · change in bp`
                : 'Change vs today in bp'
            }
          />
        )}
      </div>
      <ChartDataTable
        caption="Yield by maturity, percent"
        columns={[{ key: 'tenor', label: 'Maturity' }, ...curves.map((c) => ({ key: c.label, label: c.label, format: (v: unknown) => format(Number(v)) }))]}
        rows={yieldCurveToRows(tenors, curves)}
      />
    </div>
  )
}
