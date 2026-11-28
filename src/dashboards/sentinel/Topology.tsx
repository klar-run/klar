import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { LucideIcon } from 'lucide-react'
import { BarChart3, Bell, BookOpen, CreditCard, Globe, Landmark, Network, ShieldCheck, Smartphone, Webhook } from 'lucide-react'
import { arcPath } from '@/components/charts'
import { ChartDataTable } from '@/components/charts/a11y'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { cn } from '@/lib/cn'
import { fmt } from '@/lib/format'
import { useMeasure } from '@/lib/use-measure'
import { edges, healthColor, serviceById, services, type Edge, type Health, type Service } from './data'

const icons: Record<string, LucideIcon> = {
  clients: Smartphone,
  'api-gateway': Network,
  'payments-core': Landmark,
  'risk-engine': ShieldCheck,
  'card-auth': CreditCard,
  ledger: BookOpen,
  notifications: Bell,
  networks: Globe,
  reporting: BarChart3,
  webhooks: Webhook,
}

const H = 436
const R = 18

/** Flat rows (one per service) for CSV export or a data table. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function topologyToRows(svcs: Service[] = services, links: Edge[] = edges): Record<string, unknown>[] {
  return svcs.map((s) => ({
    service: s.name,
    health: s.health,
    external: !!s.external,
    rps: s.rps,
    errorPct: s.err,
    p99Ms: s.p99 || null,
    upstream: links.filter((e) => e.to === s.id).map((e) => serviceById[e.from]?.name ?? e.from).join('; '),
    downstream: links.filter((e) => e.from === s.id).map((e) => serviceById[e.to]?.name ?? e.to).join('; '),
  }))
}

const TABLE_COLS = [
  { key: 'service', label: 'Service' },
  { key: 'health', label: 'Health' },
  { key: 'rps', label: 'Requests/s', align: 'right' as const },
  { key: 'errorPct', label: 'Error %', align: 'right' as const },
  { key: 'p99Ms', label: 'p99 (ms)', align: 'right' as const },
  { key: 'upstream', label: 'Upstream', align: 'left' as const },
  { key: 'downstream', label: 'Downstream', align: 'left' as const },
]

/**
 * Service dependency map: nodes ringed by error rate, edges weighted by req/s with
 * flowing dots. Hover, tap or arrow-key through services for the readout.
 * Dots pause under `prefers-reduced-motion` and inside a `.preview-static` ancestor.
 * Comfortable up to ~20 services / ~40 edges (positions come from each service's x/y).
 */
export function Topology({ ariaLabel = 'Service topology' }: { ariaLabel?: string } = {}) {
  const [ref, { width: W }] = useMeasure()
  const svgRef = useRef<SVGSVGElement>(null)
  const [ptr, setPtr] = useState<string | null>(null)
  const nav = useChartHover(services.length)
  const hover = ptr ?? (nav.key ? services[nav.key.i].id : null)
  const hasSvg = W > 0

  // SMIL (animateMotion) ignores CSS animation rules, so pause it explicitly.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg || typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      if (mq.matches || svg.closest('.preview-static')) {
        svg.pauseAnimations()
        svg.setCurrentTime(1.2)
      } else svg.unpauseAnimations()
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [hasSvg])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Escape that clears a readout must not also trigger page-level Escape handlers.
    if (e.key === 'Escape' && hover) e.stopPropagation()
    setPtr(null)
    nav.bind.onKeyDown(e)
  }
  const nodeProps = (id: string) => ({
    'data-node': id,
    onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && setPtr(id),
    onPointerDown: () => setPtr(id),
    onPointerLeave: (e: PointerEvent) => e.pointerType === 'mouse' && setPtr(null),
  })
  // A tap on empty canvas clears a sticky (touch) readout.
  const onRootDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!(e.target as Element).closest('[data-node]')) setPtr(null)
  }

  const pos = useMemo(() => {
    const padX = 46
    const padT = 26
    const padB = 52
    return Object.fromEntries(services.map((s) => [s.id, [padX + s.x * (W - padX * 2), padT + s.y * (H - padT - padB)]])) as Record<string, [number, number]>
  }, [W])

  const paths = useMemo(
    () =>
      edges.map((e) => {
        const [x0, y0] = pos[e.from]
        const [x1, y1] = pos[e.to]
        const sx = x0 + R + 7
        const ex = x1 - R - 9
        const k = (ex - sx) * 0.5
        const d = `M${sx},${y0} C${sx + k},${y0} ${ex - k},${y1} ${ex},${y1}`
        const mid: [number, number] = [(sx + ex) / 2, (y0 + y1) / 2]
        return { e, d, mid }
      }),
    [pos],
  )

  const near = (id: string) => !hover || id === hover || edges.some((e) => (e.from === hover && e.to === id) || (e.to === hover && e.from === id))
  const edgeOn = (from: string, to: string) => !hover || from === hover || to === hover

  return (
    <div
      ref={ref}
      role="figure"
      aria-label={`${ariaLabel}: ${services.length} services, ${edges.length} dependencies. Use arrow keys to read each service.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={nav.bind.onBlur}
      onPointerDown={onRootDown}
      className={cn('relative w-full', FOCUS_RING)}
      style={{ height: H, touchAction: 'pan-y' }}
    >
      {W > 0 && (
        <svg ref={svgRef} width={W} height={H} className="overflow-visible" aria-hidden>
          <defs>
            {(['ok', 'warn', 'down'] as Health[]).map((h) => (
              <marker key={h} id={`sn-arrow-${h}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M1,1 L6,4 L1,7" fill="none" stroke={h === 'ok' ? 'var(--fg-4)' : healthColor[h]} strokeWidth={1.4} strokeLinecap="round" />
              </marker>
            ))}
          </defs>

          {/* edges */}
          {paths.map(({ e, d }) => {
            const on = edgeOn(e.from, e.to)
            const col = e.health === 'ok' ? 'var(--fg-4)' : healthColor[e.health]
            const w = 1.2 + (e.rps / 18400) * 3.2
            const n = Math.max(1, Math.round(e.rps / 3500))
            const dur = (e.health === 'down' ? 4.6 : 3.2) - (e.rps / 18400) * 1.4
            const dot = e.health === 'ok' ? 'var(--accent)' : healthColor[e.health]
            return (
              <g key={e.from + e.to} style={{ opacity: on ? 1 : 0.12, transition: 'opacity .2s' }}>
                {e.health !== 'ok' && <path d={d} fill="none" stroke={col} strokeOpacity={0.18} strokeWidth={w + 7} strokeLinecap="round" />}
                <path
                  d={d}
                  fill="none"
                  stroke={col}
                  strokeOpacity={e.health === 'ok' ? 0.8 : 0.9}
                  strokeWidth={w}
                  strokeLinecap="round"
                  strokeDasharray={e.health === 'down' ? '6 4' : undefined}
                  markerEnd={`url(#sn-arrow-${e.health})`}
                />
                {Array.from({ length: n }, (_, i) => (
                  <circle key={i} r={e.health === 'ok' ? 2.3 : 2.8} fill={dot}>
                    <animateMotion dur={`${dur}s`} begin={`${(-i * dur) / n}s`} repeatCount="indefinite" path={d} />
                  </circle>
                ))}
              </g>
            )
          })}

          {/* degraded-edge notes */}
          {paths
            .filter((p) => p.e.note && p.e.health === 'down')
            .map(({ e, mid }) => {
              const text = e.note!
              const w = text.length * 6 + 16
              const col = healthColor[e.health]
              return (
                <g key={'n' + e.from + e.to} transform={`translate(${mid[0]},${mid[1] - 17})`} style={{ opacity: edgeOn(e.from, e.to) ? 1 : 0.15 }}>
                  <rect x={-w / 2} y={-10} width={w} height={20} rx={6} fill="var(--surface)" stroke={col} strokeOpacity={0.6} />
                  <text textAnchor="middle" y={4} className="num text-[10.5px] font-semibold" fill={col}>
                    {text}
                  </text>
                </g>
              )
            })}

          {/* nodes */}
          {services.map((s) => {
            const [x, y] = pos[s.id]
            const Icon = icons[s.id]
            const on = near(s.id)
            const errFrac = Math.min(0.92, s.err / 2.4)
            const ring = R + 6
            const start = -Math.PI / 2
            const hc = healthColor[s.health]
            return (
              <g
                key={s.id}
                style={{ opacity: on ? 1 : 0.22, transition: 'opacity .2s', cursor: 'pointer' }}
                {...nodeProps(s.id)}
              >
                {s.health !== 'ok' && !s.external && <circle cx={x} cy={y} r={ring + 8} fill={hc} opacity={0.12} />}
                {!s.external && (
                  <>
                    <circle cx={x} cy={y} r={ring} fill="none" stroke="var(--surface-4)" strokeWidth={3} />
                    <path d={arcPath(x, y, ring, start, start + Math.PI * 2 * (1 - errFrac) - 0.08)} fill="none" stroke="var(--accent)" strokeWidth={3} strokeLinecap="round" />
                    {errFrac > 0.01 && (
                      <path d={arcPath(x, y, ring, start + Math.PI * 2 * (1 - errFrac) + 0.08, start + Math.PI * 2 - 0.0001)} fill="none" stroke="var(--red)" strokeWidth={3} strokeLinecap="round" />
                    )}
                  </>
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={R}
                  fill={s.external ? 'var(--surface-2)' : 'var(--surface)'}
                  stroke={hover === s.id ? 'var(--fg-2)' : 'var(--border-strong)'}
                  strokeDasharray={s.external ? '3 3' : undefined}
                  strokeWidth={1.2}
                />
                <Icon x={x - 9} y={y - 9} width={18} height={18} strokeWidth={1.9} color={s.external ? 'var(--fg-3)' : s.health === 'warn' ? 'var(--amber)' : 'var(--fg)'} />
                <text x={x} y={y + R + 22} textAnchor="middle" className={s.external ? 'fill-fg-3 text-[11.5px] font-medium' : 'fill-fg text-[12px] font-semibold'}>
                  {s.name}
                </text>
                <text x={x} y={y + R + 36} textAnchor="middle" className="num text-[10.5px]" fill={s.health === 'warn' && !s.external ? 'var(--amber)' : 'var(--fg-3)'}>
                  {s.external ? `${fmt.short(s.rps)} rps` : s.health === 'warn' ? `${s.err}% err · p99 ${(s.p99 / 1000).toFixed(2)}s` : `${fmt.short(s.rps)} rps · ${s.err}%`}
                </text>
              </g>
            )
          })}
        </svg>
      )}
      {hover && W > 0 && <NodeTip id={hover} pos={pos[hover]} W={W} />}
      <ChartDataTable caption={ariaLabel} columns={TABLE_COLS} rows={topologyToRows()} />
    </div>
  )
}

function NodeTip({ id, pos, W }: { id: string; pos: [number, number]; W: number }) {
  const s = serviceById[id]
  const ins = edges.filter((e) => e.to === id)
  const outs = edges.filter((e) => e.from === id)
  const flip = pos[0] > W - 240
  return (
    <div
      className="pointer-events-none absolute z-30 w-[210px] rounded-xl border border-border bg-surface px-3 py-2.5 shadow-pop"
      style={{ left: pos[0], top: pos[1], transform: `translate(${flip ? 'calc(-100% - 34px)' : '34px'}, -50%)` }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold">{s.name}</span>
        <span className="size-2 rounded-full" style={{ background: healthColor[s.health] }} />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-fg-3">
        <div>
          rps<div className="num text-[13px] font-semibold text-fg">{fmt.short(s.rps)}</div>
        </div>
        <div>
          errors<div className="num text-[13px] font-semibold text-fg">{s.err}%</div>
        </div>
        <div>
          p99<div className="num text-[13px] font-semibold text-fg">{s.p99 ? `${s.p99}ms` : '—'}</div>
        </div>
      </div>
      <div className="mt-2 border-t border-border pt-2 text-[11.5px] text-fg-3">
        {ins.length} upstream · {outs.length} downstream
      </div>
    </div>
  )
}

export function TopologyLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-fg-3">
      {(
        [
          ['Healthy', 'ok'],
          ['Degraded', 'warn'],
          ['Failing', 'down'],
        ] as const
      ).map(([l, h]) => (
        <span key={h} className="flex items-center gap-1.5">
          <svg width="20" height="6">
            <line x1="1" x2="19" y1="3" y2="3" stroke={h === 'ok' ? 'var(--fg-4)' : healthColor[h]} strokeWidth="2" strokeDasharray={h === 'down' ? '4 3' : undefined} strokeLinecap="round" />
            <circle cx="10" cy="3" r="2" fill={healthColor[h]} />
          </svg>
          {l}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <svg width="14" height="14">
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="26 40" transform="rotate(-90 7 7)" />
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--red)" strokeWidth="2" strokeDasharray="0 27 8 40" transform="rotate(-90 7 7)" />
        </svg>
        Ring = error rate
      </span>
      <span>Dot flow ∝ req/s</span>
    </div>
  )
}
