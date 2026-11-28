import { useState, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { Readout } from './Readout'
import { markHover, ringCircle, useChartNav } from './interaction'
import { biNumbers, textW } from './util'

export interface BumpSeries {
  id: string
  label: string
  /** 1-based rank per period; `null` when the series is unranked that period. */
  ranks: (number | null)[]
  /** Optional underlying measure per period, shown in the readout. */
  values?: number[]
  color?: string
}

const PALETTE = ['var(--accent)', 'var(--blue)', 'var(--teal)', 'var(--violet)', 'var(--pink)', 'var(--sky)']

/**
 * Bump chart: rankings over time drawn as smooth S-curves between periods, with
 * rank labels at both ends, a few emphasised series in colour against grey
 * context, and hover that isolates one series and prints its rank at each stop.
 * Data: `series[].ranks[i]` aligned with `periods[i]`.
 *
 * Interaction: hover, tap or drag along a line; Tab to the chart, then ←/→ move
 * between periods and ↑/↓ between ranks, Esc clears. Comfortable up to ~15 series
 * × 12 periods; rows shrink with more ranks.
 */
export function BumpChart({
  series,
  periods,
  height = 400,
  emphasis,
  palette = PALETTE,
  valueFormat: valueFormatIn,
  valueLabel = 'Value',
  locale,
  className,
  ariaLabel = 'Bump chart of rankings over time',
}: {
  series: BumpSeries[]
  periods: string[]
  height?: number
  /** Ids drawn in colour; the rest are grey context. Defaults to the top 3 at the end. */
  emphasis?: string[]
  palette?: string[]
  valueFormat?: (v: number) => string
  valueLabel?: string
  /** BCP 47 locale for the default value format, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<{ s: number; p: number } | null>(null)
  const n = periods.length
  const valueFormat = valueFormatIn ?? ((v: number) => biNumbers(locale).group(v, 3))
  const maxRank = Math.max(...series.flatMap((s) => s.ranks.map((r) => r ?? 0)))
  const lastRank = (s: BumpSeries) => [...s.ranks].reverse().find((r) => r != null) ?? maxRank
  const firstRank = (s: BumpSeries) => s.ranks.find((r) => r != null) ?? maxRank
  const emph = emphasis ?? [...series].sort((a, b) => lastRank(a) - lastRank(b)).slice(0, 3).map((s) => s.id)
  const colorOf = (s: BumpSeries) => {
    const k = emph.indexOf(s.id)
    return s.color ?? (k >= 0 ? palette[k % palette.length] : 'var(--fg-4)')
  }

  const LW = Math.min(170, Math.max(...series.map((s) => textW(s.label, 12, 500))) + 44)
  const RW = Math.min(196, Math.max(...series.map((s) => textW(s.label, 12, 500))) + 64)
  const pad = { l: LW, r: RW, t: 34, b: 8 }
  const iw = Math.max(0, width - pad.l - pad.r)
  const ih = height - pad.t - pad.b
  const rowH = ih / maxRank
  const x = (i: number) => pad.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw)
  const y = (r: number) => pad.t + (r - 1) * rowH + rowH / 2
  const R = Math.max(6, Math.min(10.5, rowH * 0.36))
  /* Period labels thin out (every 2nd, 3rd…) when they would collide on narrow cards. */
  const slotW = n > 1 ? iw / (n - 1) : iw
  const labelW = Math.max(0, ...periods.map((p) => textW(p, 11.5))) + 8
  const labelEvery = slotW > 0 ? Math.max(1, Math.ceil(labelW / slotW)) : 1

  const pathOf = (s: BumpSeries) => {
    let d = ''
    let prev: [number, number] | null = null
    s.ranks.forEach((r, i) => {
      if (r == null) {
        prev = null
        return
      }
      const p: [number, number] = [x(i), y(r)]
      if (!prev) d += `M${p[0]},${p[1]}`
      else {
        const xm = (prev[0] + p[0]) / 2
        d += `C${xm},${prev[1]} ${xm},${p[1]} ${p[0]},${p[1]}`
      }
      prev = p
    })
    return d
  }

  const onMove = (si: number) => (e: PointerEvent<SVGElement>) => {
    const box = (e.currentTarget.ownerSVGElement ?? (e.currentTarget as unknown as SVGSVGElement)).getBoundingClientRect()
    const mx = e.clientX - box.left
    const p = Math.max(0, Math.min(n - 1, Math.round(((mx - pad.l) / (iw || 1)) * (n - 1))))
    setHover((h) => (h && h.s === si && h.p === p ? h : { s: si, p }))
  }

  // draw context first, emphasised on top, hovered last
  const order = series.map((_, i) => i).sort((a, b) => {
    const w = (i: number) => (hover?.s === i ? 2 : emph.includes(series[i].id) ? 1 : 0)
    return w(a) - w(b)
  })

  const hs = hover ? series[hover.s] : null
  const hr = hs && hover ? hs.ranks[hover.p] : null

  /* Keyboard: i = period, j = position in that period's ranking (best first). */
  const rankedAt = (p: number) =>
    series
      .map((s, si) => ({ si, r: s.ranks[p] }))
      .filter((x): x is { si: number; r: number } => x.r != null)
      .sort((a, b) => a.r - b.r)
      .map((x) => x.si)
  const nav = useChartNav({
    count: n,
    cross: series.length,
    crossDown: true,
    onMove: (p) => {
      const list = rankedAt(p.i)
      if (list.length) setHover({ s: list[Math.min(p.j, list.length - 1)], p: p.i })
    },
    onClear: () => setHover(null),
    start: hover ? { i: hover.p, j: Math.max(0, rankedAt(hover.p).indexOf(hover.s)) } : null,
  })

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={ariaLabel}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          {/* rank stripes */}
          {Array.from({ length: maxRank }, (_, r) => (
            <rect key={r} x={pad.l - R - 6} y={pad.t + r * rowH} width={iw + 2 * R + 12} height={rowH} rx={6} fill={r % 2 ? 'transparent' : 'var(--surface-2)'} />
          ))}
          {/* period guides */}
          {periods.map((p, i) => (
            <g key={p}>
              <line x1={x(i)} x2={x(i)} y1={pad.t} y2={pad.t + ih} stroke="var(--border)" strokeDasharray="2 4" />
              <text
                x={x(i)}
                y={14}
                display={i % labelEvery === 0 || hover?.p === i ? undefined : 'none'}
                textAnchor="middle"
                className={cn('num text-[11.5px]', hover?.p === i ? 'fill-fg font-semibold' : 'fill-fg-3')}
              >
                {p}
              </text>
            </g>
          ))}

          {order.map((si) => {
            const s = series[si]
            const c = hover?.s === si && !emph.includes(s.id) ? 'var(--fg-2)' : colorOf(s)
            const isE = emph.includes(s.id)
            const on = hover?.s === si
            const dim = hover != null && !on
            const showNums = isE || on
            return (
              <g key={s.id} style={{ opacity: dim ? 0.14 : 1, transition: 'opacity .18s' }}>
                <path
                  d={pathOf(s)}
                  fill="none"
                  stroke={c}
                  strokeWidth={on ? 4 : isE ? 3.25 : 2}
                  strokeOpacity={isE || on ? 1 : 0.75}
                  strokeLinecap="round"
                  className="anim-fade"
                />
                {s.ranks.map((r, i) =>
                  r == null ? null : showNums ? (
                    <g key={i}>
                      <circle cx={x(i)} cy={y(r)} r={R} fill="var(--surface)" stroke={c} strokeWidth={2} />
                      <text x={x(i)} y={y(r) + 3.8} textAnchor="middle" className="num fill-fg text-[10.5px] font-semibold">
                        {r}
                      </text>
                    </g>
                  ) : (
                    <circle key={i} cx={x(i)} cy={y(r)} r={3} fill="var(--surface)" stroke={c} strokeWidth={1.75} />
                  ),
                )}
                {/* wide hit path */}
                <path
                  d={pathOf(s)}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={Math.max(10, rowH * 0.98)}
                  onPointerMove={onMove(si)}
                  onPointerEnter={onMove(si)}
                  onPointerDown={onMove(si)}
                />
              </g>
            )
          })}

          {/* end labels */}
          {series.map((s, si) => {
            const f = firstRank(s)
            const l = lastRank(s)
            const isE = emph.includes(s.id)
            const on = hover?.s === si
            const dim = hover != null && !on
            const ch = f - l
            return (
              <g
                key={s.id}
                style={{ opacity: dim ? 0.3 : 1, transition: 'opacity .15s' }}
                {...markHover(setHover, { s: si, p: n - 1 }, { leave: false })}
              >
                <text x={pad.l - R - 12} y={y(f) + 4} textAnchor="end" className="text-[12px]">
                  <tspan className={isE || on ? 'fill-fg font-medium' : 'fill-fg-3'}>{s.label}</tspan>
                </text>
                <text x={pad.l - R - 12 - textW(s.label, 12, 500) - 8} y={y(f) + 4} textAnchor="end" className="num fill-fg-4 text-[11px]">
                  {f}
                </text>
                <text x={pad.l + iw + R + 12} y={y(l) + 4} className="text-[12px]">
                  <tspan className="num fill-fg-3 text-[11px]">{l}</tspan>
                  <tspan dx={7} className={isE || on ? 'fill-fg font-semibold' : 'fill-fg-3'}>
                    {s.label}
                  </tspan>
                  <tspan
                    dx={6}
                    className="num text-[10.5px] font-semibold"
                    fill={ch > 0 ? 'var(--green)' : ch < 0 ? 'var(--red)' : 'var(--fg-4)'}
                  >
                    {ch > 0 ? `▲${ch}` : ch < 0 ? `▼${-ch}` : '–'}
                  </tspan>
                </text>
                {isE && <rect x={pad.l + iw + R + 3} y={y(l) - 5} width={3} height={10} rx={1.5} fill={colorOf(s)} />}
              </g>
            )
          })}
          {nav.pos && hover && hr != null && <circle {...ringCircle(x(hover.p), y(hr), R)} />}
        </svg>
      )}
      {hs && hover && hr != null && (
        <Readout
          x={x(hover.p) + R}
          y={y(hr)}
          containerWidth={width}
          containerHeight={height}
          avoid={(() => {
            // The hovered point and its neighbours on the same line stay clear.
            const ps = [hover.p - 1, hover.p, hover.p + 1].filter((k) => k >= 0 && k < n && hs.ranks[k] != null)
            const ys = ps.map((k) => y(hs.ranks[k]!))
            return { x0: x(ps[0]) - R - 4, x1: x(ps[ps.length - 1]) + R + 4, y0: Math.min(...ys) - R - 4, y1: Math.max(...ys) + R + 4, cy: y(hr) }
          })()}
          eyebrow={periods[hover.p]}
          title={
            <span className="flex items-center gap-1.5">
              <span className="h-[3px] w-3 rounded-full" style={{ background: emph.includes(hs.id) ? colorOf(hs) : 'var(--fg-2)' }} />
              {hs.label}
            </span>
          }
          headline={
            <span className="flex items-baseline gap-2">
              #{hr}
              {hover.p > 0 && hs.ranks[hover.p - 1] != null && (
                <span
                  className="text-[11.5px] font-semibold"
                  style={{
                    color: hs.ranks[hover.p - 1]! > hr ? 'var(--green)' : hs.ranks[hover.p - 1]! < hr ? 'var(--red)' : 'var(--fg-3)',
                  }}
                >
                  {hs.ranks[hover.p - 1]! > hr ? `▲${hs.ranks[hover.p - 1]! - hr}` : hs.ranks[hover.p - 1]! < hr ? `▼${hr - hs.ranks[hover.p - 1]!}` : 'no change'}
                  <span className="ml-1 font-medium text-fg-3">vs {periods[hover.p - 1]}</span>
                </span>
              )}
            </span>
          }
          rows={[
            ...(hs.values ? [{ label: valueLabel, value: valueFormat(hs.values[hover.p]) }] : []),
            { label: 'Best rank', value: `#${Math.min(...hs.ranks.filter((r): r is number => r != null))}`, muted: true },
            { label: 'Worst rank', value: `#${Math.max(...hs.ranks.filter((r): r is number => r != null))}`, muted: true },
          ]}
          foot={
            <span className="num">
              Path: {hs.ranks.map((r) => (r == null ? '–' : r)).join(' → ')}
            </span>
          }
          width={226}
        />
      )}
      {nav.pos && hs && hover && (
        <div className="sr-only" aria-live="polite">
          {`${hs.label}, ${periods[hover.p]}: ${hr != null ? `rank ${hr}` : 'unranked'}${hs.values ? `, ${valueLabel} ${valueFormat(hs.values[hover.p])}` : ''}`}
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[{ key: 'series', label: 'Series' }, ...periods.map((p, i) => ({ key: `p${i}`, label: p, format: (v: unknown) => (v == null ? '–' : `#${v}`) }))]}
        rows={series.map((s) => Object.fromEntries([['series', s.label], ...s.ranks.map((r, i) => [`p${i}`, r])]))}
      />
    </div>
  )
}

/** Flat rows for CSV export: one per series × period, with the rank (and value, if any). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function bumpChartToRows(series: BumpSeries[], periods: string[]) {
  return series.flatMap((s) => periods.map((period, i) => ({ series: s.label, period, rank: s.ranks[i], value: s.values?.[i] ?? null })))
}
