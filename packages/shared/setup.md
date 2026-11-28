# Klar setup

Klar dashboards are React components styled with Tailwind CSS v4. They need:

| Package | Version |
|---|---|
| react, react-dom | 19 (18.3 usually works) |
| tailwindcss | **v4** (the kit uses `@theme`, `@utility`, `@custom-variant`) |
| lucide-react | ^1.82 |
| clsx, tailwind-merge | ^2.1 / ^3.7 |
| @fontsource-variable/inter | ^5 |

No chart library is needed: every chart is hand-written SVG.

## 1. Install the files

The installer copies the kit into your project (default `src/klar/`) and rewrites the kit's internal
`@/` imports into relative paths, so no path alias is required.

```
src/klar/
  klar.css            tokens, textures, motion (scoped to .klar)
  index.ts             re-exports ThemeScope + installed dashboards + their theme/accent
  lib/                 cn, useMeasure, number formatting, deterministic series
  components/
    ThemeScope.tsx     REQUIRED wrapper: applies .klar scope, light/dark and accent
    shell/             AppFrame, Rail, Sidebar, TopBar, Aside, NavItem…
    ui/                Button, Badge, Avatar, StatCard, Tabs, Segmented…
    charts/            HatchColumns, SegmentMeter, AreaChart, DotMatrix, Gauge, Radar…
  dashboards/<slug>/   one folder per dashboard (bespoke charts + data.ts)
```

Existing files are never overwritten unless you ask for it.

## 2. Wire the CSS

In the stylesheet where Tailwind is imported:

```css
@import 'tailwindcss';
@import './klar/klar.css'; /* path relative to this file */
```

The tokens live under `.klar`, so they do not change the rest of your app. Names such as
`--border` and `--accent` are only redefined inside a Klar scope, which keeps shadcn/ui and other
Tailwind themes intact.

If your project has no Tailwind yet, add Tailwind v4 first (`npm i tailwindcss @tailwindcss/vite`, then
add `tailwindcss()` to the Vite plugins). For Next.js use `@tailwindcss/postcss`.

## 3. Render

```tsx
import { ThemeScope, Orbit, dashboards } from './klar'

export default function Page() {
  return (
    <ThemeScope theme={dashboards.orbit.theme} accent={dashboards.orbit.accent} className="h-screen">
      <Orbit />
    </ThemeScope>
  )
}
```

- A dashboard fills its parent. Give the parent a height (`h-screen`, `h-[900px]`…).
- Layouts respond to the **frame width** (container queries on `@container/app`), not the viewport.
  They are designed for 1280–1600px wide and hide side panels on narrower frames.
- `theme` is `'light' | 'dark'`; both are fully designed. `accent` is any CSS colour.
- Next.js App Router: dashboards are client components. Render them from a file that starts with
  `'use client'`, or wrap the import with `dynamic(() => import(...), { ssr: false })`.

## 4. Use the parts on their own

Everything in `components/` works outside the dashboards, as long as it sits inside `<ThemeScope>`:

```tsx
import { ThemeScope } from './klar'
import { Card, CardHeader } from './klar/components/ui'
import { HatchColumns } from './klar/components/charts'

<ThemeScope theme="light" accent="#3366ff">
  <Card>
    <CardHeader title="Team performance" subtitle="Completed vs. assigned" />
    <HatchColumns
      target={70}
      targetLabel="Target 70%"
      data={[
        { label: 'Maja', value: 19, color: 'var(--green)' },
        { label: 'Priya', value: 87, color: 'var(--blue)' },
      ]}
    />
  </Card>
</ThemeScope>
```

## Troubleshooting

- **Unstyled components / transparent backgrounds**: the component is outside `<ThemeScope>`, or
  `klar.css` is not imported after `tailwindcss`.
- **Classes from `src/klar` missing**: Tailwind v4 scans your sources automatically, but files under a
  git-ignored folder are skipped. Add `@source './klar';` to your stylesheet if needed.
- **`dark:` variants**: the kit declares `@custom-variant dark (&:where(.dark, .dark *));`, the same
  class strategy shadcn/ui uses. If your app uses media-query dark mode, remove that line from
  `klar.css` and the kit still works (it switches themes through `ThemeScope`, not `dark:`).
