import type { ChartTable } from '../meta'

/** Rows from a kit `<chart>ToRows` helper as a detail-page table: one column per key, first column left-aligned. */
export const rowsTable =
  (rows: () => Record<string, unknown>[]): ChartTable =>
  () => {
    const r = rows()
    return { columns: Object.keys(r[0] ?? {}).map((key, i) => ({ key, label: key, align: i === 0 ? ('left' as const) : ('right' as const) })), rows: r }
  }
