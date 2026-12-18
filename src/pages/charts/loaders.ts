/*
 * Specimens load per source. Each source (the kit, a collection, a dashboard) is
 * its own chunk; a page asks for the sources it shows and nothing else.
 *
 *   loadSource('finance')        start (or reuse) the download; also the prefetch
 *   useReady(['finance'])        suspend the page until those sources are in
 *   useRender(meta)              the specimen component, or undefined while loading
 */
import { use, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import type { ChartMeta, ChartTable, Source } from './meta'
import { loadBasic } from './advanced/basic.meta'

type Renders = Record<string, () => ReactNode>
type Loaded = { renders: Renders; tables?: Record<string, ChartTable>; meta?: ChartMeta[] }

const spec = (p: Promise<{ renders: Renders }>): Promise<Loaded> => p.then((m) => ({ renders: m.renders }))

const loaders: Record<Source, () => Promise<Loaded>> = {
  kit: () => import('./specimens/kit').then((m) => ({ renders: m.renders, tables: m.tables })),
  orbit: () => spec(import('./specimens/orbit')),
  lumen: () => spec(import('./specimens/lumen')),
  hearth: () => spec(import('./specimens/hearth')),
  beacon: () => spec(import('./specimens/beacon')),
  meridian: () => spec(import('./specimens/meridian')),
  recur: () => spec(import('./specimens/recur')),
  sentinel: () => spec(import('./specimens/sentinel')),
  cadence: () => spec(import('./specimens/cadence')),
  atrium: () => spec(import('./specimens/atrium')),
  fieldstone: () => spec(import('./specimens/fieldstone')),
  halo: () => spec(import('./specimens/halo')),
  synapse: () => spec(import('./specimens/synapse')),
  basic: loadBasic,
  finance: () =>
    Promise.all([import('./advanced/finance'), import('./advanced/finance-b'), import('./advanced/finance-c')]).then(([a, b, c]) => ({
      renders: { ...a.financeRenders, ...b.financeBRenders, ...c.financeCRenders },
      tables: { ...a.financeTables, ...b.financeBTables, ...c.financeCTables },
    })),
  science: () =>
    Promise.all([import('./advanced/science'), import('./advanced/science-b'), import('./advanced/science-c'), import('./advanced/science-d'), import('./advanced/science-e'), import('./advanced/science-f')]).then(([a, b, c, d, e, f]) => ({
      renders: { ...a.scienceRenders, ...b.scienceBRenders, ...c.scienceCRenders, ...d.scienceDRenders, ...e.scienceERenders, ...f.scienceFRenders },
      tables: { ...a.scienceTables, ...b.scienceBTables, ...c.scienceCTables, ...d.scienceDTables, ...e.scienceETables, ...f.scienceFTables },
    })),
  bi: () =>
    Promise.all([import('./advanced/bi'), import('./advanced/bi-b'), import('./advanced/bi-c'), import('./advanced/bi-d'), import('./advanced/bi-e'), import('./advanced/bi-f')]).then(([a, b, c, d, e, f]) => ({
      renders: { ...a.biRenders, ...b.biBRenders, ...c.biCRenders, ...d.biDRenders, ...e.biERenders, ...f.biFRenders },
      tables: { ...a.biTables, ...b.biBTables, ...c.biCTables, ...d.biDTables, ...e.biETables, ...f.biFTables },
    })),
  tech: () =>
    Promise.all([import('./advanced/tech'), import('./advanced/tech-b'), import('./advanced/tech-c'), import('./advanced/tech-d')]).then(([a, b, c, d]) => ({
      renders: { ...a.techRenders, ...b.techBRenders, ...c.techCRenders, ...d.techDRenders },
      tables: { ...a.techTables, ...b.techBTables, ...c.techCTables, ...d.techDTables },
    })),
}

const started = new Map<Source, Promise<void>>()
const done = new Map<Source, Loaded>()
const listeners = new Set<() => void>()
let version = 0

/** Metadata that only became known when its module loaded. Every source is static today, so this
    stays empty; a module written the old way (entries with render) can still return `meta`. */
let late: ChartMeta[] = []
export const lateMeta = () => late

function addLate(meta?: ChartMeta[]) {
  const have = new Set(late.map((m) => m.id))
  const fresh = (meta ?? []).filter((m) => !have.has(m.id))
  if (fresh.length) late = [...late, ...fresh]
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
const emit = () => {
  version++
  listeners.forEach((fn) => fn())
}
export const subscribeLoads = subscribe
export const loadVersion = () => version

/** Start loading a source's specimens. Safe to call as often as you like. */
export function loadSource(s: Source): Promise<void> {
  let p = started.get(s)
  if (!p) {
    p = loaders[s]().then(
      (m) => {
        done.set(s, m)
        addLate(m.meta)
        emit()
      },
      (err) => {
        /* Let a later visit try again instead of caching the failure. */
        started.delete(s)
        all.clear()
        throw err
      },
    )
    started.set(s, p)
  }
  return p
}

export const prefetch = (sources: Source[]) => sources.forEach((s) => void loadSource(s).catch(() => {}))

export const isReady = (sources: Source[]) => sources.every((s) => done.has(s))

const all = new Map<string, Promise<void[]>>()

/* React wants use() called on every render that reached it, so a ready page
   passes a thenable that is already settled instead of skipping the call. */
const READY = Object.assign(Promise.resolve(), { status: 'fulfilled' as const, value: undefined })

/** Suspend until every listed source is loaded. Inside a transition the old page stays up. */
export function useReady(sources: Source[]) {
  if (isReady(sources)) return void use(READY)
  const key = [...sources].sort().join(',')
  let p = all.get(key)
  if (!p) {
    p = Promise.all(sources.map(loadSource))
    all.set(key, p)
  }
  use(p)
}

export const getRender = (m: ChartMeta) => done.get(m.source)?.renders[m.id]
export const getTable = (m: ChartMeta) => done.get(m.source)?.tables?.[m.id]

/** The specimen for a chart, loading its source if needed. Never suspends. */
export function useRender(m: ChartMeta, enabled = true) {
  useSyncExternalStore(subscribe, loadVersion)
  useEffect(() => {
    if (enabled && !done.has(m.source)) void loadSource(m.source).catch(() => {})
  }, [enabled, m.source])
  return getRender(m)
}
