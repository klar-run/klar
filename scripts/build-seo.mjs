// Search-engine and link-preview pass over the built site (runs after `vite build`).
//
// The site is a single-page app, so without this every URL would return the same empty HTML
// with the same title. For every public route this writes dist/<route>/index.html with:
//   - its own <title>, meta description, canonical URL, Open Graph / Twitter tags and image
//   - JSON-LD (WebSite/Organization/SoftwareSourceCode, BreadcrumbList, ItemList, FAQPage)
//   - real, readable content inside #root (heading, description, install commands, links),
//     which React replaces when the app starts
// plus dist/sitemap.xml, dist/robots.txt and dist/404.html (unknown URLs answer 404, not the
// home page). Data comes from the chart manifest and dashboard catalogue (npm run build:packages).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { brand } from '../brand.config.mjs'
import { chartInfo } from '../packages/folio-mcp/install.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const DIST = join(ROOT, 'dist')
const KIT = join(ROOT, 'packages/folio-mcp/kit')
const SITE = brand.site.replace(/\/$/, '')

const template = readFileSync(join(DIST, 'index.html'), 'utf8')
if (!template.includes('<div id="root"></div>')) throw new Error('dist/index.html has no empty #root; run vite build first')
const manifest = JSON.parse(readFileSync(join(KIT, 'charts.json'), 'utf8'))
const catalog = JSON.parse(readFileSync(join(KIT, 'catalog.json'), 'utf8'))
const charts = manifest.charts
const standalone = charts.filter((c) => c.standalone)
const kindLabel = Object.fromEntries(manifest.kinds.map((k) => [k.id, k.label]))
const kindNote = Object.fromEntries(manifest.kinds.map((k) => [k.id, k.note]))

/* ----------------------------------------------------------- helpers -- */

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const url = (path) => SITE + path
/** Search snippets are cut around 155 characters: end on a word. */
function clip(s, max = 158) {
  const t = String(s).replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  return t.slice(0, t.lastIndexOf(' ', max - 1)).replace(/[,;:.\s]+$/, '') + '…'
}
const preview = (id, theme = 'light') => {
  const rel = `/previews/charts/${id}-${theme}.jpg`
  return existsSync(join(DIST, rel)) ? SITE + rel : null
}
const dashPreview = (slug, theme) => {
  const rel = `/previews/${slug}-${theme}.jpg`
  return existsSync(join(DIST, rel)) ? SITE + rel : null
}
const DEFAULT_IMAGE = existsSync(join(DIST, 'og.png')) ? `${SITE}/og.png` : dashPreview('halo', 'light')

const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: brand.name, url: SITE, logo: `${SITE}/favicon.svg`, email: brand.contact, sameAs: [brand.repo, `https://www.npmjs.com/package/${brand.npm}`] }
const crumbs = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url(path) })),
})
const code = (name, description, path, extra = {}) => ({
  '@type': 'SoftwareSourceCode',
  name,
  description,
  url: url(path),
  codeRepository: brand.repo,
  programmingLanguage: ['TypeScript', 'React'],
  runtimePlatform: 'React 18.3+ / 19',
  license: 'https://opensource.org/licenses/MIT',
  isAccessibleForFree: true,
  author: { '@id': `${SITE}/#org` },
  ...extra,
})

/* -------------------------------------------------------------- page -- */

const pages = []

/**
 * @param {object} p
 * @param {string} p.path      route, e.g. /charts/c/fin-candlestick
 * @param {string} p.title     <title>, brand appended
 * @param {string} p.description
 * @param {string} p.body      HTML for #root
 * @param {object[]} [p.ld]    JSON-LD nodes
 * @param {string} [p.image]
 * @param {number} [p.priority]
 * @param {boolean} [p.noindex]
 */
function page(p) {
  const title = p.title.includes(brand.name) ? p.title : `${p.title} · ${brand.name}`
  const description = clip(p.description)
  const image = p.image ?? DEFAULT_IMAGE
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    p.noindex ? `<meta name="robots" content="noindex" />` : `<link rel="canonical" href="${url(p.path)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(brand.name)}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${url(p.path)}" />`,
    image ? `<meta property="og:image" content="${esc(image)}" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    image ? `<meta name="twitter:image" content="${esc(image)}" />` : '',
    p.ld?.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': p.ld }).replace(/</g, '\\u003c')}</script>` : '',
  ]
    .filter(Boolean)
    .join('\n    ')

  // Drop the template's page-specific tags; keep charset, viewport, icons, scripts and styles.
  let html = template
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta name="description"[^>]*>/g, '')
    .replace(/\s*<link rel="canonical"[^>]*>/g, '')
    .replace(/\s*<meta (property|name)="(og|twitter):[^"]*"[^>]*>/g, '')
  html = html.replace('</head>', `    ${head}\n  </head>`)
  html = html.replace('<div id="root"></div>', `<div id="root"><div class="pre">${nav()}${p.body}${footer()}</div></div>`)
  if (!html.includes(`<title>${esc(title)}</title>`)) throw new Error(`head not written for ${p.path}`)

  const file = p.path === '/' ? join(DIST, 'index.html') : p.path === '/404' ? join(DIST, '404.html') : join(DIST, p.path, 'index.html')
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, html)
  if (!p.noindex) pages.push({ path: p.path, title, priority: p.priority ?? 0.6 })
}

const nav = () =>
  `<header><a href="/" class="brand">${esc(brand.name)}</a><nav><a href="/charts">Charts</a><a href="/dashboards">Dashboards</a><a href="/docs">Docs</a><a href="/mcp">Use with AI</a><a href="${brand.repo}">GitHub</a><a href="https://www.npmjs.com/package/${brand.npm}">npm</a></nav></header>`
const footer = () =>
  `<footer><p>${esc(brand.name)}: hand-drawn React charts in plain SVG. Free and open source (MIT). <a href="${brand.repo}">GitHub</a> · <a href="https://www.npmjs.com/package/${brand.npm}">npm</a> · <a href="mailto:${brand.contact}">${brand.contact}</a></p></footer>`
const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`
const chartLink = (c) => `<a href="/charts/c/${c.id}">${esc(c.name)}</a>: ${esc(clip(c.description, 140))}`
const install = (lines) => `<pre><code>${esc(lines.join('\n'))}</code></pre>`

/* ------------------------------------------------------------- pages -- */

const total = charts.length
const n = { standalone: standalone.length, dashboards: catalog.dashboards.length }

const COLLECTION = {
  basic: { h1: 'React basic charts', title: 'React basic charts: line, bar, pie, scatter, funnel', blurb: 'The everyday charts done properly: line, area, bar, stacked and grouped bars, pie, scatter, bubble, funnel, waterfall, box plot, timeline and KPI cards, as React components in SVG.' },
  kit: { h1: 'React chart kit primitives', title: 'React chart primitives: sparklines, gauges, radars, dot matrices', blurb: 'Small, sharp chart primitives in React: hatched columns, sparklines, gauges, radars, rings, dot matrices and segment meters, the building blocks of the example dashboards.' },
  finance: { h1: 'React finance charts', title: 'React finance charts: candlestick, order book, yield curve', blurb: 'Financial charts for React in SVG: candlestick with volume and moving averages, order-book depth, yield curve, volatility surface, drawdown, correlation matrix and market treemap.' },
  science: { h1: 'React science and statistics charts', title: 'React statistics charts: Kaplan–Meier, volcano, PCA biplot, forest plot', blurb: 'Statistical and scientific charts for React in SVG: Kaplan–Meier survival with log-rank test, forest plots, volcano and Manhattan plots, clustered heatmaps with dendrograms, PCA biplots, four-parameter dose–response fits, Bland–Altman agreement, Q–Q and ECDF plots, ternary diagrams, regression with confidence bands, raincloud, hexbin density, histogram with KDE, spectrogram and parallel coordinates.' },
  bi: { h1: 'React BI charts', title: 'React BI charts: forecast, control chart, IBCS variance, tornado', blurb: 'Business-intelligence charts for React in SVG: forecast bands with prediction intervals, SPC control charts with Nelson rules, IBCS variance charts, tornado sensitivity charts, decomposition trees, horizon charts, quadrant matrices, bullet charts, bump and slope charts, dumbbell, Marimekko, Pareto and calendar heatmaps.' },
  tech: { h1: 'React engineering charts', title: 'React engineering charts: flame graph, Sankey, chord, Gantt', blurb: 'Engineering and network charts for React in SVG: flame graphs, Sankey diagrams, chord diagrams, network graphs, dependency Gantt with critical path, radial dendrograms and wind roses.' },
}

// Home
page({
  path: '/',
  title: `${brand.name} · Hand-drawn React charts in SVG, free and open source`,
  description: `${total} React chart components drawn in plain SVG, with no chart library underneath: candlestick, Kaplan–Meier, flame graph, Sankey, heatmap and the everyday ones. Light and dark, accessible, MIT. Install with npm, shadcn or your AI assistant.`,
  priority: 1,
  ld: [
    { '@type': 'WebSite', '@id': `${SITE}/#site`, name: brand.name, url: SITE, publisher: { '@id': `${SITE}/#org` } },
    org,
    code(`${brand.name} React charts`, `${total} hand-drawn React chart components in SVG, with ${n.dashboards} example dashboards.`, '/', {
      keywords: 'react charts, svg charts, react chart library, data visualization, dashboard, tailwind, shadcn, mcp',
    }),
  ],
  body:
    `<h1>${total} React charts, drawn by hand in SVG</h1>` +
    `<p>${esc(brand.name)} is a free, open-source library of React chart components drawn directly in SVG, with no chart library underneath. Every chart works in light and dark, is keyboard-accessible and exports to SVG, PNG and CSV. ${n.standalone} charts take your data through props; ${total - n.standalone} more come from ${n.dashboards} complete example dashboards.</p>` +
    install([`npm i ${brand.npm}`, `npx shadcn@latest add ${SITE}/r/fin-candlestick.json`, `claude mcp add ${brand.id} -- npx -y ${brand.mcpNpm}`]) +
    `<h2>Chart collections</h2>` +
    list(['basic', 'kit', 'finance', 'science', 'bi', 'tech'].map((c) => `<a href="/charts/${c}">${esc(COLLECTION[c].h1)}</a>: ${esc(COLLECTION[c].blurb)}`)) +
    `<h2>Example dashboards</h2>` +
    list(catalog.dashboards.map((d) => `<a href="/d/${d.slug}">${esc(d.product)} · ${esc(d.title)}</a>: ${esc(d.summary)}`)) +
    `<p><a href="/docs">Read the docs</a> · <a href="/charts">Browse all charts</a> · <a href="/mcp">Use with your AI assistant</a></p>`,
})

// Collections: copy written for search, with the chart list.
function collectionPage(id, list_, extra = {}) {
  const c = COLLECTION[id]
  page({
    path: `/charts/${id}`,
    title: c.title,
    description: `${c.blurb} ${list_.length} components, free and MIT licensed.`,
    priority: 0.8,
    ld: [crumbs([['Charts', '/charts'], [c.h1, `/charts/${id}`]]), { '@type': 'ItemList', itemListElement: list_.map((ch, i) => ({ '@type': 'ListItem', position: i + 1, url: url(`/charts/c/${ch.id}`), name: ch.name })) }],
    image: preview(list_[0]?.id) ?? undefined,
    body: `<p><a href="/charts">Charts</a> / ${esc(c.h1)}</p><h1>${esc(c.h1)}</h1><p>${esc(c.blurb)}</p>` + install([`npm i ${brand.npm}`]) + list(list_.map(chartLink)),
    ...extra,
  })
}
for (const id of ['basic', 'kit', 'finance', 'science', 'bi', 'tech']) collectionPage(id, charts.filter((c) => c.collection === id))
COLLECTION.essentials = { h1: 'Essential React charts', title: 'Essential React charts: the everyday chart components', blurb: 'The charts most apps need, in one place: basics and kit primitives as React SVG components.' }
collectionPage('essentials', charts.filter((c) => c.collection === 'basic' || c.collection === 'kit'))

// Dashboard sets inside the atlas (/charts/<slug>): the bespoke charts of one dashboard.
for (const d of catalog.dashboards) {
  const own = charts.filter((c) => c.product?.slug === d.slug)
  page({
    path: `/charts/${d.slug}`,
    title: `${d.product} dashboard charts: ${d.highlights.slice(0, 2).join(', ')}`,
    description: `The charts drawn for the ${d.product} ${d.title.toLowerCase()} dashboard: ${d.highlights.join(', ')}. React SVG components you can install one by one.`,
    ld: [crumbs([['Charts', '/charts'], [d.product, `/charts/${d.slug}`]])],
    image: dashPreview(d.slug, d.theme) ?? undefined,
    body: `<p><a href="/charts">Charts</a> / ${esc(d.product)}</p><h1>${esc(d.product)} dashboard charts</h1><p>${esc(d.summary)}</p>` + list(own.map(chartLink)) + `<p><a href="/d/${d.slug}">Open the ${esc(d.product)} dashboard</a></p>`,
  })
}

// Kinds
for (const k of manifest.kinds) {
  const list_ = charts.filter((c) => c.kind === k.id)
  if (!list_.length) continue
  page({
    path: `/charts/kind/${k.id}`,
    title: `${k.label} charts for React`,
    description: `${k.note} ${list_.length} React chart components in SVG: ${list_.slice(0, 6).map((c) => c.name).join(', ')}.`,
    ld: [crumbs([['Charts', '/charts'], [k.label, `/charts/kind/${k.id}`]])],
    image: preview(list_[0].id) ?? undefined,
    body: `<p><a href="/charts">Charts</a> / ${esc(k.label)}</p><h1>${esc(k.label)} charts for React</h1><p>${esc(k.note)}</p>` + list(list_.map(chartLink)),
  })
}

// Atlas overview
page({
  path: '/charts',
  title: `All ${total} React charts: the ${brand.name} chart atlas`,
  description: `Every ${brand.name} chart, live: ${total} React SVG components across basics, finance, science, BI and engineering, plus charts from ${n.dashboards} dashboards. Free, MIT.`,
  priority: 0.9,
  ld: [crumbs([['Charts', '/charts']]), { '@type': 'ItemList', itemListElement: charts.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: url(`/charts/c/${c.id}`), name: c.name })) }],
  body:
    `<h1>The ${esc(brand.name)} chart atlas: ${total} React charts</h1><p>Every chart, live, with its props and a copy-ready example.</p>` +
    manifest.kinds
      .map((k) => {
        const l = charts.filter((c) => c.kind === k.id)
        return l.length ? `<h2><a href="/charts/kind/${k.id}">${esc(k.label)}</a></h2>` + list(l.map((c) => `<a href="/charts/c/${c.id}">${esc(c.name)}</a>`)) : ''
      })
      .join(''),
})

// One page per chart
const collectionOf = (c) => (c.collection === 'dashboard' ? null : COLLECTION[c.collection])
for (const c of charts) {
  const coll = collectionOf(c)
  const home = c.product ? [`${c.product.name}`, `/charts/${c.product.slug}`] : [coll.h1, `/charts/${c.collection}`]
  const related = charts.filter((x) => x.id !== c.id && (x.kind === c.kind || x.collection === c.collection)).slice(0, 6)
  const importPath = `@/components/klar/${c.file.replace(/^components\//, '').replace(/\.tsx$/, '')}`
  const lines = c.standalone
    ? [`npm i ${brand.npm}`, '', `import '${brand.npm}/styles.css'`, `import { ThemeScope, ${c.exportName} } from '${brand.npm}'`, '', '# or copy the source:', `npx shadcn@latest add ${SITE}/r/${c.id}.json`]
    : [`npx shadcn@latest add ${SITE}/r/${c.id}.json`, '', `import { ${c.exportName} } from '${importPath}'`]
  const name = c.name.replace(/\bchart\b/i, '').replace(/\s+/g, ' ').trim()
  page({
    path: `/charts/c/${c.id}`,
    title: c.standalone ? `${c.name}: React chart component in SVG` : `${c.name}: React chart from the ${c.product.name} dashboard`,
    description: `${c.description} Free React component in plain SVG, light and dark, MIT. Install with npm or shadcn.`,
    priority: c.standalone ? 0.8 : 0.6,
    image: preview(c.id) ?? (c.product ? dashPreview(c.product.slug, 'light') : null) ?? undefined,
    ld: [
      crumbs([['Charts', '/charts'], home, [c.name, `/charts/c/${c.id}`]]),
      code(`${c.name} (React component)`, c.description, `/charts/c/${c.id}`, {
        keywords: [...c.tags, 'react', 'svg', 'chart'].join(', '),
        image: preview(c.id) ?? undefined,
      }),
    ],
    body:
      `<p><a href="/charts">Charts</a> / <a href="${home[1]}">${esc(home[0])}</a> / <a href="/charts/kind/${c.kind}">${esc(kindLabel[c.kind])}</a></p>` +
      `<h1>${esc(c.name)}</h1><p>${esc(c.description)}</p>` +
      `<p>React component <code>${esc(c.exportName)}</code>${c.standalone ? ', data through props' : `, drawn for the <a href="/d/${c.product.slug}">${esc(c.product.name)} dashboard</a>`}. ${esc(kindNote[c.kind] ?? '')} Tags: ${esc(c.tags.slice(0, 10).join(', '))}.</p>` +
      `<h2>Install</h2>` + install(lines) +
      (c.usage ? `<h2>Usage</h2><pre><code>${esc(c.usage)}</code></pre>` : '') +
      (related.length ? `<h2>Related ${esc(name.toLowerCase() || 'React')} charts</h2>` + list(related.map(chartLink)) : ''),
  })
}

// Dashboards index and pages
page({
  path: '/dashboards',
  title: `${n.dashboards} React dashboard examples you can install`,
  description: `Complete React dashboard templates built from the ${brand.name} charts: SaaS revenue, sales pipeline, marketing, people, logistics, service health and LLM operations. Free, MIT, install as source.`,
  priority: 0.9,
  image: dashPreview('halo', 'light') ?? undefined,
  ld: [crumbs([['Dashboards', '/dashboards']]), { '@type': 'ItemList', itemListElement: catalog.dashboards.map((d, i) => ({ '@type': 'ListItem', position: i + 1, url: url(`/d/${d.slug}`), name: `${d.product} · ${d.title}` })) }],
  body: `<h1>${n.dashboards} React dashboard examples</h1><p>Complete dashboards built from the charts, with layout, navigation and sample data. Install one as source and swap in your data.</p>` + list(catalog.dashboards.map((d) => `<a href="/d/${d.slug}">${esc(d.product)} · ${esc(d.title)}</a>: ${esc(d.summary)} Signature charts: ${esc(d.highlights.join(', '))}.`)),
})
for (const d of catalog.dashboards) {
  page({
    path: `/d/${d.slug}`,
    title: `${d.title} dashboard in React: ${d.product}`,
    description: `${d.summary} A complete React dashboard with ${d.highlights.join(', ')}. Light and dark, free (MIT), install as source with shadcn or your AI assistant.`,
    priority: 0.7,
    image: dashPreview(d.slug, d.theme) ?? undefined,
    ld: [crumbs([['Dashboards', '/dashboards'], [`${d.product} · ${d.title}`, `/d/${d.slug}`]]), code(`${d.product} ${d.title} dashboard (React)`, d.summary, `/d/${d.slug}`, { image: dashPreview(d.slug, d.theme) ?? undefined })],
    body:
      `<p><a href="/dashboards">Dashboards</a> / ${esc(d.product)}</p><h1>${esc(d.product)} · ${esc(d.title)}</h1><p>${esc(d.summary)}</p><p>Signature charts: ${esc(d.highlights.join(', '))}.</p>` +
      install([`npx shadcn@latest add ${SITE}/r/dashboard-${d.slug}.json`]) +
      `<h2>Charts in this dashboard</h2>` + list(charts.filter((c) => c.product?.slug === d.slug).map(chartLink)),
  })
}

// Docs and the AI guide
const faq = [
  ['Is Klar free for commercial use?', 'Yes. Everything (charts, dashboards, MCP server) is MIT licensed.'],
  ['Does it depend on Recharts, D3 or another chart library?', 'No. Every chart is hand-written SVG in React. Runtime dependencies are clsx, tailwind-merge, lucide-react and the Inter font.'],
  ['Does it work without Tailwind?', `Yes. Import ${brand.npm}/styles.css, a precompiled stylesheet that never resets your page.`],
  ['Will it change my shadcn/ui theme?', 'No. Tokens are scoped to the element that ThemeScope renders.'],
]
page({
  path: '/docs',
  title: 'Docs: install React charts with npm, shadcn or MCP',
  description: `How to install ${brand.name} React charts: the ${brand.npm} npm package (with or without Tailwind), the shadcn registry, the MCP server for AI assistants, theming, Next.js and export.`,
  priority: 0.9,
  ld: [crumbs([['Docs', '/docs']]), { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }],
  body:
    `<h1>Charts you install in one line</h1><p>Import ${esc(brand.name)} from npm, copy the source with the shadcn CLI, or let your AI assistant pick and wire a chart through MCP.</p>` +
    `<h2>npm package</h2>` + install([`npm i ${brand.npm}`, `import '${brand.npm}/styles.css'`, `import { ThemeScope, LineChart } from '${brand.npm}'`]) +
    `<h2>shadcn registry</h2>` + install([`npx shadcn@latest add ${SITE}/r/fin-candlestick.json`]) +
    `<h2>AI tools (MCP)</h2>` + install([`claude mcp add ${brand.id} -- npx -y ${brand.mcpNpm}`]) +
    `<h2>FAQ</h2>` + faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join(''),
})
page({
  path: '/mcp',
  title: 'Add charts from your AI coding assistant (MCP server)',
  description: `Connect the ${brand.name} MCP server to Claude Code, Cursor, VS Code, Windsurf or Claude Desktop, then ask for a chart in plain words: it picks, installs and wires one of ${total} React charts.`,
  priority: 0.8,
  ld: [crumbs([['Use with AI', '/mcp']])],
  body:
    `<h1>Use ${esc(brand.name)} from your AI tool</h1><p>The MCP server gives your coding assistant a searchable catalogue of every chart and dashboard. Ask for a chart; it picks one for your data, installs it and maps your data to its props.</p>` +
    install([`claude mcp add --scope user ${brand.id} -- npx -y ${brand.mcpNpm}`, `/plugin install ${brand.id} --marketplace klar-run/klar`]) +
    `<p>Tools: list_charts, get_chart, install_chart, search, list_dashboards, get_dashboard, install_dashboards.</p>`,
})

// Not found: served by Vercel with status 404 for unknown URLs. The app still loads, so client-only
// routes such as /charts/search work when opened directly.
page({ path: '/404', title: 'Page not found', description: `This page does not exist. Browse the ${brand.name} charts or read the docs.`, noindex: true, body: `<h1>Page not found</h1><p><a href="/charts">Browse the charts</a> · <a href="/docs">Read the docs</a></p>` })

/* ---------------------------------------------------- sitemap/robots -- */

const today = new Date().toISOString().slice(0, 10)
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    pages.map((p) => `  <url><loc>${url(p.path)}</loc><lastmod>${today}</lastmod><priority>${p.priority.toFixed(1)}</priority></url>`).join('\n') +
    `\n</urlset>\n`,
)
// Search engines and AI assistants are welcome. The named AI crawlers are allowed explicitly so
// nobody has to guess (search and answer engines: OpenAI, Anthropic, Perplexity, Google, Apple…).
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'anthropic-ai', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'DuckAssistBot', 'MistralAI-User', 'CCBot']
writeFileSync(
  join(DIST, 'robots.txt'),
  `# ${brand.name}: search engines and AI assistants are welcome.\n` +
    `# Plain-text docs for AI tools: ${SITE}/llms.txt and ${SITE}/llms-full.txt\n\n` +
    `User-agent: *\nAllow: /\nDisallow: /charts/search\n\n` +
    AI_BOTS.map((b) => `User-agent: ${b}\nAllow: /\n`).join('\n') +
    `\nSitemap: ${SITE}/sitemap.xml\n`,
)

/* ------------------------------------------------- markdown for LLMs -- */

// One Markdown file per chart next to its page (/charts/c/<id>.md), as the llms.txt convention
// suggests, and llms-full.txt: the whole library in one file (setup + every chart's props and usage).
const chartMd = (c) =>
  `<!-- ${SITE}/charts/c/${c.id} -->\n` + chartInfo(c, KIT).replace(/\n## Files it needs[\s\S]*?(?=\n## Other ways|$)/, '\n') + '\n'
for (const c of charts) {
  const file = join(DIST, 'charts/c', `${c.id}.md`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, chartMd(c))
}
const llmsTxt = readFileSync(join(DIST, 'llms.txt'), 'utf8')
const setup = `## Setup

- Install: \`npm i ${brand.npm}\` (React 18.3+ or 19 as a peer dependency).
- Stylesheet, once: \`import '${brand.npm}/styles.css'\` in any project, or in a Tailwind CSS v4 project \`@import '${brand.npm}/tailwind.css';\` after \`@import 'tailwindcss';\`.
- Render every chart inside \`<ThemeScope theme="light" | "dark" accent="#3366ff" surface?>\` (tokens are scoped to that element; they never change the rest of the app).
- Next.js App Router: the package marks every module \`'use client'\`, so charts import into Server Components.
- Copy source instead (shadcn): \`npx shadcn@latest add ${SITE}/r/<chart-id>.json\` installs into \`components/klar/\`; import from \`@/components/klar/...\` and wrap in \`@/components/klar/ThemeScope\`.
- Export: \`exportChartSvg(el, name)\`, \`exportChartPng(el, name, { scale })\`, \`exportCsv(rows, name)\` from \`${brand.npm}\`.
- AI tools: \`claude mcp add ${brand.id} -- npx -y ${brand.mcpNpm}\` (tools: list_charts, get_chart, install_chart, search, list_dashboards, get_dashboard, install_dashboards).
`
writeFileSync(
  join(DIST, 'llms-full.txt'),
  llmsTxt.split('\n## Charts')[0].trimEnd() +
    '\n\n' + setup +
    `\n## Charts (${charts.length})\n\nReusable charts take data through props and are exported from \`${brand.npm}\`; dashboard charts are source-only (shadcn or MCP).\n\n` +
    charts.map((c) => chartMd(c).replace(/^# /m, '### ').replace(/^## /gm, '#### ')).join('\n---\n\n') +
    `\n## Dashboards (${catalog.dashboards.length})\n\n` +
    catalog.dashboards.map((d) => `- **${d.product} · ${d.title}** (\`dashboard-${d.slug}\`): ${d.summary} Signature charts: ${d.highlights.join(', ')}. Install: \`npx shadcn@latest add ${SITE}/r/dashboard-${d.slug}.json\`. Live: ${SITE}/d/${d.slug}`).join('\n') +
    '\n',
)

const dupPaths = Object.entries(Object.groupBy(pages, (p) => p.path)).filter(([, v]) => v.length > 1)
if (dupPaths.length) throw new Error(`duplicate routes: ${dupPaths.map(([k]) => k).join(', ')}`)
const dupTitles = Object.entries(Object.groupBy(pages, (p) => p.title)).filter(([, v]) => v.length > 1)
if (dupTitles.length) throw new Error(`duplicate titles: ${dupTitles.map(([k, v]) => `${k} (${v.map((x) => x.path).join(', ')})`).join('; ')}`)
console.log(`✓ seo: ${pages.length} pages pre-rendered, sitemap.xml, robots.txt, 404.html, llms-full.txt, ${charts.length} chart .md files`)
