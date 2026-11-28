import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowDownRight, ArrowUp, ArrowUpRight, ChevronsUpDown } from 'lucide-react'
import { Badge, type Tone } from '@/components/ui'
import { cn } from '@/lib/cn'
import { formatter, type Formatter } from './core'
import { clamp, ink, minus, monotonePath, signedPct, tint } from './util-b'

interface ColumnBase<R> {
  /** Unique id; also the key in exported rows. */
  key: string
  header: string
  align?: 'left' | 'right' | 'center'
  /** Fixed width in px. Otherwise the column shares the free space. */
  width?: number
  /** Defaults to true for every type. */
  sortable?: boolean
  /**
   * Totals row: `'sum'` or `'avg'` of the column, any other string as plain text
   * (e.g. "Total"), or a function of all rows.
   */
  total?: 'sum' | 'avg' | (string & {}) | ((rows: R[]) => ReactNode)
  /** Tooltip on the header (what the measure means). */
  hint?: string
}

/** Column config: `type` picks the cell renderer and decides which other fields apply. */
export type DataTableColumnDef<R> =
  | (ColumnBase<R> & { type: 'text'; value: (row: R) => string; /** Second line under the text. */ sub?: (row: R) => string | undefined; /** Avatar, icon or dot before the text. */ lead?: (row: R) => ReactNode })
  | (ColumnBase<R> & { type: 'number'; value: (row: R) => number; format?: (v: number) => string })
  | (ColumnBase<R> & { type: 'delta'; /** Ratio: 0.12 = +12%. */ value: (row: R) => number; format?: (v: number) => string; /** A fall is good. */ invert?: boolean })
  | (ColumnBase<R> & { type: 'bar'; value: (row: R) => number; format?: (v: number) => string; /** Full-bar value; defaults to the column maximum. */ max?: number; color?: string })
  | (ColumnBase<R> & { type: 'sparkline'; value: (row: R) => number[]; color?: string; /** What sorting uses: the last point (default), the change first → last, or the mean. */ sortBy?: 'last' | 'change' | 'mean' })
  | (ColumnBase<R> & { type: 'heat'; value: (row: R) => number; format?: (v: number) => string; /** Colour scale ends; defaults to the column's range. A range that crosses zero diverges. */ domain?: [number, number]; color?: string; negativeColor?: string })
  | (ColumnBase<R> & { type: 'badge'; value: (row: R) => string; tones?: Record<string, Tone> })
  | (ColumnBase<R> & { type: 'progress'; /** Ratio of the goal: 1 = met. */ value: (row: R) => number; format?: (v: number) => string; color?: string })

export interface DataTableSort {
  key: string
  dir: 'asc' | 'desc'
}

export interface DataTableProps<R> {
  rows: R[]
  columns: DataTableColumnDef<R>[]
  rowKey: (row: R, index: number) => string
  defaultSort?: DataTableSort
  /** Controlled sort; pair with `onSortChange`. */
  sort?: DataTableSort | null
  onSortChange?: (sort: DataTableSort | null) => void
  /** Totals row pinned under the body; each column opts in with `total`. */
  totals?: boolean
  stickyHeader?: boolean
  /** Scroll the body inside this height (px). Needed for the sticky header and for windowing. */
  maxHeight?: number
  density?: 'comfortable' | 'compact'
  onRowClick?: (row: R) => void
  /** Accessible name; rendered as the table caption for screen readers. */
  ariaLabel?: string
  locale?: string
  currency?: string
  emptyLabel?: string
  className?: string
}

const sortValue = <R,>(c: DataTableColumnDef<R>, r: R): number | string => {
  if (c.type === 'sparkline') {
    const s = c.value(r)
    if (!s.length) return 0
    return c.sortBy === 'change' ? s[s.length - 1] - s[0] : c.sortBy === 'mean' ? s.reduce((a, b) => a + b, 0) / s.length : s[s.length - 1]
  }
  return c.value(r)
}

/** Plain rows for CSV export: one object per row keyed by column `key` (sparklines as a `;`-joined series). */
export function dataTableToRows<R>(rows: R[], columns: DataTableColumnDef<R>[]) {
  return rows.map((r) => {
    const out: Record<string, unknown> = {}
    for (const c of columns) out[c.key] = c.type === 'sparkline' ? c.value(r).join(';') : c.value(r)
    return out
  })
}

/**
 * Data table with inline charts. Each column has a `type` that picks its cell:
 * `text` (with an optional second line), `number`, `delta` (good/bad aware),
 * `bar` (in-cell bar on a shared scale), `sparkline`, `heat` (cell tinted by
 * value), `badge` and `progress`. Headers sort on click or Enter / Space and
 * announce the order; the header can stick, rows highlight on hover and focus,
 * and a totals row sums or averages the columns that opt in.
 * Data: `rows: R[]` plus `columns: DataTableColumnDef<R>[]`.
 *
 * Scale: with `maxHeight` set, tables of more than 100 rows are windowed (only
 * the visible rows are in the DOM), which stays smooth to ~50,000 rows. Without
 * `maxHeight` every row is rendered, so keep it under ~1,000.
 */
export function DataTable<R>({
  rows,
  columns,
  rowKey,
  defaultSort,
  sort: sortProp,
  onSortChange,
  totals = false,
  stickyHeader = true,
  maxHeight,
  density = 'comfortable',
  onRowClick,
  ariaLabel = 'Data table',
  locale,
  currency,
  emptyLabel = 'No rows',
  className,
}: DataTableProps<R>) {
  const f = formatter(locale, currency)
  const [inner, setInner] = useState<DataTableSort | null>(defaultSort ?? null)
  const sort = sortProp !== undefined ? sortProp : inner
  const [scrollTop, setScrollTop] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const liveId = useId()
  const rowH = density === 'compact' ? 36 : 46

  const setSort = (s: DataTableSort | null) => {
    if (sortProp === undefined) setInner(s)
    onSortChange?.(s)
  }
  const cycle = (c: DataTableColumnDef<R>) => {
    const first = c.type === 'text' || c.type === 'badge' ? 'asc' : 'desc'
    if (sort?.key !== c.key) return setSort({ key: c.key, dir: first })
    if (sort.dir === first) return setSort({ key: c.key, dir: first === 'asc' ? 'desc' : 'asc' })
    setSort(null)
  }

  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key)
    if (!sort || !col) return rows
    const cmp = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })
    const k = sort.dir === 'asc' ? 1 : -1
    return rows
      .map((r, i) => ({ r, i, v: sortValue(col, r) }))
      .sort((a, b) => (typeof a.v === 'string' || typeof b.v === 'string' ? cmp.compare(String(a.v), String(b.v)) : a.v - b.v) * k || a.i - b.i)
      .map((x) => x.r)
  }, [rows, columns, sort, locale])

  /* Per-column statistics for bar scales, heat ramps and totals. */
  const stats = useMemo(
    () =>
      columns.map((c) => {
        if (c.type === 'text' || c.type === 'badge' || c.type === 'sparkline') return { min: 0, max: 0, sum: 0 }
        let min = Infinity
        let max = -Infinity
        let sum = 0
        for (const r of rows) {
          const v = c.value(r)
          if (!Number.isFinite(v)) continue
          if (v < min) min = v
          if (v > max) max = v
          sum += v
        }
        return { min: min === Infinity ? 0 : min, max: max === -Infinity ? 0 : max, sum }
      }),
    [rows, columns],
  )

  /* Windowing */
  const windowed = maxHeight != null && sorted.length > 100
  const over = 8
  const start = windowed ? Math.max(0, Math.floor(scrollTop / rowH) - over) : 0
  const end = windowed ? Math.min(sorted.length, Math.ceil((scrollTop + maxHeight!) / rowH) + over) : sorted.length
  const visible = windowed ? sorted.slice(start, end) : sorted

  const alignOf = (c: DataTableColumnDef<R>) => c.align ?? (c.type === 'number' || c.type === 'delta' || c.type === 'heat' ? 'right' : 'left')
  const alignCls = (c: DataTableColumnDef<R>) => (alignOf(c) === 'right' ? 'text-right' : alignOf(c) === 'center' ? 'text-center' : 'text-left')
  const num = (c: { format?: (v: number) => string }, v: number) => (c.format ? c.format(v) : minus(Math.abs(v) >= 10000 ? f.compact(v) : f.number(v, Number.isInteger(v) ? 0 : 1)))

  const cell = (c: DataTableColumnDef<R>, r: R, ci: number): ReactNode => {
    switch (c.type) {
      case 'text': {
        const sub = c.sub?.(r)
        return (
          <span className="flex min-w-0 items-center gap-2.5">
            {c.lead?.(r)}
            <span className="min-w-0">
              <span className="block truncate font-medium text-fg">{c.value(r)}</span>
              {sub && density !== 'compact' && <span className="block truncate text-[11.5px] leading-4 text-fg-3">{sub}</span>}
            </span>
          </span>
        )
      }
      case 'number':
        return <span className="num text-fg">{num(c, c.value(r))}</span>
      case 'delta':
        return <DeltaText v={c.value(r)} invert={c.invert} f={f} format={c.format} />
      case 'bar': {
        const v = c.value(r)
        const max = c.max ?? Math.max(stats[ci].max, 1e-9)
        return (
          <span className="flex items-center gap-3">
            <span className="num w-[58px] shrink-0 text-right font-medium text-fg">{num(c, v)}</span>
            <span className="relative h-[6px] min-w-[48px] flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
              <span className="anim-grow-x absolute inset-y-0 left-0 rounded-full" style={{ width: `${clamp(v / max, 0, 1) * 100}%`, background: c.color ?? 'var(--accent)' }} />
            </span>
          </span>
        )
      }
      case 'sparkline':
        return <CellSpark series={c.value(r)} color={c.color} f={f} />
      case 'heat': {
        const v = c.value(r)
        return (
          <span className="num inline-flex h-7 w-full min-w-[52px] items-center justify-end rounded-md px-2 font-medium text-fg" style={{ background: heat(c, v, stats[ci]) }}>
            {num(c, v)}
          </span>
        )
      }
      case 'badge': {
        const v = c.value(r)
        return (
          <Badge tone={c.tones?.[v] ?? 'neutral'} dot size="xs">
            {v}
          </Badge>
        )
      }
      case 'progress': {
        const v = c.value(r)
        const col = v >= 1 ? 'var(--green)' : (c.color ?? 'var(--accent)')
        return (
          <span className="flex items-center gap-2.5">
            <span className="relative h-[6px] min-w-[56px] flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
              <span className="anim-grow-x absolute inset-y-0 left-0 rounded-full" style={{ width: `${clamp(v, 0, 1) * 100}%`, background: col }} />
            </span>
            <span className={cn('num w-[38px] shrink-0 text-right text-[12.5px]', v >= 1 ? 'font-semibold' : 'font-medium text-fg-2')} style={v >= 1 ? { color: ink('var(--green)') } : undefined}>
              {c.format ? c.format(v) : f.percent(v)}
            </span>
          </span>
        )
      }
    }
  }

  const totalCell = (c: DataTableColumnDef<R>, ci: number): ReactNode => {
    const t = c.total
    if (t == null) return null
    if (typeof t === 'function') return t(rows)
    if (t !== 'sum' && t !== 'avg') return <span className="text-fg">{t}</span>
    if (c.type === 'sparkline') {
      const len = Math.max(0, ...rows.map((r) => c.value(r).length))
      const agg = Array.from({ length: len }, (_, i) => rows.reduce((s, r) => s + (c.value(r)[i] ?? 0), 0) / (t === 'avg' ? rows.length || 1 : 1))
      return <CellSpark series={agg} color={c.color} f={f} />
    }
    if (c.type === 'text' || c.type === 'badge') return null
    const v = t === 'sum' ? stats[ci].sum : stats[ci].sum / (rows.length || 1)
    if (c.type === 'delta') return <DeltaText v={v} invert={c.invert} f={f} format={c.format} />
    if (c.type === 'progress')
      return (
        <span className="flex items-center gap-2.5">
          <span className="min-w-[56px] flex-1" />
          <span className="num w-[38px] shrink-0 text-right text-[12.5px] text-fg">{c.format ? c.format(v) : f.percent(v)}</span>
        </span>
      )
    if (c.type === 'bar') return <span className="num inline-block w-[58px] text-right text-fg">{num(c, v)}</span>
    return <span className={cn('num text-fg', c.type === 'heat' && 'pr-2')}>{num(c, v)}</span>
  }

  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, r: R) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onRowClick?.(r)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const sib = (e.key === 'ArrowDown' ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling) as HTMLElement | null
      if (sib?.tabIndex === 0) {
        e.preventDefault()
        sib.focus()
      }
    }
  }

  const sortedCol = sort && columns.find((c) => c.key === sort.key)
  const pad = density === 'compact' ? 'px-3' : 'px-3.5'

  return (
    <div className={cn('relative w-full min-w-0', className)}>
      <div
        ref={scroller}
        onScroll={windowed ? (e) => setScrollTop(e.currentTarget.scrollTop) : undefined}
        className="scroll-thin w-full overflow-auto rounded-xl border border-border"
        style={{ maxHeight }}
        tabIndex={maxHeight != null ? 0 : undefined}
        role={maxHeight != null ? 'region' : undefined}
        aria-label={maxHeight != null ? `${ariaLabel}, scrollable` : undefined}
      >
        <table className="w-full border-separate border-spacing-0 text-[13px] text-fg-2" aria-rowcount={windowed ? sorted.length + 1 : undefined}>
          <caption className="sr-only">{ariaLabel}</caption>
          <colgroup>
            {columns.map((c) => (
              <col key={c.key} style={c.width ? { width: c.width } : undefined} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {columns.map((c) => {
                const on = sort?.key === c.key
                const sortable = c.sortable ?? true
                const Icon = on ? (sort!.dir === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown
                const right = alignOf(c) === 'right'
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={on ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : sortable ? 'none' : undefined}
                    title={c.hint}
                    className={cn('h-9 border-b border-border bg-surface-2 text-[11.5px] font-medium whitespace-nowrap text-fg-3', pad, alignCls(c), stickyHeader && 'sticky top-0 z-10')}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => cycle(c)}
                        className={cn('group/h -mx-1.5 inline-flex h-6 items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-surface-4 hover:text-fg', on && 'text-fg', right && 'flex-row-reverse')}
                      >
                        {c.header}
                        <Icon size={12} strokeWidth={2.2} aria-hidden className={cn('shrink-0 transition-opacity', on ? 'opacity-100' : 'opacity-40 group-hover/h:opacity-100')} />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {windowed && start > 0 && (
              <tr aria-hidden style={{ height: start * rowH }}>
                <td colSpan={columns.length} />
              </tr>
            )}
            {visible.map((r, vi) => {
              const i = start + vi
              return (
                <tr
                  key={rowKey(r, i)}
                  aria-rowindex={windowed ? i + 2 : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={onRowClick ? (e) => onRowKey(e, r) : undefined}
                  className={cn('group/r outline-none', onRowClick && 'cursor-pointer')}
                  style={{ height: rowH }}
                >
                  {columns.map((c, ci) => {
                    const content = cell(c, r, ci)
                    const cls = cn(
                      'border-b border-border whitespace-nowrap transition-colors group-hover/r:bg-surface-2 group-focus-visible/r:bg-surface-3',
                      c.type === 'heat' ? 'px-1.5' : pad,
                      alignCls(c),
                      i === sorted.length - 1 && !totals && 'border-b-0',
                      c.type === 'text' && 'max-w-[240px]',
                      ci === 0 && 'group-focus-visible/r:shadow-[inset_2px_0_0_var(--accent)]',
                    )
                    return ci === 0 && c.type === 'text' ? (
                      <th key={c.key} scope="row" className={cn(cls, 'font-normal')}>
                        {content}
                      </th>
                    ) : (
                      <td key={c.key} className={cls}>
                        {content}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            {windowed && end < sorted.length && (
              <tr aria-hidden style={{ height: (sorted.length - end) * rowH }}>
                <td colSpan={columns.length} />
              </tr>
            )}
            {!sorted.length && (
              <tr>
                <td colSpan={columns.length} className="h-24 text-center text-[12.5px] text-fg-3">
                  {emptyLabel}
                </td>
              </tr>
            )}
          </tbody>
          {totals && sorted.length > 0 && (
            <tfoot>
              <tr style={{ height: rowH - 4 }}>
                {columns.map((c, ci) => (
                  <td key={c.key} className={cn('border-t border-border-strong bg-surface-2 font-semibold whitespace-nowrap', maxHeight != null && 'sticky bottom-0 z-10', c.type === 'heat' ? 'px-1.5' : pad, alignCls(c))} style={{ marginTop: -1 }}>
                    {totalCell(c, ci)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <span id={liveId} role="status" aria-live="polite" className="sr-only">
        {sortedCol ? `Sorted by ${sortedCol.header}, ${sort!.dir === 'asc' ? 'ascending' : 'descending'}` : ''}
      </span>
    </div>
  )
}

function heat(c: { domain?: [number, number]; color?: string; negativeColor?: string }, v: number, s: { min: number; max: number }) {
  const [lo, hi] = c.domain ?? [s.min, s.max]
  const pos = c.color ?? 'var(--accent)'
  if (lo < 0 && hi > 0) {
    const m = Math.max(-lo, hi)
    const t = clamp(Math.abs(v) / m, 0, 1)
    return tint(v < 0 ? (c.negativeColor ?? 'var(--red)') : pos, Math.round(4 + t * 34))
  }
  const t = hi === lo ? 0.5 : clamp((v - lo) / (hi - lo), 0, 1)
  return tint(pos, Math.round(5 + t * 37))
}

function DeltaText({ v, invert, f, format }: { v: number; invert?: boolean; f: Formatter; format?: (v: number) => string }) {
  const flat = Math.abs(v) < 0.0005
  const good = invert ? v < 0 : v > 0
  const c = flat ? 'var(--fg-3)' : good ? 'var(--green)' : 'var(--red)'
  const Icon = v > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className="num inline-flex items-center gap-0.5 font-medium" style={{ color: flat ? c : ink(c, 82) }}>
      {!flat && <Icon size={13} strokeWidth={2.3} aria-hidden />}
      {format ? format(v) : signedPct(f, v)}
    </span>
  )
}

function CellSpark({ series, color, f }: { series: number[]; color?: string; f: Formatter }) {
  const W = 92
  const H = 26
  if (series.length < 2) return <span className="text-fg-4">–</span>
  const lo = Math.min(...series)
  const hi = Math.max(...series)
  const x = (i: number) => 3 + (i / (series.length - 1)) * (W - 8)
  const y = (v: number) => 4 + (1 - (hi === lo ? 0.5 : (v - lo) / (hi - lo))) * (H - 8)
  const up = series[series.length - 1] >= series[0]
  const c = color ?? (up ? 'var(--green)' : 'var(--red)')
  const d = monotonePath(series.map((v, i) => [x(i), y(v)]))
  const last = series.length - 1
  return (
    <svg
      width={W}
      height={H}
      role="img"
      aria-label={`Trend ${up ? 'up' : 'down'} from ${f.compact(series[0])} to ${f.compact(series[last])}, low ${f.compact(lo)}, high ${f.compact(hi)}`}
      className="inline-block align-middle"
    >
      <path d={`${d}L${x(last)},${H}L${x(0)},${H}Z`} fill={tint(c, 10)} />
      <path d={d} fill="none" stroke={c} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(last)} cy={y(series[last])} r={2.6} fill={c} stroke="var(--surface)" strokeWidth={1.25} />
    </svg>
  )
}
