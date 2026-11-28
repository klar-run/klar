import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowRight, Minus, Plus, Ship } from 'lucide-react'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { fmt } from '@/lib/format'
import { useMeasure } from '@/lib/use-measure'
import { lanes, laneTeuTotal, portById, ports, statusColor, statusLabel, type Lane, type Status } from './data'
import { landMask, VIEW } from './world'

const STEP = 1.6
const SPAN_LON = VIEW.lon1 - VIEW.lon0
const SPAN_LAT = VIEW.lat0 - VIEW.lat1
const ASPECT = SPAN_LON / SPAN_LAT / 1.06 // a touch taller than plate carrée reads better

type P = [number, number]

/** Lane geometry in unwrapped pixel space plus the copies needed to wrap the seam. */
function useGeometry(W: number, H: number) {
  return useMemo(() => {
    const px = (lon: number, lat: number): P => [((lon - VIEW.lon0) / SPAN_LON) * W, ((VIEW.lat0 - lat) / SPAN_LAT) * H]
    const seam = (360 / SPAN_LON) * W
    const maxTeu = Math.max(...lanes.map((l) => l.teu))
    const geo = lanes.map((l) => {
      const a = portById[l.from]
      const b = portById[l.to]
      const p0 = px(a.lon, a.lat)
      const p1 = px(l.wrap ? b.lon + 360 : b.lon, b.lat)
      const dx = p1[0] - p0[0]
      const dy = p1[1] - p0[1]
      const len = Math.hypot(dx, dy)
      let n: P = [-dy / len, dx / len]
      if (n[1] > 0) n = [-n[0], -n[1]]
      const k = (l.bend ?? 0.18) * len
      const c: P = [(p0[0] + p1[0]) / 2 + n[0] * k, (p0[1] + p1[1]) / 2 + n[1] * k]
      const d = `M${p0[0]},${p0[1]} Q${c[0]},${c[1]} ${p1[0]},${p1[1]}`
      const at = (t: number): P => [
        (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0],
        (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1],
      ]
      const tangent = (t: number) => {
        const tx = 2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0])
        const ty = 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1])
        return (Math.atan2(ty, tx) * 180) / Math.PI
      }
      const width = 1.4 + (l.teu / maxTeu) * 3.2
      return { lane: l, d, at, tangent, width, offsets: l.wrap ? [0, -seam] : [0] }
    })
    return { px, geo }
  }, [W, H])
}

/** Each land cell becomes a zero-length segment; round caps turn it into a dot. */
function useLandPaths(W: number, H: number) {
  return useMemo(() => {
    if (!W) return { base: '', near: '', dot: 0 }
    const m = landMask(STEP)
    const sx = W / (m.cols - 1)
    const sy = H / (m.rows - 1)
    const hubs = ports.map((p) => [p.lon, p.lat])
    let base = ''
    let near = ''
    for (let r = 0; r < m.rows; r++) {
      const row = m.rows_[r]
      const lat = VIEW.lat0 - r * STEP
      for (let c = 0; c < m.cols; c++) {
        if (row[c] !== '#') continue
        const lon = VIEW.lon0 + c * STEP
        const seg = `M${(c * sx).toFixed(1)},${(r * sy).toFixed(1)}h0`
        const close = hubs.some(([x, y]) => Math.hypot(x - lon, y - lat) < 6.5)
        if (close) near += seg
        else base += seg
      }
    }
    return { base, near, dot: Math.min(sx, sy) * 0.52 }
  }, [W, H])
}

// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function laneMapToRows(data: Lane[] = lanes): Record<string, unknown>[] {
  return data.map((l) => ({
    lane: `${portById[l.from].name} → ${portById[l.to].name}`,
    from: portById[l.from].code,
    to: portById[l.to].code,
    teu: l.teu,
    onTimePct: l.onTime,
    transitDays: l.transit,
    status: statusLabel[l.status],
  }))
}

const MAP_COLS = [
  { key: 'lane', label: 'Lane' },
  { key: 'teu', label: 'TEU (30d)', format: (v: unknown) => fmt.int(v as number) },
  { key: 'onTimePct', label: 'On-time', format: (v: unknown) => `${(v as number).toFixed(1)}%` },
  { key: 'transitDays', label: 'Transit (days)' },
  { key: 'status', label: 'Status', align: 'left' as const },
]

/**
 * Dot-matrix world map with curved trade lanes (weight = TEU, colour = on-time status).
 * Hover/tap a lane or port for its readout; arrow keys step through lanes.
 * Comfortable up to ~40 lanes and ~30 ports.
 */
export function LaneMap({ hover, onHover, ariaLabel = 'Trade lane map' }: { hover: string | null; onHover: (id: string | null) => void; ariaLabel?: string }) {
  const [ref, { width: W }] = useMeasure()
  const H = Math.round(W / ASPECT)
  const uid = useId().replace(/:/g, '')
  const land = useLandPaths(W, H)
  const { px, geo } = useGeometry(W, H)
  const [portHover, setPortHover] = useState<string | null>(null)
  const active = hover ? geo.find((g) => g.lane.id === hover) : null
  const touches = (pid: string) => !hover || active?.lane.from === pid || active?.lane.to === pid

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = hover ? lanes.findIndex((l) => l.id === hover) : -1
    let next: number | null | undefined
    if (e.key === 'Escape' && (hover || portHover)) e.stopPropagation()
    if (e.key === 'Escape') next = null
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = i < 0 ? 0 : Math.min(lanes.length - 1, i + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = i < 0 ? lanes.length - 1 : Math.max(0, i - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = lanes.length - 1
    if (next === undefined) return
    e.preventDefault()
    setPortHover(null)
    onHover(next == null ? null : lanes[next].id)
  }
  // A tap on open water clears a sticky (touch) readout.
  const onRootDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('[data-mark]')) return
    onHover(null)
    setPortHover(null)
  }
  const laneProps = (id: string) => ({
    'data-mark': id,
    onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && onHover(id),
    onPointerDown: () => {
      setPortHover(null)
      onHover(id)
    },
  })

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${lanes.length} lanes between ${ports.length} ports. Use arrow keys to read each lane.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={() => onHover(null)}
      onPointerDown={onRootDown}
      className={cn('relative w-full select-none', FOCUS_RING)}
      style={{ height: H || 380, touchAction: 'pan-y' }}
    >
      <style>{`
        @keyframes mrd-flow { to { stroke-dashoffset: -26; } }
        @keyframes mrd-ping { 0% { transform: scale(.7); opacity: .75 } 100% { transform: scale(3.2); opacity: 0 } }
        .mrd-ping { transform-box: fill-box; transform-origin: center; animation: mrd-ping 2.4s cubic-bezier(.2,.7,.3,1) infinite; }
        .mrd-flow { animation: mrd-flow 1.6s linear infinite; }
      `}</style>
      {W > 0 && (
        <svg width={W} height={H} aria-hidden className="absolute inset-0 overflow-visible" onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(null)}>
          <defs>
            <clipPath id={`${uid}-clip`}>
              <rect width={W} height={H} rx={14} />
            </clipPath>
            <radialGradient id={`${uid}-glow`}>
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </radialGradient>
            <linearGradient id={`${uid}-fadeL`} x1="0" x2="1">
              <stop offset="0%" stopColor="#000" />
              <stop offset="6%" stopColor="#fff" />
              <stop offset="94%" stopColor="#fff" />
              <stop offset="100%" stopColor="#000" />
            </linearGradient>
            <mask id={`${uid}-edge`}>
              <rect width={W} height={H} fill={`url(#${uid}-fadeL)`} />
            </mask>
          </defs>

          <g clipPath={`url(#${uid}-clip)`}>
            {/* graticule: equator + tropics */}
            {[0, 23.4, -23.4].map((lat) => {
              const y = px(0, lat)[1]
              return (
                <line key={lat} x1={0} x2={W} y1={y} y2={y} stroke="var(--border-strong)" strokeDasharray={lat === 0 ? '4 5' : '1 6'} strokeOpacity={lat === 0 ? 1 : 0.9} />
              )
            })}
            <text x={8} y={px(0, 0)[1] - 5} className="fill-fg-4 text-[9.5px] font-medium tracking-wide">EQUATOR</text>

            {/* hub glow */}
            {ports.map((p) => {
              const [x, y] = px(p.lon, p.lat)
              return <circle key={p.id} cx={x} cy={y} r={W * 0.035} fill={`url(#${uid}-glow)`} opacity={touches(p.id) ? 0.7 : 0.2} />
            })}

            {/* land */}
            <path d={land.base} stroke="var(--fg-3)" strokeOpacity={0.5} strokeWidth={land.dot} strokeLinecap="round" />
            <path d={land.near} stroke="color-mix(in oklab, var(--fg-3) 55%, var(--accent))" strokeOpacity={0.8} strokeWidth={land.dot} strokeLinecap="round" />

            {/* lanes */}
            <g mask={`url(#${uid}-edge)`}>
              {geo.map((g) => {
                const col = statusColor[g.lane.status]
                const dim = hover && hover !== g.lane.id
                const on = hover === g.lane.id
                return (
                  <g key={g.lane.id} style={{ opacity: dim ? 0.12 : 1, transition: 'opacity .2s' }}>
                    {g.offsets.map((o) => (
                      <g key={o} transform={`translate(${o},0)`}>
                        <path d={g.d} fill="none" stroke={col} strokeOpacity={on ? 0.22 : 0.1} strokeWidth={g.width + 6} strokeLinecap="round" />
                        <path d={g.d} fill="none" stroke={col} strokeOpacity={0.55} strokeWidth={g.width * 0.55} strokeLinecap="round" />
                        <path
                          d={g.d}
                          fill="none"
                          stroke={col}
                          strokeWidth={g.width}
                          strokeLinecap="round"
                          strokeDasharray="2 24"
                          className="mrd-flow"
                          style={{ animationDuration: `${1.1 + (1 - g.lane.teu / 21600) * 1.4}s` }}
                        />
                        {[0.3, 0.68].map((t) => {
                          const [x, y] = g.at(t)
                          return (
                            <g key={t} transform={`translate(${x},${y}) rotate(${g.tangent(t)})`}>
                              <path d="M-5,-3.4 L5,0 L-5,3.4 L-2.6,0Z" fill="var(--surface)" stroke={col} strokeWidth={1.4} strokeLinejoin="round" />
                            </g>
                          )
                        })}
                        <path
                          d={g.d}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={16}
                          style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                          {...laneProps(g.lane.id)}
                        />
                      </g>
                    ))}
                  </g>
                )
              })}
            </g>
          </g>

          {/* ports */}
          {ports.map((p) => {
            const [x, y] = px(p.lon, p.lat)
            const col = statusColor[p.status]
            const faded = !touches(p.id)
            return (
              <g
                key={p.id}
                style={{ opacity: faded ? 0.35 : 1, transition: 'opacity .2s', cursor: 'default' }}
                data-mark={p.id}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setPortHover(p.id)}
                onPointerDown={() => {
                  onHover(null)
                  setPortHover(p.id)
                }}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setPortHover(null)}
              >
                <circle cx={x} cy={y} r={4.5} fill={col} className="mrd-ping" />
                <circle cx={x} cy={y} r={6.5} fill="var(--surface)" stroke={col} strokeWidth={2} />
                <circle cx={x} cy={y} r={2.6} fill={col} />
                <text
                  x={x + p.dx}
                  y={y + p.dy}
                  textAnchor={p.anchor}
                  className="fill-fg text-[11.5px] font-semibold"
                  style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3.5, strokeLinejoin: 'round' }}
                >
                  {p.name}
                </text>
              </g>
            )
          })}

          {/* status key for exported images (the HTML card below shows on screen) */}
          <g className="hidden">
            {(['ontime', 'risk', 'late'] as Status[]).map((st, i) => (
              <g key={st} transform={`translate(16,${H - 58 + i * 18})`}>
                <line x1={0} x2={18} y1={0} y2={0} stroke={statusColor[st]} strokeWidth={3} strokeLinecap="round" strokeDasharray="2 5" />
                <text x={26} y={4} className="text-[12px]" fill="var(--fg-2)">
                  {statusLabel[st]} {st === 'ontime' ? '≥ 90%' : st === 'risk' ? '80–90%' : '< 80%'}
                </text>
              </g>
            ))}
          </g>
        </svg>
      )}

      {/* overlays */}
      <div className="absolute bottom-3 left-3 rounded-xl border border-border bg-surface/90 px-3.5 py-3 shadow-card backdrop-blur-sm">
        <div className="text-[10.5px] font-semibold tracking-[0.06em] text-fg-3 uppercase">On-time status</div>
        <div className="mt-2 flex flex-col gap-1.5">
          {(['ontime', 'risk', 'late'] as Status[]).map((s) => (
            <span key={s} className="flex items-center gap-2 text-[12px] text-fg-2">
              <svg width="22" height="8">
                <line x1="2" x2="20" y1="4" y2="4" stroke={statusColor[s]} strokeWidth={3} strokeLinecap="round" strokeDasharray="2 5" />
              </svg>
              {statusLabel[s]}
              <span className="num ml-auto pl-3 text-fg-3">{s === 'ontime' ? '≥ 90%' : s === 'risk' ? '80–90%' : '< 80%'}</span>
            </span>
          ))}
        </div>
        <div className="mt-2.5 flex items-center gap-2 border-t border-border pt-2.5 text-[11.5px] text-fg-3">
          <svg width="40" height="12">
            {[1.6, 3, 4.6].map((w, i) => (
              <line key={i} x1={2 + i * 13} x2={10 + i * 13} y1={6} y2={6} stroke="var(--fg-3)" strokeWidth={w} strokeLinecap="round" />
            ))}
          </svg>
          Weight = TEU booked
        </div>
      </div>

      <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-[10px] border border-border bg-surface shadow-btn">
        <button aria-label="Zoom in" className="grid size-8 place-items-center text-fg-2 hover:bg-surface-3"><Plus size={15} /></button>
        <span className="h-px bg-border" />
        <button aria-label="Zoom out" className="grid size-8 place-items-center text-fg-2 hover:bg-surface-3"><Minus size={15} /></button>
      </div>

      <div className="absolute right-3 bottom-3 hidden items-center gap-2.5 rounded-xl border border-border bg-surface/90 px-3 py-2 shadow-card backdrop-blur-sm @5xl/app:flex">
        <Ship size={15} className="text-accent" />
        <span className="text-[12px] text-fg-2">
          <span className="num font-semibold text-fg">281</span> vessels tracked · AIS 40s ago
        </span>
      </div>

      {active && W > 0 && <LaneTip g={active} W={W} />}
      {!active && portHover && W > 0 && <PortTip id={portHover} px={px} W={W} />}
      <ChartDataTable caption={ariaLabel} columns={MAP_COLS} rows={laneMapToRows()} />
    </div>
  )
}

function MapTip({ x, y, W, title, rows }: { x: number; y: number; W: number; title: React.ReactNode; rows: { label: string; value: React.ReactNode; color?: string }[] }) {
  const flip = x > W - 240
  return (
    <div
      className="pointer-events-none absolute z-30 w-[214px] rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
      style={{ left: x, top: y, transform: `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)` }}
    >
      <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap text-fg">{title}</div>
      <div className="flex flex-col gap-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3 text-[12px] whitespace-nowrap">
            <span className="flex items-center gap-1.5 text-fg-3">
              {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className="num font-semibold text-fg">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function LaneTip({ g, W }: { g: { lane: Lane; at: (t: number) => P }; W: number }) {
  const l = g.lane
  const [x, y] = g.at(l.wrap ? 0.08 : 0.5)
  return (
    <MapTip
      x={Math.min(W - 10, Math.max(10, x))}
      y={y}
      W={W}
      title={
        <>
          {portById[l.from].name} <ArrowRight size={11} className="text-fg-4" /> {portById[l.to].name.split(' /')[0]}
        </>
      }
      rows={[
        { label: 'Booked (30d)', value: `${fmt.int(l.teu)} TEU` },
        { label: 'On-time', value: `${l.onTime.toFixed(1)}%`, color: statusColor[l.status] },
        { label: 'Avg transit', value: `${l.transit} days` },
      ]}
    />
  )
}

function PortTip({ id, px, W }: { id: string; px: (lon: number, lat: number) => P; W: number }) {
  const p = portById[id]
  const [x, y] = px(p.lon, p.lat)
  const teu = lanes.filter((l) => l.from === id || l.to === id).reduce((a, l) => a + l.teu, 0)
  return (
    <MapTip
      x={x}
      y={y}
      W={W}
      title={
        <>
          {p.name} <span className="num font-medium text-fg-3">{p.code}</span>
        </>
      }
      rows={[
        { label: 'Vessels in range', value: p.vessels },
        { label: 'Lane volume', value: `${fmt.short(teu)} TEU` },
        { label: 'Status', value: statusLabel[p.status], color: statusColor[p.status] },
      ]}
    />
  )
}

/** Lane ranking beneath the map; hovering syncs with the arcs. */
export function LaneList({ hover, onHover }: { hover: string | null; onHover: (id: string | null) => void }) {
  const max = Math.max(...lanes.map((l) => l.teu))
  return (
    <div className="grid gap-x-8 @4xl/app:grid-cols-2" onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(null)}>
      {lanes.map((l, i) => {
        const a = portById[l.from]
        const b = portById[l.to]
        const col = statusColor[l.status]
        return (
          <div
            key={l.id}
            onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(l.id)}
            onPointerDown={() => onHover(l.id)}
            className={cn(
              'grid cursor-default grid-cols-[18px_minmax(0,1fr)_minmax(0,0.9fr)_52px] items-center gap-3 border-t border-border py-2.5 transition-opacity',
              hover && hover !== l.id && 'opacity-45',
              (i === 0 || i === 1) && '@4xl/app:border-t-0',
              i === 0 && 'border-t-0',
            )}
          >
            <span className="num text-[11.5px] text-fg-4">{String(i + 1).padStart(2, '0')}</span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-fg">
                {a.name}
                <ArrowRight size={12} className="shrink-0 text-fg-4" />
                <span className="truncate">{b.name.split(' /')[0]}</span>
              </div>
              <div className="num truncate text-[11.5px] text-fg-3">
                {a.code} → {b.code} · {l.transit} d transit
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                <div className="anim-grow-x absolute inset-y-0 left-0 rounded-full" style={{ width: `${(l.teu / max) * 100}%`, background: 'color-mix(in oklab, var(--fg) 75%, var(--surface))', animationDelay: `${i * 50}ms` }} />
              </div>
              <span className="num w-12 text-right text-[12.5px] font-medium text-fg-2">{fmt.short(l.teu)}</span>
            </div>
            <span className="num flex items-center justify-end gap-1.5 text-[12.5px] font-semibold" style={{ color: `color-mix(in oklab, ${col} 85%, var(--fg))` }}>
              <span className="size-1.5 rounded-full" style={{ background: col }} />
              {l.onTime.toFixed(0)}%
            </span>
          </div>
        )
      })}
      <span className="sr-only">Total {fmt.int(laneTeuTotal)} TEU</span>
    </div>
  )
}
