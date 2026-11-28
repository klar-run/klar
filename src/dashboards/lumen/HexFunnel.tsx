import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { FUNNEL_TOTAL, outcomeNotes, outcomes } from './data'

type P = [number, number]
const rad = (d: number) => (d * Math.PI) / 180
const pol = (cx: number, cy: number, r: number, deg: number): P => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))]

/** Closed polygon with a separate corner radius per vertex (quadratic corners). */
function roundedPoly(pts: P[], radii: number[]) {
  const n = pts.length
  const cut = (i: number, j: number, r: number): P => {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[j]
    const len = Math.hypot(x1 - x0, y1 - y0)
    return [x0 + ((x1 - x0) / len) * r, y0 + ((y1 - y0) / len) * r]
  }
  let d = ''
  for (let i = 0; i < n; i++) {
    const prev = (i - 1 + n) % n
    const next = (i + 1) % n
    const a = cut(i, prev, radii[i])
    const b = cut(i, next, radii[i])
    d += `${i === 0 ? 'M' : 'L'}${a[0].toFixed(2)},${a[1].toFixed(2)} Q${pts[i][0].toFixed(2)},${pts[i][1].toFixed(2)} ${b[0].toFixed(2)},${b[1].toFixed(2)} `
  }
  return d + 'Z'
}

const ofMarked = (id: string) => ['scheduled', 'follow', 'lost'].includes(id)

/** One row per outcome petal for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function hexFunnelToRows(data: typeof outcomes = outcomes, total = FUNNEL_TOTAL): Record<string, unknown>[] {
  const marked = data[0]?.value ?? 0
  return data.map((o) => ({
    outcome: o.label,
    count: o.value,
    sharePct: Math.round((o.value / (ofMarked(o.id) ? marked : total)) * 100),
    of: ofMarked(o.id) ? 'marked' : `all ${total}`,
    note: outcomeNotes[o.id] ?? '',
  }))
}

/**
 * Hex outcome funnel. Six triangular petals meet in the centre; each one
 * is lit from inside by a blurred radial glow whose size follows its count,
 * so the healthy (green) side of the flower visibly outshines the leaks.
 * Hover, tap or arrow-key through petals. Designed for exactly six outcomes.
 */
export function HexFunnel({ className, ariaLabel = 'Consult outcome funnel' }: { className?: string; ariaLabel?: string }) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [ptr, setPtr] = useState<number | null>(null)
  const nav = useChartHover(outcomes.length)
  const hover = ptr ?? nav.key?.i ?? null
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Escape that clears a readout must not also trigger page-level Escape handlers.
    if (e.key === 'Escape' && hover != null) e.stopPropagation()
    setPtr(null)
    nav.bind.onKeyDown(e)
  }
  const S = Math.min(Math.max(width, 0), 320)
  const cx = S / 2
  const cy = S / 2
  const R = S / 2 - 10
  const gap = Math.max(3, S * 0.012)
  const max = Math.max(...outcomes.map((o) => o.value))

  const petals = outcomes.map((o, i) => {
    const theta = -90 + i * 60
    const [ox, oy] = pol(0, 0, gap, theta)
    const pts: P[] = [
      [cx + ox, cy + oy],
      pol(cx + ox, cy + oy, R, theta - 30),
      pol(cx + ox, cy + oy, R, theta + 30),
    ]
    const d = roundedPoly(pts, [R * 0.07, R * 0.2, R * 0.2])
    const t = Math.sqrt(o.value / max)
    const glowR = R * (0.1 + 0.15 * t)
    const [gx, gy] = pol(cx, cy, R * 0.48, theta)
    const [lx, ly] = pol(cx, cy, R * 0.6, theta)
    return { ...o, i, theta, d, glowR, gx, gy, lx, ly }
  })

  const hexOuter = Array.from({ length: 6 }, (_, k) => pol(cx, cy, R + gap + 7, -120 + k * 60))
  const tip = hover != null ? petals[hover] : null
  const marked = outcomes[0].value

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${outcomes.map((o) => `${o.label} ${o.value}`).join(', ')}. Use arrow keys to read each outcome.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={nav.bind.onBlur}
      onPointerDown={(e) => !(e.target as Element).closest('[data-mark]') && setPtr(null)}
      className={cn('relative w-full', FOCUS_RING, className)}
      style={{ height: S || 280, touchAction: 'pan-y' }}
    >
      {S > 0 && (
        <svg width={S} height={S} aria-hidden className="absolute top-0 left-1/2 -translate-x-1/2 overflow-visible">
          <defs>
            <filter id={`${uid}-blur`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation={R * 0.075} />
            </filter>
            <filter id={`${uid}-soft`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation={R * 0.16} />
            </filter>
            {petals.map((p) => (
              <g key={p.id}>
                <clipPath id={`${uid}-c${p.i}`}>
                  <path d={p.d} />
                </clipPath>
                <radialGradient id={`${uid}-g${p.i}`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={p.color} stopOpacity={0.95} />
                  <stop offset="55%" stopColor={p.color} stopOpacity={0.55} />
                  <stop offset="100%" stopColor={p.color} stopOpacity={0} />
                </radialGradient>
              </g>
            ))}
            <radialGradient id={`${uid}-core`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--amber)" stopOpacity={0.9} />
              <stop offset="100%" stopColor="var(--orange)" stopOpacity={0} />
            </radialGradient>
          </defs>

          {/* precision frame */}
          <polygon
            points={hexOuter.map((p) => p.join(',')).join(' ')}
            fill="none"
            stroke="var(--border-strong)"
            strokeDasharray="2 4"
            strokeLinejoin="round"
          />
          {hexOuter.map(([x, y], k) => (
            <circle key={k} cx={x} cy={y} r={1.8} fill="var(--fg-4)" />
          ))}

          {petals.map((p) => {
            const on = hover === p.i
            const dim = hover != null && !on
            const [mx, my] = pol(0, 0, on ? 7 : 0, p.theta)
            return (
              <g
                key={p.id}
                data-mark=""
                onPointerEnter={(e: PointerEvent) => e.pointerType === 'mouse' && setPtr(p.i)}
                onPointerDown={() => setPtr(p.i)}
                onPointerLeave={(e: PointerEvent) => e.pointerType === 'mouse' && setPtr(null)}
                style={{
                  transform: `translate(${mx}px, ${my}px)`,
                  transition: 'transform .25s cubic-bezier(.2,.8,.2,1), opacity .2s',
                  opacity: dim ? 0.55 : 1,
                  cursor: 'pointer',
                }}
              >
                {on && <path d={p.d} fill={p.color} opacity={0.35} filter={`url(#${uid}-blur)`} />}
                <g clipPath={`url(#${uid}-c${p.i})`}>
                  <path d={p.d} fill={`color-mix(in oklab, ${p.color} 6%, var(--surface-2))`} />
                  <circle cx={p.gx} cy={p.gy} r={p.glowR * 2.1} fill={`url(#${uid}-g${p.i})`} filter={`url(#${uid}-soft)`} opacity={0.85} />
                  <circle cx={p.gx} cy={p.gy} r={p.glowR * 0.85} fill={p.color} opacity={0.3 + 0.4 * (p.value / max)} filter={`url(#${uid}-blur)`} />
                  <circle cx={cx} cy={cy} r={R * 0.24} fill={`url(#${uid}-core)`} filter={`url(#${uid}-blur)`} opacity={0.55} />
                </g>
                <path
                  d={p.d}
                  fill="none"
                  stroke={on ? p.color : 'var(--surface)'}
                  strokeOpacity={on ? 0.9 : 0.6}
                  strokeWidth={on ? 1.5 : 1}
                />
                <text x={p.lx} y={p.ly + 2} textAnchor="middle" className="num fill-fg text-[21px] font-semibold" style={{ letterSpacing: '-0.03em' }}>
                  {p.value}
                </text>
                <text x={p.lx} y={p.ly + 18} textAnchor="middle" className="fill-fg text-[11px] font-medium" opacity={0.72}>
                  {p.label}
                </text>
              </g>
            )
          })}
          <circle cx={cx} cy={cy} r={3.2} fill="var(--surface)" stroke="var(--fg-3)" strokeWidth={1.2} />
        </svg>
      )}
      {tip && (
        <div
          className="pointer-events-none absolute z-30 w-[188px] rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
          style={{
            left: `calc(50% + ${tip.lx - cx}px)`,
            top: tip.ly,
            transform: `translate(${tip.lx > cx ? '22px' : 'calc(-100% - 22px)'}, -50%)`,
          }}
        >
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-fg-2">
            <span className="size-2 rounded-full" style={{ background: tip.color }} />
            {tip.label}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="num text-[20px] font-semibold tracking-tight text-fg">{tip.value}</span>
            <span className="text-[12px] text-fg-3">
              {ofMarked(tip.id)
                ? `${Math.round((tip.value / marked) * 100)}% of marked`
                : `${Math.round((tip.value / FUNNEL_TOTAL) * 100)}% of ${FUNNEL_TOTAL}`}
            </span>
          </div>
          <div className="mt-0.5 text-[11.5px] text-fg-3">{outcomeNotes[tip.id]}</div>
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'outcome', label: 'Outcome' },
          { key: 'count', label: 'Count' },
          { key: 'sharePct', label: 'Share', format: (v, r) => `${v}% of ${r.of}` },
        ]}
        rows={hexFunnelToRows()}
      />
    </div>
  )
}
