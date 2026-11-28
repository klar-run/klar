# Folio product assessment

_Written 2026-11-28. Market notes come from general knowledge as of mid-2026, not a fresh web search._

## Summary

Folio is useful for real projects today as a **starting point you own and adapt**. It is not yet a
drop-in replacement for paid chart libraries (Highcharts, amCharts, SciChart, TradingView). The design
quality is at a paid level; the engineering hardening behind it isn't yet.

## Where it stands in the market

Collections that overlap with parts of Folio:

| Category | Examples | What they offer | Gap compared to Folio |
|---|---|---|---|
| Chart libraries | Apache ECharts, D3 / Observable, Nivo, visx, Recharts, Unovis | Most chart types, including Sankey, candlesticks, parallel coordinates | Generic look; heavy theming or custom D3 work needed |
| Science / finance specialists | Plotly, TradingView Lightweight Charts, SciChart | Statistical charts; high-performance finance charts | Functional rather than designed; single domain |
| React + Tailwind kits | Tremor, shadcn/ui charts, Tailwind Plus | Clean dashboard components in the same stack | Simpler charts (mostly Recharts), few complete screens |
| AI-installable components | shadcn/ui registry + MCP, 21st.dev, Magic UI | Install components from a coding assistant | UI primitives or marketing blocks, not dashboards or advanced charts |
| Design galleries | Dribbble, Behance, Figma kits | Dashboards at this visual level | Pictures, not working code |

What Folio combines that we haven't seen in one place:

1. Complete product screens (12), each with its own brand, data and layout.
2. No chart library underneath: survival curves, meta-analysis, force layouts, FFTs and squarified
   treemaps are implemented directly.
3. Every chart designed for both light and dark, with tokens scoped so they don't clash with a host theme.
4. An MCP server and an agent skill that install it into a project.

The individual chart types are not unique (ECharts or D3 can draw all of them). The combination of
finished design, both themes, realistic data and installation through an AI tool is.

## Strengths

- **Design quality** at or above what most paid libraries look like out of the box.
- **Specialised charts with real maths**: Kaplan–Meier with Greenwood intervals, log-rank tests,
  DerSimonian–Laird meta-analysis, OLS confidence and prediction bands, FFT spectrograms, squarified
  treemaps, critical-path Gantt.
- **Ownership**: the MCP copies source into the project (the shadcn/ui model). No licence fees or
  lock-in, and an AI assistant can change anything.
- **The install flow works**: tested end to end in a fresh Vite app. It installed, built, rendered
  identically to the originals and left the host app's theme untouched.

## Gaps compared to paid libraries

Measured on 2026-11-28 across `src/components/charts` (37 chart files, about 13,200 lines):

| Area | Finding | Impact |
|---|---|---|
| Tests | 0 test files, including for the statistics | Maths must be validated against R or SciPy before use in published science or regulated finance |
| Touch | 33 of 37 chart files respond only to mouse events | Hover readouts mostly don't work on phones and tablets |
| Locale | Number and date formatting is fixed to `en-US` in 8 files | European formats (1.234,56 €) need work |
| Export | No PNG, SVG or CSV export | Reports often require it; paid libraries all have it |
| Scale | Mostly SVG, comfortable to a few thousand points; 2 charts use canvas | No streaming data, millions of points, or zoom/pan on time series |
| Accessibility | Labels present (29 files) but no data-table fallback; uneven keyboard support | Screen-reader users get a summary, not the data |
| Dashboards | Data is baked into each dashboard's `data.ts` | Real products reuse the charts and shell and wire in their own data |

## The MCP from a user's point of view

**Works well**
- An assistant can preview a dashboard, install it, wire it up and adapt it in minutes.
- Copying code in (rather than importing a package) suits premium design, because people customise.

**Missing**
- No tool to install a single chart; asking for one chart installs the whole kit.
- No per-chart prop documentation; the assistant has to read the source.
- Copied files never receive updates (the trade-off for owning the code).

## Fit for a special project

**Good fit now:** internal tools, client dashboards, investor or board reporting, product analytics,
demos and prototypes. Data in the thousands of points, mostly desktop use.

**Harden first:**
- Published science or regulated finance: validate the maths.
- Public, mobile-heavy apps: add touch support.
- Real-time trading screens: performance work (canvas or WebGL, streaming).

## Licensing

- `packages/folio-mcp/package.json` declares MIT, but the repository has no LICENSE file.
- MIT lets anyone take and resell everything for free, and it can't be withdrawn once published.
- If Folio may be sold, decide the model before publishing. A common approach is a free core (shell,
  basic charts) with a paid tier for advanced dashboards and charts, as Tailwind Plus does.

## Roadmap to paid-library standard

In priority order; items 1–4 decide whether people would pay for it.

1. **Tests** for the statistics and finance maths, checked against reference values (R, SciPy, known
   textbook examples).
2. **Pointer events** in every chart, so hover readouts work on touch.
3. **Export and locale**: PNG/SVG/CSV export, and locale-aware number and date formatting.
4. **MCP upgrades**: `list_charts`, `install_chart` and per-chart prop docs.
5. **Accessibility**: a data-table fallback and consistent keyboard navigation.
6. **LICENSE** file matching the chosen business model.
