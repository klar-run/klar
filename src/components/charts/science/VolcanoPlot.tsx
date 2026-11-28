import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, FOCUS_RING, SciTip, sciFormat, stepKey, usePlotPointer } from './parts'
import { gridIndex, labelW, mlog10, placeLabels, prepCanvas, sciP, tokenRgba } from './science-c-util'
import { niceDomain, scaleLinear, ticks as niceTicks } from './util'

export interface VolcanoPoint {
  /** Gene symbol, shown in labels and the readout. */
  gene: string
  /** Optional stable id (e.g. an Ensembl gene id). */
  id?: string
  /** log₂ fold change, treated over control. */
  log2fc: number
  /** Raw p-value of the test. */
  p: number
  /** Adjusted p (FDR). When any point lacks it, Benjamini–Hochberg q-values are computed for all points. */
  q?: number
  /** Mean normalised count across samples (DESeq2 `baseMean`). */
  baseMean?: number
}

export interface VolcanoHighlight {
  /** Gene symbols in the set. */
  genes: string[]
  /** Legend name, e.g. "Interferon-α response". */
  label: string
  color?: string
}

export interface VolcanoPlotProps {
  data: VolcanoPoint[]
  height?: number
  /** What the y axis shows: −log₁₀ raw p or −log₁₀ adjusted p (FDR). Significance always uses the FDR. */
  y?: 'p' | 'q'
  /** |log₂ fold change| cut-off for calling a gene up or down. */
  fcThreshold?: number
  /** FDR cut-off. */
  fdr?: number
  /** Label this many top hits (ranked by |log₂FC| × −log₁₀ q). */
  labelTop?: number
  /** Gene symbols that are always labelled. */
  labels?: string[]
  /** A gene set drawn on top in its own colour. */
  highlight?: VolcanoHighlight
  /** Names of the two directions, left (down) then right (up). */
  directions?: [string, string]
  xLabel?: string
  /** Symmetric x half-range; defaults to the data's largest |log₂FC|. */
  xMax?: number
  /** Cap for the y axis; points beyond are drawn as triangles on the top edge. */
  yMax?: number
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a summary with the up / down counts. */
  ariaLabel?: string
  className?: string
}

/**
 * Benjamini–Hochberg adjusted p-values (step-up FDR), identical to R `p.adjust(p, method = "BH")`:
 * q₍ᵢ₎ = min over j ≥ i of p₍ⱼ₎ · n / j, capped at 1. Non-finite entries stay NaN and are not counted in n.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function bhAdjust(p: ArrayLike<number>): number[] {
  const idx: number[] = []
  for (let i = 0; i < p.length; i++) if (Number.isFinite(p[i])) idx.push(i)
  const n = idx.length
  idx.sort((a, b) => p[b] - p[a])
  const out = new Array<number>(p.length).fill(NaN)
  let run = 1
  idx.forEach((i, k) => {
    const rank = n - k
    run = Math.min(run, (p[i] * n) / rank)
    out[i] = Math.min(1, run)
  })
  return out
}

type Cls = 0 | 1 | -1

interface Resolved {
  q: number[]
  cls: Cls[]
  up: number
  down: number
  /** Largest raw p still significant at the FDR (the line on a raw-p axis). */
  pCut: number
}

function resolve(data: VolcanoPoint[], fcThreshold: number, fdr: number): Resolved {
  const needBH = data.some((d) => d.q == null)
  const bh = needBH ? bhAdjust(data.map((d) => d.p)) : null
  const q = data.map((d, i) => (bh ? bh[i] : d.q!))
  let up = 0
  let down = 0
  let pCut = 0
  const cls = data.map((d, i): Cls => {
    if (q[i] < fdr && d.p > pCut) pCut = d.p
    if (!(q[i] < fdr) || Math.abs(d.log2fc) < fcThreshold) return 0
    if (d.log2fc > 0) {
      up++
      return 1
    }
    down++
    return -1
  })
  return { q, cls, up, down, pCut }
}

/** One row per gene with its q-value and call (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function volcanoPlotToRows(data: VolcanoPoint[], { fcThreshold = 1, fdr = 0.05 }: { fcThreshold?: number; fdr?: number } = {}) {
  const r = resolve(data, fcThreshold, fdr)
  return data.map((d, i) => ({
    gene: d.gene,
    id: d.id ?? '',
    log2fc: d.log2fc,
    p: d.p,
    q: r.q[i],
    baseMean: d.baseMean ?? '',
    call: r.cls[i] === 1 ? 'up' : r.cls[i] === -1 ? 'down' : 'ns',
  }))
}

const callName = (c: Cls) => (c === 1 ? 'Up' : c === -1 ? 'Down' : 'Not significant')

const PAD_L = 46
const PAD_R = 14
const TOP = 40
const AXIS_H = 58
const CANVAS_ABOVE = 2000

/**
 * Volcano plot for differential expression: log₂ fold change against −log₁₀ p (or FDR) for
 * thousands of genes, with fold-change and FDR threshold lines, up / down counts per side,
 * diverging colours (blue down, red up), Benjamini–Hochberg q-values computed from raw p when
 * none are given (`bhAdjust`), the top hits labelled with collision-avoiding leader lines and an
 * optional highlighted gene set. Data: `VolcanoPoint[]` of `{ gene, log2fc, p, q?, baseMean? }`.
 *
 * Above 2,000 genes the background points draw to a DPR canvas; labelled and highlighted genes
 * stay SVG. Pointer, touch and keyboard: hover or tap for the nearest gene (grid index, so hover
 * stays instant at 50k points); focus the chart and use ←/→ to step through the significant genes
 * in fold-change order, Esc to clear. Comfortable to ~50,000 genes.
 */
export function VolcanoPlot({
  data,
  height = 460,
  y: yMetric = 'q',
  fcThreshold = 1,
  fdr = 0.05,
  labelTop = 10,
  labels = [],
  highlight,
  directions = ['Higher in control', 'Higher in treated'],
  xLabel = 'log₂ fold change',
  xMax,
  yMax,
  locale,
  ariaLabel,
  className,
}: VolcanoPlotProps) {
  const [ref, { width: W }] = useMeasure()
  const canvas = useRef<HTMLCanvasElement>(null)
  const nf = sciFormat(locale)
  const uid = useId().replace(/:/g, '')
  const { theme } = useTheme()
  const [hover, setHover] = useState<number | null>(null)

  const r = useMemo(() => resolve(data, fcThreshold, fdr), [data, fcThreshold, fdr])
  const yv = useMemo(() => data.map((d, i) => mlog10(yMetric === 'p' ? d.p : r.q[i])), [data, r, yMetric])
  const hiSet = useMemo(() => new Set(highlight?.genes ?? []), [highlight])
  const hiColor = highlight?.color ?? 'var(--accent)'

  const dom = useMemo(() => {
    let mx = 0
    let my = 0
    for (let i = 0; i < data.length; i++) {
      mx = Math.max(mx, Math.abs(data[i].log2fc))
      if (Number.isFinite(yv[i])) my = Math.max(my, yv[i])
    }
    const xm = xMax ?? niceDomain(0, Math.max(fcThreshold * 1.5, mx * 1.04), 4)[1]
    const ym = yMax ?? niceDomain(0, Math.max(3, my * 1.06), 5)[1]
    return { x: [-xm, xm] as [number, number], y: [0, ym] as [number, number] }
  }, [data, yv, xMax, yMax, fcThreshold])

  const x0 = PAD_L
  const x1 = Math.max(x0 + 80, W - PAD_R)
  const y0 = TOP
  const y1 = height - AXIS_H
  const sx = useMemo(() => scaleLinear(dom.x, [x0, x1]), [dom, x0, x1])
  const sy = useMemo(() => scaleLinear(dom.y, [y1, y0]), [dom, y0, y1])
  const yCut = mlog10(yMetric === 'p' ? r.pCut || fdr : fdr)
  const useCanvas = data.length > CANVAS_ABOVE

  /* screen positions + grid index */
  const pos = useMemo(() => {
    const px = new Float32Array(data.length)
    const py = new Float32Array(data.length)
    for (let i = 0; i < data.length; i++) {
      px[i] = sx(data[i].log2fc)
      py[i] = Math.max(y0, sy(Math.min(yv[i], dom.y[1])))
    }
    return { px, py, grid: W ? gridIndex(px, py, W, height, 12) : null }
  }, [data, yv, sx, sy, dom, y0, W, height])

  /* who gets a label */
  const labelled = useMemo(() => {
    const forced = new Set(labels)
    const score = (i: number) => Math.abs(data[i].log2fc) * mlog10(r.q[i])
    const side = (c: Cls) =>
      data
        .map((_, i) => i)
        .filter((i) => r.cls[i] === c)
        .sort((a, b) => score(b) - score(a))
    // both directions get labels: half each, the rest to whichever side has more hits
    const ups = side(1)
    const downs = side(-1)
    const half = Math.ceil(labelTop / 2)
    const nd = Math.min(downs.length, Math.max(half, labelTop - ups.length))
    const ranked = [...ups.slice(0, labelTop - nd), ...downs.slice(0, nd)]
    const out = [...data.map((d, i) => (forced.has(d.gene) ? i : -1)).filter((i) => i >= 0), ...ranked.filter((i) => !forced.has(data[i].gene))]
    return out
  }, [data, r, labelTop, labels])

  const placed = useMemo(() => {
    if (!W || !pos.grid) return []
    const g = pos.grid
    return placeLabels(
      labelled.map((i) => ({ x: pos.px[i], y: pos.py[i], w: labelW(data[i].gene, 11, 600), h: 14, side: data[i].log2fc >= 0 ? (1 as const) : (-1 as const) })),
      { x0: x0 + 2, y0: y0 + 24, x1: x1 - 2, y1: y1 - 2 },
      { density: (b) => g.count(b.x0, b.y0, b.x1, b.y1) },
    )
  }, [labelled, pos, data, W, x0, x1, y0, y1])

  const svgSet = useMemo(() => {
    const s = new Set<number>(labelled)
    data.forEach((d, i) => {
      if (!useCanvas || hiSet.has(d.gene)) s.add(i)
    })
    return s
  }, [data, labelled, hiSet, useCanvas])

  /* canvas: background points */
  useEffect(() => {
    const cv = canvas.current
    if (!cv || !useCanvas || !W) return
    const ctx = prepCanvas(cv, W, height)
    if (!ctx) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(x0, y0, x1 - x0, y1 - y0)
    ctx.clip()
    const fills: Record<string, string> = {
      '0': tokenRgba(cv, '--fg-3', theme === 'dark' ? 0.32 : 0.28),
      '-1': tokenRgba(cv, '--blue', theme === 'dark' ? 0.78 : 0.68),
      '1': tokenRgba(cv, '--red', theme === 'dark' ? 0.78 : 0.68),
    }
    for (const c of [0, -1, 1] as const) {
      ctx.fillStyle = fills[String(c)]
      ctx.beginPath()
      const rad = c === 0 ? 1.55 : 2.25
      for (let i = 0; i < data.length; i++) {
        if (r.cls[i] !== c || svgSet.has(i)) continue
        ctx.moveTo(pos.px[i] + rad, pos.py[i])
        ctx.arc(pos.px[i], pos.py[i], rad, 0, Math.PI * 2)
      }
      ctx.fill()
    }
    ctx.restore()
  }, [useCanvas, W, height, data, r, svgSet, pos, theme, x0, x1, y0, y1])

  const pointer = usePlotPointer(
    (mx, my) => {
      if (!pos.grid) return
      const i = pos.grid.nearest(mx, my, 16)
      setHover(i >= 0 ? i : null)
    },
    () => setHover(null),
  )

  const nav = useMemo(() => data.map((_, i) => i).filter((i) => r.cls[i] !== 0).sort((a, b) => data[a].log2fc - data[b].log2fc), [data, r])
  const colorOf = (i: number) => (hiSet.has(data[i].gene) ? hiColor : r.cls[i] === 1 ? 'var(--red)' : r.cls[i] === -1 ? 'var(--blue)' : 'var(--fg-3)')
  const fdrPct = `${nf.str(+(fdr * 100).toFixed(2))}%`
  const label = ariaLabel ?? `Volcano plot of ${nf.int(data.length)} genes: ${nf.int(r.up)} up and ${nf.int(r.down)} down at FDR ${fdrPct} and |log₂ fold change| ≥ ${nf.str(fcThreshold)}`
  const hp = hover != null && hover < data.length ? data[hover] : null
  const tableRows = useMemo(
    () =>
      nav
        .slice()
        .sort((a, b) => r.q[a] - r.q[b])
        .slice(0, 300)
        .map((i) => ({ gene: data[i].gene, log2fc: data[i].log2fc, p: data[i].p, q: r.q[i], call: callName(r.cls[i]) })),
    [nav, r, data],
  )
  const xt = niceTicks(dom.x[0], dom.x[1], Math.max(4, Math.floor((x1 - x0) / 64)))
  const yt = niceTicks(dom.y[0], dom.y[1], Math.max(3, Math.floor((y1 - y0) / 56)))
  const capped = (i: number) => yv[i] > dom.y[1]
  const hiCount = highlight ? data.filter((d) => hiSet.has(d.gene)).length : 0

  /* legend, right-aligned on the top row */
  const legend = [
    { k: 'up', text: 'Up', color: 'var(--red)' },
    { k: 'down', text: 'Down', color: 'var(--blue)' },
    { k: 'ns', text: 'Not significant', color: 'var(--fg-3)' },
    ...(highlight ? [{ k: 'hi', text: `${highlight.label} (${hiCount})`, color: hiColor }] : []),
  ]
  const legendW = legend.map((l) => l.text.length * 5.6 + 22)
  const legendPos = legend.map((l, i) => ({ ...l, x: x1 - legendW.slice(i).reduce((a, b) => a + b, 0) + 10 }))

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        const cur = hover != null ? nav.indexOf(hover) : null
        const n = stepKey(e, nav.length, cur === -1 ? null : cur)
        if (n === undefined) return
        e.preventDefault()
        setHover(n == null ? null : nav[n])
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <>
          {useCanvas && <canvas ref={canvas} aria-hidden className="anim-fade pointer-events-none absolute inset-0" style={{ width: W, height }} />}
          <svg width={W} height={height} {...pointer} className="absolute inset-0 block overflow-visible">
            <defs>
              <clipPath id={`${uid}-clip`}>
                <rect x={x0} y={y0 - 4} width={x1 - x0} height={y1 - y0 + 4} />
              </clipPath>
            </defs>
            <AxisY ticks={yt} scale={sy} x={x0} y0={y0} y1={y1} grid={[x0, x1]} format={nf.str} title={yMetric === 'p' ? '−log₁₀ p' : '−log₁₀ FDR'} />
            <AxisX ticks={xt} scale={sx} y={y1} x0={x0} x1={x1} grid={[y0, y1]} format={(v) => (v > 0 ? '+' : '') + nf.str(v)} />
            <text x={(x0 + x1) / 2} y={y1 + 36} textAnchor="middle" className="fill-fg-3 text-[11px] font-medium">
              {xLabel}
            </text>
            <text x={x0} y={y1 + 36} className="fill-fg-4 text-[11px]">
              ← {directions[0]}
            </text>
            <text x={x1} y={y1 + 36} textAnchor="end" className="fill-fg-4 text-[11px]">
              {directions[1]} →
            </text>

            {/* legend */}
            {legendPos.map((l) => (
              <g key={l.k} transform={`translate(${l.x},${y0 - 18})`}>
                <circle cx={4} cy={-0.5} r={3.5} fill={l.color} fillOpacity={l.k === 'ns' ? 0.55 : 0.9} />
                <text x={12} y={3.4} className="fill-fg-2 text-[11px]">
                  {l.text}
                </text>
              </g>
            ))}

            {/* thresholds */}
            <g pointerEvents="none">
              {[-fcThreshold, fcThreshold].map((t) => (
                <line key={t} x1={sx(t)} x2={sx(t)} y1={y0} y2={y1} stroke="var(--fg-3)" strokeOpacity={0.7} strokeDasharray="4 3" />
              ))}
              <line x1={x0} x2={x1} y1={sy(yCut)} y2={sy(yCut)} stroke="var(--fg-3)" strokeOpacity={0.7} strokeDasharray="4 3" />
            </g>

            {/* SVG points: all of them when few, else the labelled and highlighted ones */}
            <g clipPath={`url(#${uid}-clip)`} className="anim-fade">
              {[...svgSet]
                .sort((a, b) => (hiSet.has(data[a].gene) ? 1 : 0) - (hiSet.has(data[b].gene) ? 1 : 0) || Math.abs(r.cls[a]) - Math.abs(r.cls[b]))
                .map((i) => {
                  const hi = hiSet.has(data[i].gene)
                  const big = hi || labelled.includes(i)
                  const x = pos.px[i]
                  const y = pos.py[i]
                  if (capped(i))
                    return <path key={i} d={`M${x},${y - 1}l4,7h-8z`} fill={colorOf(i)} stroke="var(--surface)" strokeWidth={0.8} />
                  return (
                    <circle
                      key={i}
                      cx={x}
                      cy={y}
                      r={big ? 3.3 : r.cls[i] ? 2.4 : 1.8}
                      fill={colorOf(i)}
                      fillOpacity={big ? 0.95 : r.cls[i] ? 0.75 : 0.35}
                      stroke={big ? 'var(--surface)' : 'none'}
                      strokeWidth={1}
                    />
                  )
                })}
            </g>

            {/* threshold captions */}
            <g pointerEvents="none" className="text-[10.5px]">
              <text x={x1 - 4} y={sy(yCut) - 5} textAnchor="end" className="num fill-fg-3" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}>
                FDR {fdrPct}
                {yMetric === 'p' && r.pCut > 0 ? ` · p ≤ ${sciP(r.pCut, nf)}` : ''}
              </text>
            </g>

            {/* counts per side */}
            <g pointerEvents="none">
              <g transform={`translate(${x0 + 8},${y0 + 4})`}>
                <rect width={labelW(`${nf.int(r.down)} down`, 11, 600) + 20} height={20} rx={6} fill="color-mix(in oklab, var(--blue) 12%, var(--surface))" stroke="color-mix(in oklab, var(--blue) 35%, var(--border))" />
                <path d="M8,8l3.5,5l3.5,-5z" fill="var(--blue)" />
                <text x={19} y={14} className="num fill-fg text-[11px] font-semibold">
                  {nf.int(r.down)} <tspan className="fill-fg-2 font-medium">down</tspan>
                </text>
              </g>
              <g transform={`translate(${x1 - 8 - (labelW(`${nf.int(r.up)} up`, 11, 600) + 20)},${y0 + 4})`}>
                <rect width={labelW(`${nf.int(r.up)} up`, 11, 600) + 20} height={20} rx={6} fill="color-mix(in oklab, var(--red) 12%, var(--surface))" stroke="color-mix(in oklab, var(--red) 35%, var(--border))" />
                <path d="M8,13l3.5,-5l3.5,5z" fill="var(--red)" />
                <text x={19} y={14} className="num fill-fg text-[11px] font-semibold">
                  {nf.int(r.up)} <tspan className="fill-fg-2 font-medium">up</tspan>
                </text>
              </g>
            </g>

            {/* labels with leaders */}
            <g pointerEvents="none">
              {placed.map((l) => {
                const i = labelled[l.i]
                return (
                  <g key={i}>
                    {l.leader && <line x1={l.leader[0]} y1={l.leader[1]} x2={l.leader[2]} y2={l.leader[3]} stroke="var(--fg-3)" strokeWidth={0.9} />}
                    <text
                      x={l.x + l.w / 2}
                      y={l.y + 10.5}
                      textAnchor="middle"
                      className="fill-fg text-[11px] font-semibold italic"
                      style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
                    >
                      {data[i].gene}
                    </text>
                  </g>
                )
              })}
            </g>

            {/* hover */}
            {hp && hover != null && (
              <g pointerEvents="none">
                <line x1={pos.px[hover]} x2={pos.px[hover]} y1={pos.py[hover]} y2={y1} stroke="var(--fg-3)" strokeDasharray="1 3" />
                <line x1={x0} x2={pos.px[hover]} y1={pos.py[hover]} y2={pos.py[hover]} stroke="var(--fg-3)" strokeDasharray="1 3" />
                <circle cx={pos.px[hover]} cy={pos.py[hover]} r={4.5} fill={colorOf(hover)} stroke="var(--surface)" strokeWidth={1.5} />
                <circle cx={pos.px[hover]} cy={pos.py[hover]} r={8.5} fill="none" stroke={colorOf(hover)} strokeOpacity={0.55} />
              </g>
            )}
          </svg>
        </>
      )}

      {W > 0 && hp && hover != null && (
        <SciTip
          x={pos.px[hover]}
          y={pos.py[hover]}
          W={W}
          width={206}
          title={<span className="italic">{hp.gene}</span>}
          subtitle={
            <span className="inline-flex items-center gap-1" style={{ color: r.cls[hover] ? colorOf(hover) : undefined }}>
              {callName(r.cls[hover])}
            </span>
          }
          rows={[
            { label: 'log₂ fold change', value: (hp.log2fc > 0 ? '+' : '') + nf.fixed(hp.log2fc, 2), sub: `×${nf.fixed(2 ** hp.log2fc, hp.log2fc < -3.3 ? 3 : 2)}` },
            { label: 'p', value: sciP(hp.p, nf) },
            { label: 'q (FDR)', value: sciP(r.q[hover], nf) },
            ...(hp.baseMean != null ? [{ label: 'Base mean', value: nf.int(Math.round(hp.baseMean)) }] : []),
          ]}
          foot={hp.id || hiSet.has(hp.gene) ? [hp.id, hiSet.has(hp.gene) ? highlight?.label : null].filter(Boolean).join(' · ') : undefined}
        />
      )}

      <ChartDataTable
        caption={`${label}. The ${tableRows.length} most significant called genes.`}
        columns={[
          { key: 'gene', label: 'Gene' },
          { key: 'log2fc', label: 'log₂ fold change', format: (v) => nf.fixed(v as number, 2) },
          { key: 'p', label: 'p', format: (v) => sciP(v as number, nf) },
          { key: 'q', label: 'q (FDR)', format: (v) => sciP(v as number, nf) },
          { key: 'call', label: 'Call' },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
