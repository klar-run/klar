import { useState, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Sparkline, arcPath, polar } from '@/components/charts'
import { cn } from '@/lib/cn'
import { fmt, seeded } from '@/lib/format'
import { formatter } from '@/components/charts/basic/core'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'
import { BUDGET, MONO, SPEND, cost, modelById, models, products, quotas, tokensHourly, usage } from './data'

/* ------------------------------------------------------------------ */
/*  KPI strip                                                         */
/* ------------------------------------------------------------------ */

function Chip({ value, good = true }: { value: string; good?: boolean }) {
  const c = good ? 'var(--green)' : 'var(--red)'
  const up = !value.startsWith('−') && !value.startsWith('-')
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className="inline-flex h-5 shrink-0 items-center gap-0.5 rounded-md px-1.5 text-[11px] font-semibold whitespace-nowrap"
      style={{ color: c, background: `color-mix(in oklab, ${c} 13%, transparent)`, fontFamily: MONO }}
    >
      <Icon size={11} strokeWidth={2.6} />
      {value}
    </span>
  )
}

function Kpi({
  label,
  chip,
  value,
  unit,
  note,
  children,
}: {
  label: string
  chip?: ReactNode
  value: string
  unit?: string
  note: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[10.5px] tracking-[0.12em] text-fg-3 uppercase" style={{ fontFamily: MONO }}>
          {label}
        </span>
        {chip}
      </div>
      <div className="mt-2.5 flex items-baseline gap-1">
        <span className="num text-[30px] leading-none font-medium tracking-[-0.04em] text-fg">{value}</span>
        {unit && <span className="text-[14px] text-fg-3">{unit}</span>}
      </div>
      <div className="mt-1.5 truncate text-[12px] text-fg-3">{note}</div>
      <div className="mt-auto pt-3">{children}</div>
    </div>
  )
}

export function KpiStrip() {
  const maxT = Math.max(...tokensHourly)
  const spendPct = SPEND / BUDGET
  const projected = 42_690 / BUDGET
  const evalRuns = (() => {
    const r = seeded(5)
    return Array.from({ length: 28 }, (_, i) => (i === 17 ? 0.89 : i === 9 ? 0.912 : 0.93 + r() * 0.04))
  })()
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-card @4xl/app:grid-cols-3 @6xl/app:grid-cols-5 [&>*]:bg-surface">
      <Kpi label="Tokens · 24h" chip={<Chip value="+12.4%" />} value="4.82" unit="B" note="vs 4.29B the previous day">
        <div className="flex h-7 items-end gap-[2px]">
          {tokensHourly.map((v, i) => (
            <span
              key={i}
              className="anim-grow-y flex-1 rounded-[1.5px]"
              style={{
                height: `${(v / maxT) * 100}%`,
                background: i === tokensHourly.length - 1 ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 45%, var(--surface-4))',
                animationDelay: `${i * 15}ms`,
              }}
            />
          ))}
        </div>
      </Kpi>

      <Kpi
        label="Spend · MTD"
        chip={<span className="text-[11px] text-fg-3" style={{ fontFamily: MONO }}>of $50K</span>}
        value="$38,420"
        note={
          <>
            Projected <b className="font-semibold text-fg-2">$42.7K</b> by Nov 30
          </>
        }
      >
        <div className="relative flex h-7 items-end gap-[2px]">
          {Array.from({ length: 40 }, (_, i) => {
            const t = (i + 0.5) / 40
            const on = t <= spendPct
            const proj = !on && t <= projected
            return (
              <span
                key={i}
                className="flex-1 rounded-[1px]"
                style={{
                  height: i % 10 === 9 ? '100%' : '62%',
                  background: on ? 'var(--accent)' : proj ? 'color-mix(in oklab, var(--accent) 35%, transparent)' : 'var(--surface-4)',
                }}
              />
            )
          })}
        </div>
      </Kpi>

      <Kpi label="p95 latency" chip={<Chip value="−0.21s" />} value="1.84" unit="s" note="p50 0.71s · SLO 2.5s">
        <LatencyRuler />
      </Kpi>

      <Kpi label="Eval pass rate" chip={<Chip value="+1.6" />} value="94.2" unit="%" note="28 runs · 2 below 92% gate">
        <div className="flex h-7 items-end gap-[3px]">
          {evalRuns.map((v, i) => {
            const low = v < 0.92
            return (
              <span
                key={i}
                className="flex-1 rounded-[1.5px]"
                style={{
                  height: `${30 + ((v - 0.86) / 0.12) * 70}%`,
                  background: low ? 'var(--amber)' : 'color-mix(in oklab, var(--green) 75%, var(--surface-4))',
                }}
              />
            )
          })}
        </div>
      </Kpi>

      <Kpi label="Cache hit" chip={<Chip value="+4.1" />} value="37" unit="%" note={<>Saved <b className="font-semibold text-fg-2">$1,912</b> today</>}>
        <div>
          <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-[3px]">
            <span className="anim-grow-x h-full" style={{ width: '28%', background: 'var(--accent)' }} />
            <span className="h-full" style={{ width: '9%', background: 'color-mix(in oklab, var(--accent) 45%, transparent)' }} />
            <span className="h-full flex-1 bg-surface-4" />
          </div>
          <div className="mt-1.5 flex gap-3 text-[10px] text-fg-3" style={{ fontFamily: MONO }}>
            <span>exact 28%</span>
            <span>semantic 9%</span>
          </div>
        </div>
      </Kpi>
    </div>
  )
}

function LatencyRuler() {
  const max = 3
  const at = (v: number) => `${(v / max) * 100}%`
  return (
    <div className="relative h-7">
      <div className="absolute inset-x-0 top-[9px] h-[5px] rounded-full bg-surface-4" />
      <div
        className="absolute top-[9px] h-[5px] rounded-full"
        style={{ left: at(0.71), width: `calc(${at(1.84)} - ${at(0.71)})`, background: 'linear-gradient(90deg, color-mix(in oklab, var(--accent) 40%, transparent), var(--accent))' }}
      />
      <span className="absolute top-[5px] h-[13px] w-[2px] -translate-x-1/2 rounded-full bg-fg-2" style={{ left: at(0.71) }} />
      <span className="absolute top-[3px] h-[17px] w-[2px] -translate-x-1/2 rounded-full bg-fg" style={{ left: at(1.84) }} />
      <span className="absolute top-[3px] h-[17px] border-l border-dashed border-amber" style={{ left: at(2.5) }} />
      <div className="absolute inset-x-0 top-[21px] flex justify-between text-[9.5px] leading-none text-fg-4" style={{ fontFamily: MONO }}>
        {['0', '1s', '2s', '3s'].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Cost by model                                                     */
/* ------------------------------------------------------------------ */

export function CostTable() {
  const max = Math.max(...cost.map((c) => c.spend))
  const cols = 'grid-cols-[minmax(0,1.3fr)_70px_64px_84px_minmax(0,1fr)] @7xl/app:grid-cols-[minmax(0,1.3fr)_70px_64px_84px_minmax(0,1fr)_72px]'
  return (
    <div>
      <div
        className={cn('grid h-8 items-center gap-3 border-b border-border text-[10px] tracking-[0.1em] text-fg-3 uppercase', cols)}
        style={{ fontFamily: MONO }}
      >
        <span>Model</span>
        <span className="text-right">Tokens</span>
        <span className="text-right">$/1M</span>
        <span className="text-right">Spend</span>
        <span>Share</span>
        <span className="hidden text-right @7xl/app:block">7d</span>
      </div>
      {cost.map((c) => {
        const m = modelById[c.id]
        const share = (c.spend / SPEND) * 100
        return (
          <div key={c.id} className={cn('grid h-[52px] items-center gap-3 border-b border-border last:border-b-0', cols)}>
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="h-6 w-1 shrink-0 rounded-full" style={{ background: m.color }} />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-fg" style={{ fontFamily: MONO }}>
                  {m.label}
                </span>
                <span className={cn('block truncate text-[11.5px]', c.id === 'legacy-chat' ? 'text-amber' : 'text-fg-3')}>
                  {c.id === 'legacy-chat' ? 'Sunset Jan 15' : m.role}
                </span>
              </span>
            </span>
            <span className="num text-right text-[13px] text-fg-2">{fmt.short(c.tokens)}</span>
            <span className="num text-right text-[13px] text-fg-2">${c.per1m.toFixed(c.per1m < 0.1 ? 3 : 2)}</span>
            <span className="num text-right text-[13.5px] font-semibold text-fg">{fmt.usd(c.spend)}</span>
            <span className="flex items-center gap-2">
              <span className="relative h-2 flex-1 overflow-hidden rounded-[3px] bg-surface-3">
                <span
                  className="anim-grow-x absolute inset-y-0 left-0 rounded-[3px]"
                  style={{ width: `${(c.spend / max) * 100}%`, background: m.color }}
                />
              </span>
              <span className="num w-10 text-right text-[12px] text-fg-3">{share.toFixed(1)}%</span>
            </span>
            <span className="hidden justify-end @7xl/app:flex">
              <Sparkline values={c.trend} width={64} height={20} color={m.color} />
            </span>
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Key quotas                                                        */
/* ------------------------------------------------------------------ */

function QuotaDial({ value, size = 92 }: { value: number; size?: number }) {
  const c = size / 2
  const start = Math.PI * 0.75
  const sweep = Math.PI * 1.5
  const r = c - 8
  const tone = value >= 0.9 ? 'var(--red)' : value >= 0.75 ? 'var(--amber)' : 'var(--accent)'
  return (
    <svg width={size} height={size * 0.86} className="overflow-visible">
      <path d={arcPath(c, c, r, start, start + sweep)} fill="none" stroke="var(--surface-4)" strokeWidth={6} strokeLinecap="round" />
      <path
        d={arcPath(c, c, r, start, start + sweep * value)}
        fill="none"
        stroke={tone}
        strokeWidth={6}
        strokeLinecap="round"
      />
      {Array.from({ length: 21 }, (_, k) => {
        const a = start + (k / 20) * sweep
        const [x0, y0] = polar(c, c, r - 8, a)
        const [x1, y1] = polar(c, c, r - (k % 5 === 0 ? 13 : 10), a)
        return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--fg-4)" strokeOpacity={k % 5 === 0 ? 1 : 0.5} />
      })}
      {(() => {
        const a = start + sweep * 0.9
        const [x0, y0] = polar(c, c, r - 4, a)
        const [x1, y1] = polar(c, c, r + 5, a)
        return <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--red)" strokeWidth={1.5} />
      })()}
      <text x={c} y={c + 4} textAnchor="middle" className="num fill-fg text-[17px] font-semibold">
        {Math.round(value * 100)}%
      </text>
    </svg>
  )
}

export function KeyQuotas() {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {quotas.map((q) => {
        const v = q.used / q.limit
        return (
          <div key={q.key} className="flex flex-col items-center rounded-xl border border-border bg-surface-2 px-2 pt-3 pb-2.5">
            <QuotaDial value={v} />
            <span className="-mt-1 truncate text-[12px] font-medium text-fg" style={{ fontFamily: MONO }}>
              {q.key}
            </span>
            <span className="num mt-0.5 text-[11px] text-fg-3">
              {q.used.toFixed(2)} / {q.limit} {q.unit}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Products × model heatmap                                          */
/* ------------------------------------------------------------------ */

/** Flat rows (one per product, one column per model, millions of tokens) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function usageHeatmapToRows(data: readonly (readonly number[])[] = usage): Record<string, unknown>[] {
  return products.map((p, r) => ({ product: p.name, ...Object.fromEntries(models.map((m, c) => [m.label, data[r]?.[c] ?? 0])), totalM: p.tokens }))
}

/**
 * Products × model heatmap of 24h tokens (millions).
 * Hover or tap a cell for its share of the product; focus the grid and use the
 * arrow keys (↑/↓ products, ←/→ models), Esc clears. Comfortable up to ~20 × 10 cells.
 */
export function UsageHeatmap({ locale, ariaLabel = 'Products by model: 24h tokens in millions' }: { locale?: string; ariaLabel?: string } = {}) {
  const [hoverPtr, setHover] = useState<[number, number] | null>(null)
  const nav = useChartHover(products.length, { axis: 'y', cross: models.length })
  const hover: [number, number] | null = hoverPtr ?? (nav.key ? [nav.key.i, nav.key.j] : null)
  const f = locale ? formatter(locale) : null
  const mil = (v: number) => (f ? f.number(v) : String(v)) + 'M'
  const share = (v: number) => (f ? f.percent(v) : `${Math.round(v * 100)}%`)
  const bil = (v: number) => (f ? f.number(v / 1000, 2) : (v / 1000).toFixed(2)) + 'B'
  const max = Math.max(...usage.flat())
  const maxP = Math.max(...products.map((p) => p.tokens))
  return (
    <div
      className={cn('grid items-center gap-x-1.5 gap-y-1.5', FOCUS_RING)}
      role="group"
      aria-label={`${ariaLabel}. Use arrow keys to read cells.`}
      tabIndex={nav.bind.tabIndex}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && hover != null) e.stopPropagation()
        setHover(null)
        nav.bind.onKeyDown(e)
      }}
      onBlur={() => {
        nav.bind.onBlur()
        setHover(null)
      }}
      onPointerDown={(e) => nav.bind.onPointerDown(e)}
      onPointerMove={(e) => nav.bind.onPointerMove(e)}
      style={{ gridTemplateColumns: `minmax(120px,1.1fr) repeat(${models.length}, minmax(0,1fr)) minmax(90px,0.9fr)`, touchAction: 'pan-y' }}
    >
      <span />
      {models.map((m, c) => (
        <span
          key={m.id}
          className={cn('truncate pb-1 text-center text-[10.5px] transition-colors', hover?.[1] === c ? 'text-fg' : 'text-fg-3')}
          style={{ fontFamily: MONO }}
        >
          {m.label}
        </span>
      ))}
      <span className="pb-1 text-right text-[10.5px] text-fg-3" style={{ fontFamily: MONO }}>
        24h total
      </span>

      {products.map((p, r) => (
        <Row key={p.name}>
          <span className={cn('truncate text-[12.5px] transition-colors', hover?.[0] === r ? 'text-fg' : 'text-fg-2')}>{p.name}</span>
          {usage[r].map((v, c) => {
            const m = models[c]
            const t = v / max
            const on = hover?.[0] === r && hover?.[1] === c
            return (
              <span
                key={c}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover([r, c])}
                onPointerDown={() => setHover([r, c])}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
                className={cn(
                  'grid h-9 place-items-center rounded-lg text-[11px] transition-all',
                  on && 'ring-2 ring-fg/60',
                  v === 0 && 'hatch',
                )}
                style={{
                  background: v === 0 ? undefined : `color-mix(in oklab, ${m.color} ${12 + t * 78}%, var(--surface-2))`,
                  color: v === 0 ? 'var(--fg-4)' : t > 0.45 ? 'var(--fg)' : 'var(--fg-2)',
                  fontWeight: t > 0.45 ? 600 : 400,
                  fontFamily: MONO,
                }}
              >
                {v === 0 ? '—' : on ? share(v / p.tokens) : mil(v)}
              </span>
            )
          })}
          <span className="flex items-center justify-end gap-2">
            <span className="h-1.5 w-full max-w-14 overflow-hidden rounded-full bg-surface-3">
              <span className="block h-full rounded-full bg-fg-3" style={{ width: `${(p.tokens / maxP) * 100}%` }} />
            </span>
            <span className="num w-11 text-right text-[12px] font-medium text-fg">{bil(p.tokens)}</span>
          </span>
        </Row>
      ))}
      <ChartDataTable
        caption={ariaLabel}
        columns={[{ key: 'product', label: 'Product' }, ...models.map((m) => ({ key: m.label, label: m.label, align: 'right' as const, format: (v: unknown) => mil(v as number) })), { key: 'totalM', label: '24h total', align: 'right' as const, format: (v: unknown) => bil(v as number) }]}
        rows={usageHeatmapToRows()}
      />
    </div>
  )
}

function Row({ children }: { children: ReactNode }) {
  return <>{children}</>
}
