/**
 * The installer (packages/shared/install.mjs), against the kit that `npm run build:packages`
 * writes to packages/folio-mcp/kit (the test run rebuilds it first; see tests/global-setup.ts).
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM without types
import { chartInfo, install, loadCharts, pruneBarrel, resolveCharts, resolveDashboards, loadCatalog, rewriteImports } from '../../packages/shared/install.mjs'

const KIT = resolve('packages/folio-mcp/kit')
const manifest = loadCharts(KIT)
const catalog = loadCatalog(KIT)
const made: string[] = []
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })))

function project(deps: Record<string, string> = { react: '^19.0.0', 'react-dom': '^19.0.0' }) {
  const dir = mkdtempSync(join(tmpdir(), 'folio-test-'))
  made.push(dir)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', dependencies: deps }))
  return dir
}
const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)])) : [])
const files = (dir: string) => walk(join(dir, 'src/klar')).map((f) => relative(join(dir, 'src/klar'), f)).sort()
const read = (dir: string, rel: string) => readFileSync(join(dir, 'src/klar', rel), 'utf8')

/** Every relative import / re-export in the installed tree points at a file that exists. */
function danglingImports(dir: string) {
  const root = join(dir, 'src/klar')
  const bad: string[] = []
  for (const f of walk(root).filter((p) => /\.(tsx?|mjs)$/.test(p))) {
    const src = readFileSync(f, 'utf8')
    for (const m of src.matchAll(/(?:from\s*|import\s*\(?\s*)(['"])(\.[^'"]+)\1/g)) {
      const base = resolve(dirname(f), m[2])
      if (!['', '.ts', '.tsx', '.css', '/index.ts', '/index.tsx'].some((e) => existsSync(base + e) && statSync(base + e).isFile())) bad.push(`${relative(root, f)} → ${m[2]}`)
    }
  }
  return bad
}
const aliasLeft = (dir: string) => walk(join(dir, 'src/klar')).filter((f) => /\.(tsx?|css)$/.test(f) && /['"]@\//.test(readFileSync(f, 'utf8'))).map((f) => relative(dir, f))

describe('rewriteImports', () => {
  it('turns @/ imports into paths relative to the file', () => {
    expect(rewriteImports(`import { cn } from '@/lib/cn'`, 'components/ui/primitives.tsx')).toBe(`import { cn } from '../../lib/cn'`)
    expect(rewriteImports(`import { cn } from "@/lib/cn"`, 'lib/format.ts')).toBe(`import { cn } from "./cn"`)
    expect(rewriteImports(`import x from '@/components/charts'`, 'dashboards/orbit/index.tsx')).toBe(`import x from '../../components/charts'`)
    expect(rewriteImports(`export * from '@/components/ui'`, 'index.ts')).toBe(`export * from './components/ui'`)
    expect(rewriteImports(`const m = () => import('@/dashboards/orbit')`, 'dashboards/registry.ts')).toBe(`const m = () => import('./orbit')`)
  })

  it('handles several imports and leaves packages, relative paths and look-alikes alone', () => {
    const src = [`import { useState } from 'react'`, `import { a } from '@/lib/a'`, `import { b } from './b'`, `import { c } from '@scope/pkg'`, `const email = 'me@/x'`, `import { d } from '@/components/charts/finance/util'`].join('\n')
    expect(rewriteImports(src, 'components/charts/finance/Candlestick.tsx').split('\n')).toEqual([
      `import { useState } from 'react'`,
      `import { a } from '../../../lib/a'`,
      `import { b } from './b'`,
      `import { c } from '@scope/pkg'`,
      `const email = 'me@/x'`,
      `import { d } from './util'`,
    ])
  })
})

describe('pruneBarrel', () => {
  const barrel = `export * from './bars'\nexport * from './lines'\nexport { Candlestick, type Candle } from './finance/Candlestick'\nexport * from '@/components/ui'\n`
  it('keeps only the re-exports whose module is present', () => {
    const has = (base: string) => ['components/charts/lines', 'components/ui'].includes(base)
    expect(pruneBarrel(barrel, 'components/charts/index.ts', has)).toBe(`export * from './lines'\nexport * from '@/components/ui'\n`)
  })
  it('keeps everything when everything is present, and stays a module when nothing is', () => {
    expect(pruneBarrel(barrel, 'components/charts/index.ts', () => true)).toBe(barrel)
    expect(pruneBarrel(barrel, 'components/charts/index.ts', () => false)).toBe('export {}\n')
  })
  it('leaves package re-exports and local code alone', () => {
    const src = `export { clsx } from 'clsx'\nexport const x = 1\nexport * from './gone'\n`
    expect(pruneBarrel(src, 'lib/index.ts', () => false)).toBe(`export { clsx } from 'clsx'\nexport const x = 1\n`)
  })
})

describe('install: kit and dashboards', () => {
  it('installs the kit with relative imports and a generated index', () => {
    const dir = project()
    const r = install({ project: dir, kitDir: KIT })
    expect(r.kit).toBe(true)
    expect(r.installed).toEqual([])
    expect(r.skipped).toEqual([])
    const got = files(dir)
    for (const f of ['klar.css', 'index.ts', 'lib/cn.ts', 'components/ThemeScope.tsx', 'components/ui/index.ts', 'components/shell/shell.tsx', 'components/charts/index.ts', 'components/charts/finance/Candlestick.tsx']) expect(got).toContain(f)
    expect(got.some((f) => f.startsWith('dashboards/'))).toBe(false)
    expect(aliasLeft(dir)).toEqual([])
    expect(danglingImports(dir)).toEqual([])
    expect(read(dir, 'index.ts')).toContain(`export { ThemeScope } from './components/ThemeScope'`)
    expect(read(dir, 'index.ts')).toContain('export const dashboards = {\n} as const')
    // The full kit keeps its barrels whole.
    expect(read(dir, 'components/ui/index.ts')).toBe(readFileSync(join(KIT, 'components/ui/index.ts'), 'utf8'))
    expect(r.missingPackages).toEqual(['lucide-react', 'clsx', 'tailwind-merge', '@fontsource-variable/inter', 'tailwindcss'])
  })

  it('installs dashboards and exports them from index.ts', () => {
    const dir = project()
    const r = install({ project: dir, dashboards: ['orbit', 'halo'], kitDir: KIT })
    expect(r.installed).toEqual(['halo', 'orbit'])
    expect(existsSync(join(dir, 'src/klar/dashboards/orbit/index.tsx'))).toBe(true)
    expect(existsSync(join(dir, 'src/klar/dashboards/halo/SpendSankey.tsx'))).toBe(true)
    expect(existsSync(join(dir, 'src/klar/dashboards/recur'))).toBe(false)
    const index = read(dir, 'index.ts')
    expect(index).toContain(`export { default as Orbit } from './dashboards/orbit'`)
    expect(index).toContain(`export { default as Halo } from './dashboards/halo'`)
    expect(index).toMatch(/"orbit": \{ product: "Orbit", title: ".+", theme: "(light|dark)" as 'light' \| 'dark', accent: "#[0-9a-f]{6}" \}/)
    expect(aliasLeft(dir)).toEqual([])
    expect(danglingImports(dir)).toEqual([])
    expect(r.nextSteps.join('\n')).toContain(`import { ThemeScope, Halo, dashboards } from './klar'`)
  })

  it('accepts names as well as slugs, and "all"', () => {
    expect(resolveDashboards(catalog, ['Meridian Freight', 'ORBIT', 'freight control tower'])).toEqual(['meridian', 'orbit'])
    expect(resolveDashboards(catalog, ['all'])).toEqual(catalog.dashboards.map((d: { slug: string }) => d.slug))
    const dir = project()
    expect(install({ project: dir, dashboards: ['Lumen Clinic'], dryRun: true, kitDir: KIT }).installed).toEqual(['lumen'])
  })

  it('skips existing files unless overwrite is set', () => {
    const dir = project()
    const first = install({ project: dir, dashboards: ['orbit'], kitDir: KIT })
    writeFileSync(join(dir, 'src/klar/lib/cn.ts'), '// my edit\n')
    const again = install({ project: dir, dashboards: ['orbit'], kitDir: KIT })
    expect(again.written).toEqual([])
    expect(again.skipped.length).toBe(first.written.length)
    expect(read(dir, 'lib/cn.ts')).toBe('// my edit\n')
    const forced = install({ project: dir, dashboards: ['orbit'], overwrite: true, kitDir: KIT })
    expect(forced.skipped).toEqual([])
    expect(read(dir, 'lib/cn.ts')).not.toBe('// my edit\n')
  })

  it('dry run writes nothing; target and --no-kit are honoured', () => {
    const dir = project()
    const dry = install({ project: dir, dashboards: ['orbit'], dryRun: true, kitDir: KIT })
    expect(dry.written.length).toBeGreaterThan(20)
    expect(existsSync(join(dir, 'src'))).toBe(false)
    const r = install({ project: dir, target: 'app/ui/klar', dashboards: ['orbit'], kit: false, kitDir: KIT })
    expect(r.target).toBe('app/ui/klar')
    expect(r.written.every((f: string) => f.startsWith('dashboards/orbit/'))).toBe(true)
    expect(existsSync(join(dir, 'app/ui/klar/dashboards/orbit/index.tsx'))).toBe(true)
    expect(existsSync(join(dir, 'app/ui/klar/components'))).toBe(false)
  })

  it('throws on unknown dashboards, with the available slugs', () => {
    const dir = project()
    expect(() => install({ project: dir, dashboards: ['nope-zzz'], kitDir: KIT })).toThrow(/Unknown dashboard\(s\): nope-zzz.*Available: orbit/)
    expect(existsSync(join(dir, 'src'))).toBe(false)
  })

  it('reports no missing packages when they are all present', () => {
    const dir = project({ react: '19', 'react-dom': '19', 'lucide-react': '1', clsx: '2', 'tailwind-merge': '3', '@fontsource-variable/inter': '5', tailwindcss: '4' })
    const r = install({ project: dir, dryRun: true, kitDir: KIT })
    expect(r.missingPackages).toEqual([])
    expect(r.nextSteps[0]).toBe('All required packages are already in package.json.')
  })
})

describe('install: single charts', () => {
  const chart = (id: string) => manifest.charts.find((c: { id: string }) => c.id === id)
  const candle = resolveCharts(manifest, ['candlestick'])[0]

  it('resolves ids, short ids, component names and names', () => {
    expect(candle.exportName).toBe('Candlestick')
    for (const ref of [candle.id, 'candlestick', 'Candlestick', candle.name]) expect(resolveCharts(manifest, [ref])[0].id).toBe(candle.id)
    expect(resolveCharts(manifest, ['kaplan-meier', 'KaplanMeier']).map((c: { exportName: string }) => c.exportName)).toEqual(['KaplanMeier'])
  })

  it('copies exactly the chart’s file closure, nothing else', () => {
    const dir = project()
    const r = install({ project: dir, charts: [candle.id], kitDir: KIT })
    expect(r.kit).toBe(false)
    expect(files(dir)).toEqual([...candle.files, 'klar.json', 'index.ts'].sort())
    expect(files(dir)).toContain('klar.css')
    expect(files(dir)).toContain('components/ThemeScope.tsx')
    expect(files(dir)).toContain(candle.file)
    expect(files(dir).some((f) => f.startsWith('dashboards/') || f.startsWith('components/shell/'))).toBe(false)
    expect(r.written.sort()).toEqual([...candle.files].sort())
    expect(aliasLeft(dir)).toEqual([])
    expect(danglingImports(dir)).toEqual([])
  })

  it('exports the chart from index.ts and returns import and usage lines', () => {
    const dir = project()
    const r = install({ project: dir, charts: ['candlestick'], kitDir: KIT })
    const index = read(dir, 'index.ts')
    expect(index).toContain(`export { ThemeScope } from './components/ThemeScope'`)
    expect(index).toContain(`export { Candlestick } from './${candle.file.replace(/\.tsx$/, '')}'`)
    expect(index).toContain('export const dashboards = {')
    expect(JSON.parse(read(dir, 'klar.json'))).toEqual({ charts: [candle.id] })
    const [c] = r.charts
    expect(c).toMatchObject({ id: candle.id, exportName: 'Candlestick', importName: 'Candlestick', standalone: true })
    expect(c.importLine).toBe(`import { ThemeScope, Candlestick } from './klar'`)
    expect(c.usage).toMatch(/^<ThemeScope theme="(light|dark)" accent="#[0-9a-f]{6}">\n {2}<Candlestick[\s\S]*<\/ThemeScope>$/)
    expect(r.nextSteps.join('\n')).toContain('klar.css')
  })

  it('reports only the packages the chart needs', () => {
    const dir = project()
    const r = install({ project: dir, charts: ['candlestick'], dryRun: true, kitDir: KIT })
    expect(r.missingPackages).toEqual(expect.arrayContaining(['tailwindcss', '@fontsource-variable/inter', 'clsx', 'tailwind-merge']))
    expect(r.missingPackages).not.toContain('react')
    if (!candle.packages.includes('lucide-react')) expect(r.missingPackages).not.toContain('lucide-react')
  })

  it('a bespoke chart brings its dashboard data and a pruned barrel', () => {
    const sankey = chart('spend-sankey')
    expect(sankey.standalone).toBe(false)
    expect(sankey.product).toEqual({ slug: 'halo', name: 'Halo' })
    const dir = project()
    const r = install({ project: dir, charts: ['spend-sankey'], kitDir: KIT })
    expect(files(dir)).toEqual([...sankey.files, 'klar.json', 'index.ts'].sort())
    expect(existsSync(join(dir, 'src/klar/dashboards/halo/index.tsx'))).toBe(false) // not the whole dashboard
    expect(r.installed).toEqual([]) // …so it is not listed as an installed dashboard
    expect(read(dir, 'index.ts')).not.toContain('default as Halo')
    expect(danglingImports(dir)).toEqual([])
    for (const b of manifest.barrels.filter((b: string) => sankey.files.includes(b))) {
      const full = readFileSync(join(KIT, b), 'utf8').split('\n').filter((l) => l.trim())
      const got = read(dir, b).split('\n').filter((l) => l.trim())
      expect(got.length).toBeGreaterThan(0)
      expect(got.length).toBeLessThanOrEqual(full.length)
    }
    expect(r.charts[0].standalone).toBe(false)
    if (sankey.dataFile) expect(r.charts[0].dataFile).toBe(`src/klar/${sankey.dataFile}`)
  })

  it('several charts share files; a second install adds to index.ts without overwriting', () => {
    const dir = project()
    install({ project: dir, charts: ['candlestick'], kitDir: KIT })
    writeFileSync(join(dir, 'src/klar/lib/cn.ts'), read(dir, 'lib/cn.ts') + '// keep me\n')
    const r = install({ project: dir, charts: ['kaplan-meier', 'spend-sankey'], kitDir: KIT })
    expect(r.skipped).toContain('lib/cn.ts')
    expect(read(dir, 'lib/cn.ts')).toContain('// keep me')
    const index = read(dir, 'index.ts')
    for (const name of ['Candlestick', 'KaplanMeier', 'SpendSankey']) expect(index).toMatch(new RegExp(`export \\{ ${name} \\} from`))
    expect(r.installedCharts.sort()).toEqual([candle.id, 'sci-kaplan-meier', 'spend-sankey'].sort())
    expect(danglingImports(dir)).toEqual([])
    // Idempotent: nothing new is written the second time.
    const again = install({ project: dir, charts: ['kaplan-meier', 'spend-sankey'], kitDir: KIT })
    expect(again.written).toEqual([])
    expect(again.updated).toEqual([])
    expect(read(dir, 'index.ts')).toBe(index)
  })

  it('charts first, then the full kit and a dashboard: barrels are restored and all exports kept', () => {
    const dir = project()
    install({ project: dir, charts: ['spend-sankey', 'candlestick'], kitDir: KIT })
    const r = install({ project: dir, dashboards: ['orbit'], kitDir: KIT })
    for (const b of manifest.barrels) expect(read(dir, b)).toBe(rewriteImports(readFileSync(join(KIT, b), 'utf8'), b))
    const index = read(dir, 'index.ts')
    expect(index).toContain(`export { default as Orbit } from './dashboards/orbit'`)
    expect(index).toMatch(/export \{ Candlestick \} from/)
    expect(index).toMatch(/export \{ SpendSankey \} from/)
    expect(r.installed).toEqual(['orbit'])
    expect(danglingImports(dir)).toEqual([])
  })

  it('leaves a hand-edited barrel alone and says so', () => {
    const dir = project()
    const sankey = chart('spend-sankey')
    const barrel = manifest.barrels.find((b: string) => sankey.files.includes(b))
    if (!barrel) return
    install({ project: dir, charts: ['spend-sankey'], kitDir: KIT })
    const edited = read(dir, barrel) + `export const mine = 1\n`
    writeFileSync(join(dir, 'src/klar', barrel), edited)
    const r = install({ project: dir, kitDir: KIT }) // full kit would otherwise restore it
    expect(read(dir, barrel)).toBe(edited)
    expect(r.warnings.join('\n')).toContain(barrel)
  })

  it('name clashes get a prefixed export', () => {
    const byName = new Map<string, { id: string; file: string }[]>()
    for (const c of manifest.charts) byName.set(c.exportName, [...(byName.get(c.exportName) ?? []), c])
    const clash = [...byName.values()].find((l) => new Set(l.map((c) => c.file)).size > 1)
    if (!clash) return // no two charts share an export name today
    const dir = project()
    const r = install({ project: dir, charts: clash.map((c) => c.id), kitDir: KIT })
    const names = r.charts.map((c: { importName: string }) => c.importName)
    expect(new Set(names).size).toBe(new Set(clash.map((c) => c.file)).size)
    expect(danglingImports(dir)).toEqual([])
  })

  it('dry run and overwrite:false for charts', () => {
    const dir = project()
    const dry = install({ project: dir, charts: ['candlestick'], dryRun: true, kitDir: KIT })
    expect(dry.written.sort()).toEqual([...candle.files].sort())
    expect(existsSync(join(dir, 'src'))).toBe(false)
    mkdirSync(join(dir, 'src/klar', dirname(candle.file)), { recursive: true })
    writeFileSync(join(dir, 'src/klar', candle.file), '// mine\n')
    const r = install({ project: dir, charts: ['candlestick'], kitDir: KIT })
    expect(r.skipped).toContain(candle.file)
    expect(read(dir, candle.file)).toBe('// mine\n')
    expect(install({ project: dir, charts: ['candlestick'], overwrite: true, kitDir: KIT }).written).toContain(candle.file)
    expect(read(dir, candle.file)).toContain('export function Candlestick')
  })

  it('throws on unknown chart ids, with suggestions, and writes nothing', () => {
    const dir = project()
    expect(() => install({ project: dir, charts: ['candlestik'], kitDir: KIT })).toThrow(/Unknown chart\(s\): "candlestik" \(did you mean: .*fin-candlestick/)
    expect(() => install({ project: dir, charts: ['zzzz-not-a-chart'], kitDir: KIT })).toThrow(/Unknown chart\(s\)/)
    expect(existsSync(join(dir, 'src'))).toBe(false)
  })

  it('chartInfo documents props, data types, usage and files', () => {
    const info = chartInfo(candle, KIT)
    expect(info).toContain(`# ${candle.name} (${candle.id})`)
    expect(info).toMatch(/## Props\n```ts\n[\s\S]*data: Candle\[\]/)
    expect(info).toMatch(/## Data types\n```ts\n[\s\S]*interface Candle \{/)
    expect(info).toContain(`import { Candlestick } from './klar/${candle.file.replace(/\.tsx$/, '')}'`)
    expect(info).toContain('<Candlestick')
    expect(info).toContain(`install_chart({ project_dir, ids: ["${candle.id}"] })`)
    const km = chartInfo(resolveCharts(manifest, ['kaplan-meier'])[0], KIT)
    expect(km).toContain('arms: SurvivalArm[]')
    expect(km).toContain('function kaplanMeier(')
  })
})

describe('install: every chart', () => {
  it('each chart installs on its own into a complete, alias-free tree', () => {
    for (const c of manifest.charts) {
      const dir = project()
      const r = install({ project: dir, charts: [c.id], kitDir: KIT })
      expect(danglingImports(dir), c.id).toEqual([])
      expect(aliasLeft(dir), c.id).toEqual([])
      expect(read(dir, 'index.ts'), c.id).toContain(r.charts[0].importName)
      expect(read(dir, c.file), c.id).toMatch(new RegExp(`export\\s+(default\\s+)?(async\\s+)?(function|const|class)\\s+${c.exportName}\\b|export\\s*\\{[^}]*\\b${c.exportName}\\b`))
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
