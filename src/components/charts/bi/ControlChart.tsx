import { useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, usePlotPointer } from '../science/parts'
import { Readout, type ReadoutRow } from './Readout'
import { useChartNav } from './interaction'
import { biNumbers, dodge, niceTicks, textW } from './util'
import { dateLabel, sgn } from './bi-b-util'

/* ------------------------------------------------------------------ */
/*  Maths: control limits and run rules                               */
/* ------------------------------------------------------------------ */

/**
 * Control-chart constants by subgroup size n (Montgomery, "Introduction to Statistical
 * Quality Control", Appendix VI): d2 = E[R]/σ, A2 = 3/(d2·√n), D3/D4 the R-chart factors.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export const CONTROL_CONSTANTS: Record<number, { d2: number; A2: number; D3: number; D4: number }> = {
  2: { d2: 1.128, A2: 1.88, D3: 0, D4: 3.267 },
  3: { d2: 1.693, A2: 1.023, D3: 0, D4: 2.574 },
  4: { d2: 2.059, A2: 0.729, D3: 0, D4: 2.282 },
  5: { d2: 2.326, A2: 0.577, D3: 0, D4: 2.114 },
  6: { d2: 2.534, A2: 0.483, D3: 0, D4: 2.004 },
  7: { d2: 2.704, A2: 0.419, D3: 0.076, D4: 1.924 },
  8: { d2: 2.847, A2: 0.373, D3: 0.136, D4: 1.864 },
  9: { d2: 2.97, A2: 0.337, D3: 0.184, D4: 1.816 },
  10: { d2: 3.078, A2: 0.308, D3: 0.223, D4: 1.777 },
}

export type ControlMode = 'xmr' | 'xbar-r' | 'p'

export type ControlInput =
  | { mode: 'xmr'; values: number[]; phases?: (string | undefined)[] }
  | { mode: 'xbar-r'; subgroups: number[][]; phases?: (string | undefined)[] }
  | { mode: 'p'; counts: number[]; sizes: number[]; phases?: (string | undefined)[] }

export interface ControlPhase {
  phase: string
  /** First index (inclusive) and end (exclusive) in the input. */
  start: number
  end: number
  /** Centre line: x̄ (X–mR), x̿ (x̄–R) or p̄ (p chart). */
  center: number
  /** σ of the plotted statistic (for p charts, at the average subgroup size). */
  sigma: number
  /** Per-point σ, UCL, LCL and plotted value, local to the phase. */
  sigmas: number[]
  ucl: number[]
  lcl: number[]
  values: number[]
  /** Moving range (X–mR) or subgroup range (x̄–R); null where undefined. Empty for p charts. */
  ranges: (number | null)[]
  rangeCenter: number
  rangeUcl: number
  rangeLcl: number
}

const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN)
const K = (n: number) => CONTROL_CONSTANTS[Math.max(2, Math.min(10, Math.round(n)))]

/**
 * Control limits for an individuals (X–mR), x̄–R or p chart, recomputed for each phase
 * (a new phase starts wherever `phases[i]` changes).
 * - X–mR: σ̂ = MR̄ / d2 (d2 = 1.128), limits x̄ ± 3σ̂; MR chart UCL = D4·MR̄ = 3.267·MR̄.
 * - x̄–R: limits x̿ ± A2·R̄; R chart D3·R̄ … D4·R̄; σ of x̄ = R̄ / (d2·√n).
 * - p: p̄ = Σd / Σn, limits p̄ ± 3·√(p̄(1 − p̄)/nᵢ) per subgroup, clipped to [0, 1].
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function controlLimits(input: ControlInput): ControlPhase[] {
  const n = input.mode === 'xmr' ? input.values.length : input.mode === 'xbar-r' ? input.subgroups.length : input.counts.length
  const ph = input.phases
  const out: ControlPhase[] = []
  let s = 0
  for (let i = 1; i <= n; i++) {
    if (i < n && (ph?.[i] ?? '') === (ph?.[s] ?? '')) continue
    const e = i
    const name = ph?.[s] ?? ''
    if (input.mode === 'xmr') {
      const v = input.values.slice(s, e)
      const mr = v.map((x, k) => (k ? Math.abs(x - v[k - 1]) : null))
      const mrs = mr.filter((m): m is number => m != null)
      const mrBar = mrs.length ? mean(mrs) : 0
      const c = mean(v)
      const sig = mrBar / 1.128
      out.push({ phase: name, start: s, end: e, center: c, sigma: sig, sigmas: v.map(() => sig), ucl: v.map(() => c + 3 * sig), lcl: v.map(() => c - 3 * sig), values: v, ranges: mr, rangeCenter: mrBar, rangeUcl: 3.267 * mrBar, rangeLcl: 0 })
    } else if (input.mode === 'xbar-r') {
      const g = input.subgroups.slice(s, e)
      const means = g.map(mean)
      const r = g.map((x) => Math.max(...x) - Math.min(...x))
      const sizes = g.map((x) => x.length)
      const size = mode(sizes)
      const k = K(size)
      const c = mean(means)
      const rBar = mean(r)
      const sig = rBar / k.d2 / Math.sqrt(size)
      out.push({ phase: name, start: s, end: e, center: c, sigma: sig, sigmas: means.map(() => sig), ucl: means.map(() => c + k.A2 * rBar), lcl: means.map(() => c - k.A2 * rBar), values: means, ranges: r, rangeCenter: rBar, rangeUcl: k.D4 * rBar, rangeLcl: k.D3 * rBar })
    } else {
      const d = input.counts.slice(s, e)
      const sz = input.sizes.slice(s, e)
      const tot = sz.reduce((a, b) => a + b, 0)
      const p = tot ? d.reduce((a, b) => a + b, 0) / tot : 0
      const sig = (m: number) => Math.sqrt((p * (1 - p)) / Math.max(1, m))
      const sigmas = sz.map(sig)
      out.push({
        phase: name,
        start: s,
        end: e,
        center: p,
        sigma: sig(tot / Math.max(1, sz.length)),
        sigmas,
        ucl: sigmas.map((q) => Math.min(1, p + 3 * q)),
        lcl: sigmas.map((q) => Math.max(0, p - 3 * q)),
        values: d.map((x, k) => (sz[k] ? x / sz[k] : 0)),
        ranges: [],
        rangeCenter: NaN,
        rangeUcl: NaN,
        rangeLcl: NaN,
      })
    }
    s = i
  }
  return out
}

function mode(a: number[]) {
  const c = new Map<number, number>()
  let best = a[0] ?? 2
  for (const v of a) {
    c.set(v, (c.get(v) ?? 0) + 1)
    if (c.get(v)! > (c.get(best) ?? 0)) best = v
  }
  return best
}

export type Ruleset = 'western-electric' | 'nelson'

/** Plain descriptions of each rule, by ruleset and number. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export const RULE_TEXT: Record<Ruleset, Record<number, string>> = {
  'western-electric': {
    1: 'One point beyond 3σ',
    2: '2 of 3 beyond 2σ, same side',
    3: '4 of 5 beyond 1σ, same side',
    4: '8 in a row on one side of CL',
  },
  nelson: {
    1: 'One point beyond 3σ',
    2: '9 in a row on one side of CL',
    3: '6 in a row rising or falling',
    4: '14 in a row alternating',
    5: '2 of 3 beyond 2σ, same side',
    6: '4 of 5 beyond 1σ, same side',
    7: '15 in a row within 1σ',
    8: '8 in a row beyond 1σ, either side',
  },
}

export interface RuleHits {
  /** Per rule: indices where the rule fires (the pattern completes) and every point in a firing pattern. */
  byRule: Record<number, { trigger: number[]; points: number[] }>
  /** Per point: the rule numbers that fire at it. */
  byPoint: number[][]
  /** Per point: whether it belongs to any firing pattern. */
  inPattern: boolean[]
}

/**
 * Western Electric (1956) or Nelson (1984) run rules on a control chart's values.
 * `center` and `sigma` are scalars or per-point arrays (p charts with varying limits).
 * Western Electric: 1 beyond 3σ · 2 two of three beyond 2σ · 3 four of five beyond 1σ ·
 * 4 eight in a row on one side. Nelson: 1 beyond 3σ · 2 nine on one side · 3 six rising or
 * falling · 4 fourteen alternating · 5 two of three beyond 2σ · 6 four of five beyond 1σ ·
 * 7 fifteen within 1σ · 8 eight beyond 1σ on either side. "k of n" rules count same-side
 * points in the n-point window ending at the firing point, which must itself be one of them.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function nelsonRules(
  values: number[],
  center: number | number[],
  sigma: number | number[],
  { ruleset = 'nelson', rules }: { ruleset?: Ruleset; rules?: number[] } = {},
): RuleHits {
  const n = values.length
  const z = values.map((v, i) => {
    const c = typeof center === 'number' ? center : center[i]
    const s = typeof sigma === 'number' ? sigma : sigma[i]
    return s > 0 ? (v - c) / s : 0
  })
  const all = ruleset === 'nelson' ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4]
  const on = new Set(rules ?? all)
  const byRule: RuleHits['byRule'] = {}
  const byPoint: number[][] = values.map(() => [])
  const member = new Array<boolean>(n).fill(false)
  const add = (rule: number, i: number, pts: number[]) => {
    const r = (byRule[rule] ??= { trigger: [], points: [] })
    r.trigger.push(i)
    byPoint[i].push(rule)
    for (const p of pts) {
      member[p] = true
      if (!r.points.includes(p)) r.points.push(p)
    }
  }
  const kOfN = (rule: number, k: number, w: number, thr: number) => {
    for (let i = 0; i < n; i++)
      for (const side of [1, -1]) {
        if (side * z[i] <= thr) continue
        const pts: number[] = []
        for (let j = Math.max(0, i - w + 1); j <= i; j++) if (side * z[j] > thr) pts.push(j)
        if (pts.length >= k) add(rule, i, pts)
      }
  }
  const run = (rule: number, len: number, test: (i: number) => number) => {
    // test → a key; consecutive equal non-zero keys form a run
    let startI = 0
    for (let i = 0; i < n; i++) {
      const key = test(i)
      if (!key || (i > 0 && key !== test(i - 1))) startI = i
      if (key && i - startI + 1 >= len) add(rule, i, range(startI, i))
    }
  }
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, k) => a + k)
  const side = (i: number) => (z[i] > 0 ? 1 : z[i] < 0 ? -1 : 0)
  const trend = (rule: number, len: number) => {
    // len points with len − 1 strictly monotone steps
    let startI = 0
    let dir = 0
    for (let i = 1; i < n; i++) {
      const d = Math.sign(values[i] - values[i - 1])
      if (!d || d !== dir) startI = i - 1
      dir = d
      if (d && i - startI + 1 >= len) add(rule, i, range(startI, i))
    }
  }
  const alternating = (rule: number, len: number) => {
    let startI = 0
    let prev = 0
    for (let i = 1; i < n; i++) {
      const d = Math.sign(values[i] - values[i - 1])
      if (!d) startI = i
      else if (prev && d === prev) startI = i - 1
      else if (!prev) startI = i - 1
      prev = d
      if (d && i - startI + 1 >= len) add(rule, i, range(startI, i))
    }
  }
  if (on.has(1))
    for (let i = 0; i < n; i++) if (Math.abs(z[i]) > 3) add(1, i, [i])
  if (ruleset === 'western-electric') {
    if (on.has(2)) kOfN(2, 2, 3, 2)
    if (on.has(3)) kOfN(3, 4, 5, 1)
    if (on.has(4)) run(4, 8, side)
  } else {
    if (on.has(2)) run(2, 9, side)
    if (on.has(3)) trend(3, 6)
    if (on.has(4)) alternating(4, 14)
    if (on.has(5)) kOfN(5, 2, 3, 2)
    if (on.has(6)) kOfN(6, 4, 5, 1)
    if (on.has(7)) run(7, 15, (i) => (Math.abs(z[i]) < 1 ? 1 : 0))
    if (on.has(8)) run(8, 8, (i) => (Math.abs(z[i]) > 1 ? 1 : 0))
  }
  for (const r of all) {
    if (!on.has(r)) continue
    byRule[r] ??= { trigger: [], points: [] }
    byRule[r].points.sort((a, b) => a - b)
  }
  for (const p of byPoint) p.sort((a, b) => a - b)
  return { byRule, byPoint, inPattern: member }
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

export interface ControlPoint {
  /** ISO date or a subgroup label ("Lot 14"). */
  label: string
  /** X–mR: the individual measurement. */
  value?: number
  /** x̄–R: the subgroup's measurements. */
  subgroup?: number[]
  /** p chart: nonconforming count and subgroup size. */
  count?: number
  size?: number
  /** Phase name; limits are recalculated wherever it changes (e.g. after a process change). */
  phase?: string
}

export interface ControlChartProps {
  data: ControlPoint[]
  mode?: ControlMode
  ruleset?: Ruleset
  /** Rule numbers to evaluate (default: all in the ruleset). */
  rules?: number[]
  /** Shade the A / B / C zones (±1σ, ±2σ, ±3σ). */
  zones?: boolean
  /** Second panel with the moving range / range (X–mR and x̄–R only). */
  rangePanel?: boolean
  format?: (v: number) => string
  /** Unit suffix for values, e.g. "h". */
  unit?: string
  /** Name of the measure, e.g. "Fulfilment time". */
  valueLabel?: string
  /** Noun for one subgroup in the readout, e.g. "Day". */
  subgroupNoun?: string
  height?: number
  locale?: string
  className?: string
  ariaLabel?: string
}

const ISO = /^\d{4}-\d{2}-\d{2}/
const ZONE_TINT = { A: 'var(--red)', B: 'var(--amber)', C: 'var(--green)' }

/**
 * Statistical process control chart: individuals with a moving-range panel (`xmr`),
 * subgroup means with a range panel (`xbar-r`) or proportion nonconforming with
 * limits that step with each subgroup's size (`p`). Draws the centre line, UCL / LCL
 * and the A / B / C zones at ±1σ / ±2σ / ±3σ; evaluates Western Electric or Nelson run
 * rules per phase and flags firing points with their rule numbers, with a rule legend
 * (hover a rule to light its points). Phases (a `phase` change in the data) get their
 * own limits and a labelled divider.
 * Data: `{ label, value | subgroup | count + size, phase? }[]`.
 *
 * Interaction: hover, tap or drag across points for value, limits, σ distance and the
 * rules that fired; Tab to the chart, then ←/→ (Home/End) step points, Esc clears.
 * Comfortable from 20 to ~400 subgroups.
 */
export function ControlChart({
  data,
  mode = 'xmr',
  ruleset = 'western-electric',
  rules,
  zones = true,
  rangePanel = true,
  format: formatIn,
  unit = '',
  valueLabel,
  subgroupNoun = 'Point',
  height = 460,
  locale,
  className,
  ariaLabel,
}: ControlChartProps) {
  const [ref, { width }] = useMeasure()
  const legendRef = useRef<HTMLDivElement>(null)
  const nums = biNumbers(locale)
  const isP = mode === 'p'
  const format = formatIn ?? (isP ? (v: number) => `${nums.fixed(v * 100, 1)}%` : (v: number) => nums.fixed(v, 1) + (unit ? ` ${unit}` : ''))
  const [hover, setHover] = useState<number | null>(null)
  const [ruleHover, setRuleHover] = useState<number | null>(null)

  const phases = useMemo(() => {
    const ph = data.map((d) => d.phase)
    if (mode === 'xmr') return controlLimits({ mode, values: data.map((d) => d.value ?? NaN), phases: ph })
    if (mode === 'xbar-r') return controlLimits({ mode, subgroups: data.map((d) => d.subgroup ?? []), phases: ph })
    return controlLimits({ mode, counts: data.map((d) => d.count ?? 0), sizes: data.map((d) => d.size ?? 0), phases: ph })
  }, [data, mode])

  const ruleKey = rules?.join(',') ?? ''
  const hits = useMemo(() => {
    const n = data.length
    const byPoint: number[][] = Array.from({ length: n }, () => [])
    const inPattern = new Array<boolean>(n).fill(false)
    const byRule: Record<number, { trigger: number[]; points: number[] }> = {}
    const list = ruleKey ? ruleKey.split(',').map(Number) : undefined
    for (const p of phases) {
      const r = nelsonRules(p.values, p.center, p.sigmas, { ruleset, rules: list })
      r.byPoint.forEach((v, k) => (byPoint[p.start + k] = v))
      r.inPattern.forEach((v, k) => (inPattern[p.start + k] = v))
      for (const [k, v] of Object.entries(r.byRule)) {
        const t = (byRule[+k] ??= { trigger: [], points: [] })
        t.trigger.push(...v.trigger.map((i) => i + p.start))
        t.points.push(...v.points.map((i) => i + p.start))
      }
    }
    return { byPoint, inPattern, byRule }
  }, [phases, ruleset, ruleKey, data.length])

  type Pt = { i: number; v: number; cl: number; ucl: number; lcl: number; sig: number; r: number | null; ph: ControlPhase; pi: number }
  const pts: Pt[] = useMemo(
    () => phases.flatMap((p, pi) => p.values.map((v, k) => ({ i: p.start + k, v, cl: p.center, ucl: p.ucl[k], lcl: p.lcl[k], sig: p.sigmas[k], r: p.ranges[k] ?? null, ph: p, pi }))),
    [phases],
  )
  const n = pts.length
  const showRange = rangePanel && !isP

  /* geometry */
  const legendH = 34
  const H = height - legendH
  const pad = { l: 50, r: 96, t: 34, b: 26 }
  const gap = showRange ? 30 : 0
  const avail = H - pad.t - pad.b - gap
  const mainH = showRange ? Math.round(avail * 0.7) : avail
  const rangeH = showRange ? avail - mainH : 0
  const iw = Math.max(10, width - pad.l - pad.r)
  const slot = n ? iw / n : iw
  const x = (i: number) => pad.l + slot * (i + 0.5)
  let lo = Infinity
  let hi = -Infinity
  for (const p of pts) {
    lo = Math.min(lo, p.v, p.lcl, p.cl - 3 * p.sig)
    hi = Math.max(hi, p.v, p.ucl)
  }
  if (isP) lo = Math.max(0, lo)
  if (!Number.isFinite(lo)) [lo, hi] = [0, 1]
  const sp = hi - lo || 1
  const yt = niceTicks(lo - sp * 0.04, hi + sp * 0.06, Math.max(3, Math.round(mainH / 54)))
  const ys = yt.length > 1 ? yt[1] - yt[0] : sp
  const d0 = Math.min(yt[0], lo - sp * 0.04)
  const d1 = Math.max(yt[yt.length - 1], hi + sp * 0.04)
  const y = (v: number) => pad.t + mainH - ((v - d0) / (d1 - d0 || 1)) * mainH
  const tickFmt = (v: number) => (isP ? `${nums.fixed(v * 100, ys * 100 < 1 ? 1 : 0)}%` : nums.fixed(v, ys < 1 ? 1 : 0))

  const rTop = pad.t + mainH + gap
  const rMax = showRange ? Math.max(...pts.map((p) => p.r ?? 0), ...phases.map((p) => p.rangeUcl)) * 1.08 || 1 : 1
  const ry = (v: number) => rTop + rangeH - (v / rMax) * rangeH
  const rTicks = showRange ? niceTicks(0, rMax, 2).filter((t) => t <= rMax) : []

  /* phase-wise step paths for limits and zones (steps change halfway between points) */
  const stepPts = (p: ControlPhase, f: (k: number) => number) => {
    const out: [number, number][] = []
    const len = p.end - p.start
    for (let k = 0; k < len; k++) {
      const a = k === 0 ? pad.l + slot * p.start : x(p.start + k) - slot / 2
      const b = k === len - 1 ? pad.l + slot * p.end : x(p.start + k) + slot / 2
      const v = y(f(k))
      out.push([a, v], [b, v])
    }
    return out
  }
  const P = (q: [number, number][]) => q.map(([a, b], k) => `${k ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('')
  const bandPath = (p: ControlPhase, f0: (k: number) => number, f1: (k: number) => number) => P(stepPts(p, f0)) + P(stepPts(p, f1).reverse()).replace(/^M/, 'L') + 'Z'
  const clip = (v: number) => (isP ? Math.max(0, Math.min(1, v)) : v)

  /* badges: one per run of identical trigger sets */
  const badges: { i: number; rules: number[] }[] = []
  for (let i = 0; i < n; i++) {
    const r = hits.byPoint[i]
    if (!r.length) continue
    const prev = i > 0 ? hits.byPoint[i - 1] : []
    if (prev.join() === r.join() && pts[i - 1]?.pi === pts[i].pi && !r.includes(1)) continue
    badges.push({ i, rules: r })
  }
  const badgeX = dodge(
    badges.map((b) => x(b.i)),
    20,
    pad.l,
    pad.l + iw,
  )

  const ruleCounts = Object.entries(hits.byRule)
    .map(([k, v]) => ({ rule: +k, count: v.trigger.length, points: new Set(v.points) }))
    .sort((a, b) => a.rule - b.rule)
  const fired = ruleCounts.filter((r) => r.count > 0)
  const totalFlag = hits.byPoint.filter((r) => r.length).length

  const pointer = usePlotPointer<SVGSVGElement>(
    (px) => {
      if (px < pad.l - 6 || px > pad.l + iw + 6 || !n) return setHover(null)
      setHover(Math.max(0, Math.min(n - 1, Math.floor((px - pad.l) / slot))))
    },
    () => setHover(null),
  )
  const nav = useChartNav({ count: n, onMove: (p) => setHover(p.i), onClear: () => setHover(null), start: hover != null ? { i: hover, j: 0 } : null })

  const fmtLabel = (s: string) => (ISO.test(s) ? dateLabel(s, 'short', locale) : s)
  const xTickEvery = Math.max(1, Math.ceil(64 / slot))
  const measure = valueLabel ?? (isP ? 'Proportion nonconforming' : mode === 'xbar-r' ? 'Subgroup mean' : 'Value')
  const rangeName = mode === 'xmr' ? 'Moving range' : 'Range'

  const hp = hover != null ? pts[hover] : null
  const zOf = (p: Pt) => (p.sig > 0 ? (p.v - p.cl) / p.sig : 0)
  const zoneOf = (z: number) => (Math.abs(z) > 3 ? 'beyond limits' : Math.abs(z) > 2 ? 'zone A' : Math.abs(z) > 1 ? 'zone B' : 'zone C')

  const label =
    ariaLabel ??
    `${mode === 'p' ? 'p chart' : mode === 'xbar-r' ? 'X-bar and R chart' : 'Individuals and moving range chart'} of ${measure.toLowerCase()}, ${n} points in ${phases.length} phase${phases.length > 1 ? 's' : ''}; ${totalFlag} points flagged by ${ruleset === 'nelson' ? 'Nelson' : 'Western Electric'} rules`

  const pillW = (t: string) => textW(t, 10, 600) + 10

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      {...nav.root}
      className={cn('relative w-full select-none', className)}
      style={{ ...nav.root.style, height }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
    >
      {width > 0 && (
        <svg width={width} height={H} className="block overflow-visible" {...pointer}>
          {/* zones + limits per phase */}
          {phases.map((p, pi) => {
            const len = p.end - p.start
            const xa = pad.l + slot * p.start
            const xb = pad.l + slot * p.end
            const at = (k: number, m: number) => clip(p.center + m * p.sigmas[k])
            return (
              <g key={pi}>
                {zones &&
                  (['C', 'B', 'A'] as const).map((zn, zi) => (
                    <g key={zn}>
                      <path d={bandPath(p, (k) => at(k, zi), (k) => at(k, zi + 1))} fill={`color-mix(in oklab, ${ZONE_TINT[zn]} ${zn === 'C' ? 4 : 5.5}%, transparent)`} />
                      <path d={bandPath(p, (k) => at(k, -zi), (k) => at(k, -zi - 1))} fill={`color-mix(in oklab, ${ZONE_TINT[zn]} ${zn === 'C' ? 4 : 5.5}%, transparent)`} />
                    </g>
                  ))}
                {zones &&
                  [-2, -1, 1, 2].map((m) => <path key={m} d={P(stepPts(p, (k) => at(k, m)))} fill="none" stroke="var(--border-strong)" strokeDasharray="1 3" />)}
                <path d={P(stepPts(p, (k) => p.ucl[k]))} fill="none" stroke="var(--red)" strokeOpacity={0.8} strokeWidth={1.25} strokeDasharray="5 3" />
                <path d={P(stepPts(p, (k) => p.lcl[k]))} fill="none" stroke="var(--red)" strokeOpacity={0.8} strokeWidth={1.25} strokeDasharray="5 3" />
                <line x1={xa} x2={xb} y1={y(p.center)} y2={y(p.center)} stroke="var(--fg-2)" strokeWidth={1.25} />
                {pi < phases.length - 1 && len * slot > 90 && (
                  <g className="num text-[10px]" pointerEvents="none" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
                    <text x={xb - 6} y={y(p.ucl[len - 1]) - 5} textAnchor="end" fill="color-mix(in oklab, var(--red) 80%, var(--fg))">
                      UCL {tickFmtFull(p.ucl[len - 1])}
                    </text>
                    <text x={xb - 6} y={y(p.lcl[len - 1]) + 13} textAnchor="end" fill="color-mix(in oklab, var(--red) 80%, var(--fg))">
                      LCL {tickFmtFull(p.lcl[len - 1])}
                    </text>
                  </g>
                )}
                {/* phase divider + label */}
                {pi > 0 && <line x1={xa} x2={xa} y1={pad.t - 26} y2={showRange ? rTop + rangeH : pad.t + mainH} stroke="var(--fg-2)" strokeOpacity={0.55} strokeDasharray="3 3" />}
                {(() => {
                  const title = p.phase || `Phase ${pi + 1}`
                  const stat = `CL ${tickFmtFull(p.center)}`
                  const room = xb - xa - 16
                  const full = textW(title, 11, 600) + textW(stat, 11) + 10 <= room
                  return (
                    <text x={xa + 8} y={pad.t - 14} className="text-[11px] font-semibold" fill="var(--fg-2)">
                      {textW(title, 11, 600) <= room ? title : `P${pi + 1}`}
                      {full && (
                        <tspan dx={8} className="num fill-fg-3" fontWeight={400}>
                          {stat}
                        </tspan>
                      )}
                    </text>
                  )
                })()}
                {/* zone letters inside the right edge of the last phase only; others at their right edge if wide */}
                {zones && len * slot > 60 && (
                  <g className="fill-fg-4 text-[9.5px] font-semibold" pointerEvents="none">
                    {(['C', 'B', 'A'] as const).map((zn, zi) =>
                      [1, -1].map((sgnz) => {
                        const k = len - 1
                        const yy = y(at(k, sgnz * (zi + 0.5)))
                        const room = Math.abs(y(at(k, sgnz * (zi + 1))) - y(at(k, sgnz * zi)))
                        return room >= 10 ? (
                          <text key={`${zn}${sgnz}`} x={xb - 6} y={yy + 3.3} textAnchor="end">
                            {zn}
                          </text>
                        ) : null
                      }),
                    )}
                  </g>
                )}
              </g>
            )
          })}

          {/* y axis */}
          {yt.map((t) => (
            <g key={t}>
              <line x1={pad.l - 4} x2={pad.l} y1={y(t)} y2={y(t)} stroke="var(--fg-4)" />
              <text x={pad.l - 8} y={y(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[11px]">
                {tickFmt(t)}
              </text>
            </g>
          ))}
          <line x1={pad.l} x2={pad.l + iw} y1={pad.t + mainH + 0.5} y2={pad.t + mainH + 0.5} stroke="var(--border-strong)" />
          <text x={pad.l - 8} y={pad.t - 14} textAnchor="end" className="fill-fg-3 text-[11px] font-medium">
            {isP ? '%' : unit}
          </text>

          {/* right-edge limit labels (last phase), dodged */}
          {(() => {
            const p = phases[phases.length - 1]
            if (!p) return null
            const k = p.end - p.start - 1
            const items = [
              { t: 'UCL', v: p.ucl[k], c: 'var(--red)' },
              { t: 'CL', v: p.center, c: 'var(--fg-2)' },
              { t: 'LCL', v: p.lcl[k], c: 'var(--red)' },
            ]
            const yy = dodge(
              items.map((it) => y(it.v)),
              15,
              pad.t,
              pad.t + mainH,
            )
            return items.map((it, j) => (
              <text key={it.t} x={pad.l + iw + 10} y={yy[j] + 4} className="num text-[11px]">
                <tspan fill={it.c} fontWeight={600}>
                  {it.t}
                </tspan>
                <tspan dx={5} className="fill-fg-2">
                  {tickFmtFull(it.v)}
                </tspan>
              </text>
            ))
          })()}

          {/* x labels */}
          {pts.map((p) =>
            p.i % xTickEvery === 0 ? (
              <text key={p.i} x={x(p.i)} y={(showRange ? rTop + rangeH : pad.t + mainH) + 17} textAnchor="middle" className="num fill-fg-3 text-[10.5px]">
                {fmtLabel(data[p.i].label)}
              </text>
            ) : null,
          )}

          {/* series */}
          {phases.map((p, pi) => (
            <path key={pi} d={P(pts.slice(p.start, p.end).map((q) => [x(q.i), y(q.v)]))} fill="none" stroke="var(--fg-3)" strokeWidth={1.25} strokeLinejoin="round" />
          ))}

          {hover != null && (
            <line x1={x(hover)} x2={x(hover)} y1={pad.t - 4} y2={showRange ? rTop + rangeH : pad.t + mainH} stroke="var(--fg-3)" strokeDasharray="2 3" pointerEvents="none" />
          )}

          {pts.map((p) => {
            const trig = hits.byPoint[p.i].length > 0
            const mem = hits.inPattern[p.i]
            const lit = ruleHover != null && (ruleCounts.find((r) => r.rule === ruleHover)?.points.has(p.i) ?? false)
            const dim = ruleHover != null && !lit
            const r = hover === p.i ? 5 : trig ? 4 : 2.75
            return (
              <circle
                key={p.i}
                cx={x(p.i)}
                cy={y(p.v)}
                r={r}
                fill={trig ? 'var(--red)' : mem ? 'color-mix(in oklab, var(--red) 22%, var(--surface))' : 'var(--surface)'}
                stroke={trig || mem ? 'var(--red)' : 'var(--fg-2)'}
                strokeWidth={lit ? 2.5 : 1.5}
                opacity={dim ? 0.35 : 1}
                style={{ transition: 'opacity .15s' }}
              />
            )
          })}

          {/* rule badges */}
          {badges.map((b, k) => {
            const t = b.rules.join('·')
            const w = pillW(t)
            const p = pts[b.i]
            const above = p.v >= p.cl
            const by = above ? y(p.v) - 18 : y(p.v) + 8
            const cy = Math.max(pad.t - 4, Math.min(pad.t + mainH - 12, by))
            return (
              <g key={b.i} transform={`translate(${badgeX[k] - w / 2},${cy})`} pointerEvents="none" opacity={ruleHover != null && !b.rules.includes(ruleHover) ? 0.3 : 1}>
                <rect width={w} height={13} rx={6.5} fill="var(--red)" />
                <text x={w / 2} y={9.6} textAnchor="middle" className="num text-[10px] font-semibold" fill="var(--surface)">
                  {t}
                </text>
              </g>
            )
          })}

          {/* range panel */}
          {showRange && (
            <g>
              <text x={pad.l} y={rTop - 9} className="fill-fg-3 text-[11px] font-medium">
                {rangeName}
              </text>
              {rTicks.map((t) => (
                <g key={t}>
                  <line x1={pad.l - 4} x2={pad.l} y1={ry(t)} y2={ry(t)} stroke="var(--fg-4)" />
                  <text x={pad.l - 8} y={ry(t) + 3.5} textAnchor="end" className="num fill-fg-3 text-[10.5px]">
                    {nums.fixed(t, rTicks[1] - rTicks[0] < 1 ? 1 : 0)}
                  </text>
                </g>
              ))}
              <line x1={pad.l} x2={pad.l + iw} y1={rTop + rangeH + 0.5} y2={rTop + rangeH + 0.5} stroke="var(--border-strong)" />
              {phases.map((p, pi) => {
                const xa = pad.l + slot * p.start
                const xb = pad.l + slot * p.end
                return (
                  <g key={pi}>
                    <rect x={xa} y={ry(p.rangeUcl)} width={xb - xa} height={ry(p.rangeLcl) - ry(p.rangeUcl)} fill="color-mix(in oklab, var(--green) 4%, transparent)" />
                    <line x1={xa} x2={xb} y1={ry(p.rangeUcl)} y2={ry(p.rangeUcl)} stroke="var(--red)" strokeOpacity={0.8} strokeWidth={1.25} strokeDasharray="5 3" />
                    {p.rangeLcl > 0 && <line x1={xa} x2={xb} y1={ry(p.rangeLcl)} y2={ry(p.rangeLcl)} stroke="var(--red)" strokeOpacity={0.8} strokeWidth={1.25} strokeDasharray="5 3" />}
                    <line x1={xa} x2={xb} y1={ry(p.rangeCenter)} y2={ry(p.rangeCenter)} stroke="var(--fg-2)" strokeWidth={1} />
                    <path
                      d={P(pts.slice(p.start, p.end).filter((q) => q.r != null).map((q) => [x(q.i), ry(q.r!)]))}
                      fill="none"
                      stroke="var(--fg-3)"
                      strokeWidth={1}
                      strokeLinejoin="round"
                    />
                    {pts.slice(p.start, p.end).map((q) =>
                      q.r == null ? null : (
                        <circle key={q.i} cx={x(q.i)} cy={ry(q.r)} r={hover === q.i ? 4 : q.r > p.rangeUcl ? 3.5 : 2} fill={q.r > p.rangeUcl ? 'var(--red)' : 'var(--fg-3)'} />
                      ),
                    )}
                  </g>
                )
              })}
              {(() => {
                const p = phases[phases.length - 1]
                const items = [
                  { t: 'UCL', v: p.rangeUcl, c: 'var(--red)' },
                  { t: mode === 'xmr' ? 'MR̄' : 'R̄', v: p.rangeCenter, c: 'var(--fg-2)' },
                ]
                const yy = dodge(
                  items.map((it) => ry(it.v)),
                  14,
                  rTop,
                  rTop + rangeH,
                )
                return items.map((it, j) => (
                  <text key={it.t} x={pad.l + iw + 10} y={yy[j] + 4} className="num text-[10.5px]">
                    <tspan fill={it.c} fontWeight={600}>
                      {it.t}
                    </tspan>
                    <tspan dx={5} className="fill-fg-2">
                      {nums.fixed(it.v, 2)}
                    </tspan>
                  </text>
                ))
              })()}
            </g>
          )}

          {/* keyboard focus ring */}
          {nav.pos && hp && <circle cx={x(hp.i)} cy={y(hp.v)} r={8} fill="none" stroke="var(--accent)" strokeWidth={2} pointerEvents="none" data-focus-ring="" />}
        </svg>
      )}

      {/* rule legend */}
      <div ref={legendRef} className="absolute inset-x-0 bottom-0 flex h-[30px] flex-wrap items-center gap-x-1.5 gap-y-1 overflow-hidden pl-[50px] text-[11.5px] text-fg-3">
        <span className="mr-1.5 font-medium text-fg-2">{ruleset === 'nelson' ? 'Nelson rules' : 'Western Electric rules'}</span>
        {(() => {
          const list = Object.entries(RULE_TEXT[ruleset]).filter(([k]) => !rules || rules.includes(+k))
          const compact = list.length > 4
          const quiet = list.filter(([k]) => !(ruleCounts.find((r) => r.rule === +k)?.count ?? 0))
          return (
            <>
              {list.map(([k, text]) => {
                const c = ruleCounts.find((r) => r.rule === +k)?.count ?? 0
                if (!c && compact) return null
                return (
                  <span
                    key={k}
                    className={cn('inline-flex h-[22px] items-center gap-1.5 rounded-md pr-2 pl-1 transition-colors', c ? 'cursor-default text-fg-2' : 'text-fg-4')}
                    style={{ background: ruleHover === +k ? 'color-mix(in oklab, var(--red) 12%, transparent)' : c ? 'var(--surface-2)' : undefined }}
                    onPointerEnter={() => c && setRuleHover(+k)}
                    onPointerLeave={() => setRuleHover(null)}
                  >
                    <span
                      className="num inline-flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-1 text-[10px] font-semibold"
                      style={c ? { background: 'var(--red)', color: 'var(--surface)' } : { boxShadow: 'inset 0 0 0 1px var(--border-strong)' }}
                    >
                      {k}
                    </span>
                    {text}
                    {c > 0 && <span className="num font-semibold text-fg">×{c}</span>}
                  </span>
                )
              })}
              {compact && quiet.length > 0 && (
                <span className="ml-1 inline-flex items-center gap-1 text-fg-4">
                  {quiet.map(([k, text]) => (
                    <span key={k} title={text} className="num inline-flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-1 text-[10px] font-semibold" style={{ boxShadow: 'inset 0 0 0 1px var(--border-strong)' }}>
                      {k}
                    </span>
                  ))}
                  <span className="ml-0.5">not fired</span>
                </span>
              )}
            </>
          )
        })()}
        {fired.length === 0 && <span className="ml-1 text-fg-3">· in control</span>}
      </div>

      {hp && (
        <Readout
          x={x(hp.i)}
          y={pad.t + 40}
          containerWidth={width}
          containerHeight={height - legendH}
          avoid={{ x0: x(hp.i) - 10, x1: x(hp.i) + 10, y0: 0, y1: H, top: pad.t }}
          eyebrow={`${subgroupNoun} ${hp.i + 1} · ${hp.ph.phase || `Phase ${hp.pi + 1}`}`}
          title={ISO.test(data[hp.i].label) ? dateLabel(data[hp.i].label, 'weekday', locale) : data[hp.i].label}
          headline={format(hp.v)}
          rows={(() => {
            const z = zOf(hp)
            const out: ReadoutRow[] = [
              { label: 'Centre line', value: tickFmtFull(hp.cl), color: 'var(--fg-2)', line: true },
              { label: 'UCL / LCL', value: `${tickFmtFull(hp.ucl)} / ${tickFmtFull(hp.lcl)}`, color: 'var(--red)', line: true },
              { label: 'Distance', value: `${sgn(z, (v) => nums.fixed(v, 2))}σ · ${zoneOf(z)}`, muted: Math.abs(z) <= 2 },
            ]
            if (isP && data[hp.i].size != null) out.push({ label: 'Late / shipped', value: `${data[hp.i].count} / ${nums.int(data[hp.i].size!)}`, muted: true })
            if (showRange && hp.r != null) out.push({ label: rangeName, value: nums.fixed(hp.r, 2), muted: hp.r <= hp.ph.rangeUcl })
            return out
          })()}
          foot={
            hits.byPoint[hp.i].length ? (
              <span className="flex flex-col gap-0.5">
                {hits.byPoint[hp.i].map((r) => (
                  <span key={r} className="text-fg-2">
                    <span className="mr-1 font-semibold" style={{ color: 'var(--red)' }}>
                      Rule {r}
                    </span>
                    {RULE_TEXT[ruleset][r]}
                  </span>
                ))}
              </span>
            ) : hits.inPattern[hp.i] ? (
              'Part of a flagged pattern.'
            ) : (
              'No rule fired.'
            )
          }
          width={232}
        />
      )}
      {nav.pos && hp && (
        <div className="sr-only" aria-live="polite">
          {`${data[hp.i].label}: ${format(hp.v)}${hits.byPoint[hp.i].length ? `, rules ${hits.byPoint[hp.i].join(', ')} fired` : ''}`}
        </div>
      )}
      {width > 0 && <ExportMirror target={legendRef} />}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'label', label: subgroupNoun },
          { key: 'phase', label: 'Phase' },
          { key: 'value', label: measure, format: (v) => format(v as number) },
          { key: 'cl', label: 'CL', format: (v) => tickFmtFull(v as number) },
          { key: 'ucl', label: 'UCL', format: (v) => tickFmtFull(v as number) },
          { key: 'lcl', label: 'LCL', format: (v) => tickFmtFull(v as number) },
          { key: 'rules', label: 'Rules fired' },
        ]}
        rows={controlChartToRows(data, { mode, ruleset, rules })}
      />
    </div>
  )

  function tickFmtFull(v: number) {
    return isP ? `${nums.fixed(v * 100, 1)}%` : nums.fixed(v, Math.abs(v) >= 100 ? 0 : 1)
  }
}

/** Flat rows for CSV: per point the phase, plotted value, limits, σ distance, range and the rules that fired. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function controlChartToRows(data: ControlPoint[], { mode = 'xmr', ruleset = 'western-electric', rules }: { mode?: ControlMode; ruleset?: Ruleset; rules?: number[] } = {}) {
  const ph = data.map((d) => d.phase)
  const phases =
    mode === 'xmr'
      ? controlLimits({ mode, values: data.map((d) => d.value ?? NaN), phases: ph })
      : mode === 'xbar-r'
        ? controlLimits({ mode, subgroups: data.map((d) => d.subgroup ?? []), phases: ph })
        : controlLimits({ mode, counts: data.map((d) => d.count ?? 0), sizes: data.map((d) => d.size ?? 0), phases: ph })
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4
  return phases.flatMap((p, pi) => {
    const hits = nelsonRules(p.values, p.center, p.sigmas, { ruleset, rules })
    return p.values.map((v, k) => ({
      label: data[p.start + k].label,
      phase: p.phase || `Phase ${pi + 1}`,
      value: r4(v),
      cl: r4(p.center),
      ucl: r4(p.ucl[k]),
      lcl: r4(p.lcl[k]),
      sigma: r4(p.sigmas[k] > 0 ? (v - p.center) / p.sigmas[k] : 0),
      range: p.ranges[k] == null ? null : r4(p.ranges[k]!),
      rules: hits.byPoint[k].join(' '),
    }))
  })
}
