# Adding a Klar chart, end to end

Charts are Klar's main product. Each one is a single React component drawn in SVG (a few use
canvas) with Tailwind CSS v4 tokens; there is no chart library underneath. The dashboards are
examples built from them.

There are two families:

| Family | Collections | Data | Use when |
|---|---|---|---|
| **Standalone** | `basic`, `kit`, `finance`, `science`, `bi`, `tech` | Through props | Almost always: you pass your own data |
| **Bespoke** | `dashboard` (each belongs to one product) | Usually the dashboard's `data.ts`, installed with the chart | You want that exact visual and will edit its data file |

## The workflow

1. **Discover.** `list_charts` with no arguments returns every chart on one line
   (`id · name · collection · kind · tags`). Narrow it with `query` (fuzzy), `tag`, `kind`,
   `collection` or `standalone_only`. `list_chart_tags` shows the vocabulary. `search` looks through
   charts and dashboards together.
2. **Choose.** Match the chart to the *question* the data answers, not to a chart name the user
   happened to say:

   | The user wants to show… | Look at kind / tags |
   |---|---|
   | Change over time | `time` · line, area, streamgraph, calendar |
   | A total split into parts | `part` · donut, waffle, stacked bar, marimekko, treemap |
   | Ranking or A vs B | `comparison` · bar, dumbbell, slope, bump, bullet |
   | Stage-to-stage movement | `flow` · funnel, sankey, bridge / waterfall |
   | The shape of many values | `distribution` · histogram, raincloud, ridgeline, beeswarm, heatmap |
   | Two or more variables together | `relationship` · scatter, hexbin, correlation, parallel coordinates |
   | Uncertainty, tests, effects | `stats` · regression, Kaplan–Meier, forest plot |
   | Prices and risk | `markets` · candlestick, order book, yield curve, drawdown |
   | Progress to a target | `progress` · gauge, ring, bullet, pacing |
   | Plans and clocks | `schedule` · gantt, punchcard, timeline |
   | Trees, maps, graphs | `hierarchy`, `space` · sunburst, flame graph, network, map |
   | A tiny chart under a KPI | `micro` · sparkline, tick bars, pulse |

   Prefer a standalone chart. Pick a bespoke one only when its particular drawing is the point.
3. **Read the contract.** `get_chart({ id })` returns the props interface with its comments, the
   data types, a usage example taken from the Klar atlas, the files and packages the chart needs,
   and its designed size.
4. **Install.** `install_chart({ project_dir, ids: [...] })` copies the component and exactly the
   files it imports, plus `klar.css` and `ThemeScope`, into `src/klar/`. Imports are rewritten to
   relative paths. Existing files are left alone unless `overwrite: true`. Several ids in one call
   share their common files.
5. **Wire.** Do what the tool reports:
   - install the missing npm packages;
   - once per project, add `@import './klar/klar.css';` directly after `@import 'tailwindcss';`;
   - render the chart inside `<ThemeScope theme="light" accent="#3366ff">`, in a container that has
     a width (the chart fills it; height comes from its `height` prop).
6. **Feed it real data.** Map the project's data to the prop types. The names in the usage example
   (`data={candles}`) are the atlas's demo variables; replace them.
7. **Verify.** Run the type-check or build. If you can take a screenshot, look at it.

## Example

Request: *"Add a chart of weekly active users by plan to the analytics page."*

```
list_charts({ query: "area line over time", standalone_only: true })
get_chart({ id: "kit-area" })
install_chart({ project_dir: "/abs/path/to/app", ids: ["kit-area"] })
```

```tsx
import { ThemeScope, AreaChart } from './klar'

export function WeeklyActive({ weeks }: { weeks: { week: string; free: number; pro: number }[] }) {
  return (
    <ThemeScope theme="light" accent="#3366ff">
      <AreaChart
        data={weeks}
        xKey="week"
        series={[
          { key: 'pro', label: 'Pro', color: 'var(--accent)', area: true },
          { key: 'free', label: 'Free', color: 'var(--fg-3)' },
        ]}
        height={260}
      />
    </ThemeScope>
  )
}
```

(Check the real prop names with `get_chart`; they differ per chart.)

## Rules that keep charts looking right

- Everything renders inside `<ThemeScope>`. Outside it the tokens are undefined and the chart is unstyled.
- `theme` is `'light' | 'dark'`; `accent` is any CSS colour. Both themes are designed.
- Colours are tokens: `var(--accent)`, `var(--blue)`, `var(--green)`, `var(--red)`, `var(--amber)`,
  `var(--violet)`, `var(--fg)`, `var(--fg-3)`, `var(--surface)`, `var(--border)`. Pass tokens, not hex
  values, so dark mode keeps working.
- Wrap a chart in the kit's `Card` (install the kit, or use your own panel) for a title and padding.
- Don't replace a chart's drawing with a chart library. Change its data or its props.
- One `ThemeScope` can wrap a whole page of charts.
- Bespoke charts: edit `dashboards/<slug>/data.ts` (copied with the chart) or lift the constants
  into props.

## Without the MCP server

The same operations are available from the installer script:

```bash
node install.mjs --list-charts                       # every chart, one line each
node install.mjs --list-charts --query "funnel"      # also --tag, --kind, --collection, --standalone
node install.mjs --list-tags
node install.mjs --chart-info sci-kaplan-meier       # props, data types, usage, files
node install.mjs --project . --charts fin-candlestick,sci-kaplan-meier
node install.mjs --search "freight"                  # charts and dashboards together
```
