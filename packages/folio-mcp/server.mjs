#!/usr/bin/env node
// Klar MCP server: find, install and wire Klar charts (and the example dashboards built from them).
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { chartLines, loadCatalog, loadCharts, resolveChart, resolveDashboard, searchAll, searchCharts, searchDashboards, tagCounts } from './catalog.mjs'
import { chartInfo, install, packageSpec } from './install.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const KIT = join(here, 'kit')
const DOCS = join(here, 'docs')
const catalog = loadCatalog(KIT)
const manifest = loadCharts(KIT)
const slugs = catalog.dashboards.map((d) => d.slug)
const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'))

const nCharts = manifest.charts.length
const nStandalone = manifest.charts.filter((c) => c.standalone).length
const collectionIds = Object.keys(manifest.collections)
const kindIds = manifest.kinds.map((k) => k.id)

const text = (t) => ({ type: 'text', text: t })
const ok = (t) => ({ content: [text(t)] })
const fail = (t) => ({ content: [text(t)], isError: true })
const dashLine = (d) => `${d.slug} · ${d.product} · ${d.title} · ${d.category} · ${d.theme}`

const server = new McpServer(
  { name: 'klar', title: 'Klar charts', version: pkg.version },
  {
    instructions: [
      `Klar is a library of ${nCharts} hand-drawn React + Tailwind v4 SVG charts (no chart library): ${nStandalone} reusable charts that take data through props (basics, finance, science, BI, tech and the shared kit) and ${nCharts - nStandalone} bespoke charts from ${slugs.length} complete example dashboards. Every chart is one component you can install on its own.`,
      'To add a chart: list_charts (no arguments returns every chart on one line each; or filter by query, tag, kind, collection) → choose → get_chart(id) for props, data types and a usage example → install_chart({ project_dir, ids }) → install the packages it reports, import klar.css after tailwindcss, render the component inside <ThemeScope>, and replace the demo data with the user\'s data.',
      'Not sure where something lives? search(query) looks through charts and dashboards together.',
      'Whole dashboards are examples built from the charts: list_dashboards → get_dashboard (slug or name; shows a preview and the ids of its charts) → install_dashboards.',
      'Always install with install_chart / install_dashboards rather than reading and retyping files: they copy exactly the files needed and rewrite imports. Use read_file only to study or adapt a file. get_guide("charts") has the full workflow.',
    ].join('\n'),
  },
)

/* --------------------------------------------------------------- charts -- */

server.registerTool(
  'list_charts',
  {
    title: 'List Klar charts',
    description:
      `Lists Klar's ${nCharts} charts, one line each: id · name · collection (or the dashboard a bespoke chart belongs to) · kind · tags. With no arguments it returns ALL of them, compact enough to scan and choose from. Filters narrow the list; "query" is a fuzzy search over names, tags and descriptions (typos and partial words are fine). Start here when the user wants a chart.`,
    inputSchema: {
      query: z.string().optional().describe('Free text, e.g. "survival curve", "funnel", "ohlc", "budget vs target"'),
      tag: z.string().optional().describe('Exact tag, e.g. "funnel", "heatmap", "sankey". See list_chart_tags'),
      kind: z.string().optional().describe(`What the chart is for: ${kindIds.join(', ')}`),
      collection: z.string().optional().describe(`${collectionIds.join(', ')}; or a dashboard slug/name (e.g. "halo") for that dashboard's bespoke charts`),
      standalone_only: z.boolean().optional().describe('Only reusable charts that take their data through props (leaves out bespoke dashboard charts)'),
      limit: z.number().int().positive().optional().describe('Maximum number of charts to return'),
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ query, tag, kind, collection, standalone_only, limit }) => {
    const filtered = !!(query || tag || kind || collection || standalone_only)
    const all = searchCharts(manifest, { query, tag, kind, collection, standaloneOnly: standalone_only })
    const found = limit ? all.slice(0, limit) : all
    if (!found.length) {
      const near = query ? searchAll(catalog, manifest, query, 5) : []
      return ok(
        `No charts match ${JSON.stringify({ query, tag, kind, collection, standalone_only })}.` +
          (near.length ? `\nClosest: ${near.map((r) => (r.type === 'chart' ? r.item.id : `${r.item.slug} (dashboard)`)).join(', ')}` : '') +
          '\nCall list_charts with no arguments for everything, or list_chart_tags for the vocabulary.',
      )
    }
    const head = filtered
      ? `${found.length}${found.length < all.length ? ` of ${all.length} matching` : ''} chart${found.length === 1 ? '' : 's'}${query ? ', best match first' : ''} (of ${nCharts}):`
      : `All ${found.length} Klar charts${found.length < all.length ? ` (first ${found.length})` : ''}. ${nStandalone} are standalone (data through props); "(bespoke)" charts belong to a dashboard.`
    return ok(
      `${head}\nid · name · collection · kind · tags\n${chartLines(found).join('\n')}\n\n` +
        'Next: get_chart({ id }) for props, data types and usage; install_chart({ project_dir, ids: [...] }) to add them to the project.',
    )
  },
)

server.registerTool(
  'get_chart',
  {
    title: 'Get one Klar chart',
    description:
      'Everything needed to use one chart: description, tags, its props (with comments) and data types taken from the component source, a usage example, the files and npm packages it needs, whether it is standalone, and for a bespoke chart the dashboard it belongs to. Accepts an id from list_charts, a short id ("candlestick"), a component name ("KaplanMeier") or a name.',
    inputSchema: {
      id: z.string().describe('Chart id, e.g. "fin-candlestick", "sci-kaplan-meier", "spend-sankey"'),
      target_dir: z.string().default('src/klar').describe('Install folder, used for the import paths in the example'),
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ id, target_dir }) => {
    const { chart, candidates } = resolveChart(manifest, id)
    if (!chart) {
      return fail(
        `No chart with id "${id}".` +
          (candidates.length ? `\nDid you mean:\n${chartLines(candidates).join('\n')}` : '') +
          '\nCall list_charts to see every id.',
      )
    }
    return ok(chartInfo(chart, KIT, { target: target_dir }))
  },
)

server.registerTool(
  'install_chart',
  {
    title: 'Install Klar charts into a project',
    description:
      'Copies one or more charts into the project (default <project>/src/klar): each chart component plus exactly the files it imports, klar.css and ThemeScope. Rewrites imports to relative paths, never overwrites existing files unless overwrite is true, and adds the charts to the generated index.ts. Returns the files written, the npm packages still missing, the CSS import step, and an import line and usage snippet per chart. Does not copy the rest of the kit or any dashboard.',
    inputSchema: {
      project_dir: z.string().describe('Absolute path to the project root (the folder with package.json)'),
      ids: z.array(z.string()).min(1).describe('Chart ids from list_charts, e.g. ["fin-candlestick", "sci-kaplan-meier"]'),
      target_dir: z.string().default('src/klar').describe('Folder inside the project to install into'),
      overwrite: z.boolean().default(false).describe('Replace files that already exist (discards local edits to them)'),
      dry_run: z.boolean().default(false).describe('Report what would be written without writing'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ project_dir, ids, target_dir, overwrite, dry_run }) => {
    if (!existsSync(project_dir)) return fail(`Project folder not found: ${project_dir}`)
    try {
      const r = install({ project: project_dir, target: target_dir, charts: ids, kit: false, overwrite, dryRun: dry_run, kitDir: KIT })
      const css = `${r.target}/klar.css`
      const out = [
        `${r.dryRun ? '[dry run] ' : ''}Installed ${r.charts.length} chart${r.charts.length === 1 ? '' : 's'} into ${r.root}`,
        `Wrote ${r.written.length} files${r.updated.length ? `, updated ${r.updated.length} index file${r.updated.length === 1 ? '' : 's'}` : ''}; skipped ${r.skipped.length} existing${r.skipped.length ? ' (already installed; pass overwrite: true to replace)' : ''}.`,
        r.written.length ? `Files written:\n${r.written.map((f) => `  ${r.target}/${f}`).join('\n')}` : '',
        ...r.warnings.map((w) => `Warning: ${w}`),
        '',
        r.missingPackages.length
          ? `1. Install missing packages:\n   npm install ${r.missingPackages.map(packageSpec).join(' ')}` +
            (r.missingPackages.includes('tailwindcss') ? '\n   Tailwind CSS v4 is required; also add its bundler integration (@tailwindcss/vite for Vite, @tailwindcss/postcss for Next.js).' : '')
          : '1. Packages: everything needed is already in package.json.',
        `2. CSS: in the stylesheet that has \`@import 'tailwindcss';\`, add directly after it:\n   @import '<path from that stylesheet to ${css}>';   e.g. @import './klar/klar.css'; from src/index.css`,
        '3. Render each chart inside <ThemeScope> (the design tokens only exist inside it). The chart fills the width of its container:',
        ...r.charts.flatMap((c) => [
          '',
          `   // ${c.name} (${c.id})${c.standalone ? '' : ` · bespoke chart of the ${c.product?.name} dashboard`}`,
          `   ${c.importLine}`,
          ...c.usage.split('\n').map((l) => '   ' + l),
          c.standalone
            ? `   → replace the demo names in braces with real data; get_chart({ id: "${c.id}" }) lists the props and data types.`
            : `   → ${c.dataFile ? `it reads its data from ${c.dataFile}; edit that file to feed it real data` : 'it carries its own demo data; adapt it in ' + c.file}.`,
        ]),
        '',
        '4. Run the build or dev server and fix any errors. For Next.js, render from a client component ("use client").',
      ]
      return ok(out.filter((l, i) => l !== '' || out[i - 1] !== '').join('\n'))
    } catch (e) {
      return fail(String(e?.message ?? e))
    }
  },
)

server.registerTool(
  'list_chart_tags',
  {
    title: 'List chart tags, kinds and collections',
    description: 'The vocabulary for list_charts: every tag with the number of charts carrying it, plus the kinds, collections and dashboards with counts.',
    inputSchema: {},
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async () => {
    const t = tagCounts(manifest)
    const row = (pairs) => pairs.map(([k, n]) => `${k} (${n})`).join(', ')
    return ok(
      [
        `${nCharts} charts.`,
        `Collections: ${t.collections.map(([k, n]) => `${k} (${n})`).join(', ')}`,
        `Kinds: ${t.kinds.map(([k, n]) => `${k} (${n}) ${manifest.kinds.find((x) => x.id === k)?.label ?? ''}`.trim()).join(', ')}`,
        `Dashboards with bespoke charts: ${row(t.dashboards)}`,
        `Tags: ${row(t.tags)}`,
        '',
        'Use them as list_charts({ tag }), list_charts({ kind }) or list_charts({ collection }).',
      ].join('\n'),
    )
  },
)

server.registerTool(
  'search',
  {
    title: 'Search charts and dashboards',
    description: 'One fuzzy search across every chart and every dashboard, ranked together. Use it when you do not know whether the user means a single chart or a whole dashboard, e.g. "freight", "retention", "latency heatmap".',
    inputSchema: {
      query: z.string().describe('Free text'),
      limit: z.number().int().positive().default(12),
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ query, limit }) => {
    const found = searchAll(catalog, manifest, query, limit)
    if (!found.length) return ok(`Nothing matches "${query}". Try list_charts or list_dashboards with no arguments.`)
    return ok(
      `${found.length} result${found.length === 1 ? '' : 's'} for "${query}", best first:\n` +
        found.map((r) => (r.type === 'chart' ? `chart      ${chartLines([r.item])[0]}` : `dashboard  ${dashLine(r.item)} · ${r.item.highlights.join(', ')}`)).join('\n') +
        '\n\nCharts: get_chart / install_chart. Dashboards: get_dashboard / install_dashboards.',
    )
  },
)

/* ----------------------------------------------------------- dashboards -- */

server.registerTool(
  'list_dashboards',
  {
    title: 'List Klar dashboards',
    description: `Lists the ${slugs.length} example dashboards built from the charts: product, purpose, category, default theme, accent and signature charts. Optional "query" (fuzzy over name, title, summary, category, signature charts) and "category" narrow the list.`,
    inputSchema: {
      query: z.string().optional().describe('Free text, e.g. "freight", "sales pipeline", "people"'),
      category: z.string().optional().describe(`One of: ${[...new Set(catalog.dashboards.map((d) => d.category))].join(', ')}`),
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ query, category }) => {
    const found = searchDashboards(catalog, { query, category })
    if (!found.length) return ok(`No dashboards match ${JSON.stringify({ query, category })}. Available: ${slugs.join(', ')}.`)
    const rows = found.map(
      (d) =>
        `- ${d.slug}: ${d.product} · ${d.title} [${d.category}, ${d.theme}, accent ${d.accent}]\n  ${d.summary}\n  Signature: ${d.highlights.join(', ')}\n  Charts: ${(d.charts ?? []).join(', ') || 'none listed'}`,
    )
    return ok(
      `${found.length === catalog.dashboards.length ? catalog.description : `${found.length} of ${catalog.dashboards.length} dashboards${query ? ', best match first' : ''}:`}\n\n${rows.join('\n')}\n\n` +
        'Call get_dashboard with a slug or name for files and a preview. Any chart id above can be installed on its own with install_chart.',
    )
  },
)

function findDashboard(ref) {
  const { dashboard, candidates } = resolveDashboard(catalog, ref)
  if (dashboard) return { d: dashboard }
  return {
    error:
      `No dashboard matches "${ref}".` +
      (candidates.length ? `\nDid you mean:\n${candidates.map((d) => '  ' + dashLine(d)).join('\n')}` : `\nAvailable: ${slugs.join(', ')}`),
  }
}

server.registerTool(
  'get_dashboard',
  {
    title: 'Get a Klar dashboard',
    description:
      'Details for one dashboard: summary, signature charts, the ids of the charts it contains (each installable on its own with install_chart), its files with line counts, the kit modules it imports, and a preview screenshot. Accepts a slug ("meridian"), a product name ("Meridian Freight") or a description ("freight control tower").',
    inputSchema: {
      slug: z.string().describe(`Dashboard slug or name. Slugs: ${slugs.join(', ')}`),
      preview: z.enum(['default', 'light', 'dark', 'both', 'none']).default('default').describe('Which screenshot(s) to include'),
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ slug, preview }) => {
    const { d, error } = findDashboard(slug)
    if (!d) return fail(error)
    const charts = manifest.charts.filter((c) => c.product?.slug === d.slug)
    const info = [
      `# ${d.product} · ${d.title} (${d.slug})`,
      d.summary,
      `Category: ${d.category}. Default theme: ${d.theme}. Accent: ${d.accent}.`,
      `Signature visuals: ${d.highlights.join(', ')}.`,
      '',
      `Charts in this dashboard (${charts.length}); install one on its own with install_chart({ project_dir, ids: ["<id>"] }):`,
      ...(charts.length ? charts.map((c) => `- ${c.id}: ${c.name} [${c.kind}] ${c.description}`) : ['- (none listed in the chart catalog)']),
      '',
      `Files (${d.lines} lines total):`,
      ...d.files.map((f) => `- ${f.path} (${f.lines} lines)`),
      '',
      `Bespoke modules: ${d.bespoke.map((b) => `${b.file} → ${b.exports.join(', ') || 'default'}`).join('; ') || 'inline in index.tsx'}`,
      `Kit modules imported: ${d.kitImports.join(', ')}`,
      '',
      `Install the whole dashboard with install_dashboards({ project_dir, dashboards: ["${d.slug}"] }).`,
      ...(catalog.brand ? [`Or with the shadcn CLI: npx shadcn@latest add ${catalog.brand.site}/r/dashboard-${d.slug}.json (installs under components/klar/).`] : []),
    ].join('\n')
    const themes = preview === 'none' ? [] : preview === 'both' ? ['light', 'dark'] : [preview === 'default' ? d.theme : preview]
    const images = themes
      .map((t) => join(KIT, 'previews', `${d.slug}-${t}.jpg`))
      .filter(existsSync)
      .map((p) => ({ type: 'image', data: readFileSync(p).toString('base64'), mimeType: 'image/jpeg' }))
    return { content: [text(info), ...images] }
  },
)

server.registerTool(
  'install_dashboards',
  {
    title: 'Install whole Klar dashboards into a project',
    description:
      'Copies the Klar kit and the chosen dashboards into the project (default <project>/src/klar), rewriting imports to relative paths and generating an index.ts. Dashboards can be given as slugs or names. Never overwrites existing files unless overwrite is true. Returns the files written and the remaining setup steps (packages to install, CSS import, render snippet). For a single chart use install_chart instead.',
    inputSchema: {
      project_dir: z.string().describe('Absolute path to the project root (the folder with package.json)'),
      dashboards: z.array(z.string()).default([]).describe(`Slugs or names to install, or ["all"]. Empty installs only the kit. Slugs: ${slugs.join(', ')}`),
      target_dir: z.string().default('src/klar').describe('Folder inside the project to install into'),
      include_kit: z.boolean().default(true).describe('Also copy the shared kit (needed the first time)'),
      overwrite: z.boolean().default(false),
      dry_run: z.boolean().default(false).describe('Report what would be written without writing'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ project_dir, dashboards, target_dir, include_kit, overwrite, dry_run }) => {
    if (!existsSync(project_dir)) return fail(`Project folder not found: ${project_dir}`)
    try {
      const r = install({ project: project_dir, target: target_dir, dashboards, kit: include_kit, overwrite, dryRun: dry_run, kitDir: KIT })
      const lines = [
        `${r.dryRun ? '[dry run] ' : ''}Installed into ${r.root}`,
        `Wrote ${r.written.length + r.updated.length} files; skipped ${r.skipped.length} existing${r.skipped.length ? ' (pass overwrite: true to replace)' : ''}.`,
        `Dashboards available in ${r.target}: ${r.installed.join(', ') || 'none'}.`,
        r.missingPackages.length ? `Missing packages: ${r.missingPackages.map(packageSpec).join(' ')}` : 'All required packages are present.',
        ...r.warnings.map((w) => `Warning: ${w}`),
        '',
        'Next steps:',
        ...r.nextSteps.map((s, i) => `${i + 1}. ${s}`),
      ]
      return ok(lines.join('\n'))
    } catch (e) {
      return fail(String(e?.message ?? e))
    }
  },
)

/* ------------------------------------------------------- source and docs -- */

server.registerTool(
  'list_components',
  {
    title: 'List Klar kit components',
    description: 'Lists the reusable kit modules (shell, UI, charts, lib) and what each file exports. For charts prefer list_charts, which has descriptions and tags.',
    inputSchema: {},
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async () => {
    const out = catalog.kit.map((m) => `## ${m.module}\n` + m.files.map((f) => `- ${f.path}: ${f.exports.join(', ')}`).join('\n'))
    return ok(out.join('\n\n') + '\n\nRead any file with read_file. Everything renders inside <ThemeScope>.')
  },
)

server.registerTool(
  'read_file',
  {
    title: 'Read a Klar source file',
    description:
      'Returns the source of one kit or dashboard file, e.g. "components/charts/finance/Candlestick.tsx", "dashboards/orbit/index.tsx" or "klar.css". Imports use the "@/" alias for the kit root; the install tools rewrite them to relative paths. Use it to study or adapt a file, not to copy it by hand.',
    inputSchema: { path: z.string().describe('Path relative to the kit root (get_chart and get_dashboard list them)') },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ path }) => {
    const abs = resolve(KIT, normalize(path))
    if (!abs.startsWith(KIT + sep) || !existsSync(abs) || abs.includes(`${sep}previews${sep}`)) {
      return fail(`No such file: ${path}. Use get_chart, get_dashboard or list_components to see valid paths.`)
    }
    return ok(readFileSync(abs, 'utf8'))
  },
)

const GUIDES = { charts: 'charts.md', setup: 'setup.md', design: 'guide.md' }
server.registerTool(
  'get_guide',
  {
    title: 'Get a Klar guide',
    description:
      '"charts": the end-to-end workflow for finding, choosing, installing and wiring a chart, with data-shaping tips. "setup": requirements, CSS wiring and rendering. "design": how to adapt a dashboard (brand, data, copy) and build new screens in the same style.',
    inputSchema: { topic: z.enum(['charts', 'setup', 'design']) },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async ({ topic }) => ok(readFileSync(join(DOCS, GUIDES[topic]), 'utf8')),
)

/* -------------------------------------------------------------- prompts -- */

server.registerPrompt(
  'add_chart',
  {
    title: 'Add a Klar chart',
    description: 'Find the right Klar chart for what the user wants to show, install it into the current project, wire it up and feed it their data.',
    argsSchema: {
      show: z.string().describe('What the chart should show, e.g. "weekly signups by channel" or "survival by treatment arm"'),
      id: z.string().optional().describe('Optional: a chart id from list_charts if you already know which one'),
    },
  },
  ({ show, id }) => ({
    messages: [
      {
        role: 'user',
        content: text(
          [
            `Add a Klar chart to this project that shows: ${show}.${id ? ` Use the chart "${id}".` : ''}`,
            id
              ? `1. Call get_chart({ id: "${id}" }) and read its props, data types and usage example.`
              : '1. Call list_charts (no arguments lists every chart; or pass query/tag/kind). Pick the chart whose purpose fits the data best: prefer a standalone chart over a bespoke dashboard one, and say in one line why you chose it. Then call get_chart for its props, data types and usage example.',
            '2. Look at the project: package.json (React, Tailwind v4, bundler), the main stylesheet, and the page or component where the chart belongs. Find the data it should show.',
            `3. Call install_chart with this project's absolute path and the chart id.`,
            '4. Install the packages it reports as missing, and add the klar.css import directly after `@import \'tailwindcss\';` (once per project).',
            '5. Render the chart inside <ThemeScope theme accent> in the target page, in a container with a width. Map the project\'s data into the prop shapes from get_chart; do not leave the demo variable names in place.',
            '6. Run the type-check/build or dev server and fix any errors. Report which chart you used, the files added and how to change its data.',
          ].join('\n'),
        ),
      },
    ],
  }),
)

server.registerPrompt(
  'replicate_dashboard',
  {
    title: 'Replicate a Klar dashboard',
    description: 'Step-by-step instructions to bring one Klar dashboard into the current project and adapt it.',
    argsSchema: {
      slug: z.string().describe(`Slug or name. One of: ${slugs.join(', ')}`),
      adapt_to: z.string().optional().describe('Optional: the product/data it should be adapted to'),
    },
  },
  ({ slug, adapt_to }) => ({
    messages: [
      {
        role: 'user',
        content: text(
          [
            `Replicate the Klar dashboard "${slug}" in this project${adapt_to ? ` and adapt it to: ${adapt_to}` : ''}.`,
            '1. Call get_dashboard to see its preview, charts and files, and get_guide("setup").',
            '2. Check the project: React version, Tailwind v4, bundler, where the main stylesheet is.',
            `3. Call install_dashboards with this project's absolute path and dashboards ["${slug}"].`,
            '4. Install any missing packages it reports, import klar.css after tailwindcss, and render the dashboard inside <ThemeScope> in a full-height container on a route or page.',
            '5. Run the dev server or build and fix any errors.',
            adapt_to
              ? '6. Call get_guide("design") and adapt brand, data and copy. Keep the signature charts and the visual standard.'
              : '6. Leave the design as is unless asked to change it.',
          ].join('\n'),
        ),
      },
    ],
  }),
)

await server.connect(new StdioServerTransport())
