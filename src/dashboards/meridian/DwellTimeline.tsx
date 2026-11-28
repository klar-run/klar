import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowRight, ChevronRight, Ship, Truck } from 'lucide-react'
import { Tooltip } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { DAYS, dayLabels, shipments, stageById, TODAY, type Seg, type Shipment } from './data'

const ROW = 46
const HEAD = 40

function dayToDate(d: number) {
  const n = 20 + Math.floor(d)
  if (n <= 30) return `${n} Nov`
  return `${n - 30} Dec`
}
function dayToStamp(d: number) {
  const h = Math.round((d - Math.floor(d)) * 24)
  return `${dayToDate(d)}, ${String(h).padStart(2, '0')}:00`
}

/** One row per shipment stage (days are offsets from 20 Nov 00:00) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function dwellTimelineToRows(data: Shipment[] = shipments): Record<string, unknown>[] {
  return data.flatMap((s) =>
    s.segs.map((seg) => ({
      shipment: s.id,
      route: `${s.from} → ${s.to}`,
      carrier: s.carrier,
      stage: stageById[seg.stage].label,
      start: dayToStamp(seg.start),
      end: dayToStamp(seg.end),
      dwellDays: +(seg.end - seg.start).toFixed(2),
      delayDays: seg.delayFrom != null ? +(seg.end - seg.delayFrom).toFixed(2) : 0,
      eta: dayToDate(s.revised ?? s.eta),
    })),
  )
}

/**
 * Gantt of key shipments across a 14-day window with stage segments, delays and ETAs.
 * Hover/tap a segment, or use arrow keys (←→ stage, ↑↓ shipment). Comfortable up to ~25 shipments.
 */
export function DwellTimeline({ ariaLabel = 'Shipment timeline' }: { ariaLabel?: string } = {}) {
  const [ref, { width: W }] = useMeasure()
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<{ row: number; seg: number } | null>(null)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: { row: number; seg: number } | null | undefined
    const h = hover
    const segN = (r: number) => shipments[r].segs.length
    if (e.key === 'Escape' && h) e.stopPropagation()
    if (e.key === 'Escape') next = null
    else if (!h && /^Arrow|^Home$|^End$/.test(e.key)) next = { row: 0, seg: 0 }
    else if (!h) return
    else if (e.key === 'ArrowRight') next = { ...h, seg: Math.min(segN(h.row) - 1, h.seg + 1) }
    else if (e.key === 'ArrowLeft') next = { ...h, seg: Math.max(0, h.seg - 1) }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const row = e.key === 'ArrowDown' ? Math.min(shipments.length - 1, h.row + 1) : Math.max(0, h.row - 1)
      next = { row, seg: Math.min(segN(row) - 1, h.seg) }
    } else if (e.key === 'Home') next = { ...h, seg: 0 }
    else if (e.key === 'End') next = { ...h, seg: segN(h.row) - 1 }
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }
  const H = HEAD + shipments.length * ROW
  const x = (d: number) => (Math.max(-0.5, Math.min(DAYS + 0.5, d)) / DAYS) * W
  const colW = W / DAYS

  return (
    <div className="flex">
      {/* labels */}
      <div className="relative w-[208px] shrink-0 @7xl/app:w-[228px]">
        {/* row names for exported images; invisible on screen (visibility isn't inlined on export) */}
        <svg width="100%" height={HEAD + shipments.length * ROW} className="pointer-events-none absolute inset-0" aria-hidden>
          {shipments.map((s, i) => (
            <g key={s.id} className="invisible">
              <text x={38} y={HEAD + i * ROW + ROW / 2 - 2} className="num text-[12.5px] font-semibold" fill="var(--fg)">
                {s.id}
              </text>
              <text x={38} y={HEAD + i * ROW + ROW / 2 + 12} className="text-[11.5px]" fill="var(--fg-3)">
                {s.from} → {s.to}
              </text>
            </g>
          ))}
        </svg>
        <div style={{ height: HEAD }} className="flex items-end pb-2 text-[11px] font-medium tracking-[0.06em] text-fg-3 uppercase">
          Shipment
        </div>
        {shipments.map((s, i) => (
          <RowLabel key={s.id} s={s} active={hover?.row === i} />
        ))}
      </div>

      {/* chart */}
      <div
        ref={ref}
        role="figure"
        aria-label={`${ariaLabel}: ${shipments.length} shipments over ${DAYS} days. Use arrow keys to read each stage.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setHover(null)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onPointerDown={(e) => !(e.target as Element).closest('[data-mark]') && setHover(null)}
        className={cn('relative min-w-0 flex-1', FOCUS_RING)}
        style={{ height: H, touchAction: 'pan-y' }}
      >
        {W > 0 && (
          <svg width={W} height={H} className="absolute inset-0 overflow-visible" aria-hidden>
            <defs>
              <pattern id={`${uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="color-mix(in oklab, var(--red) 22%, var(--surface))" />
                <rect width="2.4" height="6" fill="var(--red)" />
              </pattern>
              <linearGradient id={`${uid}-edgeG`} x1="0" x2="1">
                <stop offset="0" stopColor="#000" />
                <stop offset="0.035" stopColor="#fff" />
                <stop offset="0.965" stopColor="#fff" />
                <stop offset="1" stopColor="#000" />
              </linearGradient>
              <mask id={`${uid}-edge`}>
                <rect x={0} y={0} width={W} height={H} fill={`url(#${uid}-edgeG)`} />
              </mask>
            </defs>

            {/* day columns */}
            {dayLabels.map((d, i) => (
              <g key={i}>
                {d.weekend && <rect x={i * colW} y={HEAD} width={colW} height={H - HEAD} className="fill-surface-2" />}
                <line x1={i * colW} x2={i * colW} y1={HEAD - 6} y2={H} stroke="var(--border)" />
                <text x={i * colW + colW / 2} y={15} textAnchor="middle" className={cn('text-[10.5px]', d.weekend ? 'fill-fg-4' : 'fill-fg-3')}>
                  {d.dow}
                </text>
                <text x={i * colW + colW / 2} y={31} textAnchor="middle" className={cn('num text-[12px] font-medium', i === Math.floor(TODAY) ? 'fill-accent' : 'fill-fg-2')}>
                  {d.date === 1 ? `1 Dec` : d.date}
                </text>
              </g>
            ))}
            <line x1={W} x2={W} y1={HEAD - 6} y2={H} stroke="var(--border)" />

            {/* row guides */}
            {shipments.map((_, i) => (
              <line key={i} x1={0} x2={W} y1={HEAD + i * ROW} y2={HEAD + i * ROW} stroke="var(--border)" />
            ))}

            {/* elapsed shade */}
            <rect x={0} y={HEAD} width={x(TODAY)} height={H - HEAD} fill="var(--fg)" opacity={0.018} />

            {/* bars */}
            <g mask={`url(#${uid}-edge)`}>
              {shipments.map((s, r) => {
                const cy = HEAD + r * ROW + ROW / 2
                return (
                  <g key={s.id}>
                    {s.segs.map((seg, k) => (
                      <Bar
                        key={k}
                        seg={seg}
                        x={x}
                        cy={cy}
                        hatch={`url(#${uid}-hatch)`}
                        dim={hover != null && !(hover.row === r && hover.seg === k)}
                        onEnter={() => setHover({ row: r, seg: k })}
                      />
                    ))}
                  </g>
                )
              })}
            </g>

            {/* ETAs */}
            {shipments.map((s, r) => {
              const cy = HEAD + r * ROW + ROW / 2
              const inWin = (d: number) => d >= 0 && d <= DAYS
              return (
                <g key={s.id}>
                  {s.revised != null && inWin(s.eta) && inWin(s.revised) && (
                    <line x1={x(s.eta) + 6} x2={x(s.revised) - 6} y1={cy - 15} y2={cy - 15} stroke="var(--red)" strokeDasharray="2 3" strokeWidth={1.2} />
                  )}
                  {inWin(s.eta) && <Diamond x={x(s.eta)} y={cy - 15} hollow={s.revised != null} />}
                  {s.revised != null && inWin(s.revised) && <Diamond x={x(s.revised)} y={cy - 15} color="var(--red)" />}
                </g>
              )
            })}

            {/* today */}
            <g>
              <line x1={x(TODAY)} x2={x(TODAY)} y1={HEAD - 2} y2={H} stroke="var(--accent)" strokeWidth={1.5} />
              <circle cx={x(TODAY)} cy={HEAD - 2} r={3.5} fill="var(--accent)" />
            </g>
          </svg>
        )}
        {W > 0 && (
          <span
            className="num pointer-events-none absolute rounded-md bg-accent px-1.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap text-accent-fg shadow-btn"
            style={{ left: x(TODAY), top: H + 6, transform: 'translateX(-50%)' }}
          >
            Now · 14:24 UTC
          </span>
        )}
        {hover && W > 0 && <SegTip s={shipments[hover.row]} seg={shipments[hover.row].segs[hover.seg]} row={hover.row} x={x} W={W} />}
        <ChartDataTable
          caption={ariaLabel}
          columns={[
            { key: 'shipment', label: 'Shipment' },
            { key: 'stage', label: 'Stage', align: 'left' },
            { key: 'start', label: 'Start', align: 'left' },
            { key: 'end', label: 'End', align: 'left' },
            { key: 'dwellDays', label: 'Dwell (d)' },
            { key: 'delayDays', label: 'Delay (d)' },
          ]}
          rows={dwellTimelineToRows()}
        />
      </div>

      {/* status */}
      <div className="hidden w-[118px] shrink-0 pl-4 @4xl/app:block">
        <div style={{ height: HEAD }} className="flex items-end justify-end pb-2 text-[11px] font-medium tracking-[0.06em] text-fg-3 uppercase">
          ETA
        </div>
        {shipments.map((s) => (
          <EtaCell key={s.id} s={s} />
        ))}
      </div>
    </div>
  )
}

function RowLabel({ s, active }: { s: Shipment; active: boolean }) {
  const Icon = s.mode === 'road' ? Truck : Ship
  return (
    <div className={cn('flex items-center gap-2.5 border-t border-border pr-3 transition-colors', active && 'text-fg')} style={{ height: ROW }}>
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-fg-2">
        <Icon size={14} />
      </span>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="num text-[12.5px] font-semibold text-fg">{s.id}</span>
          {s.flag && <span className="size-1.5 rounded-full bg-red" title={s.flag} />}
        </div>
        <div className="flex items-center gap-1 truncate text-[11.5px] text-fg-3">
          {s.from} <ArrowRight size={10} className="shrink-0" /> {s.to}
        </div>
      </div>
    </div>
  )
}

function EtaCell({ s }: { s: Shipment }) {
  const slip = s.revised != null ? s.revised - s.eta : 0
  const final = s.revised ?? s.eta
  return (
    <div className="flex flex-col items-end justify-center border-t border-border" style={{ height: ROW }}>
      <span className="num text-[12.5px] font-medium text-fg">{dayToDate(final)}</span>
      {slip > 0 ? (
        <span className="num text-[11px] font-semibold text-red">+{slip.toFixed(1)} d late</span>
      ) : s.flag ? (
        <span className="text-[11px] font-medium text-amber">{s.flag}</span>
      ) : final < TODAY ? (
        <span className="text-[11px] font-medium text-teal">Delivered</span>
      ) : (
        <span className="text-[11px] text-fg-3">On track</span>
      )}
    </div>
  )
}

function Bar({
  seg,
  x,
  cy,
  hatch,
  dim,
  onEnter,
}: {
  seg: Seg
  x: (d: number) => number
  cy: number
  hatch: string
  dim: boolean
  onEnter: () => void
}) {
  const ptr = {
    'data-mark': '',
    onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && onEnter(),
    onPointerDown: onEnter,
  }
  const st = stageById[seg.stage]
  const h = 16
  const x0 = x(seg.start) + 1
  const x1 = x(seg.end) - 1
  const w = Math.max(2, x1 - x0)
  const dx = seg.delayFrom != null ? x(seg.delayFrom) : null
  const darkText = seg.stage === 'customs'
  return (
    <g {...ptr} style={{ opacity: dim ? 0.55 : 1, transition: 'opacity .15s', cursor: 'default' }}>
      <rect x={x0} y={cy - h / 2 + 3} width={w} height={h} rx={5} fill={st.color} />
      {dx != null && (
        <>
          <rect x={dx} y={cy - h / 2 + 3} width={Math.max(0, x1 - dx)} height={h} rx={5} fill={hatch} />
          <rect x={dx} y={cy - h / 2 + 3} width={Math.max(0, x1 - dx)} height={h} rx={5} fill="none" stroke="var(--red)" strokeWidth={1.2} />
        </>
      )}
      {(dx ?? x1) - Math.max(x0, 18) > st.label.length * 6.1 + 18 && (
        <text
          x={x0 < 18 ? 26 : x0 + 8}
          y={cy + 7}
          className="text-[10.5px] font-semibold"
          fill={darkText ? 'color-mix(in oklab, var(--amber) 30%, #1a1200)' : '#fff'}
          style={{ pointerEvents: 'none' }}
        >
          {st.label}
        </text>
      )}
    </g>
  )
}

function Diamond({ x, y, hollow, color = 'var(--fg)' }: { x: number; y: number; hollow?: boolean; color?: string }) {
  return (
    <path
      d={`M${x},${y - 5} L${x + 5},${y} L${x},${y + 5} L${x - 5},${y}Z`}
      fill={hollow ? 'var(--surface)' : color}
      stroke={hollow ? 'var(--fg-3)' : 'var(--surface)'}
      strokeWidth={hollow ? 1.4 : 1.5}
    />
  )
}

function SegTip({ s, seg, row, x, W }: { s: Shipment; seg: Seg; row: number; x: (d: number) => number; W: number }) {
  const st = stageById[seg.stage]
  const delay = seg.delayFrom != null ? seg.end - seg.delayFrom : 0
  return (
    <Tooltip
      x={Math.min(W, Math.max(0, x((Math.max(0, seg.start) + Math.min(DAYS, seg.end)) / 2)))}
      y={HEAD + row * ROW + ROW / 2}
      containerWidth={W}
      title={
        <span className="flex items-center gap-1 text-fg">
          {s.id} <ChevronRight size={11} className="text-fg-4" /> {st.label}
        </span>
      }
      rows={[
        { label: 'Start', value: dayToStamp(seg.start) },
        { label: 'End', value: dayToStamp(seg.end) },
        { label: 'Dwell', value: `${(seg.end - seg.start).toFixed(1)} d`, color: st.color },
        ...(delay > 0 ? [{ label: 'Delay', value: `+${delay.toFixed(1)} d`, color: 'var(--red)' }] : []),
      ]}
    />
  )
}
