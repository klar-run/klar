import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowRight, MoveRight } from 'lucide-react'
import { SelectButton } from '@/components/ui'
import { useMeasure } from '@/lib/use-measure'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { blendedRoas, channelById, channelTotals, flows, newByChannel, productTotals, totals, type ChannelId, type ProductId } from './data'
import { Dot, Head, TipCard, TipRow } from './ui'
import { k, x } from './context'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'

type Hover =
  | { kind: 'channel'; id: ChannelId }
  | { kind: 'product'; id: ProductId }
  | { kind: 'flow'; from: ChannelId; to: ProductId }
  | null

const H = 348
const NODE_L = 9
const NODE_R = 12
const GAP_L = 11
const GAP_R = 16

/** Number formatting for the Sankey. Without locale/currency it keeps the dashboard's `$52.4K` style exactly. */
interface SankeyFmt {
  /** Value given in thousands. */
  k: (n: number) => string
  x: (n: number) => string
  pct: (share: number, digits: number) => string
  int: (n: number) => string
}
function sankeyFmt(locale?: string, currency?: string): SankeyFmt {
  if (locale == null && currency == null)
    return { k: (n) => k(n), x: (n) => x(n), pct: (s, d) => `${(s * 100).toFixed(d)}%`, int: (n) => n.toLocaleString('en-US') }
  const f = formatter(locale, currency)
  return { k: (n) => f.currencyCompact(n * 1000), x: (n) => `${f.number(n, 2)}×`, pct: (s, d) => f.percent(s, d), int: (n) => f.number(n) }
}

/** Flat rows (one per channel → product ribbon) for CSV export. Values are in $K. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function spendSankeyToRows(data: readonly { from: ChannelId; to: ProductId; value: number }[] = flows): Record<string, unknown>[] {
  return data.map((f) => ({
    channel: channelById[f.from]?.name ?? f.from,
    product: productTotals.find((p) => p.id === f.to)?.name ?? f.to,
    revenueK: f.value,
  }))
}

/**
 * Spend → revenue Sankey. Left nodes are sized by share of spend, right nodes by
 * share of attributed revenue; each ribbon tapers from one to the other, so a
 * channel whose dollars work harder visibly fans out.
 *
 * Mouse, touch and pen: hover or tap a node or ribbon for its readout (a tap
 * sticks until the next tap). Keyboard: focus the plot, arrows step through
 * channels, products, then ribbons; Esc clears.
 * Comfortable up to ~8 channels × ~8 product lines (fixed 348px height).
 */
export function SpendSankey({
  locale,
  currency,
  ariaLabel = 'Where the money goes: spend by channel to attributed revenue by product line',
}: { locale?: string; currency?: string; ariaLabel?: string } = {}) {
  const gid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const [hoverPtr, setHover] = useState<Hover>(null)
  const [mouse, setMouse] = useState<[number, number]>([0, 0])
  const dark = useTheme().theme === 'dark'
  const nf = sankeyFmt(locale, currency)
  const keyTargets: NonNullable<Hover>[] = [
    ...channelTotals.map((c) => ({ kind: 'channel' as const, id: c.id })),
    ...productTotals.map((p) => ({ kind: 'product' as const, id: p.id })),
    ...flows.map((f) => ({ kind: 'flow' as const, from: f.from, to: f.to })),
  ]
  const nav = useChartHover(keyTargets.length)
  const keyHover = nav.key ? keyTargets[nav.key.i] : null
  const hover: Hover = hoverPtr ?? keyHover

  const labelL = width < 760 ? 150 : 190
  const labelR = width < 760 ? 150 : 190
  const x0 = labelL
  const x1 = Math.max(x0 + 200, width - labelR - NODE_R)

  // Left column (spend)
  const availL = H - GAP_L * (channelTotals.length - 1)
  const left = channelTotals.map((c, i) => ({
    ...c,
    y: channelTotals.slice(0, i).reduce((a, q) => a + (q.spend / totals.spend) * availL + GAP_L, 0),
    h: (c.spend / totals.spend) * availL,
  }))
  // Right column (revenue)
  const availR = H - GAP_R * (productTotals.length - 1)
  const right = productTotals.map((p, i) => ({
    ...p,
    y: productTotals.slice(0, i).reduce((a, q) => a + (q.revenue / totals.revenue) * availR + GAP_R, 0),
    h: (p.revenue / totals.revenue) * availR,
  }))

  // Ribbons: stack segments inside each node in a stable order.
  const cursorL = Object.fromEntries(left.map((n) => [n.id, n.y])) as Record<ChannelId, number>
  const cursorR = Object.fromEntries(right.map((n) => [n.id, n.y])) as Record<ProductId, number>
  const ribbons = flows.map((f) => {
    const ln = left.find((n) => n.id === f.from)!
    const rn = right.find((n) => n.id === f.to)!
    const hl = (f.value / ln.revenue) * ln.h
    const hr = (f.value / rn.revenue) * rn.h
    const a0 = cursorL[f.from]
    const b0 = cursorR[f.to]
    cursorL[f.from] += hl
    cursorR[f.to] += hr
    return { ...f, a0, a1: a0 + hl, b0, b1: b0 + hr, ln, rn }
  })

  const sx = x0 + NODE_L
  const cx = (sx + x1) / 2
  const ribbonPath = (r: (typeof ribbons)[number]) =>
    `M${sx},${r.a0}C${cx},${r.a0} ${cx},${r.b0} ${x1},${r.b0}L${x1},${r.b1}C${cx},${r.b1} ${cx},${r.a1} ${sx},${r.a1}Z`

  const isOn = (from: ChannelId, to: ProductId) =>
    !hover ||
    (hover.kind === 'channel' && hover.id === from) ||
    (hover.kind === 'product' && hover.id === to) ||
    (hover.kind === 'flow' && hover.from === from && hover.to === to)
  const nodeOnL = (id: ChannelId) =>
    !hover || (hover.kind === 'channel' ? hover.id === id : hover.kind === 'flow' ? hover.from === id : true)
  const nodeOnR = (id: ProductId) =>
    !hover || (hover.kind === 'product' ? hover.id === id : hover.kind === 'flow' ? hover.to === id : true)

  const locate = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const s = r.width / ((e.currentTarget as HTMLElement).offsetWidth || r.width)
    setMouse([(e.clientX - r.left) / s, (e.clientY - r.top) / s])
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    nav.bind.onPointerMove(e)
    if (e.pointerType === 'mouse' || e.buttons > 0) locate(e)
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    nav.bind.onPointerDown(e)
    locate(e)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // Escape clears an active readout without triggering the page's own Escape handler.
    if (e.key === 'Escape' && hover) e.stopPropagation()
    setHover(null)
    nav.bind.onKeyDown(e)
  }
  // Marks: mouse hovers; touch/pen tap selects and the readout stays until the next tap.
  const mark = (h: Hover) => ({
    onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && setHover(h),
    onPointerDown: () => setHover(h),
  })
  // Keyboard readout sits on the focused mark.
  const keyPos: [number, number] | null = (() => {
    if (!keyHover) return null
    if (keyHover.kind === 'channel') {
      const n = left.find((q) => q.id === keyHover.id)!
      return [x0 + NODE_L, n.y + n.h / 2]
    }
    if (keyHover.kind === 'product') {
      const n = right.find((q) => q.id === keyHover.id)!
      return [x1, n.y + n.h / 2]
    }
    const r = ribbons.find((q) => q.from === keyHover.from && q.to === keyHover.to)!
    return [cx, (r.a0 + r.a1 + r.b0 + r.b1) / 4]
  })()
  const tipPos = !hoverPtr && keyPos ? keyPos : mouse

  return (
    <section className="relative min-w-0 rounded-2xl border border-border bg-surface p-6 shadow-card">
      <Head
        title="Where the money goes"
        sub="Spend by channel → attributed revenue by product line"
        action={
          <>
            <div className="hidden items-center gap-2 rounded-[10px] border border-border bg-surface-2 py-1 pr-1 pl-3 text-[13px] @6xl/app:flex">
              <span className="text-fg-3">Spend</span>
              <span className="num font-semibold">{k(totals.spend)}</span>
              <MoveRight size={14} className="text-fg-4" />
              <span className="text-fg-3">Revenue</span>
              <span className="num font-semibold">{k(totals.revenue)}</span>
              <span className="num ml-1 rounded-md bg-accent px-1.5 py-0.5 text-[12px] font-semibold text-accent-fg">{x(blendedRoas)}</span>
            </div>
            <SelectButton>Product line</SelectButton>
          </>
        }
      />

      <div className="mt-6 flex items-end justify-between text-[11.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">
        <span style={{ width: labelL }}>Channel · spend</span>
        <span className="hidden items-center gap-2 tracking-normal normal-case @4xl/app:flex">
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-fg-4" />
          Ribbon width grows from share of spend to share of revenue
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-fg-4" />
        </span>
        <span className="text-right" style={{ width: labelR }}>Product line · revenue</span>
      </div>

      <div
        ref={ref}
        role="img"
        aria-label={`${ariaLabel}. Use arrow keys to read channels, product lines and flows.`}
        tabIndex={nav.bind.tabIndex}
        className={cn('relative mt-3 select-none', FOCUS_RING)}
        style={{ height: H, touchAction: 'pan-y' }}
        onPointerMove={onMove}
        onPointerDown={onDown}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={onKey}
        onBlur={() => {
          nav.bind.onBlur()
          setHover(null)
        }}
      >
        {width > 0 && (
          <svg width={width} height={H} className="absolute inset-0 overflow-visible">
            <defs>
              {left.map((n) => (
                <linearGradient key={n.id} id={`${gid}-${n.id}`} gradientUnits="userSpaceOnUse" x1={sx} x2={x1} y1={0} y2={0}>
                  <stop offset="0%" stopColor={n.color} stopOpacity={dark ? 0.7 : 0.62} />
                  <stop offset="55%" stopColor={n.color} stopOpacity={dark ? 0.46 : 0.34} />
                  <stop offset="100%" stopColor={n.color} stopOpacity={dark ? 0.36 : 0.2} />
                </linearGradient>
              ))}
              <clipPath id={`${gid}-reveal`}>
                <rect x={0} y={-10} width={width} height={H + 20} className="anim-grow-x" />
              </clipPath>
            </defs>

            <rect x={0} y={-10} width={width} height={H + 20} fill="transparent" {...mark(null)} />
            {/* faint guide columns */}
            <line x1={cx} x2={cx} y1={-6} y2={H + 6} stroke="var(--border)" strokeDasharray="2 4" />

            <g clipPath={`url(#${gid}-reveal)`}>
              {ribbons.map((r) => {
                const on = isOn(r.from, r.to)
                return (
                  <path
                    key={r.from + r.to}
                    d={ribbonPath(r)}
                    fill={`url(#${gid}-${r.from})`}
                    style={{
                      opacity: on ? 1 : 0.14,
                      filter: hover && on ? 'saturate(1.25)' : undefined,
                      transition: 'opacity 200ms ease',
                    }}
                    {...mark({ kind: 'flow', from: r.from, to: r.to })}
                  />
                )
              })}
              {/* hairline separators between stacked ribbons on the right edge */}
              {ribbons.map((r) => (
                <line key={'s' + r.from + r.to} x1={x1 - 3} x2={x1} y1={r.b0} y2={r.b0} stroke="var(--surface)" strokeWidth={1} />
              ))}
            </g>

            {/* channel nodes */}
            {left.map((n) => (
              <g key={n.id} {...mark({ kind: 'channel', id: n.id })} style={{ opacity: nodeOnL(n.id) ? 1 : 0.35, transition: 'opacity 200ms' }}>
                <rect x={x0} y={n.y} width={NODE_L} height={n.h} rx={3} fill={n.color} />
                <rect x={0} y={n.y - GAP_L / 2} width={x0 + NODE_L} height={n.h + GAP_L} fill="transparent" />
              </g>
            ))}

            {/* product nodes */}
            {right.map((n) => (
              <g key={n.id} {...mark({ kind: 'product', id: n.id })} style={{ opacity: nodeOnR(n.id) ? 1 : 0.35, transition: 'opacity 200ms' }}>
                <rect x={x1} y={n.y} width={NODE_R} height={n.h} rx={3.5} fill="var(--fg)" />
                <rect x={x1 + 2} y={n.y + 2} width={2} height={Math.max(0, n.h - 4)} rx={1} fill="var(--surface)" opacity={0.25} />
                <rect x={x1} y={n.y - GAP_R / 2} width={width - x1} height={n.h + GAP_R} fill="transparent" />
              </g>
            ))}

            {/* Export-only copies of the HTML labels (hidden on screen; an exported SVG/PNG has no stylesheet, so they show there). */}
            <g className="hidden" aria-hidden>
              {left.map((n) => (
                <g key={'xl' + n.id}>
                  <text x={0} y={n.y + n.h / 2 + 4} fontSize={13} fill="var(--fg-2)">{n.name}</text>
                  <text x={x0 - 12 - 36 - 8} y={n.y + n.h / 2 + 4} fontSize={13} fontWeight={600} fill="var(--fg)" textAnchor="end">{nf.k(n.spend)}</text>
                  <text x={x0 - 12} y={n.y + n.h / 2 + 4} fontSize={11.5} fill="var(--fg-3)" textAnchor="end">{nf.pct(n.spend / totals.spend, 0)}</text>
                  <text x={sx + 12} y={n.y + n.h / 2 + 4} fontSize={10.5} fontWeight={600} fill="var(--fg-2)">{n.roas.toFixed(1)}×</text>
                </g>
              ))}
              {right.map((n) => (
                <g key={'xr' + n.id}>
                  <text x={x1 + NODE_R + 14} y={n.y + n.h / 2 - 3} fontSize={13.5} fontWeight={500} fill="var(--fg)">{n.name}</text>
                  <text x={x1 + NODE_R + 14} y={n.y + n.h / 2 + 14} fontSize={12.5} fill="var(--fg-3)">
                    <tspan fontWeight={600} fill="var(--fg)">{nf.k(n.revenue)}</tspan> {nf.pct(n.revenue / totals.revenue, 1)}
                  </text>
                </g>
              ))}
            </g>
          </svg>
        )}

        {/* left labels */}
        {width > 0 &&
          left.map((n) => (
            <div
              key={n.id}
              className={cn('pointer-events-none absolute flex -translate-y-1/2 items-center gap-2 pr-3 text-[13px] transition-opacity', !nodeOnL(n.id) && 'opacity-40')}
              style={{ left: 0, width: x0, top: n.y + n.h / 2 }}
            >
              <span className="min-w-0 flex-1 truncate text-fg-2">{n.name}</span>
              <span className="num font-semibold text-fg">{nf.k(n.spend)}</span>
              <span className="num w-9 text-right text-[11.5px] text-fg-3">{locale == null && currency == null ? `${Math.round((n.spend / totals.spend) * 100)}%` : nf.pct(n.spend / totals.spend, 0)}</span>
            </div>
          ))}

        {/* ROAS pins where each ribbon leaves its node */}
        {width > 0 &&
          left.map((n) => (
            <span
              key={'roas' + n.id}
              className={cn(
                'num pointer-events-none absolute -translate-y-1/2 rounded-full border border-border bg-surface px-1.5 text-[10.5px] leading-4 font-semibold text-fg-2 shadow-btn transition-opacity',
                !nodeOnL(n.id) && 'opacity-30',
              )}
              style={{ left: sx + 8, top: n.y + n.h / 2 }}
            >
              {n.roas.toFixed(1)}×
            </span>
          ))}

        {/* right labels */}
        {width > 0 &&
          right.map((n) => (
            <div
              key={n.id}
              className={cn('pointer-events-none absolute -translate-y-1/2 pl-3.5 transition-opacity', !nodeOnR(n.id) && 'opacity-40')}
              style={{ left: x1 + NODE_R, top: n.y + n.h / 2 }}
            >
              <div className="text-[13.5px] font-medium text-fg">{n.name}</div>
              <div className="num mt-0.5 flex items-baseline gap-1.5 text-[12.5px]">
                <span className="font-semibold text-fg">{nf.k(n.revenue)}</span>
                <span className="text-fg-3">{nf.pct(n.revenue / totals.revenue, 1)}</span>
              </div>
              {n.h > 70 && <div className="mt-0.5 text-[11.5px] text-fg-3">Hero · {n.hero}</div>}
            </div>
          ))}

        {hover && width > 0 && <SankeyTip hover={hover} pos={tipPos} width={width} nf={nf} />}
      </div>
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'channel', label: 'Channel' },
          { key: 'product', label: 'Product line' },
          { key: 'revenueK', label: 'Attributed revenue', align: 'right', format: (v) => nf.k(v as number) },
        ]}
        rows={spendSankeyToRows()}
      />
    </section>
  )
}

function SankeyTip({ hover, pos, width, nf }: { hover: NonNullable<Hover>; pos: [number, number]; width: number; nf: SankeyFmt }) {
  const flip = pos[0] > width - 240
  if (hover.kind === 'flow') {
    const f = flows.find((q) => q.from === hover.from && q.to === hover.to)!
    const c = channelTotals.find((q) => q.id === f.from)!
    const p = productTotals.find((q) => q.id === f.to)!
    return (
      <TipCard left={pos[0]} top={pos[1]} flip={flip}>
        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-fg-2">
          <Dot color={c.color} size={7} /> {c.name} <ArrowRight size={12} className="text-fg-4" /> {p.name}
        </div>
        <div className="num text-[20px] font-medium tracking-tight text-fg">{nf.k(f.value)}</div>
        <div className="mt-2 flex flex-col gap-1">
          <TipRow label={`of ${c.short.toLowerCase()} revenue`} value={nf.pct(f.value / c.revenue, 0)} />
          <TipRow label={`of ${p.name.toLowerCase()} revenue`} value={nf.pct(f.value / p.revenue, 0)} />
        </div>
      </TipCard>
    )
  }
  if (hover.kind === 'channel') {
    const c = channelTotals.find((q) => q.id === hover.id)!
    return (
      <TipCard left={pos[0]} top={pos[1]} flip={flip}>
        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-fg-2">
          <Dot color={c.color} size={7} /> {c.name}
        </div>
        <div className="flex flex-col gap-1">
          <TipRow label="Spend" value={nf.k(c.spend)} />
          <TipRow label="Attributed revenue" value={nf.k(c.revenue)} />
          <TipRow label="ROAS" value={nf.x(c.roas)} />
          <TipRow label="New customers" value={nf.int(newByChannel[c.id])} />
        </div>
      </TipCard>
    )
  }
  const p = productTotals.find((q) => q.id === hover.id)!
  const top = flows
    .filter((f) => f.to === p.id)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
  return (
    <TipCard left={pos[0]} top={pos[1]} flip={flip}>
      <div className="mb-2 text-[12px] font-medium text-fg-2">{p.name} · top sources</div>
      <div className="flex flex-col gap-1">
        {top.map((f) => (
          <TipRow key={f.from} label={channelById[f.from].name} color={channelById[f.from].color} value={nf.k(f.value)} />
        ))}
      </div>
    </TipCard>
  )
}
