import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, FOCUS_RING, SCI_COLORS, SciTip, sciFormat } from './parts'
import { divergingCss, divergingGradient, divergingRgb, labelW, prepCanvas } from './science-c-util'
import { clamp, quantile, scaleLinear } from './util'

export type Linkage = 'average' | 'complete' | 'single' | 'ward'
export type DistanceMetric = 'euclidean' | 'correlation'

export interface HclustOptions {
  linkage?: Linkage
  metric?: DistanceMetric
  /**
   * 'tree': R's order (left branch first, as `hclust()$order`). 'tight' (default): at every merge
   * the two branches are flipped so the leaves meeting at the seam are as similar as possible
   * (a Gruvaeus–Wainer style ordering; same tree, smoother heatmap).
   */
  leafOrder?: 'tight' | 'tree'
}

export interface HclustResult {
  /** R-style merge matrix: negative = singleton −(index + 1), positive = the merge made at that (1-based) step. */
  merge: [number, number][]
  /** Merge heights, non-decreasing for these linkages. */
  height: number[]
  /** Leaf order, 0-based indices. */
  order: number[]
  /** Leaves under each merge (0-based indices), in drawing order. */
  members: number[][]
}

export interface HeatmapAnnotation {
  /** Track name, e.g. "Condition". */
  label: string
  /** One category per column. */
  values: string[]
  /** Category → colour; missing ones take the collection palette. */
  colors?: Record<string, string>
}

export interface ClusteredHeatmapProps {
  /** rows × columns, e.g. genes × samples. */
  matrix: number[][]
  rowLabels: string[]
  colLabels: string[]
  /** Categorical strips above the columns (tissue, condition, batch…). */
  colAnnotations?: HeatmapAnnotation[]
  height?: number
  /** 'row' z-scores each row (centre and scale, as R `scale()` on rows) before clustering and colouring. */
  scale?: 'row' | 'none'
  linkage?: Linkage
  metric?: DistanceMetric
  leafOrder?: 'tight' | 'tree'
  clusterRows?: boolean
  clusterCols?: boolean
  /** Colour limits (symmetric about `center`); defaults to the 99th percentile of |value − center|. */
  limit?: number
  /** Value at the neutral colour; 0 for z-scores, the matrix mean otherwise. */
  center?: number
  /** Legend title for the colour bar. */
  valueLabel?: string
  /** Italicise row labels (gene symbols). */
  italicRows?: boolean
  rowName?: string
  colName?: string
  formatValue?: (v: number) => string
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description of the matrix. */
  ariaLabel?: string
  className?: string
}

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/** Row z-scores: (x − mean) / sd with the n − 1 sd, as R `t(scale(t(x)))`. Constant rows become 0. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function zScoreRows(matrix: number[][]) {
  return matrix.map((row) => {
    const n = row.length
    const m = row.reduce((a, b) => a + b, 0) / n
    const s = Math.sqrt(row.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1))
    return row.map((v) => (s > 0 ? (v - m) / s : 0))
  })
}

/** Condensed pairwise distances between rows (upper triangle, row-major, as R `dist`). */
function distances(rows: number[][], metric: DistanceMetric) {
  const n = rows.length
  const D = new Float64Array(n * n)
  const prep =
    metric === 'correlation'
      ? rows.map((r) => {
          const m = r.reduce((a, b) => a + b, 0) / r.length
          const c = r.map((v) => v - m)
          const s = Math.sqrt(c.reduce((a, b) => a + b * b, 0)) || 1
          return c.map((v) => v / s)
        })
      : rows
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = prep[i]
      const b = prep[j]
      let s = 0
      if (metric === 'correlation') {
        for (let k = 0; k < a.length; k++) s += a[k] * b[k]
        s = 1 - s
      } else {
        for (let k = 0; k < a.length; k++) s += (a[k] - b[k]) ** 2
        s = Math.sqrt(s)
      }
      D[i * n + j] = D[j * n + i] = s
    }
  return D
}

/**
 * Agglomerative hierarchical clustering of the rows of `matrix` with Lance–Williams updates and a
 * nearest-neighbour cache (≈ O(n²) typical). Linkages: single, complete, average (UPGMA) and
 * Ward (Ward's minimum variance on Euclidean distances = R `hclust(method = "ward.D2")`).
 * Metrics: Euclidean, or correlation distance 1 − r (Pearson). Heights and merges match R `hclust`.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function hclust(matrix: number[][], { linkage = 'average', metric = 'euclidean', leafOrder = 'tight' }: HclustOptions = {}): HclustResult {
  const n = matrix.length
  if (n === 0) return { merge: [], height: [], order: [], members: [] }
  if (n === 1) return { merge: [], height: [], order: [0], members: [] }
  const D = distances(matrix, metric)
  const ward = linkage === 'ward'
  if (ward) for (let i = 0; i < D.length; i++) D[i] *= D[i]
  const size = new Array<number>(n).fill(1)
  const label = Array.from({ length: n }, (_, i) => -(i + 1)) // R label of the cluster held in slot i
  const active = new Uint8Array(n).fill(1)
  const nn = new Int32Array(n)
  const nnd = new Float64Array(n)
  const findNN = (i: number) => {
    let best = -1
    let bd = Infinity
    for (let j = 0; j < n; j++) {
      if (j === i || !active[j]) continue
      const d = D[i * n + j]
      if (d < bd) {
        bd = d
        best = j
      }
    }
    nn[i] = best
    nnd[i] = bd
  }
  for (let i = 0; i < n; i++) findNN(i)

  const merge: [number, number][] = []
  const height: number[] = []
  const seq: number[][] = Array.from({ length: n }, (_, i) => [i]) // leaf sequence per slot
  const members: number[][] = []
  const tight = leafOrder === 'tight'
  // original leaf-to-leaf distances (unsquared) for the seam test
  const D0 = tight ? D.slice() : D
  const leafD = (a: number, b: number) => (ward ? Math.sqrt(D0[a * n + b]) : D0[a * n + b])

  for (let step = 0; step < n - 1; step++) {
    let a = -1
    let bd = Infinity
    for (let i = 0; i < n; i++) if (active[i] && nnd[i] < bd) {
      bd = nnd[i]
      a = i
    }
    let b = nn[a]
    if (b < a) [a, b] = [b, a]
    const dab = D[a * n + b]
    const na = size[a]
    const nb = size[b]
    // Lance–Williams update into slot a
    for (let k = 0; k < n; k++) {
      if (!active[k] || k === a || k === b) continue
      const dak = D[a * n + k]
      const dbk = D[b * n + k]
      let d: number
      if (linkage === 'single') d = Math.min(dak, dbk)
      else if (linkage === 'complete') d = Math.max(dak, dbk)
      else if (linkage === 'average') d = (na * dak + nb * dbk) / (na + nb)
      else {
        const nk = size[k]
        d = ((na + nk) * dak + (nb + nk) * dbk - nk * dab) / (na + nb + nk)
      }
      D[a * n + k] = D[k * n + a] = d
    }
    // R merge row: singletons first (by index), then clusters by step
    const la = label[a]
    const lb = label[b]
    const pair: [number, number] = la < 0 && lb < 0 ? (Math.abs(la) < Math.abs(lb) ? [la, lb] : [lb, la]) : la < 0 ? [la, lb] : lb < 0 ? [lb, la] : la < lb ? [la, lb] : [lb, la]
    merge.push(pair)
    height.push(ward ? Math.sqrt(Math.max(0, dab)) : dab)
    // leaf sequences: R order puts merge[,1] first
    const first = pair[0] === la ? seq[a] : seq[b]
    const second = pair[0] === la ? seq[b] : seq[a]
    let joined: number[]
    if (tight && first.length + second.length > 2) {
      const opts = [
        [first, second],
        [[...first].reverse(), second],
        [first, [...second].reverse()],
        [[...first].reverse(), [...second].reverse()],
      ]
      let bi = 0
      let bv = Infinity
      opts.forEach(([p, q], i) => {
        const v = leafD(p[p.length - 1], q[0])
        if (v < bv - 1e-12) {
          bv = v
          bi = i
        }
      })
      joined = [...opts[bi][0], ...opts[bi][1]]
    } else joined = [...first, ...second]
    seq[a] = joined
    members.push(joined)
    size[a] = na + nb
    label[a] = step + 1
    active[b] = 0
    // refresh nearest neighbours
    findNN(a)
    for (let k = 0; k < n; k++) {
      if (!active[k] || k === a) continue
      if (nn[k] === a || nn[k] === b) findNN(k)
      else if (D[k * n + a] < nnd[k]) {
        nn[k] = a
        nnd[k] = D[k * n + a]
      }
    }
  }
  const root = members[members.length - 1]
  return { merge, height, order: root, members }
}

/** Long-format rows (one per cell) with the raw value and the row z-score, for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function clusteredHeatmapToRows(matrix: number[][], rowLabels: string[], colLabels: string[]) {
  const z = zScoreRows(matrix)
  return matrix.flatMap((row, i) => row.map((v, j) => ({ row: rowLabels[i], col: colLabels[j], value: v, z: z[i][j] })))
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

type Sel = { axis: 'row' | 'col'; node: number } | null

/** Dendrogram geometry: one elbow per merge, in leaf-position units and heights. */
function dendro(h: HclustResult, leafPos: number[]) {
  const n = leafPos.length
  const nodePos: number[] = []
  const nodeH: number[] = []
  const at = (lab: number) => (lab < 0 ? leafPos[-lab - 1] : nodePos[lab - 1])
  const hAt = (lab: number) => (lab < 0 ? 0 : nodeH[lab - 1])
  const elbows = h.merge.map(([l, r], s) => {
    const pl = at(l)
    const pr = at(r)
    nodePos[s] = (pl + pr) / 2
    nodeH[s] = h.height[s]
    return { s, pl, pr, hl: hAt(l), hr: hAt(r), h: h.height[s], kids: [l, r] as const }
  })
  return { elbows, n }
}

const LEG_W = 132
const DEND = 58
const STRIP = 10

/**
 * Clustered heatmap: a matrix (e.g. genes × samples) with hierarchical clustering of rows and
 * columns (`hclust`: average, complete, single or Ward linkage on Euclidean or correlation
 * distance), dendrograms on the top and left, optional row z-scoring, a diverging colour bar
 * (blue ↔ surface ↔ red), categorical column annotation strips with legends, and a crosshair
 * readout. Data: `matrix[row][col]`, `rowLabels`, `colLabels`, optional `colAnnotations`.
 *
 * Above 3,000 cells the cells draw to a DPR canvas. Pointer, touch and keyboard: hover or tap a cell
 * for row, column, value and z; click a dendrogram branch to highlight that cluster (click again or
 * Esc to clear); focus the chart and use the arrow keys to move cell by cell. Comfortable to
 * ~1,000 rows × 200 columns (clustering cost grows with rows²).
 */
export function ClusteredHeatmap({
  matrix,
  rowLabels,
  colLabels,
  colAnnotations = [],
  height = 560,
  scale = 'row',
  linkage = 'average',
  metric = 'euclidean',
  leafOrder = 'tight',
  clusterRows = true,
  clusterCols = true,
  limit,
  center,
  valueLabel,
  italicRows = true,
  rowName = 'Gene',
  colName = 'Sample',
  formatValue,
  locale,
  ariaLabel,
  className,
}: ClusteredHeatmapProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const legendRef = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const nf = sciFormat(locale)
  const fv = formatValue ?? ((v: number) => nf.fixed(v, 2))
  const { theme } = useTheme()
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null)
  const [sel, setSel] = useState<Sel>(null)
  const [hoverNode, setHoverNode] = useState<Sel>(null)

  const nR = matrix.length
  const nC = matrix[0]?.length ?? 0
  const z = useMemo(() => zScoreRows(matrix), [matrix])
  const shown = scale === 'row' ? z : matrix
  const ctr = center ?? (scale === 'row' ? 0 : matrix.flat().reduce((a, b) => a + b, 0) / Math.max(1, nR * nC))
  const lim = useMemo(() => {
    if (limit) return limit
    const dev = shown.flat().map((v) => Math.abs(v - ctr)).sort((a, b) => a - b)
    const q = quantile(dev, 0.99) || 1
    const step = q > 4 ? 1 : 0.5
    return Math.max(step, Math.round(q / step) * step)
  }, [shown, ctr, limit])

  const rowTree = useMemo(() => (clusterRows && nR > 1 ? hclust(shown, { linkage, metric, leafOrder }) : null), [shown, clusterRows, linkage, metric, leafOrder, nR])
  const colTree = useMemo(() => {
    if (!clusterCols || nC < 2) return null
    const t = shown[0].map((_, j) => shown.map((r) => r[j]))
    return hclust(t, { linkage, metric, leafOrder })
  }, [shown, clusterCols, linkage, metric, leafOrder, nC])
  const rowOrder = useMemo(() => rowTree?.order ?? matrix.map((_, i) => i), [rowTree, matrix])
  const colOrder = useMemo(() => colTree?.order ?? (matrix[0] ?? []).map((_, j) => j), [colTree, matrix])
  const rowPos = useMemo(() => {
    const p = new Array<number>(nR)
    rowOrder.forEach((r, k) => (p[r] = k))
    return p
  }, [rowOrder, nR])
  const colPos = useMemo(() => {
    const p = new Array<number>(nC)
    colOrder.forEach((c, k) => (p[c] = k))
    return p
  }, [colOrder, nC])

  /* annotation palettes */
  const tracks = useMemo(
    () =>
      colAnnotations.map((a) => {
        const cats = [...new Set(a.values)]
        const color = new Map(cats.map((c, i) => [c, a.colors?.[c] ?? SCI_COLORS[i % SCI_COLORS.length]]))
        return { ...a, cats, color }
      }),
    [colAnnotations],
  )

  /* layout */
  const rowLabW = Math.ceil(Math.max(...rowLabels.map((l) => labelW(l, 10.5))) + 10)
  const colLabH = Math.ceil(Math.max(...colLabels.map((l) => labelW(l, 10.5))) + 10)
  const showLegend = W >= 420
  const dl = rowTree ? DEND : 0
  const dt = colTree ? DEND : 0
  const gx0 = dl + 6
  const gx1 = Math.max(gx0 + nC * 3, W - rowLabW - (showLegend ? LEG_W : 0))
  const stripsH = tracks.length ? tracks.length * (STRIP + 2) + 4 : 0
  const gy0 = dt + 6 + stripsH
  const gy1 = Math.max(gy0 + nR * 3, height - colLabH)
  const cw = (gx1 - gx0) / Math.max(1, nC)
  const ch = (gy1 - gy0) / Math.max(1, nR)
  const inset = cw >= 6 && ch >= 6 ? 0.5 : 0
  const useCanvas = nR * nC > 3000

  const color = (v: number) => divergingCss((v - ctr) / lim)

  /* canvas cells */
  useEffect(() => {
    const cv = canvas.current
    if (!cv || !useCanvas || !W) return
    const ctx = prepCanvas(cv, gx1 - gx0, gy1 - gy0)
    if (!ctx) return
    const ramp = divergingRgb(cv)
    for (let i = 0; i < nR; i++)
      for (let j = 0; j < nC; j++) {
        const [r, g, b] = ramp((shown[i][j] - ctr) / lim)
        ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`
        ctx.fillRect(colPos[j] * cw, rowPos[i] * ch, cw + 0.3, ch + 0.3)
      }
  }, [useCanvas, W, theme, shown, ctr, lim, rowPos, colPos, cw, ch, gx0, gx1, gy0, gy1, nR, nC])

  /* dendrograms */
  const rowD = useMemo(() => (rowTree ? dendro(rowTree, rowPos) : null), [rowTree, rowPos])
  const colD = useMemo(() => (colTree ? dendro(colTree, colPos) : null), [colTree, colPos])
  const subtree = (t: HclustResult, s: number) => {
    const out = new Set<number>([s])
    const walk = (k: number) => {
      for (const c of t.merge[k]) if (c > 0) {
        out.add(c - 1)
        walk(c - 1)
      }
    }
    walk(s)
    return out
  }
  const selSet = useMemo(() => {
    const t = sel?.axis === 'row' ? rowTree : sel?.axis === 'col' ? colTree : null
    return sel && t ? { nodes: subtree(t, sel.node), leaves: new Set(t.members[sel.node]) } : null
  }, [sel, rowTree, colTree])

  const rowIn = (r: number) => !selSet || sel?.axis !== 'row' || selSet.leaves.has(r)
  const colIn = (c: number) => !selSet || sel?.axis !== 'col' || selSet.leaves.has(c)

  const locate = (mx: number, my: number) => {
    if (mx < gx0 || mx > gx1 || my < gy0 || my > gy1) return null
    const ci = clamp(Math.floor((mx - gx0) / cw), 0, nC - 1)
    const ri = clamp(Math.floor((my - gy0) / ch), 0, nR - 1)
    return { r: rowOrder[ri], c: colOrder[ci] }
  }

  const label = ariaLabel ?? `Clustered heatmap of ${nR} ${rowName.toLowerCase()}s by ${nC} ${colName.toLowerCase()}s, ${linkage} linkage${scale === 'row' ? ', row z-scores' : ''}`
  const legendTitle = valueLabel ?? (scale === 'row' ? 'Row z-score' : 'Value')

  /* cluster readout */
  const clusterInfo = useMemo(() => {
    const s = sel ?? hoverNode
    if (!s) return null
    const t = s.axis === 'row' ? rowTree : colTree
    if (!t) return null
    const leaves = t.members[s.node]
    const names = leaves.map((k) => (s.axis === 'row' ? rowLabels[k] : colLabels[k]))
    let means: { cat: string; color: string; v: number }[] = []
    if (s.axis === 'row' && tracks[0]) {
      const tr = tracks[0]
      means = tr.cats.map((cat) => {
        let sum = 0
        let cnt = 0
        leaves.forEach((r) => tr.values.forEach((v, j) => v === cat && ((sum += shown[r][j]), cnt++)))
        return { cat, color: tr.color.get(cat)!, v: cnt ? sum / cnt : NaN }
      })
    }
    const d = s.axis === 'row' ? rowD : colD
    const e = d!.elbows[s.node]
    return { s, leaves, names, means, h: t.height[s.node], e }
  }, [sel, hoverNode, rowTree, colTree, rowLabels, colLabels, tracks, shown, rowD, colD])

  const hOfRow = (hgt: number) => (rowTree ? scaleLinear([0, rowTree.height[rowTree.height.length - 1] || 1], [gx0 - 3, 2]) : () => 0)(hgt)
  const hOfCol = (hgt: number) => (colTree ? scaleLinear([0, colTree.height[colTree.height.length - 1] || 1], [dt + 2, 2]) : () => 0)(hgt)

  const tipRows = hover
    ? [
        { label: scale === 'row' ? 'Value' : legendTitle, value: fv(matrix[hover.r][hover.c]) },
        { label: 'Row z-score', value: (z[hover.r][hover.c] > 0 ? '+' : '') + nf.fixed(z[hover.r][hover.c], 2) },
        ...tracks.map((t) => ({ label: t.label, value: t.values[hover.c], color: t.color.get(t.values[hover.c]) })),
      ]
    : []

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (!hover && !sel) return
          e.preventDefault()
          setHover(null)
          return setSel(null)
        }
        const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]
        if (!d) return
        e.preventDefault()
        const cur = hover ? { ri: rowPos[hover.r], ci: colPos[hover.c] } : { ri: 0, ci: 0 }
        const ri = hover ? clamp(cur.ri + d[0], 0, nR - 1) : 0
        const ci = hover ? clamp(cur.ci + d[1], 0, nC - 1) : 0
        setHover({ r: rowOrder[ri], c: colOrder[ci] })
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <>
          {useCanvas && <canvas ref={canvas} aria-hidden className="anim-fade pointer-events-none absolute" style={{ left: gx0, top: gy0, width: gx1 - gx0, height: gy1 - gy0 }} />}
          <svg
            width={W}
            height={height}
            className="absolute inset-0 block overflow-visible"
            style={{ touchAction: 'pan-y' }}
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              const hit = locate(e.clientX - r.left, e.clientY - r.top)
              if (hit) setHover(hit)
            }}
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse' && !(e.buttons > 0)) return
              const r = e.currentTarget.getBoundingClientRect()
              setHover(locate(e.clientX - r.left, e.clientY - r.top))
            }}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
          >
            {/* cells */}
            {!useCanvas && (
              <g className="anim-fade">
                {matrix.map((row, i) =>
                  row.map((_, j) => (
                    <rect
                      key={`${i}-${j}`}
                      x={gx0 + colPos[j] * cw + inset}
                      y={gy0 + rowPos[i] * ch + inset}
                      width={Math.max(0.5, cw - inset * 2)}
                      height={Math.max(0.5, ch - inset * 2)}
                      rx={cw > 10 && ch > 10 ? 1.5 : 0}
                      fill={color(shown[i][j])}
                    />
                  )),
                )}
              </g>
            )}

            {/* dim outside the selected cluster */}
            {selSet && sel && (
              <g pointerEvents="none">
                {sel.axis === 'row'
                  ? rowOrder.map((r, k) => (rowIn(r) ? null : <rect key={r} x={gx0} y={gy0 + k * ch} width={gx1 - gx0} height={ch} fill="var(--surface)" fillOpacity={0.72} />))
                  : colOrder.map((c, k) => (colIn(c) ? null : <rect key={c} x={gx0 + k * cw} y={gy0} width={cw} height={gy1 - gy0} fill="var(--surface)" fillOpacity={0.72} />))}
                {(() => {
                  const ps = [...selSet.leaves].map((l) => (sel.axis === 'row' ? rowPos[l] : colPos[l]))
                  const a = Math.min(...ps)
                  const b = Math.max(...ps) + 1
                  return sel.axis === 'row' ? (
                    <rect x={gx0 - 1} y={gy0 + a * ch - 1} width={gx1 - gx0 + 2} height={(b - a) * ch + 2} fill="none" stroke="var(--fg)" strokeWidth={1.5} rx={2} />
                  ) : (
                    <rect x={gx0 + a * cw - 1} y={gy0 - 1} width={(b - a) * cw + 2} height={gy1 - gy0 + 2} fill="none" stroke="var(--fg)" strokeWidth={1.5} rx={2} />
                  )
                })()}
              </g>
            )}

            {/* annotation strips */}
            {tracks.map((t, ti) => {
              const y = dt + 6 + ti * (STRIP + 2)
              return (
                <g key={t.label}>
                  {t.values.map((v, j) => (
                    <rect key={j} x={gx0 + colPos[j] * cw + inset} y={y} width={Math.max(0.5, cw - inset * 2)} height={STRIP} fill={t.color.get(v)} fillOpacity={colIn(j) ? 0.9 : 0.25} />
                  ))}
                  <text x={gx1 + 6} y={y + 8} className="fill-fg-3 text-[10px] font-medium">
                    {t.label}
                  </text>
                </g>
              )
            })}

            {/* row dendrogram (left) */}
            {rowD && (
              <g>
                {rowD.elbows.map((e) => {
                  const yl = gy0 + (e.pl + 0.5) * ch
                  const yr = gy0 + (e.pr + 0.5) * ch
                  const xh = hOfRow(e.h)
                  const d = `M${hOfRow(e.hl)},${yl}H${xh}V${yr}H${hOfRow(e.hr)}`
                  const on = sel?.axis === 'row' && selSet?.nodes.has(e.s)
                  const hv = hoverNode?.axis === 'row' && hoverNode.node === e.s
                  return (
                    <g key={e.s}>
                      <path d={d} fill="none" stroke={on ? 'var(--accent)' : hv ? 'var(--fg)' : 'var(--fg-3)'} strokeWidth={on || hv ? 1.6 : 1} />
                      <path
                        d={`M${xh},${yl}V${yr}`}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={9}
                        className="cursor-pointer"
                        onPointerEnter={() => setHoverNode({ axis: 'row', node: e.s })}
                        onPointerLeave={() => setHoverNode(null)}
                        onClick={() => setSel(sel?.axis === 'row' && sel.node === e.s ? null : { axis: 'row', node: e.s })}
                      />
                    </g>
                  )
                })}
              </g>
            )}

            {/* column dendrogram (top) */}
            {colD && (
              <g>
                {colD.elbows.map((e) => {
                  const xl = gx0 + (e.pl + 0.5) * cw
                  const xr = gx0 + (e.pr + 0.5) * cw
                  const yh = hOfCol(e.h)
                  const d = `M${xl},${hOfCol(e.hl)}V${yh}H${xr}V${hOfCol(e.hr)}`
                  const on = sel?.axis === 'col' && selSet?.nodes.has(e.s)
                  const hv = hoverNode?.axis === 'col' && hoverNode.node === e.s
                  return (
                    <g key={e.s}>
                      <path d={d} fill="none" stroke={on ? 'var(--accent)' : hv ? 'var(--fg)' : 'var(--fg-3)'} strokeWidth={on || hv ? 1.6 : 1} />
                      <path
                        d={`M${xl},${yh}H${xr}`}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={9}
                        className="cursor-pointer"
                        onPointerEnter={() => setHoverNode({ axis: 'col', node: e.s })}
                        onPointerLeave={() => setHoverNode(null)}
                        onClick={() => setSel(sel?.axis === 'col' && sel.node === e.s ? null : { axis: 'col', node: e.s })}
                      />
                    </g>
                  )
                })}
              </g>
            )}

            {/* labels */}
            <g pointerEvents="none">
              {rowOrder.map((r, k) => (
                <text
                  key={r}
                  x={gx1 + 6}
                  y={gy0 + (k + 0.5) * ch + 3.6}
                  className={cn('text-[10.5px]', italicRows && 'italic', hover?.r === r ? 'fill-fg font-semibold' : rowIn(r) ? 'fill-fg-2' : 'fill-fg-4')}
                >
                  {ch >= 7 || hover?.r === r ? rowLabels[r] : ''}
                </text>
              ))}
              {colOrder.map((c, k) => (
                <text
                  key={c}
                  transform={`translate(${gx0 + (k + 0.5) * cw + 3.5},${gy1 + 6}) rotate(90)`}
                  className={cn('num text-[10.5px]', hover?.c === c ? 'fill-fg font-semibold' : colIn(c) ? 'fill-fg-2' : 'fill-fg-4')}
                >
                  {cw >= 7 || hover?.c === c ? colLabels[c] : ''}
                </text>
              ))}
            </g>

            {/* crosshair */}
            {hover && (
              <g pointerEvents="none">
                <rect x={gx0} y={gy0 + rowPos[hover.r] * ch} width={gx1 - gx0} height={ch} fill="none" stroke="var(--fg)" strokeOpacity={0.35} />
                <rect x={gx0 + colPos[hover.c] * cw} y={gy0} width={cw} height={gy1 - gy0} fill="none" stroke="var(--fg)" strokeOpacity={0.35} />
                <rect x={gx0 + colPos[hover.c] * cw - 0.5} y={gy0 + rowPos[hover.r] * ch - 0.5} width={cw + 1} height={ch + 1} fill="none" stroke="var(--fg)" strokeWidth={2} rx={1.5} />
              </g>
            )}
          </svg>

          {showLegend && (
            <div ref={legendRef} className="pointer-events-none absolute flex flex-col gap-3 text-[10.5px] text-fg-3" style={{ left: W - LEG_W + 14, top: gy0, width: LEG_W - 14 }}>
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-fg-2">{legendTitle}</div>
                <div className="flex gap-2">
                  <div className="w-2.5 rounded-[3px] ring-1 ring-border" style={{ height: 96, background: divergingGradient('to top') }} />
                  <div className="num relative" style={{ height: 96 }}>
                    {[lim, lim / 2, 0, -lim / 2, -lim].map((t, i) => (
                      <span key={i} className="absolute left-0 -translate-y-1/2 whitespace-nowrap" style={{ top: (i / 4) * 96 }}>
                        {scale === 'row' ? (t > 0 ? '+' : t < 0 ? '−' : '') + nf.str(Math.abs(t)) : nf.str(+(ctr + t).toFixed(2))}
                      </span>
                    ))}
                  </div>
                </div>
                {hover && <div className="num mt-1 text-fg-2">{(shown[hover.r][hover.c] > 0 ? '+' : '') + nf.fixed(shown[hover.r][hover.c], 2)}</div>}
              </div>
              {tracks.map((t) => (
                <div key={t.label}>
                  <div className="mb-1 text-[11px] font-medium text-fg-2">{t.label}</div>
                  <div className="flex flex-col gap-[3px]">
                    {t.cats.map((c) => (
                      <span key={c} className="flex items-center gap-1.5 text-fg-2">
                        <span className="size-2.5 rounded-[2px]" style={{ background: t.color.get(c) }} />
                        <span className="truncate">{c}</span>
                        <span className="num ml-auto text-fg-4">{t.values.filter((v) => v === c).length}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              <div className="border-t border-border pt-1.5 leading-snug text-fg-4">
                {linkage === 'ward' ? 'Ward' : linkage[0].toUpperCase() + linkage.slice(1)} linkage · {metric === 'correlation' ? '1 − r' : 'Euclidean'}
              </div>
            </div>
          )}
          {showLegend && <ExportMirror target={legendRef} />}
        </>
      )}

      {W > 0 && hover && (
        <SciTip
          x={gx0 + (colPos[hover.c] + 1) * cw}
          y={gy0 + (rowPos[hover.r] + 0.5) * ch}
          W={W - (showLegend ? LEG_W : 0)}
          width={196}
          title={<span className={italicRows ? 'italic' : undefined}>{rowLabels[hover.r]}</span>}
          subtitle={colLabels[hover.c]}
          rows={tipRows}
        />
      )}

      {W > 0 && !hover && clusterInfo && (
        <SciTip
          {...(() => {
            const ps = clusterInfo.leaves.map((l) => (clusterInfo.s.axis === 'row' ? rowPos[l] : colPos[l]))
            const a = Math.min(...ps)
            const b = Math.max(...ps) + 1
            if (clusterInfo.s.axis === 'col') return { x: gx0 + b * cw - 10, y: gy0 + 8, anchor: 'top' as const, side: 'right' as const }
            const above = gy0 + a * ch > 150
            return { x: gx0 - 14, y: above ? gy0 + a * ch - 6 : gy0 + b * ch + 6, anchor: above ? ('bottom' as const) : ('top' as const), side: 'right' as const }
          })()}
          W={W - (showLegend ? LEG_W : 0)}
          width={204}
          title={`Cluster of ${clusterInfo.leaves.length} ${(clusterInfo.s.axis === 'row' ? rowName : colName).toLowerCase()}s`}
          subtitle={`h ${nf.fixed(clusterInfo.h, 2)}`}
          rows={
            clusterInfo.means.length
              ? clusterInfo.means.map((m) => ({ label: `Mean in ${m.cat}`, value: (m.v > 0 ? '+' : '') + nf.fixed(m.v, 2), color: m.color }))
              : [{ label: 'Merge height', value: nf.fixed(clusterInfo.h, 3) }]
          }
          foot={
            <span className={clusterInfo.s.axis === 'row' && italicRows ? 'italic' : undefined}>
              {clusterInfo.names.slice(0, 8).join(', ')}
              {clusterInfo.names.length > 8 ? ` +${clusterInfo.names.length - 8}` : ''}
              {!sel && <span className="not-italic text-fg-4"> · click to highlight</span>}
            </span>
          }
        />
      )}

      <ChartDataTable
        caption={`${label}. Rows and columns in clustered order.`}
        columns={[{ key: 'row', label: rowName }, ...colOrder.map((c) => ({ key: `c${c}`, label: colLabels[c], format: (v: unknown) => fv(v as number) }))]}
        rows={rowOrder.map((r) => ({ row: rowLabels[r], ...Object.fromEntries(colOrder.map((c) => [`c${c}`, matrix[r][c]])) }))}
      />
    </figure>
  )
}
