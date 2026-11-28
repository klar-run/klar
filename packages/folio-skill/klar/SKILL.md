---
name: klar
description: Find, install and wire Klar's hand-drawn React + Tailwind v4 charts, one component at a time, and the example dashboards built from them. Use when the user wants a chart that does not look like a chart-library default (line, bar, area, funnel, Sankey, heatmap, treemap, candlestick, Kaplan–Meier, forest plot, volcano plot, PCA biplot, dose–response, control chart, forecast band, variance chart, tornado, decomposition tree, Gantt, gauge, radar, sparkline and many more), asks for a "Klar chart", wants a premium dashboard, admin or analytics screen, or asks to replicate a Klar dashboard (Orbit, Lumen Clinic, Hearth, Beacon, Meridian Freight, Recur, Sentinel, Cadence, Atrium, Fieldstone, Halo, Synapse).
---

# Klar charts and dashboards

Klar is a library of charts drawn directly in SVG with Tailwind CSS v4 tokens (no chart library),
designed for light and dark. **Charts are the product**: each is one component you can install on
its own. The 12 dashboards are complete example screens built from those charts, plus an app shell
and UI primitives.

Everything below is relative to this skill's folder (the directory containing this SKILL.md):

- `references/catalog.md`: every chart (id, component, kind, tags), every dashboard and every kit module
- `references/charts.md`: the chart workflow in detail: choosing, props, data, rules
- `references/setup.md`: requirements, CSS wiring, rendering, troubleshooting
- `references/guide.md`: how to adapt a dashboard and build new screens to the same standard
- `kit/charts.json`: the chart manifest (tags, files and packages per chart)
- `kit/previews/<slug>-light.jpg`, `<slug>-dark.jpg`: screenshots of each dashboard
- `kit/`: the source (`@/` imports point at the kit root)
- `scripts/install.mjs`: lists, describes and installs charts and dashboards

## Add a chart (the usual request)

1. **Discover.** List the charts and pick by what the data should show, not by name alone:
   ```bash
   node <skill-dir>/scripts/install.mjs --list-charts                  # all, one line each: id · name · collection · kind · tags
   node <skill-dir>/scripts/install.mjs --list-charts --query "funnel" # fuzzy; also --tag, --kind, --collection, --standalone
   node <skill-dir>/scripts/install.mjs --list-tags                    # the vocabulary
   node <skill-dir>/scripts/install.mjs --search "freight"             # charts and dashboards together
   ```
   Prefer a standalone chart (collections `basic`, `kit`, `finance`, `science`, `bi`, `tech`): it takes
   data through props. Bespoke charts (`dashboard`) were drawn for one product and usually read that
   dashboard's `data.ts`.
2. **Read the contract.** Props, data types, a usage example and the files it needs:
   ```bash
   node <skill-dir>/scripts/install.mjs --chart-info sci-kaplan-meier
   ```
3. **Check the project.** Find `package.json`, the React version, whether Tailwind v4 is set up, the
   bundler and the main stylesheet. Read `references/setup.md` if Tailwind is missing.
4. **Install.** From the project root; never retype the files by hand:
   ```bash
   node <skill-dir>/scripts/install.mjs --project . --charts fin-candlestick,sci-kaplan-meier
   ```
   It copies each chart and exactly the files it imports, plus `klar.css` and `ThemeScope`, into
   `src/klar/`, rewrites imports to relative paths, and prints the import and usage lines.
   Options: `--target src/klar` (default), `--overwrite`, `--dry-run`, `--kit` (also copy the whole kit).
5. **Wire it up.** Install the packages it reports as missing, add `@import './klar/klar.css';`
   (path relative to the stylesheet) right after `@import 'tailwindcss';`, and render:
   ```tsx
   import { ThemeScope, Candlestick } from './klar'

   <ThemeScope theme="light" accent="#3366ff">
     <Candlestick data={candles} height={420} />
   </ThemeScope>
   ```
6. **Feed it real data.** Map the project's data to the prop types from step 2. The names in the
   printed usage (`data={candles}`) are demo variables; replace them.
7. **Verify.** Run the type-check, build or dev server and fix errors. Take a screenshot if you can.

## Add a whole dashboard

1. **Choose.** `node <skill-dir>/scripts/install.mjs --list` (or `--list --query "sales"`), read
   `references/catalog.md`, and view the preview images before recommending. If the user only wants
   one visual from a dashboard, install that chart instead (each dashboard's chart ids are listed in
   the catalog).
2. **Install.** `node <skill-dir>/scripts/install.mjs --project . --dashboards orbit,halo`
   (`--dashboards all`, `--no-kit` when the kit is already there). Names work too: `--dashboards "Meridian Freight"`.
3. **Wire it up** as above, and render the dashboard inside
   `<ThemeScope theme accent className="h-screen">` on a page or route. For Next.js the page must be a
   client component.
4. **Adapt** (when asked). Follow `references/guide.md`: brand, then data (`data.ts`), then copy;
   keep the signature charts and the craft details; keep both themes working.

## Rules

- Every Klar component must render inside `<ThemeScope>`; the tokens exist only in its `.klar` scope.
- Don't add a chart library to "simplify" a chart. Change its data or props, not its drawing.
- Pass colours as tokens (`var(--accent)`, `var(--blue)`, `var(--fg-3)`…), not hex, so dark mode works.
- Don't hard-code white/black surfaces; use the tokens (`bg-surface`, `text-fg`, `border-border`…).
- Leave files outside the install folder alone, apart from the stylesheet import and the page that
  renders the chart or dashboard.
- Re-running the installer never overwrites existing files unless `--overwrite` is passed.
