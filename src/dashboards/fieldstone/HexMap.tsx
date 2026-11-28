import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Card, CardHeader, Delta, SelectButton } from '@/components/ui'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { useMeasure } from '@/lib/use-measure'
import { cn } from '@/lib/cn'
import { hexLayout, revenueByState, stateDelta, stateNames } from './data'

const bins = [5, 10, 20, 40, Infinity]
const binPct = [20, 36, 54, 76, 100]
const binOf = (v: number) => bins.findIndex((b) => v < b)
const fill = (b: number) => `color-mix(in oklab, var(--accent) ${binPct[b]}%, var(--surface-3))`

const total = Object.values(revenueByState).reduce((a, b) => a + b, 0)
const ranked = Object.entries(revenueByState).sort((a, b) => b[1] - a[1])

/** One row per state, highest revenue first: revenue ($K), share of total and change vs. prior 30 days. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function hexMapToRows(data: Record<string, number> = revenueByState) {
  const sum = Object.values(data).reduce((a, b) => a + b, 0)
  return Object.entries(data)
    .sort((a, b) => b[1] - a[1])
    .map(([s, v]) => ({ state: s, name: stateNames[s] ?? s, revenueK: v, sharePct: Math.round((v / sum) * 1000) / 10, changePct: stateDelta[s] ?? null }))
}

/** Reading order for the arrow keys: rows top to bottom, columns left to right. */
const order = [...hexLayout].sort((a, b) => a[1] - b[1] || a[2] - b[2])

/**
 * Tile-grid map of revenue by US state (binned colour) with a top-regions
 * list driving the same highlight. Hover, tap or use the arrow keys.
 * Built for the 51-tile US layout; any tile layout of a few hundred cells works.
 */
export function HexMap({ ariaLabel = 'Revenue by state, last 30 days' }: { ariaLabel?: string } = {}) {
  const [hover, setHover] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const touch = useRef(false)
  useEffect(() => {
    if (!hover || !touch.current) return
    const off = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setHover(null)
    }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [hover])
  const mark = (s: string) => ({
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setHover(s)
    },
    onPointerDown: (e: PointerEvent) => {
      touch.current = e.pointerType !== 'mouse'
      setHover(s)
    },
  })
  const leave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') setHover(null)
  }
  const onKey = (e: KeyboardEvent) => {
    const i = hover ? order.findIndex((h) => h[0] === hover) : -1
    const cur = i >= 0 ? order[i] : null
    let next: string | null | undefined
    if (e.key === 'ArrowRight') next = order[i < 0 ? 0 : Math.min(order.length - 1, i + 1)][0]
    else if (e.key === 'ArrowLeft') next = order[i < 0 ? order.length - 1 : Math.max(0, i - 1)][0]
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!cur) next = order[0][0]
      else {
        const row = cur[1] + (e.key === 'ArrowDown' ? 1 : -1)
        const x = (h: (typeof order)[number]) => h[2] + (h[1] % 2 ? 0.5 : 0)
        const cands = order.filter((h) => h[1] === row)
        next = cands.length ? cands.reduce((a, b) => (Math.abs(x(b) - x(cur)) < Math.abs(x(a) - x(cur)) ? b : a))[0] : cur[0]
      }
    } else if (e.key === 'Home') next = order[0][0]
    else if (e.key === 'End') next = order[order.length - 1][0]
    else if (e.key === 'Escape') {
      // Only consume Escape when it clears something; otherwise the page handles it.
      if (hover == null) return
      e.stopPropagation()
      next = null
    }
    if (next === undefined) return
    e.preventDefault()
    touch.current = false
    setHover(next)
  }
  const h = { hover, setHover, mark, leave, onKey }
  return (
    <Card className="p-6">
      <CardHeader
        title="Revenue by state"
        subtitle={`Last 30 days · $${Math.round(total)}K shipped to 51 regions`}
        action={<SelectButton>United States</SelectButton>}
      />
      <div ref={rootRef} className="relative mt-5 grid gap-6 @5xl/app:grid-cols-[minmax(0,1fr)_236px]">
        <div>
          <Hexes h={h} ariaLabel={ariaLabel} />
          <div className="mt-4 flex items-center gap-3 text-[11px] text-fg-3">
            <span>Revenue</span>
            <div className="flex gap-[3px]">
              {binPct.map((_, b) => (
                <span key={b} className="flex flex-col items-start gap-1">
                  <span className="h-2 w-10 rounded-sm" style={{ background: fill(b) }} />
                  <span className="num">{b === 0 ? '$0' : `$${bins[b - 1]}K`}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
        <TopRegions h={h} />
        <ChartDataTable
          caption={ariaLabel}
          columns={[
            { key: 'state', label: 'State' },
            { key: 'name', label: 'Name', align: 'left' },
            { key: 'revenueK', label: 'Revenue', format: (v) => `$${(v as number).toFixed(1)}K` },
            { key: 'sharePct', label: 'Share', format: (v) => `${v}%` },
            { key: 'changePct', label: 'vs. prior 30d', format: (v) => (v == null ? '' : `${(v as number) > 0 ? '+' : ''}${v}%`) },
          ]}
          rows={hexMapToRows()}
        />
      </div>
    </Card>
  )
}

interface HexHover {
  hover: string | null
  setHover: (s: string | null) => void
  mark: (s: string) => { onPointerEnter: (e: PointerEvent) => void; onPointerDown: (e: PointerEvent) => void }
  leave: (e: PointerEvent) => void
  onKey: (e: KeyboardEvent) => void
}

function Hexes({ h, ariaLabel }: { h: HexHover; ariaLabel: string }) {
  const { hover } = h
  const [ref, { width }] = useMeasure()
  const cols = 12.5
  const r = Math.min(30, width / (cols * Math.sqrt(3)))
  const w = Math.sqrt(3) * r
  const H = 7 * 1.5 * r + 2 * r + 4
  const pts = (cx: number, cy: number, rr: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2
      return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`
    }).join(' ')
  const offX = (width - cols * w) / 2 + w / 2
  const hs = hover ? hexLayout.find((h) => h[0] === hover) : null
  return (
    <div
      ref={ref}
      role="group"
      aria-label={`${ariaLabel}. Use arrow keys to move between states.`}
      tabIndex={0}
      onKeyDown={h.onKey}
      onBlur={() => h.setHover(null)}
      style={{ touchAction: 'pan-y' }}
      className={cn('relative', FOCUS_RING)}
    >
      {width > 0 && (
        <svg width={width} height={H} className="block" role="img" aria-label={`${ariaLabel}. Top: ${ranked.slice(0, 3).map(([s, v]) => `${stateNames[s] ?? s} $${v.toFixed(1)}K`).join(', ')}.`} onPointerLeave={h.leave}>
          {hexLayout.map(([s, row, col]) => {
            const v = revenueByState[s]
            const b = binOf(v)
            const cx = offX + col * w + (row % 2 ? w / 2 : 0)
            const cy = r + 2 + row * 1.5 * r
            const on = hover === s
            return (
              <g key={s} {...h.mark(s)} className="cursor-default">
                <polygon
                  points={pts(cx, cy, r - 1.6)}
                  fill={fill(b)}
                  stroke={on ? 'var(--fg)' : 'transparent'}
                  strokeWidth={1.75}
                  strokeLinejoin="round"
                  opacity={hover && !on ? 0.55 : 1}
                  style={{ transition: 'opacity .15s' }}
                />
                <text
                  x={cx}
                  y={cy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="pointer-events-none text-[10.5px] font-semibold"
                  fill={b >= 3 ? '#fff' : b === 2 ? 'color-mix(in oklab, var(--accent) 30%, var(--fg))' : 'var(--fg-2)'}
                >
                  {s}
                </text>
              </g>
            )
          })}
        </svg>
      )}
      {hs && (
        <div
          className="pointer-events-none absolute z-20 min-w-[150px] rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
          style={{
            left: offX + hs[2] * w + (hs[1] % 2 ? w / 2 : 0),
            top: r + 2 + hs[1] * 1.5 * r - r - 8,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <div className="text-[11.5px] font-medium text-fg-3">{stateNames[hs[0]] ?? hs[0]}</div>
          <div className="num mt-0.5 text-[16px] font-semibold">${revenueByState[hs[0]].toFixed(1)}K</div>
          <div className="num text-[11.5px] text-fg-3">{((revenueByState[hs[0]] / total) * 100).toFixed(1)}% of revenue</div>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {hs ? `${stateNames[hs[0]] ?? hs[0]}: $${revenueByState[hs[0]].toFixed(1)}K, ${((revenueByState[hs[0]] / total) * 100).toFixed(1)}% of revenue` : ''}
      </span>
    </div>
  )
}

function TopRegions({ h }: { h: HexHover }) {
  const { hover } = h
  const top = ranked.slice(0, 6)
  const max = top[0][1]
  const rest = total - top.reduce((a, [, v]) => a + v, 0)
  return (
    <div className="flex flex-col" onPointerLeave={h.leave}>
      <div className="mb-1 flex justify-between text-[11.5px] font-medium text-fg-3">
        <span>Top regions</span>
        <span>vs. prior 30d</span>
      </div>
      {top.map(([s, v], i) => (
        <button
          key={s}
          type="button"
          {...h.mark(s)}
          onFocus={() => h.setHover(s)}
          onBlur={() => h.setHover(null)}
          className={cn('rounded-lg px-2 py-2 text-left transition-colors -mx-2', hover === s && 'bg-surface-3')}
        >
          <div className="flex items-center gap-2.5">
            <span className="num w-3 text-[11px] text-fg-4">{i + 1}</span>
            <span className="grid h-5 w-7 place-items-center rounded text-[10px] font-semibold text-white" style={{ background: fill(binOf(v)) }}>
              {s}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{stateNames[s]}</span>
            <span className="num text-[13px] font-semibold">${v.toFixed(1)}K</span>
          </div>
          <div className="mt-1.5 ml-[22px] flex items-center gap-2">
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-surface-3">
              <span className="anim-grow-x block h-full rounded-full bg-accent" style={{ width: `${(v / max) * 100}%` }} />
            </span>
            <Delta value={`${stateDelta[s] > 0 ? '+' : ''}${stateDelta[s]}%`} className="w-[66px] justify-end text-[11.5px]" />
          </div>
        </button>
      ))}
      <div className="mt-auto flex items-center justify-between border-t border-border pt-3 text-[12px] text-fg-3">
        <span>45 other regions</span>
        <span className="num font-medium text-fg-2">${rest.toFixed(1)}K</span>
      </div>
    </div>
  )
}
