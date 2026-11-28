# Klar design guide — adapting and building dashboards

Klar dashboards are meant to look like a design studio made them for one product. When you
replicate or adapt one, keep that standard: it is the point of the library.

## Replicating a dashboard

1. Install it with the Klar installer, wire `klar.css`, render it inside `<ThemeScope>` (see setup).
2. Confirm it renders before changing anything.
3. Adapt in this order:
   - **Brand**: product name, logo mark (`LogoTile` or a small custom SVG), accent colour (the
     `accent` prop on `ThemeScope`).
   - **Data**: each dashboard keeps its numbers in `data.ts` (or at the top of `index.tsx`). Replace
     them with the user's real data or API calls. Keep totals internally consistent: shares add to
     100%, KPI figures match the charts that break them down.
   - **Copy**: navigation labels, titles and subtitles in the user's domain language.
   - **Remove** panels that don't apply instead of leaving placeholder content.
4. Keep the bespoke charts. They are the signature of each screen; swap their data, not the chart.

## Building a new dashboard in the same style

Start from the kit (`components/shell`, `components/ui`, `components/charts`) and copy the
structure of the closest existing dashboard.

**Layout**
- Root is `<AppFrame>` (fills its parent). Combine `Rail`, `Sidebar`, `MainPanel` (with `TopBar`),
  `Body`, `Content` and an optional `Aside`. Vary it: rail + inner sidebar, full-height sidebar, or a
  top navigation bar.
- Responsive with container queries on the frame: `@4xl/app:`, `@5xl/app:`, `@6xl/app:`,
  `@7xl/app:`. Design for 1440–1600px; it must not break at 1280px.
- The first screen (about 1600×1000) should look complete: KPIs plus one hero visual, no dead space.

**Tokens** (only valid inside `ThemeScope`)
- Surfaces: `bg-panel`, `bg-surface`, `bg-surface-2/3/4`; text: `text-fg`, `text-fg-2/3/4`;
  borders: `border-border`, `border-border-strong`; inverted: `bg-invert text-invert-fg`.
- Colours: `blue green lime orange amber red violet pink teal sky accent` (also as CSS vars, e.g.
  `var(--blue)`). Tint with `color-mix(in oklab, var(--blue) 12%, transparent)`.
- Utilities: `hatch` (diagonal hatching), `dot-grid` (dot texture), `num` (tabular figures),
  `anim-grow-y`, `anim-grow-x`, `anim-fade`, `scroll-thin`.
- Never hard-code white or black surfaces; both themes must look intentional.

**Charts**
- Measure with `useMeasure()` and draw SVG in real pixels; never stretch with
  `preserveAspectRatio="none"`. Use `useId()` for gradient ids.
- Main charts get hover states or tooltips (`Tooltip` from the kit).
- Use deterministic data helpers (`seeded`, `series`); never `Math.random()` during render.
- Give each screen at least two signature visuals that fit its subject (a flow for a funnel, a map
  for logistics, a heatmap for latency) instead of generic bars and lines everywhere.

**Craft details that make it look expensive**
- Cards `p-5`/`p-6`, grid gaps 16–20px, 15px card titles, 13px muted subtitles.
- Big figures: `text-[34px]` or larger, `font-medium`, tight tracking, `num`.
- Hairline borders, subtle textures, soft tinted badges, avatar stacks, status dots, `Live` pills.
- Micro details: target lines, callout pins, legends with values, deltas with arrow chips, inline
  sparklines in tables, ring indicators, keyboard hints.
- Copy in sentence case with plain verbs. Buttons say what they do.

## Checking your work

Render both themes at 1600×1000 and 1280×860 and look for overflow, truncation, cramped spacing,
empty regions and low contrast in dark mode. Fix them before calling it done.
