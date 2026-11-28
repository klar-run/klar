import { createElement, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { ArrowRight, Download, MoveHorizontal } from 'lucide-react'
import { ThemeScope } from '@/components/ThemeScope'
import type { Theme } from '@/lib/theme'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { FolioMark } from '@/pages/landing/shared'
import { sourceMeta, type ChartMeta } from './meta'
import { chartPath, kindById, kindPath, useModel } from './atlas'
import { useRender } from './loaders'
import { ALink, CopyText, Tag, useAtlas } from './ui'

/* Dashboards size themselves with container queries on `app` (and Cadence / Recur
   on `cc` / `rc`); the plate answers to all three so cards lay out for its width. */
const plateStyle: CSSProperties = { containerType: 'inline-size', containerName: 'app cc rc' }

/* ------------------------------------------------------------------ */
/*  Mounting: near the viewport, a frame apart, and only ever once.   */
/* ------------------------------------------------------------------ */

/* Charts are heavy to mount. Handing them out one per frame keeps a fast
   scroll through a long page from stacking several into a single long task. */
const queue: (() => void)[] = []
let pumping = false
function pump() {
  queue.shift()?.()
  if (queue.length) requestAnimationFrame(pump)
  else pumping = false
}
function enqueue(job: () => void) {
  queue.push(job)
  if (!pumping) {
    pumping = true
    requestAnimationFrame(pump)
  }
  return () => {
    const i = queue.indexOf(job)
    if (i >= 0) queue.splice(i, 1)
  }
}

/* Charts already shown this session come back without their entrance. */
const seen = new Set<string>()
/* Real heights, once known, so a returning page reserves the exact space. */
const heights = new Map<string, number>()

/** True once the element is near the viewport and its turn in the mount queue has come. */
export function useMountTurn<T extends Element>(ref: RefObject<T | null>, margin = '600px 0px') {
  const [turn, setTurn] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || turn) return
    if (typeof IntersectionObserver === 'undefined') return setTurn(true)
    let cancel: (() => void) | undefined
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect()
          cancel = enqueue(() => setTurn(true))
        }
      },
      { rootMargin: margin },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancel?.()
    }
  }, [ref, turn, margin])
  return turn
}

/**
 * The live chart on its plate. Reserves the chart's height until it mounts, then
 * fades it in; a chart seen before returns at once, without replaying its entrance.
 */
export function Plate({
  chart,
  theme,
  className,
  plateRef,
}: {
  chart: ChartMeta
  theme: Theme
  className?: string
  /** Receives the element that wraps the chart (for export). */
  plateRef?: RefObject<HTMLDivElement | null>
}) {
  const meta = sourceMeta(chart)
  const holder = useRef<HTMLDivElement>(null)
  const turn = useMountTurn(holder)
  const Render = useRender(chart, turn)
  const show = turn && !!Render
  /* Decided once, when the chart first appears in this mount. */
  const [returning] = useState(() => seen.has(chart.id))
  useEffect(() => {
    if (show) seen.add(chart.id)
  }, [show, chart.id])

  /* Wide charts keep their drawing width on small screens and scroll sideways instead. */
  const [box, { width }] = useMeasure<HTMLDivElement>()
  const scroll = !!chart.minW && width > 0 && width < chart.minW
  const key = `${chart.id}@${Math.round(width / 8)}`
  useLayoutEffect(() => {
    const el = holder.current
    if (!show || !el || width === 0) return
    const ro = new ResizeObserver(() => heights.set(key, el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [show, key, width])

  return (
    <div ref={box} className={cn('flex min-w-0 flex-1 flex-col', className)}>
      <div ref={holder} className="flex flex-1 flex-col">
        <ThemeScope
          theme={theme}
          accent={meta.accent}
          className={cn('relative flex flex-1 flex-col rounded-2xl *:flex-1', scroll && 'scroll-thin overflow-x-auto overflow-y-hidden')}
          style={{ ...plateStyle, minHeight: show ? undefined : (heights.get(key) ?? chart.h) }}
        >
          {show ? (
            <div
              ref={plateRef}
              className={cn('flex min-w-0 flex-col *:flex-1', returning ? 'atlas-seen' : 'atlas-reveal')}
              style={scroll ? { minWidth: chart.minW } : undefined}
            >
              {createElement(Render)}
            </div>
          ) : (
            <div aria-hidden className="hatch rounded-2xl border border-border bg-surface" />
          )}
        </ThemeScope>
      </div>
      {scroll && (
        <span className="mt-2 inline-flex items-center gap-1 px-1 text-[12px] text-(--a-3)">
          <MoveHorizontal size={13} /> Scroll sideways to see all of it
        </span>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  The card                                                          */
/* ------------------------------------------------------------------ */

export type Span = 1 | 2 | 3 | 4 | 5 | 6

export function Specimen({
  chart,
  span,
  context,
}: {
  chart: ChartMeta
  /** Grid columns to take, already resolved for the current width. */
  span: Span
  /** What the page already says, so the card need not repeat it. */
  context?: 'set' | 'kind'
}) {
  const { mode } = useAtlas()
  const model = useModel()
  const meta = sourceMeta(chart)
  const set = model.setOf(chart)
  const theme: Theme = mode === 'native' ? meta.theme : mode
  const kind = kindById.get(chart.kind)!
  const plate = useRef<HTMLDivElement>(null)
  const no = model.no.get(chart.id) ?? 0
  const to = chartPath(chart.id)

  return (
    <article data-spec={chart.id} className="group/spec flex min-w-0 flex-col" style={{ gridColumn: `span ${span}` }} aria-label={chart.name}>
      <Plate chart={chart} theme={theme} plateRef={plate} />

      <div className="mt-4 px-1">
        <div className="flex items-center gap-2.5 text-[12.5px] text-(--a-3)">
          {context !== 'set' && (
            <>
              <ALink to={set.path} className="inline-flex items-center gap-1.5 font-medium text-(--a-2) transition-colors hover:text-(--a-fg)">
                {set.group === 'essentials' ? <FolioMark size={14} /> : <span className="size-2 rounded-full" style={{ background: set.accent }} />}
                {set.label}
              </ALink>
              {(context !== 'kind' || chart.source === 'kit') && <span className="h-3 w-px bg-(--a-line-2)" />}
            </>
          )}
          {context !== 'kind' && (
            <ALink to={kindPath(kind.id)} className="transition-colors hover:text-(--a-fg)">
              {kind.label}
            </ALink>
          )}
          {context === 'kind' && chart.source === 'kit' && <span>Kit primitive</span>}
          <span className="ml-auto font-mono text-[11.5px] tracking-tight">No. {String(no).padStart(2, '0')}</span>
        </div>
        <h3 className="mt-2 font-display text-[22px] leading-tight font-semibold tracking-[-0.03em] text-(--a-fg)">
          <ALink to={to} className="decoration-(--a-4) decoration-1 underline-offset-4 hover:underline">
            {chart.name}
          </ALink>
        </h3>
        <p className="mt-1.5 max-w-[560px] text-[14.5px] leading-[1.55] text-pretty text-(--a-2)">{chart.description}</p>
        {chart.tags && chart.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {chart.tags.slice(0, 3).map((t) => (
              <Tag key={t} tag={t} />
            ))}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between gap-x-3 border-t border-(--a-line) pt-3">
          <CopyText text={chart.file} label="Copy file path" />
          <span className="flex shrink-0 items-center gap-1">
            <DownloadMenu target={plate} name={chart.id} />
            <ALink to={to} className="group/d inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[13px] font-medium text-(--a-2) transition-colors hover:text-(--a-fg)">
              Details
              <ArrowRight size={14} className="transition-transform duration-200 group-hover/d:translate-x-0.5" />
            </ALink>
          </span>
        </div>
      </div>
    </article>
  )
}

/** PNG / SVG of the live chart. Quiet until the card is hovered or focused. */
function DownloadMenu({ target, name }: { target: RefObject<HTMLDivElement | null>; name: string }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  const run = async (kind: 'png' | 'svg') => {
    setOpen(false)
    const el = target.current
    if (!el) return
    /* The exporter is only fetched by people who download something. */
    const x = await import('@/components/charts/export')
    if (kind === 'svg') x.exportChartSvg(el, name)
    else await x.exportChartPng(el, name)
  }
  return (
    <span ref={wrap} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Download chart"
        title="Download as PNG or SVG"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'grid size-7 place-items-center rounded-md text-(--a-3) transition-[opacity,color,background-color] hover:bg-(--a-hover) hover:text-(--a-fg) focus-visible:opacity-100 [@media(hover:none)]:opacity-100',
          open ? 'bg-(--a-hover) text-(--a-fg) opacity-100' : 'opacity-0 group-focus-within/spec:opacity-100 group-hover/spec:opacity-100',
        )}
      >
        <Download size={14} />
      </button>
      {open && (
        <span role="menu" className="absolute right-0 bottom-9 z-20 flex min-w-[148px] flex-col rounded-xl bg-(--a-pop) p-1 shadow-[0_12px_32px_-8px_rgba(0,0,0,.35)] ring-1 ring-(--a-line-2)">
          {(['png', 'svg'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="menuitem"
              onClick={() => run(k)}
              className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[13px] text-(--a-2) hover:bg-(--a-hover) hover:text-(--a-fg)"
            >
              {k === 'png' ? 'PNG image' : 'SVG vector'}
              <span className="font-mono text-[10.5px] text-(--a-3)">.{k}</span>
            </button>
          ))}
        </span>
      )}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/*  The grid                                                          */
/* ------------------------------------------------------------------ */

const GAP = 24
const grow = (s: number, cols: number): number => (cols === 6 ? (s < 3 ? 3 : s < 4 ? 4 : 6) : cols)

/**
 * Lay cards out in rows. On a wide grid a card takes its own span in sixths; on a
 * medium one, a half or the full row; on a phone, the row. A chart that would be
 * narrower than it reads well at takes more columns, and when a card does not fit
 * what is left of a row the one before it widens, so no view ever leaves a hole.
 */
export function pack(charts: ChartMeta[], width: number): { cols: number; items: { chart: ChartMeta; span: Span }[] } {
  const cols = width === 0 || width >= 1040 ? 6 : width >= 700 ? 2 : 1
  const colW = width === 0 ? Infinity : (width - GAP * (cols - 1)) / cols
  const widthOf = (s: number) => colW * s + GAP * (s - 1)
  const items: { chart: ChartMeta; span: Span }[] = []
  let used = 0
  const closeRow = () => {
    const last = items[items.length - 1]
    if (last && used > 0 && used < cols) last.span = Math.min(cols, last.span + (cols - used)) as Span
    used = 0
  }
  for (const chart of charts) {
    let s: number = cols === 6 ? chart.span : cols === 2 ? (chart.span >= 4 ? 2 : 1) : 1
    while (s < cols && chart.minW && widthOf(s) < chart.minW) s = grow(s, cols)
    if (used + s > cols) closeRow()
    items.push({ chart, span: s as Span })
    used += s
    if (used === cols) used = 0
  }
  closeRow()
  return { cols, items }
}

export function SpecimenGrid({ charts, context }: { charts: ChartMeta[]; context?: 'set' | 'kind' }) {
  const [ref, { width }] = useMeasure<HTMLDivElement>()
  const { cols, items } = pack(charts, width)
  return (
    <div ref={ref} className="grid gap-x-6 gap-y-14" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {items.map(({ chart, span }) => (
        <Specimen key={chart.id} chart={chart} span={span} context={context} />
      ))}
    </div>
  )
}
