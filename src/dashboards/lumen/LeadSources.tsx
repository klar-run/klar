import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { leadAxes, leadPct, leadRows, leads, type LeadMode } from './data'

type P = [number, number]
const TAU = Math.PI * 2

/** Closed Catmull-Rom spline through the points, so the blob reads organic. */
function closedSmooth(pts: P[], k = 0.16) {
  const n = pts.length
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    const c1: P = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k]
    const c2: P = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k]
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
  }
  return d + 'Z'
}

/** One row per lead source with every mode (count and share) for CSV export. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function leadSourcesToRows(): Record<string, unknown>[] {
  return leadRows.map((r, i) => ({
    source: r,
    leads: leads.Volume[i],
    leadsPct: leadPct.Volume[i],
    premiumWins: leads.Premium[i],
    premiumPct: leadPct.Premium[i],
    booked: leads.Booked[i],
    bookedPct: leadPct.Booked[i],
  }))
}

/**
 * Lead-source ranking with a matching radar blob (sqrt radius so the tail stays visible).
 * Hover/tap a row or axis label; arrow keys step through sources on the radar. Five axes by design.
 */
export function LeadSources() {
  const [mode, setMode] = useState<LeadMode>('Volume')
  const [hover, setHover] = useState<number | null>(null)
  const vals = leads[mode]
  const pct = leadPct[mode]
  const total = vals.reduce((a, b) => a + b, 0)
  const unit = mode === 'Volume' ? 'consults tracked' : mode === 'Premium' ? 'premium wins attributed' : 'surgeries booked'

  return (
    <Card className="p-6">
      <CardHeader
        title="Lead sources"
        subtitle={`${total} ${unit}`}
        action={<Segmented size="xs" items={['Volume', 'Premium', 'Booked']} value={mode} onChange={(m) => setMode(m as LeadMode)} />}
      />
      <div className="mt-5 @container">
      <div className="grid items-center gap-6 @[520px]:grid-cols-[1fr_250px]">
        <div className="flex flex-col">
          <div className="flex items-center border-b border-border pb-2 text-[11.5px] font-medium tracking-wide text-fg-3">
            <span className="flex-1">Source</span>
            <span className="w-12 text-right">{mode === 'Volume' ? 'Leads' : mode === 'Premium' ? 'Wins' : 'Booked'}</span>
            <span className="w-14 text-right">Share</span>
          </div>
          {leadRows.map((r, i) => (
            <div
              key={r}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
              onPointerDown={() => setHover(i)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
              className={cn(
                'relative flex h-[42px] items-center border-b border-border text-[13.5px] transition-colors last:border-b-0',
                hover === i ? 'text-fg' : 'text-fg-2',
              )}
            >
              <span
                className="absolute inset-y-[7px] left-0 -z-0 rounded-md transition-all duration-500"
                style={{
                  width: `${pct[i]}%`,
                  background: `linear-gradient(90deg, color-mix(in oklab, var(--green) ${hover === i ? 16 : 9}%, transparent), transparent)`,
                }}
              />
              <span className="relative flex flex-1 items-center gap-2 pl-2">
                <span className="size-1.5 rounded-full" style={{ background: i === 0 ? 'var(--fg-4)' : 'var(--green)', opacity: 1 - i * 0.12 }} />
                {r}
              </span>
              <span className="num relative w-12 text-right font-semibold text-fg">{vals[i]}</span>
              <span className="num relative w-14 text-right text-[12.5px] text-fg-3">{pct[i]}%</span>
            </div>
          ))}
        </div>
        <LeadRadar values={vals} hover={hover} onHover={setHover} />
      </div>
      </div>
    </Card>
  )
}

function LeadRadar({ values, hover, onHover }: { values: number[]; hover: number | null; onHover: (i: number | null) => void }) {
  const gid = useId().replace(/:/g, '')
  const size = 250
  const cx = size / 2
  const cy = size / 2 + 4
  const R = 74
  const n = leadAxes.length
  const ang = (i: number) => -Math.PI / 2 + (i / n) * TAU
  const at = (r: number, i: number): P => [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))]
  const max = Math.max(...values)
  // sqrt keeps the long tail (Direct, Social) visible against "Unknown".
  const pts = values.map((v, i) => at(R * Math.max(0.12, Math.sqrt(v / max)), i))
  const blob = closedSmooth(pts)
  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    let next: number | null | undefined
    if (e.key === 'Escape' && hover != null) e.stopPropagation()
    if (e.key === 'Escape') next = null
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = hover == null ? 0 : (hover + 1) % n
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = hover == null ? n - 1 : (hover - 1 + n) % n
    if (next === undefined) return
    e.preventDefault()
    onHover(next)
  }

  return (
    <>
    <svg
      width={size}
      height={size}
      className={cn('mx-auto overflow-visible', FOCUS_RING)}
      role="img"
      aria-label={`Lead source radar: ${leadAxes.map((a, i) => `${a} ${values[i]}`).join(', ')}. Use arrow keys to read each source.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={() => onHover(null)}
      style={{ touchAction: 'pan-y' }}
    >
      <defs>
        <radialGradient id={`${gid}-fill`} cx={cx} cy={cy} r={R} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--amber)" stopOpacity={0.95} />
          <stop offset="35%" stopColor="#c8b21e" stopOpacity={0.75} />
          <stop offset="70%" stopColor="var(--green)" stopOpacity={0.55} />
          <stop offset="100%" stopColor="var(--green)" stopOpacity={0.15} />
        </radialGradient>
        <filter id={`${gid}-blur`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={9} />
        </filter>
        <marker id={`${gid}-arr`} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M1.5,1.5 L7,5 L1.5,8.5" fill="none" stroke="var(--green)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>
      {[1, 0.75, 0.5, 0.25].map((k) => (
        <polygon
          key={k}
          points={Array.from({ length: n }, (_, i) => at(R * k, i).join(',')).join(' ')}
          fill={k === 1 ? 'var(--surface-2)' : 'none'}
          stroke="var(--border-strong)"
          strokeDasharray={k === 1 ? undefined : '2 3'}
        />
      ))}
      {leadAxes.map((_, i) => {
        const [x, y] = at(R + 12, i)
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="var(--green)"
            strokeOpacity={hover === i ? 0.9 : 0.45}
            strokeWidth={hover === i ? 1.4 : 1}
            markerEnd={`url(#${gid}-arr)`}
          />
        )
      })}
      <path d={blob} fill="var(--amber)" opacity={0.35} filter={`url(#${gid}-blur)`} style={{ transition: 'd .5s' }} />
      <path d={blob} fill={`url(#${gid}-fill)`} stroke="var(--green)" strokeWidth={1.6} strokeLinejoin="round" style={{ transition: 'd .5s cubic-bezier(.2,.8,.2,1)' }} />
      {pts.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={hover === i ? 5 : 3}
          fill="var(--surface)"
          stroke="var(--green)"
          strokeWidth={1.8}
          style={{ transition: 'cx .5s, cy .5s, r .15s' }}
        />
      ))}
      {leadAxes.map((a, i) => {
        const [x, y] = at(R + 30, i)
        const cos = Math.cos(ang(i))
        return (
          <g
            key={a}
            onPointerEnter={(e: PointerEvent) => e.pointerType === 'mouse' && onHover(i)}
            onPointerDown={() => onHover(i)}
            onPointerLeave={(e: PointerEvent) => e.pointerType === 'mouse' && onHover(null)}
            className="cursor-default"
          >
            <text
              x={x}
              y={y + 4}
              textAnchor={Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end'}
              className={cn('text-[11.5px] font-medium transition-colors', hover === i ? 'fill-fg' : 'fill-fg-2')}
            >
              {a}
              {hover === i && <tspan className="num fill-green font-semibold"> {values[i]}</tspan>}
            </text>
          </g>
        )
      })}
    </svg>
    <ChartDataTable
      caption="Lead sources"
      columns={[
        { key: 'source', label: 'Source' },
        { key: 'leads', label: 'Leads' },
        { key: 'premiumWins', label: 'Premium wins' },
        { key: 'booked', label: 'Booked' },
      ]}
      rows={leadSourcesToRows()}
    />
    </>
  )
}
