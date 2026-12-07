---
name: klar
description: Add a chart or dashboard to a React project with Klar (145 hand-drawn SVG charts, no chart library). Use when the user asks for a chart, graph, plot, dashboard, KPI card or data visualization in React or Next.js — line, bar, area, pie, funnel, Sankey, heatmap, treemap, candlestick, order book, yield curve, Kaplan–Meier, forest plot, volcano plot, Manhattan plot, clustered heatmap, PCA biplot, dose–response, Bland–Altman, Q–Q plot, ternary plot, forecast band, control chart (SPC), variance chart (IBCS), tornado chart, decomposition tree, horizon chart, quadrant matrix, choropleth map, proportional symbol map, population pyramid, circle packing, pictogram, ROC and precision–recall curves, confusion matrix, contour density, UpSet plot, beeswarm, small multiples, error bars, Nightingale rose, burndown, cumulative flow, latency CDF, adjacency matrix, arc diagram, monthly returns, option payoff, flame graph, Gantt, chord, gauge, radar, sparkline — or mentions Klar.
---

# Klar charts

Klar is a library of hand-drawn React charts in plain SVG, light and dark, MIT. The `klar` MCP server
in this plugin knows every chart and dashboard.

## Add a chart

1. `list_charts` (or `search` with what the user wants to show) and pick the chart whose data shape fits.
2. `get_chart(id)` for its props, data types and a usage example.
3. Choose how to bring it in, matching the project:
   - **Wants a dependency** (default for most apps): `npm i klar-charts`, import the stylesheet once
     (`@import 'klar-charts/tailwind.css';` after `@import 'tailwindcss';` in a Tailwind v4 project,
     otherwise `import 'klar-charts/styles.css'`), then `import { ThemeScope, <Chart> } from 'klar-charts'`.
   - **Wants to own and edit the source**, or the chart is bespoke to a dashboard: `install_chart`
     (copies only the files it needs), or `npx shadcn@latest add https://klar.run/r/<id>.json` in a shadcn project.
4. Render it inside `<ThemeScope theme="light" | "dark" accent="#hex">` and map the user's data to the props.
5. Run the project's type-check or build and fix anything it reports.

## Add a dashboard

`list_dashboards` → `get_dashboard(slug)` (shows a preview) → `install_dashboards`, then render it inside
`<ThemeScope className="h-screen">` and replace the sample data in its `data.ts`.

Docs: https://klar.run/docs
