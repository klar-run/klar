# Contributing to Klar

Thanks for helping. This is the developer guide: how the repository is laid out, how the npm package,
the shadcn registry and the MCP server are built, and how to test. User docs live at
[klar.run/docs](https://klar.run/docs). Every public name (npm packages, registry namespace, site URL,
contact) lives in [`brand.config.mjs`](brand.config.mjs).

A library of 110 charts drawn directly in SVG with React (no chart library underneath), each designed
for light and dark, plus twelve complete example dashboards built from them. MIT licensed.

Three ways to get the charts, all generated from `src/`:

| Channel | What users run | Built by | Output |
|---|---|---|---|
| **npm package** | `npm i klar-charts` | `npm run build:npm` | `packages/charts/` |
| **shadcn registry** | `npx shadcn add <site>/r/<id>.json` | `npm run build:registry` | `public/r/*.json` (served by the site) |
| **MCP server / skill** | `npx -y klar-mcp` | `npm run build:packages` | `packages/folio-mcp/`, `packages/folio-skill/` |

**Claude Code plugin** (MCP server + skill in one step):

```
/plugin install klar --marketplace klar-run/klar
```

`npm run build:dist` runs all three. User-facing docs are on the site at `/docs` (npm, shadcn, theming,
Next.js) and `/mcp` (AI tools); `public/llms.txt` gives AI assistants the whole catalogue in one file.
Releasing: bump `version` in `brand.config.mjs`, run `npm run build:dist && npm test`, push, then
publish both packages with `npm publish --access public`.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # the site (includes public/r and llms.txt)
npm run build:dist # npm package + registry + MCP/skill
npm test
```

## What's inside

| Dashboard | Product | Signature visuals |
|---|---|---|
| `/d/orbit` | Orbit · Team workspace | Capacity meter, hatched throughput columns, burndown, focus punchcard |
| `/d/lumen` | Lumen Clinic · Consult conversion | Hex outcome funnel, lead-source radar, coaching dot-plots |
| `/d/hearth` | Hearth · Household budget | Budget board, cash-flow calendar, spending rings |
| `/d/beacon` | Beacon · Activation goals | Dot-matrix progress, activation journey, agent panel |
| `/d/meridian` | Meridian Freight · Control tower | Dotted world lane map, dwell timeline, carrier scorecards |
| `/d/recur` | Recur · Revenue metrics | MRR bridge, cohort triangle, plan flow Sankey |
| `/d/sentinel` | Sentinel · Service health | Latency heatmap, live service topology, error-budget gauge |
| `/d/cadence` | Cadence · Sales pipeline | Stage flow, deal beeswarm, quota pacing dial |
| `/d/atrium` | Atrium · People overview | Org sunburst, hiring pipeline, tenure ridgeline |
| `/d/fieldstone` | Fieldstone · Store performance | 24-hour radial clock, drawn product grid, US hex-tile map |
| `/d/halo` | Halo · Campaign performance | Spend → revenue Sankey, ROAS quadrants, campaign timeline |
| `/d/synapse` | Synapse · Model operations | Token streamgraph, latency percentile fan, trace waterfall |

Keyboard on a dashboard: `[` / `]` previous/next, `Shift+T` theme, `Esc` back to the library.

## Structure

```
src/
  styles.css                 design tokens (light + .dark), textures, motion
  components/shell/          AppFrame, Rail, Sidebar, TopBar, Aside, …
  components/ui/             Button, Badge, Avatar, StatCard, Tabs, Segmented, …
  components/charts/         HatchColumns, SegmentMeter, AreaChart, DotMatrix, Gauge, Radar, …
  dashboards/<slug>/         one folder per dashboard (bespoke charts live here)
  dashboards/registry.ts     metadata + lazy loading
  pages/landing/             the Klar landing page
  pages/DashboardPage.tsx    full-screen dashboard with the navigation dock
```

Layouts respond to the size of the dashboard frame (container queries on `@container/app`), so the
same component works full-screen and in narrower frames.

Landing-page images live in `public/previews/`. After changing a dashboard, regenerate them with
`npm run previews` (or `npm run previews -- orbit halo` for specific ones) while the dev server runs.

`node scripts/shot.mjs <slug> [light|dark] [out.png] [width] [height]` screenshots a dashboard from
the running dev server into `.shots/`.

All companies, people and figures are fictional.

## Tests

```bash
npm test          # rebuilds packages/, then runs every test (vitest)
npm run test:watch
```

- `tests/maths/`: the statistics, finance and layout maths against reference values (R, textbook
  datasets, published results): quantiles, KDE, t/χ²/normal distributions, OLS on Anscombe I,
  Kaplan–Meier and log-rank on the Freireich 6-MP trial, DerSimonian–Laird on the BCG trials, the
  STFT, squarified treemaps, clustering, drawdowns, Sankey and force layouts, ticks and scales.
- `tests/render/`: every chart in the atlas catalog mounts in both themes (jsdom); hexbin counts,
  contours, the Gantt critical path, CSV export and the data table are checked through the rendered charts.
- `tests/installer/`, `tests/mcp/`: the installer, the chart manifest (and that it matches the atlas),
  search, and the MCP server through a real client.

## Use Klar from a coding tool (MCP server or skill)

Charts are the main product: every chart in the atlas can be found, described and installed on its
own by an AI assistant. The dashboards are examples built from them.

`npm run build:packages` regenerates everything from `src/` (re-run after adding or changing a chart,
a dashboard or a kit file; `npm test` runs it too):

1. `scripts/chart-manifest.ts` imports the live atlas catalog and writes `kit/charts.json`: for each
   chart its id, name, description, tags, kind, collection, component, whether it is standalone, and
   the exact files and npm packages it needs (the transitive closure of its imports).
2. The kit, the installer (`packages/shared/`) and the docs are copied into both distributions.

- **MCP server**: `packages/folio-mcp/`. Tools, charts first: `list_charts`, `get_chart`,
  `install_chart`, `list_chart_tags`, `search`, then `list_dashboards`, `get_dashboard` (with preview
  images), `install_dashboards`, `list_components`, `read_file`, `get_guide`; prompts `add_chart` and
  `replicate_dashboard`. Local use: `cd packages/folio-mcp && npm install`, then
  `claude mcp add klar -- node $(pwd)/server.mjs` (or the same command in Cursor/Windsurf/VS Code MCP config).
  Then ask, for example, *"Use Klar to add a Kaplan–Meier chart to this page"* or *"list Klar charts tagged funnel"*.
- **Agent skill**: `packages/folio-skill/klar/` (zip: `dist-packages/klar-skill.zip`).
  Copy the folder into `~/.claude/skills/` (or a project's `.claude/skills/`), or upload the zip in Claude.
- **Without either**, the installer is a plain script:
  `node packages/folio-mcp/install.mjs --list-charts`, `--chart-info <id>`,
  `--project <dir> --charts fin-candlestick,sci-kaplan-meier`, `--project <dir> --dashboards orbit`.

A single chart installs only the files it imports (a candlestick is about a dozen files, not the whole kit) into the target project's
`src/klar/`, with relative imports. The kit's tokens are scoped to `.klar` (see `src/klar.css`), so
they don't clash with the host app's Tailwind or shadcn theme. See `packages/folio-mcp/README.md` for
the full guide.

## npm package (`packages/charts/`)

`scripts/build-npm.mjs` builds it from `src/index.ts` (the public entry: every chart, `ThemeScope`,
theme hooks, export helpers):

- `dist/**/*.js`: ESM via Vite library mode, one module per source file, `'use client'` on each, React and
  the small helpers external. `sideEffects` is limited to CSS, so apps keep only the charts they import.
- `dist/**/*.d.ts`: `tsc -p tsconfig.pkg.json`, with the app's `@/` alias rewritten to relative paths.
- `dist/theme.css` (tokens, Tailwind v4 input), `dist/tailwind.css` (theme + `@source`), and
  `dist/styles.css` (precompiled with the Tailwind compiler, no preflight; the reset is scoped to `.klar`).
- `README.md` from `docs/npm-readme.md`, with the chart table generated from the manifest.

The build fails if any relative import or type reference points at a file that doesn't ship, or if a
standalone chart from the manifest isn't exported. `tests/dist/npm.test.ts` imports the built package in
Node and renders a chart on the server.

## shadcn registry (`public/r/`)

`scripts/build-registry.mjs` writes one item per chart (its id), one per dashboard (`dashboard-<slug>`),
`theme` (ThemeScope + helpers, adds `@import '<npm>/theme.css'` to the user's stylesheet) and `charts`
(every standalone chart). Files land under the user's `components/klar/`. Imports through barrel files
are rewritten to the module that defines each name, so items never ship partial `index.ts` files that
would overwrite each other. `tests/dist/registry.test.ts` checks every item is self-contained.

`FOLIO_REGISTRY_URL=http://localhost:4599/r` points items at a local server for testing;
`FOLIO_NPM_SPEC=klar-charts@file:/abs/path.tgz` makes `theme` install a packed tarball before the
package is on npm.

## Renaming

1. Choose the name and check it is free: `npm view <name>` should 404 for both packages.
2. Edit `brand.config.mjs` (`name`, `id`, `npm`, `mcpNpm`, `site`, `namespace`, `repo`).
3. `npm run build:dist && npm test`.
4. Site and docs copy still say "Klar" in prose: `grep -rn "Klar" src/pages packages/folio-mcp/README.md packages/shared/*.md`.
   The CSS scope class `.klar` and the `klar/` install folder are internal and can stay.
