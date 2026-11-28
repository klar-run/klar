import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Segmented } from '@/components/ui'
import { useMeasure } from '@/lib/use-measure'
import { blendedRoas, campaigns, channelById, channels, medianSpend, targetRoas, type Campaign } from './data'
import { Dot, Head, TipCard, TipRow } from './ui'
import { k, x } from './context'
import { cn } from '@/lib/cn'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'

/** Flat rows (one per campaign) for CSV export. Money in $K. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function roasBubblesToRows(data: readonly Campaign[] = campaigns): Record<string, unknown>[] {
  return data.map((c) => ({
    campaign: c.name,
    channel: channelById[c.channel]?.name ?? c.channel,
    spendK: c.spend,
    revenueK: c.revenue,
    roas: +(c.revenue / c.spend).toFixed(2),
    orders: c.orders,
  }))
}

const MIN_H = 336
const PAD = { l: 46, r: 14, t: 14, b: 30 }
const Y_LO = 0.8
const Y_HI = 20
const X_HI = 25
const yTicks = [1, 1.5, 2, 3, 4, 6, 8, 12]
const labelled: Record<string, 'r' | 'l' | 't'> = { brand: 'r', glow: 'l', vip: 'r', ctv: 't', prosp: 'r', seed: 'r', guides: 'r' }

/**
 * ROAS bubble scatter: spend (x) against ROAS (y, log scale), bubble = revenue.
 * Quadrants split at the 3.5× target and median campaign spend.
 *
 * Hover or tap a bubble for its readout (a tap sticks until the next tap);
 * focus the plot and use ←/→ to step through campaigns by spend, Esc clears.
 * Comfortable up to ~60 campaigns before bubbles crowd.
 */
export function RoasBubbles({ ariaLabel = 'Campaign efficiency: spend against ROAS, bubble size is attributed revenue' }: { ariaLabel?: string } = {}) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width, height }] = useMeasure()
  const H = Math.max(MIN_H, height)
  const [hoverPtr, setHover] = useState<string | null>(null)
  const bySpend = [...campaigns].sort((a, b) => a.spend - b.spend)
  const nav = useChartHover(bySpend.length)
  const hover = hoverPtr ?? (nav.key ? bySpend[nav.key.i].id : null)

  const iw = Math.max(0, width - PAD.l - PAD.r)
  const ih = H - PAD.t - PAD.b
  const sx = (v: number) => PAD.l + (v / X_HI) * iw
  const sy = (v: number) => PAD.t + ih - (Math.log(v / Y_LO) / Math.log(Y_HI / Y_LO)) * ih
  const maxRev = Math.max(...campaigns.map((c) => c.revenue))
  const rad = (rev: number) => 5 + Math.sqrt(rev / maxRev) * (width < 640 ? 17 : 22)

  const tx = sx(medianSpend)
  const ty = sy(targetRoas)
  const ordered = [...campaigns].sort((a, b) => b.revenue - a.revenue)
  const hc = campaigns.find((c) => c.id === hover)

  const quad = [
    { label: 'Scale up', sub: 'Efficient, room to grow', x: PAD.l, y: PAD.t, w: tx - PAD.l, h: ty - PAD.t, tint: 'var(--green)', align: 'start' as const },
    { label: 'Optimize', sub: 'Big and efficient', x: tx, y: PAD.t, w: PAD.l + iw - tx, h: ty - PAD.t, tint: 'var(--accent)', align: 'end' as const },
    { label: 'Test more', sub: 'Small, unproven', x: PAD.l, y: ty, w: tx - PAD.l, h: PAD.t + ih - ty, tint: 'var(--fg-3)', align: 'start' as const },
    { label: 'Cut or fix', sub: 'Spending below target', x: tx, y: ty, w: PAD.l + iw - tx, h: PAD.t + ih - ty, tint: 'var(--red)', align: 'end' as const },
  ]
  const counts = [
    campaigns.filter((c) => c.spend <= medianSpend && c.revenue / c.spend >= targetRoas).length,
    campaigns.filter((c) => c.spend > medianSpend && c.revenue / c.spend >= targetRoas).length,
    campaigns.filter((c) => c.spend <= medianSpend && c.revenue / c.spend < targetRoas).length,
    campaigns.filter((c) => c.spend > medianSpend && c.revenue / c.spend < targetRoas).length,
  ]

  return (
    <section className="relative flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-6 shadow-card">
      <Head
        title="Campaign efficiency"
        sub="Spend vs. ROAS · bubble size is attributed revenue"
        action={<Segmented size="xs" items={['ROAS', 'CPA', 'MER']} />}
      />
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {channels.map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1.5 text-[12px] text-fg-2">
            <span className="size-2.5 rounded-full border-[1.5px]" style={{ borderColor: c.color, background: `color-mix(in oklab, ${c.color} 30%, transparent)` }} />
            {c.short}
          </span>
        ))}
        <span className="num ml-auto text-[12px] text-fg-3">
          Blended <b className="font-semibold text-fg">{x(blendedRoas)}</b>
        </span>
      </div>

      <div
        ref={ref}
        role="img"
        aria-label={`${ariaLabel}. Use arrow keys to read campaigns.`}
        tabIndex={nav.bind.tabIndex}
        className={cn('relative mt-3 flex-1 select-none', FOCUS_RING)}
        style={{ minHeight: MIN_H, touchAction: 'pan-y' }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
          nav.bind.onPointerDown(e)
          if (!(e.target as Element).closest('[data-mark]')) setHover(null)
        }}
        onPointerMove={(e) => nav.bind.onPointerMove(e)}
        onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
          if (e.key === 'Escape' && hover != null) e.stopPropagation()
          setHover(null)
          nav.bind.onKeyDown(e)
        }}
        onBlur={() => {
          nav.bind.onBlur()
          setHover(null)
        }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="overflow-visible">
            <defs>
              {channels.map((c) => (
                <radialGradient key={c.id} id={`${gid}-${c.id}`} cx="35%" cy="30%" r="75%">
                  <stop offset="0%" stopColor={c.color} stopOpacity={0.12} />
                  <stop offset="100%" stopColor={c.color} stopOpacity={0.42} />
                </radialGradient>
              ))}
              <pattern id={`${gid}-hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="7" stroke="var(--red)" strokeOpacity={0.09} strokeWidth="2" />
              </pattern>
            </defs>

            {/* quadrants */}
            {quad.map((q, i) => (
              <rect
                key={q.label}
                x={q.x}
                y={q.y}
                width={Math.max(0, q.w)}
                height={Math.max(0, q.h)}
                fill={i === 3 ? `url(#${gid}-hatch)` : q.tint}
                fillOpacity={i === 3 ? 1 : i === 2 ? 0.035 : 0.05}
              />
            ))}

            {/* grid */}
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={PAD.l + iw} y1={sy(t)} y2={sy(t)} stroke="var(--border)" strokeDasharray="2 4" />
                <text x={PAD.l - 10} y={sy(t) + 4} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {t}×
                </text>
              </g>
            ))}
            {[0, 5, 10, 15, 20, 25].map((t) => (
              <text key={t} x={sx(t)} y={H - 8} textAnchor={t === 0 ? 'start' : t === 25 ? 'end' : 'middle'} className="num fill-fg-3 text-[11px]">
                {t === 0 ? '$0' : `$${t}K`}
              </text>
            ))}
            <line x1={PAD.l} x2={PAD.l + iw} y1={PAD.t + ih} y2={PAD.t + ih} stroke="var(--border-strong)" />

            {/* splits */}
            <line x1={PAD.l} x2={PAD.l + iw} y1={ty} y2={ty} stroke="var(--fg-2)" strokeOpacity={0.55} strokeDasharray="5 4" />
            <line x1={tx} x2={tx} y1={PAD.t} y2={PAD.t + ih} stroke="var(--fg-2)" strokeOpacity={0.35} strokeDasharray="5 4" />

            {/* crosshair to axes for hovered bubble */}
            {hc && (
              <g>
                <line x1={PAD.l} x2={sx(hc.spend)} y1={sy(hc.revenue / hc.spend)} y2={sy(hc.revenue / hc.spend)} stroke={channelById[hc.channel].color} strokeDasharray="2 3" />
                <line x1={sx(hc.spend)} x2={sx(hc.spend)} y1={sy(hc.revenue / hc.spend)} y2={PAD.t + ih} stroke={channelById[hc.channel].color} strokeDasharray="2 3" />
              </g>
            )}

            {/* bubbles, largest first */}
            {ordered.map((c, i) => {
              const color = channelById[c.channel].color
              const on = hover === c.id
              const dim = hover && !on
              const cx = sx(c.spend)
              const cy = sy(c.revenue / c.spend)
              return (
                <g
                  key={c.id}
                  data-mark=""
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(c.id)}
                  onPointerDown={() => setHover(c.id)}
                  style={{ opacity: dim ? 0.35 : 1, transition: 'opacity 180ms', animationDelay: `${i * 35}ms` }}
                  className="anim-fade cursor-pointer"
                >
                  {on && <circle cx={cx} cy={cy} r={rad(c.revenue) + 6} fill={color} fillOpacity={0.12} />}
                  <circle cx={cx} cy={cy} r={rad(c.revenue)} fill={`url(#${gid}-${c.channel})`} stroke={color} strokeWidth={on ? 2 : 1.4} />
                  <circle cx={cx} cy={cy} r={2.4} fill={color} />
                </g>
              )
            })}

            {/* key labels */}
            {campaigns
              .filter((c) => labelled[c.id])
              .map((c) => {
                const cx = sx(c.spend)
                const cy = sy(c.revenue / c.spend)
                const r = rad(c.revenue)
                const side = labelled[c.id]
                const at = side === 'r' ? { x: cx + r + 6, y: cy + 4, a: 'start' as const } : side === 'l' ? { x: cx - r - 6, y: cy + 4, a: 'end' as const } : { x: cx, y: cy - r - 7, a: 'middle' as const }
                return (
                  <text
                    key={c.id}
                    x={at.x}
                    y={at.y}
                    textAnchor={at.a}
                    className="pointer-events-none fill-fg-2 text-[11.5px] font-medium"
                    style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 4, strokeLinejoin: 'round', opacity: hover && hover !== c.id ? 0.3 : 1, transition: 'opacity 180ms' }}
                  >
                    {c.short}
                  </text>
                )
              })}
          </svg>
        )}

        {/* quadrant labels */}
        {width > 0 &&
          quad.map((q, i) => (
            <div
              key={q.label}
              className="pointer-events-none absolute flex items-center gap-1.5 whitespace-nowrap"
              style={{
                top: i < 2 ? PAD.t + 9 : PAD.t + ih - 25,
                ...(q.align === 'start' ? { left: q.x + 10 } : { right: PAD.r + 10 }),
              }}
            >
              <span className="text-[10.5px] font-semibold tracking-[0.07em] uppercase" style={{ color: `color-mix(in oklab, ${q.tint} 78%, var(--fg-2))` }}>
                {q.label}
              </span>
              <span className="num rounded bg-surface-3 px-1 text-[10px] font-semibold text-fg-2">{counts[i]}</span>
              <span className="hidden text-[11px] text-fg-3 @7xl/app:inline">{q.sub}</span>
            </div>
          ))}

        {/* split tags */}
        {width > 0 && (
          <>
            <span className="num pointer-events-none absolute -translate-y-1/2 rounded-md bg-invert px-1.5 py-0.5 text-[10.5px] font-semibold text-invert-fg" style={{ left: PAD.l + 8, top: ty }}>
              Target {targetRoas}×
            </span>
            <span className="num pointer-events-none absolute -translate-x-1/2 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10.5px] font-medium text-fg-2 shadow-btn" style={{ left: tx, top: PAD.t + ih - 11 }}>
              Median {k(medianSpend)}
            </span>
          </>
        )}

        {hc && width > 0 && <BubbleTip c={hc} left={sx(hc.spend) + (sx(hc.spend) > width - 260 ? -rad(hc.revenue) : rad(hc.revenue))} top={sy(hc.revenue / hc.spend)} flip={sx(hc.spend) > width - 260} />}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'campaign', label: 'Campaign' },
          { key: 'channel', label: 'Channel', align: 'left' },
          { key: 'spendK', label: 'Spend', format: (v) => k(v as number) },
          { key: 'revenueK', label: 'Revenue', format: (v) => k(v as number) },
          { key: 'roas', label: 'ROAS', format: (v) => x(v as number) },
          { key: 'orders', label: 'Orders' },
        ]}
        rows={roasBubblesToRows()}
      />
    </section>
  )
}

function BubbleTip({ c, left, top, flip }: { c: Campaign; left: number; top: number; flip: boolean }) {
  const ch = channelById[c.channel]
  const roas = c.revenue / c.spend
  return (
    <TipCard left={left} top={top} flip={flip} className="min-w-[210px]">
      <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-fg-3">
        <Dot color={ch.color} size={7} /> {ch.name}
      </div>
      <div className="mt-1 mb-2 text-[13px] font-semibold text-fg">{c.name}</div>
      <div className="flex flex-col gap-1">
        <TipRow label="Spend" value={k(c.spend)} />
        <TipRow label="Revenue" value={k(c.revenue)} />
        <TipRow
          label="ROAS"
          value={<span style={{ color: roas >= targetRoas ? 'var(--green)' : 'var(--red)' }}>{x(roas)}</span>}
        />
        <TipRow label="Cost per order" value={`$${((c.spend * 1000) / c.orders).toFixed(2)}`} />
      </div>
    </TipCard>
  )
}
