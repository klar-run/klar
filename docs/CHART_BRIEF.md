# Folio advanced charts brief (read fully before writing code)

We are adding ~29 advanced, reusable charts to the Folio kit, grouped in four collections:
**finance**, **science**, **bi**, **tech**. The bar is a $10k design studio: precise, detailed,
beautiful in light and dark, never a generic chart-library look. Folio uses no chart library; every
chart is hand-written SVG (or canvas for very dense rasters).

## Read first
- `docs/DASHBOARD_BRIEF.md` (tokens, conventions; ignore the dashboard-only parts).
- `src/components/charts/*.tsx`: the existing kit (`bars.tsx` has `Tooltip`, `niceMax`; `lines.tsx`
  has `smoothPath`, `linePath`; `radial.tsx` has `polar`, `arcPath`, `sectorPath`). Reuse helpers.
- `src/lib/use-measure.ts`, `src/lib/format.ts` (`fmt`, `seeded`, `series`), `src/lib/cn.ts`.
- `src/pages/charts/catalog.ts` (the `ChartEntry` type and `kinds`) and `src/pages/charts/specimens.tsx`
  (how existing atlas specimens are framed — match that framing).
- Best existing bespoke charts for the quality bar: `src/dashboards/halo/SpendSankey.tsx`,
  `src/dashboards/synapse/Streamgraph.tsx`, `src/dashboards/sentinel/LatencyHeat.tsx`,
  `src/dashboards/recur/CohortTriangle.tsx`, `src/dashboards/meridian/LaneMap.tsx`.

## Where your files go (only edit these)
- Components: `src/components/charts/<collection>/<ChartName>.tsx`, re-exported from
  `src/components/charts/<collection>/index.ts` (replace the placeholder `export {}`).
  Shared helpers for your collection: `src/components/charts/<collection>/util.ts`.
- Demo data + atlas entries: `src/pages/charts/advanced/<collection>.tsx`, exporting
  `<collection>Charts: ChartEntry[]` (already imported by the catalog). Put demo datasets in
  `src/pages/charts/advanced/<collection>-data.ts` if large.
- Do NOT edit anything else (other agents work in parallel). No npm installs.

## Component rules
1. **Reusable API.** Typed props for data (plain arrays/objects), `height`, optional colours,
   formatters (`format?: (v: number) => string`), and feature toggles. Sensible defaults. A short JSDoc
   on each export saying what it shows and the data shape. Export the data types too.
2. **Tokens only.** Inside `.folio` scope: `var(--fg)`, `--fg-2/3/4`, `--surface*`, `--border*`,
   `--accent`, `--blue --green --red --amber --orange --violet --pink --teal --sky --lime`. Mix with
   `color-mix(in oklab, …)`. Never hard-code white/black; both themes must look intentional.
   Finance up/down = `var(--green)` / `var(--red)`. Diverging ramps: red ↔ surface ↔ blue/green.
3. **Pixel-exact.** Measure with `useMeasure()`, draw in real pixels, no `preserveAspectRatio="none"`.
   `useId()` for gradient/clip ids. Text: 11–12px axis labels `fill-fg-3`, `num` class for figures.
4. **Interactive.** Every chart has a hover state: crosshair/readout, highlighted mark, linked
   highlighting, or tooltip (use the kit `Tooltip` or a richer custom one). Keyboard focus is a bonus.
5. **Detail.** Axes with nice ticks, gridlines that recede, annotations (targets, medians, CI labels,
   last-value tags), legends with values, units. Small entrance animation is fine (`anim-*` classes).
6. **Performance.** Up to ~3,000 SVG marks is fine. Denser rasters (spectrogram, large heatmaps) draw
   to a `<canvas>` sized with `devicePixelRatio`, reading colours with
   `getComputedStyle(el).getPropertyValue('--blue')` (re-read when the theme changes: depend on a
   `useTheme()` value from `@/lib/theme`), with SVG overlays for axes and hover.
7. **Deterministic.** Demo data from `seeded()` / closed-form functions. No `Math.random()` in render.
   Data must be realistic for the domain (plausible prices, p-values, survival rates, latencies).
8. **Accessible.** Root `<figure>` or `<div role="img" aria-label="…">` with a meaningful label.

## Atlas entries
Each chart gets one `ChartEntry`:
`{ id, name, description (one plain sentence: what it shows and why it's useful), kind, source:
'<collection>', file: 'src/components/charts/<collection>/<File>.tsx', exportName, render, span (2|3|4|6
sixths of the grid), minW?, h }`.
Kinds you can use: `markets`, `stats`, `relationship`, `hierarchy`, `flow`, `time`, `distribution`,
`schedule`, `comparison`, `part`, `progress`, `space`. The `render` is a component that frames the
chart like the existing specimens (a `Card` with `CardHeader` title/subtitle and maybe a small
control), showing a realistic, named scenario (e.g. "NVDA-like ticker, 120 sessions").

## Verify (mandatory)
- Dev server is running at http://localhost:5173 (do not start another). New folders sometimes need
  `touch src/styles.css` once for Tailwind to pick up classes.
- View your collection in the atlas: `http://localhost:5173/charts?from=<collection>` and with
  `&theme=dark`. Write a Playwright script in your scratchpad (import
  `node_modules/playwright/index.mjs`,
  `chromium.launch({ channel: 'chrome' })`, viewport 1440×900), scroll through, screenshot, Read the
  PNGs and critique like a design director. Also hover the main area of each chart and screenshot the
  hover state. Fix every page/console error. Iterate at least twice.
- Typecheck: `npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep -E "charts/<collection>|advanced/<collection>"`.
