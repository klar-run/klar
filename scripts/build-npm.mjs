// Builds the importable npm package of the charts into packages/charts/.
//
//   npm run build:npm
//
// Output (packages/charts/):
//   dist/**/*.js      ESM, one file per source module (tree-shakes per chart), 'use client' banner
//   dist/**/*.d.ts    types, with the app's `@/` alias rewritten to relative paths
//   dist/theme.css    design tokens + utilities for projects that run Tailwind CSS v4
//   dist/tailwind.css theme.css + @source, so Tailwind generates the classes the charts use
//   dist/styles.css   precompiled stylesheet for projects WITHOUT Tailwind (no global reset)
//   package.json, README.md, LICENSE
//
// Names and version come from brand.config.mjs.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { brand } from '../brand.config.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const PKG = join(ROOT, 'packages/charts')
const DIST = join(PKG, 'dist')
const TYPES_TMP = join(ROOT, 'node_modules/.cache/klar/types')
const require = createRequire(import.meta.url)
const rootPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

const walk = (dir) =>
  existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)])) : []
const run = (cmd, args, env = {}) =>
  execFileSync(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...env } })

/* ----------------------------------------------------------------- JS -- */

run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--config', 'scripts/vite.lib.config.mjs', '--logLevel', 'warn'], {
  FOLIO_LIB_OUT: DIST,
})

/* -------------------------------------------------------------- types -- */

rmSync(TYPES_TMP, { recursive: true, force: true })
run(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.pkg.json'])
for (const f of walk(TYPES_TMP)) {
  if (!f.endsWith('.d.ts')) continue
  const rel = relative(TYPES_TMP, f)
  const fromDir = posix.dirname(rel.split('\\').join('/'))
  const src = readFileSync(f, 'utf8').replace(/(from\s+|import\()(['"])@\/([^'"]+)\2/g, (_, kw, q, target) => {
    let p = posix.relative(fromDir, target)
    if (!p.startsWith('.')) p = './' + p
    return `${kw}${q}${p}${q}`
  })
  // Relative imports in declarations need explicit extensions for `moduleResolution: node16`.
  const withExt = src.replace(/(from\s+|import\()(['"])(\.{1,2}\/[^'"]+?)\2/g, (m, kw, q, p) =>
    /\.(js|d\.ts|json)$/.test(p) ? m : `${kw}${q}${existsSync(join(dirname(f), p + '.d.ts')) ? p + '.js' : p + '/index.js'}${q}`,
  )
  const out = join(DIST, rel)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, withExt)
}
if (walk(TYPES_TMP).filter((f) => f.endsWith('.d.ts')).length < 50) throw new Error(`tsc emitted almost no declarations into ${TYPES_TMP}; check declarationDir in tsconfig.pkg.json`)
const leftover = walk(DIST).filter((f) => f.endsWith('.d.ts') && /from ['"]@\//.test(readFileSync(f, 'utf8')))
if (leftover.length) throw new Error(`Unresolved @/ imports in types: ${leftover.join(', ')}`)
// Every relative import in the emitted JS and types must point at a file that ships.
for (const f of walk(DIST).filter((x) => /\.(js|d\.ts)$/.test(x))) {
  for (const m of readFileSync(f, 'utf8').matchAll(/(?:from\s+|import\()['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const target = join(dirname(f), m[1])
    const candidates = f.endsWith('.d.ts') ? [target.replace(/\.js$/, '.d.ts')] : [target]
    if (!candidates.some(existsSync)) throw new Error(`${relative(DIST, f)} imports ${m[1]}, which is not in the package`)
  }
}

/* ---------------------------------------------------------------- CSS -- */

const FONT_IMPORT = "@import '@fontsource-variable/inter';"
const folioCss = readFileSync(join(ROOT, 'src/klar.css'), 'utf8')
if (!folioCss.includes(FONT_IMPORT)) throw new Error('src/klar.css no longer imports the font the way build-npm expects')
const header = (what) => `/* ${brand.name} charts ${brand.version} · ${what} · ${brand.license} */\n`
const themeCss = folioCss.replace(/^\/\*[\s\S]*?\*\/\n/, '')

writeFileSync(
  join(DIST, 'theme.css'),
  header('tokens for Tailwind CSS v4 projects') +
    `/*\n * In your main stylesheet, after Tailwind:\n *   @import 'tailwindcss';\n *   @import '${brand.npm}/tailwind.css';\n * (tailwind.css = this file + @source, so the chart classes are generated.)\n */\n` +
    themeCss,
)
writeFileSync(
  join(DIST, 'tailwind.css'),
  header('Tailwind CSS v4 entry') + `@import './theme.css';\n@source './components';\n@source './lib';\n`,
)

// Precompiled stylesheet: Tailwind theme + utilities (no preflight, so it never resets the host
// page) and a reset scoped to `.${brand.id}`, so charts look right in a project without Tailwind.
const { compile, optimize } = await import(require.resolve('@tailwindcss/node', { paths: [ROOT] }))
const { Scanner } = await import(require.resolve('@tailwindcss/oxide', { paths: [ROOT] }))
const SCOPED_RESET = `
@layer base {
  .klar, .klar *, .klar ::before, .klar ::after { box-sizing: border-box; margin: 0; padding: 0; border: 0 solid; }
  .klar :where(h1, h2, h3, h4, h5, h6) { font-size: inherit; font-weight: inherit; }
  .klar :where(ol, ul, menu) { list-style: none; }
  .klar :where(img, svg, video, canvas) { display: block; vertical-align: middle; }
  .klar :where(img, video) { max-width: 100%; height: auto; }
  .klar :where(button, input, select, textarea) { font: inherit; color: inherit; background-color: transparent; border-radius: 0; letter-spacing: inherit; }
  .klar :where(table) { border-collapse: collapse; text-indent: 0; border-color: inherit; }
}
`
const input =
  `@layer theme, base, components, utilities;\n` +
  `@import 'tailwindcss/theme.css' layer(theme);\n` +
  `@import 'tailwindcss/utilities.css' layer(utilities);\n` +
  SCOPED_RESET +
  themeCss.replace(FONT_IMPORT, '')
const compiler = await compile(input, { base: ROOT, onDependency: () => {} })
const scanner = new Scanner({ sources: [{ base: join(DIST), pattern: '**/*.js', negated: false }] })
const candidates = scanner.scan()
const built = compiler.build(candidates)
const { code } = optimize(built, { minify: false })
writeFileSync(
  join(DIST, 'styles.css'),
  header('precompiled, for projects without Tailwind') + `${FONT_IMPORT.replace(/'/g, '"')}\n` + code,
)
if (!code.includes('.text-fg-3') || !code.includes('--surface-2:')) throw new Error('styles.css looks incomplete')

// Lets `import '<pkg>/styles.css'` type-check without bundler-specific declarations.
writeFileSync(join(DIST, 'css.d.ts'), 'export {}\n')

/* ------------------------------------------------------- package.json -- */

const deps = (names) => Object.fromEntries(names.map((n) => [n, rootPkg.dependencies[n]]))
const pkg = {
  name: brand.npm,
  version: brand.version,
  description: `${brand.name}: hand-drawn React charts in plain SVG. Line, bar, candlestick, Kaplan–Meier, volcano, PCA biplot, SPC control chart, IBCS variance, flame graph, Sankey and 70+ more. Zero chart-library dependencies, light and dark, accessible, tree-shakeable.`,
  license: brand.license,
  type: 'module',
  sideEffects: ['**/*.css'],
  main: './dist/index.js',
  module: './dist/index.js',
  types: './dist/index.d.ts',
  exports: {
    '.': { types: './dist/index.d.ts', import: './dist/index.js', default: './dist/index.js' },
    './styles.css': { types: './dist/css.d.ts', default: './dist/styles.css' },
    './tailwind.css': { types: './dist/css.d.ts', default: './dist/tailwind.css' },
    './theme.css': { types: './dist/css.d.ts', default: './dist/theme.css' },
    './package.json': './package.json',
  },
  files: ['dist', 'README.md', 'LICENSE'],
  homepage: brand.site,
  repository: { type: 'git', url: `git+${brand.repo}.git` },
  bugs: { url: `${brand.repo}/issues`, email: brand.contact },
  author: { name: brand.name, email: brand.contact, url: brand.site },
  keywords: [
    'react', 'charts', 'chart', 'svg', 'data-visualization', 'dataviz', 'dashboard', 'tailwind', 'tailwindcss',
    'shadcn', 'candlestick', 'sankey', 'kaplan-meier', 'flame-graph', 'heatmap', 'treemap', 'line-chart',
    'bar-chart', 'recharts-alternative', 'mcp',
  ],
  peerDependencies: { react: '>=18.3', 'react-dom': '>=18.3' },
  dependencies: deps(['clsx', 'tailwind-merge', 'lucide-react', '@fontsource-variable/inter']),
  engines: { node: '>=18' },
}
writeFileSync(join(PKG, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
cpSync(join(ROOT, 'LICENSE'), join(PKG, 'LICENSE'))

// Every standalone chart in the manifest must be importable from the package.
const exported = new Set(
  [...readFileSync(join(DIST, 'index.js'), 'utf8').matchAll(/export\s*\{([^}]*)\}/g)].flatMap((m) => m[1].split(',').map((n) => n.trim().split(/\s+as\s+/).pop())),
)
const manifestPath = join(ROOT, 'packages/folio-mcp/kit/charts.json')
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null
const standalone = manifest ? manifest.charts.filter((c) => c.standalone) : []
const missing = standalone.filter((c) => !exported.has(c.exportName))
if (missing.length) throw new Error(`Not exported from the package: ${missing.map((c) => c.exportName).join(', ')}`)

function chartsTable() {
  if (!manifest) return '_Run `npm run build:packages` first to list the charts._'
  const order = ['basic', 'kit', 'finance', 'science', 'bi', 'tech']
  const cell = (t) => String(t).replace(/\|/g, '\\|').replace(/\s+/g, ' ')
  return order
    .map((col) => {
      const list = standalone.filter((c) => c.collection === col)
      if (!list.length) return ''
      return (
        `### ${manifest.collections[col] ?? col}\n\n| Component | Shows |\n|---|---|\n` +
        list.map((c) => `| [\`${c.exportName}\`](${brand.site}/charts/c/${c.id}) | ${cell(c.description)} |`).join('\n') + '\n'
      )
    })
    .filter(Boolean)
    .join('\n')
}

// README is hand-written (docs/npm-readme.md) with {{tokens}} for the brand.
const tokens = { ...brand, charts: chartsTable(), standaloneCount: Math.max(0, standalone.length - 8) }
const readme = readFileSync(join(ROOT, 'docs/npm-readme.md'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => String(tokens[k] ?? `{{${k}}}`))
writeFileSync(join(PKG, 'README.md'), readme)

const js = walk(DIST).filter((f) => f.endsWith('.js'))
const dts = walk(DIST).filter((f) => f.endsWith('.d.ts'))
const kb = (f) => (statSync(f).size / 1024).toFixed(0)
console.log(`✓ ${brand.npm}@${brand.version}: ${js.length} modules, ${dts.length} type files, styles.css ${kb(join(DIST, 'styles.css'))} kB`)
