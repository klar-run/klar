import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportMirror, FOCUS_RING, SCI_COLORS, SciTip, sciFormat, stepKey } from './parts'
import { niceDomain, rampCss, rampGradient, scaleLinear, tickStep, ticks as niceTicks } from './util'

export interface ParallelAxis {
  key: string
  label: string
  unit?: string
  domain?: [number, number]
  format?: (v: number) => string
  /** Put high values at the bottom. */
  invert?: boolean
}

export interface ParallelClass {
  id: string
  label: string
  color?: string
}

export type ParallelRow = Record<string, number | string>

export interface ParallelCoordinatesProps {
  axes: ParallelAxis[]
  rows: ParallelRow[]
  /** Categorical colouring: row field holding the class id. */
  classKey?: string
  classes?: ParallelClass[]
  /** Continuous colouring by this axis key (overrides classes). */
  colorBy?: string
  /** Row field used as the name in the hover readout. */
  labelKey?: string
  height?: number
  /** Initial brushes, axis key → [lo, hi]. */
  initialBrushes?: Record<string, [number, number]>
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description of rows and variables. */
  ariaLabel?: string
  className?: string
}

/** Flat rows for CSV export: the label and class fields (if any) then one column per axis. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function parallelCoordinatesToRows(axes: ParallelAxis[], rows: ParallelRow[], { labelKey, classKey }: { labelKey?: string; classKey?: string } = {}) {
  return rows.map((r, i) => {
    const out: Record<string, string | number> = { row: labelKey ? String(r[labelKey]) : i + 1 }
    if (classKey) out[classKey] = String(r[classKey])
    for (const a of axes) out[a.key] = Number(r[a.key])
    return out
  })
}

const TOP = 46
const BOTTOM = 40
const PAD_L = 40
const PAD_R = 40

/**
 * Parallel coordinates: one vertical axis per variable with its own nice scale and one polyline
 * per row. Drag on any axis to brush a range (brushes combine with AND); hover highlights a line
 * and reads out its values. Colour by class or by a continuous variable.
 *
 * Touch: drag along an axis to brush (the axis captures the pointer, so the page doesn't
 * scroll); tap a line to read it; elsewhere vertical swipes scroll the page. Keyboard: focus
 * the chart and use ↑/↓ to step through the (matching) rows, Esc to clear.
 * Scale: comfortable to ~2,000 rows × 10 axes (one SVG path per row).
 */
export function ParallelCoordinates({
  axes,
  rows,
  classKey,
  classes = [],
  colorBy,
  labelKey,
  height = 420,
  initialBrushes = {},
  locale,
  ariaLabel,
  className,
}: ParallelCoordinatesProps) {
  const nf = sciFormat(locale)
  const footRef = useRef<HTMLDivElement>(null)
  const [keyed, setKeyed] = useState(false)
  const [ref, { width: W }] = useMeasure()
  const { theme } = useTheme()
  const [brushes, setBrushes] = useState<Record<string, [number, number]>>(initialBrushes)
  const [hover, setHover] = useState<number | null>(null)
  const [mouse, setMouse] = useState({ x: 0, y: 0 })
  const drag = useRef<{ key: string; start: number; moved: boolean } | null>(null)
  const [dragging, setDragging] = useState(false)

  const doms = useMemo(
    () =>
      axes.map((a) => {
        if (a.domain) return a.domain
        const vs = rows.map((r) => Number(r[a.key]))
        return niceDomain(Math.min(...vs), Math.max(...vs), 5)
      }),
    [axes, rows],
  )

  const x0 = PAD_L
  const x1 = Math.max(x0 + 100, W - PAD_R)
  const y0 = TOP
  const y1 = height - BOTTOM
  const ax = (i: number) => x0 + ((x1 - x0) * i) / Math.max(1, axes.length - 1)
  const scales = useMemo(() => axes.map((a, i) => scaleLinear(doms[i], a.invert ? [y0, y1] : [y1, y0])), [axes, doms, y0, y1])

  const colorOf = useMemo(() => {
    const clsColor = new Map(classes.map((c, i) => [c.id, c.color ?? SCI_COLORS[i % SCI_COLORS.length]]))
    if (colorBy) {
      const vs = rows.map((r) => Number(r[colorBy]))
      const lo = Math.min(...vs)
      const hi = Math.max(...vs)
      return (r: ParallelRow) => rampCss(theme, 0.22 + 0.78 * ((Number(r[colorBy]) - lo) / (hi - lo || 1)))
    }
    return (r: ParallelRow) => (classKey ? clsColor.get(String(r[classKey])) ?? 'var(--fg-3)' : 'var(--accent)')
  }, [classes, colorBy, classKey, rows, theme])

  const match = useMemo(
    () =>
      rows.map((r) =>
        Object.entries(brushes).every(([k, [lo, hi]]) => {
          const v = Number(r[k])
          return v >= lo && v <= hi
        }),
      ),
    [rows, brushes],
  )
  const nMatch = match.filter(Boolean).length
  const anyBrush = Object.keys(brushes).length > 0

  const paths = useMemo(() => {
    if (!W) return []
    const xs = axes.map((_, i) => x0 + ((x1 - x0) * i) / Math.max(1, axes.length - 1))
    return rows.map((r) => axes.map((a, i) => `${i ? 'L' : 'M'}${xs[i].toFixed(1)},${scales[i](Number(r[a.key])).toFixed(1)}`).join(''))
  }, [rows, W, axes, scales, x0, x1])

  const axisAt = (x: number) => {
    let best = -1
    let bd = 16
    axes.forEach((_, i) => {
      const d = Math.abs(ax(i) - x)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return best
  }

  const svgRef = useRef<SVGSVGElement>(null)
  const local = (e: PointerEvent<Element>) => {
    const r = (svgRef.current ?? e.currentTarget).getBoundingClientRect()
    return { x: e.clientX - r.left, y: Math.max(y0, Math.min(y1, e.clientY - r.top)) }
  }

  const onDown = (e: PointerEvent<Element>) => {
    const p = local(e)
    const i = axisAt(p.x)
    setKeyed(false)
    if (i < 0) {
      // tap / click away from the axes: read the nearest line
      if (e.pointerType !== 'mouse') onMove(e)
      return
    }
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { key: axes[i].key, start: p.y, moved: false }
    setDragging(true)
    setHover(null)
  }
  const onMove = (e: PointerEvent<Element>) => {
    const p = local(e)
    if (drag.current) {
      const d = drag.current
      if (Math.abs(p.y - d.start) < 3 && !d.moved) return
      d.moved = true
      const i = axes.findIndex((a) => a.key === d.key)
      const a = scales[i].invert(d.start)
      const b = scales[i].invert(p.y)
      setBrushes((s) => ({ ...s, [d.key]: [Math.min(a, b), Math.max(a, b)] }))
      return
    }
    // nearest line under the cursor
    setMouse(p)
    if (p.x < x0 || p.x > x1) return setHover(null)
    const seg = Math.min(axes.length - 2, Math.floor(((p.x - x0) / (x1 - x0)) * (axes.length - 1)))
    const f = (p.x - ax(seg)) / (ax(seg + 1) - ax(seg))
    let best = -1
    let bd = 7
    rows.forEach((r, k) => {
      if (anyBrush && !match[k]) return
      const ya = scales[seg](Number(r[axes[seg].key]))
      const yb = scales[seg + 1](Number(r[axes[seg + 1].key]))
      const d = Math.abs(ya + (yb - ya) * f - p.y)
      if (d < bd) {
        bd = d
        best = k
      }
    })
    setHover(best >= 0 ? best : null)
  }
  const onUp = (e: PointerEvent<Element>) => {
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (d && !d.moved)
      setBrushes((s) => {
        const n = { ...s }
        delete n[d.key]
        return n
      })
  }

  /* tick labels use the tick step's precision; readouts get one more decimal */
  const fmtAxis = (a: ParallelAxis, i: number, extra = 0) =>
    a.format ?? ((v: number) => nf.tick(v, tickStep(doms[i][0], doms[i][1], 5) / 10 ** extra))
  const hr = hover != null ? rows[hover] : null
  const counts = classes.map((c) => ({
    ...c,
    total: rows.filter((r) => classKey && String(r[classKey]) === c.id).length,
    sel: rows.filter((r, k) => classKey && String(r[classKey]) === c.id && match[k]).length,
  }))

  const label = ariaLabel ?? `Parallel coordinates of ${rows.length} rows across ${axes.length} variables`
  const live = rows.map((_, k) => k).filter((k) => !anyBrush || match[k])
  /* keyboard readout sits beside the line at the middle axis */
  const midAxis = Math.floor((axes.length - 1) / 2)
  const tipAt = keyed && hr ? { x: ax(midAxis) + 6, y: Math.min(scales[midAxis](Number(hr[axes[midAxis].key])) + 10, y1 - 190) } : { x: mouse.x + 6, y: Math.min(mouse.y + 10, y1 - 190) }

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        const cur = hover != null ? live.indexOf(hover) : null
        const n = stepKey(e, live.length, cur === -1 ? null : cur, { next: ['ArrowDown', 'ArrowRight'], prev: ['ArrowUp', 'ArrowLeft'] })
        if (n === undefined) return
        e.preventDefault()
        setKeyed(true)
        setHover(n == null ? null : live[n])
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <svg
          ref={svgRef}
          width={W}
          height={height}
          className="block overflow-visible select-none"
          onPointerDown={onDown}
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse' && !drag.current && !(e.buttons > 0)) return
            setKeyed(false)
            onMove(e)
          }}
          onPointerUp={onUp}
          onPointerCancel={() => {
            drag.current = null
            setDragging(false)
          }}
          onPointerLeave={(e) => e.pointerType === 'mouse' && !drag.current && setHover(null)}
          style={{ cursor: dragging ? 'ns-resize' : undefined, touchAction: 'pan-y' }}
        >
          {/* lines: unmatched under matched */}
          <g fill="none" strokeLinejoin="round">
            {anyBrush &&
              rows.map((_, k) => (match[k] ? null : <path key={k} d={paths[k]} stroke="var(--fg-4)" strokeOpacity={0.22} strokeWidth={1} />))}
            {rows.map((r, k) =>
              anyBrush && !match[k] ? null : (
                <path
                  key={k}
                  d={paths[k]}
                  stroke={colorOf(r)}
                  strokeOpacity={hover != null ? (hover === k ? 0 : 0.16) : anyBrush ? 0.75 : 0.5}
                  strokeWidth={anyBrush ? 1.35 : 1.1}
                  style={{ transition: 'stroke-opacity 140ms' }}
                />
              ),
            )}
            {hr && (
              <>
                <path d={paths[hover!]} stroke="var(--surface)" strokeWidth={5} strokeOpacity={0.9} />
                <path d={paths[hover!]} stroke={colorOf(hr)} strokeWidth={2.5} />
              </>
            )}
          </g>

          {/* axes */}
          {axes.map((a, i) => {
            const x = ax(i)
            const tk = niceTicks(doms[i][0], doms[i][1], 5)
            const f = fmtAxis(a, i)
            const b = brushes[a.key]
            const anchor = i === 0 ? 'start' : i === axes.length - 1 ? 'end' : 'middle'
            return (
              <g key={a.key}>
                <rect x={x - 14} y={y0 - 4} width={28} height={y1 - y0 + 8} fill="transparent" style={{ cursor: 'ns-resize', touchAction: 'none' }} />
                <line x1={x} x2={x} y1={y0} y2={y1} stroke="var(--fg-3)" strokeWidth={1} />
                {tk.map((t) => (
                  <g key={t} transform={`translate(${x},${scales[i](t)})`} pointerEvents="none">
                    <line x1={-3} x2={3} stroke="var(--fg-3)" />
                    <text
                      x={-6}
                      y={3.6}
                      textAnchor="end"
                      className="num fill-fg-3 text-[10.5px]"
                      style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
                    >
                      {f(t)}
                    </text>
                  </g>
                ))}
                <text x={x + (anchor === 'start' ? -6 : anchor === 'end' ? 6 : 0)} y={y0 - 26} textAnchor={anchor} className="fill-fg text-[12px] font-semibold" pointerEvents="none">
                  {a.label}
                </text>
                <text x={x + (anchor === 'start' ? -6 : anchor === 'end' ? 6 : 0)} y={y0 - 12} textAnchor={anchor} className="fill-fg-3 text-[10.5px]" pointerEvents="none">
                  {a.unit ?? ''}
                  {a.invert ? ' ↓' : ''}
                </text>
                {b && (
                  <g pointerEvents="none">
                    <rect
                      x={x - 7}
                      y={Math.min(scales[i](b[0]), scales[i](b[1]))}
                      width={14}
                      height={Math.max(2, Math.abs(scales[i](b[1]) - scales[i](b[0])))}
                      rx={3}
                      fill="color-mix(in oklab, var(--accent) 22%, transparent)"
                      stroke="var(--accent)"
                      strokeWidth={1.25}
                    />
                    <text x={x + 10} y={Math.min(scales[i](b[0]), scales[i](b[1])) + 4} className="num fill-accent text-[10px] font-semibold" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}>
                      {fmtAxis(a, i, 1)(a.invert ? b[0] : b[1])}
                    </text>
                    <text x={x + 10} y={Math.max(scales[i](b[0]), scales[i](b[1])) + 4} className="num fill-accent text-[10px] font-semibold" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}>
                      {fmtAxis(a, i, 1)(a.invert ? b[1] : b[0])}
                    </text>
                  </g>
                )}
              </g>
            )
          })}

          {/* hovered values on each axis */}
          {hr &&
            axes.map((a, i) => {
              const v = Number(hr[a.key])
              const t = fmtAxis(a, i, 1)(v)
              const w = t.length * 6 + 10
              const x = ax(i)
              const flip = i === axes.length - 1
              return (
                <g key={a.key} transform={`translate(${x},${scales[i](v)})`} pointerEvents="none">
                  <circle r={3.5} fill="var(--surface)" stroke={colorOf(hr)} strokeWidth={2} />
                  <rect x={flip ? -w - 7 : 7} y={-9} width={w} height={18} rx={5} fill="var(--invert)" />
                  <text x={flip ? -7 - w / 2 : 7 + w / 2} y={3.6} textAnchor="middle" className="num fill-invert-fg text-[10.5px] font-semibold">
                    {t}
                  </text>
                </g>
              )
            })}
        </svg>
      )}

      {/* Touch targets over each axis: touch-action none (honoured on HTML, not on SVG shapes)
          so a drag along an axis brushes instead of scrolling the page. */}
      {W > 0 &&
        axes.map((a, i) => (
          <div
            key={a.key}
            aria-hidden
            className="absolute select-none"
            style={{ left: ax(i) - 14, top: y0 - 4, width: 28, height: y1 - y0 + 8, touchAction: 'none', cursor: 'ns-resize' }}
            onPointerDown={onDown}
            onPointerMove={(e) => {
              setKeyed(false)
              onMove(e)
            }}
            onPointerUp={onUp}
            onPointerCancel={() => {
              drag.current = null
              setDragging(false)
            }}
            onPointerLeave={(e) => e.pointerType === 'mouse' && !drag.current && setHover(null)}
          />
        ))}

      {/* footer: status + legend */}
      {W > 0 && (
        <div ref={footRef} className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px]">
          <div className="flex items-center gap-2 text-fg-3">
            {anyBrush ? (
              <>
                <span className="num font-semibold text-fg">{nMatch}</span> of <span className="num">{rows.length}</span> match
                <button
                  type="button"
                  onClick={() => setBrushes({})}
                  className="ml-1 inline-flex h-6 items-center gap-1 rounded-md border border-border bg-surface px-2 font-medium text-fg-2 shadow-btn transition-colors hover:text-fg"
                >
                  <X size={11} /> Clear {Object.keys(brushes).length > 1 ? `${Object.keys(brushes).length} brushes` : 'brush'}
                </button>
              </>
            ) : (
              <span>Drag along any axis to filter · click an axis to clear it</span>
            )}
          </div>
          {colorBy ? (
            <div className="flex items-center gap-2 text-fg-3">
              <span>{axes.find((a) => a.key === colorBy)?.label ?? colorBy}</span>
              <span className="num">low</span>
              <span className="h-2 w-24 rounded-[3px]" style={{ background: rampGradient(theme).replace('0.0%', '0%') }} />
              <span className="num">high</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-fg-2">
              {counts.map((c, i) => (
                <span key={c.id} className="inline-flex items-center gap-1.5">
                  <span className="h-[3px] w-3.5 rounded-full" style={{ background: c.color ?? SCI_COLORS[i % SCI_COLORS.length] }} />
                  {c.label}
                  <span className="num text-fg-3">{anyBrush ? `${c.sel}/${c.total}` : c.total}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {W > 0 && <ExportMirror target={footRef} />}

      {W > 0 && hr && (
        <SciTip
          x={tipAt.x}
          y={tipAt.y}
          anchor="top"
          W={W}
          width={196}
          title={labelKey ? String(hr[labelKey]) : `Row ${hover! + 1}`}
          subtitle={classKey ? classes.find((c) => c.id === String(hr[classKey]))?.label : undefined}
          rows={axes.map((a, i) => ({ label: a.label, value: fmtAxis(a, i, 1)(Number(hr[a.key])), sub: a.unit && a.unit.length < 6 ? a.unit : undefined }))}
        />
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'row', label: labelKey ?? 'Row' },
          ...(classKey ? [{ key: classKey, label: 'Class', format: (v: unknown) => classes.find((c) => c.id === v)?.label ?? String(v) }] : []),
          ...axes.map((a, i) => ({ key: a.key, label: a.unit ? `${a.label} (${a.unit})` : a.label, format: (v: unknown) => fmtAxis(a, i, 1)(v as number) })),
        ]}
        rows={parallelCoordinatesToRows(axes, rows, { labelKey, classKey })}
      />
    </figure>
  )
}
