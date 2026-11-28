# Folio chart roadmap: 20 basic + 50 advanced charts to add

_Written 2026-11-28. Nothing here is built yet; this is the proposed backlog._

## What exists today (90 charts in the atlas)

- **Kit basics (19):** HatchColumns, SegmentMeter, StackBar, PillMeter, BarChart, AreaChart, Sparkline,
  Pulse, Ring, Donut, Gauge, Radar, RadialBars, DotMatrix, TickBars, DotColumns, Heatmap, StatusStrip, Waffle.
- **Finance (7):** Candlestick, OrderBookDepth, Drawdown, YieldCurve, MarketTreemap, VolSurface, CorrelationMatrix.
- **Science (8):** Raincloud, HistogramDensity, RegressionScatter, KaplanMeier, ForestPlot, HexbinDensity,
  Spectrogram, ParallelCoordinates.
- **BI (7):** BulletChart, Marimekko, SlopeChart, BumpChart, CalendarHeatmap, ParetoChart, DumbbellChart.
- **Tech (7):** FlameGraph, ChordDiagram, NetworkGraph, DependencyGantt, Sankey, RadialDendrogram, WindRose.
- **Bespoke, inside dashboards (42):** streamgraph, latency fan and heatmap, trace waterfall, dotted lane
  map, US hex map, org sunburst, tenure ridgeline, deal beeswarm, cohort triangle, MRR bridge, radial
  clock, punchcard, cash-flow calendar and others. These are tied to one dashboard's data.

Size key used below: **S** = about a day, **M** = 2–3 days, **L** = a week or involves real maths or a
layout algorithm.

---

## Part 1: 20 basic charts the kit is missing

The kit jumps from a few stylised basics straight to advanced charts. These are the everyday charts
people expect first; without them the kit can't be a project's only chart source. All are size S
unless noted. They belong in `src/components/charts/basic/`.

| # | Chart | What it's for | Notes |
|---|---|---|---|
| 1 | **LineChart** | One or more series over time | Today only `AreaChart` covers this. Needs missing-data gaps, end labels, point markers |
| 2 | **HorizontalBar** | Ranking categories with long labels | Value labels, sort, optional comparison tick |
| 3 | **GroupedBar** | Comparing 2–4 series per category | Vertical and horizontal |
| 4 | **StackedBar100** | Share of total per category | Complements the stacked mode in `BarChart` |
| 5 | **StackedArea** | Composition over time | Absolute and 100% modes |
| 6 | **ComboChart** | Bars plus a line on a second axis | e.g. revenue bars with margin % line |
| 7 | **StepLine** | Values that change at discrete moments | Prices, plan changes, inventory |
| 8 | **PieChart** | Simple part-to-whole, up to 5 slices | Direct labels with leader lines; `Donut` exists but has no labels |
| 9 | **ScatterPlot** | Two variables, no fit | The plain version of `RegressionScatter` |
| 10 | **BubbleChart** | Scatter with a size dimension | Size legend, label collision avoidance |
| 11 | **Lollipop** | Lighter alternative to bars | Vertical and horizontal |
| 12 | **DivergingBar** | Positive vs negative, or agree vs disagree (Likert) | Centred on zero or neutral |
| 13 | **BoxPlot** | Distribution summary per group | The plain version of `Raincloud`, with outliers |
| 14 | **FunnelChart** | Stage-to-stage conversion | Generic version of the bespoke funnels; shows drop-off % |
| 15 | **Waterfall** | Running total with ups and downs | Generic version of the bespoke MRR bridge |
| 16 | **RangeBar** | Min–max per row | Salary bands, temperature ranges, price ranges |
| 17 | **ProgressBar / LinearMeter** | Progress to a goal with thresholds | Exists only as a UI primitive, not a chart with scale and target |
| 18 | **KpiCard** | Big number, delta, sparkline, comparison period | The most used dashboard element; today each dashboard builds its own |
| 19 | **DataTable with inline charts** | Rows with sparklines, bars, deltas, heat cells | Sortable; size M |
| 20 | **Timeline** | Events on a time axis | Releases, incidents, milestones; label collision avoidance; size M |

**Shared work for the basics (do once):** a common axis and scale module, a common legend, a common
tooltip, pointer events for touch, and locale-aware formatting. This also pays off for every advanced
chart below and addresses gaps listed in `PRODUCT_ASSESSMENT.md`.

---

## Part 2: 50 advanced charts

Ten per group. Priority: **A** = high demand, build first; **B** = strong addition; **C** = niche but
impressive.

### Finance and risk (10)

| # | Chart | What it shows | Key details | Size | Pri |
|---|---|---|---|---|---|
| 1 | **EfficientFrontier** | Risk vs return of portfolios | Frontier curve, capital market line, tangency and current portfolio, asset points | L | A |
| 2 | **OptionsPayoff** | Profit and loss of an options strategy at expiry | Per-leg and combined lines, breakevens, max gain/loss, today's value curve | M | A |
| 3 | **VolumeProfile** | Traded volume by price level beside a price chart | Point of control, value area, pairs with `Candlestick` | M | A |
| 4 | **MonteCarloCone** | Forecast range over time | Percentile bands (5–95), sample paths, goal line, probability of success | M | A |
| 5 | **MonthlyReturnsTable** | Returns by month and year as a heat table | Yearly totals, best/worst, diverging colour | S | A |
| 6 | **RelativeRotationGraph** | Sector momentum vs relative strength | Four quadrants, trailing tails per sector | M | B |
| 7 | **RiskContribution** | Weight vs share of risk per holding | Paired bars, marginal risk, concentration flag | S | B |
| 8 | **RollingMetrics** | Rolling beta, correlation or Sharpe | Stacked small panels with shared crosshair, regime shading | M | B |
| 9 | **HeikinAshi / Renko** | Noise-filtered price charts | Alternative modes for the `Candlestick` family | M | C |
| 10 | **CapTableWaterfall** | Who gets what at each exit value | Liquidation preferences, breakpoints, per-holder payout curves | L | C |

### Science and statistics (10)

| # | Chart | What it shows | Key details | Size | Pri |
|---|---|---|---|---|---|
| 11 | **VolcanoPlot** | Effect size vs significance for thousands of tests | Threshold lines, up/down colouring, labelled top hits | M | A |
| 12 | **ManhattanPlot** | Significance across a genome or any ordered index | Alternating bands, significance line, peak labels; canvas for density | M | A |
| 13 | **ClusteredHeatmap** | Matrix with row and column dendrograms | Hierarchical clustering, annotation strips, colour bar | L | A |
| 14 | **QQPlot + ECDF** | Whether data follows a distribution | Reference line with confidence envelope; ECDF with KS distance | S | A |
| 15 | **BlandAltman** | Agreement between two measurement methods | Mean difference, limits of agreement with CIs, proportional bias line | S | B |
| 16 | **DoseResponse** | Response vs concentration | Four-parameter logistic fit, EC50 marker, error bars, log axis | M | B |
| 17 | **TernaryPlot** | Three-part compositions | Triangle grid, density shading, labelled regions (soil, alloy, mix) | M | B |
| 18 | **VectorField** | Direction and strength over a plane | Arrows or streamlines, magnitude colour; wind, flow, gradients | L | B |
| 19 | **PCABiplot** | Samples and variable loadings in two components | Confidence ellipses per group, loading arrows, variance explained | M | B |
| 20 | **PhylogeneticTree** | Evolutionary or lineage tree with branch lengths | Rectangular and radial, bootstrap values, clade highlighting | L | C |

### Business intelligence (10)

| # | Chart | What it shows | Key details | Size | Pri |
|---|---|---|---|---|---|
| 21 | **ForecastBand** | Actuals, forecast and confidence range | Anomaly markers, seasonality hint, target line | M | A |
| 22 | **DecompositionTree** | A KPI broken down level by level | Click to expand by any dimension, bars at each node | L | A |
| 23 | **TornadoChart** | Which inputs move the result most | Low/high bars sorted by swing, base-case line | S | A |
| 24 | **VarianceChart (IBCS)** | Actual vs plan vs prior year | Standard business notation: outlined plan, pinned deltas, % variance | M | A |
| 25 | **QuadrantMatrix** | Items placed on two axes with four zones | Growth-share, effort-impact, RFM; labelled bubbles | S | A |
| 26 | **SmallMultiples** | The same chart repeated per category | Shared scales, highlighted panel, sorting; wraps any line or bar chart | M | A |
| 27 | **HorizonChart** | Many time series in very little height | Layered bands, positive/negative colours; 20+ rows | M | B |
| 28 | **ControlChart (SPC)** | Whether a process is stable | Mean and control limits, rule violations flagged | M | B |
| 29 | **Choropleth + BubbleMap** | Values by country or region | Simplified world and Europe shapes built in, legend, hover | L | B |
| 30 | **Icicle / Sunburst (generic)** | Hierarchy with size | Zoomable, breadcrumb; generic version of the bespoke org sunburst | M | B |

### Engineering and operations (10)

| # | Chart | What it shows | Key details | Size | Pri |
|---|---|---|---|---|---|
| 31 | **PipelineDAG** | Build or data pipeline stages and status | Layered layout, status colours, duration bars, failed path highlighted | L | A |
| 32 | **SequenceDiagram** | Calls between services over time | Lifelines, timed arrows, async and error styles | M | A |
| 33 | **HoneycombMap** | Health of hundreds of nodes at a glance | Hex per host or pod, grouped by cluster, colour by metric | M | A |
| 34 | **SLOBurnRate** | Error budget burn across time windows | Multi-window lines, alert thresholds, budget remaining | M | A |
| 35 | **LogHistogramBrush** | Event volume over time with range selection | Stacked by level, drag to select, zoom; reusable time brush | M | A |
| 36 | **PercentileHistogram** | Latency distribution on a log scale | p50/p90/p99/p99.9 markers, before/after overlay | S | B |
| 37 | **AdjacencyMatrix** | Who talks to whom, as a grid | Orderable by cluster, cell intensity by traffic; scales past node-link graphs | M | B |
| 38 | **ArcDiagram** | Links between items on one line | Arc thickness by weight; good for commits, releases, dependencies | S | B |
| 39 | **QueryPlanTree** | Database query plan with cost | Node cost bars, rows estimated vs actual, slowest path | M | C |
| 40 | **CirclePacking** | Nested sizes (bundle, disk, cost) | Zoomable circles, labels that fit; needs a packing algorithm | L | C |

### AI, ML and data (10)

| # | Chart | What it shows | Key details | Size | Pri |
|---|---|---|---|---|---|
| 41 | **ROC + PrecisionRecall** | Classifier quality across thresholds | AUC, chosen threshold marker, multiple models | S | A |
| 42 | **ConfusionMatrix** | Predicted vs actual classes | Counts and rates, per-class precision/recall margins | S | A |
| 43 | **TrainingCurves** | Loss and metrics across runs | Many runs with smoothing, best checkpoint marker, log axis | M | A |
| 44 | **SHAPBeeswarm** | Which features drive predictions | Dot per sample, coloured by feature value, sorted by impact | M | A |
| 45 | **EmbeddingMap** | Clusters in a 2-D projection | Thousands of points on canvas, cluster labels, lasso select | L | A |
| 46 | **AttentionHeatmap** | Token-to-token attention or attribution | Tokens on both axes, layer/head selector | M | B |
| 47 | **CalibrationPlot** | Whether predicted probabilities are honest | Reliability curve, histogram of predictions, ECE | S | B |
| 48 | **FeatureDrift** | How input distributions shift over time | Paired density or ridgeline per period, drift score | M | B |
| 49 | **TokenCostBreakdown** | Where LLM spend goes | Input/output/cached split per model and route, cost per request | M | B |
| 50 | **EvalMatrix** | Models × test suites scores | Heat cells with deltas vs baseline, sortable, regression flags | S | B |

---

## Suggested order

1. **Shared foundation** (axes, legend, tooltip, touch, locale), then the **20 basics**. Without these
   the kit can't replace a chart library in a real project.
2. **Priority A advanced (25 charts).** Suggested first batch of ten: ForecastBand, SmallMultiples,
   VarianceChart, TornadoChart, ROC + PrecisionRecall, ConfusionMatrix, TrainingCurves, VolcanoPlot,
   EfficientFrontier, PipelineDAG.
3. **Priority B (20 charts)**, then **C (5 charts)**.

**Totals by size:** advanced charts are 11 S, 28 M and 11 L. Charts with real maths or layout algorithms
(EfficientFrontier, ClusteredHeatmap, VectorField, PhylogeneticTree, DecompositionTree, PipelineDAG,
CirclePacking, EmbeddingMap, Choropleth) need tests against reference values, in line with item 1 of the
roadmap in `PRODUCT_ASSESSMENT.md`.

## Conventions for anything built from this list

Follow `docs/CHART_BRIEF.md`: one component per file with typed props, tokens only, both themes, a hover
or touch readout, deterministic demo data, an atlas entry, and canvas for anything above about 3,000 marks.
A fifth collection folder, `ml`, is needed for charts 41–50, plus `basic` for Part 1.
