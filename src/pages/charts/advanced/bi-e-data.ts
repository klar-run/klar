/* Demo datasets for the bi-e charts (population pyramid, circle packing, pictogram).
   Deterministic: hand-set tables, closed forms and seeded() only. Companies and places are fictional. */
import { seeded } from '@/lib/format'
import type { PyramidBand } from '@/components/charts/bi/PopulationPyramid'
import type { PackDatum } from '@/components/charts/bi/CirclePacking'
import type { PictogramDatum } from '@/components/charts/bi/Pictogram'

/* ------------------------------------------------------------------ */
/*  Population pyramid                                                */
/* ------------------------------------------------------------------ */
const WF_BANDS = ['18–24', '25–29', '30–34', '35–39', '40–44', '45–49', '50–54', '55–59', '60–64', '65+']
const WF_MEN = [64, 152, 214, 236, 208, 176, 148, 112, 70, 14]
const WF_WOMEN = [82, 178, 232, 220, 186, 158, 122, 86, 48, 8]
const WF_MEN_PY = [70, 160, 206, 222, 204, 180, 140, 104, 66, 12]
const WF_WOMEN_PY = [74, 162, 214, 214, 190, 150, 116, 80, 44, 6]

/** Fjordvik Group headcount by age band and gender, 31 Dec 2026 against 31 Dec 2025. */
export const workforceByAge: PyramidBand[] = WF_BANDS.map((label, i) => ({
  label,
  left: WF_MEN[i],
  right: WF_WOMEN[i],
  priorLeft: WF_MEN_PY[i],
  priorRight: WF_WOMEN_PY[i],
}))

const MUNI_BANDS = ['0–4', '5–9', '10–14', '15–19', '20–24', '25–29', '30–34', '35–39', '40–44', '45–49', '50–54', '55–59', '60–64', '65–69', '70–74', '75–79', '80–84', '85+']
const MUNI_MEN = [402, 431, 468, 455, 398, 412, 438, 452, 470, 498, 526, 548, 531, 489, 412, 296, 188, 96]
const MUNI_WOMEN = [384, 410, 446, 431, 366, 378, 414, 436, 458, 482, 512, 540, 538, 510, 452, 352, 254, 168]
/** National age profile per 1,000 residents of each sex, scaled to the municipality's population below. */
const NAT_MEN = [53, 57, 59, 58, 62, 68, 70, 66, 63, 63, 64, 62, 56, 50, 43, 31, 19, 10]
const NAT_WOMEN = [51, 54, 56, 55, 60, 66, 68, 64, 61, 61, 62, 61, 56, 51, 46, 36, 25, 17]
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0)

/** Residents of Fjordvik kommun by five-year age band, 1 Jan 2026, with the national profile as reference. */
export const municipalityByAge: PyramidBand[] = MUNI_BANDS.map((label, i) => ({
  label,
  left: MUNI_MEN[i],
  right: MUNI_WOMEN[i],
  priorLeft: Math.round((NAT_MEN[i] / sum(NAT_MEN)) * sum(MUNI_MEN)),
  priorRight: Math.round((NAT_WOMEN[i] / sum(NAT_WOMEN)) * sum(MUNI_WOMEN)),
}))

/* ------------------------------------------------------------------ */
/*  Circle packing                                                    */
/* ------------------------------------------------------------------ */
const SERVICES: Record<string, number> = {
  Compute: 1,
  Kubernetes: 0.9,
  'Object storage': 0.42,
  'Block storage': 0.28,
  Postgres: 0.5,
  'Data warehouse': 0.8,
  Streaming: 0.36,
  'GPU training': 1.4,
  Inference: 0.7,
  CDN: 0.3,
  Observability: 0.32,
  Networking: 0.22,
  Search: 0.26,
  'Edge functions': 0.18,
  Backups: 0.14,
  Queues: 0.12,
}

const ORG: [string, number, [string, string[]][]][] = [
  [
    'Engineering',
    1,
    [
      ['Platform', ['Kubernetes', 'Compute', 'Networking', 'Observability', 'Backups']],
      ['Payments', ['Compute', 'Postgres', 'Queues', 'Observability']],
      ['Checkout', ['Compute', 'Postgres', 'CDN', 'Search']],
      ['Mobile', ['Edge functions', 'CDN', 'Object storage']],
      ['Identity', ['Compute', 'Postgres', 'Networking']],
    ],
  ],
  [
    'Data & AI',
    1.15,
    [
      ['ML research', ['GPU training', 'Object storage', 'Compute']],
      ['Recommendations', ['Inference', 'GPU training', 'Streaming', 'Search']],
      ['Analytics', ['Data warehouse', 'Streaming', 'Object storage']],
      ['Data platform', ['Data warehouse', 'Kubernetes', 'Queues', 'Backups']],
    ],
  ],
  [
    'Product',
    0.45,
    [
      ['Web', ['CDN', 'Edge functions', 'Compute', 'Observability']],
      ['Growth', ['Data warehouse', 'Compute', 'Queues']],
      ['Design systems', ['CDN', 'Object storage']],
    ],
  ],
  [
    'Commercial',
    0.3,
    [
      ['Sales ops', ['Postgres', 'Compute', 'Search']],
      ['Marketing', ['CDN', 'Data warehouse', 'Edge functions']],
    ],
  ],
  [
    'Operations',
    0.34,
    [
      ['Logistics', ['Compute', 'Postgres', 'Streaming', 'Queues']],
      ['Customer care', ['Search', 'Compute', 'Object storage']],
      ['Security', ['Observability', 'Networking', 'Backups', 'Block storage']],
    ],
  ],
  [
    'Corporate',
    0.12,
    [
      ['Finance', ['Data warehouse', 'Postgres', 'Backups']],
      ['People', ['Compute', 'Object storage']],
    ],
  ],
]

/** Fjordvik Group cloud spend FY2026, €k: department → team → service. */
export const cloudSpend: PackDatum = (() => {
  const rnd = seeded(2026)
  return {
    name: 'Cloud spend',
    children: ORG.map(([dept, w, teams]) => ({
      name: dept,
      children: teams.map(([team, services], ti) => ({
        name: team,
        children: services.map((s, si) => ({
          name: s,
          // department weight × service intensity × a team factor that fades down the list, ±20% noise
          value: Math.round(118 * w * SERVICES[s] * (1.25 - ti * 0.12) * (1 - si * 0.1) * (0.8 + rnd() * 0.4)),
        })),
      })),
    })),
  }
})()

const CATALOGUE: [string, [string, [string, number][]][]][] = [
  [
    'Furniture',
    [
      ['Sofas', [['Fjell 3-seat', 3.1], ['Fjell corner', 2.4], ['Lunde 2-seat', 1.6], ['Modular', 1.9]]],
      ['Tables', [['Dining oak', 1.8], ['Coffee', 1.1], ['Side', 0.5], ['Desk', 1.3]]],
      ['Storage', [['Shelving', 1.4], ['Sideboards', 1.2], ['Wardrobes', 1.7]]],
      ['Chairs', [['Dining chairs', 1.5], ['Lounge', 0.9], ['Stools', 0.4]]],
    ],
  ],
  [
    'Lighting',
    [
      ['Pendants', [['Opal', 0.9], ['Linnea brass', 1.2], ['Paper', 0.4]]],
      ['Floor lamps', [['Arc', 0.7], ['Reading', 0.5]]],
      ['Table lamps', [['Mushroom', 0.8], ['Task', 0.4], ['Rechargeable', 0.6]]],
    ],
  ],
  [
    'Textiles',
    [
      ['Rugs', [['Wool flatweave', 1.1], ['Shaggy', 0.5], ['Runner', 0.4]]],
      ['Bedding', [['Linen sets', 1.3], ['Duvets', 0.9], ['Pillows', 0.5]]],
      ['Throws & cushions', [['Throws', 0.6], ['Cushions', 0.7]]],
    ],
  ],
  [
    'Kitchen',
    [
      ['Cookware', [['Cast iron', 0.8], ['Pans', 0.9], ['Knives', 0.6]]],
      ['Tableware', [['Stoneware', 1.0], ['Glassware', 0.6], ['Cutlery', 0.5]]],
    ],
  ],
  ['Outdoor', [['Garden', [['Lounge sets', 1.2], ['Parasols', 0.4], ['Planters', 0.3]]]]],
]

/** Norrsken Home revenue FY2026, €M: category → range → product line. */
export const catalogueRevenue: PackDatum = {
  name: 'Revenue',
  children: CATALOGUE.map(([cat, ranges]) => ({
    name: cat,
    children: ranges.map(([range, lines]) => ({ name: range, children: lines.map(([name, value]) => ({ name, value })) })),
  })),
}

/* ------------------------------------------------------------------ */
/*  Pictogram                                                         */
/* ------------------------------------------------------------------ */
/** A bus on the 24 × 24 field: body with windscreen and headlights cut out. */
const BUS =
  'M5 2.5h14a2.5 2.5 0 0 1 2.5 2.5v13a1.5 1.5 0 0 1-1.5 1.5H19v1.5a1.2 1.2 0 0 1-2.4 0V19.5H7.4v1.5a1.2 1.2 0 0 1-2.4 0V19.5H4a1.5 1.5 0 0 1-1.5-1.5V5A2.5 2.5 0 0 1 5 2.5ZM4.8 6v5.6h14.4V6ZM6.5 14.2a1.3 1.3 0 1 0 0 2.6a1.3 1.3 0 1 0 0-2.6ZM17.5 14.2a1.3 1.3 0 1 0 0 2.6a1.3 1.3 0 1 0 0-2.6Z'

/** Weekday commute of Fjordvik residents in work, main mode, autumn 2026 travel survey. */
export const commuteModes: PictogramDatum[] = [
  { key: 'car', label: 'Car', value: 5320, icon: 'car', color: 'var(--blue)' },
  { key: 'transit', label: 'Bus & train', value: 3480, icon: { path: BUS }, color: 'var(--teal)' },
  { key: 'active', label: 'Walk & cycle', value: 2140, icon: 'person', color: 'var(--violet)' },
  { key: 'remote', label: 'Works from home', value: 1460, icon: 'house', color: 'var(--amber)' },
]

/** Fjordvik kommun operating budget 2027, NOK M, by service area. */
export const municipalBudget: PictogramDatum[] = [
  { key: 'schools', label: 'Schools & kindergartens', value: 1184 },
  { key: 'care', label: 'Health & elderly care', value: 916 },
  { key: 'social', label: 'Social services', value: 296 },
  { key: 'admin', label: 'Administration', value: 305 },
  { key: 'infra', label: 'Roads, water & waste', value: 256 },
  { key: 'culture', label: 'Culture & leisure', value: 127 },
]
