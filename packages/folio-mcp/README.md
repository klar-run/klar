# Klar MCP server

[![Klar MCP server on mcprush: security grade A](https://mcprush.com/badge/klar-charts-mcp/score.svg)](https://mcprush.com/to/klar-charts-mcp?ref=badge)

**Website:** [klar.run](https://klar.run) · **Docs:** [klar.run/mcp](https://klar.run/mcp) · **Source:** [github.com/klar-run/klar](https://github.com/klar-run/klar)

Add **Klar charts** to your own project from your coding tool. Ask your AI assistant for a chart in
plain language; it lists what Klar has, picks the one that fits your data, installs that one
component into your app, wires it up and feeds it your data. No copying code by hand.

Klar is a library of 100+ charts drawn directly in SVG with React and Tailwind CSS v4 (no chart
library underneath), each designed for light and dark:

| Collection | What's in it | Data |
|---|---|---|
| `basic` | Line, area, bar, pie, scatter, funnel, waterfall, KPI card and the other everyday charts | Props |
| `kit` | The primitives the dashboards share: hatched columns, dot matrices, gauges, radars, sparklines | Props |
| `finance` | Candlestick, order-book depth, yield curve, volatility surface, drawdown, correlation matrix, treemap | Props |
| `science` | Kaplan–Meier, forest plot, regression with bands, raincloud, hexbin density, spectrogram, parallel coordinates | Props |
| `bi` | Bullet, bump, slope, dumbbell, Marimekko, Pareto, calendar heatmap | Props |
| `tech` | Flame graph, chord diagram, network graph, dependency Gantt, Sankey, dendrogram, wind rose | Props |
| `dashboard` | Bespoke charts drawn for one of the 12 example dashboards (Sankeys, funnels, maps, timelines…) | Usually that dashboard's `data.ts` |

Every chart is **one component you can install on its own**: the server copies it together with
exactly the files it imports. The 12 complete dashboards (Orbit, Lumen Clinic, Hearth, Beacon,
Meridian Freight, Recur, Sentinel, Cadence, Atrium, Fieldstone, Halo, Synapse) are examples built
from the charts, and can be installed whole too.

Not using an AI assistant? The same charts are on npm (`npm i folio-charts`) and in a shadcn
registry (`npx shadcn add <site>/r/<chart-id>.json`). `get_chart` tells the assistant about both, so it
can import from the package instead of copying source when you'd rather have a dependency.

---

## 1. Requirements

- **Node.js 18 or later** on the machine running your coding tool (`node -v`).
- A **React** project (React 19 recommended; 18.3 usually works) with **Tailwind CSS v4**, or let the
  assistant add Tailwind for you.

The server runs locally over stdio. It doesn't make network requests and doesn't send your code
anywhere; it only reads its bundled files and writes into the project folder you give it.

## 2. Choose how to run it

**From npm** (once the package is published):

```bash
npx -y klar-mcp
```

**From a local checkout** (works today):

```bash
cd packages/folio-mcp
npm install
node server.mjs   # starts and waits for a client; press Ctrl+C to stop
```

In the configs below, the npm form is shown first. For a local checkout, replace
`"command": "npx", "args": ["-y", "klar-mcp"]` with
`"command": "node", "args": ["/absolute/path/to/packages/folio-mcp/server.mjs"]`.

## 3. Add it to your coding tool

### Claude Code

```bash
# available in every project
claude mcp add --scope user klar -- npx -y klar-mcp

# or only for the current project, shared with your team via .mcp.json
claude mcp add --scope project klar -- npx -y klar-mcp

# local checkout
claude mcp add --scope user klar -- node /absolute/path/to/packages/folio-mcp/server.mjs
```

Check it with `claude mcp list`, or type `/mcp` inside Claude Code; `klar` should show as connected.

### Cursor

Create `.cursor/mcp.json` in your project (or `~/.cursor/mcp.json` for all projects):

```json
{
  "mcpServers": {
    "klar": {
      "command": "npx",
      "args": ["-y", "klar-mcp"]
    }
  }
}
```

Open **Cursor Settings → MCP** and make sure `klar` is enabled. Use it from the Agent chat.

### VS Code (GitHub Copilot agent mode)

Create `.vscode/mcp.json` in your project:

```json
{
  "servers": {
    "klar": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "klar-mcp"]
    }
  }
}
```

Click **Start** above the server entry in the file, then pick the Klar tools in Copilot Chat's
**Agent** mode tool picker.

### Windsurf

Add to `~/.codeium/windsurf/mcp_config.json`, then refresh the MCP list in Cascade:

```json
{
  "mcpServers": {
    "klar": {
      "command": "npx",
      "args": ["-y", "klar-mcp"]
    }
  }
}
```

### Claude Desktop

Edit the config file and restart Claude Desktop:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "klar": {
      "command": "npx",
      "args": ["-y", "klar-mcp"]
    }
  }
}
```

Claude Desktop doesn't know where your project is, so include its absolute path in your request.

### OpenAI Codex CLI

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.klar]
command = "npx"
args = ["-y", "klar-mcp"]
```

### Other MCP clients

Any client that can launch a stdio server works. The command is `npx -y klar-mcp` (or
`node /absolute/path/to/server.mjs`), with no environment variables or arguments.

## 4. Use it

Just ask in plain language. The assistant decides which tools to call.

**Charts**

- *"Use Klar to add a Kaplan–Meier chart to this page, with our `trial.arms` data."*
- *"List Klar charts tagged funnel."*
- *"Which Klar chart would suit revenue by plan over time? Add it to `/analytics`."*
- *"Add Klar's candlestick chart and a drawdown chart to the portfolio page, in dark mode."*
- *"I only want the lane map from Klar's freight dashboard. Add it to the shipments page."*

**Dashboards**

- *"What dashboards does Klar have? Show me the ones that would suit a logistics app."*
- *"Use Klar to add the Sentinel dashboard to this app on a `/health` route."*
- *"Install Klar's Halo dashboard and adapt it to our B2B webinar funnel."*

### What the assistant does for a chart

| Step | Tool call | What comes back |
|---|---|---|
| 1. Discover | `list_charts()` or `list_charts({ query: "survival" })` | Every (matching) chart on one line: `id · name · collection · kind · tags` |
| 2. Read the contract | `get_chart({ id: "sci-kaplan-meier" })` | Props with comments, data types, a usage example, files and packages |
| 3. Install | `install_chart({ project_dir: "/abs/app", ids: ["sci-kaplan-meier"] })` | Files written, packages to add, the CSS import, an import line and JSX per chart |
| 4. Wire | (edits your code) | Adds the packages, `@import './klar/klar.css';`, renders the chart in `<ThemeScope>` |
| 5. Feed data | (edits your code) | Maps your data to the chart's props |
| 6. Verify | (runs your build) | Fixes whatever breaks |

Example for *"Use Klar to add a Kaplan–Meier chart to this page"*:

```text
→ list_charts({ "query": "kaplan meier" })
  1 chart, best match first (of 145):
  sci-kaplan-meier · Kaplan–Meier survival · science · stats · kaplan-meier, survival, step-line, confidence-interval, clinical, censoring, log-rank

→ get_chart({ "id": "sci-kaplan-meier" })
  # Kaplan–Meier survival (sci-kaplan-meier)
  ## Props
  export interface KaplanMeierProps {
    /** Two or three arms; the first is the reference for hazard ratios. */
    arms: SurvivalArm[]
    height?: number
    …
  ## Data types
  interface SurvivalSubject { time: number; event: boolean }
  interface SurvivalArm { id: string; label: string; subjects: SurvivalSubject[] … }
  ## Usage
  import { KaplanMeier } from './klar/components/charts/science/KaplanMeier'
  <ThemeScope theme="light" accent="#8b5cf6"><KaplanMeier arms={survivalArms} height={540} … /></ThemeScope>

→ install_chart({ "project_dir": "/Users/you/app", "ids": ["sci-kaplan-meier"] })
  Installed 1 chart into /Users/you/app/src/klar
  Wrote 12 files; skipped 0 existing.
  1. Install missing packages: npm install clsx@^2.1.1 tailwind-merge@^3.7.1 @fontsource-variable/inter@^5.3.0
  2. CSS: … @import './klar/klar.css';
  3. import { ThemeScope, KaplanMeier } from './klar'
```

Other useful sequences:

- *"List Klar charts tagged funnel"* → `list_charts({ tag: "funnel" })`. The vocabulary is in `list_chart_tags()`.
- *"Something for comparing two periods"* → `list_charts({ kind: "comparison", standalone_only: true })`.
- *"Just the lane map from the freight dashboard"* → `search({ query: "freight" })` →
  `get_dashboard({ slug: "meridian" })` (lists the ids of its charts) → `install_chart({ ids: ["lane-map"] })`.
- Chart ids are forgiving: `candlestick`, `fin-candlestick` and `Candlestick` all resolve; a miss
  returns a "did you mean" list.

### What the assistant does for a dashboard

1. `list_dashboards` (optionally `query` / `category`), then `get_dashboard` with a slug **or a name**
   (`"meridian"`, `"Meridian Freight"`, `"freight control tower"`) to see the preview, the charts
   inside and the file list;
2. `get_guide("setup")`, and a look at your project (React version, Tailwind, bundler, stylesheet);
3. `install_dashboards` with your project's path, which writes the kit and the dashboard into `src/klar/`;
4. missing packages, the CSS import, and a page that renders the dashboard;
5. your build or dev server, fixing any errors;
6. if you asked for changes, `get_guide("design")` and then brand, data and copy.

### Prompts

In clients that support MCP prompts (Claude Code: type `/` and pick `klar:…`):

- **`add_chart`**: `show` (what the chart should show) and an optional `id`. Walks the assistant
  through list → choose → get → install → wire → adapt.
- **`replicate_dashboard`**: `slug` (or name) and an optional `adapt_to` description.

## 5. What gets added to your project

**One or more charts** (`install_chart`): only what they import.

```
src/klar/
  klar.css                                  design tokens, textures, motion (scoped to .klar)
  index.ts                                   exports ThemeScope and every installed chart
  klar.json                                 which charts were installed one by one
  lib/                                       the helpers the chart uses (cn, useMeasure…)
  components/ThemeScope.tsx                  required wrapper: light/dark and accent
  components/charts/finance/Candlestick.tsx  the chart
  components/charts/finance/util.ts, parts.tsx   what it imports
```

A candlestick is about a dozen files; nothing from the shell, the UI kit or any dashboard comes along unless
the chart imports it. A bespoke chart also brings its dashboard's `data.ts`.

**A dashboard** (`install_dashboards`): the whole kit plus the dashboard.

```
src/klar/
  klar.css, index.ts
  lib/                 helpers (cn, useMeasure, formatting, deterministic data)
  components/          ThemeScope, shell/, ui/, charts/
  dashboards/<slug>/   each installed dashboard, with its own data.ts and bespoke charts
```

Two small edits wire either up (the assistant does this for you):

```css
/* your main stylesheet */
@import 'tailwindcss';
@import './klar/klar.css';
```

```tsx
import { ThemeScope, Candlestick } from './klar'

export function Prices({ candles }: { candles: Candle[] }) {
  return (
    <ThemeScope theme="dark" accent="#16a34a">
      <Candlestick data={candles} symbol="ACME" height={420} />
    </ThemeScope>
  )
}
```

- Existing files are never overwritten unless you ask for it.
- Imports are rewritten to relative paths, so no path alias is needed.
- Installing more charts later adds their files and updates `index.ts`; shared files are reused.
- Klar's tokens only apply inside `<ThemeScope>`, so your existing Tailwind or shadcn/ui theme is not
  affected.
- Packages a chart may need: `clsx`, `tailwind-merge`, `@fontsource-variable/inter`, and
  `lucide-react` for charts that use icons. The tool reports exactly which are missing.

## 6. Tools reference

Charts first; this is also the order to present them in.

| Tool | Inputs | Returns |
|---|---|---|
| `list_charts` | all optional: `query` (fuzzy), `tag`, `kind`, `collection` (or a dashboard slug/name), `standalone_only`, `limit` | One line per chart: `id · name · collection · kind · tags`. No arguments returns **all** charts (under 20k characters) so the assistant can choose |
| `get_chart` | `id` (id, short id, component name or name); `target_dir` (default `src/klar`) | Description, tags, props and data types from the source, usage example, files and packages needed, standalone or bespoke (and which dashboard) |
| `install_chart` | `project_dir` (absolute, required); `ids` (required); `target_dir` (default `src/klar`); `overwrite` (default `false`); `dry_run` (default `false`) | Files written and skipped, missing packages, the CSS import step, an import line and usage snippet per chart |
| `list_chart_tags` | none | Every tag with its count, plus kinds, collections and dashboards with counts |
| `search` | `query`; `limit` (default 12) | Charts and dashboards together, ranked |
| `list_dashboards` | optional `query` (fuzzy), `category` | Dashboards with summary, category, theme, accent, signature visuals and the ids of their charts |
| `get_dashboard` | `slug` (slug or name); `preview`: `default` \| `light` \| `dark` \| `both` \| `none` | Details, the charts it contains, files with line counts, kit modules used, and preview image(s) |
| `install_dashboards` | `project_dir` (absolute, required); `dashboards` (slugs, names or `["all"]`, default `[]`); `target_dir`; `include_kit` (default `true`); `overwrite`; `dry_run` | Files written and skipped, missing packages, and the next steps |
| `list_components` | none | Kit modules (shell, UI, charts, lib) and their exports |
| `read_file` | `path`, e.g. `components/charts/finance/Candlestick.tsx`, `dashboards/orbit/index.tsx`, `klar.css` | The file's source (kit imports use the `@/` alias) |
| `get_guide` | `topic`: `charts` \| `setup` \| `design` | The chart workflow, the setup and wiring guide, or the guide for adapting and building dashboards |

| Prompt | Arguments |
|---|---|
| `add_chart` | `show` (required), `id` (optional) |
| `replicate_dashboard` | `slug` (required), `adapt_to` (optional) |

`install_chart` and `install_dashboards` are the only tools that write files, and only inside
`project_dir/target_dir`.

The same list, one line each (for menus and landing pages):

1. `list_charts`: every chart with its tags, or a filtered and fuzzy-searched list
2. `get_chart`: one chart's props, data types, usage example and files
3. `install_chart`: copies the chosen charts, and only what they import, into your project
4. `list_chart_tags`: the tags, kinds and collections you can filter by
5. `search`: charts and dashboards together, ranked
6. `list_dashboards`: the example dashboards, their purpose and the charts inside
7. `get_dashboard`: files, charts and preview screenshots of one dashboard
8. `install_dashboards`: copies the kit and whole dashboards into your project
9. `list_components`: every shell, UI and chart module with its exports
10. `read_file`: the source of any part, to study or adapt
11. `get_guide`: the chart workflow, setup steps, or how to adapt the design

## 7. Troubleshooting

**The server doesn't appear or shows as failed**
- Run the command from your config in a terminal (`npx -y klar-mcp`). It should start
  and wait silently; any error appears there.
- GUI apps (Cursor, Windsurf, Claude Desktop) may not see your shell's `PATH`, so `npx` or `node` can't
  be found. Use absolute paths: run `which node` (or `where node` on Windows) and put that path in
  `command`.
- On Windows, if `npx` fails, use `"command": "cmd", "args": ["/c", "npx", "-y", "klar-mcp"]`.
- Restart or reload the tool after editing its config.

**The chart or dashboard renders without styles**
- `klar.css` must be imported after `@import 'tailwindcss';` in the stylesheet your app loads.
- The component must be inside `<ThemeScope>`.
- The project must use Tailwind CSS **v4**. A v3 project (with `tailwind.config.js` and
  `@tailwind base;`) needs upgrading first; ask the assistant to do it.
- If `src/klar` is git-ignored, Tailwind won't scan it. Add `@source './klar';` to the stylesheet.

**The layout looks cramped or panels are missing**
- A dashboard fills its parent. Give the container a height (`h-screen`) and enough width. They are
  designed for 1280–1600px and hide side panels on narrower frames.

**Next.js**
- Dashboards use React state and effects, so render them from a client component (`'use client'`).

**"No chart with id …"**
- The reply lists the closest ids. `list_charts` shows all of them; ids look like `fin-candlestick`,
  `sci-kaplan-meier`, `kit-gauge`, `spend-sankey`.

**A bespoke chart shows the dashboard's demo data**
- Bespoke charts read `src/klar/dashboards/<slug>/data.ts`, copied with the chart. Edit that file, or
  ask the assistant to lift the data into props. Standalone charts take data through props.

**"Skipped N existing" files**
- Klar is already installed there. Ask for `overwrite: true` to replace the files with fresh copies.
  This discards local edits to those files.

## 8. Updating and removing

- **Update:** with `npx`, the latest published version runs automatically. With a local checkout, pull
  the repo, run `npm run build:packages` at the repo root, then reinstall charts or dashboards with
  `overwrite: true` if you want the new versions in your project.
- **Remove from a project:** delete `src/klar/` and the `@import` line for `klar.css`.
- **Remove the server:** `claude mcp remove klar`, or delete the `klar` entry from your tool's MCP
  config.
