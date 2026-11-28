import { useId, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { seeded } from '@/lib/format'
import { ChartDataTable } from '@/components/charts/a11y'
import { MONO, serviceColor, spans, trace, type Span } from './data'

const ROW = 30
const AXIS = 26

/** Token arrival times (ms) during streaming — bursty, decelerating slightly. */
const streamTicks = (() => {
  const r = seeded(77)
  const out: number[] = []
  let t = trace.ttft
  const end = 1318
  const n = 103 // one tick ≈ 4 tokens
  const avg = (end - t) / n
  for (let i = 0; i < n; i++) {
    t += avg * (0.35 + r() * 1.3)
    if (t > end) break
    out.push(t)
  }
  return out
})()

/** Flat rows (one per span) for CSV export. Milliseconds. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function traceWaterfallToRows(data: readonly Span[] = spans): Record<string, unknown>[] {
  return data.map((s) => ({ span: s.name, service: s.service, depth: s.depth, startMs: s.start, endMs: s.end, durationMs: s.end - s.start, detail: s.meta }))
}

/**
 * Span waterfall for a single request: indented tree on the left,
 * gantt bars on a shared ms axis, the model call split into prefill
 * (time to first token) and a streaming phase drawn as token ticks.
 *
 * Mouse/touch/pen: hover a span to preview it, click or tap to pin it.
 * Keyboard: Tab into the span list, ↑/↓ move between spans (previewing each), Enter pins.
 * Comfortable up to ~40 spans (one 30px row each).
 */
export function TraceWaterfall({ ariaLabel = 'Trace waterfall: span timings for a single request' }: { ariaLabel?: string } = {}) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [active, setActive] = useState('llm')
  const [hover, setHover] = useState<string | null>(null)
  const shown = hover ?? active
  const sel = spans.find((s) => s.id === shown)!

  const padR = 64
  const W = Math.max(0, width - padR)
  const T = trace.total
  const x = (ms: number) => (ms / T) * W
  const H = AXIS + spans.length * ROW
  const onTreeKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-span]')]
    const i = btns.indexOf(document.activeElement as HTMLButtonElement)
    const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : null
    if (e.key === 'Escape') {
      if (hover != null) e.stopPropagation()
      setHover(null)
      return
    }
    if (next == null || i < 0) return
    e.preventDefault()
    btns[Math.max(0, Math.min(btns.length - 1, next))]?.focus()
  }

  return (
    <div className="relative">
      <div className="flex">
        {/* tree column */}
        <div className="w-[236px] shrink-0 border-r border-border pr-3" role="group" aria-label={`${ariaLabel}. Spans; use arrow keys to move.`} onKeyDown={onTreeKey}>
          <div
            className="flex items-end pb-2 text-[10.5px] tracking-[0.08em] text-fg-3 uppercase"
            style={{ height: AXIS, fontFamily: MONO }}
          >
            Span
          </div>
          {spans.map((s, i) => {
            const nextDepth = spans[i + 1]?.depth ?? 0
            return (
              <button
                key={s.id}
                type="button"
                data-span={s.id}
                aria-pressed={active === s.id}
                aria-label={`${s.name}, ${s.service}, starts ${s.start}ms, ${s.end - s.start}ms`}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(s.id)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
                onFocus={() => setHover(s.id)}
                onBlur={() => setHover(null)}
                onClick={() => setActive(s.id)}
                className={cn(
                  'relative flex w-full items-center gap-2 rounded-md pr-1 text-left text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent/60',
                  shown === s.id ? 'bg-surface-3 text-fg' : 'text-fg-2 hover:text-fg',
                )}
                style={{ height: ROW, paddingLeft: 6 + s.depth * 16, fontFamily: MONO }}
              >
                {s.depth > 0 && (
                  <span
                    aria-hidden
                    className="absolute border-l border-border-strong"
                    style={{
                      left: 6 + (s.depth - 1) * 16 + 4,
                      top: 0,
                      height: nextDepth >= s.depth ? ROW : ROW / 2,
                    }}
                  />
                )}
                {s.depth > 0 && (
                  <span
                    aria-hidden
                    className="absolute border-t border-border-strong"
                    style={{ left: 6 + (s.depth - 1) * 16 + 4, width: 8, top: ROW / 2 }}
                  />
                )}
                <span className="relative size-2 shrink-0 rounded-[2px]" style={{ background: serviceColor[s.service] }} />
                <span className="truncate">{s.name}</span>
              </button>
            )
          })}
        </div>

        {/* timeline */}
        <div ref={ref} className="relative min-w-0 flex-1 pl-3" style={{ touchAction: 'pan-y' }} role="img" aria-label={ariaLabel}>
          {width > 0 && (
            <svg width={width} height={H} className="block overflow-visible">
              <defs>
                <pattern id={`${uid}-pre`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="5" height="5" fill={serviceColor.model} fillOpacity={0.18} />
                  <line x1="0" x2="0" y1="0" y2="5" stroke={serviceColor.model} strokeOpacity={0.6} strokeWidth={1.4} />
                </pattern>
              </defs>
              {[0, 200, 400, 600, 800, 1000, 1200, 1400].map((ms) => (
                <g key={ms}>
                  <line x1={x(ms)} x2={x(ms)} y1={AXIS - 4} y2={H} stroke="var(--border)" strokeDasharray={ms ? '1 4' : undefined} />
                  <text
                    x={x(ms)}
                    y={AXIS - 10}
                    textAnchor={ms === 0 ? 'start' : 'middle'}
                    className="fill-fg-3 text-[10.5px]"
                    style={{ fontFamily: MONO }}
                  >
                    {ms === 0 ? '0' : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`}
                  </text>
                </g>
              ))}

              {spans.map((s, i) => {
                const yy = AXIS + i * ROW
                const c = serviceColor[s.service]
                const on = shown === s.id
                const bx = x(s.start)
                const bw = Math.max(2, x(s.end) - x(s.start))
                const dur = s.end - s.start
                return (
                  <g
                    key={s.id}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(s.id)}
                    onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
                    onClick={() => setActive(s.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect x={-12} y={yy} width={width + 12} height={ROW} rx={6} fill={on ? 'var(--surface-3)' : 'transparent'} />
                    {s.id === 'llm' ? (
                      <>
                        <rect x={bx} y={yy + 8} width={x(trace.ttft) - bx} height={ROW - 16} rx={3} fill={`url(#${uid}-pre)`} />
                        <rect
                          x={x(trace.ttft)}
                          y={yy + 8}
                          width={x(s.end) - x(trace.ttft)}
                          height={ROW - 16}
                          rx={3}
                          fill={c}
                          fillOpacity={0.22}
                          stroke={c}
                          strokeOpacity={0.7}
                        />
                        {streamTicks.map((t, k) => (
                          <line key={k} x1={x(t)} x2={x(t)} y1={yy + 10} y2={yy + ROW - 10} stroke={c} strokeWidth={1} />
                        ))}
                        <line x1={x(trace.ttft)} x2={x(trace.ttft)} y1={yy + 3} y2={yy + ROW - 3} stroke="var(--fg)" strokeWidth={1.5} />
                      </>
                    ) : (
                      <rect
                        x={bx}
                        y={yy + 8}
                        width={bw}
                        height={ROW - 16}
                        rx={3}
                        fill={c}
                        fillOpacity={s.depth === 0 ? 0.28 : 0.85}
                        stroke={s.depth === 0 ? c : 'none'}
                        strokeOpacity={0.6}
                        className="anim-grow-x"
                        style={{ transformBox: 'fill-box', transformOrigin: 'left', animationDelay: `${i * 50}ms` }}
                      />
                    )}
                    <text
                      x={x(s.end) + 6}
                      y={yy + ROW / 2 + 3.5}
                      className={cn('text-[10.5px]', on ? 'fill-fg' : 'fill-fg-3')}
                      style={{ fontFamily: MONO }}
                    >
                      {dur >= 1000 ? `${(dur / 1000).toFixed(2)}s` : `${dur}ms`}
                    </text>
                  </g>
                )
              })}

              {/* Export-only: span names (HTML tree on screen) and the TTFT tag. */}
              <g className="hidden" aria-hidden style={{ fontFamily: MONO }}>
                {spans.map((s, i) => (
                  <text
                    key={s.id}
                    x={2 + s.depth * 10}
                    y={AXIS + i * ROW + ROW / 2 + 3.5}
                    fontSize={10.5}
                    fill="var(--fg-2)"
                    style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}
                  >
                    {s.name}
                  </text>
                ))}
                <text x={x(trace.ttft)} y={AXIS + 6 * ROW - 6} textAnchor="middle" fontSize={9.5} fontWeight={600} fill="var(--fg)">
                  TTFT {trace.ttft - 322}ms
                </text>
              </g>
            </svg>
          )}
          {width > 0 && (
            <span
              className="pointer-events-none absolute -translate-x-1/2 rounded-[5px] bg-invert px-1.5 py-px text-[9.5px] font-semibold whitespace-nowrap text-invert-fg"
              style={{ left: 12 + x(trace.ttft), top: AXIS + 6 * ROW - 12, fontFamily: MONO }}
            >
              TTFT {trace.ttft - 322}ms
            </span>
          )}
        </div>
      </div>

      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'span', label: 'Span' },
          { key: 'service', label: 'Service', align: 'left' },
          { key: 'startMs', label: 'Start (ms)' },
          { key: 'durationMs', label: 'Duration (ms)' },
          { key: 'detail', label: 'Detail', align: 'left' },
        ]}
        rows={traceWaterfallToRows()}
      />
      {/* selected span */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-border bg-surface-2 px-3.5 py-2.5 text-[12px]">
        <span className="flex items-center gap-2 font-medium text-fg" style={{ fontFamily: MONO }}>
          <span className="size-2 rounded-[2px]" style={{ background: serviceColor[sel.service] }} />
          {sel.name}
        </span>
        <span className="text-fg-3">{sel.meta}</span>
        <span className="ml-auto flex items-center gap-4 text-fg-3" style={{ fontFamily: MONO }}>
          <span>
            start <b className="font-semibold text-fg">{sel.start}ms</b>
          </span>
          <span>
            dur <b className="font-semibold text-fg">{sel.end - sel.start}ms</b>
          </span>
          <span>
            <b className="font-semibold text-fg">{(((sel.end - sel.start) / trace.total) * 100).toFixed(1)}%</b> of request
          </span>
        </span>
      </div>
    </div>
  )
}
