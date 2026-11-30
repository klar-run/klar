/*
 * The specimen itself, with your data in it.
 *
 * "Try your data" shows the same specimen as the page — its card, title, legend,
 * centre label and toggles — and swaps only the chart's props. We take the
 * specimen's own source, wrap each of the chart's props as
 *
 *     data={rows}   →   data={__try("data", () => (rows))}
 *
 * compile it in the browser (sucrase: TypeScript + JSX), and run it with its real
 * imports. `__try` reads the editor's values from context and falls back to the
 * original expression, so a prop nobody edited behaves exactly as before. Only our
 * own source is compiled; what a visitor types is only ever parsed as data.
 */
import * as React from 'react'
import { createContext, use, type ComponentType } from 'react'
import type { ChartMeta } from '../meta'
import type { Demo } from './resolve'

/** The editor's values: prop name → value. Read by the compiled specimen through `__try`. */
export const TryValues = createContext<Record<string, unknown> | null>(null)

/** Injected into the compiled specimen as `__try`; called during its render, so it may read context. */
function useTryValue(name: string, fallback: () => unknown): unknown {
  const values = use(TryValues)
  return values && name in values ? values[name] : fallback()
}

/** Every module a specimen file may import, loaded only when needed. */
const local = import.meta.glob<Record<string, unknown>>([
  '/src/components/ui/index.ts',
  '/src/components/charts/*.tsx',
  '/src/components/charts/*/*.{ts,tsx}',
  '/src/lib/{cn,format,use-measure}.ts',
  '/src/pages/charts/meta.ts',
  '/src/pages/charts/specimens/shared.tsx',
  '/src/pages/charts/advanced/*.ts',
  '/src/dashboards/*/data.ts',
])
/* The only packages specimens import directly. Never list a whole library: it would be bundled for every page. */
const packages: Record<string, () => Promise<unknown>> = {
  react: () => Promise.resolve(React),
  'react/jsx-runtime': () => import('react/jsx-runtime'),
  /* Only the icons specimens use (see ./icons.ts): the whole set would land in the main bundle. */
  'lucide-react': () => import('./icons'),
}

function resolvePath(spec: string, file: string): string | null {
  let base: string
  if (spec.startsWith('@/')) base = '/src/' + spec.slice(2)
  else if (spec.startsWith('.')) {
    const parts = file.replace(/^\.\.\//, '/src/pages/charts/').split('/').slice(0, -1)
    for (const seg of spec.split('/')) {
      if (seg === '..') parts.pop()
      else if (seg !== '.') parts.push(seg)
    }
    base = parts.join('/')
  } else return null
  for (const p of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) if (p in local) return p
  return null
}

/** Wraps each of the chart call's props in `__try`, from the last so earlier offsets stay valid. */
function instrument(demo: Demo): string {
  let src = demo.source.text
  for (const { name, expr, at } of [...demo.usage.attrs].reverse()) {
    if (name === '...' || name === 'key' || name === 'className') continue
    src = `${src.slice(0, at[0])}${name}={__try(${JSON.stringify(name)}, () => (${expr}))}${src.slice(at[1])}`
  }
  return src
}

const built = new Map<string, Promise<ComponentType | null>>()

/** The chart's specimen component, wired to `TryValues`; null if it can't be built (the panel then draws the chart alone). */
export function liveSpecimen(chart: ChartMeta, demo: Demo): Promise<ComponentType | null> {
  let p = built.get(chart.id)
  if (!p) built.set(chart.id, (p = build(chart, demo).catch(() => null)))
  return p
}

async function build(chart: ChartMeta, demo: Demo): Promise<ComponentType | null> {
  const { transform } = await import('sucrase')
  const code = transform(instrument(demo), {
    transforms: ['typescript', 'jsx', 'imports'],
    jsxRuntime: 'automatic',
    production: true,
  }).code

  /* Load what the compiled file requires, then run it with a synchronous require. */
  const specs = [...new Set([...code.matchAll(/require\((['"])([^'"]+)\1\)/g)].map((m) => m[2]))]
  const loaded = new Map<string, unknown>()
  await Promise.all(
    specs.map(async (spec) => {
      const path = resolvePath(spec, demo.source.file)
      const load = path ? local[path] : packages[spec]
      if (!load) throw new Error(`Can't load ${spec}`)
      loaded.set(spec, await load())
    }),
  )
  const exports: Record<string, unknown> = {}
  const require = (spec: string) => {
    if (!loaded.has(spec)) throw new Error(`Not loaded: ${spec}`)
    return loaded.get(spec)
  }
  new Function('require', 'exports', 'module', '__try', code)(require, exports, { exports }, useTryValue)

  /* The file exports its specimens by chart id (`renders`, `financeRenders`, …). */
  for (const v of Object.values(exports)) {
    if (v && typeof v === 'object' && chart.id in v && typeof (v as Record<string, unknown>)[chart.id] === 'function') {
      return (v as Record<string, ComponentType>)[chart.id]
    }
  }
  return null
}
