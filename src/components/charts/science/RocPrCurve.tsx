import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, AxisY, ExportMirror, FOCUS_RING, KeyMark, SCI_COLORS, SciTip, sciFormat, SvgChip } from './parts'
import { clamp, scaleLinear, ticks as niceTicks } from './util'

/* ------------------------------------------------------------------ */
/*  Maths                                                             */
/* ------------------------------------------------------------------ */

/** A class label: 1 / true is the positive class, anything else negative. */
export type BinaryLabel = number | boolean

const isPos = (l: BinaryLabel) => l === true || (typeof l === 'number' && l > 0)

export interface RocPoint {
  /** Predict positive when score ≥ threshold. The first point has threshold +∞ (nothing flagged). */
  threshold: number
  fpr: number
  tpr: number
  tp: number
  fp: number
}

export interface PrPoint {
  threshold: number
  precision: number
  recall: number
  tp: number
  fp: number
}

/** Scores sorted descending with cumulative true / false positives at each distinct score. */
interface Ranked {
  /** Distinct scores, descending. */
  cuts: number[]
  /** Cumulative TP and FP when flagging every score ≥ cuts[k]. */
  tp: number[]
  fp: number[]
  P: number
  N: number
}

function rank(scores: ArrayLike<number>, labels: ArrayLike<BinaryLabel>): Ranked {
  const idx: number[] = []
  const n = Math.min(scores.length, labels.length)
  for (let i = 0; i < n; i++) if (Number.isFinite(scores[i])) idx.push(i)
  idx.sort((a, b) => scores[b] - scores[a])
  const cuts: number[] = []
  const tp: number[] = []
  const fp: number[] = []
  let t = 0
  let f = 0
  for (let k = 0; k < idx.length; k++) {
    if (isPos(labels[idx[k]])) t++
    else f++
    // ties: one step for all equal scores (they cross the threshold together)
    if (k === idx.length - 1 || scores[idx[k + 1]] !== scores[idx[k]]) {
      cuts.push(scores[idx[k]])
      tp.push(t)
      fp.push(f)
    }
  }
  return { cuts, tp, fp, P: t, N: f }
}

/**
 * ROC curve, as scikit-learn `roc_curve(y, s, drop_intermediate=False)`: one vertex per distinct score
 * (tied scores move together, giving a diagonal step), starting at (0, 0) with threshold +∞.
 * With no positives (or negatives) the matching rate stays 0.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function rocCurve(scores: ArrayLike<number>, labels: ArrayLike<BinaryLabel>): RocPoint[] {
  const r = rank(scores, labels)
  const out: RocPoint[] = [{ threshold: Infinity, fpr: 0, tpr: 0, tp: 0, fp: 0 }]
  r.cuts.forEach((c, k) => out.push({ threshold: c, fpr: r.N ? r.fp[k] / r.N : 0, tpr: r.P ? r.tp[k] / r.P : 0, tp: r.tp[k], fp: r.fp[k] }))
  return out
}

/**
 * Precision–recall points in descending threshold order, one per distinct score (scikit-learn
 * `precision_recall_curve` reversed, without its appended (recall 0, precision 1) end point).
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function prCurve(scores: ArrayLike<number>, labels: ArrayLike<BinaryLabel>): PrPoint[] {
  const r = rank(scores, labels)
  return r.cuts.map((c, k) => ({ threshold: c, precision: r.tp[k] / (r.tp[k] + r.fp[k]), recall: r.P ? r.tp[k] / r.P : 0, tp: r.tp[k], fp: r.fp[k] }))
}

/** Area under a piecewise-linear curve by the trapezoid rule (scikit-learn `auc`). x must be monotone. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function auc(x: ArrayLike<number>, y: ArrayLike<number>) {
  let a = 0
  for (let i = 1; i < Math.min(x.length, y.length); i++) a += ((x[i] - x[i - 1]) * (y[i] + y[i - 1])) / 2
  return Math.abs(a)
}

/** ROC AUC: the trapezoid area under `rocCurve` (ties count half, as in Mann–Whitney U). */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function rocAuc(scores: ArrayLike<number>, labels: ArrayLike<BinaryLabel>) {
  const c = rocCurve(scores, labels)
  return auc(
    c.map((p) => p.fpr),
    c.map((p) => p.tpr),
  )
}

/**
 * Average precision, step-wise (scikit-learn `average_precision_score`): AP = Σ (Rₙ − Rₙ₋₁) Pₙ over
 * thresholds in descending order, R₀ = 0. No interpolation, so it is not the trapezoid PR area.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function averagePrecision(pr: PrPoint[]) {
  let ap = 0
  let prev = 0
  for (const p of pr) {
    ap += (p.recall - prev) * p.precision
    prev = p.recall
  }
  return ap
}

export interface OperatingPoint {
  threshold: number
  tp: number
  fp: number
  fn: number
  tn: number
  /** Recall, sensitivity. */
  tpr: number
  fpr: number
  /** NaN when nothing is flagged. */
  precision: number
  recall: number
  /** NaN when precision is undefined. */
  f1: number
  /** Share of all cases flagged positive. */
  flagged: number
}

export interface ClassifierEval {
  roc: RocPoint[]
  pr: PrPoint[]
  auc: number
  ap: number
  P: number
  N: number
  /** Metrics when flagging every score ≥ t. */
  at: (t: number) => OperatingPoint
  /** Threshold of the highest F1 (the first, highest one on ties). */
  bestF1: OperatingPoint | null
}

/** All curves, areas and a threshold lookup for one classifier. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function evaluateClassifier(scores: ArrayLike<number>, labels: ArrayLike<BinaryLabel>): ClassifierEval {
  const r = rank(scores, labels)
  const roc = rocCurve(scores, labels)
  const pr = prCurve(scores, labels)
  const n = r.P + r.N
  const at = (t: number): OperatingPoint => {
    // number of distinct cuts ≥ t (cuts descending)
    let lo = 0
    let hi = r.cuts.length
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (r.cuts[m] >= t) lo = m + 1
      else hi = m
    }
    const tp = lo ? r.tp[lo - 1] : 0
    const fp = lo ? r.fp[lo - 1] : 0
    const precision = tp + fp ? tp / (tp + fp) : NaN
    const recall = r.P ? tp / r.P : 0
    return {
      threshold: t,
      tp,
      fp,
      fn: r.P - tp,
      tn: r.N - fp,
      tpr: recall,
      fpr: r.N ? fp / r.N : 0,
      precision,
      recall,
      f1: Number.isNaN(precision) ? NaN : precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
      flagged: n ? (tp + fp) / n : 0,
    }
  }
  let bestF1: OperatingPoint | null = null
  for (const c of r.cuts) {
    const o = at(c)
    if (!bestF1 || o.f1 > bestF1.f1) bestF1 = o
  }
  return {
    roc,
    pr,
    auc: auc(
      roc.map((p) => p.fpr),
      roc.map((p) => p.tpr),
    ),
    ap: averagePrecision(pr),
    P: r.P,
    N: r.N,
    at,
    bestF1,
  }
}

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export interface ClassifierScores {
  id: string
  /** Legend name, e.g. "Gradient boosting". */
  label: string
  /** One score per case; higher means more likely positive (probabilities, logits, …). */
  scores: number[]
  /** Ground truth per case: 1 / true positive, 0 / false negative. */
  labels: BinaryLabel[]
  color?: string
}

export interface RocPrCurveProps {
  /** One to four classifiers scored on (usually) the same cases. Extra entries are ignored. */
  models: ClassifierScores[]
  /** `roc`: TPR against FPR with the chance diagonal. `pr`: precision against recall with the prevalence baseline. */
  mode?: 'roc' | 'pr'
  /** Threshold shown first (predict positive when score ≥ t). Defaults to 0.5, or the middle of the score range. */
  defaultThreshold?: number
  /** Called when the threshold is committed (click, drag, keys). */
  onThresholdChange?: (t: number) => void
  height?: number
  /** Name of the positive class for the readout, e.g. "Fraud". */
  positiveLabel?: string
  /** Formats a score / threshold. */
  format?: (v: number) => string
  /** Metrics panel with AUC, AP and the operating point of every model (default on). */
  showStats?: boolean
  /** Rings on each curve at the max-F1 threshold (default on). */
  markBestF1?: boolean
  locale?: string
  ariaLabel?: string
  className?: string
}

/** One row per model per threshold on an even grid (default 21 steps across the score range), for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function rocPrCurveToRows(models: ClassifierScores[], opts: { steps?: number } = {}) {
  const steps = Math.max(2, opts.steps ?? 21)
  const ms = models.slice(0, 4)
  const [lo, hi] = scoreDomain(ms)
  return ms.flatMap((m) => {
    const e = evaluateClassifier(m.scores, m.labels)
    return Array.from({ length: steps }, (_, i) => {
      const t = +(lo + ((hi - lo) * i) / (steps - 1)).toFixed(6)
      const o = e.at(t)
      return { model: m.label, threshold: t, tp: o.tp, fp: o.fp, fn: o.fn, tn: o.tn, tpr: o.tpr, fpr: o.fpr, precision: Number.isNaN(o.precision) ? null : o.precision, f1: Number.isNaN(o.f1) ? null : o.f1, auc: e.auc, ap: e.ap }
    })
  })
}

function scoreDomain(models: ClassifierScores[]): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const m of models)
    for (const s of m.scores)
      if (Number.isFinite(s)) {
        if (s < lo) lo = s
        if (s > hi) hi = s
      }
  if (!Number.isFinite(lo)) return [0, 1]
  if (lo >= 0 && hi <= 1) return [0, 1]
  if (hi - lo < 1e-12) return [lo - 0.5, hi + 0.5]
  return [lo, hi]
}

const PAD_L = 52
const PAD_R = 14
const TOP = 24
const AXIS_H = 44
const RAIL_H = 50
const GAP = 28
const MAX_VERTS = 1400

/**
 * ROC and precision–recall curves for one to four binary classifiers, computed from raw (score, label)
 * pairs: tied scores step together, AUC is the trapezoid area (= Mann–Whitney), AP the step-wise
 * average precision of scikit-learn, both in the legend. The chance diagonal (ROC) or prevalence
 * baseline (PR) is drawn for reference. A decision threshold — score ≥ t is flagged — puts the
 * operating point on every curve, and the panel lists TPR, FPR, precision, recall and F1 there with
 * the confusion counts of the lead model; the max-F1 point of each model is ringed.
 * Data: `models: { id, label, scores, labels }[]`; scores of any scale (probabilities, logits).
 *
 * Interaction: hover the plot to preview the threshold at the nearest curve vertex, click or drag on
 * the plot or the threshold rail to set it; on touch, tap or drag. Keyboard: focus the chart, ←/→ move
 * the threshold by 1% of the score range (Shift: 10%), ↑/↓ choose the lead model, Home/End jump to the
 * ends, Esc restores the default. Comfortable to ~50k cases a model (curves are thinned for drawing).
 */
export function RocPrCurve({
  models: modelsProp,
  mode = 'roc',
  defaultThreshold,
  onThresholdChange,
  height = 480,
  positiveLabel = 'Positive',
  format: formatProp,
  showStats = true,
  markBestF1 = true,
  locale,
  ariaLabel,
  className,
}: RocPrCurveProps) {
  const [ref, { width: W }] = useMeasure<HTMLElement>()
  const panelRef = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const nf = sciFormat(locale)
  const fmtT = formatProp ?? ((v: number) => nf.fixed(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2))
  const isRoc = mode !== 'pr'

  const ms = useMemo(() => modelsProp.slice(0, 4).map((m, i) => ({ ...m, color: m.color ?? SCI_COLORS[i % SCI_COLORS.length] })), [modelsProp])
  const evals = useMemo(() => ms.map((m) => evaluateClassifier(m.scores, m.labels)), [ms])
  const dom = useMemo(() => scoreDomain(ms), [ms])
  const t0 = clamp(defaultThreshold ?? (dom[0] <= 0.5 && dom[1] >= 0.5 ? 0.5 : (dom[0] + dom[1]) / 2), dom[0], dom[1])
  const [committed, setCommitted] = useState<number | null>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const [lead, setLead] = useState<number | null>(null)
  const [active, setActive] = useState(false)
  const t = preview ?? committed ?? t0
  const ops = useMemo(() => evals.map((e) => e.at(t)), [evals, t])
  const commit = (v: number) => {
    const c = clamp(v, dom[0], dom[1])
    setCommitted(c)
    onThresholdChange?.(c)
  }

  /* ---------------- geometry ---------------- */
  const wide = showStats && W >= 640
  const panelRowsH = showStats ? 92 + 22 * Math.max(1, ms.length) : 0
  const panelBelow = showStats && !wide ? panelRowsH + 12 : 0
  const plotH = Math.max(80, height - TOP - AXIS_H - RAIL_H - panelBelow)
  const panelW = wide ? clamp(W * 0.34, 300, 420) : 0
  const availW = Math.max(80, W - PAD_L - PAD_R - (wide ? panelW + GAP : 0))
  const side = wide ? Math.min(availW, plotH * 1.6) : availW
  const extra = wide ? Math.max(0, availW - side) : 0
  const x0 = PAD_L
  const x1 = x0 + side
  const y0 = TOP
  const y1 = TOP + plotH
  const railY = y1 + AXIS_H + 24
  const sx = scaleLinear([0, 1], [x0, x1])
  const sy = scaleLinear([0, 1], [y1, y0])
  const st = scaleLinear(dom, [x0, x1])
  const panelLeft = wide ? x1 + GAP : PAD_L - 40
  const panelWidth = wide ? Math.min(panelW + extra, 460) : W - panelLeft - 4

  const prevalence = evals[0] && evals[0].P + evals[0].N ? evals[0].P / (evals[0].P + evals[0].N) : 0

  /* curve vertices in px, thinned */
  const verts = useMemo(() => {
    const sx = scaleLinear([0, 1], [x0, x1])
    const sy = scaleLinear([0, 1], [y1, y0])
    return evals.map((e) => {
        const pts = isRoc ? e.roc.map((p) => ({ x: sx(p.fpr), y: sy(p.tpr), t: p.threshold })) : e.pr.map((p) => ({ x: sx(p.recall), y: sy(p.precision), t: p.threshold }))
        if (pts.length <= MAX_VERTS) return pts
        const out = [pts[0]]
        for (let i = 1; i < pts.length - 1; i++) {
          const l = out[out.length - 1]
          if (Math.abs(pts[i].x - l.x) > 0.7 || Math.abs(pts[i].y - l.y) > 0.7) out.push(pts[i])
        }
        out.push(pts[pts.length - 1])
        return out
      })
  }, [evals, isRoc, x0, x1, y0, y1])

  const curvePath = (g: number) => {
    const v = verts[g]
    if (!v.length) return ''
    if (isRoc) return 'M' + v.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L')
    // step-wise: precision Pₖ holds over (Rₖ₋₁, Rₖ], exactly the AP area
    let d = `M${sx(0).toFixed(1)},${v[0].y.toFixed(1)}`
    for (let i = 0; i < v.length; i++) d += `H${v[i].x.toFixed(1)}` + (i + 1 < v.length ? `V${v[i + 1].y.toFixed(1)}` : '')
    return d
  }
  const areaPath = (g: number) => {
    const d = curvePath(g)
    if (!d) return ''
    return isRoc ? `${d}L${sx(1)},${sy(0)}Z` : `${d}V${sy(0)}H${sx(0)}Z`
  }
  const opXY = (o: OperatingPoint) => (isRoc ? { x: sx(o.fpr), y: sy(o.tpr) } : { x: sx(o.recall), y: sy(Number.isNaN(o.precision) ? 1 : o.precision) })

  /* ---------------- pointer ---------------- */
  const drag = useRef<'rail' | 'plot' | null>(null)
  const locate = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const w = e.currentTarget.width?.baseVal?.value || r.width
    const s = w ? r.width / w : 1
    return { x: (e.clientX - r.left) / (s || 1), y: (e.clientY - r.top) / (s || 1) }
  }
  const nearest = (mx: number, my: number) => {
    let best: { g: number; t: number } | null = null
    let bd = 36 * 36
    verts.forEach((v, g) => {
      for (const p of v) {
        if (!Number.isFinite(p.t)) continue
        const d = (p.x - mx) ** 2 + (p.y - my) ** 2
        if (d < bd) {
          bd = d
          best = { g, t: p.t }
        }
      }
    })
    return best as { g: number; t: number } | null
  }
  const apply = (e: PointerEvent<SVGSVGElement>, commitIt: boolean) => {
    const { x, y } = locate(e)
    const zone = drag.current ?? (y > y1 + AXIS_H - 4 ? 'rail' : 'plot')
    if (zone === 'rail') {
      const v = st.invert(clamp(x, x0, x1))
      if (commitIt) {
        commit(v)
        setPreview(null)
      } else setPreview(clamp(v, dom[0], dom[1]))
      return
    }
    const n = nearest(x, y)
    if (!n) {
      if (!commitIt) setPreview(null)
      return
    }
    setLead(n.g)
    if (commitIt) {
      commit(n.t)
      setPreview(null)
    } else setPreview(n.t)
  }
  const pointer = {
    onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
      const { y } = locate(e)
      drag.current = y > y1 + AXIS_H - 4 ? 'rail' : 'plot'
      e.currentTarget.setPointerCapture?.(e.pointerId)
      apply(e, true)
    },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
      if (drag.current) apply(e, true)
      else if (e.pointerType === 'mouse') apply(e, false)
    },
    onPointerUp: () => {
      drag.current = null
    },
    onPointerLeave: () => {
      if (!drag.current) setPreview(null)
    },
    onPointerCancel: () => {
      drag.current = null
      setPreview(null)
    },
    style: { touchAction: 'pan-y' } as const,
  }

  const onKey = (e: KeyboardEvent) => {
    const span = dom[1] - dom[0]
    if (e.key === 'Escape') {
      if (committed != null || lead != null) {
        e.preventDefault()
        setCommitted(null)
        setPreview(null)
        setLead(null)
        onThresholdChange?.(t0)
      }
      return
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!ms.length) return
      e.preventDefault()
      const cur = lead ?? (e.key === 'ArrowDown' ? -1 : 0)
      setLead((cur + (e.key === 'ArrowUp' ? -1 : 1) + ms.length) % ms.length)
      setActive(true)
      return
    }
    const k = e.shiftKey ? 0.1 : 0.01
    const next = e.key === 'ArrowRight' ? t + span * k : e.key === 'ArrowLeft' ? t - span * k : e.key === 'Home' ? dom[0] : e.key === 'End' ? dom[1] : null
    if (next == null) return
    e.preventDefault()
    setPreview(null)
    setActive(true)
    commit(+next.toFixed(10))
  }

  /* ---------------- text ---------------- */
  const pct = (v: number, d = 1) => (Number.isNaN(v) ? '—' : nf.pct(v, d))
  const f2 = (v: number) => (Number.isNaN(v) ? '—' : nf.fixed(v, 2))
  const L = lead != null && lead < ms.length ? lead : 0
  const label =
    ariaLabel ??
    `${isRoc ? 'ROC' : 'Precision–recall'} curves of ${ms.length} classifier${ms.length === 1 ? '' : 's'}: ` +
      ms.map((m, i) => `${m.label} ${isRoc ? 'AUC' : 'AP'} ${nf.fixed(isRoc ? evals[i].auc : evals[i].ap, 3)}`).join(', ')
  const live = ms.length
    ? `Threshold ${fmtT(t)}. ` +
      ms.map((m, i) => `${m.label}: TPR ${pct(ops[i].tpr)}, FPR ${pct(ops[i].fpr)}, precision ${pct(ops[i].precision)}, F1 ${f2(ops[i].f1)}`).join('; ')
    : ''
  const tableRows = useMemo(() => rocPrCurveToRows(ms), [ms])
  const railTicks = niceTicks(dom[0], dom[1], Math.max(3, Math.min(10, Math.floor((x1 - x0) / 56))))
  const hoverOn = preview != null && lead != null && lead < ms.length

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => {
        setPreview(null)
        setActive(false)
      }}
    >
      {W > 0 && (
        <svg width={W} height={height} {...pointer} className="block cursor-crosshair overflow-visible select-none">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect x={x0 - 3} y={y0 - 3} width={x1 - x0 + 6} height={y1 - y0 + 6} />
            </clipPath>
          </defs>
          <AxisY ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} scale={sy} x={x0} y0={y0} y1={y1} grid={[x0, x1]} format={(v) => nf.str(v)} title={isRoc ? 'True positive rate (recall)' : 'Precision'} />
          <AxisX ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} scale={sx} y={y1} x0={x0} x1={x1} grid={[y0, y1]} format={(v) => nf.str(v)} title={isRoc ? 'False positive rate (1 − specificity)' : 'Recall (true positive rate)'} />

          {/* reference: chance diagonal or prevalence baseline */}
          <g pointerEvents="none">
            {isRoc ? (
              <>
                <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="var(--fg-3)" strokeDasharray="4 4" strokeOpacity={0.8} />
                <text
                  x={sx(0.62)}
                  y={sy(0.62) + 14}
                  transform={`rotate(${(-Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI} ${sx(0.62)} ${sy(0.62) + 14})`}
                  textAnchor="middle"
                  className="fill-fg-4 text-[10.5px]"
                >
                  Chance · AUC 0.5
                </text>
              </>
            ) : (
              <>
                <line x1={sx(0)} y1={sy(prevalence)} x2={sx(1)} y2={sy(prevalence)} stroke="var(--fg-3)" strokeDasharray="4 4" strokeOpacity={0.8} />
                <text x={x0 + 6} y={sy(prevalence) - 5} className="num fill-fg-4 text-[10.5px]" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}>
                  No skill · prevalence {nf.pct(prevalence, 1)}
                </text>
              </>
            )}
          </g>

          <g clipPath={`url(#${uid}-clip)`} pointerEvents="none">
            {/* area of the lead model when one is chosen (or the only one) */}
            {(ms.length === 1 || lead != null) && evals[L] && (
              <path d={areaPath(L)} fill={ms[L].color} fillOpacity={0.08} className="anim-fade" />
            )}
            {ms.map((m, g) => (
              <g key={m.id} opacity={lead != null && lead !== g && active ? 0.35 : 1} style={{ transition: 'opacity 160ms' }}>
                <path d={curvePath(g)} fill="none" stroke="var(--surface)" strokeWidth={4.5} strokeOpacity={0.8} strokeLinejoin="round" />
                <path d={curvePath(g)} fill="none" stroke={m.color} strokeWidth={lead === g ? 2.4 : 1.8} strokeLinejoin="round" className="anim-fade" />
              </g>
            ))}
            {markBestF1 &&
              evals.map((e, g) => {
                if (!e.bestF1 || Number.isNaN(e.bestF1.f1)) return null
                const p = opXY(e.bestF1)
                return <path key={g} d={`M${p.x},${p.y - 4.5}l4.5,4.5l-4.5,4.5l-4.5,-4.5z`} fill="var(--surface)" stroke={ms[g].color} strokeWidth={1.4} />
              })}
          </g>

          {/* operating points */}
          <g pointerEvents="none">
            {(() => {
              const p = ops[L] ? opXY(ops[L]) : null
              return p ? (
                <>
                  <line x1={p.x} x2={p.x} y1={p.y} y2={y1} stroke="var(--fg-3)" strokeDasharray="1 3" />
                  <line x1={x0} x2={p.x} y1={p.y} y2={p.y} stroke="var(--fg-3)" strokeDasharray="1 3" />
                </>
              ) : null
            })()}
            {ops.map((o, g) => {
              const p = opXY(o)
              const isLead = g === L
              return (
                <g key={g} style={{ transition: 'opacity 160ms' }} opacity={lead != null && lead !== g && active ? 0.5 : 1}>
                  <circle cx={p.x} cy={p.y} r={isLead ? 5.5 : 4.5} fill={ms[g].color} stroke="var(--surface)" strokeWidth={2} />
                  {isLead && <circle cx={p.x} cy={p.y} r={10} fill="none" stroke={ms[g].color} strokeOpacity={0.5} />}
                </g>
              )
            })}
            {ops[L] &&
              (() => {
                const p = opXY(ops[L])
                const txt = isRoc ? `TPR ${pct(ops[L].tpr, 0)} · FPR ${pct(ops[L].fpr, 1)}` : `P ${pct(ops[L].precision, 0)} · R ${pct(ops[L].recall, 0)}`
                const w = txt.length * 5.9 + 12
                const right = p.x + 16 + w < x1
                const cx = right ? p.x + 16 + w / 2 : Math.max(x0 + w / 2 + 2, p.x - 16 - w / 2)
                const cy = clamp(p.y + (isRoc ? 16 : -16), y0 + 10, y1 - 12)
                return hoverOn ? null : <SvgChip x={cx} y={cy} text={txt} color={ms[L].color} />
              })()}
          </g>

          {/* threshold rail */}
          <g>
            <text x={x0} y={railY - 12} className="fill-fg-3 text-[11px] font-medium">
              Decision threshold{x1 - x0 >= 400 && <tspan className="fill-fg-4 font-normal">{`\u00a0· flag ${positiveLabel.toLowerCase()} when score ≥ t`}</tspan>}
            </text>
            <text x={x1} y={railY - 12} textAnchor="end" className="num fill-fg text-[11.5px] font-semibold">
              <tspan className="fill-fg-3 font-normal">{`${preview != null ? 'preview\u00a0' : ''}t\u00a0=\u00a0`}</tspan>
              {fmtT(t)}
            </text>
            <rect x={x0} y={railY - 3} width={Math.max(0, x1 - x0)} height={6} rx={3} fill="var(--surface-3)" />
            <rect x={x0} y={railY - 3} width={Math.max(0, st(t) - x0)} height={6} rx={3} fill="color-mix(in oklab, var(--fg-3) 26%, transparent)" />
            <rect x={st(t)} y={railY - 3} width={Math.max(0, x1 - st(t))} height={6} rx={3} fill="color-mix(in oklab, var(--accent) 40%, transparent)" />
            {railTicks.map((v) => (
              <g key={v} transform={`translate(${st(v)},${railY})`}>
                <line y1={5} y2={8} stroke="var(--fg-4)" />
                <text y={19} textAnchor="middle" className="num fill-fg-4 text-[10px]">
                  {nf.str(v)}
                </text>
              </g>
            ))}
            {markBestF1 &&
              evals.map((e, g) =>
                e.bestF1 && Number.isFinite(e.bestF1.threshold) ? (
                  <path key={g} d={`M${st(e.bestF1.threshold)},${railY - 6}l3.5,-4.5h-7z`} fill={ms[g].color} pointerEvents="none" />
                ) : null,
              )}
            <g transform={`translate(${st(t)},${railY})`} pointerEvents="none">
              <rect x={-5} y={-9} width={10} height={18} rx={4} fill="var(--surface)" stroke="var(--fg-2)" strokeWidth={1.25} style={{ filter: 'drop-shadow(0 1px 1.5px rgb(0 0 0 / .18))' }} />
              <line x1={-1.5} x2={-1.5} y1={-4} y2={4} stroke="var(--fg-4)" />
              <line x1={1.5} x2={1.5} y1={-4} y2={4} stroke="var(--fg-4)" />
            </g>
          </g>
        </svg>
      )}

      {/* metrics panel (side when wide, below when narrow) */}
      {W > 0 && showStats && (
        <div
          ref={panelRef}
          className="absolute rounded-xl border border-border bg-surface px-3 py-2.5 text-[11.5px] shadow-btn"
          style={wide ? { left: panelLeft, top: y0, width: panelWidth } : { left: 8, right: 8, top: railY + 32 }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-medium text-fg-3">At threshold</span>
            <span className="num text-[13px] font-semibold text-fg">score ≥ {fmtT(t)}</span>
          </div>
          <div
            className="num mt-1.5 grid items-baseline gap-x-2.5 gap-y-1 border-t border-border pt-1.5"
            style={{ gridTemplateColumns: wide ? 'minmax(0,1fr) repeat(6, auto)' : 'minmax(0,1fr) repeat(4, auto)' }}
          >
            <span className="text-[10.5px] text-fg-3">Model</span>
            <span className="text-right text-[10.5px] text-fg-3">{isRoc ? 'AUC' : 'AP'}</span>
            {wide && <span className="text-right text-[10.5px] text-fg-3">{isRoc ? 'AP' : 'AUC'}</span>}
            <span className="text-right text-[10.5px] text-fg-3">{isRoc ? 'TPR' : 'Prec.'}</span>
            <span className="text-right text-[10.5px] text-fg-3">{isRoc ? 'FPR' : 'Recall'}</span>
            {wide && <span className="text-right text-[10.5px] text-fg-3">{isRoc ? 'Prec.' : 'FPR'}</span>}
            <span className="text-right text-[10.5px] text-fg-3">F1</span>
            {ms.map((m, i) => {
              const o = ops[i]
              const e = evals[i]
              const off = lead != null && lead !== i
              const row = cn('transition-opacity duration-150', off && 'opacity-45')
              const hov = {
                onPointerEnter: (ev: PointerEvent) => ev.pointerType === 'mouse' && (setLead(i), setActive(true)),
                onPointerLeave: (ev: PointerEvent) => ev.pointerType === 'mouse' && setActive(false),
                onClick: () => setLead((c) => (c === i ? null : i)),
              }
              const first = isRoc ? e.auc : e.ap
              const second = isRoc ? e.ap : e.auc
              const cells = isRoc ? [pct(o.tpr), pct(o.fpr), ...(wide ? [pct(o.precision)] : [])] : [pct(o.precision), pct(o.recall), ...(wide ? [pct(o.fpr)] : [])]
              return [
                <span key={`n${i}`} {...hov} className={cn(row, 'flex min-w-0 cursor-default items-center gap-1.5 font-medium text-fg')}>
                  <KeyMark color={m.color} kind="line" />
                  <span className="truncate">{m.label}</span>
                </span>,
                <span key={`a${i}`} {...hov} className={cn(row, 'text-right font-semibold text-fg')}>
                  {nf.fixed(first, 3)}
                </span>,
                wide && (
                  <span key={`b${i}`} {...hov} className={cn(row, 'text-right text-fg-3')}>
                    {nf.fixed(second, 3)}
                  </span>
                ),
                ...cells.map((c, k) => (
                  <span key={`c${i}${k}`} {...hov} className={cn(row, 'text-right text-fg-2')}>
                    {c}
                  </span>
                )),
                <span key={`f${i}`} {...hov} className={cn(row, 'text-right font-medium text-fg')}>
                  {f2(o.f1)}
                </span>,
              ]
            })}
          </div>
          {wide && ops[L] && (
            <div className="mt-2 border-t border-border pt-1.5">
              <div className="mb-1 flex items-center justify-between text-[10.5px] text-fg-3">
                <span className="flex min-w-0 items-center gap-1.5">
                  <KeyMark color={ms[L].color} kind="dot" />
                  <span className="truncate">{ms[L].label} · confusion at t</span>
                </span>
                <span className="num shrink-0">flags {nf.pct(ops[L].flagged, 1)}</span>
              </div>
              <div className="num grid grid-cols-4 gap-1 text-center">
                {[
                  { k: 'TP', v: ops[L].tp, tone: 'var(--teal)' },
                  { k: 'FP', v: ops[L].fp, tone: 'var(--red)' },
                  { k: 'FN', v: ops[L].fn, tone: 'var(--orange)' },
                  { k: 'TN', v: ops[L].tn, tone: 'var(--fg-3)' },
                ].map((c) => (
                  <div key={c.k} className="rounded-md px-1 py-1" style={{ background: `color-mix(in oklab, ${c.tone} 10%, var(--surface))` }}>
                    <div className="text-[10px] font-medium" style={{ color: c.tone }}>
                      {c.k}
                    </div>
                    <div className="text-[12px] font-semibold text-fg">{nf.int(c.v)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-fg-3">
            {evals[0] && (
              <span className="num">
                n = {nf.int(evals[0].P + evals[0].N)} · {nf.int(evals[0].P)} {positiveLabel.toLowerCase()} ({nf.pct(prevalence, 1)})
              </span>
            )}
            {markBestF1 && (
              <span className="flex items-center gap-1">
                <svg width={9} height={9} viewBox="0 0 9 9" aria-hidden>
                  <path d="M4.5 0.5l4 4-4 4-4-4z" fill="none" stroke="currentColor" />
                </svg>
                max F1
              </span>
            )}
          </div>
        </div>
      )}
      {W > 0 && showStats && <ExportMirror target={panelRef} />}

      {W > 0 && hoverOn && ops[L] && (
        <SciTip
          x={opXY(ops[L]).x}
          y={opXY(ops[L]).y}
          W={W}
          width={214}
          title={
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: ms[L].color }} />
              {ms[L].label}
            </span>
          }
          subtitle={`t = ${fmtT(t)}`}
          rows={[
            { label: 'TPR (recall)', value: pct(ops[L].tpr), sub: `${nf.int(ops[L].tp)} / ${nf.int(ops[L].tp + ops[L].fn)}` },
            { label: 'FPR', value: pct(ops[L].fpr), sub: `${nf.int(ops[L].fp)} / ${nf.int(ops[L].fp + ops[L].tn)}` },
            { label: 'Precision', value: pct(ops[L].precision) },
            { label: 'F1', value: f2(ops[L].f1) },
          ]}
          foot="Click to keep this threshold"
        />
      )}

      {ms.length > 0 && (
        <div className="sr-only" aria-live="polite">
          {active || committed != null ? live : ''}
        </div>
      )}

      <ChartDataTable
        caption={`${label}. Operating points on an even grid of thresholds.`}
        columns={[
          { key: 'model', label: 'Model' },
          { key: 'threshold', label: 'Threshold', format: (v) => fmtT(v as number) },
          { key: 'tpr', label: 'TPR', format: (v) => nf.pct(v as number, 1) },
          { key: 'fpr', label: 'FPR', format: (v) => nf.pct(v as number, 1) },
          { key: 'precision', label: 'Precision', format: (v) => (v == null ? '—' : nf.pct(v as number, 1)) },
          { key: 'f1', label: 'F1', format: (v) => (v == null ? '—' : nf.fixed(v as number, 3)) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
