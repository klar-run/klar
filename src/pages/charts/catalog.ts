/*
 * The full catalog: every chart's metadata together with its live specimen.
 *
 * This module imports every chart in the library, so the atlas routes do NOT
 * use it: they read ./meta.ts and load specimens per source via ./loaders.ts.
 * It is here for tools that want everything at once (the manifest generator,
 * tests), and keeps the names they already import.
 */
import type { ReactNode } from 'react'
import { baseMeta, type ChartEntry } from './meta'
import { financeCharts } from './advanced/finance'
import { scienceCharts, scienceRenders } from './advanced/science'
import { biCharts, biRenders } from './advanced/bi'
import type { ChartMeta, ChartTable } from './meta'
import { techCharts } from './advanced/tech'
import { basicChartsA } from './advanced/basic-a'
import { basicChartsB } from './advanced/basic-b'
import { scienceBRenders, scienceBTables } from './advanced/science-b'
import { scienceCRenders, scienceCTables } from './advanced/science-c'
import { scienceDRenders, scienceDTables } from './advanced/science-d'
import { biBRenders, biBTables } from './advanced/bi-b'
import { biCRenders, biCTables } from './advanced/bi-c'
import { scienceBMeta } from './advanced/science-b.meta'
import { scienceCMeta } from './advanced/science-c.meta'
import { scienceDMeta } from './advanced/science-d.meta'
import { biBMeta } from './advanced/bi-b.meta'
import { biCMeta } from './advanced/bi-c.meta'
import { renders as kit, tables as kitTables } from './specimens/kit'
import { renders as orbit } from './specimens/orbit'
import { renders as lumen } from './specimens/lumen'
import { renders as hearth } from './specimens/hearth'
import { renders as beacon } from './specimens/beacon'
import { renders as meridian } from './specimens/meridian'
import { renders as recur } from './specimens/recur'
import { renders as sentinel } from './specimens/sentinel'
import { renders as cadence } from './specimens/cadence'
import { renders as atrium } from './specimens/atrium'
import { renders as fieldstone } from './specimens/fieldstone'
import { renders as halo } from './specimens/halo'
import { renders as synapse } from './specimens/synapse'

export { kinds, collections, isCollection, sourceLabel, sourceMeta, chartMeta } from './meta'
export type { ChartEntry, ChartMeta, ChartTable, Collection, Kind, Source } from './meta'

const base: Record<string, () => ReactNode> = {
  ...kit, ...orbit, ...lumen, ...hearth, ...beacon, ...meridian, ...recur,
  ...sentinel, ...cadence, ...atrium, ...fieldstone, ...halo, ...synapse,
}

const later: [ChartMeta[], Record<string, () => ReactNode>, Record<string, ChartTable>][] = [
  [scienceBMeta, scienceBRenders, scienceBTables],
  [scienceCMeta, scienceCRenders, scienceCTables],
  [scienceDMeta, scienceDRenders, scienceDTables],
  [biBMeta, biBRenders, biBTables],
  [biCMeta, biCRenders, biCTables],
]
const laterCharts = (source: string): ChartEntry[] =>
  later.flatMap(([meta, renders, tables]) => meta.filter((m) => m.source === source).map((m) => ({ ...m, render: renders[m.id], table: tables[m.id] })))

export const catalog: ChartEntry[] = [
  ...baseMeta.map((m) => ({ ...m, render: base[m.id], table: kitTables[m.id] })),
  ...basicChartsA,
  ...basicChartsB,
  ...financeCharts,
  ...scienceCharts.filter((c) => scienceRenders[c.id]),
  ...laterCharts('science'),
  ...biCharts.filter((c) => biRenders[c.id]),
  ...laterCharts('bi'),
  ...techCharts,
]
