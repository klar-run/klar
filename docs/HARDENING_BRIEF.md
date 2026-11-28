# Hardening brief: bring every existing chart up to the documented standard

Source of the requirements: `docs/PRODUCT_ASSESSMENT.md` ("Gaps compared to paid libraries") and the
issues builders flagged when the charts were made (listed per area in each task). The user wants these
improvements applied to **every** chart, existing and new. Quality bar: unchanged or better visuals;
these are flagship charts.

## The checklist (every chart)

1. **Touch and pen.** Replace mouse-only handlers (`onMouseMove/Enter/Leave`) with pointer events.
   Use `usePointerHover` from `src/components/charts/basic/core.tsx` where it fits, or `onPointer*`
   with `pointerType` checks. A tap shows the readout and it stays until the next tap elsewhere; a drag
   scrubs. Keep `touch-action: pan-y` on plots so the page still scrolls vertically.
2. **Locale.** Add optional `locale?: string` and `currency?: string` props where a chart formats numbers
   or dates, using `formatter(locale, currency)` from `basic/core.tsx`. Defaults must keep today's
   output exactly (en-US / USD), so existing call sites look identical. Remove hard-coded `'en-US'`
   except as the default value.
3. **Accessibility.**
   - Root keeps `role="img"` (or `figure`) with a meaningful `aria-label`; accept an `ariaLabel` prop.
   - Include `<ChartDataTable>` from `src/components/charts/a11y.tsx` (visually hidden) with the chart's
     data, so screen readers get the numbers.
   - Keyboard: the plot or its marks are focusable with a visible focus ring (SVG needs an explicit
     ring: a stroke or outline rect); arrow keys move between marks/periods where natural and drive
     the same readout as hover; Escape clears.
4. **Export-ready.** Essential labels (axes, value labels, series names) must be in the SVG so
   `exportChartSvg` / `exportChartPng` (`src/components/charts/export.ts`) produce a complete image.
   Add a `<chartName>ToRows(data)` helper next to each chart (exported) that turns its props data into
   flat rows for `exportCsv`.
5. **Scale.** Note the comfortable data size in the JSDoc. Where a chart could freeze on large input,
   degrade gracefully (sample, aggregate, cap with a note) rather than hang.
6. **Fix the flagged issues** listed in your task.

## Rules

- **Additive API only.** Never rename or remove a prop or export; new props are optional with defaults
  that preserve today's look. Every existing call site (dashboards, atlas specimens) must render
  identically. Take before/after screenshots of each chart in the atlas and in its dashboard; compare.
- **Do not change maths or layout algorithms' outputs** (a test suite is being written against them).
  If you find a real maths bug, report it; don't fix it silently.
- Don't edit `src/pages/**`, `packages/**`, `scripts/**`, `package.json`, `basic/core.tsx`,
  `export.ts`, `a11y.tsx`, or files owned by another hardening agent. No npm installs.
- Dev server: http://localhost:5173 (don't start another). The atlas (`/charts`) is being restructured
  right now; if its URLs change, find your charts via the new routes or render them through the dashboard
  pages (`/d/<slug>`). Playwright: import `node_modules/playwright/index.mjs`,
  `chromium.launch({ channel: 'chrome' })`; use `hasTouch: true` + `page.touchscreen.tap` for touch.
- Verify per chart: before/after screenshot (light + dark), touch tap shows readout, Tab reaches it and
  arrows move the readout, a de-DE locale renders, `exportChartSvg` output (call `chartToSvgString` in
  the page) contains the axis text. Typecheck: `npx tsc -b` (ignore errors in files owned by others but
  report them). `npx oxlint` warnings in your files should go to zero.
- Final message: per chart, a one-line before → after; flagged issues fixed; anything left; files
  changed.
