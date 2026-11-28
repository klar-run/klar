/* Demo datasets for the basic charts, set A. Deterministic: seeded() and closed forms only. */
import { seeded } from '@/lib/format'
import type {
  BubbleChartDatum,
  BubbleChartGroup,
  ComboChartDatum,
  GroupedBarDatum,
  GroupedBarSeries,
  HorizontalBarDatum,
  LineChartSeries,
  PieChartDatum,
  ScatterPlotGroup,
  ScatterPlotPoint,
  StackedAreaSeries,
  StackedBar100Datum,
  StackedBar100Series,
  StepLineDatum,
} from '@/components/charts/basic'

/* ------------------------------------------------------------------ */
/*  LineChart: weekly active teams by plan, 26 weeks                  */
/* ------------------------------------------------------------------ */
export const weeks: Date[] = Array.from({ length: 26 }, (_, i) => new Date(2026, 4, 25 + i * 7))

function walk(seed: number, start: number, drift: number, noise: number, season = 0, n = 26) {
  const r = seeded(seed)
  const out: number[] = []
  let v = start
  for (let i = 0; i < n; i++) {
    v += drift + (r() - 0.5) * 2 * noise
    /* a summer lull in weeks 8 to 13 */
    out.push(Math.round(v - season * Math.exp(-((i - 10.5) ** 2) / 9)))
  }
  return out
}

export const activeTeams: LineChartSeries[] = [
  { id: 'starter', label: 'Starter', values: walk(11, 4210, -9, 62, 260), color: 'var(--fg-3)' },
  { id: 'team', label: 'Team', values: walk(23, 3080, 52, 58, 210), color: 'var(--blue)' },
  { id: 'business', label: 'Business', values: walk(37, 1720, 44, 46, 120), color: 'var(--teal)' },
  /* Enterprise telemetry was down for three weeks in August. */
  { id: 'enterprise', label: 'Enterprise', values: walk(51, 640, 36, 26, 30).map((v, i) => (i >= 11 && i <= 13 ? null : v)), color: 'var(--violet)' },
]

/* ------------------------------------------------------------------ */
/*  HorizontalBar: open support tickets by product area               */
/* ------------------------------------------------------------------ */
export const ticketsByArea: HorizontalBarDatum[] = [
  { label: 'Billing, invoices and tax documents', value: 1284, compare: 1105 },
  { label: 'Single sign-on and SCIM provisioning', value: 1067, compare: 1240 },
  { label: 'Data import and CSV mapping', value: 918, compare: 772 },
  { label: 'Mobile app (iOS and Android)', value: 846, compare: 903 },
  { label: 'Permissions and shared workspaces', value: 702, compare: 688 },
  { label: 'Integrations: Slack, Jira and Salesforce', value: 655, compare: 801 },
  { label: 'Reporting and scheduled exports', value: 498, compare: 431 },
  { label: 'Notifications and email digests', value: 372, compare: 455 },
  { label: 'Public API and webhooks', value: 289, compare: 244 },
  { label: 'Onboarding checklist', value: 141, compare: 198 },
]

/* ------------------------------------------------------------------ */
/*  GroupedBar: revenue by region, three fiscal years                 */
/* ------------------------------------------------------------------ */
export const fiscalYears: GroupedBarSeries[] = [
  { id: 'fy24', label: 'FY2024', color: 'color-mix(in oklab, var(--blue) 34%, var(--surface))' },
  { id: 'fy25', label: 'FY2025', color: 'color-mix(in oklab, var(--blue) 64%, var(--surface))' },
  { id: 'fy26', label: 'FY2026', color: 'var(--blue)' },
]

export const revenueByRegion: GroupedBarDatum[] = [
  { label: 'North America', values: { fy24: 18.4e6, fy25: 22.9e6, fy26: 27.6e6 } },
  { label: 'Europe', values: { fy24: 11.2e6, fy25: 14.8e6, fy26: 19.3e6 } },
  { label: 'Asia Pacific', values: { fy24: 6.1e6, fy25: 9.4e6, fy26: 13.7e6 } },
  { label: 'Latin America', values: { fy24: 2.6e6, fy25: 3.1e6, fy26: 4.4e6 } },
  { label: 'Middle East & Africa', values: { fy24: 1.1e6, fy25: 1.9e6, fy26: 3.2e6 } },
]

/* ------------------------------------------------------------------ */
/*  StackedBar100: how orders are paid, by market                     */
/* ------------------------------------------------------------------ */
export const payMethods: StackedBar100Series[] = [
  { id: 'card', label: 'Card', color: 'var(--blue)' },
  { id: 'wallet', label: 'Digital wallet', color: 'var(--teal)' },
  { id: 'bank', label: 'Bank transfer', color: 'var(--violet)' },
  { id: 'bnpl', label: 'Pay later', color: 'var(--orange)' },
  { id: 'cash', label: 'Cash on delivery', color: 'var(--fg-4)' },
]

const payMix: [string, number, number[]][] = [
  ['United States', 412_800, [58, 27, 4, 10, 1]],
  ['Germany', 168_400, [24, 31, 29, 14, 2]],
  ['Netherlands', 74_900, [14, 12, 66, 7, 1]],
  ['Brazil', 131_200, [36, 9, 41, 8, 6]],
  ['India', 286_500, [17, 52, 9, 4, 18]],
  ['Japan', 97_300, [61, 16, 8, 3, 12]],
]

export const paymentsByMarket: StackedBar100Datum[] = payMix.map(([label, orders, mix]) => ({
  label,
  values: Object.fromEntries(payMethods.map((p, i) => [p.id, Math.round((orders * mix[i]) / 100)])),
}))

/* ------------------------------------------------------------------ */
/*  StackedArea: cloud spend by service, 18 months                    */
/* ------------------------------------------------------------------ */
export const months18: Date[] = Array.from({ length: 18 }, (_, i) => new Date(2025, 4 + i, 1))

function grow(seed: number, start: number, rate: number, noise: number, bump?: [number, number]) {
  const r = seeded(seed)
  return months18.map((_, i) => {
    const base = start * Math.pow(1 + rate, i) * (1 + (r() - 0.5) * noise)
    return Math.round(base + (bump && i >= bump[0] ? bump[1] : 0))
  })
}

export const cloudSpend: StackedAreaSeries[] = [
  { id: 'compute', label: 'Compute', values: grow(3, 41_000, 0.028, 0.06), color: 'var(--blue)' },
  { id: 'database', label: 'Databases', values: grow(5, 23_500, 0.021, 0.05), color: 'var(--violet)' },
  { id: 'storage', label: 'Storage', values: grow(7, 14_200, 0.034, 0.04), color: 'var(--teal)' },
  /* GPU inference went live in March 2026. */
  { id: 'ai', label: 'AI inference', values: grow(9, 2_400, 0.09, 0.1, [10, 9_500]), color: 'var(--orange)' },
  { id: 'network', label: 'Network', values: grow(13, 6_800, 0.012, 0.08), color: 'var(--fg-4)' },
]

/* ------------------------------------------------------------------ */
/*  ComboChart: monthly revenue with gross margin                     */
/* ------------------------------------------------------------------ */
const fyMonths = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']
const fyRevenue = [3.42, 3.18, 3.31, 3.74, 3.86, 4.02, 4.35, 4.11, 4.28, 4.69, 4.94, 5.21]
const fyMargin = [0.681, 0.672, 0.676, 0.694, 0.702, 0.698, 0.713, 0.689, 0.707, 0.722, 0.731, 0.738]

export const revenueAndMargin: ComboChartDatum[] = fyMonths.map((label, i) => ({ label, bar: Math.round(fyRevenue[i] * 1e6), line: fyMargin[i] }))

/* ------------------------------------------------------------------ */
/*  StepLine: list price of two plans over five years                 */
/* ------------------------------------------------------------------ */
export const TODAY = new Date(2026, 10, 28)

export const planPrices: Record<'pro' | 'team', StepLineDatum[]> = {
  pro: [
    { x: new Date(2021, 2, 1), value: 12, note: 'Launch price' },
    { x: new Date(2022, 0, 10), value: 15, note: 'Automations added to Pro' },
    { x: new Date(2023, 5, 1), value: 19, note: 'Annual repricing' },
    { x: new Date(2023, 10, 20), value: 16, note: 'Black Friday list-price cut, later reverted' },
    { x: new Date(2024, 1, 5), value: 19, note: 'Promotion ended' },
    { x: new Date(2025, 3, 14), value: 24, note: 'AI assistant bundled' },
    { x: new Date(2026, 7, 3), value: 29, note: 'Usage-based add-ons folded in' },
  ],
  team: [
    { x: new Date(2021, 2, 1), value: 20, note: 'Launch price' },
    { x: new Date(2021, 9, 4), value: 24, note: 'Guest seats included' },
    { x: new Date(2023, 5, 1), value: 28, note: 'Annual repricing' },
    { x: new Date(2024, 8, 16), value: 32, note: 'SSO moved down from Enterprise' },
    { x: new Date(2026, 0, 12), value: 36, note: 'Annual repricing' },
    { x: new Date(2026, 7, 3), value: 39, note: 'Usage-based add-ons folded in' },
  ],
}

/* ------------------------------------------------------------------ */
/*  PieChart: where October's orders came from                        */
/* ------------------------------------------------------------------ */
export const ordersByChannel: PieChartDatum[] = [
  { label: 'Organic search', value: 418_300 },
  { label: 'Direct', value: 302_900 },
  { label: 'Paid search', value: 214_600 },
  { label: 'Email', value: 143_200 },
  { label: 'Paid social', value: 96_400 },
  { label: 'Affiliates', value: 38_100 },
  { label: 'Referral', value: 27_500 },
  { label: 'Display', value: 14_800 },
  { label: 'SMS', value: 9_200 },
]

/* ------------------------------------------------------------------ */
/*  ScatterPlot: store footfall against conversion, 96 stores         */
/* ------------------------------------------------------------------ */
export const storeFormats: ScatterPlotGroup[] = [
  { id: 'flagship', label: 'Flagship', color: 'var(--violet)' },
  { id: 'mall', label: 'Shopping centre', color: 'var(--blue)' },
  { id: 'outlet', label: 'Outlet', color: 'var(--teal)' },
]

const cities = ['Leeds', 'Lyon', 'Porto', 'Malmö', 'Gdańsk', 'Bilbao', 'Graz', 'Utrecht', 'Cork', 'Bologna', 'Leipzig', 'Nantes', 'Tampere', 'Brno', 'Ghent', 'Aarhus']
const sites = ['Central', 'Riverside', 'Old Town', 'Station', 'Harbour', 'Northgate']

export const stores: ScatterPlotPoint[] = (() => {
  const r = seeded(61)
  const gauss = () => (r() + r() + r() + r() - 2) / 0.58
  /* format, count, mean weekly visitors, spread, mean conversion, spread */
  const spec: [string, number, number, number, number, number][] = [
    ['flagship', 14, 24_500, 3_600, 0.172, 0.026],
    ['mall', 46, 13_200, 3_300, 0.214, 0.036],
    ['outlet', 36, 7_600, 2_300, 0.268, 0.04],
  ]
  const out: ScatterPlotPoint[] = []
  let k = 0
  for (const [group, count, visitors, vs, conv, cs] of spec) {
    for (let i = 0; i < count; i++, k++) {
      const z = gauss()
      /* busier stores convert a little worse: queues and browsers */
      const x = Math.max(1_800, visitors + vs * z)
      const y = Math.max(0.06, conv - cs * 0.45 * z + cs * 0.9 * gauss())
      out.push({ x: Math.round(x / 10) * 10, y: Math.round(y * 1000) / 1000, group, label: `${cities[(k * 7) % cities.length]} ${sites[(k * 5 + i) % sites.length]}` })
    }
  }
  /* Three stores worth a conversation at the quarterly review. */
  out.push({ x: 29_400, y: 0.287, group: 'flagship', label: 'Utrecht Hoog Catharijne' })
  out.push({ x: 21_800, y: 0.094, group: 'mall', label: 'Leipzig Hauptbahnhof' })
  out.push({ x: 3_100, y: 0.118, group: 'outlet', label: 'Cork Mahon Point' })
  return out
})()

/* ------------------------------------------------------------------ */
/*  BubbleChart: product lines by growth, margin and revenue          */
/* ------------------------------------------------------------------ */
export const productFamilies: BubbleChartGroup[] = [
  { id: 'core', label: 'Core platform', color: 'var(--blue)' },
  { id: 'addons', label: 'Add-ons', color: 'var(--teal)' },
  { id: 'services', label: 'Services', color: 'var(--orange)' },
]

export const productLines: BubbleChartDatum[] = [
  { label: 'Workspaces', x: 0.14, y: 0.82, size: 38.4e6, group: 'core' },
  { label: 'Automations', x: 0.31, y: 0.78, size: 21.7e6, group: 'core' },
  { label: 'Docs', x: 0.06, y: 0.74, size: 12.9e6, group: 'core' },
  { label: 'Forms', x: -0.04, y: 0.69, size: 5.2e6, group: 'core' },
  { label: 'AI assistant', x: 0.68, y: 0.52, size: 9.6e6, group: 'addons' },
  { label: 'Analytics', x: 0.42, y: 0.71, size: 7.8e6, group: 'addons' },
  { label: 'Audit log', x: 0.22, y: 0.88, size: 3.1e6, group: 'addons' },
  { label: 'Guest seats', x: 0.11, y: 0.91, size: 4.4e6, group: 'addons' },
  { label: 'Data residency', x: 0.55, y: 0.63, size: 2.2e6, group: 'addons' },
  { label: 'Onboarding', x: 0.09, y: 0.34, size: 6.3e6, group: 'services' },
  { label: 'Migrations', x: 0.27, y: 0.29, size: 3.6e6, group: 'services' },
  { label: 'Premium support', x: 0.18, y: 0.47, size: 8.9e6, group: 'services' },
  { label: 'Training', x: -0.08, y: 0.41, size: 1.9e6, group: 'services' },
]
