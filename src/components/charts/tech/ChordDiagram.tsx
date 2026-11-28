import { useId, useMemo, useState } from 'react'
import { ArrowLeftRight, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { polar } from '../radial'
import { Tip, TipRow, TipRule, TipTitle } from './ui'
import { CATEGORICAL, FOCUS_RING, niceStep, stepIndex, TAU, techFormat, usePointer } from './util'

export interface ChordGroup {
  id: string
  label: string
  /** Short label for tight spots, e.g. `use1`. */
  short?: string
  color?: string
}

type Hover = { kind: 'group'; i: number } | { kind: 'ribbon'; i: number; j: number } | null

/** Every non-zero directed flow as a row (for CSV export). */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function chordDiagramToRows(groups: ChordGroup[], matrix: number[][]) {
  const rows: { from: string; to: string; value: number }[] = []
  groups.forEach((g, i) =>
    groups.forEach((h, j) => {
      if (i !== j && matrix[i]?.[j] > 0) rows.push({ from: g.label, to: h.label, value: matrix[i][j] })
    }),
  )
  return rows
}

/**
 * Chord diagram of a directed flow matrix between groups (services, regions).
 * Each outer arc is sized by everything the group sends; inside it, one segment
 * per partner. A ribbon joins i and j: its width at i is i→j, its width at j is
 * j→i, so asymmetric traffic shows as a ribbon that tapers.
 *
 * Data: `groups` (n) and `matrix` (n×n), where `matrix[i][j]` is the flow from i to j.
 * The diagonal is ignored.
 *
 * Pointer, touch and keyboard: hover or tap an arc or ribbon; focus the chart and use the arrow
 * keys to cycle through the groups, Esc to clear. Scale: comfortable to ~20 groups (n² ribbons).
 */
export function ChordDiagram({
  groups,
  matrix,
  height = 460,
  padAngle = 0.035,
  format: formatProp,
  unit = '',
  thickness = 12,
  ticks = true,
  locale,
  currency,
  ariaLabel,
  className,
}: {
  groups: ChordGroup[]
  matrix: number[][]
  height?: number
  /** Gap between arcs, radians. */
  padAngle?: number
  format?: (v: number) => string
  /** Appended to values, e.g. ` TB`. */
  unit?: string
  thickness?: number
  ticks?: boolean
  /** BCP 47 locale for the default value format and shares. */
  locale?: string
  /** ISO 4217 code: the default value format becomes compact currency. */
  currency?: string
  /** Accessible name; defaults to a description of the groups. */
  ariaLabel?: string
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const tf = techFormat(locale, currency)
  const format = formatProp ?? tf.value
  const [hover, setHover] = useState<Hover>(null)
  const dark = useTheme().theme === 'dark'
  const n = groups.length
  const col = (i: number) => groups[i].color ?? CATEGORICAL[i % CATEGORICAL.length]
  const f = (v: number) => format(v) + unit

  const layout = useMemo(() => {
    const out = groups.map((_, i) => matrix[i].reduce((a, v, j) => a + (i === j ? 0 : v), 0))
    const inn = groups.map((_, j) => matrix.reduce((a, row, i) => a + (i === j ? 0 : row[j]), 0))
    const total = out.reduce((a, b) => a + b, 0) || 1
    const k = (TAU - padAngle * n) / total
    let a = -Math.PI / 2 + padAngle / 2
    // Subgroup order inside each arc: partners counter-clockwise of i first, so ribbons don't cross.
    const sub: Record<string, [number, number]> = {}
    const arcs: { i: number; a0: number; a1: number; out: number; in: number }[] = []
    for (let i = 0; i < groups.length; i++) {
      const a0 = a
      const order = Array.from({ length: n - 1 }, (_, s) => (i - 1 - s + n * 2) % n)
      let c = a0
      for (const j of order) {
        const w = matrix[i][j] * k
        sub[i + '-' + j] = [c, c + w]
        c += w
      }
      a += out[i] * k + padAngle
      arcs.push({ i, a0, a1: a0 + out[i] * k, out: out[i], in: inn[i] })
    }
    const ribbons: { i: number; j: number; s: [number, number]; t: [number, number]; v: number }[] = []
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (matrix[i][j] + matrix[j][i] <= 0) continue
        ribbons.push({ i, j, s: sub[i + '-' + j], t: sub[j + '-' + i], v: matrix[i][j] + matrix[j][i] })
      }
    ribbons.sort((p, q) => q.v - p.v)
    return { arcs, ribbons, total, k, sub }
  }, [groups, matrix, padAngle, n])

  const H = height
  const cx = W / 2
  const cy = H / 2
  const R = Math.max(60, Math.min(W / 2 - 118, H / 2 - 34))
  const r = R - thickness - 3

  const ribbonPath = (s: [number, number], t: [number, number]) => {
    const [sx0, sy0] = polar(cx, cy, r, s[0])
    const [sx1, sy1] = polar(cx, cy, r, s[1])
    const [tx0, ty0] = polar(cx, cy, r, t[0])
    const [tx1, ty1] = polar(cx, cy, r, t[1])
    const ls = s[1] - s[0] > Math.PI ? 1 : 0
    const lt = t[1] - t[0] > Math.PI ? 1 : 0
    return `M${sx0},${sy0}A${r},${r} 0 ${ls} 1 ${sx1},${sy1}Q${cx},${cy} ${tx0},${ty0}A${r},${r} 0 ${lt} 1 ${tx1},${ty1}Q${cx},${cy} ${sx0},${sy0}Z`
  }
  const arcBand = (a0: number, a1: number, r0: number, r1: number) => {
    const [ax, ay] = polar(cx, cy, r1, a0)
    const [bx, by] = polar(cx, cy, r1, a1)
    const [qx, qy] = polar(cx, cy, r0, a1)
    const [dx, dy] = polar(cx, cy, r0, a0)
    const l = a1 - a0 > Math.PI ? 1 : 0
    return `M${ax},${ay}A${r1},${r1} 0 ${l} 1 ${bx},${by}L${qx},${qy}A${r0},${r0} 0 ${l} 0 ${dx},${dy}Z`
  }

  const ribbonOn = (i: number, j: number) =>
    !hover || (hover.kind === 'group' ? hover.i === i || hover.i === j : hover.i === i && hover.j === j)
  const groupOn = (i: number) =>
    !hover || (hover.kind === 'group' ? hover.i === i || matrix[hover.i][i] + matrix[i][hover.i] > 0 : hover.i === i || hover.j === i)

  const tickStep = niceStep(layout.total, 60)
  const label = ariaLabel ?? `Chord diagram of flows between ${n} groups`

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={label}
      tabIndex={0}
      className={cn('relative w-full rounded-lg select-none', FOCUS_RING, className)}
      style={{ height: H, touchAction: 'pan-y' }}
      onPointerMove={onMove}
      onPointerDown={onMove}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      onKeyDown={(e) => {
        const cur = hover?.kind === 'group' ? hover.i : hover ? hover.i : null
        const k = stepIndex(e.key, n, cur)
        if (k === undefined) return
        e.preventDefault()
        if (k == null) return setHover(null)
        const g = layout.arcs[k]
        const [x, y] = polar(cx, cy, R + 8, (g.a0 + g.a1) / 2)
        setPos([x, y])
        setHover({ kind: 'group', i: k })
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg width={W} height={H} className="absolute inset-0 overflow-visible">
          <defs>
            {layout.ribbons.map((rb) => {
              const [x1, y1] = polar(cx, cy, r, (rb.s[0] + rb.s[1]) / 2)
              const [x2, y2] = polar(cx, cy, r, (rb.t[0] + rb.t[1]) / 2)
              return (
                <linearGradient key={rb.i + '-' + rb.j} id={`${uid}-${rb.i}-${rb.j}`} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
                  <stop offset="0%" stopColor={col(rb.i)} />
                  <stop offset="100%" stopColor={col(rb.j)} />
                </linearGradient>
              )
            })}
          </defs>

          {/* guide circles */}
          <circle cx={cx} cy={cy} r={r - 0.5} fill="none" stroke="var(--border)" strokeDasharray="1 4" />

          <g className="anim-fade">
            {layout.ribbons.map((rb) => {
              const on = ribbonOn(rb.i, rb.j)
              return (
                <path
                  key={rb.i + '-' + rb.j}
                  d={ribbonPath(rb.s, rb.t)}
                  fill={`url(#${uid}-${rb.i}-${rb.j})`}
                  fillOpacity={hover ? (on ? (dark ? 0.82 : 0.72) : 0.05) : dark ? 0.55 : 0.46}
                  stroke="var(--surface)"
                  strokeOpacity={hover && !on ? 0.1 : 0.55}
                  strokeWidth={0.75}
                  style={{ transition: 'fill-opacity .2s, stroke-opacity .2s' }}
                  onPointerEnter={() => setHover({ kind: 'ribbon', i: rb.i, j: rb.j })}
                />
              )
            })}
          </g>

          {/* arcs, ticks, labels */}
          {layout.arcs.map((g) => {
            const on = groupOn(g.i)
            const mid = (g.a0 + g.a1) / 2
            const [lx, ly] = polar(cx, cy, R + (ticks ? 16 : 10), mid)
            const right = Math.cos(mid) >= 0
            const vy = Math.sin(mid)
            const tk: { a: number; major: boolean }[] = []
            if (ticks) for (let v = 0, s = 0; v <= g.out + 1e-9; v += tickStep, s++) tk.push({ a: g.a0 + v * layout.k, major: s % 5 === 0 })
            return (
              <g key={g.i} style={{ opacity: on ? 1 : 0.25, transition: 'opacity .2s' }} onPointerEnter={() => setHover({ kind: 'group', i: g.i })}>
                <path d={arcBand(g.a0, g.a1, R - thickness, R)} fill={col(g.i)} />
                <path d={arcBand(g.a0, g.a1, R - thickness, R - thickness + 2)} fill="var(--surface)" opacity={0.35} />
                {tk.map((t, s) => {
                  const [x0, y0] = polar(cx, cy, R + 2, t.a)
                  const [x1, y1] = polar(cx, cy, R + (t.major ? 7 : 4.5), t.a)
                  return <line key={s} x1={x0} y1={y0} x2={x1} y2={y1} stroke={t.major ? 'var(--fg-3)' : 'var(--fg-4)'} strokeWidth={t.major ? 1 : 0.75} />
                })}
                {/* wide invisible hit area */}
                <path d={arcBand(g.a0, g.a1, R - thickness - 2, R + 60)} fill="transparent" />
                <text
                  x={lx}
                  y={ly + vy * 8}
                  textAnchor={Math.abs(Math.cos(mid)) < 0.18 ? 'middle' : right ? 'start' : 'end'}
                  className="fill-fg text-[12px] font-medium"
                  dy={-1}
                >
                  {groups[g.i].label}
                </text>
                <text
                  x={lx}
                  y={ly + vy * 8 + 14}
                  textAnchor={Math.abs(Math.cos(mid)) < 0.18 ? 'middle' : right ? 'start' : 'end'}
                  className="num fill-fg-3 text-[11px]"
                  dy={-1}
                >
                  {f(g.out)} · {tf.pct(g.out / layout.total, 0)}
                </text>
              </g>
            )
          })}

          {/* value chips on the partner ends of an isolated group */}
          {hover?.kind === 'group' &&
            layout.arcs.map((g) => {
              if (g.i === hover.i) return null
              const seg = layout.sub[g.i + '-' + hover.i]
              const v = matrix[hover.i][g.i]
              if (!seg || v <= 0) return null
              const [x, y] = polar(cx, cy, r - 16, (seg[0] + seg[1]) / 2)
              const label = f(v)
              const w = label.length * 6.3 + 12
              return (
                <g key={'chip' + g.i} className="anim-fade pointer-events-none">
                  <rect x={x - w / 2} y={y - 9} width={w} height={18} rx={9} fill="var(--surface)" stroke="var(--border-strong)" />
                  <text x={x} y={y + 3.8} textAnchor="middle" className="num fill-fg text-[10.5px] font-semibold">
                    {label}
                  </text>
                </g>
              )
            })}
        </svg>
      )}

      {hover && W > 0 && (
        <Tip x={pos[0]} y={pos[1]} width={W} height={H} w={240} h={hover.kind === 'group' ? 240 : 130}>
          {hover.kind === 'group' ? (
            <GroupTip i={hover.i} groups={groups} matrix={matrix} col={col} f={f} total={layout.total} pct={tf.pct} />
          ) : (
            <>
              <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-fg">
                <span className="size-2 rounded-[3px]" style={{ background: col(hover.i) }} />
                {groups[hover.i].label}
                <ArrowLeftRight size={12} className="text-fg-4" />
                <span className="size-2 rounded-[3px]" style={{ background: col(hover.j) }} />
                {groups[hover.j].label}
              </div>
              <TipRow label={<>{groups[hover.i].short ?? groups[hover.i].label} <ArrowRight size={10} className="inline" /> {groups[hover.j].short ?? groups[hover.j].label}</>} value={f(matrix[hover.i][hover.j])} color={col(hover.i)} />
              <TipRow label={<>{groups[hover.j].short ?? groups[hover.j].label} <ArrowRight size={10} className="inline" /> {groups[hover.i].short ?? groups[hover.i].label}</>} value={f(matrix[hover.j][hover.i])} color={col(hover.j)} />
              <TipRule />
              <TipRow label="Both ways" value={f(matrix[hover.i][hover.j] + matrix[hover.j][hover.i])} strong />
              <TipRow label="Share of all flow" value={tf.pct((matrix[hover.i][hover.j] + matrix[hover.j][hover.i]) / layout.total, 1)} />
            </>
          )}
        </Tip>
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'from', label: 'From' },
          { key: 'to', label: 'To' },
          { key: 'value', label: 'Flow', format: (v) => f(v as number) },
        ]}
        rows={chordDiagramToRows(groups, matrix)}
      />
    </div>
  )
}

function GroupTip({ i, groups, matrix, col, f, total, pct }: { i: number; groups: ChordGroup[]; matrix: number[][]; col: (i: number) => string; f: (v: number) => string; total: number; pct: (v: number, d?: number) => string }) {
  const out = matrix[i].reduce((a, v, j) => a + (j === i ? 0 : v), 0)
  const inn = matrix.reduce((a, row, j) => a + (j === i ? 0 : row[i]), 0)
  const partners = groups
    .map((g, j) => ({ g, j, out: matrix[i][j], in: matrix[j][i] }))
    .filter((p) => p.j !== i && p.out + p.in > 0)
    .sort((a, b) => b.out - a.out)
  return (
    <>
      <TipTitle color={col(i)} sub={`${pct(out / total, 1)} of all flow`}>
        {groups[i].label}
      </TipTitle>
      <TipRow label="Sent" value={f(out)} strong />
      <TipRow label="Received" value={f(inn)} />
      <TipRow label="Net" value={(out - inn >= 0 ? '+' : '−') + f(Math.abs(out - inn))} />
      <TipRule />
      <div className="mb-1 flex justify-between text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">
        <span>Partner</span>
        <span>Out / in</span>
      </div>
      {partners.slice(0, 7).map((p) => (
        <div key={p.j} className="flex items-center justify-between gap-4 text-[12px] leading-[1.6]">
          <span className="flex items-center gap-1.5 text-fg-2">
            <span className="size-1.5 rounded-full" style={{ background: col(p.j) }} />
            {p.g.short ?? p.g.label}
          </span>
          <span className="num text-fg">
            {f(p.out)} <span className="text-fg-4">/</span> <span className="text-fg-3">{f(p.in)}</span>
          </span>
        </div>
      ))}
    </>
  )
}
