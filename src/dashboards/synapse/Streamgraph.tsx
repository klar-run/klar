import { useId, useMemo } from 'react'
import { smoothPath } from '@/components/charts'
import { useMeasure } from '@/lib/use-measure'
import { fmt } from '@/lib/format'
import { cn } from '@/lib/cn'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { MONO, SLOTS, modelById, slotLabel, streamOrder, tokens } from './data'

/** Compact token counts: the dashboard's `fmt.short` by default, Intl compact notation when a locale is given. */
const shortFmt = (locale?: string) => (locale ? formatter(locale).compact : fmt.short)

/** Flat rows (one per half-hour slot, one column per model) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function streamgraphToRows(
  data: Record<string, readonly number[]> = tokens,
  order: readonly string[] = streamOrder,
): Record<string, unknown>[] {
  const n = Math.max(0, ...order.map((id) => data[id]?.length ?? 0))
  return Array.from({ length: n }, (_, j) => ({
    slot: slotLabel(j),
    ...Object.fromEntries(order.map((id) => [modelById[id]?.label ?? id, data[id]?.[j] ?? null])),
  }))
}

type Pt = [number, number]

/** d3-style "wiggle" baseline: minimises the weighted slope of all layers. */
function wiggle(layers: number[][]) {
  const n = layers.length
  const m = layers[0].length
  const base = new Array(m).fill(0)
  let y = 0
  for (let j = 1; j < m; j++) {
    let s1 = 0
    let s2 = 0
    for (let i = 0; i < n; i++) {
      const a = layers[i][j]
      const b = layers[i][j - 1]
      let s3 = (a - b) / 2
      for (let k = 0; k < i; k++) s3 += layers[k][j] - layers[k][j - 1]
      s1 += a
      s2 += s3 * a
    }
    base[j - 1] = y
    if (s1) y -= s2 / s1
  }
  base[m - 1] = y
  return base
}

/**
 * Token streamgraph: stacked smooth layers around a wiggle baseline,
 * gradient fills per model family, labels inside the thick streams and
 * a scrubber that reads out every layer at the hovered half-hour.
 *
 * Mouse/touch/pen: hover, tap or drag to scrub (a tap sticks); hover or tap a
 * stream to focus it. Keyboard: focus the plot, ←/→ step half-hours, Home/End, Esc.
 * Comfortable up to ~10 layers × ~300 slots (the wiggle baseline is O(layers² × slots)).
 */
export function Streamgraph({
  height = 300,
  focus,
  onFocus,
  locale,
  ariaLabel = 'Token streamgraph: tokens per half-hour by model over 24 hours',
}: {
  height?: number
  focus: string | null
  onFocus: (id: string | null) => void
  /** BCP 47 locale for numbers (default: the dashboard's compact `12.4M` style). */
  locale?: string
  ariaLabel?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const nav = useChartHover(SLOTS)
  const hover = nav.point && width > 0 ? Math.max(0, Math.min(SLOTS - 1, Math.round((nav.point.x / width) * (SLOTS - 1)))) : (nav.key?.i ?? null)
  const short = shortFmt(locale)

  const padB = 26
  const padT = 10
  const plotH = height - padB - padT

  const geom = useMemo(() => {
    const layers = streamOrder.map((id) => tokens[id])
    // blend wiggle with a centred silhouette so the stream stays organic but doesn't drift
    const w = wiggle(layers)
    const totals = layers[0].map((_, j) => layers.reduce((a, l) => a + l[j], 0))
    const base = w.map((b, j) => 0.45 * b + 0.55 * (-totals[j] / 2))
    const stacks: { y0: number[]; y1: number[] }[] = []
    let acc = base.slice()
    for (const l of layers) {
      const y0 = acc.slice()
      const y1 = acc.map((v, j) => v + l[j])
      stacks.push({ y0, y1 })
      acc = y1
    }
    const lo = Math.min(...stacks[0].y0)
    const hi = Math.max(...stacks[stacks.length - 1].y1)
    return { stacks, lo, hi }
  }, [])

  const x = (j: number) => (j / (SLOTS - 1)) * width
  const pad = (geom.hi - geom.lo) * 0.06
  const y = (v: number) => padT + plotH - ((v - geom.lo + pad) / (geom.hi - geom.lo + pad * 2)) * plotH
  const unit = plotH / (geom.hi - geom.lo + pad * 2) // px per token

  const paths = streamOrder.map((id, li) => {
    const { y0, y1 } = geom.stacks[li]
    const top: Pt[] = y1.map((v, j) => [x(j), y(v)])
    const bot: Pt[] = y0.map((v, j) => [x(j), y(v)]).reverse() as Pt[]
    const d = smoothPath(top) + smoothPath(bot).replace(/^M/, 'L') + 'Z'
    // label anchor: thickest point away from the edges
    let best = 6
    for (let j = 6; j < SLOTS - 6; j++) if (y1[j] - y0[j] > y1[best] - y0[best]) best = j
    const thick = (y1[best] - y0[best]) * unit
    return { id, d, best, thick, mid: y((y0[best] + y1[best]) / 2) }
  })

  const scaleTokens = 50e6
  return (
    <div
      ref={ref}
      role="img"
      aria-label={`${ariaLabel}. Use arrow keys to read half-hour slots.`}
      {...nav.bind}
      onKeyDown={(e) => {
        // Escape clears an active readout without triggering the page's own Escape handler.
        if (e.key === 'Escape' && hover != null) e.stopPropagation()
        nav.bind.onKeyDown(e)
      }}
      className={cn('relative w-full', FOCUS_RING)}
      style={{ height, ...nav.bind.style }}
    >
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible">
          <defs>
            {streamOrder.map((id) => {
              const c = modelById[id].color
              return (
                <linearGradient key={id} id={`${uid}-${id}`} x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0%" stopColor={c} stopOpacity={0.55} />
                  <stop offset="45%" stopColor={c} stopOpacity={0.92} />
                  <stop offset="100%" stopColor={c} stopOpacity={0.7} />
                </linearGradient>
              )
            })}
          </defs>

          {/* hour grid */}
          {Array.from({ length: 9 }, (_, k) => {
            const j = k * 6
            const xx = x(Math.min(j, SLOTS - 1))
            return (
              <g key={k}>
                <line x1={xx} x2={xx} y1={padT} y2={padT + plotH} stroke="var(--border)" strokeDasharray="1 4" />
                <text
                  x={xx}
                  y={height - 6}
                  textAnchor={k === 0 ? 'start' : k === 8 ? 'end' : 'middle'}
                  className="fill-fg-3 text-[10.5px]"
                  style={{ fontFamily: MONO }}
                >
                  {k === 8 ? '24:00' : slotLabel(j)}
                </text>
              </g>
            )
          })}
          <line x1={0} x2={width} y1={padT + plotH + 0.5} y2={padT + plotH + 0.5} stroke="var(--border-strong)" />

          {paths.map((p) => (
            <path
              key={p.id}
              d={p.d}
              fill={`url(#${uid}-${p.id})`}
              stroke="var(--surface)"
              strokeWidth={1.25}
              className="anim-fade"
              style={{
                opacity: focus && focus !== p.id ? 0.18 : 1,
                transition: 'opacity 180ms',
                cursor: 'pointer',
              }}
              onPointerEnter={(e) => e.pointerType === 'mouse' && onFocus(p.id)}
              onPointerDown={() => onFocus(p.id)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && onFocus(null)}
            />
          ))}

          {/* in-stream labels */}
          {paths
            .filter((p) => p.thick > 18)
            .map((p) => {
              const m = modelById[p.id]
              const total = tokens[p.id].reduce((a, b) => a + b, 0)
              return (
                <g key={p.id} pointerEvents="none" style={{ opacity: focus && focus !== p.id ? 0.25 : 1 }}>
                  <text
                    x={x(p.best)}
                    y={p.thick > 34 ? p.mid - 1 : p.mid + 4}
                    textAnchor="middle"
                    className="text-[11.5px] font-semibold"
                    fill="#fff"
                    style={{ fontFamily: MONO, textShadow: '0 1px 2px rgba(0,0,0,.35)' }}
                  >
                    {m.label}
                  </text>
                  {p.thick > 34 && <text
                    x={x(p.best)}
                    y={p.mid + 12}
                    textAnchor="middle"
                    className="text-[10.5px]"
                    fill="rgba(255,255,255,.8)"
                    style={{ fontFamily: MONO }}
                  >
                    {short(total)} tok
                  </text>}
                </g>
              )
            })}

          {/* scale key */}
          <g transform={`translate(2, ${padT + 4})`} pointerEvents="none">
            <line x1={0} x2={0} y1={0} y2={scaleTokens * unit} stroke="var(--fg-2)" strokeWidth={1.5} />
            <line x1={-2} x2={3} y1={0} y2={0} stroke="var(--fg-2)" />
            <line x1={-2} x2={3} y1={scaleTokens * unit} y2={scaleTokens * unit} stroke="var(--fg-2)" />
            <text x={8} y={(scaleTokens * unit) / 2 + 3.5} className="fill-fg-3 text-[10px]" style={{ fontFamily: MONO }}>
              50M tok / 30m
            </text>
          </g>

          {/* scrubber */}
          {hover != null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={padT - 4} y2={padT + plotH} stroke="var(--fg)" strokeOpacity={0.7} />
              {geom.stacks.map((s, li) => (
                <circle
                  key={li}
                  cx={x(hover)}
                  cy={y(s.y1[hover])}
                  r={2.6}
                  fill="var(--surface)"
                  stroke={modelById[streamOrder[li]].color}
                  strokeWidth={1.6}
                />
              ))}
            </g>
          )}
        </svg>
      )}
      {hover != null && width > 0 && <ScrubTip i={hover} x={x(hover)} width={width} short={short} />}
      <ChartDataTable
        caption={ariaLabel}
        columns={[{ key: 'slot', label: 'Slot' }, ...streamOrder.map((id) => ({ key: modelById[id].label, label: modelById[id].label, align: 'right' as const, format: (v: unknown) => (v == null ? '' : short(v as number)) }))]}
        rows={streamgraphToRows()}
      />
    </div>
  )
}

function ScrubTip({ i, x, width, short }: { i: number; x: number; width: number; short: (v: number) => string }) {
  const rows = streamOrder
    .map((id) => ({ id, v: tokens[id][i] }))
    .sort((a, b) => b.v - a.v)
  const sum = rows.reduce((a, r) => a + r.v, 0)
  const flip = x > width - 230
  return (
    <div
      className="pointer-events-none absolute top-2 z-30 w-[212px] rounded-xl border border-border bg-surface p-3 shadow-pop"
      style={{ left: x, transform: `translateX(${flip ? 'calc(-100% - 12px)' : '12px'})` }}
    >
      <div className="flex items-center justify-between text-[11px] text-fg-3" style={{ fontFamily: MONO }}>
        <span>
          {slotLabel(i)}–{slotLabel(Math.min(i + 1, SLOTS - 1))}
        </span>
        <span className="font-semibold text-fg">{short(sum)}</span>
      </div>
      <div className="mt-2 flex flex-col gap-1.5">
        {rows.map((r) => {
          const m = modelById[r.id]
          return (
            <div key={r.id} className="grid grid-cols-[1fr_auto_34px] items-center gap-2 text-[12px]">
              <span className="flex min-w-0 items-center gap-1.5 text-fg-2">
                <span className="size-2 shrink-0 rounded-[2px]" style={{ background: m.color }} />
                <span className="truncate" style={{ fontFamily: MONO }}>
                  {m.label}
                </span>
              </span>
              <span className="num font-semibold text-fg">{short(r.v)}</span>
              <span className="num text-right text-[11px] text-fg-3">{Math.round((r.v / sum) * 100)}%</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
