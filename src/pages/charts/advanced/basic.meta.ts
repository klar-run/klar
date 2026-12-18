import type { ReactNode } from 'react'
import type { ChartMeta, ChartTable } from '../meta'
import { basicMetaA } from './basic-a.meta'
import { basicMetaB } from './basic-b.meta'
import { basicCMeta } from './basic-c.meta'
import { basicDMeta } from './basic-d.meta'

/*
 * The basics collection is written in sets. Their metadata is static
 * (./basic-*.meta.ts: no chart code); their specimens and
 * data tables load together, as one `basic` source, when a page draws them.
 */
export const basicMeta: ChartMeta[] = [...basicMetaA, ...basicMetaB, ...basicCMeta, ...basicDMeta]

export async function loadBasic(): Promise<{ renders: Record<string, () => ReactNode>; tables: Record<string, ChartTable> }> {
  const [a, b, c, d] = await Promise.all([import('./basic-a'), import('./basic-b'), import('./basic-c'), import('./basic-d')])
  return {
    renders: { ...a.basicRendersA, ...b.basicRendersB, ...c.basicCRenders, ...d.basicDRenders },
    tables: { ...a.basicTablesA, ...b.basicTablesB, ...c.basicCTables, ...d.basicDTables },
  }
}
