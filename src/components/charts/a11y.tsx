import { useState, type ReactNode, type RefObject } from 'react'
import { Download, Table2 } from 'lucide-react'
import { cn } from '@/lib/cn'
import { exportChartPng, exportChartSvg, exportCsv } from './export'

/**
 * Accessible data behind a chart. Renders a real <table> that screen readers use
 * (visually hidden by default). With `toggle`, sighted users can reveal it too.
 *
 *   <ChartDataTable caption="Revenue by month" columns={[{ key: 'month', label: 'Month' }, …]} rows={data} />
 */
export interface DataTableColumn {
  key: string
  label: string
  /** Format a cell for display (the raw value is used for CSV). */
  format?: (v: unknown, row: Record<string, unknown>) => string
  align?: 'left' | 'right'
}

export function ChartDataTable({
  caption,
  columns,
  rows,
  visible = false,
  className,
}: {
  caption: string
  columns: DataTableColumn[]
  rows: Record<string, unknown>[]
  /** Show the table visually instead of only to assistive tech. */
  visible?: boolean
  className?: string
}) {
  return (
    <div className={cn(visible ? 'scroll-thin max-h-72 overflow-auto rounded-xl border border-border' : 'sr-only', className)}>
      <table className="w-full border-collapse text-[12.5px]">
        <caption className={visible ? 'px-3 pt-2.5 pb-1 text-left text-[12px] text-fg-3' : undefined}>{caption}</caption>
        <thead className={visible ? 'sticky top-0 bg-surface-2' : undefined}>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn('px-3 py-2 font-medium text-fg-2', c.align === 'right' ? 'text-right' : 'text-left')}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={visible ? 'border-t border-border' : undefined}>
              {columns.map((c, j) => {
                const v = r[c.key]
                const text = c.format ? c.format(v, r) : v == null ? '' : String(v)
                return j === 0 ? (
                  <th key={c.key} scope="row" className="px-3 py-1.5 text-left font-normal text-fg">
                    {text}
                  </th>
                ) : (
                  <td key={c.key} className={cn('num px-3 py-1.5 text-fg', c.align === 'left' ? 'text-left' : 'text-right')}>
                    {text}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Small toolbar for a chart card: show data table, download PNG / SVG / CSV.
 * Pass a ref to the element that wraps the chart.
 */
export function ChartActions({
  target,
  name,
  rows,
  columns,
  onToggleTable,
  tableOpen,
  className,
  extra,
}: {
  target: RefObject<HTMLElement | null>
  name: string
  rows?: Record<string, unknown>[]
  columns?: string[]
  onToggleTable?: () => void
  tableOpen?: boolean
  className?: string
  extra?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async (kind: 'png' | 'svg' | 'csv') => {
    setOpen(false)
    if (kind === 'csv') return rows && exportCsv(rows, name, columns)
    const el = target.current
    if (!el) return
    if (kind === 'svg') return exportChartSvg(el, name)
    setBusy(true)
    try {
      await exportChartPng(el, name)
    } finally {
      setBusy(false)
    }
  }
  const btn = 'inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg'
  return (
    <div className={cn('relative flex items-center gap-0.5', className)}>
      {extra}
      {onToggleTable && (
        <button type="button" aria-pressed={tableOpen} onClick={onToggleTable} className={cn(btn, tableOpen && 'bg-surface-3 text-fg')} title="Show data table">
          <Table2 size={14} />
          <span className="sr-only">Show data table</span>
        </button>
      )}
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={btn} title="Download">
        <Download size={14} className={busy ? 'animate-pulse' : undefined} />
        <span className="sr-only">Download chart</span>
      </button>
      {open && (
        <div role="menu" className="absolute top-8 right-0 z-40 min-w-[150px] rounded-xl border border-border bg-surface p-1 shadow-pop" onMouseLeave={() => setOpen(false)}>
          {(['png', 'svg', ...(rows ? (['csv'] as const) : [])] as const).map((k) => (
            <button key={k} role="menuitem" type="button" onClick={() => run(k)} className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12.5px] text-fg-2 hover:bg-surface-3 hover:text-fg">
              {k === 'png' ? 'PNG image' : k === 'svg' ? 'SVG vector' : 'CSV data'}
              <span className="font-mono text-[10.5px] text-fg-4">.{k}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
