// Builds the shadcn registry: public/r/*.json, served by the site at `${site}/r/{name}.json`.
//
//   npm run build:registry          (after build:packages, which writes the chart manifest)
//   FOLIO_REGISTRY_URL=http://localhost:4173/r npm run build:registry    point items at a local server
//
// Items
//   theme              ThemeScope + the small lib it needs; adds `@import '<npm>/theme.css'` to the
//                      project's Tailwind stylesheet (tokens come from the npm package)
//   <chart-id>         one per chart (≈110): exactly the files that chart imports
//   dashboard-<slug>   one per example dashboard (12): the dashboard folder + the kit files it uses
//   charts             every standalone chart in one go
//
// Everything installs under `<components alias>/klar/`. Imports through barrel files
// (`@/components/charts`, `@/components/ui`) are rewritten to point at the module that defines
// each name, so items never ship partial barrels that would overwrite each other.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'
import { brand } from '../brand.config.mjs'
import { createGraph } from './lib/closure.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')
const KIT = join(ROOT, 'packages/folio-mcp/kit')
const OUT = join(ROOT, 'public/r')
const BASE_URL = (process.env.FOLIO_REGISTRY_URL ?? `${brand.site}/r`).replace(/\/$/, '')
const SCHEMA_ITEM = 'https://ui.shadcn.com/schema/registry-item.json'
const SCHEMA_REGISTRY = 'https://ui.shadcn.com/schema/registry.json'
/** Where files land, under the project's `aliases.components`. */
const HOME = 'klar'
/** Provided by peer setup, never listed as item dependencies. */
const PEER = new Set(['react', 'react-dom', 'tailwindcss', '@fontsource-variable/inter'])

if (!existsSync(join(KIT, 'charts.json'))) throw new Error('Run `npm run build:packages` first (it writes the chart manifest).')
const manifest = JSON.parse(readFileSync(join(KIT, 'charts.json'), 'utf8'))
const catalog = JSON.parse(readFileSync(join(KIT, 'catalog.json'), 'utf8'))
const graph = createGraph(SRC)

const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]))
const rel = (abs) => posix.relative(SRC.split('\\').join('/'), abs.split('\\').join('/'))
const CODE = /\.(tsx?|jsx?)$/

/* -------------------------------------------------------- rewriting -- */

/** App path (`components/charts/bars.tsx`) → alias import (`@/components/klar/charts/bars`). */
function aliasOf(appPath) {
  const noExt = appPath.replace(/\.(tsx?|jsx?)$/, '').replace(/\/index$/, '')
  return '@/components/' + HOME + '/' + noExt.replace(/^components\//, '')
}
/** App path → registry `target` under the user's components directory. */
const targetOf = (appPath) => `@components/${HOME}/${appPath.replace(/^components\//, '')}`

const IMPORT = /^([ \t]*)import\s+(type\s+)?([^'";]*?)\s*from\s*(['"])([^'"]+)\4;?/gm

/**
 * Rewrite one source file for the registry:
 *  - named imports through a barrel → one import per defining module
 *  - every local import → `@/components/klar/…` (shadcn maps `@/components` to the user's alias)
 * Returns the new source and the app paths it now imports.
 */
function rewrite(appPath, source) {
  const deps = new Set()
  const out = source.replace(IMPORT, (stmt, indent, typeKw, clause, _q, spec) => {
    const target = graph.resolve(appPath, spec)
    if (target === null) return stmt // npm package
    if (target === undefined) throw new Error(`${appPath}: cannot resolve ${spec}`)
    const named = clause.match(/^\{([^}]*)\}$/)
    if (named && graph.parse(target).reexports.length) {
      // Group names by the module that defines them.
      const groups = new Map()
      for (const raw of named[1].split(',').map((s) => s.trim()).filter(Boolean)) {
        const [imported] = raw.replace(/^type\s+/, '').split(/\s+as\s+/)
        const chain = graph.resolveName(target, imported.trim())
        if (!chain) throw new Error(`${appPath}: cannot find where ${imported} (from ${spec}) is defined`)
        const home = chain.at(-1)
        // A re-export with renaming (`export { a as b }`) keeps going through the barrel chain; the
        // name at the defining module may differ. Only rewrite when the name is unchanged.
        const renamed = chain.length > 1 && !graph.parse(home).exports.has(imported.trim())
        const key = renamed ? target : home
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(raw)
      }
      return [...groups]
        .map(([mod, names]) => {
          deps.add(mod)
          return `${indent}import ${typeKw ?? ''}{ ${names.join(', ')} } from '${aliasOf(mod)}'`
        })
        .join('\n')
    }
    deps.add(target)
    return `${indent}import ${typeKw ?? ''}${clause} from '${aliasOf(target)}'`
  })
  // Side-effect and dynamic imports are not used by the kit; fail loudly if that changes.
  if (/^[ \t]*import\s*['"][.@]/m.test(out) || /\bimport\(\s*['"][.@]/.test(out)) throw new Error(`${appPath}: side-effect or dynamic local import`)
  return { source: out, deps }
}

/** All files an entry needs after rewriting (follows the rewritten imports, not barrels). */
function needs(entries) {
  const files = new Map() // appPath → rewritten source
  const packages = new Set()
  const queue = [...entries]
  while (queue.length) {
    const p = queue.shift()
    if (files.has(p)) continue
    const raw = readFileSync(join(SRC, p), 'utf8')
    if (!CODE.test(p)) {
      files.set(p, raw)
      continue
    }
    const { source, deps } = rewrite(p, raw)
    files.set(p, source)
    // Only real import statements (line-start), never text that happens to contain "from '".
    for (const m of source.matchAll(IMPORT)) {
      const spec = m[5]
      if (spec.startsWith('@/') || spec.startsWith('.')) continue
      packages.add(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/'))
    }
    for (const d of deps) queue.push(d)
  }
  return { files, packages }
}

/* ------------------------------------------------------------- items -- */

const BASE_FILES = ['components/ThemeScope.tsx', 'lib/cn.ts', 'lib/theme.tsx', 'lib/use-measure.ts', 'lib/format.ts']
const base = needs(BASE_FILES)
const baseSet = new Set(base.files.keys())
const url = (name) => `${BASE_URL}/${name}.json`

function file(appPath, content) {
  return { path: `registry/${HOME}/${appPath}`, content, type: 'registry:component', target: targetOf(appPath) }
}
function deps(packages) {
  return [...packages].filter((p) => !PEER.has(p)).sort()
}

const items = []

items.push({
  $schema: SCHEMA_ITEM,
  name: 'theme',
  type: 'registry:lib',
  title: `${brand.name} theme`,
  description: `Design tokens, light/dark scope and helpers every ${brand.name} chart needs. Installed automatically with any chart.`,
  // FOLIO_NPM_SPEC lets tests point at a local tarball before the package is published.
  dependencies: [...new Set([process.env.FOLIO_NPM_SPEC ?? brand.npm, ...deps(base.packages)])].sort(),
  files: [...base.files].map(([p, c]) => file(p, c)),
  css: { [`@import "${brand.npm}/theme.css"`]: {} },
  docs: `Wrap charts in <ThemeScope theme="light" | "dark" accent="#3366ff">. Tokens are scoped to that element, so they never leak into the rest of your app.`,
  categories: ['charts', 'theme'],
})

const usageImport = (c) => `import { ${c.exportName} } from '${aliasOf(c.file)}'`
const chartItems = []
for (const c of manifest.charts) {
  const { files, packages } = needs([c.file])
  for (const b of baseSet) files.delete(b)
  const item = {
    $schema: SCHEMA_ITEM,
    name: c.id,
    type: 'registry:component',
    title: c.name,
    description: c.description,
    dependencies: deps(packages),
    registryDependencies: [url('theme')],
    files: [...files].map(([p, s]) => file(p, s)),
    docs:
      `${usageImport(c)}\n` +
      (c.standalone ? `Data comes in through props.` : `Bespoke to the ${c.product?.name} dashboard; it reads the sample data in its data.ts, replace that with yours.`),
    categories: ['charts', c.collection, c.kind].filter(Boolean),
    meta: { collection: c.collection, kind: c.kind, tags: c.tags, standalone: c.standalone, export: c.exportName, import: aliasOf(c.file) },
  }
  if (!item.dependencies.length) delete item.dependencies
  items.push(item)
  chartItems.push(c)
}

for (const d of catalog.dashboards) {
  const dir = join(SRC, 'dashboards', d.slug)
  const own = walk(dir).map(rel)
  const { files, packages } = needs(own)
  for (const b of baseSet) files.delete(b)
  items.push({
    $schema: SCHEMA_ITEM,
    name: `dashboard-${d.slug}`,
    type: 'registry:block',
    title: `${d.product} · ${d.title}`,
    description: `${d.summary} Signature visuals: ${d.highlights.join(', ')}.`,
    dependencies: deps(packages),
    registryDependencies: [url('theme')],
    files: [...files].map(([p, s]) => file(p, s)),
    docs:
      `import ${camel(d.slug)} from '${aliasOf(`dashboards/${d.slug}/index.tsx`)}'\n` +
      `import { ThemeScope } from '@/components/${HOME}/ThemeScope'\n\n` +
      `<ThemeScope theme="${d.theme}" accent="${d.accent}" className="h-screen"><${camel(d.slug)} /></ThemeScope>\n` +
      `Sample data lives in dashboards/${d.slug}/data.ts.`,
    categories: ['dashboard', d.category.toLowerCase()],
    meta: { theme: d.theme, accent: d.accent, category: d.category, charts: d.charts },
  })
}
function camel(slug) {
  return slug.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())
}

items.push({
  $schema: SCHEMA_ITEM,
  name: 'charts',
  type: 'registry:component',
  title: `All ${brand.name} charts`,
  description: `Every standalone ${brand.name} chart (${chartItems.filter((c) => c.standalone).length}), data through props.`,
  registryDependencies: chartItems.filter((c) => c.standalone).map((c) => url(c.id)),
  files: [],
  categories: ['charts'],
})

/* ------------------------------------------------------------ checks -- */

// Every alias import in an item must resolve to a file in the item or in `theme`.
for (const it of items) {
  if (it.name === 'theme' || it.name === 'charts') continue
  const have = new Set([...it.files.map((f) => f.path.replace(`registry/${HOME}/`, '')), ...baseSet].map((p) => aliasOf(p)))
  for (const f of it.files)
    for (const m of f.content.matchAll(/from\s*['"](@\/components\/[^'"]+)['"]/g))
      if (!have.has(m[1])) throw new Error(`${it.name}: ${f.path} imports ${m[1]}, which the item does not ship`)
}
// npm names only (the theme's may be a local `name@file:` spec while testing).
for (const it of items)
  for (const d of it.dependencies ?? [])
    if (!/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(@\S+)?$/.test(d)) throw new Error(`${it.name}: invalid dependency "${d}"`)
const names = items.map((i) => i.name)
const dup = names.filter((n, i) => names.indexOf(n) !== i)
if (dup.length) throw new Error(`Duplicate registry item names: ${dup.join(', ')}`)

/* ------------------------------------------------------------- write -- */

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
for (const it of items) writeFileSync(join(OUT, `${it.name}.json`), JSON.stringify(it, null, 2) + '\n')
const index = {
  $schema: SCHEMA_REGISTRY,
  name: brand.id,
  homepage: brand.site,
  items: items.map(({ $schema: _schema, ...it }) => ({ ...it, files: it.files.map(({ content: _content, ...f }) => f) })),
}
writeFileSync(join(OUT, 'registry.json'), JSON.stringify(index, null, 2) + '\n')

/* ---------------------------------------------------------- llms.txt -- */

// One plain-text page an AI assistant can read to learn the whole library (llmstxt.org).
const site = brand.site
const standalone = manifest.charts.filter((c) => c.standalone)
const bespoke = manifest.charts.filter((c) => !c.standalone)
const llms = [
  `# ${brand.name}`,
  '',
  `> Hand-drawn React charts in plain SVG (no chart library), light and dark, MIT. ${standalone.length} reusable charts, ${bespoke.length} dashboard-specific charts and ${catalog.dashboards.length} complete example dashboards. Install from npm (\`${brand.npm}\`), with the shadcn CLI, or through the MCP server (\`${brand.mcpNpm}\`).`,
  '',
  '## Install',
  '',
  `- npm: \`npm i ${brand.npm}\`; \`import '${brand.npm}/styles.css'\` (or \`@import '${brand.npm}/tailwind.css';\` after Tailwind v4); \`import { ThemeScope, LineChart } from '${brand.npm}'\`. Every chart must render inside \`<ThemeScope theme="light"|"dark" accent="#hex">\`.`,
  `- shadcn: \`npx shadcn@latest add ${site}/r/<id>.json\` copies one chart (ids below) into components/klar/. Dashboards: \`${site}/r/dashboard-<slug>.json\`. Index: ${site}/r/registry.json`,
  `- MCP: \`claude mcp add ${brand.id} -- npx -y ${brand.mcpNpm}\` (tools: list_charts, get_chart, install_chart, list_dashboards, get_dashboard, install_dashboards, search).`,
  '',
  '## Docs',
  '',
  `- [Docs](${site}/docs): npm, shadcn, theming, Next.js, export`,
  `- [Use with AI](${site}/mcp): MCP setup for every tool`,
  `- [Chart atlas](${site}/charts): every chart live, with props and usage`,
  `- [llms-full.txt](${site}/llms-full.txt): this file plus setup and every chart's props, data types and usage in one document`,
  '',
  '## Charts (npm export · registry id)',
  '',
  ...standalone.map((c) => `- [${c.name}](${site}/charts/c/${c.id}.md): \`${c.exportName}\` · \`${c.id}\`. ${c.description}`),
  '',
  '## Dashboards',
  '',
  ...catalog.dashboards.map((d) => `- [${d.product} · ${d.title}](${site}/d/${d.slug}): \`dashboard-${d.slug}\`. ${d.summary}`),
  '',
  '## Optional',
  '',
  ...bespoke.map((c) => `- [${c.name}](${site}/charts/c/${c.id}.md): \`${c.id}\`, source only (from the ${c.product?.name} dashboard). ${c.description}`),
  '',
].join('\n')
writeFileSync(join(ROOT, 'public/llms.txt'), llms)

const n = (t) => items.filter((i) => i.type === t).length
const kb = Math.round(items.reduce((a, i) => a + JSON.stringify(i).length, 0) / 1024)
console.log(`✓ registry: ${items.length} items (${n('registry:component')} components, ${n('registry:block')} dashboards) → public/r (${kb} kB), base ${BASE_URL}`)
