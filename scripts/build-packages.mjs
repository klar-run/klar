// Builds the distributable Klar packages from the app's source:
//   packages/folio-mcp/                 MCP server (npm package)
//   packages/folio-skill/klar/  Agent skill folder (+ zip in dist-packages/)
// Run: npm run build:packages   (re-run after changing any chart, dashboard or kit file)
//
// Steps: 1. chart manifest from the live atlas catalog (scripts/chart-manifest.ts, run through
// vitest so `@/` and TSX resolve)  2. dashboard catalog from the registry  3. copy the kit, the
// installer and the docs into both packages.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, relative } from 'node:path'
import { brand } from '../brand.config.mjs'

const SRC = 'src'
const MANIFEST_TMP = 'node_modules/.cache/klar/charts.json'
const SHARED = 'packages/shared'
const MCP = 'packages/folio-mcp'
const SKILL = 'packages/folio-skill/klar'

/* ----------------------------------------------------- chart manifest -- */

rmSync(MANIFEST_TMP, { force: true })
try {
  execFileSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.manifest.config.ts'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FOLIO_MANIFEST_OUT: MANIFEST_TMP },
  })
} catch (e) {
  console.error(String(e.stdout ?? '') + String(e.stderr ?? ''))
  throw new Error('Chart manifest generation failed (scripts/chart-manifest.ts). See the output above.')
}
const manifest = JSON.parse(readFileSync(MANIFEST_TMP, 'utf8'))
// A chart can only be installed if every file it needs ships in the kit.
const inKit = (f) => /^(klar\.css$|lib\/|components\/|dashboards\/)/.test(f) && existsSync(join(SRC, f))
const dropped = manifest.charts.filter((c) => !c.files.length || !c.files.every(inKit))
if (dropped.length) {
  console.warn(`! ${dropped.length} chart(s) left out of the manifest (file missing, or it imports files outside the kit):`)
  for (const c of dropped) console.warn(`    ${c.id}: ${c.files.filter((f) => !inKit(f)).join(', ') || 'component file not found'}`)
  manifest.charts = manifest.charts.filter((c) => !dropped.includes(c))
  manifest.count = manifest.charts.length
}

/* ------------------------------------------------------------ catalog -- */

const registry = readFileSync(join(SRC, 'dashboards/registry.ts'), 'utf8')
const field = (block, name) => block.match(new RegExp(`${name}: '((?:[^'\\\\]|\\\\.)*)'`))?.[1]?.replace(/\\'/g, "'")
const dashboards = registry
  .split(/\n\s*d\(\n/)
  .slice(1)
  .map((block) => ({
    slug: field(block, 'slug'),
    product: field(block, 'product'),
    title: field(block, 'title'),
    summary: field(block, 'summary'),
    category: field(block, 'category'),
    theme: field(block, 'theme'),
    accent: field(block, 'accent'),
    highlights: [...(block.match(/highlights: \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([^']*)'/g)].map((m) => m[1]),
  }))

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}
const lines = (p) => readFileSync(p, 'utf8').split('\n').length
const exportsOf = (p) =>
  [...readFileSync(p, 'utf8').matchAll(/export (?:function|const|interface|type) ([A-Za-z0-9_]+)/g)].map((m) => m[1])

for (const d of dashboards) {
  const dir = join(SRC, 'dashboards', d.slug)
  const files = walk(dir)
  d.files = files.map((f) => ({ path: `dashboards/${d.slug}/${relative(dir, f)}`, lines: lines(f) }))
  d.lines = d.files.reduce((a, f) => a + f.lines, 0)
  const imports = new Set()
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/from '@\/([^']+)'/g)) imports.add(m[1])
  d.kitImports = [...imports].sort()
  // Local modules other than index/data are usually the bespoke charts.
  d.bespoke = files
    .map((f) => relative(dir, f))
    .filter((f) => !/^(index|data|context|ui)\.tsx?$/.test(f))
    .map((f) => ({ file: f, exports: exportsOf(join(dir, f)) }))
  // Chart ids from the manifest, so one of a dashboard's charts can be installed on its own.
  d.charts = manifest.charts.filter((c) => c.product?.slug === d.slug).map((c) => c.id)
}

const kitModules = ['components/ui', 'components/shell', 'components/charts', 'lib'].map((m) => ({
  module: m,
  files: walk(join(SRC, m)).map((f) => ({ path: relative(SRC, f), lines: lines(f), exports: exportsOf(f) })),
}))

const standalone = manifest.charts.filter((c) => c.standalone).length
const catalog = {
  name: brand.name,
  // How to get the same charts without copying files (npm) or through the shadcn CLI; shown by get_chart.
  brand: { name: brand.name, npm: brand.npm, site: brand.site, namespace: brand.namespace, mcpNpm: brand.mcpNpm },
  description: `${manifest.charts.length} hand-drawn React + Tailwind v4 charts (${standalone} reusable, ${manifest.charts.length - standalone} bespoke to a dashboard) and ${dashboards.length} complete example dashboards built from them, with a shared kit of shell and UI components. No chart library.`,
  dashboards,
  kit: kitModules,
}

/* ------------------------------------------------------------ writers -- */

function writeKit(dest) {
  rmSync(dest, { recursive: true, force: true })
  mkdirSync(dest, { recursive: true })
  cpSync(join(SRC, 'klar.css'), join(dest, 'klar.css'))
  cpSync(join(SRC, 'lib'), join(dest, 'lib'), { recursive: true })
  for (const m of ['ui', 'shell', 'charts']) cpSync(join(SRC, 'components', m), join(dest, 'components', m), { recursive: true })
  cpSync(join(SRC, 'components/ThemeScope.tsx'), join(dest, 'components/ThemeScope.tsx'))
  for (const d of dashboards) cpSync(join(SRC, 'dashboards', d.slug), join(dest, 'dashboards', d.slug), { recursive: true })
  mkdirSync(join(dest, 'previews'), { recursive: true })
  for (const d of dashboards)
    for (const t of ['light', 'dark']) {
      const p = `public/previews/${d.slug}-${t}-sm.jpg`
      if (existsSync(p)) cpSync(p, join(dest, 'previews', `${d.slug}-${t}.jpg`))
    }
  writeFileSync(join(dest, 'catalog.json'), JSON.stringify(catalog, null, 2))
  writeFileSync(join(dest, 'charts.json'), JSON.stringify(manifest, null, 1))
}

const cell = (t) => String(t).replace(/\|/g, '\\|')
function chartsMarkdown() {
  const order = ['basic', 'kit', 'finance', 'science', 'bi', 'tech', 'dashboard']
  const groups = order.map((c) => [c, manifest.charts.filter((x) => x.collection === c)]).filter(([, list]) => list.length)
  const table = (list, bespoke) =>
    `| Id | Chart | ${bespoke ? 'Dashboard' : 'Component'} | Kind | Tags |\n|---|---|---|---|---|\n` +
    list.map((c) => `| \`${c.id}\` | ${cell(c.name)} | ${bespoke ? c.product.name : `\`${c.exportName}\``} | ${c.kindLabel} | ${cell(c.tags.slice(0, 8).join(', '))} |`).join('\n')
  return (
    `## Charts (${manifest.charts.length})\n\n` +
    `Install any of them on its own: \`node scripts/install.mjs --project . --charts <id>[,<id>…]\` ` +
    `(MCP: \`install_chart\`). Props, data types and a usage example: \`node scripts/install.mjs --chart-info <id>\` (MCP: \`get_chart\`).\n\n` +
    groups
      .map(([c, list]) =>
        c === 'dashboard'
          ? `### Bespoke dashboard charts (${list.length})\n\nDrawn for one dashboard; most read that dashboard's \`data.ts\`, which is installed with them.\n\n${table(list, true)}\n`
          : `### ${manifest.collections[c] ?? c} (${list.length})\n\nStandalone: data comes in through props.\n\n${table(list, false)}\n`,
      )
      .join('\n')
  )
}

function catalogMarkdown() {
  const rows = dashboards.map(
    (d) => `| \`${d.slug}\` | ${d.product} · ${d.title} | ${d.category} | ${d.theme} | ${d.highlights.join(', ')} |`,
  )
  const detail = dashboards.map(
    (d) =>
      `### ${d.product} · ${d.title} (\`${d.slug}\`)\n\n${d.summary}\n\n` +
      `- Default theme: ${d.theme}; accent \`${d.accent}\`\n` +
      `- Signature visuals: ${d.highlights.join(', ')}\n` +
      `- Files (${d.lines} lines): ${d.files.map((f) => `\`${f.path}\``).join(', ')}\n` +
      `- Bespoke modules: ${d.bespoke.map((b) => `\`${b.file}\` (${b.exports.join(', ') || 'default'})`).join('; ') || 'inline in index.tsx'}\n` +
      `- Charts you can install on their own: ${d.charts.map((c) => `\`${c}\``).join(', ') || 'none listed'}\n` +
      `- Previews: \`kit/previews/${d.slug}-light.jpg\`, \`kit/previews/${d.slug}-dark.jpg\`\n`,
  )
  const kit = kitModules.map(
    (m) => `### \`${m.module}\`\n\n` + m.files.map((f) => `- \`${f.path}\`: ${f.exports.join(', ')}`).join('\n') + '\n',
  )
  return (
    `# Klar catalog\n\n${catalog.description}\n\n${chartsMarkdown()}\n` +
    `## Dashboards (${dashboards.length})\n\n| Slug | Dashboard | Category | Theme | Signature visuals |\n|---|---|---|---|---|\n${rows.join('\n')}\n\n${detail.join('\n')}\n## Kit modules\n\n${kit.join('\n')}`
  )
}

/* ---------------------------------------------------------------- MCP -- */

writeKit(join(MCP, 'kit'))
{
  const pkgPath = join(MCP, 'package.json')
  const mcpPkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  mcpPkg.name = brand.mcpNpm
  mcpPkg.version = brand.version
  mcpPkg.bin = { [brand.mcpNpm]: 'server.mjs' }
  mcpPkg.description = `MCP server for ${brand.name}: lets your coding assistant search 110 hand-drawn React charts and 12 example dashboards, pick one for your data and install it into your project.`
  mcpPkg.keywords = ['mcp', 'mcp-server', 'react', 'charts', 'svg', 'tailwindcss', 'shadcn', 'dashboard', 'data-visualization', 'claude', 'cursor']
  mcpPkg.homepage = `${brand.site}/mcp`
  // Official MCP Registry: the npm package must name the server, and server.json describes it.
  mcpPkg.mcpName = brand.mcpName
  const serverJson = {
    $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
    name: brand.mcpName,
    title: `${brand.name} charts`,
    description: 'Search, pick and install 110 hand-drawn React SVG charts and 12 dashboards into your app.',
    websiteUrl: `${brand.site}/mcp`,
    repository: { url: brand.repo, source: 'github' },
    version: brand.version,
    packages: [{ registryType: 'npm', identifier: brand.mcpNpm, version: brand.version, transport: { type: 'stdio' } }],
  }
  if (serverJson.description.length > 100) throw new Error('server.json description must be at most 100 characters')
  writeFileSync(join(MCP, 'server.json'), JSON.stringify(serverJson, null, 2) + '\n')
  mcpPkg.repository = { type: 'git', url: `git+${brand.repo}.git` }
  writeFileSync(pkgPath, JSON.stringify(mcpPkg, null, 2) + '\n')
}
for (const f of ['install.mjs', 'catalog.mjs']) cpSync(join(SHARED, f), join(MCP, f))
mkdirSync(join(MCP, 'docs'), { recursive: true })
for (const f of ['setup.md', 'guide.md', 'charts.md']) cpSync(join(SHARED, f), join(MCP, 'docs', f))
writeFileSync(join(MCP, 'docs', 'catalog.md'), catalogMarkdown())

/* -------------------------------------------------------------- skill -- */

writeKit(join(SKILL, 'kit'))
mkdirSync(join(SKILL, 'scripts'), { recursive: true })
for (const f of ['install.mjs', 'catalog.mjs']) cpSync(join(SHARED, f), join(SKILL, 'scripts', f))
mkdirSync(join(SKILL, 'references'), { recursive: true })
for (const f of ['setup.md', 'guide.md', 'charts.md']) cpSync(join(SHARED, f), join(SKILL, 'references', f))
writeFileSync(join(SKILL, 'references', 'catalog.md'), catalogMarkdown())

mkdirSync('dist-packages', { recursive: true })
rmSync('dist-packages/klar-skill.zip', { force: true })
// The zip is a convenience download; build machines without `zip` (e.g. CI) skip it.
let zipped = true
try {
  execFileSync('zip', ['-qr', '../../../dist-packages/klar-skill.zip', '.'], { cwd: SKILL, stdio: 'ignore' })
} catch {
  zipped = false
  console.warn('! zip not available: skipped dist-packages/klar-skill.zip')
}

const size = (p) => execFileSync('du', ['-sh', p]).toString().split('\t')[0]
console.log(`✓ ${manifest.charts.length} charts (${standalone} standalone, ${manifest.charts.length - standalone} bespoke), ${dashboards.length} dashboards, ${kitModules.reduce((a, m) => a + m.files.length, 0)} kit files`)
console.log(`  MCP server   ${MCP}  (${size(MCP + '/kit')} kit)`)
console.log(`  Skill        ${SKILL}  (${size(SKILL)})`)
if (zipped) console.log(`  Skill zip    dist-packages/klar-skill.zip  (${size('dist-packages/klar-skill.zip')})`)
