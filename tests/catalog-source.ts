/**
 * The one place that knows where the full chart catalog lives (entries with `render`).
 * The manifest generator (scripts/chart-manifest.ts) and the tests import it from here,
 * so if the atlas moves the catalog to another module, change only the path below.
 */
export { catalog, kinds, collections, isCollection } from '@/pages/charts/catalog'
export type { ChartEntry } from '@/pages/charts/catalog'

/*
 * What the atlas site itself routes: its model (static metadata plus the metadata that arrives
 * with lazily loaded collections) and the path of a chart's page. Used by the drift tests.
 */
import { getModel, chartPath } from '@/pages/charts/atlas'
import { loadSource } from '@/pages/charts/loaders'
import { collections as allCollections } from '@/pages/charts/catalog'

export { chartPath }

/** Ids of every chart the atlas has a page for, once all its collections have loaded. */
export async function atlasChartIds(): Promise<string[]> {
  await Promise.all((Object.keys(allCollections) as (keyof typeof allCollections)[]).map((c) => loadSource(c)))
  return getModel().charts.map((c) => c.id)
}
