import type { ReactNode } from 'react'
import type { ChartMeta, ChartTable } from '../meta'
import { basicMetaA } from './basic-a.meta'
import { basicMetaB } from './basic-b.meta'
import { basicCMeta } from './basic-c.meta'

/*
 * The basics collection is written in sets. Their metadata is static
 * (./basic-*.meta.ts: no chart code); their specimens and
 * data tables load together, as one `basic` source, when a page draws them.
 */
export const basicMeta: ChartMeta[] = [...basicMetaA, ...basicMetaB, ...basicCMeta]

export async function loadBasic(): Promise<{ renders: Record<string, () => ReactNode>; tables: Record<string, ChartTable> }> {
  const [a, b, c] = await Promise.all([import('./basic-a'), import('./basic-b'), import('./basic-c')])
  return {
    renders: { ...a.basicRendersA, ...b.basicRendersB, ...c.basicCRenders },
    tables: { ...a.basicTablesA, ...b.basicTablesB, ...c.basicCTables },
  }
}
