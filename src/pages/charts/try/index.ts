/*
 * "Try your data", as the chart page sees it: whether a chart can be tried, and the
 * panel itself. Everything heavy (the resolver, the editor, the in-browser compiler)
 * loads only when a chart page asks, so the rest of the site never pays for it.
 */
import { lazy, useEffect, useState } from 'react'
import type { ChartMeta } from '../meta'
import type { Demo, Resolved } from './resolve'

/** The query parameter a shared link carries its data in. */
export const PARAM = 'data'

/** True when the page was opened from a shared "Try your data" link. */
export const hasSharedData = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has(PARAM)

const cache = new Map<string, Promise<Resolved>>()
const resolve = (chart: ChartMeta) => {
  let p = cache.get(chart.id)
  if (!p) {
    p = import('./resolve').then((m) => m.resolveDemo(chart)).catch((): Resolved => ({ ok: false, reason: 'unsupported' }))
    cache.set(chart.id, p)
  }
  return p
}

/** The chart's resolved demo, or null while loading or when it has no editable data. */
export function useTryable(chart: ChartMeta): Demo | null {
  const [demo, setDemo] = useState<Demo | null>(null)
  useEffect(() => {
    let live = true
    setDemo(null)
    resolve(chart).then((r) => live && setDemo(r.ok ? r.demo : null))
    return () => {
      live = false
    }
  }, [chart])
  return demo
}

/** The panel: editor on the left, the specimen with your data on the right. */
export const TryData = lazy(() => import('./TryData'))
