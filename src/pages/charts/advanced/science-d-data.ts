/*
 * Demo datasets for the PCA biplot and the ternary diagram. Deterministic (seeded) and shaped like
 * the real thing: a UCI-wine-like chemistry table of three Piedmont cultivars, and soil cores from
 * three Swedish field sites on the USDA texture triangle.
 */
import type { PCAGroup, PCARow, PCAVariable } from '@/components/charts/science/PCABiplot'
import type { TernaryAxis, TernaryGroup, TernaryPoint } from '@/components/charts/science/TernaryPlot'
import { rng } from '@/components/charts/science/util'

/* ------------------------------------------------------------------ */
/*  Wine chemistry: 178 samples × 13 variables, three cultivars        */
/* ------------------------------------------------------------------ */

export const wineVariables: PCAVariable[] = [
  { key: 'alcohol', label: 'Alcohol', unit: '% vol' },
  { key: 'malic', label: 'Malic acid', unit: 'g/L' },
  { key: 'ash', label: 'Ash', unit: 'g/L' },
  {
    key: 'alcalinity',
    label: 'Alkalinity of ash',
    short: 'Ash alkalinity',
    unit: 'meq/L',
  },
  {
    key: 'mg',
    label: 'Magnesium',
    unit: 'mg/L',
    format: (v) => String(Math.round(v)),
  },
  { key: 'phenols', label: 'Total phenols', short: 'Phenols', unit: 'g/L' },
  { key: 'flav', label: 'Flavanoids', unit: 'g/L' },
  {
    key: 'nonflav',
    label: 'Nonflavanoid phenols',
    short: 'Nonflav. phenols',
    unit: 'g/L',
  },
  { key: 'proanth', label: 'Proanthocyanins', unit: 'g/L' },
  { key: 'colour', label: 'Colour intensity', short: 'Colour', unit: 'AU' },
  { key: 'hue', label: 'Hue', unit: 'A520/A420' },
  { key: 'od', label: 'OD280/OD315 of diluted wine', short: 'OD280/315' },
  {
    key: 'proline',
    label: 'Proline',
    unit: 'mg/L',
    format: (v) => String(Math.round(v)),
  },
]

export const wineGroups: PCAGroup[] = [
  { id: 'barolo', label: 'Barolo (Nebbiolo)' },
  { id: 'grignolino', label: 'Grignolino' },
  { id: 'barbera', label: 'Barbera' },
]

/* Class means and SDs follow the UCI wine data (Forina et al., PARVUS, 1988). */
const WINE: Record<string, { n: number; m: number[]; s: number[] }> = {
  barolo: {
    n: 59,
    m: [13.74, 2.01, 2.46, 17.04, 106.3, 2.84, 2.98, 0.29, 1.9, 5.53, 1.06, 3.16, 1116],
    s: [0.46, 0.69, 0.23, 2.55, 10.5, 0.34, 0.4, 0.07, 0.41, 1.24, 0.12, 0.36, 221],
  },
  grignolino: {
    n: 71,
    m: [12.28, 1.93, 2.24, 20.24, 94.5, 2.26, 2.08, 0.36, 1.63, 3.09, 1.06, 2.79, 520],
    s: [0.54, 1.02, 0.32, 3.35, 16.8, 0.55, 0.71, 0.12, 0.6, 0.92, 0.2, 0.5, 158],
  },
  barbera: {
    n: 48,
    m: [13.15, 3.33, 2.44, 21.42, 99.3, 1.68, 0.78, 0.45, 1.15, 7.4, 0.68, 1.68, 630],
    s: [0.53, 1.09, 0.18, 2.26, 10.9, 0.36, 0.29, 0.12, 0.41, 2.31, 0.11, 0.27, 115],
  },
}
/* Within-cultivar structure: a phenolic factor, a body/extraction factor and an ash factor. */
const LOAD: [number, number, number][] = [
  [0.05, 0.55, 0], // alcohol
  [-0.2, 0.1, 0.1], // malic
  [0, 0.15, 0.7], // ash
  [-0.15, -0.1, 0.6], // alcalinity
  [0.1, 0.35, 0.2], // magnesium
  [0.82, 0.1, 0], // phenols
  [0.88, 0.05, 0], // flavanoids
  [-0.45, 0, 0.1], // nonflavanoid
  [0.62, 0.05, 0], // proanthocyanins
  [0.1, 0.6, 0], // colour
  [0.25, -0.35, 0], // hue
  [0.6, -0.1, 0], // OD280
  [0.1, 0.45, 0.05], // proline
]
const DIGITS = [2, 2, 2, 1, 0, 2, 2, 2, 2, 2, 2, 2, 0]

export const wineRows: PCARow[] = (() => {
  const R = rng(17801)
  const out: PCARow[] = []
  for (const g of wineGroups) {
    const c = WINE[g.id]
    for (let i = 0; i < c.n; i++) {
      const f = [R.normal(), R.normal(), R.normal()]
      const row: PCARow = {
        id: `${g.id.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(2, '0')}`,
        cultivar: g.id,
      }
      wineVariables.forEach((v, j) => {
        const l = LOAD[j]
        const shared = l[0] * f[0] + l[1] * f[1] + l[2] * f[2]
        const uniq = Math.sqrt(Math.max(0.05, 1 - l[0] ** 2 - l[1] ** 2 - l[2] ** 2))
        let x = c.m[j] + c.s[j] * (shared + uniq * R.normal())
        // right-skewed chemistry (malic acid, colour, proline) and physical floors
        if (j === 1 || j === 9) x = c.m[j] * Math.exp((c.s[j] / c.m[j]) * (shared + uniq * R.normal()) - 0.5 * (c.s[j] / c.m[j]) ** 2)
        x = Math.max(j === 7 ? 0.13 : j === 4 ? 70 : 0.1, x)
        row[v.key] = +x.toFixed(DIGITS[j])
      })
      out.push(row)
    }
  }
  return out
})()

/* ------------------------------------------------------------------ */
/*  Soil cores: 140 samples, sand / silt / clay, three field sites     */
/* ------------------------------------------------------------------ */

export const soilAxes: [TernaryAxis, TernaryAxis, TernaryAxis] = [
  { label: 'Sand (%)', short: 'Sand' },
  { label: 'Silt (%)', short: 'Silt' },
  { label: 'Clay (%)', short: 'Clay' },
]

export const soilSites: TernaryGroup[] = [
  { id: 'fyris', label: 'Fyris clay plain' },
  { id: 'vindel', label: 'Vindel floodplain' },
  { id: 'skane', label: 'Skåne moraine' },
]

export const soilCores: TernaryPoint[] = (() => {
  const R = rng(9140)
  /* site means as (sand, silt, clay) and spreads in additive log-ratio space */
  const sites = [
    {
      id: 'fyris',
      code: 'FY',
      n: 46,
      m: [16, 38, 46],
      s: [0.42, 0.22],
      rho: 0.35,
      oc: 2.6,
    },
    {
      id: 'vindel',
      code: 'VI',
      n: 50,
      m: [17, 64, 19],
      s: [0.5, 0.2],
      rho: 0.55,
      oc: 3.4,
    },
    {
      id: 'skane',
      code: 'SK',
      n: 44,
      m: [56, 29, 15],
      s: [0.32, 0.34],
      rho: 0.6,
      oc: 1.7,
    },
  ]
  const out: TernaryPoint[] = []
  for (const st of sites) {
    const la = Math.log(st.m[0] / st.m[2])
    const lb = Math.log(st.m[1] / st.m[2])
    for (let i = 0; i < st.n; i++) {
      const z1 = R.normal()
      const z2 = st.rho * z1 + Math.sqrt(1 - st.rho ** 2) * R.normal()
      const ea = Math.exp(la + st.s[0] * z1)
      const eb = Math.exp(lb + st.s[1] * z2)
      const sum = ea + eb + 1
      const sand = +((100 * ea) / sum).toFixed(1)
      const silt = +((100 * eb) / sum).toFixed(1)
      const clay = +(100 - sand - silt).toFixed(1)
      out.push({
        a: sand,
        b: silt,
        c: clay,
        group: st.id,
        value: +Math.max(0.3, st.oc * (1 + 0.012 * (clay - st.m[2])) * Math.exp(0.22 * R.normal())).toFixed(2),
        label: `${st.code}-${String(i + 1).padStart(2, '0')}`,
      })
    }
  }
  return out
})()
