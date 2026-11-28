# Folio dashboard brief (read fully before writing code)

Folio is a library of 12 premium, tailor-made dashboards. The client wants work that looks like a
$10k design-studio engagement — **not** a generic admin template. Every dashboard is a fictional
product with its own identity, real-sounding data and at least two **signature visuals** that you
won't find in a stock chart library.

## Stack
React 19 + Vite + TypeScript + Tailwind v4 (tokens in `src/styles.css`), lucide-react icons,
custom SVG charts. **Do not install npm packages** (other agents work in parallel). Path alias `@/` = `src/`.

## Where things live
- `src/styles.css` — design tokens (CSS vars). Light by default; `.dark` swaps them. Use token classes:
  `bg-panel bg-surface bg-surface-2/3/4 text-fg text-fg-2/3/4 border-border border-border-strong
  bg-invert text-invert-fg`, colours `blue green lime orange amber red violet pink teal sky accent`.
  Utilities: `hatch` (diagonal hatching), `dot-grid` (dot texture), `num` (tabular numbers),
  `anim-grow-y`, `anim-grow-x`, `anim-fade`, `scroll-thin`.
- `src/components/shell` — AppFrame, Rail/RailItem/RailDivider, MainPanel, TopBar, Breadcrumb, Body,
  Content, Aside, Sidebar, NavItem, NavGroup, NavTree, LogoTile, Wordmark.
- `src/components/ui` — Button, IconButton, SelectButton, Badge, StatusDot, Delta, Avatar (initials |
  photo), AvatarStack, IconTile, Kbd, SearchField, Progress, Divider, Legend, Card, CardHeader,
  SectionTitle, StatCard, Metric, Tabs, Segmented, PageHeader, GithubMark, SlackMark.
- `src/components/charts` — HatchColumns, SegmentMeter, StackBar, PillMeter, BarChart, Tooltip,
  niceMax, AreaChart, Sparkline, Pulse, smoothPath, linePath, Ring, Donut, Gauge, Radar, RadialBars,
  polar, arcPath, sectorPath, DotMatrix, TickBars, DotColumns, Heatmap, StatusStrip, Waffle.
- `src/lib` — `cn`, `useMeasure` (ResizeObserver size for pixel-exact SVG), `fmt`, `seeded`, `series`
  (deterministic data — never use Math.random at render), `useTheme`.
- **Reference implementation: `src/dashboards/orbit/`** — read it first. Match or beat its finish.
- Inspiration images (the quality bar): (reference screenshots, kept locally)
  (1 dark project workspace, 2/3 clinic insights, 4 finance budget board, 5 light project workspace,
  6 dark activation + agent panel). Look at them.

## Rules
1. **Only edit files inside your own `src/dashboards/<slug>/` folder(s).** Never edit shared files
   (`components/`, `lib/`, `styles.css`, `registry.ts`). If you need a new chart or a variant, build it
   inside your folder (e.g. `src/dashboards/<slug>/charts/Sankey.tsx`). Shared components are good
   building blocks, but your signature visuals must be bespoke.
2. Default export from `src/dashboards/<slug>/index.tsx` is the dashboard. It must render
   `<AppFrame>` at the root and fill its parent (it is shown full-screen AND as scaled previews).
3. Responsive via **container queries on the frame**, not viewport breakpoints: use `@3xl/app:`,
   `@4xl/app:`, `@5xl/app:`, `@6xl/app:`, `@7xl/app:` variants (frame is a `@container/app`). Design for
   1440–1600px wide first; it must not break at 1280px. Sidebar/Aside already hide on narrow frames.
4. Both themes must look intentional. Each dashboard has a default theme (see registry), but the user
   can toggle; check **light and dark** screenshots. Never hardcode white/black surfaces — use tokens.
   Chart colours: use CSS vars (`var(--blue)`, `var(--accent)`, `color-mix(in oklab, …)`).
5. SVG charts: measure with `useMeasure()` and draw in real pixels (no `preserveAspectRatio="none"`
   distortion). Use `useId()` for gradient ids. Add hover states/tooltips on the main charts.
6. Data: realistic, specific, internally consistent (percentages add up, totals match). No lorem
   ipsum, no "Item 1". Names are fictional; don't use real companies' brands.
7. Copy: sentence case, plain verbs, specific labels. Buttons say what they do.
8. Visual craft checklist (what makes the refs look expensive):
   - generous but tight spacing rhythm (cards `p-5`/`p-6`, grid gaps 16–20px), 15px card titles,
     13px muted subtitles, big numbers `text-[34px]+ font-medium tracking-tight num`
   - hairline borders, subtle textures (hatch tracks, dot grids), soft tinted badges, avatar stacks
   - colour used sparingly and meaningfully; one accent per product + semantic colours
   - micro details: callout pins, target lines, legends with values, deltas with arrow chips,
     inline sparklines in tables, ring indicators, kbd hints, status dots, "Live" pills
   - an entrance animation on charts (`anim-grow-y` etc.) is fine; no gratuitous motion
   - fill the screen: no empty dead zones; the first viewport (1600×1000) must look complete
9. Vary the layout between dashboards (rail vs. full sidebar vs. top nav; with/without right aside)
   as specified in your task. Don't clone Orbit's layout unless told to.
10. Keep each file readable; split big dashboards into a few files in the folder.

## Verify (mandatory, iterate until it is excellent)
- Dev server is already running at http://localhost:5173 (do NOT start another).
- Screenshot: `node scripts/shot.mjs <slug> light` and `node scripts/shot.mjs <slug> dark`
  → writes `.shots/<slug>-<theme>.png`; then Read the PNG and critique it like a design director.
  For the area below the fold use a tall viewport: `node scripts/shot.mjs <slug> light .shots/<slug>-tall.png 1600 2200`.
  Also check 1280 wide: `node scripts/shot.mjs <slug> light .shots/<slug>-1280.png 1280 860`.
  The script prints `PAGE ERRORS:` if the page threw — fix all of them.
- Typecheck only your files: `npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep "dashboards/<slug>"`
  (errors in other agents' folders are not yours; ignore them).
- Do at least two critique→fix passes per dashboard. Look for: overflow/truncation, cramped or
  misaligned elements, empty regions, low contrast in dark mode, charts that look generic.
