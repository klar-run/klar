import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend, Readout, type ReadoutRow } from './Readout'
import { markHover, ringRect, useChartNav } from './interaction'
import { biNumbers, clamp, signed, textW } from './util'

export interface VariancePeriod {
  /** Month, quarter, unit or account name. */
  label: string
  /** Actual (AC). Leave out for periods still to come. */
  actual?: number | null
  /** Forecast (FC): used where there is no actual, drawn hatched. */
  forecast?: number | null
  /** Plan / budget (PL): drawn as an outlined bar. */
  plan?: number | null
  /** Prior year (PY): drawn as a grey bar behind. */
  prior?: number | null
  /** Cost line: a fall is good (variance colours invert). Overrides the chart-wide flag. */
  goodWhenLower?: boolean
}

export interface VarianceRow {
  label: string
  /** 'AC' actual, 'FC' forecast, 'AC+FC' a total that mixes both, 'none' no value. */
  scenario: 'AC' | 'FC' | 'AC+FC' | 'none'
  total: boolean
  value: number | null
  plan: number | null
  prior: number | null
  /** value − plan */
  deltaPlan: number | null
  /** (value − plan) / |plan| */
  deltaPlanPct: number | null
  deltaPrior: number | null
  deltaPriorPct: number | null
  goodWhenLower: boolean
}

const num = (v: number | null | undefined): v is number => v != null && Number.isFinite(v)
const pctOf = (d: number | null, b: number | null) => (d == null || b == null || b === 0 ? null : d / Math.abs(b))

/**
 * Variance rows (IBCS): each period's value (actual, else forecast) against plan and
 * prior year, as absolute and relative variances, plus a total row when `totals` is on.
 * A total sums each scenario over the periods that have it; its variances compare like
 * with like (plan over the periods that have a value).
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function varianceRows(
  data: VariancePeriod[],
  { goodWhenLower = false, totals = true, totalLabel = 'Total' }: { goodWhenLower?: boolean; totals?: boolean; totalLabel?: string } = {},
): VarianceRow[] {
  const out: VarianceRow[] = data.map((d) => {
    const ac = num(d.actual)
    const value = ac ? d.actual! : num(d.forecast) ? d.forecast! : null
    const plan = num(d.plan) ? d.plan : null
    const prior = num(d.prior) ? d.prior : null
    const dP = value != null && plan != null ? value - plan : null
    const dY = value != null && prior != null ? value - prior : null
    return {
      label: d.label,
      scenario: ac ? 'AC' : value != null ? 'FC' : 'none',
      total: false,
      value,
      plan,
      prior,
      deltaPlan: dP,
      deltaPlanPct: pctOf(dP, plan),
      deltaPrior: dY,
      deltaPriorPct: pctOf(dY, prior),
      goodWhenLower: d.goodWhenLower ?? goodWhenLower,
    }
  })
  if (!totals || !out.length) return out
  const sum = (f: (r: VarianceRow) => number | null) => {
    let s = 0
    let any = false
    for (const r of out) {
      const v = f(r)
      if (v != null) {
        s += v
        any = true
      }
    }
    return any ? s : null
  }
  const value = sum((r) => r.value)
  const plan = sum((r) => r.plan)
  const prior = sum((r) => r.prior)
  const dP = sum((r) => r.deltaPlan)
  const dY = sum((r) => r.deltaPrior)
  const planLike = sum((r) => (r.value != null ? r.plan : null))
  const priorLike = sum((r) => (r.value != null ? r.prior : null))
  const hasAc = out.some((r) => r.scenario === 'AC')
  const hasFc = out.some((r) => r.scenario === 'FC')
  const lower = out.every((r) => r.goodWhenLower)
  out.push({
    label: totalLabel,
    scenario: hasAc && hasFc ? 'AC+FC' : hasFc ? 'FC' : hasAc ? 'AC' : 'none',
    total: true,
    value,
    plan,
    prior,
    deltaPlan: dP,
    deltaPlanPct: pctOf(dP, planLike),
    deltaPrior: dY,
    deltaPriorPct: pctOf(dY, priorLike),
    goodWhenLower: lower,
  })
  return out
}

/** Flat rows for CSV export: one per period (and the total), with both variances. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function varianceChartToRows(data: VariancePeriod[], opts?: { goodWhenLower?: boolean; totals?: boolean; totalLabel?: string }) {
  return varianceRows(data, opts).map((r) => ({
    label: r.label,
    scenario: r.scenario,
    value: r.value,
    plan: r.plan,
    prior: r.prior,
    deltaPlan: r.deltaPlan,
    deltaPlanPct: r.deltaPlanPct,
    deltaPrior: r.deltaPrior,
    deltaPriorPct: r.deltaPriorPct,
    goodWhenLower: r.goodWhenLower,
  }))
}

const AC_FILL = 'color-mix(in oklab, var(--fg) 86%, var(--surface))'
const PY_FILL = 'color-mix(in oklab, var(--fg) 24%, var(--surface))'
const PL_STROKE = 'color-mix(in oklab, var(--fg) 88%, var(--surface))'

/**
 * IBCS variance chart: actual (solid), forecast (hatched), plan (outlined) and prior
 * year (grey) per period, with the absolute variance as green / red bars pinned to
 * their own axis and the relative variance as a row of pins, all on one aligned scale
 * (a unit of variance is as long as a unit of value). A totals column sits on its own
 * scale, marked with an axis break. `goodWhenLower` (chart-wide or per row) inverts
 * the colours for cost lines.
 *
 * Data: `VariancePeriod[]` ({ label, actual?, forecast?, plan?, prior? }). Vertical
 * suits months (columns); horizontal suits units or accounts (rows).
 *
 * Interaction: hover, tap or drag across periods; Tab to the chart, then arrows
 * (Home/End) step through periods and the total, Esc clears. Comfortable with 4–24
 * periods vertically and up to ~16 rows horizontally.
 */
export function VarianceChart({
  data,
  compare = 'plan',
  orientation = 'vertical',
  goodWhenLower = false,
  totals = true,
  totalLabel = 'Total',
  showPlan = true,
  showPrior = true,
  height: heightIn,
  format: formatIn,
  deltaFormat: deltaIn,
  unit,
  scenarioLabels: sl,
  legend = true,
  locale,
  className,
  ariaLabel,
}: {
  data: VariancePeriod[]
  /** Which baseline the variance rows measure against. */
  compare?: 'plan' | 'prior'
  orientation?: 'vertical' | 'horizontal'
  /** Cost lines: a value below the baseline is good (green). */
  goodWhenLower?: boolean
  totals?: boolean
  totalLabel?: string
  showPlan?: boolean
  showPrior?: boolean
  /** Default 440 vertical; horizontal grows with the rows (34 px each). */
  height?: number
  /** Value labels (default compact). */
  format?: (v: number) => string
  /** Absolute variance magnitude; the sign is added for you (default `format`). */
  deltaFormat?: (v: number) => string
  /** Short unit shown with the value panel, e.g. "€M". */
  unit?: string
  /** Scenario codes (IBCS defaults AC / FC / PL / PY). */
  scenarioLabels?: Partial<Record<'actual' | 'forecast' | 'plan' | 'prior', string>>
  legend?: boolean
  /** BCP 47 locale for built-in number labels, e.g. 'de-DE' (default en-US). */
  locale?: string
  className?: string
  ariaLabel?: string
}) {
  const [ref, { width }] = useMeasure()
  const [hover, setHover] = useState<number | null>(null)
  const uid = useId().replace(/:/g, '')
  const nums = biNumbers(locale)
  const format = formatIn ?? nums.short
  const dfmt = deltaIn ?? format
  const pctFmt = (p: number) => signed(p * 100, (v) => nums.fixed(v, 1)) + '%'
  const S = { actual: 'AC', forecast: 'FC', plan: 'PL', prior: 'PY', ...sl }
  const base = compare === 'plan' ? S.plan : S.prior
  const vert = orientation === 'vertical'

  const rows = varianceRows(data, { goodWhenLower, totals, totalLabel })
  const n = data.length
  const hasT = totals && n > 0
  const slots = rows.length
  const delta = (r: VarianceRow) => (compare === 'plan' ? r.deltaPlan : r.deltaPrior)
  const deltaPct = (r: VarianceRow) => (compare === 'plan' ? r.deltaPlanPct : r.deltaPriorPct)
  const isGood = (r: VarianceRow, d: number) => (d === 0 ? null : r.goodWhenLower ? d < 0 : d > 0)
  const tone = (r: VarianceRow, d: number) => {
    const g = isGood(r, d)
    return g == null ? 'var(--fg-3)' : g ? 'var(--green)' : 'var(--red)'
  }
  const label = ariaLabel ?? `Variance chart: ${S.actual} against ${S.plan} and ${S.prior}, absolute and relative variance to ${base}`

  /* ---------------- scales ---------------- */
  const months = rows.filter((r) => !r.total)
  const mainVals = (r: VarianceRow) => [r.value, showPlan ? r.plan : null, showPrior ? r.prior : null].filter(num)
  const maxMain = Math.max(1e-9, ...months.flatMap(mainVals))
  const ds = months.map(delta).filter(num)
  const dPos = Math.max(0, ...ds)
  const dNeg = Math.max(0, ...ds.map((d) => -d))
  const ps = rows.map(deltaPct).filter(num)
  const pPos = Math.max(0.001, ...ps)
  const pNeg = Math.max(0, ...ps.map((p) => -p))
  const tr = hasT ? rows[rows.length - 1] : null
  const maxTotal = tr ? Math.max(1e-9, ...mainVals(tr)) : 1

  const legendH = legend ? 30 : 0
  const height = heightIn ?? (vert ? 440 : Math.max(300, 72 + legendH + slots * 34 + (hasT ? 14 : 0)))
  const H = height - legendH
  const brk = hasT ? 16 : 0 // gap before the totals slot

  // Along the value axis: room for labels and the panels.
  const lblMain = vert ? 18 : 44
  const lblD = vert ? 16 : 44
  const minD = vert ? 40 : 96
  const gap = vert ? 14 : 18
  const scenarioMix = vert && rows.some((r) => r.scenario === 'FC') && rows.some((r) => r.scenario === 'AC')

  let catStart: number
  let catLen: number
  let valStart: number
  let valLen: number
  if (vert) {
    catStart = 68
    catLen = Math.max(10, width - catStart - 10)
    valStart = 10
    valLen = Math.max(60, H - valStart - 26 - (scenarioMix ? 16 : 0))
  } else {
    const lw = Math.min(150, Math.max(64, ...rows.map((r) => textW(r.label, 12, r.total ? 600 : 400))) + 16)
    catStart = 30
    catLen = Math.max(10, H - catStart - 6)
    valStart = lw
    valLen = Math.max(60, width - lw - 8)
  }
  const pctLen = vert ? clamp(valLen * 0.2, 60, 96) : clamp(valLen * 0.2, 110, 170)
  const R = valLen - pctLen - gap * 2
  let k = (R - lblMain - lblD * 2) / (maxMain + dPos + dNeg)
  let dLen = (dPos + dNeg) * k + lblD * 2
  if (dLen < minD) {
    k = (R - lblMain - minD) / maxMain
    dLen = minD
  }
  k = Math.max(0, k)
  const mainLen = R - dLen
  const kT = (maxMain * k) / maxTotal

  // Panels along the value axis, in screen order.
  const order = vert ? (['pct', 'delta', 'main'] as const) : (['main', 'delta', 'pct'] as const)
  const lens = { pct: pctLen, delta: dLen, main: mainLen }
  const start: Record<'pct' | 'delta' | 'main', number> = { pct: 0, delta: 0, main: 0 }
  {
    let p = valStart
    for (const o of order) {
      start[o] = p
      p += lens[o] + gap
    }
  }
  const sgn = vert ? -1 : 1
  // zero positions
  const mainZero = vert ? start.main + mainLen : start.main
  const dSpan = (dPos + dNeg) * k
  const dZero = vert ? start.delta + (dLen - dSpan) / 2 + dPos * k : start.delta + (dLen - dSpan) / 2 + dNeg * k
  const pLbl = vert ? 15 : 46
  const kp = (pctLen - pLbl * 2) / (pPos + pNeg)
  const pZero = vert ? start.pct + pLbl + pPos * kp : start.pct + pLbl + pNeg * kp
  const vMain = (v: number, total: boolean) => mainZero + sgn * v * (total ? kT : k)
  const vDelta = (d: number, total: boolean) => {
    const lim = (dLen - (dLen - dSpan) / 2) - 2
    const raw = d * (total ? kT : k)
    return dZero + sgn * clamp(raw, -lim, lim)
  }
  const vPct = (p: number) => pZero + sgn * clamp(p * kp, -(pctLen - pLbl), pctLen - pLbl)

  const cw = (catLen - brk) / Math.max(1, slots)
  const c0 = (i: number) => catStart + i * cw + (hasT && i === slots - 1 ? brk : 0)
  const cc = (i: number) => c0(i) + cw / 2
  const bw = vert ? Math.min(30, cw * 0.44) : Math.min(16, cw * 0.46)
  const off = bw * 0.32

  /** A rect from cat [a, a+s] and value-axis screen coords [p, q]. */
  const box = (a: number, s: number, p: number, q: number) =>
    vert ? { x: a, y: Math.min(p, q), width: s, height: Math.abs(q - p) } : { x: Math.min(p, q), y: a, width: Math.abs(q - p), height: s }
  const pt = (c: number, v: number) => (vert ? { x: c, y: v } : { x: v, y: c })
  /** Text beyond a bar end, on the side the bar points to. */
  const endText = (c: number, v: number, dir: 1 | -1, pad = 5) =>
    vert
      ? { x: c, y: v + (dir * sgn > 0 ? pad + 9 : -pad), textAnchor: 'middle' as const }
      : { x: v + dir * pad, y: c + 4, textAnchor: dir > 0 ? ('start' as const) : ('end' as const) }

  const nav = useChartNav({
    count: slots,
    axis: vert ? 'x' : 'y',
    onMove: (p) => setHover(p.i),
    onClear: () => setHover(null),
    start: hover != null ? { i: hover, j: 0 } : null,
  })

  const hr = hover != null ? rows[hover] : null
  const scen = (r: VarianceRow) => (r.scenario === 'FC' ? S.forecast : r.scenario === 'AC+FC' ? `${S.actual}+${S.forecast}` : S.actual)
  const deltaRows = (r: VarianceRow, which: 'plan' | 'prior'): ReadoutRow[] => {
    const d = which === 'plan' ? r.deltaPlan : r.deltaPrior
    const p = which === 'plan' ? r.deltaPlanPct : r.deltaPriorPct
    const code = which === 'plan' ? S.plan : S.prior
    if (d == null) return []
    return [{ label: `Δ${code}`, value: `${signed(d, dfmt)}${p != null ? `  ·  ${pctFmt(p)}` : ''}`, color: tone(r, d), muted: which !== compare }]
  }

  const fcRows = rows.map((r) => r.scenario === 'FC')
  const vLabelsFit = vert ? cw >= textW(format(maxMain), 10.5) + 4 : true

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
        <svg width={width} height={H} className="overflow-visible">
          <defs>
            <pattern id={`${uid}-fc`} width={4.5} height={4.5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={4.5} height={4.5} fill="var(--surface)" />
              <line x1={0} x2={0} y1={0} y2={4.5} stroke={AC_FILL} strokeWidth={1.6} />
            </pattern>
            {(['green', 'red'] as const).map((c) => (
              <pattern key={c} id={`${uid}-${c}`} width={4.5} height={4.5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={4.5} height={4.5} fill={`color-mix(in oklab, var(--${c}) 18%, var(--surface))`} />
                <line x1={0} x2={0} y1={0} y2={4.5} stroke={`var(--${c})`} strokeWidth={1.8} />
              </pattern>
            ))}
          </defs>

          {/* totals panel tint */}
          {hasT && (
            <rect
              {...box(c0(slots - 1) - 2, cw + 4, valStart - (vert ? 4 : 0), valStart + valLen + (vert ? 22 : 0))}
              rx={8}
              fill="color-mix(in oklab, var(--fg) 3.5%, transparent)"
            />
          )}
          {/* hover band */}
          {hover != null && (
            <rect
              {...box(c0(hover) + 1, cw - 2, valStart - (vert ? 4 : 0), valStart + valLen + (vert ? 22 : 0))}
              rx={7}
              fill="color-mix(in oklab, var(--accent) 7%, transparent)"
            />
          )}

          {/* panel titles */}
          {vert ? (
            <g className="text-[11px]">
              <text x={8} y={vPct(0) + 4} className="fill-fg-2 font-semibold">{`Δ${base} %`}</text>
              <text x={8} y={dZero + 4} className="fill-fg-2 font-semibold">{`Δ${base}`}</text>
              <text x={8} y={start.main + lblMain + 2} className="fill-fg-2 font-semibold">
                {S.actual}
              </text>
              {unit && (
                <text x={8} y={start.main + lblMain + 16} className="fill-fg-3 text-[10.5px]">
                  {unit}
                </text>
              )}
            </g>
          ) : (
            <g className="text-[11px]">
              <text x={start.main} y={14} className="fill-fg-2 font-semibold">
                {[S.actual, showPlan && S.plan, showPrior && S.prior].filter(Boolean).join(' · ')}
                {unit && <tspan className="fill-fg-3 font-normal">{`  ${unit}`}</tspan>}
              </text>
              <text x={dZero} y={14} textAnchor="middle" className="fill-fg-2 font-semibold">{`Δ${base}`}</text>
              <text x={pZero} y={14} textAnchor="middle" className="fill-fg-2 font-semibold">{`Δ${base} %`}</text>
            </g>
          )}

          {/* ---------- main panel ---------- */}
          {rows.map((r, i) => {
            const t = r.total
            const ac = c0(i) + cw / 2
            const dim = hover != null && hover !== i
            const ends: number[] = []
            const el: ReactNode[] = []
            if (showPrior && r.prior != null) {
              const q = vMain(r.prior, t)
              ends.push(q)
              el.push(<rect key="py" {...box(ac - bw / 2 - off, bw, mainZero, q)} fill={PY_FILL} />)
            }
            if (showPlan && r.plan != null) {
              const q = vMain(r.plan, t)
              ends.push(q)
              el.push(<rect key="pl" {...box(ac - bw / 2 + off, bw, mainZero, q)} fill="var(--surface)" stroke={PL_STROKE} strokeWidth={1.25} />)
            }
            if (r.value != null) {
              const q = vMain(r.value, t)
              ends.push(q)
              const fc = r.scenario === 'FC'
              el.push(
                <rect
                  key="ac"
                  {...box(ac - bw / 2, bw, mainZero, q)}
                  fill={fc ? `url(#${uid}-fc)` : AC_FILL}
                  stroke={fc ? AC_FILL : 'none'}
                  strokeWidth={fc ? 1.25 : 0}
                />,
              )
              if (r.scenario === 'AC+FC') {
                // the forecast share of the total, hatched on top of the actual
                const fcSum = rows.filter((x) => !x.total && x.scenario === 'FC').reduce((s, x) => s + (x.value ?? 0), 0)
                const q0 = vMain(r.value - fcSum, t)
                el.push(<rect key="acfc" {...box(ac - bw / 2, bw, q0, q)} fill={`url(#${uid}-fc)`} stroke={AC_FILL} strokeWidth={1.25} />)
              }
            }
            const far = ends.length ? (vert ? Math.min(...ends) : Math.max(...ends)) : mainZero
            return (
              <g key={`m${i}`} style={{ opacity: dim ? 0.55 : 1, transition: 'opacity .15s' }}>
                <g className={vert ? 'anim-grow-y' : 'anim-grow-x'} style={{ transformBox: 'view-box', transformOrigin: vert ? `0 ${mainZero}px` : `${mainZero}px 0`, animationDelay: `${i * 30}ms` }}>
                  {el}
                </g>
                {r.value != null && vLabelsFit && (
                  <text
                    {...(vert ? { x: ac, y: far - 6, textAnchor: 'middle' as const } : { x: far + 7, y: ac + 4, textAnchor: 'start' as const })}
                    className={cn('num text-[10.5px]', t || hover === i ? 'fill-fg font-semibold' : 'fill-fg-2 font-medium')}
                  >
                    {format(r.value)}
                  </text>
                )}
              </g>
            )
          })}
          {/* main baseline + axis break before the total */}
          {(() => {
            const a = catStart
            const b = hasT ? c0(slots - 1) - brk / 2 : catStart + catLen
            const p = pt(0, mainZero)
            return (
              <g>
                {vert ? (
                  <line x1={a} x2={b - (hasT ? 3 : 0)} y1={p.y} y2={p.y} stroke="var(--fg)" strokeWidth={1.25} />
                ) : (
                  <line y1={a - 4} y2={b - (hasT ? 3 : 0)} x1={p.x} x2={p.x} stroke="var(--fg)" strokeWidth={1.25} />
                )}
                {hasT &&
                  (vert ? (
                    <>
                      <line x1={b + 3} x2={catStart + catLen} y1={p.y} y2={p.y} stroke="var(--fg)" strokeWidth={1.25} />
                      <path d={`M${b - 6},${p.y + 5}L${b - 1},${p.y - 5}M${b + 1},${p.y + 5}L${b + 6},${p.y - 5}`} stroke="var(--fg-2)" strokeWidth={1.25} />
                    </>
                  ) : (
                    <>
                      <line y1={b + 3} y2={catStart + catLen} x1={p.x} x2={p.x} stroke="var(--fg)" strokeWidth={1.25} />
                      <path d={`M${p.x - 5},${b - 1}L${p.x + 5},${b - 6}M${p.x - 5},${b + 6}L${p.x + 5},${b + 1}`} stroke="var(--fg-2)" strokeWidth={1.25} />
                    </>
                  ))}
              </g>
            )
          })()}

          {/* ---------- absolute variance ---------- */}
          {rows.map((r, i) => {
            const d = delta(r)
            const ac = cc(i)
            const dim = hover != null && hover !== i
            if (d == null) return null
            const q = vDelta(d, r.total)
            const c = tone(r, d)
            const g = isGood(r, d)
            const fill = fcRows[i] ? `url(#${uid}-${g === false ? 'red' : 'green'})` : c
            const dir = (d >= 0 ? 1 : -1) as 1 | -1
            return (
              <g key={`d${i}`} style={{ opacity: dim ? 0.55 : 1, transition: 'opacity .15s' }}>
                <rect {...box(ac - bw / 2, bw, dZero, q)} fill={fill} stroke={fcRows[i] ? c : 'none'} strokeWidth={fcRows[i] ? 1 : 0} className="anim-fade" style={{ animationDelay: `${200 + i * 30}ms` }} />
                <text {...endText(ac, q, vert ? dir : dir)} className={cn('num text-[10.5px] font-semibold', hover === i && 'text-[11px]')} fill={`color-mix(in oklab, ${c} 78%, var(--fg))`}>
                  {signed(d, dfmt)}
                </text>
              </g>
            )
          })}
          {/* variance axis: solid under actuals, dashed under forecasts */}
          {rows.map((r, i) => {
            const a = c0(i) + (i === 0 ? 0 : 0)
            const s = cw
            const p = pt(0, dZero)
            const fc = r.scenario === 'FC'
            const props = { stroke: 'var(--fg)', strokeWidth: 1.5, strokeDasharray: fc ? '3 2' : undefined }
            return vert ? <line key={`da${i}`} x1={a + 2} x2={a + s - 2} y1={p.y} y2={p.y} {...props} /> : <line key={`da${i}`} y1={a + 2} y2={a + s - 2} x1={p.x} x2={p.x} {...props} />
          })}

          {/* ---------- relative variance pins ---------- */}
          {rows.map((r, i) => {
            const p = deltaPct(r)
            const ac = cc(i)
            const dim = hover != null && hover !== i
            if (p == null) return null
            const q = vPct(p)
            const c = tone(r, p)
            const dir = (p >= 0 ? 1 : -1) as 1 | -1
            const head = pt(ac, q)
            const fc = r.scenario === 'FC'
            const clipped = Math.abs(p * kp) > pctLen - pLbl
            return (
              <g key={`p${i}`} style={{ opacity: dim ? 0.55 : 1, transition: 'opacity .15s' }} className="anim-fade">
                {vert ? (
                  <line x1={ac} x2={ac} y1={pZero} y2={q} stroke={c} strokeWidth={2} />
                ) : (
                  <line y1={ac} y2={ac} x1={pZero} x2={q} stroke={c} strokeWidth={2} />
                )}
                <rect x={head.x - 3.75} y={head.y - 3.75} width={7.5} height={7.5} rx={1.25} fill={fc ? 'var(--surface)' : c} stroke={c} strokeWidth={1.5} />
                {clipped && <path d={vert ? `M${ac - 4},${q + sgn * dir * -8}l4,${sgn * dir * -4}l4,${sgn * dir * 4}` : `M${q + dir * 8},${ac - 4}l${dir * 4},4l${-dir * 4},4`} fill="none" stroke={c} strokeWidth={1.25} />}
                <text {...endText(ac, q, dir, 8)} className="num text-[10.5px] font-semibold" fill={`color-mix(in oklab, ${c} 78%, var(--fg))`}>
                  {pctFmt(p)}
                </text>
              </g>
            )
          })}
          {vert ? (
            <line x1={catStart} x2={catStart + catLen} y1={pZero} y2={pZero} stroke="var(--fg-3)" strokeWidth={1} />
          ) : (
            <line y1={catStart - 4} y2={catStart + catLen} x1={pZero} x2={pZero} stroke="var(--fg-3)" strokeWidth={1} />
          )}

          {/* ---------- category labels ---------- */}
          {rows.map((r, i) => {
            const on = hover === i
            const cls = cn('text-[11.5px]', r.total || on ? 'fill-fg font-semibold' : 'fill-fg-2')
            if (vert) {
              return (
                <text key={`l${i}`} x={cc(i)} y={mainZero + 17} textAnchor="middle" className={cls}>
                  {r.label}
                </text>
              )
            }
            return (
              <text key={`l${i}`} x={valStart - 12} y={cc(i) + 4} textAnchor="end" className={cls}>
                {r.label.length > 22 ? r.label.slice(0, 21) + '…' : r.label}
              </text>
            )
          })}
          {/* scenario bracket: AC | FC under the months */}
          {scenarioMix &&
            (() => {
              const groups: { s: string; a: number; b: number }[] = []
              rows.forEach((r, i) => {
                if (r.total || r.scenario === 'none') return
                const s = r.scenario === 'FC' ? S.forecast : S.actual
                const last = groups[groups.length - 1]
                if (last && last.s === s && last.b === i - 1) last.b = i
                else groups.push({ s, a: i, b: i })
              })
              const y = mainZero + 28
              return groups.map((g, gi) => (
                <g key={gi}>
                  <path d={`M${c0(g.a) + 6},${y - 3}V${y}H${c0(g.b) + cw - 6}V${y - 3}`} fill="none" stroke="var(--fg-4)" />
                  <rect x={(c0(g.a) + c0(g.b) + cw) / 2 - 14} y={y - 5} width={28} height={11} fill="var(--surface)" />
                  <text x={(c0(g.a) + c0(g.b) + cw) / 2} y={y + 4} textAnchor="middle" className="fill-fg-3 text-[10px] font-semibold tracking-[0.06em]">
                    {g.s}
                  </text>
                </g>
              ))
            })()}

          {/* hit slots */}
          {rows.map((_, i) => (
            <rect key={`h${i}`} {...box(c0(i), cw, valStart - 6, valStart + valLen + (vert ? 26 : 0))} fill="transparent" {...markHover(setHover, i, { leave: false })} />
          ))}
          {nav.pos &&
            hover != null &&
            (() => {
              const b = box(c0(hover) + 1, cw - 2, valStart - (vert ? 4 : 0), valStart + valLen + (vert ? 22 : 0))
              return <rect {...ringRect(b.x, b.y, b.width, b.height, { rx: 7, pad: 0 })} />
            })()}
        </svg>
      )}

      {hr && hover != null && (
        <Readout
          x={cc(hover)}
          y={H / 2}
          containerWidth={width}
          containerHeight={H}
          avoid={
            vert
              ? { x0: c0(hover) - 2, x1: c0(hover) + cw + 2, y0: valStart, y1: valStart + valLen, top: start.delta }
              : { x0: valStart, x1: width, y0: c0(hover) - 2, y1: c0(hover) + cw + 2, vertical: true }
          }
          eyebrow={`${scen(hr)}${hr.goodWhenLower ? ' · lower is better' : ''}`}
          title={hr.label}
          headline={hr.value != null ? format(hr.value) : '–'}
          rows={[
            ...(hr.plan != null ? [{ label: S.plan, value: format(hr.plan), color: PL_STROKE }] : []),
            ...(hr.prior != null ? [{ label: S.prior, value: format(hr.prior), color: PY_FILL }] : []),
            ...deltaRows(hr, compare),
            ...deltaRows(hr, compare === 'plan' ? 'prior' : 'plan'),
          ]}
          foot={hr.total ? (hr.scenario === 'AC+FC' ? `Year to date actuals plus forecast · own scale` : 'Own scale') : undefined}
          width={212}
        />
      )}
      {nav.pos && hr && (
        <div className="sr-only" aria-live="polite">
          {`${hr.label}: ${hr.value != null ? format(hr.value) : 'no value'}${delta(hr) != null ? `, ${signed(delta(hr)!, dfmt)} against ${base}` : ''}${deltaPct(hr) != null ? ` (${pctFmt(deltaPct(hr)!)})` : ''}`}
        </div>
      )}
      <ChartDataTable
        caption={label}
        columns={[
          { key: 'label', label: vert ? 'Period' : 'Item' },
          { key: 'scenario', label: 'Scenario' },
          { key: 'value', label: 'Value', format: (v) => (v == null ? '–' : format(v as number)) },
          { key: 'plan', label: S.plan, format: (v) => (v == null ? '–' : format(v as number)) },
          { key: 'prior', label: S.prior, format: (v) => (v == null ? '–' : format(v as number)) },
          { key: 'deltaPlan', label: `Δ${S.plan}`, format: (v) => (v == null ? '–' : signed(v as number, dfmt)) },
          { key: 'deltaPlanPct', label: `Δ${S.plan} %`, format: (v) => (v == null ? '–' : pctFmt(v as number)) },
          { key: 'deltaPrior', label: `Δ${S.prior}`, format: (v) => (v == null ? '–' : signed(v as number, dfmt)) },
          { key: 'deltaPriorPct', label: `Δ${S.prior} %`, format: (v) => (v == null ? '–' : pctFmt(v as number)) },
        ]}
        rows={varianceChartToRows(data, { goodWhenLower, totals, totalLabel })}
      />
      {legend && width > 0 && (
        <ExportLegend
          width={width}
          height={22}
          x={8}
          items={[
            { label: S.actual, color: AC_FILL, mark: 'bar' },
            ...(rows.some((r) => r.scenario === 'FC') ? [{ label: `${S.forecast} (hatched)`, color: AC_FILL, mark: 'line' as const }] : []),
            ...(showPlan ? [{ label: S.plan, color: PL_STROKE, mark: 'ring' as const }] : []),
            ...(showPrior ? [{ label: S.prior, color: PY_FILL, mark: 'bar' as const }] : []),
            { label: 'Favourable', color: 'var(--green)', mark: 'bar' },
            { label: 'Unfavourable', color: 'var(--red)', mark: 'bar' },
          ]}
        />
      )}
      {legend && (
        <div className="absolute inset-x-0 bottom-0 flex h-[22px] flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[11.5px] text-fg-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-2.5 rounded-[1px]" style={{ background: AC_FILL }} />
            {S.actual}
          </span>
          {rows.some((r) => r.scenario === 'FC' || r.scenario === 'AC+FC') && (
            <span className="inline-flex items-center gap-1.5">
              <svg width={10} height={12}>
                <rect x={0.6} y={0.6} width={8.8} height={10.8} fill={`url(#${uid}-fc)`} stroke={AC_FILL} strokeWidth={1.2} />
              </svg>
              {S.forecast}
            </span>
          )}
          {showPlan && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-2.5 rounded-[1px] border-[1.25px]" style={{ borderColor: PL_STROKE }} />
              {S.plan}
            </span>
          )}
          {showPrior && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-2.5 rounded-[1px]" style={{ background: PY_FILL }} />
              {S.prior}
            </span>
          )}
          <span className="ml-auto inline-flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-[2px] bg-green" />
              Favourable
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-[2px] bg-red" />
              Unfavourable
            </span>
            {(goodWhenLower || data.some((d) => d.goodWhenLower)) && <span className="text-fg-4">· cost lines: lower is better</span>}
          </span>
        </div>
      )}
    </div>
  )
}
