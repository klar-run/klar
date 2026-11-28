import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Badge, Card, CardHeader, IconButton } from '@/components/ui'
import { MoreHorizontal } from 'lucide-react'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { fmt } from '@/lib/format'
import { funnel } from './data'

/** One row per funnel step: count, share of the previous step and of all sessions. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function funnelStairsToRows(data: { k: string; v: number }[] = funnel) {
  return data.map((s, i) => ({
    step: s.k,
    count: s.v,
    pctOfPrevious: i ? Math.round((s.v / data[i - 1].v) * 1000) / 10 : 100,
    pctOfAll: Math.round((s.v / data[0].v) * 1000) / 10,
  }))
}

/**
 * Conversion funnel drawn as a descending staircase; risers show the drop-off.
 * Hover, tap or use the arrow keys to focus a step. Comfortable for 3–8 steps.
 */
export function FunnelStairs({ ariaLabel = 'Conversion funnel, sessions to purchase' }: { ariaLabel?: string } = {}) {
  const [ref, { width, height }] = useMeasure()
  const gid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const touch = useRef(false)
  // A tap keeps the step focused until the next tap elsewhere.
  useEffect(() => {
    if (hover == null || !touch.current) return
    const off = (e: globalThis.PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setHover(null)
    }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [hover, ref])
  const onKey = (e: KeyboardEvent) => {
    const last = funnel.length - 1
    let next: number | null | undefined
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = hover == null ? 0 : Math.min(last, hover + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = hover == null ? last : Math.max(0, hover - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = last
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
  const H = Math.max(250, height)
  const top = 40
  const base = H - 40
  const plotH = base - top
  const n = funnel.length
  const gap = 6
  const colW = (width - gap * (n - 1)) / n
  const x = (i: number) => i * (colW + gap)
  const lvl = (v: number) => base - Math.sqrt(v / funnel[0].v) * plotH
  const conv = ((funnel[n - 1].v / funnel[0].v) * 100).toFixed(1)

  return (
    <Card className="flex flex-col p-6">
      <CardHeader
        title="Conversion funnel"
        subtitle="Today · sessions to purchase"
        action={
          <>
            <Badge tone="accent">{conv}% conversion</Badge>
            <IconButton icon={MoreHorizontal} label="More" size="xs" />
          </>
        }
      />
      <div
        ref={ref}
        role="group"
        aria-label={`${ariaLabel}. Use arrow keys to read each step.`}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
        style={{ touchAction: 'pan-y' }}
        className={cn('relative mt-6 min-h-[250px] flex-1', FOCUS_RING)}
      >
        {width > 0 && (
          <svg
            width={width}
            height={H}
            role="img"
            aria-label={`${ariaLabel}: ${funnel.map((s) => `${s.k} ${fmt.int(s.v)}`).join(', ')}. ${conv}% convert.`}
            className="absolute inset-0 block overflow-visible"
            onPointerLeave={(e: PointerEvent) => e.pointerType === 'mouse' && setHover(null)}
          >
            <defs>
              <pattern id={`${gid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="color-mix(in oklab, var(--red) 45%, transparent)" strokeWidth="1.5" />
              </pattern>
            </defs>
            <line x1={0} x2={width} y1={base} y2={base} stroke="var(--border-strong)" />
            {funnel.map((s, i) => {
              const y = lvl(s.v)
              const prevY = i ? lvl(funnel[i - 1].v) : y
              const t = i / (n - 1)
              const on = hover == null || hover === i
              return (
                <g
                  key={s.k}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                  onPointerDown={(e) => {
                    touch.current = e.pointerType !== 'mouse'
                    setHover(i)
                  }}
                  opacity={on ? 1 : 0.5} style={{ transition: 'opacity .15s' }}>
                  <rect x={x(i)} y={top - 36} width={colW} height={H - top + 36} fill="transparent" />
                  {i > 0 && (
                    <>
                      <rect x={x(i)} y={prevY} width={colW} height={y - prevY} fill={`url(#${gid}-hatch)`} rx={4} />
                      <rect x={x(i)} y={prevY} width={colW} height={y - prevY} fill="none" stroke="color-mix(in oklab, var(--red) 30%, transparent)" strokeDasharray="3 3" rx={4} />
                    </>
                  )}
                  <rect
                    className="anim-grow-y"
                    style={{ transformOrigin: `0 ${base}px`, transformBox: 'view-box', animationDelay: `${i * 70}ms` }}
                    x={x(i)}
                    y={y}
                    width={colW}
                    height={base - y}
                    rx={6}
                    fill={`color-mix(in oklab, var(--accent) ${28 + t * 72}%, var(--surface))`}
                  />
                  {/* stair nosing */}
                  <line x1={x(i) + 4} x2={x(i) + colW - 4} y1={y + 0.75} y2={y + 0.75} stroke="var(--accent)" strokeWidth={1.5} strokeLinecap="round" />
                  <text x={x(i) + 2} y={(i ? prevY : y) - 22} className="num fill-fg text-[17px] font-medium" style={{ letterSpacing: '-0.03em' }}>
                    {fmt.int(s.v)}
                  </text>
                  <text x={x(i) + 2} y={(i ? prevY : y) - 8} className="num fill-fg-3 text-[11px]">
                    {i ? `${((s.v / funnel[i - 1].v) * 100).toFixed(0)}% of prev.` : '100%'}
                  </text>
                  {i > 0 && y - prevY > 22 && (
                    <g transform={`translate(${x(i) + colW / 2},${(prevY + y) / 2})`}>
                      <rect x={-22} y={-10} width={44} height={20} rx={6} fill="var(--surface)" stroke="color-mix(in oklab, var(--red) 35%, transparent)" />
                      <text textAnchor="middle" dominantBaseline="central" className="num fill-red text-[11px] font-semibold">
                        −{Math.round((1 - s.v / funnel[i - 1].v) * 100)}%
                      </text>
                    </g>
                  )}
                  <text x={x(i) + 2} y={base + 18} className={`text-[11.5px] ${hover === i ? 'fill-fg font-medium' : 'fill-fg-2'}`}>
                    {s.k}
                  </text>
                  <text x={x(i) + 2} y={base + 33} className="num fill-fg-4 text-[10.5px]">
                    {((s.v / funnel[0].v) * 100).toFixed(1)}% of all
                  </text>
                </g>
              )
            })}
          </svg>
        )}
        <span className="sr-only" aria-live="polite">
          {hover != null ? `${funnel[hover].k}: ${fmt.int(funnel[hover].v)}, ${((funnel[hover].v / funnel[0].v) * 100).toFixed(1)}% of all sessions` : ''}
        </span>
        <ChartDataTable
          caption={ariaLabel}
          columns={[
            { key: 'step', label: 'Step' },
            { key: 'count', label: 'Count', format: (v) => fmt.int(v as number) },
            { key: 'pctOfPrevious', label: '% of previous', format: (v) => `${v}%` },
            { key: 'pctOfAll', label: '% of all', format: (v) => `${v}%` },
          ]}
          rows={funnelStairsToRows()}
        />
      </div>
      <div className="mt-4 flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3 ring-1 ring-border">
        <div className="text-[12.5px] text-fg-2">
          Biggest leak: <span className="font-semibold text-fg">product view → cart</span>, 2,828 shoppers left
        </div>
        <span className="text-[11px] text-fg-3">Heights on √ scale</span>
      </div>
    </Card>
  )
}
