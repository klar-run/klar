import type { ReactNode } from 'react'
import type { ChartMeta, ChartTable } from '../meta'
import { basicMetaA } from './basic-a.meta'
import { basicMetaB } from './basic-b.meta'

/*
 * The basics collection is written as two sets. Their metadata is static
 * (./basic-a.meta.ts, ./basic-b.meta.ts: no chart code); their specimens and
 * data tables load together, as one `basic` source, when a page draws them.
 */
export const basicMeta: ChartMeta[] = [...basicMetaA, ...basicMetaB]

export async function loadBasic(): Promise<{ renders: Record<string, () => ReactNode>; tables: Record<string, ChartTable> }> {
  const [a, b] = await Promise.all([import('./basic-a'), import('./basic-b')])
  return {
    renders: { ...a.basicRendersA, ...b.basicRendersB },
    tables: { ...a.basicTablesA, ...b.basicTablesB },
  }
}
