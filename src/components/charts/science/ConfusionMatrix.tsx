import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, FOCUS_RING, SciTip, sciFormat, Sym, usePlotPointer } from './parts'
import { clamp } from './util'

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/** Builds a K×K count matrix (rows actual, columns predicted) from raw (actual, predicted) pairs. Unknown labels are appended in order of appearance. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function confusionFromPairs(pairs: readonly (readonly [string, string])[], classes: string[] = []) {
  const cls = [...classes]
  const index = new Map(cls.map((c, i) => [c, i]))
  const idx = (c: string) => {
    let i = index.get(c)
    if (i == null) {
      i = cls.length
      cls.push(c)
      index.set(c, i)
    }
    return i
  }
  const coded = pairs.map(([a, p]) => [idx(a), idx(p)] as const)
  const matrix = cls.map(() => cls.map(() => 0))
  for (const [a, p] of coded) matrix[a][p]++
  return { classes: cls, matrix }
}

export interface ClassMetrics {
  /** TP / (TP + FP); 0 when nothing was predicted as the class (scikit-learn zero_division=0). */
  precision: number
  /** TP / (TP + FN); 0 for a class with no actual cases. */
  recall: number
  f1: number
  /** Actual cases (row sum). */
  support: number
  /** Predicted cases (column sum). */
  predicted: number
  tp: number
}

export interface ConfusionStats {
  n: number
  accuracy: number
  perClass: ClassMetrics[]
  macroPrecision: number
  macroRecall: number
  macroF1: number
  /** F1 averaged with support weights. */
  weightedF1: number
  /** Cohen's κ = (pₒ − pₑ) / (1 − pₑ). */
  kappa: number
}

/** Cohen's kappa of a square count matrix (scikit-learn `cohen_kappa_score`, unweighted). 0 for an empty or degenerate matrix. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function cohenKappa(m: number[][]) {
  const k = m.length
  let n = 0
  let diag = 0
  const rows = new Array<number>(k).fill(0)
  const cols = new Array<number>(k).fill(0)
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      const v = m[i]?.[j] ?? 0
      n += v
      rows[i] += v
      cols[j] += v
      if (i === j) diag += v
    }
  if (!n) return 0
  const po = diag / n
  let pe = 0
  for (let i = 0; i < k; i++) pe += (rows[i] * cols[i]) / (n * n)
  return 1 - pe > 1e-12 ? (po - pe) / (1 - pe) : po === 1 ? 1 : 0
}

/** Accuracy, per-class precision / recall / F1, macro and support-weighted averages and Cohen's κ (as scikit-learn's classification_report). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function confusionStats(m: number[][]): ConfusionStats {
  const k = m.length
  const cell = (i: number, j: number) => m[i]?.[j] ?? 0
  let n = 0
  let diag = 0
  const perClass: ClassMetrics[] = []
  for (let c = 0; c < k; c++) {
    let support = 0
    let predicted = 0
    for (let j = 0; j < k; j++) support += cell(c, j)
    for (let i = 0; i < k; i++) predicted += cell(i, c)
    const tp = cell(c, c)
    const precision = predicted ? tp / predicted : 0
    const recall = support ? tp / support : 0
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0
    perClass.push({ precision, recall, f1, support, predicted, tp })
    n += support
    diag += tp
  }
  const avg = (f: (c: ClassMetrics) => number) => (k ? perClass.reduce((s, c) => s + f(c), 0) / k : 0)
  return {
    n,
    accuracy: n ? diag / n : 0,
    perClass,
    macroPrecision: avg((c) => c.precision),
    macroRecall: avg((c) => c.recall),
    macroF1: avg((c) => c.f1),
    weightedF1: n ? perClass.reduce((s, c) => s + c.f1 * c.support, 0) / n : 0,
    kappa: cohenKappa(m),
  }
}

/** Normalises a count matrix: `row` divides by actual totals (recall view), `column` by predicted totals (precision view). Empty rows / columns stay 0. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function normalizeConfusion(m: number[][], by: 'none' | 'row' | 'column'): number[][] {
  const k = m.length
  if (by === 'none') return m.map((r) => r.slice(0, k).map((v) => v ?? 0))
  const tot = Array.from({ length: k }, (_, a) => {
    let s = 0
    for (let b = 0; b < k; b++) s += by === 'row' ? (m[a]?.[b] ?? 0) : (m[b]?.[a] ?? 0)
    return s
  })
  return Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => {
    const d = by === 'row' ? tot[i] : tot[j]
    return d ? (m[i]?.[j] ?? 0) / d : 0
  }))
}

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export interface ConfusionMatrixProps {
  /** Class names, in matrix order. */
  classes: string[]
  /** K×K counts, rows = actual class, columns = predicted class. */
  matrix?: number[][]
  /** Alternatively raw (actual, predicted) label pairs; used when `matrix` is absent. */
  pairs?: [string, string][]
  /** Cell values: counts, share of each actual class (row, = recall) or of each predicted class (column, = precision). */
  normalize?: 'none' | 'row' | 'column'
  height?: number
  /** Per-class recall, F1 and support on the right, precision along the bottom (default on). */
  showMargins?: boolean
  /** Accuracy, macro / weighted F1 and κ strip above the matrix (default on). */
  showSummary?: boolean
  /** In a 2×2 matrix, the class treated as positive for the TP / FP / FN / TN tags (default: the second class). */
  positiveClass?: string
  /** What is being classified, for the readout ("images", "tickets"). */
  unit?: string
  locale?: string
  ariaLabel?: string
  className?: string
}

/** One row per cell: actual, predicted, count, share of the actual class and of the predicted class (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function confusionMatrixToRows(classes: string[], matrix?: number[][], pairs?: [string, string][]) {
  const { classes: cls, matrix: m } = matrix ? { classes, matrix } : confusionFromPairs(pairs ?? [], classes)
  const row = normalizeConfusion(m, 'row')
  const col = normalizeConfusion(m, 'column')
  return cls.flatMap((a, i) => cls.map((p, j) => ({ actual: a, predicted: p, count: m[i]?.[j] ?? 0, ofActual: row[i][j], ofPredicted: col[i][j], correct: i === j })))
}

type Hover = { kind: 'cell'; r: number; c: number } | { kind: 'class'; i: number; axis: 'row' | 'col' }

const PAD_R = 6
const TITLE_W = 20
const MARGIN_W = { recall: 60, f1: 50, support: 54 }
const textW = (s: string, px = 11) => s.length * px * 0.58 + 4

/**
 * Confusion matrix as an annotated heatmap: correct predictions on the emphasised diagonal (accent),
 * confusions off it (red), each cell with its count and percentage. Normalise by row to read recall
 * per actual class, by column to read precision per predicted class. Margins give per-class recall,
 * F1 and support (right) and precision (bottom); the strip on top has accuracy, macro and weighted F1
 * and Cohen's κ. A 2×2 matrix gets TP / FP / FN / TN tags.
 * Data: `classes` plus a `matrix` of counts (rows actual, columns predicted) or raw `pairs`.
 *
 * Interaction: hover or tap a cell for the readout ("42 actual Cat predicted as Dog", shares of the
 * row, column and total); its row and column stay lit. Hover a class label or margin for that class's
 * metrics. Keyboard: focus the chart, arrows move between cells, Home / End jump along the row, Esc
 * clears. Comfortable from 2 to ~20 classes (numbers hide in cells narrower than 26 px).
 */
export function ConfusionMatrix({
  classes: classesProp,
  matrix: matrixProp,
  pairs,
  normalize = 'none',
  height = 520,
  showMargins = true,
  showSummary = true,
  positiveClass,
  unit = 'cases',
  locale,
  ariaLabel,
  className,
}: ConfusionMatrixProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const summaryRef = useRef<HTMLDivElement>(null)
  const nf = sciFormat(locale)
  const [hover, setHover] = useState<Hover | null>(null)

  const { classes, matrix } = useMemo(() => {
    if (matrixProp) {
      const k = classesProp.length
      return { classes: classesProp, matrix: Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => Math.max(0, Number(matrixProp[i]?.[j]) || 0))) }
    }
    return confusionFromPairs(pairs ?? [], classesProp)
  }, [classesProp, matrixProp, pairs])
  const K = classes.length
  const stats = useMemo(() => confusionStats(matrix), [matrix])
  const shown = useMemo(() => normalizeConfusion(matrix, normalize), [matrix, normalize])
  const rowPct = useMemo(() => normalizeConfusion(matrix, 'row'), [matrix])
  const colPct = useMemo(() => normalizeConfusion(matrix, 'column'), [matrix])

  /* colour encodes the share shown (row share when the cells show counts): diagonal on the accent, confusions in red */
  const level = (i: number, j: number) => {
    const v = normalize === 'none' ? rowPct[i][j] : shown[i][j]
    return i === j ? v : Math.min(1, v * 2.5)
  }
  const mixPct = (i: number, j: number) => {
    const t = level(i, j)
    if (!(matrix[i][j] > 0)) return 0
    return i === j ? 10 + 78 * t : 6 + 58 * t
  }
  const fillOf = (i: number, j: number) => {
    const p = mixPct(i, j)
    if (!p) return 'var(--surface-2)'
    return `color-mix(in oklab, ${i === j ? 'var(--accent)' : 'var(--red)'} ${p.toFixed(0)}%, var(--surface))`
  }
  const inkOf = (i: number, j: number) => (mixPct(i, j) > 52 ? 'var(--surface)' : 'var(--fg)')

  /* ---------------- geometry ---------------- */
  const margins = !showMargins ? [] : W >= 560 ? (['recall', 'f1', 'support'] as const) : W >= 400 ? (['recall', 'f1'] as const) : (['recall'] as const)
  const marginsW = margins.reduce((s, m) => s + MARGIN_W[m], 0) + (margins.length ? 12 : 0)
  const labelW = clamp(Math.max(0, ...classes.map((c) => textW(c))) + 10, 36, 140)
  const top0 = showSummary ? (W < 540 ? 72 : 44) : 6
  const bottomH = showMargins ? 34 : 6
  const availW = Math.max(40, W - TITLE_W - labelW - marginsW - PAD_R - 6)
  const longest = Math.max(0, ...classes.map((c) => textW(c)))
  const fit = (labH: number) => Math.floor(Math.min(availW / Math.max(1, K), (height - top0 - 20 - labH - bottomH) / Math.max(1, K)))
  let colLabH = 22
  let cell = clamp(fit(colLabH), 6, 110)
  const rotate = longest > cell - 6
  if (rotate) {
    colLabH = Math.min(110, longest * 0.71 + 14)
    cell = clamp(fit(colLabH), 6, 110)
  }
  const gridW = cell * K
  const contentW = TITLE_W + labelW + 6 + gridW + marginsW
  const ox = Math.max(0, Math.floor((W - contentW) / 2))
  const mx0 = ox + TITLE_W + labelW + 6
  const my0 = top0 + 20 + colLabH
  const mx1 = mx0 + gridW
  const my1 = my0 + gridW
  /* the matrix is square: when the width binds, drop the unused height */
  const figH = W > 0 && K > 0 ? Math.min(height, Math.ceil(my1 + bottomH + 8)) : height
  const marginX = (m: (typeof margins)[number]) => mx1 + 12 + margins.slice(0, margins.indexOf(m as never)).reduce((s, q) => s + MARGIN_W[q], 0)
  const showNum = cell >= 26
  const showSub = cell >= 50
  const binary = K === 2
  const pos = binary ? Math.max(0, classes.indexOf(positiveClass ?? classes[1])) : 1
  const tagOf = (i: number, j: number) => {
    const ap = i === pos
    const pp = j === pos
    return ap && pp ? 'TP' : !ap && !pp ? 'TN' : pp ? 'FP' : 'FN'
  }

  const mainTxt = (i: number, j: number) => (normalize === 'none' ? nf.int(matrix[i][j]) : nf.pct(shown[i][j], cell >= 44 ? 1 : 0))
  const subTxt = (i: number, j: number) => (normalize === 'none' ? (stats.n ? nf.pct(matrix[i][j] / stats.n, 1) : '') : nf.int(matrix[i][j]))

  /* ---------------- pointer & keys ---------------- */
  const pointer = usePlotPointer(
    (x, y) => {
      const c = Math.floor((x - mx0) / (cell || 1))
      const r = Math.floor((y - my0) / (cell || 1))
      if (x >= mx0 && x < mx1 && y >= my0 && y < my1) return setHover({ kind: 'cell', r, c })
      if (y >= my0 && y < my1 && ((x >= mx0 - labelW - 6 && x < mx0) || (x > mx1 && x < mx1 + marginsW))) return setHover({ kind: 'class', i: r, axis: 'row' })
      if (x >= mx0 && x < mx1 && ((y > my1 && y < my1 + bottomH) || (y >= my0 - colLabH && y < my0))) return setHover({ kind: 'class', i: c, axis: 'col' })
      setHover(null)
    },
    () => setHover(null),
  )
  const onKey = (e: KeyboardEvent) => {
    if (!K) return
    if (e.key === 'Escape') {
      if (hover) {
        e.preventDefault()
        setHover(null)
      }
      return
    }
    const cur = hover?.kind === 'cell' ? hover : null
    const d: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }
    let next: { r: number; c: number } | null = null
    if (d[e.key]) next = cur ? { r: clamp(cur.r + d[e.key][0], 0, K - 1), c: clamp(cur.c + d[e.key][1], 0, K - 1) } : { r: 0, c: 0 }
    else if (e.key === 'Home') next = { r: cur?.r ?? 0, c: 0 }
    else if (e.key === 'End') next = { r: cur?.r ?? 0, c: K - 1 }
    if (!next) return
    e.preventDefault()
    setHover({ kind: 'cell', ...next })
  }

  const hc = hover?.kind === 'cell' && hover.r < K && hover.c < K ? hover : null
  const hk = hover?.kind === 'class' && hover.i >= 0 && hover.i < K ? hover : null
  const litRow = hc ? hc.r : hk?.axis === 'row' ? hk.i : null
  const litCol = hc ? hc.c : hk?.axis === 'col' ? hk.i : null
  const dimCell = (i: number, j: number) => (hover ? (litRow === i || litCol === j ? 1 : 0.42) : 1)

  const sentence = (i: number, j: number) =>
    i === j
      ? `${nf.int(matrix[i][j])} ${classes[i]} ${unit} correctly predicted as ${classes[i]}`
      : `${nf.int(matrix[i][j])} actual ${classes[i]} predicted as ${classes[j]}`
  const label = ariaLabel ?? `Confusion matrix of ${K} classes, ${nf.int(stats.n)} ${unit}: accuracy ${nf.pct(stats.accuracy, 1)}, macro F1 ${nf.fixed(stats.macroF1, 3)}, Cohen's kappa ${nf.fixed(stats.kappa, 3)}`
  const tableRows = useMemo(() => confusionMatrixToRows(classes, matrix), [classes, matrix])
  const marginHead = { recall: 'Recall', f1: 'F1', support: 'Support' }
  const marginVal = (m: (typeof margins)[number], c: ClassMetrics) => (m === 'recall' ? c.recall : m === 'f1' ? c.f1 : c.support)
  const maxSupport = Math.max(1, ...stats.perClass.map((c) => c.support))

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height: figH, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      {W > 0 && showSummary && (
        <div ref={summaryRef} className="absolute inset-x-0 top-0 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px]" style={{ paddingLeft: Math.max(0, ox) }}>
          {[
            { k: 'Accuracy', v: nf.pct(stats.accuracy, 1), strong: true },
            { k: 'Macro F1', v: nf.fixed(stats.macroF1, 3) },
            { k: 'Weighted F1', v: nf.fixed(stats.weightedF1, 3) },
            { k: <>Cohen&rsquo;s <Sym>κ</Sym></>, v: nf.fixed(stats.kappa, 3) },
          ].map((s, i) => (
            <span key={i} className={cn('num inline-flex items-baseline gap-1.5 rounded-lg border border-border px-2 py-1', s.strong ? 'bg-surface-2' : 'bg-surface')}>
              <span className="text-[10.5px] text-fg-3">{s.k}</span>
              <span className={cn('text-fg', s.strong ? 'text-[13px] font-semibold' : 'font-semibold')}>{s.v}</span>
            </span>
          ))}
          <span className="num ml-1 text-[10.5px] text-fg-3">
            <Sym>n</Sym> = {nf.int(stats.n)} {unit}
          </span>
          {W >= 620 && (
            <span className="ml-auto flex items-center gap-3 pr-2 text-[10.5px] text-fg-3">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-3.5 rounded-[3px]" style={{ background: 'color-mix(in oklab, var(--accent) 70%, var(--surface))' }} /> Correct
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-3.5 rounded-[3px]" style={{ background: 'color-mix(in oklab, var(--red) 50%, var(--surface))' }} /> Confused
              </span>
            </span>
          )}
        </div>
      )}
      {W > 0 && showSummary && <ExportMirror target={summaryRef} />}

      {W > 0 && K > 0 && (
        <svg width={W} height={figH} {...pointer} className="absolute inset-0 block overflow-visible">
          {/* axis titles */}
          <text x={(mx0 + mx1) / 2} y={top0 + 12} textAnchor="middle" className="fill-fg-3 text-[11px] font-medium">
            Predicted class{normalize === 'column' ? ' · each column sums to 100%' : ''}
          </text>
          <text
            x={ox + 8}
            y={(my0 + my1) / 2}
            transform={`rotate(-90 ${ox + 8} ${(my0 + my1) / 2})`}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-fg-3 text-[11px] font-medium"
          >
            Actual class{normalize === 'row' ? ' · rows sum to 100%' : ''}
          </text>

          {/* column labels */}
          {classes.map((c, j) => {
            const x = mx0 + (j + 0.5) * cell
            const lit = litCol === j
            return rotate ? (
              <text key={c + j} x={x} y={my0 - 6} transform={`rotate(-45 ${x} ${my0 - 6})`} className={cn('text-[11px]', lit ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                {c}
              </text>
            ) : (
              <text key={c + j} x={x} y={my0 - 7} textAnchor="middle" className={cn('text-[11px]', lit ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                {c}
              </text>
            )
          })}
          {/* row labels */}
          {classes.map((c, i) => (
            <text key={c + i} x={mx0 - 8} y={my0 + (i + 0.5) * cell} textAnchor="end" dominantBaseline="central" className={cn('text-[11px]', litRow === i ? 'fill-fg font-semibold' : 'fill-fg-2')}>
              {c}
            </text>
          ))}

          {/* cells */}
          <g className="anim-fade">
            {matrix.map((row, i) =>
              row.map((_, j) => {
                const x = mx0 + j * cell
                const y = my0 + i * cell
                const g = cell > 14 ? 1.5 : 0.75
                return (
                  <g key={`${i}-${j}`} opacity={dimCell(i, j)} style={{ transition: 'opacity 140ms' }}>
                    <rect x={x + g / 2} y={y + g / 2} width={Math.max(0, cell - g)} height={Math.max(0, cell - g)} rx={Math.min(5, cell / 6)} fill={fillOf(i, j)} />
                    {i === j && <rect x={x + g / 2 + 0.5} y={y + g / 2 + 0.5} width={Math.max(0, cell - g - 1)} height={Math.max(0, cell - g - 1)} rx={Math.min(5, cell / 6)} fill="none" stroke="color-mix(in oklab, var(--accent) 65%, var(--fg))" strokeOpacity={0.55} />}
                    {showNum && (
                      <text
                        x={x + cell / 2}
                        y={y + cell / 2 + (showSub ? (cell >= 96 ? -5 : -2) : 0)}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className={cn('num', cell >= 96 ? 'text-[18px]' : cell >= 60 ? 'text-[14px]' : cell >= 40 ? 'text-[12px]' : 'text-[10px]', i === j ? 'font-semibold' : 'font-medium')}
                        fill={matrix[i][j] ? inkOf(i, j) : 'var(--fg-4)'}
                      >
                        {mainTxt(i, j)}
                      </text>
                    )}
                    {showSub && matrix[i][j] > 0 && (
                      <text x={x + cell / 2} y={y + cell / 2 + (cell >= 96 ? 17 : 14)} textAnchor="middle" dominantBaseline="central" className={cn('num', cell >= 96 ? 'text-[11.5px]' : 'text-[10px]')} fill={inkOf(i, j)} fillOpacity={0.72}>
                        {subTxt(i, j)}
                      </text>
                    )}
                    {binary && cell >= 64 && (
                      <text x={x + 7} y={y + 13} className="text-[9.5px] font-semibold tracking-wide" fill={inkOf(i, j)} fillOpacity={0.6}>
                        {tagOf(i, j)}
                      </text>
                    )}
                  </g>
                )
              }),
            )}
          </g>

          {/* margins: recall / F1 / support per actual class */}
          {margins.map((m) => {
            const x = marginX(m)
            const w = MARGIN_W[m] - 10
            return (
              <g key={m}>
                <text x={x + w} y={my0 - 7} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium">
                  {marginHead[m]}
                </text>
                {stats.perClass.map((c, i) => {
                  const v = marginVal(m, c)
                  const t = m === 'support' ? v / maxSupport : v
                  const y = my0 + i * cell
                  const lit = litRow === i
                  const barY = cell >= 22 ? y + cell / 2 + 6 : y + cell / 2 - 1.5
                  return (
                    <g key={i} opacity={hover && !lit ? 0.5 : 1} style={{ transition: 'opacity 140ms' }}>
                      <rect x={x} y={barY} width={w} height={3} rx={1.5} fill="var(--surface-3)" />
                      <rect x={x} y={barY} width={Math.max(0, w * clamp(t, 0, 1))} height={3} rx={1.5} fill={m === 'support' ? 'var(--fg-3)' : 'var(--accent)'} className="anim-grow-x" />
                      {cell >= 22 && (
                        <text x={x + w} y={y + cell / 2 - 3} textAnchor="end" className={cn('num text-[11px]', lit ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                          {m === 'support' ? nf.int(v) : m === 'f1' ? nf.fixed(v, 2) : nf.pct(v, cell >= 30 ? 1 : 0)}
                        </text>
                      )}
                    </g>
                  )
                })}
              </g>
            )
          })}

          {/* precision per predicted class */}
          {showMargins && (
            <g>
              <text x={mx0 - 8} y={my1 + 15} textAnchor="end" className="fill-fg-3 text-[10.5px] font-medium">
                Precision
              </text>
              {stats.perClass.map((c, j) => {
                const x = mx0 + j * cell + 3
                const w = Math.max(0, cell - 6)
                const lit = litCol === j
                const txt = nf.pct(c.precision, cell >= 52 ? 1 : 0)
                return (
                  <g key={j} opacity={hover && !lit ? 0.5 : 1} style={{ transition: 'opacity 140ms' }}>
                    {textW(txt, 10.5) <= cell && (
                      <text x={x + w / 2} y={my1 + 15} textAnchor="middle" className={cn('num text-[10.5px]', lit ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                        {txt}
                      </text>
                    )}
                    <rect x={x} y={my1 + 22} width={w} height={3} rx={1.5} fill="var(--surface-3)" />
                    <rect x={x} y={my1 + 22} width={w * clamp(c.precision, 0, 1)} height={3} rx={1.5} fill="var(--accent)" className="anim-grow-x" />
                  </g>
                )
              })}
            </g>
          )}

          {/* hovered cell outline */}
          {hc && <rect x={mx0 + hc.c * cell + 0.5} y={my0 + hc.r * cell + 0.5} width={Math.max(0, cell - 1)} height={Math.max(0, cell - 1)} rx={Math.min(5, cell / 6)} fill="none" stroke="var(--fg)" strokeWidth={2} pointerEvents="none" />}
        </svg>
      )}

      {W > 0 && hc && (
        <SciTip
          x={mx0 + (hc.c + 1) * cell - 4}
          y={my0 + (hc.r + 0.5) * cell}
          W={W}
          width={232}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-[2px]" style={{ background: hc.r === hc.c ? 'var(--accent)' : 'var(--red)' }} />
              {classes[hc.r]} → {classes[hc.c]}
            </span>
          }
          subtitle={hc.r === hc.c ? 'correct' : 'confusion'}
          rows={[
            { label: 'Count', value: nf.int(matrix[hc.r][hc.c]) },
            { label: `Of actual ${classes[hc.r]}`, value: nf.pct(rowPct[hc.r][hc.c], 1), sub: hc.r === hc.c ? 'recall' : undefined },
            { label: `Of predicted ${classes[hc.c]}`, value: nf.pct(colPct[hc.r][hc.c], 1), sub: hc.r === hc.c ? 'precision' : undefined },
            { label: 'Of all', value: stats.n ? nf.pct(matrix[hc.r][hc.c] / stats.n, 2) : '—' },
          ]}
          foot={(binary ? `${tagOf(hc.r, hc.c)} · ` : '') + sentence(hc.r, hc.c)}
        />
      )}
      {W > 0 && hk && (
        <SciTip
          x={hk.axis === 'row' ? mx1 : mx0 + (hk.i + 0.5) * cell}
          y={hk.axis === 'row' ? my0 + (hk.i + 0.5) * cell : my1}
          W={W}
          width={210}
          anchor={hk.axis === 'col' ? 'bottom' : 'middle'}
          title={classes[hk.i]}
          subtitle={`${nf.int(stats.perClass[hk.i].support)} actual`}
          rows={[
            { label: 'Precision', value: nf.pct(stats.perClass[hk.i].precision, 1), sub: `${nf.int(stats.perClass[hk.i].tp)}/${nf.int(stats.perClass[hk.i].predicted)}` },
            { label: 'Recall', value: nf.pct(stats.perClass[hk.i].recall, 1), sub: `${nf.int(stats.perClass[hk.i].tp)}/${nf.int(stats.perClass[hk.i].support)}` },
            { label: 'F1', value: nf.fixed(stats.perClass[hk.i].f1, 3) },
          ]}
          foot={(() => {
            // biggest confusion of this class
            let best = -1
            let bv = 0
            for (let j = 0; j < K; j++) {
              const v = hk.axis === 'row' ? matrix[hk.i][j] : matrix[j][hk.i]
              if (j !== hk.i && v > bv) {
                bv = v
                best = j
              }
            }
            if (best < 0) return 'No confusions'
            return hk.axis === 'row' ? `Most often mistaken for ${classes[best]} (${nf.int(bv)})` : `Most false ${classes[hk.i]} are ${classes[best]} (${nf.int(bv)})`
          })()}
        />
      )}

      <div className="sr-only" aria-live="polite">
        {hc ? `${sentence(hc.r, hc.c)}: ${nf.pct(rowPct[hc.r][hc.c], 1)} of actual ${classes[hc.r]}, ${nf.pct(colPct[hc.r][hc.c], 1)} of predicted ${classes[hc.c]}` : ''}
      </div>

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'actual', label: 'Actual' },
          { key: 'predicted', label: 'Predicted' },
          { key: 'count', label: 'Count', format: (v) => nf.int(v as number) },
          { key: 'ofActual', label: 'Share of actual', format: (v) => nf.pct(v as number, 1) },
          { key: 'ofPredicted', label: 'Share of predicted', format: (v) => nf.pct(v as number, 1) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
