// Klar installer: copies single charts, the whole kit and/or dashboards into a project.
// Shared by the MCP server and the skill. No dependencies beyond Node ≥ 18.
//
// CLI:
//   node install.mjs --project <dir> --charts candlestick,kaplan-meier     one or more charts, only the files they need
//   node install.mjs --project <dir> --dashboards orbit,halo | all         whole dashboards (with the kit)
//   node install.mjs --project <dir>                                       the kit only
//     [--target src/klar] [--kit | --no-kit] [--overwrite] [--dry-run]
//   node install.mjs --list-charts [--query "survival"] [--tag funnel] [--collection finance] [--kind flow] [--standalone]
//   node install.mjs --chart-info <id>          props, data types, usage and files of one chart
//   node install.mjs --list-tags                tags, kinds and collections with counts
//   node install.mjs --list [--query "freight"] dashboards
//   node install.mjs --search "<words>"         charts and dashboards together

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  chartHome,
  chartImport,
  chartLines,
  chartUsage,
  describeChart,
  findKitDir,
  loadCatalog,
  loadCharts,
  resolveChart,
  resolveDashboard,
  searchAll,
  searchCharts,
  searchDashboards,
  tagCounts,
} from './catalog.mjs'

export { findKitDir, loadCatalog, loadCharts }

/** npm packages the kit imports, with the versions it was built against. */
export const REQUIRED_PACKAGES = {
  react: '^19.0.0',
  'react-dom': '^19.0.0',
  'lucide-react': '^1.82.0',
  clsx: '^2.1.1',
  'tailwind-merge': '^3.7.1',
  '@fontsource-variable/inter': '^5.3.0',
  tailwindcss: '^4.1.0',
}
/** Needed by any Klar file, whatever it imports. */
const BASE_PACKAGES = ['react', 'react-dom', 'tailwindcss', '@fontsource-variable/inter']
export const packageSpec = (n) => (REQUIRED_PACKAGES[n] ? `${n}@${REQUIRED_PACKAGES[n]}` : n)

const KIT_PATHS = ['klar.css', 'lib', 'components']
const STATE_FILE = 'klar.json'
const CODE = /\.(tsx?|jsx?|mjs)$/
const toPosix = (p) => p.split(sep).join('/')

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walk(p))
    else out.push(p)
  }
  return out
}

/** Turn `@/x/y` imports into paths relative to the file's new home inside `root`. */
export function rewriteImports(source, fileRelToRoot) {
  const fromDir = dirname(fileRelToRoot)
  return source.replace(/(['"])@\/([^'"]+)\1/g, (_m, q, target) => {
    let rel = relative(fromDir, target).split(sep).join('/')
    if (!rel.startsWith('.')) rel = './' + rel
    return q + rel + q
  })
}

const RE_EXPORT = /^[ \t]*export\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*(['"])([^'"]+)\1;?[ \t]*\r?\n?/gm

/**
 * Drop the re-export lines of a barrel file whose target module is not installed.
 * `has(base)` answers whether a root-relative module path (no extension) exists.
 * A single chart can then import from `components/ui` without the whole UI kit being present.
 */
export function pruneBarrel(source, fileRelToRoot, has) {
  const dir = posix.dirname(toPosix(fileRelToRoot))
  const out = source.replace(RE_EXPORT, (stmt, _q, spec) => {
    const base = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? posix.normalize(posix.join(dir, spec)) : null
    return base === null || has(base) ? stmt : ''
  })
  return /^[ \t]*(export|import)\b/m.test(out) ? out : (out.trim() ? out.trimEnd() + '\n' : '') + 'export {}\n'
}

function findProjectRoot(start) {
  let dir = resolve(start)
  while (true) {
    if (existsSync(join(dir, 'package.json'))) return dir
    const up = dirname(dir)
    if (up === dir) return null
    dir = up
  }
}

function camel(slug) {
  return slug.replace(/(^|-)([a-z])/g, (_m, _d, c) => c.toUpperCase())
}

const didYouMean = (list, label) => (list.length ? ` Did you mean: ${list.map(label).join(', ')}?` : '')

/** Resolve chart references (ids, short ids, export names) or throw with suggestions. */
export function resolveCharts(manifest, refs) {
  const out = []
  const bad = []
  for (const ref of refs) {
    const { chart, candidates } = resolveChart(manifest, ref)
    if (chart) out.push(chart)
    else bad.push(`"${ref}"${candidates.length ? ` (did you mean: ${candidates.map((c) => c.id).join(', ')}?)` : ''}`)
  }
  if (bad.length) throw new Error(`Unknown chart(s): ${bad.join('; ')}. Use list_charts (or --list-charts) to see every chart id.`)
  return [...new Map(out.map((c) => [c.id, c])).values()]
}

/** Resolve dashboard references (slugs, product names, descriptions) or throw with suggestions. */
export function resolveDashboards(catalog, refs) {
  const known = catalog.dashboards.map((d) => d.slug)
  if (refs.includes('all')) return known
  const out = []
  const bad = []
  for (const ref of refs) {
    const { dashboard, candidates } = resolveDashboard(catalog, ref)
    if (dashboard) out.push(dashboard.slug)
    else bad.push(ref + (candidates.length ? ` (did you mean: ${candidates.map((d) => d.slug).join(', ')}?)` : ''))
  }
  if (bad.length) throw new Error(`Unknown dashboard(s): ${bad.join(', ')}. Available: ${known.join(', ')}`)
  return [...new Set(out)]
}

/**
 * Copy files into `<project>/<target>`. Returns a structured report.
 *
 * - `charts`: chart ids. Each brings only the files it imports (plus klar.css and ThemeScope).
 * - `dashboards`: dashboard slugs or names, or ['all'].
 * - `kit`: copy the whole shared kit. Defaults to true, except when only charts are requested.
 * Existing files are skipped unless `overwrite` is set.
 */
export function install({
  project = process.cwd(),
  target = 'src/klar',
  dashboards = [],
  charts = [],
  kit,
  overwrite = false,
  dryRun = false,
  kitDir = findKitDir(),
} = {}) {
  const catalog = loadCatalog(kitDir)
  const manifest = loadCharts(kitDir)
  const known = new Map(catalog.dashboards.map((d) => [d.slug, d]))
  const wanted = resolveDashboards(catalog, dashboards)
  const wantedCharts = resolveCharts(manifest, charts)
  const withKit = kit ?? !(wantedCharts.length && !wanted.length)

  const projectDir = resolve(project)
  const root = resolve(projectDir, target)
  const written = []
  const skipped = []
  const updated = []
  const warnings = []

  // Everything to copy, as kit-relative posix paths.
  const sources = new Set()
  if (withKit) for (const p of KIT_PATHS) {
    const abs = join(kitDir, p)
    for (const f of statSync(abs).isDirectory() ? walk(abs) : [abs]) sources.add(toPosix(relative(kitDir, f)))
  }
  for (const slug of wanted) for (const f of walk(join(kitDir, 'dashboards', slug))) sources.add(toPosix(relative(kitDir, f)))
  for (const c of wantedCharts) for (const f of c.files) sources.add(f)

  const barrels = new Set(manifest.barrels ?? [])
  const read = (rel) => {
    const body = readFileSync(join(kitDir, rel), 'utf8')
    return CODE.test(rel) ? rewriteImports(body, rel) : body
  }
  const write = (rel, body) => {
    if (dryRun) return
    const dest = join(root, rel)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, body)
  }

  for (const rel of [...sources].sort()) {
    if (barrels.has(rel)) continue // handled below
    if (existsSync(join(root, rel)) && !overwrite) {
      skipped.push(rel)
      continue
    }
    write(rel, read(rel))
    written.push(rel)
  }

  // Barrels (index files that only re-export): keep the lines whose modules are installed.
  // They are regenerated on every run, so a later full-kit install restores the full file.
  const planned = new Set([...sources])
  const has = (base) =>
    ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx'].some((e) => {
      const p = base + e
      if (planned.has(p)) return true
      const abs = join(root, p)
      return existsSync(abs) && statSync(abs).isFile()
    })
  for (const rel of [...barrels].sort()) {
    const dest = join(root, rel)
    const exists = existsSync(dest)
    if (!sources.has(rel) && !exists) continue
    const full = read(rel)
    const next = pruneBarrel(full, rel, has)
    if (!exists) {
      write(rel, next)
      written.push(rel)
      continue
    }
    const current = readFileSync(dest, 'utf8')
    if (current === next) {
      if (sources.has(rel)) (overwrite ? written : skipped).push(rel) // identical either way
      continue
    }
    const ours = new Set([...full.split('\n'), 'export {}'].map((l) => l.trim()))
    const generated = current.split('\n').every((l) => !l.trim() || ours.has(l.trim()))
    if (generated || overwrite) {
      write(rel, next)
      updated.push(rel)
    } else {
      skipped.push(rel)
      warnings.push(`${rel} has local edits and was left alone; make sure it re-exports the modules you import from it.`)
    }
  }

  // Remember which charts were installed one by one (klar.json), so index.ts keeps exporting them.
  const onDisk = (rel) => planned.has(rel) || existsSync(join(root, rel))
  let state = { charts: [] }
  try {
    state = { charts: [], ...JSON.parse(readFileSync(join(root, STATE_FILE), 'utf8')) }
  } catch {
    /* first install */
  }
  const byId = new Map(manifest.charts.map((c) => [c.id, c]))
  const chartIds = [...new Set([...(state.charts ?? []), ...wantedCharts.map((c) => c.id)])].filter((id) => byId.has(id) && onDisk(byId.get(id).file))
  const installedCharts = manifest.charts.filter((c) => chartIds.includes(c.id))

  // index.ts: re-export ThemeScope, every dashboard present in the target folder and the installed charts.
  const present = existsSync(join(root, 'dashboards'))
    ? readdirSync(join(root, 'dashboards')).filter((s) => known.has(s) && existsSync(join(root, 'dashboards', s, 'index.tsx')))
    : []
  const installed = [...new Set([...present, ...wanted])].sort()

  const used = new Set(['ThemeScope', 'dashboards', ...installed.map(camel)])
  const exported = new Map() // `${file}#${exportName}` → public name
  const chartExports = []
  for (const c of installedCharts) {
    const key = `${c.file}#${c.exportName}`
    if (!exported.has(key)) {
      let name = c.exportName === 'default' ? camel(c.id) : c.exportName
      if (used.has(name)) name = camel(c.product?.slug ?? c.collection) + name
      for (let i = 2; used.has(name); i++) name = `${name.replace(/\d+$/, '')}${i}`
      used.add(name)
      exported.set(key, name)
      const from = `./${c.file.replace(/\.(tsx?|jsx?)$/, '')}`
      chartExports.push(
        c.exportName === 'default'
          ? `export { default as ${name} } from '${from}'`
          : `export { ${c.exportName === name ? name : `${c.exportName} as ${name}`} } from '${from}'`,
      )
    }
  }

  const index = [
    '// Generated by the Klar installer. Safe to edit; re-running the installer rewrites it.',
    "export { ThemeScope } from './components/ThemeScope'",
    ...installed.map((s) => `export { default as ${camel(s)} } from './dashboards/${s}'`),
    ...(chartExports.length ? ['', '// Charts installed one by one', ...chartExports] : []),
    '',
    'export const dashboards = {',
    ...installed.map((s) => {
      const d = known.get(s)
      return `  ${JSON.stringify(s)}: { product: ${JSON.stringify(d.product)}, title: ${JSON.stringify(d.title)}, theme: ${JSON.stringify(d.theme)} as 'light' | 'dark', accent: ${JSON.stringify(d.accent)} },`
    }),
    '} as const',
    '',
  ].join('\n')
  if (!dryRun && (withKit || installed.length || installedCharts.length)) {
    mkdirSync(root, { recursive: true })
    writeFileSync(join(root, 'index.ts'), index)
    if (installedCharts.length) writeFileSync(join(root, STATE_FILE), JSON.stringify({ charts: installedCharts.map((c) => c.id) }, null, 2) + '\n')
  }

  // Dependency check against the nearest package.json.
  const needed = withKit || wanted.length ? Object.keys(REQUIRED_PACKAGES) : [...new Set([...BASE_PACKAGES, ...wantedCharts.flatMap((c) => c.packages ?? [])])]
  const pkgRoot = findProjectRoot(projectDir)
  let missing = needed
  if (pkgRoot) {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8'))
    const have = { ...pkg.dependencies, ...pkg.devDependencies }
    missing = missing.filter((n) => !have[n])
  }

  const targetFromProject = toPosix(relative(projectDir, root)) || '.'
  const base = `./${targetFromProject.replace(/^src\//, '')}`
  const chartReports = wantedCharts.map((c) => {
    const importName = exported.get(`${c.file}#${c.exportName}`) ?? c.exportName
    return {
      id: c.id,
      name: c.name,
      exportName: c.exportName,
      importName,
      file: `${targetFromProject}/${c.file}`,
      importLine: `import { ThemeScope, ${importName} } from '${base}'`,
      directImport: chartImport(c, base),
      usage: chartUsage(c, { as: importName, theme: c.theme, accent: c.accent }),
      standalone: c.standalone,
      ...(c.product ? { product: c.product } : {}),
      ...(c.dataFile ? { dataFile: `${targetFromProject}/${c.dataFile}` } : {}),
      files: c.files,
    }
  })

  const first = installed[0]
  const nextSteps = [
    missing.length
      ? `Install missing packages: npm install ${missing.map(packageSpec).join(' ')}` +
        (missing.includes('tailwindcss') ? ' (plus the Tailwind v4 integration for your bundler, e.g. @tailwindcss/vite or @tailwindcss/postcss)' : '')
      : 'All required packages are already in package.json.',
    `In your main Tailwind stylesheet, directly after \`@import 'tailwindcss';\`, import the kit CSS: @import '<relative path to ${targetFromProject}/klar.css>';`,
    ...chartReports.map(
      (c) =>
        `Render ${c.name} (${c.id}):\n  ${c.importLine}\n` +
        c.usage.split('\n').map((l) => '  ' + l).join('\n') +
        (c.standalone
          ? '\n  Replace the demo variable names with your own data; call get_chart (or --chart-info) for the props and data types.'
          : `\n  This chart was drawn for the ${c.product?.name} dashboard${c.dataFile ? ` and reads its data from ${c.dataFile}; edit that file (or the component) to feed it your data` : ''}.`),
    ),
    ...(first
      ? [
          `Render a dashboard inside a sized container:\n` +
            `  import { ThemeScope, ${camel(first)}, dashboards } from '${base}'\n` +
            `  <ThemeScope theme={dashboards.${first}.theme} accent={dashboards.${first}.accent} className="h-screen"><${camel(first)} /></ThemeScope>`,
        ]
      : chartReports.length
        ? []
        : ['Install a chart or a dashboard (or build your own from the kit) and render it inside <ThemeScope>.']),
    'Every component must sit inside <ThemeScope>: the design tokens only exist within its `.klar` scope.',
  ]

  return {
    root,
    target: targetFromProject,
    installed,
    charts: chartReports,
    installedCharts: installedCharts.map((c) => c.id),
    kit: withKit,
    written,
    skipped,
    updated,
    warnings,
    missingPackages: missing,
    nextSteps,
    dryRun,
  }
}

/* ------------------------------------------------------------ chart docs -- */

/** Everything about one chart as Markdown: used by get_chart and `--chart-info`. */
export function chartInfo(chart, kitDir = findKitDir(), { target = 'src/klar' } = {}) {
  const d = describeChart(chart, kitDir)
  const base = `./${target.replace(/^src\//, '')}`
  const own = chart.files.filter((f) => !f.startsWith('lib/') && f !== 'klar.css' && f !== 'components/ThemeScope.tsx')
  const hasProps = /[a-zA-Z]=/.test(chart.usage ?? '')
  const lines = [
    `# ${chart.name} (${chart.id})`,
    chart.description,
    '',
    `- Kind: ${chart.kindLabel} (${chart.kind})`,
    `- Tags: ${chart.tags.join(', ')}`,
    chart.product
      ? `- Home: bespoke chart of the ${chart.product.name} dashboard (\`${chart.product.slug}\`). Not standalone: it was drawn for that dashboard${chart.dataFile ? ` and reads its data from \`${chart.dataFile}\`, which is installed with it` : ' and takes its data through props or inline constants'}.`
      : `- Home: ${chartHome(chart)} collection. Standalone: data comes in through props.`,
    `- Component: \`${chart.exportName}\` in \`${chart.file}\``,
    chart.size ? `- Designed size: about ${chart.size.height}px tall${chart.size.minWidth ? `, at least ${chart.size.minWidth}px wide` : ''}; it fills the width of its container.` : null,
    chart.theme ? `- Shown in the atlas on the ${chart.theme} theme with accent ${chart.accent}; both themes are designed.` : null,
    '',
    d.doc ? `## What it does\n${d.doc}\n` : null,
    '## Props',
    d.props ? '```ts\n' + d.props + '\n```' : chart.standalone ? '(could not extract the props; read the file with read_file)' : 'No props: the component reads its dashboard data directly.',
    '',
    ...(d.types.length
      ? ['## Data types', '```ts', d.types.map((t) => (t.doc ? `/** ${t.doc.split('\n').join(' ')} */\n` : '') + t.text).join('\n\n').slice(0, 5000), '```', '']
      : []),
    ...(d.helpers.length ? ['## Also exported from the file', ...d.helpers.map((h) => `- \`${h.signature}\`${h.doc ? `: ${h.doc}` : ''}`), ''] : []),
    '## Usage',
    '```tsx',
    `import { ThemeScope } from '${base}'`,
    chartImport(chart, base),
    '',
    chartUsage(chart, { theme: chart.theme, accent: chart.accent }),
    '```',
    hasProps ? 'The JSX is how the Klar atlas renders it. Expressions in braces (`data={candles}`, `hollow={style === \'hollow\'}`) are the atlas\'s demo data and toggles: replace them with your own data, in the shapes listed above, and plain values.' : null,
    '',
    `## Files it needs (${chart.files.length})`,
    ...own.map((f) => `- ${f}`),
    `- shared: ${chart.files.filter((f) => !own.includes(f)).join(', ')}`,
    '',
    `npm packages: ${[...new Set([...BASE_PACKAGES, ...(chart.packages ?? [])])].join(', ')}`,
    '',
    `Install: install_chart({ project_dir, ids: ["${chart.id}"] })  ·  CLI: node install.mjs --project . --charts ${chart.id}`,
    ...otherWays(chart, kitDir),
  ]
  return lines.filter((l) => l != null).join('\n').replace(/\n{3,}/g, '\n\n')
}

/** npm import and shadcn command for a chart, when the catalogue knows the published names. */
function otherWays(chart, kitDir) {
  let b
  try {
    b = loadCatalog(kitDir).brand
  } catch {
    return []
  }
  if (!b) return []
  return [
    '',
    '## Other ways to get it',
    chart.standalone
      ? `- npm, no files copied: \`npm i ${b.npm}\`, then \`import { ThemeScope, ${chart.exportName} } from '${b.npm}'\` and import the stylesheet once (\`import '${b.npm}/styles.css'\`, or \`@import '${b.npm}/tailwind.css';\` after \`@import 'tailwindcss';\` in a Tailwind v4 project). Choose this when the user wants a dependency rather than source to edit.`
      : `- npm: not available. This chart is bespoke to a dashboard; install it as source.`,
    `- shadcn CLI: \`npx shadcn@latest add ${b.site}/r/${chart.id}.json\` (copies the source under components/klar/).`,
  ]
}

// ---------------------------------------------------------------- CLI ---
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const flag = (n) => args.includes(`--${n}`)
  const opt = (n) => {
    const i = args.indexOf(`--${n}`)
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined
  }
  const list = (n) => (opt(n) ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  try {
    if (flag('list-charts')) {
      const m = loadCharts()
      const found = searchCharts(m, { collection: opt('collection'), kind: opt('kind'), tag: opt('tag'), query: opt('query'), standaloneOnly: flag('standalone') })
      console.log(`${found.length} of ${m.charts.length} charts  (id · name · collection or dashboard · kind · tags)`)
      console.log(chartLines(found, 1e9).join('\n'))
      process.exit(0)
    }
    if (flag('chart-info')) {
      console.log(chartInfo(resolveCharts(loadCharts(), [opt('chart-info') ?? ''])[0], findKitDir(), { target: opt('target') ?? 'src/klar' }))
      process.exit(0)
    }
    if (flag('list-tags')) {
      const t = tagCounts(loadCharts())
      const row = (pairs) => pairs.map(([k, n]) => `${k} (${n})`).join(', ')
      console.log(`Collections: ${row(t.collections)}\nKinds: ${row(t.kinds)}\nDashboards with bespoke charts: ${row(t.dashboards)}\nTags: ${row(t.tags)}`)
      process.exit(0)
    }
    if (flag('search')) {
      for (const r of searchAll(loadCatalog(), loadCharts(), opt('search') ?? '')) {
        console.log(r.type === 'chart' ? `chart      ${chartLines([r.item], 1e9)[0]}` : `dashboard  ${r.item.slug} · ${r.item.product} · ${r.item.title} · ${r.item.category}`)
      }
      process.exit(0)
    }
    if (flag('list')) {
      for (const d of searchDashboards(loadCatalog(), { query: opt('query'), category: opt('category') })) console.log(`${d.slug.padEnd(11)} ${d.product} · ${d.title} (${d.theme})`)
      process.exit(0)
    }
    const report = install({
      project: opt('project') ?? process.cwd(),
      target: opt('target') ?? 'src/klar',
      dashboards: list('dashboards'),
      charts: list('charts'),
      kit: flag('no-kit') ? false : flag('kit') ? true : undefined,
      overwrite: flag('overwrite'),
      dryRun: flag('dry-run'),
    })
    console.log(`${report.dryRun ? '[dry run] ' : ''}Klar → ${report.root}`)
    console.log(`  wrote ${report.written.length + report.updated.length} files, skipped ${report.skipped.length} existing`)
    if (report.skipped.length) console.log(`  (use --overwrite to replace: ${report.skipped.slice(0, 5).join(', ')}${report.skipped.length > 5 ? ', …' : ''})`)
    if (report.charts.length) console.log(`  charts: ${report.charts.map((c) => `${c.id} → ${c.importName}`).join(', ')}`)
    console.log(`  dashboards: ${report.installed.join(', ') || 'none'}`)
    for (const w of report.warnings) console.log(`  warning: ${w}`)
    console.log('\nNext steps:\n' + report.nextSteps.map((s, i) => `${i + 1}. ${s}`).join('\n'))
  } catch (e) {
    console.error(String(e.message ?? e))
    process.exit(1)
  }
}
