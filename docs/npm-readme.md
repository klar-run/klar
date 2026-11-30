# {{name}} charts

**Hand-drawn React charts in plain SVG.** Line, bar, candlestick, Kaplan–Meier, flame graph, Sankey, chord, vol surface and {{standaloneCount}} more, each designed for light and dark. No chart library underneath, no canvas, no config objects: typed React components you drop in.

[Chart atlas]({{site}}/charts) · [Docs]({{site}}/docs) · [Dashboards]({{site}}/dashboards) · [Use with AI]({{site}}/mcp)

```bash
npm i {{npm}}
```

```tsx
import '{{npm}}/styles.css'
import { ThemeScope, LineChart } from '{{npm}}'

export function Revenue() {
  return (
    <ThemeScope theme="light" accent="#3366ff">
      <LineChart
        x={['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']}
        series={[
          { id: 'mrr', label: 'MRR', values: [42, 47, 51, 58, 63, 71] },
          { id: 'target', label: 'Target', values: [45, 50, 55, 60, 65, 70], dashed: true },
        ]}
        unit="currency"
        ariaLabel="Monthly recurring revenue against target"
      />
    </ThemeScope>
  )
}
```

## Why

- **Zero chart dependencies.** Every chart is hand-written SVG in React. Runtime deps: `clsx`, `tailwind-merge`, `lucide-react`, the Inter font.
- **Specialist charts included.** Finance (candlestick, order book, yield curve, vol surface, drawdown), science (Kaplan–Meier, forest plot, volcano, Manhattan, PCA biplot, dose–response, spectrogram), engineering (flame graph, dependency Gantt, network, chord) and BI (forecast band, SPC control chart, IBCS variance, tornado, decomposition tree, bullet, Pareto), next to the everyday ones.
- **Light and dark, one prop.** Tokens are scoped to `<ThemeScope>`, so they never touch the rest of your app or your shadcn/ui theme.
- **Accessible.** Keyboard navigation, screen-reader descriptions and data-table views.
- **Export built in.** `exportChartSvg`, `exportChartPng`, `exportCsv`.
- **Tree-shakeable, RSC-friendly.** ESM, one module per chart, `'use client'` on every module.
- **Free.** MIT, including commercial use.

## Stylesheet

| Your project | Import |
|---|---|
| Tailwind CSS v4 | `@import '{{npm}}/tailwind.css';` after `@import 'tailwindcss';` in your CSS |
| Anything else | `import '{{npm}}/styles.css'` once (precompiled, ~7 kB gzipped, no global reset) |

## ThemeScope

Every chart renders inside a `<ThemeScope>`:

| Prop | Default | |
|---|---|---|
| `theme` | `'light'` | `'light'` or `'dark'` |
| `accent` | kit blue | Any CSS colour, used by single-series charts, highlights and focus rings |
| `surface` | `false` | Paint the scope with the theme's panel colour |
| `className` | | Classes for the wrapper |

Override any token in your CSS: `.klar { --panel: #fffdf8; --blue: #2563eb; }`.

## Prefer to own the source?

Every chart is also a [shadcn](https://ui.shadcn.com) registry item. This copies the chart and only the files it needs into `components/klar/`:

```bash
npx shadcn@latest add {{namespace}}/fin-candlestick
```

The twelve example dashboards install the same way (`{{namespace}}/dashboard-halo`, …). On an older CLI, use the full URL: `{{site}}/r/fin-candlestick.json`. See [the docs]({{site}}/docs#shadcn).

## Building with an AI assistant?

The MCP server lets Claude Code, Cursor, VS Code and others search every chart, pick one for your data and install it:

```bash
claude mcp add --scope user {{id}} -- npx -y {{mcpNpm}}
```

## Charts

{{charts}}

## License

MIT
