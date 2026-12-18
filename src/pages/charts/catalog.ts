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
import { financeCharts, financeRenders } from './advanced/finance'
import { scienceCharts, scienceRenders } from './advanced/science'
import { biCharts, biRenders } from './advanced/bi'
import type { ChartMeta, ChartTable } from './meta'
import { techCharts, techRenders } from './advanced/tech'
import { basicChartsA } from './advanced/basic-a'
import { basicChartsB } from './advanced/basic-b'
import { scienceBRenders, scienceBTables } from './advanced/science-b'
import { scienceCRenders, scienceCTables } from './advanced/science-c'
import { scienceDRenders, scienceDTables } from './advanced/science-d'
import { scienceERenders, scienceETables } from './advanced/science-e'
import { biBRenders, biBTables } from './advanced/bi-b'
import { biCRenders, biCTables } from './advanced/bi-c'
import { biDRenders, biDTables } from './advanced/bi-d'
import { biERenders, biETables } from './advanced/bi-e'
import { basicCRenders, basicCTables } from './advanced/basic-c'
import { techBRenders, techBTables } from './advanced/tech-b'
import { techCRenders, techCTables } from './advanced/tech-c'
import { financeBRenders, financeBTables } from './advanced/finance-b'
import { scienceBMeta } from './advanced/science-b.meta'
import { scienceCMeta } from './advanced/science-c.meta'
import { scienceDMeta } from './advanced/science-d.meta'
import { scienceEMeta } from './advanced/science-e.meta'
import { biBMeta } from './advanced/bi-b.meta'
import { biCMeta } from './advanced/bi-c.meta'
import { biDMeta } from './advanced/bi-d.meta'
import { biEMeta } from './advanced/bi-e.meta'
import { basicCMeta } from './advanced/basic-c.meta'
import { techBMeta } from './advanced/tech-b.meta'
import { techCMeta } from './advanced/tech-c.meta'
import { financeBMeta } from './advanced/finance-b.meta'
import { basicDRenders, basicDTables } from './advanced/basic-d'
import { basicDMeta } from './advanced/basic-d.meta'
import { biFRenders, biFTables } from './advanced/bi-f'
import { biFMeta } from './advanced/bi-f.meta'
import { scienceFRenders, scienceFTables } from './advanced/science-f'
import { scienceFMeta } from './advanced/science-f.meta'
import { financeCRenders, financeCTables } from './advanced/finance-c'
import { financeCMeta } from './advanced/finance-c.meta'
import { techDRenders, techDTables } from './advanced/tech-d'
import { techDMeta } from './advanced/tech-d.meta'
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
  [basicCMeta, basicCRenders, basicCTables],
  [scienceBMeta, scienceBRenders, scienceBTables],
  [scienceCMeta, scienceCRenders, scienceCTables],
  [scienceDMeta, scienceDRenders, scienceDTables],
  [scienceEMeta, scienceERenders, scienceETables],
  [biBMeta, biBRenders, biBTables],
  [biCMeta, biCRenders, biCTables],
  [biDMeta, biDRenders, biDTables],
  [biEMeta, biERenders, biETables],
  [techBMeta, techBRenders, techBTables],
  [techCMeta, techCRenders, techCTables],
  [financeBMeta, financeBRenders, financeBTables],
  [basicDMeta, basicDRenders, basicDTables],
  [biFMeta, biFRenders, biFTables],
  [scienceFMeta, scienceFRenders, scienceFTables],
  [financeCMeta, financeCRenders, financeCTables],
  [techDMeta, techDRenders, techDTables],
]
const laterCharts = (source: string): ChartEntry[] =>
  later.flatMap(([meta, renders, tables]) => meta.filter((m) => m.source === source).map((m) => ({ ...m, render: renders[m.id], table: tables[m.id] })))

export const catalog: ChartEntry[] = [
  ...baseMeta.map((m) => ({ ...m, render: base[m.id], table: kitTables[m.id] })),
  ...basicChartsA,
  ...basicChartsB,
  ...laterCharts('basic'),
  ...financeCharts.filter((c) => financeRenders[c.id]),
  ...laterCharts('finance'),
  ...scienceCharts.filter((c) => scienceRenders[c.id]),
  ...laterCharts('science'),
  ...biCharts.filter((c) => biRenders[c.id]),
  ...laterCharts('bi'),
  ...techCharts.filter((c) => techRenders[c.id]),
  ...laterCharts('tech'),
]
