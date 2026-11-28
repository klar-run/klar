import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { releaseTouch, ringRect } from '../bi/interaction'
import { clamp, compact, diverging, fixed, pointer, signed } from './util'

export interface TreemapTicker {
  ticker: string
  name?: string
  /** Market capitalisation (any currency unit). */
  cap: number
  /** Daily change in percent. */
  change: number
}

export interface TreemapSector {
  sector: string
  items: TreemapTicker[]
}

export interface MarketTreemapProps {
  data: TreemapSector[]
  height?: number
  /** Percent change at which tiles reach full colour (±). */
  range?: number
  /** Currency prefix for market caps. */
  currency?: string
  /** Legend and breadth strip above the map. */
  legend?: boolean
  /** BCP 47 locale for numbers (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of sectors and the cap-weighted move. */
  ariaLabel?: string
  className?: string
}

export interface Rect<T> {
  x: number
  y: number
  w: number
  h: number
  data: T
}

/**
 * Squarified treemap layout (Bruls, Huizing & van Wijk, 2000): lays items out
 * in rows along the shorter side, adding to a row while it improves the worst
 * aspect ratio. Items must have positive `value`.
 */
// oxlint-disable-next-line react/only-export-components -- layout helper lives next to its chart
export function squarify<T>(items: { value: number; data: T }[], x: number, y: number, w: number, h: number): Rect<T>[] {
  const total = items.reduce((s, i) => s + i.value, 0)
  if (!total || w <= 0 || h <= 0) return []
  const k = (w * h) / total
  const queue = [...items].sort((a, b) => b.value - a.value).map((i) => ({ area: i.value * k, data: i.data }))
  const out: Rect<T>[] = []
  let rx = x
  let ry = y
  let rw = w
  let rh = h

  const worst = (row: number[], side: number) => {
    const s = row.reduce((a, b) => a + b, 0)
    const mx = row.reduce((a, b) => (b > a ? b : a), -Infinity)
    const mn = row.reduce((a, b) => (b < a ? b : a), Infinity)
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn))
  }

  let row: typeof queue = []
  const layoutRow = () => {
    const s = row.reduce((a, r) => a + r.area, 0)
    if (rw >= rh) {
      // vertical strip on the left
      const cw = s / rh
      let cy = ry
      for (const r of row) {
        const ch = r.area / cw
        out.push({ x: rx, y: cy, w: cw, h: ch, data: r.data })
        cy += ch
      }
      rx += cw
      rw -= cw
    } else {
      const ch = s / rw
      let cx = rx
      for (const r of row) {
        const cw = r.area / ch
        out.push({ x: cx, y: ry, w: cw, h: ch, data: r.data })
        cx += cw
      }
      ry += ch
      rh -= ch
    }
    row = []
  }

  for (const item of queue) {
    const side = Math.min(rw, rh)
    if (!row.length || worst([...row.map((r) => r.area), item.area], side) <= worst(row.map((r) => r.area), side)) {
      row.push(item)
    } else {
      layoutRow()
      row.push(item)
    }
  }
  if (row.length) layoutRow()
  return out
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function marketTreemapToRows(data: TreemapSector[]) {
  return data.flatMap((s) => s.items.map((i) => ({ sector: s.sector, ticker: i.ticker, name: i.name ?? '', cap: i.cap, change: i.change })))
}

/** Truncates a label to fit `w` px at roughly `cw` px per character. */
const fitLabel = (s: string, w: number, cw: number) => {
  const n = Math.floor(w / cw)
  return s.length <= n ? s : n < 4 ? '' : `${s.slice(0, n - 1).trimEnd()}…`
}

interface Tile extends TreemapTicker {
  sector: string
}

/**
 * Market treemap: sectors, then tickers inside them, sized by market cap with a
 * squarified layout and coloured by daily change on a diverging red ↔ green
 * scale. Sector headers carry the cap-weighted move; tiles show ticker and
 * change when they fit; hover highlights the tile and reads out cap, index
 * weight, contribution and the sector's leaders and laggards.
 * Data: `TreemapSector[]` (`{ sector, items: { ticker, name?, cap, change }[] }`).
 *
 * Size: comfortable to ~2,000 tickers (one SVG group per tile; tiles too small
 * for text simply go unlabelled).
 *
 * Keyboard: focus the map, ←/→ step tiles, ↑/↓ jump sectors, Home/End, Esc clears.
 * Touch: tap a tile to read it; the readout stays until the next tap.
 */
export function MarketTreemap({ data, height = 480, range = 3, currency = '$', legend = true, locale, ariaLabel, className }: MarketTreemapProps) {
  const [ref, { width }] = useMeasure()
  const { theme } = useTheme()
  const [hover, setHover] = useState<{ t: Tile; x: number; y: number } | null>(null)
  const [kbd, setKbd] = useState(false)
  const sg = (v: number, d: number, unit = '') => signed(v, d, unit, locale)

  const LEGEND = legend ? 38 : 0
  const mapH = height - LEGEND

  const totals = useMemo(() => {
    const total = data.reduce((s, d) => s + d.items.reduce((a, i) => a + i.cap, 0), 0)
    const sectors = data.map((d) => {
      const cap = d.items.reduce((a, i) => a + i.cap, 0)
      return { sector: d.sector, cap, change: d.items.reduce((a, i) => a + i.cap * i.change, 0) / cap }
    })
    const all = data.flatMap((d) => d.items)
    return {
      total,
      sectors: Object.fromEntries(sectors.map((s) => [s.sector, s])),
      index: all.reduce((a, i) => a + i.cap * i.change, 0) / total,
      up: all.filter((i) => i.change > 0.005).length,
      down: all.filter((i) => i.change < -0.005).length,
      flat: all.filter((i) => Math.abs(i.change) <= 0.005).length,
    }
  }, [data])

  const layout = useMemo(() => {
    if (!width) return []
    const G = 3
    const secs = squarify(
      data.map((d) => ({ value: d.items.reduce((a, i) => a + i.cap, 0), data: d })),
      0,
      0,
      width,
      mapH,
    )
    return secs.map((s) => {
      const header = s.h > 54 && s.w > 70 ? 18 : 0
      const inner = { x: s.x + G / 2, y: s.y + G / 2 + header, w: s.w - G, h: s.h - G - header }
      const tiles = squarify(
        s.data.items.map((i) => ({ value: i.cap, data: { ...i, sector: s.data.sector } as Tile })),
        inner.x,
        inner.y,
        inner.w,
        inner.h,
      )
      return { ...s, header, tiles }
    })
  }, [data, width, mapH])

  const textOn = (t: number) => {
    if (theme === 'dark') return { main: 'var(--fg)', sub: 'color-mix(in oklab, var(--fg) 72%, transparent)' }
    // knock-out text only on the fully saturated tiles, where it keeps its contrast
    return Math.abs(t) > 0.86
      ? { main: 'var(--surface)', sub: 'color-mix(in oklab, var(--surface) 86%, transparent)' }
      : { main: 'var(--fg)', sub: 'color-mix(in oklab, var(--fg) 70%, transparent)' }
  }
  const fill = (change: number) => diverging(change / range, { mid: 'var(--surface-4)', gamma: theme === 'dark' ? 0.75 : 0.62 })

  const onMove = (e: PointerEvent<Element>, t: Tile) => {
    if (e.pointerType === 'touch' && e.type === 'pointermove' && e.buttons === 0) return
    setKbd(false)
    const [px, py] = pointer(e, e.currentTarget.closest('[data-tm]')!, width)
    setHover({ t, x: px, y: py })
  }

  /* Keyboard: tiles in layout order, sector by sector. */
  const flat = layout.flatMap((s, si) => s.tiles.map((r) => ({ r, si })))
  const keyAt = (k: number) => {
    const { r } = flat[k]
    setKbd(true)
    setHover({ t: r.data, x: r.x + r.w / 2, y: r.y + r.h / 2 })
  }
  const onKey = (e: KeyboardEvent) => {
    if (!flat.length) return
    const cur = hover ? flat.findIndex((f) => f.r.data.ticker === hover.t.ticker) : -1
    let next: number | null | undefined
    if (e.key === 'ArrowRight') next = cur < 0 ? 0 : Math.min(flat.length - 1, cur + 1)
    else if (e.key === 'ArrowLeft') next = cur < 0 ? 0 : Math.max(0, cur - 1)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const si = cur < 0 ? -1 : flat[cur].si
      const target = e.key === 'ArrowDown' ? Math.min(layout.length - 1, si + 1) : Math.max(0, si - 1)
      next = flat.findIndex((f) => f.si === target)
    } else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = flat.length - 1
    else if (e.key === 'Escape') next = null
    if (next === undefined) return
    e.preventDefault()
    if (next == null || next < 0) {
      setHover(null)
      setKbd(false)
    } else keyAt(next)
  }
  const kr = kbd && hover ? flat.find((f) => f.r.data.ticker === hover.t.ticker)?.r : undefined

  const steps = [-range, (-range * 2) / 3, -range / 3, 0, range / 3, (range * 2) / 3, range]
  const hs = hover ? data.find((d) => d.sector === hover.t.sector)! : null
  // leaders and laggards of the hovered sector, always including the hovered name
  const sorted = hs ? [...hs.items].sort((a, b) => b.change - a.change) : []
  const peers =
    sorted.length <= 7 ? sorted : sorted.filter((p, k) => k < 3 || k >= sorted.length - 3 || p.ticker === hover?.t.ticker)

  return (
    <div className={cn('flex flex-col', className)}>
      {legend && (
        <div className="flex h-[38px] items-start justify-between gap-4 text-[11.5px]">
          <div className="flex items-center gap-4 whitespace-nowrap text-fg-3">
            <span>
              Cap-weighted{' '}
              <span className="num font-semibold" style={{ color: totals.index >= 0 ? 'var(--green)' : 'var(--red)' }}>
                {sg(totals.index, 2, '%')}
              </span>
            </span>
            <span className="num">
              <span className="font-medium text-green">{totals.up}</span> up ·{' '}
              <span className="font-medium text-red">{totals.down}</span> down
              {totals.flat > 0 && <> · {totals.flat} flat</>}
            </span>
            <span className="flex h-1.5 w-28 overflow-hidden rounded-full">
              <span style={{ flex: totals.up, background: 'var(--green)' }} />
              <span style={{ flex: totals.flat, background: 'var(--fg-4)' }} />
              <span style={{ flex: totals.down, background: 'var(--red)' }} />
            </span>
          </div>
          <div className="flex items-center gap-[2px]">
            {steps.map((s, i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <span className="h-3 w-9 first:rounded-l-[3px] last:rounded-r-[3px]" style={{ background: fill(s), borderRadius: i === 0 ? '3px 0 0 3px' : i === steps.length - 1 ? '0 3px 3px 0' : 0 }} />
                <span className="num text-[10px] text-fg-3">{s === 0 ? '0%' : sg(s, Number.isInteger(s) ? 0 : 1, '%')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        ref={ref}
        data-tm
        role="img"
        aria-label={ariaLabel ?? `Market treemap of ${data.length} sectors sized by market cap and coloured by daily change; cap-weighted ${sg(totals.index, 2, '%')}`}
        tabIndex={0}
        className="relative w-full outline-none"
        style={{ height: mapH, touchAction: 'pan-y' }}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'touch') setHover(null)
        }}
        onPointerDown={(e) => {
          // a tap on the gaps between tiles clears the readout
          if (e.pointerType === 'touch' && !(e.target as Element).closest('[data-tile]')) setHover(null)
        }}
        onKeyDown={onKey}
        onBlur={() => {
          setHover(null)
          setKbd(false)
        }}
      >
        {width > 0 && (
          <svg width={width} height={mapH} className="block">
            {layout.map((s) => {
              const sec = totals.sectors[s.data.sector]
              const dimSector = hover && hover.t.sector !== s.data.sector
              return (
                <g key={s.data.sector}>
                  <rect x={s.x + 1} y={s.y + 1} width={s.w - 2} height={s.h - 2} rx={4} fill="var(--surface-2)" />
                  {s.header > 0 && (
                    <g pointerEvents="none">
                      <text x={s.x + 7} y={s.y + 14} className="text-[10px] font-semibold tracking-[0.06em] uppercase" fill={dimSector ? 'var(--fg-3)' : 'var(--fg-2)'}>
                        {fitLabel(s.data.sector, s.w - 14 - (s.w > 110 ? 52 : 0), 7.1)}
                      </text>
                      {s.w > 110 && (
                        <text
                          x={s.x + s.w - 7}
                          y={s.y + 14}
                          textAnchor="end"
                          className="num text-[10.5px] font-semibold"
                          fill={sec.change >= 0 ? 'var(--green)' : 'var(--red)'}
                        >
                          {sg(sec.change, 2, '%')}
                        </text>
                      )}
                    </g>
                  )}
                  {s.tiles.map((r) => {
                    const t = r.data
                    const tt = clamp(t.change / range, -1, 1)
                    const tc = textOn(tt)
                    const on = hover?.t.ticker === t.ticker
                    const area = r.w * r.h
                    const fs = clamp(Math.sqrt(area) / 4.6, 10, 22)
                    const ps = clamp(fs * 0.62, 10, 13.5)
                    const showT = r.w > t.ticker.length * fs * 0.66 + 6 && r.h > fs + 4
                    const showP = showT && r.h > fs * 2 + 8 && r.w > 6 * ps * 0.62 + 6
                    const showN = showP && r.w > 116 && r.h > fs * 2 + 34 && t.name
                    const cy = r.y + r.h / 2
                    const lines = showN ? 3 : showP ? 2 : 1
                    const top = cy - ((lines - 1) * (fs * 0.62)) / 2
                    return (
                      <g
                        key={t.ticker}
                        data-tile=""
                        onPointerMove={(e) => onMove(e, t)}
                        onPointerDown={(e) => {
                          releaseTouch(e)
                          onMove(e, t)
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          x={r.x + 0.5}
                          y={r.y + 0.5}
                          width={Math.max(0, r.w - 1)}
                          height={Math.max(0, r.h - 1)}
                          rx={2.5}
                          fill={fill(t.change)}
                          opacity={dimSector ? 0.55 : 1}
                          style={{ transition: 'opacity 160ms' }}
                        />
                        {showT && (
                          <g pointerEvents="none" opacity={dimSector ? 0.6 : 1}>
                            <text x={r.x + r.w / 2} y={top + fs * 0.34} textAnchor="middle" className="font-semibold" style={{ fontSize: fs, letterSpacing: '-0.01em' }} fill={tc.main}>
                              {t.ticker}
                            </text>
                            {showP && (
                              <text
                                x={r.x + r.w / 2}
                                y={top + fs * 0.34 + fs * 0.62 + 4}
                                textAnchor="middle"
                                className="num font-medium"
                                style={{ fontSize: ps }}
                                fill={tc.sub}
                              >
                                {sg(t.change, 2, '%')}
                              </text>
                            )}
                            {showN && (
                              <text x={r.x + r.w / 2} y={top + fs * 0.34 + fs * 1.24 + 10} textAnchor="middle" style={{ fontSize: 10.5 }} fill={tc.sub}>
                                {t.name}
                              </text>
                            )}
                          </g>
                        )}
                        {on && (
                          <rect
                            x={r.x + 0.5}
                            y={r.y + 0.5}
                            width={Math.max(0, r.w - 1)}
                            height={Math.max(0, r.h - 1)}
                            rx={2.5}
                            fill="none"
                            stroke="var(--fg)"
                            strokeWidth={2}
                            pointerEvents="none"
                          />
                        )}
                      </g>
                    )
                  })}
                </g>
              )
            })}
            {kr && <rect {...ringRect(kr.x + 0.5, kr.y + 0.5, Math.max(0, kr.w - 1), Math.max(0, kr.h - 1), { rx: 3.5, pad: 1.5 })} />}
          </svg>
        )}

        {hover && hs && (
          <div
            className="pointer-events-none absolute z-30 w-[232px] rounded-xl border border-border-strong bg-surface/95 p-3 shadow-pop backdrop-blur-sm"
            style={{
              left: hover.x,
              top: clamp(hover.y, 0, mapH - 210),
              transform: `translate(${hover.x > width - 260 ? 'calc(-100% - 14px)' : '14px'}, 0)`,
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-semibold text-fg">{hover.t.ticker}</span>
              <span className="num text-[13px] font-semibold" style={{ color: hover.t.change >= 0 ? 'var(--green)' : 'var(--red)' }}>
                {sg(hover.t.change, 2, '%')}
              </span>
            </div>
            <div className="truncate text-[11.5px] text-fg-3">
              {hover.t.name ? `${hover.t.name} · ` : ''}
              {hover.t.sector}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 border-y border-border py-2">
              {[
                ['Mkt cap', `${currency}${compact(hover.t.cap, hover.t.cap >= 1e12 ? 2 : 1, locale)}`],
                ['Weight', `${fixed((hover.t.cap / totals.total) * 100, 2, locale)}%`],
                ['Contrib', `${sg((hover.t.cap / totals.total) * hover.t.change * 100, 1)}bp`],
              ].map(([l, v]) => (
                <div key={l}>
                  <div className="text-[10px] font-medium tracking-[0.04em] text-fg-3 uppercase">{l}</div>
                  <div className="num text-[12px] font-medium text-fg">{v}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-col gap-[3px]">
              {peers.map((p) => {
                const w = Math.min(1, Math.abs(p.change) / range)
                const on = p.ticker === hover.t.ticker
                return (
                  <div key={p.ticker} className={cn('grid grid-cols-[42px_1fr_48px] items-center gap-2 text-[11px]', on ? 'text-fg' : 'text-fg-2')}>
                    <span className={cn('truncate', on && 'font-semibold')}>{p.ticker}</span>
                    <span className="relative h-1.5">
                      <span className="absolute inset-y-0 left-1/2 w-px bg-border-strong" />
                      <span
                        className="absolute inset-y-0 rounded-full"
                        style={{
                          background: p.change >= 0 ? 'var(--green)' : 'var(--red)',
                          left: p.change >= 0 ? '50%' : `${50 - w * 50}%`,
                          width: `${w * 50}%`,
                          opacity: on ? 1 : 0.6,
                        }}
                      />
                    </span>
                    <span className="num text-right">{sg(p.change, 2, '%')}</span>
                  </div>
                )
              })}
              {sorted.length > peers.length && (
                <div className="text-[10.5px] text-fg-4">
                  Top and bottom 3 of {sorted.length} in {hover.t.sector.toLowerCase()}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <ChartDataTable
        caption="Tickers by sector: market cap and daily change"
        columns={[
          { key: 'sector', label: 'Sector' },
          { key: 'ticker', label: 'Ticker', align: 'left' },
          { key: 'name', label: 'Name', align: 'left' },
          { key: 'cap', label: 'Market cap', format: (v) => `${currency}${compact(Number(v), 1, locale)}` },
          { key: 'change', label: 'Change', format: (v) => sg(Number(v), 2, '%') },
        ]}
        rows={marketTreemapToRows(data)}
      />
    </div>
  )
}
