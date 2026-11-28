import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisY, FOCUS_RING, SciTip, sciFormat, Sym, usePlotPointer } from './parts'
import { cssColor, gridIndex, labelW, mlog10, placeLabels, prepCanvas, sciP } from './science-c-util'
import { clamp, gammaP, niceDomain, normInv, scaleLinear, ticks as niceTicks } from './util'

export interface ManhattanPoint {
  /** Chromosome or any ordered group id, e.g. "1" … "22", "X". */
  chr: string
  /** Position within the group (bp). */
  pos: number
  p: number
  /** Variant id, e.g. an rsID. */
  id?: string
  /** Nearest gene (used to name a peak led by this variant). */
  gene?: string
}

export interface ManhattanGroup {
  id: string
  label?: string
  /** Length in bp; defaults to the largest position seen. */
  length?: number
}

export interface ManhattanPeak {
  /** Index of the lead variant in `points`. */
  lead: number
  chr: string
  pos: number
  p: number
  gene?: string
  /** Indices of the significant variants clumped into this locus. */
  members: number[]
  start: number
  end: number
}

export interface ManhattanPlotProps {
  points: ManhattanPoint[]
  /** Group order (and lengths). Defaults to the chromosomes in natural order. */
  groups?: ManhattanGroup[]
  height?: number
  /** Genome-wide significance line. */
  genomeWide?: number
  /** Suggestive line; `null` hides it. */
  suggestive?: number | null
  /** Clumping window: significant variants within ± this many bp of a lead join its locus. */
  window?: number
  /** Label each locus with its gene. */
  labelPeaks?: boolean
  /** Compact Q–Q panel with the genomic inflation factor λ. Shown when the chart is ≥ 720 px wide. */
  qq?: boolean
  /** Alternating colours for the groups. */
  colors?: [string, string]
  /** Axis title for the groups. */
  groupLabel?: string
  yMax?: number
  /** Called when a peak is selected (click, ←/→) or cleared. */
  onPeakChange?: (peak: ManhattanPeak | null) => void
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a summary of the loci. */
  ariaLabel?: string
  className?: string
}

/** Chromosomes in natural order: 1 … 22, X, Y, MT, then anything else alphabetically. */
const chrRank = (c: string) => {
  const s = c.replace(/^chr/i, '')
  const n = Number(s)
  if (Number.isFinite(n)) return n
  return { X: 1000, Y: 1001, M: 1002, MT: 1002 }[s.toUpperCase()] ?? 2000 + s.charCodeAt(0)
}

/**
 * Genomic inflation factor λ_GC = median(χ²₁) / 0.4549 (Devlin & Roeder 1999), with each p
 * turned into its 1-df χ² statistic, qchisq(p, 1, lower.tail = FALSE) = Φ⁻¹(p/2)². Matches R
 * `median(qchisq(p, 1, lower.tail = FALSE)) / qchisq(0.5, 1)`.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function genomicLambda(p: ArrayLike<number>) {
  const chi: number[] = []
  for (let i = 0; i < p.length; i++) {
    const v = p[i]
    if (!(v > 0) || v > 1) continue
    const z = normInv(Math.max(v / 2, 1e-300))
    chi.push(v >= 1 ? 0 : z * z)
  }
  if (!chi.length) return NaN
  chi.sort((a, b) => a - b)
  const m = chi.length >> 1
  const med = chi.length % 2 ? chi[m] : (chi[m - 1] + chi[m]) / 2
  return med / 0.454936423119572
}

/**
 * Distance clumping: variants below `threshold` are taken in order of p; each unassigned one
 * leads a locus that claims every significant variant on the same group within ± `window` bp.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function manhattanPeaks(points: ManhattanPoint[], { threshold = 5e-8, window = 500_000 }: { threshold?: number; window?: number } = {}): ManhattanPeak[] {
  const sig = points.map((_, i) => i).filter((i) => points[i].p < threshold)
  sig.sort((a, b) => points[a].p - points[b].p)
  const taken = new Set<number>()
  const out: ManhattanPeak[] = []
  for (const lead of sig) {
    if (taken.has(lead)) continue
    const L = points[lead]
    const members = sig.filter((j) => !taken.has(j) && points[j].chr === L.chr && Math.abs(points[j].pos - L.pos) <= window)
    members.forEach((j) => taken.add(j))
    let start = L.pos
    let end = L.pos
    for (const j of members) {
      start = Math.min(start, points[j].pos)
      end = Math.max(end, points[j].pos)
    }
    const gene = L.gene ?? members.map((j) => points[j].gene).find(Boolean)
    out.push({ lead, chr: L.chr, pos: L.pos, p: L.p, gene, members, start, end })
  }
  return out
}

/** One row per locus (lead variant) for CSV export; the variants themselves are `points`. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function manhattanPlotToRows(points: ManhattanPoint[], { threshold = 5e-8, window = 500_000 }: { threshold?: number; window?: number } = {}) {
  return manhattanPeaks(points, { threshold, window }).map((k) => ({
    locus: k.gene ?? '',
    chr: k.chr,
    pos: k.pos,
    lead: points[k.lead].id ?? '',
    p: k.p,
    variants: k.members.length,
    start: k.start,
    end: k.end,
  }))
}

/** p-quantile of the i-th order statistic of n uniforms, ≈ Gamma(i, 1) / n for i ≪ n. */
function orderQuantile(i: number, n: number, q: number) {
  let g: number
  if (i <= 12) {
    let lo = 0
    let hi = i + 40
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2
      if (gammaP(i, mid) < q) lo = mid
      else hi = mid
    }
    g = (lo + hi) / 2
  } else {
    const z = normInv(q)
    g = i * (1 - 1 / (9 * i) + z * Math.sqrt(1 / (9 * i))) ** 3
  }
  return clamp(g / n, 1e-300, 1)
}

const PAD_L = 46
const PAD_R = 14
const TOP = 34
const AXIS_H = 44
const GAP = 3
const QQ_W = 156

/**
 * Manhattan plot for genome-wide association: −log₁₀ p of every variant along the chromosomes
 * (or any ordered groups) with alternating group colours and bands, genome-wide (5 × 10⁻⁸) and
 * suggestive (10⁻⁵) lines, distance-clumped loci (`manhattanPeaks`) labelled with their nearest
 * gene, and an optional Q–Q panel with the genomic inflation λ (`genomicLambda`).
 * Data: `ManhattanPoint[]` of `{ chr, pos, p, id?, gene? }`.
 *
 * Variants draw to a DPR canvas; lead variants, the selected locus and the axes are SVG.
 * Pointer, touch and keyboard: hover or tap for the nearest variant (grid index); click a locus to
 * pin it; focus the chart and use ←/→ to step between loci in genome order, Esc to clear.
 * Comfortable to ~200,000 variants (drawing is one canvas path per colour).
 */
export function ManhattanPlot({
  points,
  groups: groupsProp,
  height = 420,
  genomeWide = 5e-8,
  suggestive = 1e-5,
  window: clumpWindow = 500_000,
  labelPeaks = true,
  qq = true,
  colors = ['var(--accent)', 'color-mix(in oklab, var(--accent) 30%, var(--fg-3))'],
  groupLabel = 'Chromosome',
  yMax,
  onPeakChange,
  locale,
  ariaLabel,
  className,
}: ManhattanPlotProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const nf = sciFormat(locale)
  const { theme } = useTheme()
  const [hover, setHover] = useState<number | null>(null)
  const [sel, setSelRaw] = useState<number | null>(null)

  /* groups and their spans */
  const groups = useMemo(() => {
    const seen = new Map<string, number>()
    for (const p of points) seen.set(p.chr, Math.max(seen.get(p.chr) ?? 0, p.pos))
    const list: ManhattanGroup[] = groupsProp ?? [...seen.keys()].sort((a, b) => chrRank(a) - chrRank(b) || a.localeCompare(b)).map((id) => ({ id }))
    return list.map((g) => ({ id: g.id, label: g.label ?? g.id.replace(/^chr/i, ''), length: g.length ?? seen.get(g.id) ?? 1 }))
  }, [points, groupsProp])
  const gIndex = useMemo(() => new Map(groups.map((g, i) => [g.id, i])), [groups])

  const peaks = useMemo(() => manhattanPeaks(points, { threshold: genomeWide, window: clumpWindow }), [points, genomeWide, clumpWindow])
  const peakOrder = useMemo(
    () => peaks.map((_, k) => k).sort((a, b) => (gIndex.get(peaks[a].chr) ?? 0) - (gIndex.get(peaks[b].chr) ?? 0) || peaks[a].pos - peaks[b].pos),
    [peaks, gIndex],
  )
  const memberOf = useMemo(() => {
    const m = new Map<number, number>()
    peaks.forEach((k, ki) => k.members.forEach((j) => m.set(j, ki)))
    return m
  }, [peaks])
  const lambda = useMemo(() => genomicLambda(points.map((p) => p.p)), [points])

  const yv = useMemo(() => {
    const a = new Float32Array(points.length)
    for (let i = 0; i < points.length; i++) a[i] = mlog10(points[i].p)
    return a
  }, [points])
  const yTop = useMemo(() => {
    let m = 0
    for (let i = 0; i < yv.length; i++) m = Math.max(m, yv[i])
    return yMax ?? niceDomain(0, Math.max(mlog10(genomeWide) + 1, m * 1.1), 5)[1]
  }, [yv, yMax, genomeWide])

  const showQQ = qq && W >= 720
  const x0 = PAD_L
  const x1 = Math.max(x0 + 120, W - PAD_R - (showQQ ? QQ_W + 34 : 0))
  const y0 = TOP
  const y1 = height - AXIS_H
  const sy = useMemo(() => scaleLinear([0, yTop], [y1, y0]), [yTop, y0, y1])

  /* x layout: groups laid end to end with a small gap */
  const lay = useMemo(() => {
    const total = groups.reduce((s, g) => s + g.length, 0) || 1
    const k = (x1 - x0 - GAP * Math.max(0, groups.length - 1)) / total
    const starts = groups.map((_, i) => x0 + groups.slice(0, i).reduce((s, g) => s + g.length * k + GAP, 0))
    const spans = groups.map((g, i) => ({ a: starts[i], b: starts[i] + g.length * k }))
    return { k, spans }
  }, [groups, x0, x1])
  const xOf = (chr: string, pos: number) => {
    const gi = gIndex.get(chr)
    return gi == null ? NaN : lay.spans[gi].a + pos * lay.k
  }

  const pos = useMemo(() => {
    const px = new Float32Array(points.length)
    const py = new Float32Array(points.length)
    for (let i = 0; i < points.length; i++) {
      const gi = gIndex.get(points[i].chr)
      px[i] = gi == null ? -1e4 : lay.spans[gi].a + points[i].pos * lay.k
      py[i] = Math.max(y0, sy(Math.min(yv[i], yTop)))
    }
    return { px, py, grid: W ? gridIndex(px, py, W, height, 10) : null }
  }, [points, gIndex, lay, sy, yv, yTop, y0, W, height])

  /* canvas */
  useEffect(() => {
    const cv = canvas.current
    const host = ref.current
    if (!cv || !host || !W) return
    const ctx = prepCanvas(cv, x1 - x0 + 8, y1 - y0 + 8)
    if (!ctx) return
    ctx.translate(-x0 + 4, -y0 + 4)
    const fill = colors.map((c) => cssColor(host, c))
    const gw = mlog10(genomeWide)
    for (let band = 0; band < 2; band++)
      for (let tier = 0; tier < 3; tier++) {
        const rad = [1.5, 2.1, 2.6][tier]
        ctx.globalAlpha = [theme === 'dark' ? 0.8 : 0.85, 0.92, 1][tier]
        ctx.fillStyle = fill[band]
        ctx.beginPath()
        for (let i = 0; i < points.length; i++) {
          const gi = gIndex.get(points[i].chr)
          if (gi == null || gi % 2 !== band) continue
          const t = yv[i] >= gw ? 2 : yv[i] >= 3 ? 1 : 0
          if (t !== tier) continue
          ctx.moveTo(pos.px[i] + rad, pos.py[i])
          ctx.arc(pos.px[i], pos.py[i], rad, 0, Math.PI * 2)
        }
        ctx.fill()
      }
    ctx.globalAlpha = 1
  }, [W, points, pos, colors, theme, gIndex, yv, genomeWide, x0, x1, y0, y1, ref])

  /* peak labels */
  const placed = useMemo(() => {
    if (!labelPeaks || !W || !pos.grid) return []
    const g = pos.grid
    const req = peakOrder.map((k) => {
      const pk = peaks[k]
      const text = pk.gene ?? points[pk.lead].id ?? `${pk.chr}:${pk.pos}`
      return { x: pos.px[pk.lead], y: pos.py[pk.lead], w: labelW(text, 11, 600), h: 14, side: 1 as const }
    })
    // place strongest first so the tallest peaks keep the best spots
    const prio = req.map((_, i) => i).sort((a, b) => peaks[peakOrder[a]].p - peaks[peakOrder[b]].p)
    const res = placeLabels(
      prio.map((i) => req[i]),
      { x0: x0, y0: y0 - 26, x1: x1, y1: y1 - 4 },
      { density: (b) => g.count(b.x0, b.y0, b.x1, b.y1), upFirst: true, radii: [5, 12, 22, 34, 50] },
    )
    return res.map((l) => ({ ...l, k: peakOrder[prio[l.i]] }))
  }, [labelPeaks, W, pos, peaks, peakOrder, points, x0, x1, y0, y1])

  const setSel = (k: number | null) => {
    setSelRaw(k)
    onPeakChange?.(k == null ? null : peaks[k])
  }
  const pointer = usePlotPointer<SVGSVGElement>(
    (mx, my) => {
      if (!pos.grid) return
      const i = pos.grid.nearest(mx, my, 14)
      setHover(i >= 0 ? i : null)
    },
    () => setHover(null),
  )

  /* Q–Q panel data */
  const qqData = useMemo(() => {
    if (!showQQ) return null
    const n = points.length
    const ps = points.map((p) => p.p).sort((a, b) => a - b)
    const idx: number[] = []
    for (let i = 0; i < Math.min(n, 500); i++) idx.push(i)
    for (let t = Math.log(500); t < Math.log(n); t += 0.04) idx.push(Math.floor(Math.exp(t)))
    idx.push(n - 1)
    const uniq = [...new Set(idx)].filter((i) => i < n)
    const pts = uniq.map((i) => ({ e: mlog10((i + 0.5) / n), o: mlog10(ps[i]) }))
    const band = uniq.filter((_, j) => j % 6 === 0 || j === uniq.length - 1).map((i) => ({ e: mlog10((i + 0.5) / n), lo: mlog10(orderQuantile(i + 1, n, 0.975)), hi: mlog10(orderQuantile(i + 1, n, 0.025)) }))
    const eMax = mlog10(0.5 / n)
    return { pts, band, eMax }
  }, [showQQ, points])

  const hp = hover != null && hover < points.length ? points[hover] : null
  const selPk = sel != null ? peaks[sel] : null
  const label = ariaLabel ?? `Manhattan plot of ${nf.int(points.length)} variants across ${groups.length} ${groupLabel.toLowerCase()}s: ${peaks.length} loci below p = ${sciP(genomeWide, nf)}${Number.isFinite(lambda) ? `, λ = ${nf.fixed(lambda, 2)}` : ''}`

  /* group tick labels that fit */
  const tickLabels = useMemo(() => {
    const out: { c: number; show: boolean; label: string }[] = []
    const edge = { right: -Infinity }
    groups.forEach((g, i) => {
      const c = (lay.spans[i].a + lay.spans[i].b) / 2
      const w = labelW(g.label, 10.5)
      const show = c - w / 2 > edge.right + 3
      if (show) edge.right = c + w / 2
      out.push({ c, show, label: g.label })
    })
    return out
  }, [groups, lay])

  const focusPeak = hp ? null : selPk
  const tipAt = hp && hover != null ? { x: pos.px[hover], y: pos.py[hover] } : focusPeak ? { x: pos.px[focusPeak.lead], y: pos.py[focusPeak.lead] } : null
  const fmtPos = (chr: string, p: number) => `${/^\d|^[XYM]/i.test(chr) ? 'chr' : ''}${chr}:${nf.int(Math.round(p))}`
  const mb = (bp: number) => `${nf.fixed(bp / 1e6, 2)} Mb`

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (sel == null && hover == null) return
          e.preventDefault()
          setHover(null)
          return setSel(null)
        }
        const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
        if (!d || !peakOrder.length) return
        e.preventDefault()
        setHover(null)
        const cur = sel == null ? -1 : peakOrder.indexOf(sel)
        const next = cur < 0 ? (d > 0 ? 0 : peakOrder.length - 1) : clamp(cur + d, 0, peakOrder.length - 1)
        setSel(peakOrder[next])
      }}
      onBlur={() => {
        setHover(null)
      }}
    >
      {W > 0 && (
        <>
          {/* group bands, under the canvas */}
          <svg width={W} height={height} className="pointer-events-none absolute inset-0 block" aria-hidden>
            {lay.spans.map((s, i) =>
              i % 2 ? <rect key={i} x={s.a - GAP / 2} y={y0} width={s.b - s.a + GAP} height={y1 - y0} fill="var(--fg)" fillOpacity={theme === 'dark' ? 0.035 : 0.025} /> : null,
            )}
            {selPk && (
              <rect
                x={xOf(selPk.chr, selPk.start) - 6}
                y={y0}
                width={Math.max(12, xOf(selPk.chr, selPk.end) - xOf(selPk.chr, selPk.start) + 12)}
                height={y1 - y0}
                fill="var(--accent)"
                fillOpacity={0.1}
              />
            )}
          </svg>
          <canvas ref={canvas} aria-hidden className="anim-fade pointer-events-none absolute" style={{ left: x0 - 4, top: y0 - 4, width: x1 - x0 + 8, height: y1 - y0 + 8 }} />
          <svg
            width={W}
            height={height}
            {...pointer}
            onClick={() => {
              if (hover == null) return setSel(null)
              const k = memberOf.get(hover)
              setSel(k == null || k === sel ? null : k)
            }}
            className="absolute inset-0 block overflow-visible"
            style={{ ...pointer.style, cursor: hover != null && memberOf.has(hover) ? 'pointer' : undefined }}
          >
            <AxisY ticks={niceTicks(0, yTop, Math.max(3, Math.floor((y1 - y0) / 54)))} scale={sy} x={x0} y0={y0} y1={y1} format={nf.str} title="−log₁₀ p" />
            <line x1={x0} x2={x1} y1={y1 + 0.5} y2={y1 + 0.5} stroke="var(--border-strong)" />
            {tickLabels.map((t, i) => (
              <g key={i} transform={`translate(${t.c},${y1})`}>
                <line y1={0} y2={t.show ? 4 : 2.5} stroke="var(--fg-4)" />
                {t.show && (
                  <text y={16} textAnchor="middle" className="num fill-fg-3 text-[10.5px]">
                    {t.label}
                  </text>
                )}
              </g>
            ))}
            <text x={(x0 + x1) / 2} y={y1 + 34} textAnchor="middle" className="fill-fg-3 text-[11px] font-medium">
              {groupLabel}
            </text>

            {/* significance lines */}
            <g pointerEvents="none">
              {suggestive != null && <line x1={x0} x2={x1} y1={sy(mlog10(suggestive))} y2={sy(mlog10(suggestive))} stroke="var(--fg-3)" strokeOpacity={0.8} strokeDasharray="2 3" />}
              <line x1={x0} x2={x1} y1={sy(mlog10(genomeWide))} y2={sy(mlog10(genomeWide))} stroke="var(--red)" strokeOpacity={0.75} strokeDasharray="5 3" />
              <text x={x0 + 6} y={sy(mlog10(genomeWide)) - 5} className="num fill-fg-2 text-[10.5px] font-medium" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}>
                Genome-wide {sciP(genomeWide, nf)}
              </text>
              {suggestive != null && (
                <text x={x0 + 6} y={sy(mlog10(suggestive)) - 5} className="num fill-fg-3 text-[10.5px]" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}>
                  Suggestive {sciP(suggestive, nf)}
                </text>
              )}
            </g>

            {/* lead variants */}
            <g className="anim-fade">
              {peaks.map((k, ki) => {
                const on = sel === ki
                const x = pos.px[k.lead]
                const y = pos.py[k.lead]
                return (
                  <g key={ki}>
                    {on && k.members.map((j) => <circle key={j} cx={pos.px[j]} cy={pos.py[j]} r={2.4} fill="var(--accent)" stroke="var(--surface)" strokeWidth={0.6} pointerEvents="none" />)}
                    <path d={`M${x},${y - 4.6}L${x + 4.6},${y}L${x},${y + 4.6}L${x - 4.6},${y}Z`} fill={on ? 'var(--fg)' : colors[(gIndex.get(k.chr) ?? 0) % 2]} stroke="var(--surface)" strokeWidth={1.2} pointerEvents="none" />
                  </g>
                )
              })}
            </g>

            {/* peak labels */}
            <g>
              {placed.map((l) => {
                const pk = peaks[l.k]
                const text = pk.gene ?? points[pk.lead].id ?? `${pk.chr}:${pk.pos}`
                const on = sel === l.k
                return (
                  <g
                    key={l.k}
                    className="cursor-pointer"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSel(on ? null : l.k)
                    }}
                  >
                    {l.leader && <line x1={l.leader[0]} y1={l.leader[1]} x2={l.leader[2]} y2={l.leader[3]} stroke="var(--fg-3)" strokeWidth={0.9} />}
                    {on && <rect x={l.x - 4} y={l.y - 1.5} width={l.w + 8} height={l.h + 3} rx={5} fill="var(--fg)" />}
                    <text
                      x={l.x + l.w / 2}
                      y={l.y + 10.5}
                      textAnchor="middle"
                      className={cn('text-[11px] font-semibold italic', on ? 'fill-surface' : 'fill-fg')}
                      style={on ? undefined : { paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
                    >
                      {text}
                    </text>
                  </g>
                )
              })}
            </g>

            {/* hover */}
            {hp && hover != null && (
              <g pointerEvents="none">
                <line x1={pos.px[hover]} x2={pos.px[hover]} y1={pos.py[hover] + 6} y2={y1} stroke="var(--fg-3)" strokeDasharray="1 3" />
                <circle cx={pos.px[hover]} cy={pos.py[hover]} r={4.2} fill={colors[(gIndex.get(hp.chr) ?? 0) % 2]} stroke="var(--surface)" strokeWidth={1.5} />
                <circle cx={pos.px[hover]} cy={pos.py[hover]} r={8} fill="none" stroke="var(--fg)" strokeOpacity={0.45} />
              </g>
            )}

            {/* Q–Q panel */}
            {qqData &&
              (() => {
                const qx0 = W - PAD_R - QQ_W
                const qx1 = W - PAD_R
                const side = Math.min(QQ_W, y1 - y0 - 20)
                const qy1 = y1
                const qy0 = qy1 - side
                const m = niceDomain(0, Math.max(qqData.eMax, ...qqData.pts.map((p) => Math.min(p.o, yTop))), 4)[1]
                const em = niceDomain(0, qqData.eMax, 3)[1]
                const ex = scaleLinear([0, em], [qx0, qx1])
                const oy = scaleLinear([0, m], [qy1, qy0])
                const tk = niceTicks(0, m, 4)
                const tx = niceTicks(0, em, 3)
                const bandD =
                  'M' +
                  qqData.band.map((b) => `${ex(b.e).toFixed(1)},${oy(Math.min(m, b.hi)).toFixed(1)}`).join('L') +
                  'L' +
                  qqData.band
                    .slice()
                    .reverse()
                    .map((b) => `${ex(b.e).toFixed(1)},${oy(Math.min(m, b.lo)).toFixed(1)}`)
                    .join('L') +
                  'Z'
                return (
                  <g pointerEvents="none">
                    <text x={qx0} y={qy0 - 26} className="fill-fg-2 text-[11px] font-semibold">
                      Q–Q
                    </text>
                    <text x={qx1} y={qy0 - 26} textAnchor="end" className="num fill-fg-2 text-[11px]">
                      <tspan className="font-serif italic">λ</tspan>
                      <tspan dy={3} className="text-[8px]">
                        GC
                      </tspan>
                      <tspan dy={-3}> = {nf.fixed(lambda, 3)}</tspan>
                    </text>
                    <text x={qx0} y={qy0 - 10} className="fill-fg-4 text-[10px]">
                      observed −log₁₀ p
                    </text>
                    <rect x={qx0} y={qy0} width={qx1 - qx0} height={qy1 - qy0} fill="var(--surface-2)" stroke="var(--border)" />
                    {tk.map((t) => (
                      <g key={t}>
                        <line x1={qx0} x2={qx1} y1={oy(t)} y2={oy(t)} stroke="var(--border)" strokeDasharray="2 4" />
                        <text x={qx0 - 4} y={oy(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[10px]">
                          {nf.str(t)}
                        </text>
                      </g>
                    ))}
                    {tx.map((t) => (
                      <text key={t} x={ex(t)} y={qy1 + 13} textAnchor="middle" className="num fill-fg-3 text-[10px]">
                        {nf.str(t)}
                      </text>
                    ))}
                    <path d={bandD} fill="var(--fg)" fillOpacity={0.08} />
                    <line x1={ex(0)} y1={oy(0)} x2={ex(em)} y2={oy(em)} stroke="var(--fg-3)" strokeDasharray="3 3" />
                    {qqData.pts.map((p, i) => (
                      <circle key={i} cx={ex(p.e)} cy={oy(Math.min(p.o, m))} r={p.o > mlog10(genomeWide) ? 2 : 1.5} fill={p.o > mlog10(genomeWide) ? 'var(--accent)' : 'var(--fg-2)'} fillOpacity={0.85} />
                    ))}
                    <text x={qx1} y={qy1 + 30} textAnchor="end" className="fill-fg-4 text-[10px]">
                      expected −log₁₀ p
                    </text>
                  </g>
                )
              })()}
          </svg>
        </>
      )}

      {W > 0 && tipAt && (hp || focusPeak) && (
        <SciTip
          x={tipAt.x}
          y={tipAt.y}
          W={W - (showQQ ? QQ_W + 34 : 0)}
          width={214}
          anchor={tipAt.y < y0 + 80 ? 'top' : 'middle'}
          {...(hp
            ? {
                title: hp.id ?? fmtPos(hp.chr, hp.pos),
                subtitle: fmtPos(hp.chr, hp.pos),
                rows: [
                  { label: <>−log₁₀ <Sym>p</Sym></>, value: nf.fixed(mlog10(hp.p), 2) },
                  { label: <Sym>p</Sym>, value: sciP(hp.p, nf) },
                  ...(hp.gene ? [{ label: 'Nearest gene', value: <span className="italic">{hp.gene}</span> }] : []),
                  ...(memberOf.has(hover!)
                    ? [{ label: 'Locus', value: <span className="italic">{peaks[memberOf.get(hover!)!].gene ?? '—'}</span>, sub: peaks[memberOf.get(hover!)!].lead === hover ? 'lead' : undefined }]
                    : []),
                ],
                foot: memberOf.has(hover!) ? 'Click to select this locus' : undefined,
              }
            : {
                title: <span className="italic">{focusPeak!.gene ?? points[focusPeak!.lead].id}</span>,
                subtitle: `${peakOrder.indexOf(sel!) + 1} of ${peaks.length}`,
                rows: [
                  { label: 'Lead variant', value: points[focusPeak!.lead].id ?? '—' },
                  { label: 'Position', value: fmtPos(focusPeak!.chr, focusPeak!.pos) },
                  { label: <Sym>p</Sym>, value: sciP(focusPeak!.p, nf) },
                  { label: 'Significant variants', value: nf.int(focusPeak!.members.length) },
                  { label: 'Span', value: `${mb(focusPeak!.start)} – ${mb(focusPeak!.end)}` },
                ],
                foot: '←/→ steps between loci · Esc clears',
              })}
        />
      )}

      <ChartDataTable
        caption={`${label}. Lead variant per locus.`}
        columns={[
          { key: 'locus', label: 'Locus' },
          { key: 'chr', label: groupLabel },
          { key: 'pos', label: 'Position', format: (v) => nf.int(v as number) },
          { key: 'lead', label: 'Lead variant' },
          { key: 'p', label: 'p', format: (v) => sciP(v as number, nf) },
          { key: 'variants', label: 'Variants' },
        ]}
        rows={peakOrder.map((k) => {
          const pk = peaks[k]
          return { locus: pk.gene ?? '', chr: pk.chr, pos: pk.pos, lead: points[pk.lead].id ?? '', p: pk.p, variants: pk.members.length }
        })}
      />
    </figure>
  )
}
