import { useState, type KeyboardEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, MoreHorizontal } from 'lucide-react'
import { Ring, Sparkline } from '@/components/charts'
import { Card, CardHeader, IconButton, SelectButton } from '@/components/ui'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { fmt } from '@/lib/format'
import { useMeasure } from '@/lib/use-measure'
import { carriers, containerMix, containerTotal, dwell, statusColor } from './data'

/* ------------------------------------------------------------------ */
/*  Carrier scorecards                                                */
/* ------------------------------------------------------------------ */

export function CarrierScorecards() {
  const ranked = [...carriers].sort((a, b) => b.onTime - a.onTime)
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.015em]">Carrier scorecards</h2>
          <p className="mt-0.5 text-[13px] text-fg-3">Schedule reliability, last 12 weeks · ranked by on-time arrival</p>
        </div>
        <SelectButton>All trade lanes</SelectButton>
      </div>
      <div className="grid grid-cols-2 gap-3 @4xl/app:grid-cols-3 @6xl/app:grid-cols-5">
        {ranked.map((c, i) => {
          const tone = c.onTime >= 0.9 ? 'var(--teal)' : c.onTime >= 0.85 ? 'var(--amber)' : 'var(--red)'
          const costGood = c.costDelta < 0
          return (
            <Card key={c.code} className="group flex flex-col p-4 transition-shadow hover:shadow-pop" padded={false}>
              <div className="flex items-center gap-2.5">
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-[9px] text-[10.5px] font-bold tracking-wide"
                  style={{ background: `color-mix(in oklab, ${c.color} 14%, transparent)`, color: `color-mix(in oklab, ${c.color} 85%, var(--fg))` }}
                >
                  {c.code}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-semibold">{c.name}</div>
                  <div className="num text-[11.5px] text-fg-3">{fmt.short(c.teu)} TEU · 30d</div>
                </div>
                <span className="num text-[11px] font-semibold text-fg-4">#{i + 1}</span>
              </div>

              <div className="mt-4 flex items-center gap-3">
                <Ring value={c.onTime} size={50} stroke={4} color={tone}>
                  <span className="text-[12px]">{Math.round(c.onTime * 100)}</span>
                </Ring>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-fg-3">Reliability</div>
                  <Sparkline values={c.trend} color={tone} width={92} height={28} area className="mt-1" />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 border-t border-border pt-3">
                <div>
                  <div className="text-[11px] text-fg-3">Cost / TEU</div>
                  <div className="mt-0.5 flex items-center gap-1">
                    <span className="num text-[14px] font-semibold">{fmt.usd(c.cost)}</span>
                    <span className={cn('num inline-flex items-center text-[10.5px] font-semibold', costGood ? 'text-green' : 'text-red')}>
                      {costGood ? <ArrowDownRight size={11} /> : <ArrowUpRight size={11} />}
                      {Math.abs(c.costDelta)}%
                    </span>
                  </div>
                </div>
                <div className="border-l border-border pl-3">
                  <div className="text-[11px] text-fg-3">Claims</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="num text-[14px] font-semibold">{c.claims}</span>
                    <span className="flex gap-[2px]">
                      {Array.from({ length: 10 }, (_, k) => (
                        <span key={k} className="h-2.5 w-[3px] rounded-full" style={{ background: k < c.claims ? (c.claims > 5 ? 'var(--red)' : 'var(--fg-3)') : 'var(--surface-4)' }} />
                      ))}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  Container yard: 100 container-shaped cells, stacked bay by bay    */
/* ------------------------------------------------------------------ */

/** Container status counts for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function containerYardToRows(data: typeof containerMix = containerMix): Record<string, unknown>[] {
  const total = data.reduce((a, m) => a + m.n, 0)
  return data.map((m) => ({ status: m.label, boxes: m.n, sharePct: Math.round((m.n / total) * 100) }))
}

/** 10×10 unit chart of container status (1 cell = 1%). HTML grid; the legend rows below carry the numbers. */
export function ContainerYard() {
  const [hover, setHover] = useState<string | null>(null)
  const bays = 10
  const tiers = 10
  const cells: { id: string; color: string }[] = []
  containerMix.forEach((m) => {
    const n = Math.round((m.n / containerTotal) * 100)
    for (let i = 0; i < n; i++) cells.push({ id: m.id, color: m.color })
  })
  return (
    <Card className="p-6">
      <CardHeader
        title="Container status"
        subtitle={`${fmt.int(containerTotal)} boxes under management · 1 box = 1%`}
        action={<IconButton icon={MoreHorizontal} label="More" size="xs" />}
      />
      <div
        role="img"
        aria-label={`Container status: ${containerMix.map((m) => `${m.label} ${Math.round((m.n / containerTotal) * 100)}%`).join(', ')}`}
        className="mt-6 grid gap-x-[6px] gap-y-[4px] border-b-2 border-border-strong pb-1.5" style={{ gridTemplateColumns: `repeat(${bays}, minmax(0,1fr))`, gridTemplateRows: `repeat(${tiers}, auto)`, gridAutoFlow: 'column' }}>
        {Array.from({ length: bays * tiers }, (_, k) => {
          // fill each bay bottom-up so categories read as vertical stacks
          const bay = Math.floor(k / tiers)
          const tier = tiers - 1 - (k % tiers)
          const c = cells[bay * tiers + tier]
          const dim = hover && c?.id !== hover
          return (
            <span
              key={k}
              className="anim-fade relative aspect-[2.6/1] rounded-[3px] transition-opacity duration-150"
              style={{
                background: c?.color ?? 'var(--surface-3)',
                opacity: dim ? 0.18 : 1,
                animationDelay: `${bay * 40}ms`,
                backgroundImage: 'repeating-linear-gradient(90deg, rgba(255,255,255,0) 0 4px, rgba(255,255,255,.2) 4px 5px)',
              }}
            />
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-[10.5px] text-fg-4">
        <span>Bay 01</span>
        <span>Bay 10</span>
      </div>
      <div className="mt-4 flex flex-col" onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}>
        {containerMix.map((m) => (
          <div
            key={m.id}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(m.id)}
            onPointerDown={() => setHover(m.id)}
            className={cn('flex items-center gap-3 border-t border-border py-2 text-[13px] transition-opacity', hover && hover !== m.id && 'opacity-50')}
          >
            <span className="h-2.5 w-4 rounded-[2px]" style={{ background: m.color }} />
            <span className="flex-1 text-fg-2">{m.label}</span>
            <span className="num font-medium text-fg">{fmt.int(m.n)}</span>
            <span className="num w-10 text-right text-fg-3">{Math.round((m.n / containerTotal) * 100)}%</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Dwell distribution: one histogram ridge per port                  */
/* ------------------------------------------------------------------ */

const binColor = (b: number) =>
  b <= 2 ? 'color-mix(in oklab, var(--teal) 75%, var(--surface))' : b <= 4 ? 'var(--teal)' : b <= 6 ? 'var(--amber)' : 'var(--red)'

const binLabel = (b: number) => (b === 10 ? '10+ d' : `${b}–${b + 1} d`)

/** One row per port: median, p90 and box counts per day bucket, for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function dwellRidgesToRows(data: typeof dwell = dwell): Record<string, unknown>[] {
  return data.map((p) => ({ port: p.port, code: p.code, medianDays: p.median, p90Days: p.p90, ...Object.fromEntries(p.bins.map((v, b) => [binLabel(b), v])) }))
}

/**
 * Dwell-time histogram ridges, one per port, with median and p90 markers.
 * Hover/tap a bar or use arrow keys (←→ bucket, ↑↓ port). Comfortable up to ~12 ports × 15 buckets.
 */
export function DwellRidges() {
  const [ref, { width: W }] = useMeasure()
  const [hover, setHover] = useState<{ r: number; b: number } | null>(null)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const h = hover
    let next: { r: number; b: number } | null | undefined
    if (e.key === 'Escape' && h) e.stopPropagation()
    if (e.key === 'Escape') next = null
    else if (!h && /^Arrow|^Home$|^End$/.test(e.key)) next = { r: 0, b: 0 }
    else if (!h) return
    else if (e.key === 'ArrowRight') next = { ...h, b: Math.min(10, h.b + 1) }
    else if (e.key === 'ArrowLeft') next = { ...h, b: Math.max(0, h.b - 1) }
    else if (e.key === 'ArrowDown') next = { ...h, r: Math.min(dwell.length - 1, h.r + 1) }
    else if (e.key === 'ArrowUp') next = { ...h, r: Math.max(0, h.r - 1) }
    else if (e.key === 'Home') next = { ...h, b: 0 }
    else if (e.key === 'End') next = { ...h, b: 10 }
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }
  const rowH = 50
  const padL = 112
  const padR = 64
  const H = dwell.length * rowH + 22
  const bins = 11
  const inner = Math.max(0, W - padL - padR)
  const bw = inner / bins
  const xAt = (d: number) => padL + (Math.min(d, bins) / bins) * inner
  return (
    <Card className="p-6">
      <CardHeader
        title="Dwell time by port"
        subtitle="Days from discharge to gate-out · boxes per day bucket"
        action={<SelectButton>Last 30 days</SelectButton>}
      />
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-fg-3">
        {[
          ['0–2 d', binColor(1)],
          ['3–4 d', binColor(3)],
          ['5–6 d', binColor(5)],
          ['7 d +', binColor(8)],
        ].map(([l, c]) => (
          <span key={l} className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px]" style={{ background: c }} />
            {l}
          </span>
        ))}
        <span className="ml-auto flex items-center gap-1.5">
          <span className="h-3 w-[2px] rounded-full bg-fg" /> median
        </span>
      </div>
      <div
        ref={ref}
        role="figure"
        aria-label="Dwell time by port, boxes per day bucket. Use arrow keys to read each bucket."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setHover(null)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onPointerDown={(e) => !(e.target as Element).closest('rect') && setHover(null)}
        className={cn('relative mt-3', FOCUS_RING)}
        style={{ height: H, touchAction: 'pan-y' }}
      >
        {W > 0 && (
          <svg width={W} height={H} aria-hidden>
            {dwell.map((p, r) => {
              const base = (r + 1) * rowH - 6
              const max = Math.max(...p.bins)
              return (
                <g key={p.port}>
                  <line x1={padL} x2={W - padR + 8} y1={base + 0.5} y2={base + 0.5} stroke="var(--border-strong)" />
                  <text x={0} y={base - 14} className="fill-fg text-[12.5px] font-medium">{p.port}</text>
                  <text x={0} y={base - 1} className="num fill-fg-3 text-[10.5px]">{p.code}</text>
                  {p.bins.map((v, b) => {
                    const h = Math.max(1.5, (v / max) * (rowH - 12))
                    const on = hover?.r === r && hover.b === b
                    return (
                      <rect
                        key={b}
                        x={padL + b * bw + 1.5}
                        y={base - h}
                        width={Math.max(1, bw - 3)}
                        height={h}
                        rx={2.5}
                        fill={binColor(b)}
                        opacity={hover && !on ? 0.45 : 1}
                        className="anim-grow-y"
                        style={{ animationDelay: `${r * 60 + b * 15}ms`, transformBox: 'fill-box' }}
                        onPointerEnter={(e) => e.pointerType === 'mouse' && setHover({ r, b })}
                        onPointerDown={() => setHover({ r, b })}
                      />
                    )
                  })}
                  <line x1={xAt(p.median)} x2={xAt(p.median)} y1={base - rowH + 10} y2={base + 3} stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" />
                  <line x1={xAt(p.p90)} x2={xAt(p.p90)} y1={base - rowH + 16} y2={base} stroke="var(--fg-3)" strokeDasharray="2 2.5" />
                  <text x={W} y={base - 12} textAnchor="end" className="num fill-fg text-[13px] font-semibold">{p.median} d</text>
                  <text x={W} y={base + 1} textAnchor="end" className="num text-[10.5px]" fill={statusColor[p.status]}>
                    p90 {p.p90}
                  </text>
                </g>
              )
            })}
            {Array.from({ length: bins }, (_, b) => (
              <text key={b} x={padL + b * bw + bw / 2} y={H - 4} textAnchor="middle" className="num fill-fg-3 text-[10.5px]">
                {b === 10 ? '10+' : b}
              </text>
            ))}
          </svg>
        )}
        {hover && W > 0 && (
          <div
            className="pointer-events-none absolute z-20 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-pop"
            style={{ left: padL + hover.b * bw + bw / 2, top: hover.r * rowH - 8, transform: 'translate(-50%,-100%)' }}
          >
            <span className="text-fg-3">{dwell[hover.r].port} · {binLabel(hover.b)}</span>{' '}
            <span className="num font-semibold">{dwell[hover.r].bins[hover.b]} boxes</span>
          </div>
        )}
        <ChartDataTable
          caption="Dwell time by port"
          columns={[
            { key: 'port', label: 'Port' },
            { key: 'medianDays', label: 'Median (d)' },
            { key: 'p90Days', label: 'p90 (d)' },
            ...Array.from({ length: 11 }, (_, b) => ({ key: binLabel(b), label: binLabel(b) })),
          ]}
          rows={dwellRidgesToRows()}
        />
      </div>
    </Card>
  )
}
