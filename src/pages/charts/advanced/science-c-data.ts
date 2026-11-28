/*
 * Demo datasets for the genomics charts: an RNA-seq differential expression table
 * (interferon-β treated fibroblasts vs control), a height GWAS across the 22 autosomes and
 * a 40-gene × 24-sample expression matrix. All deterministic (seeded) and shaped like the
 * real thing; gene symbols are real, effect sizes, variants and samples are invented.
 */
import type { ManhattanPoint } from '@/components/charts/science/ManhattanPlot'
import type { HeatmapAnnotation } from '@/components/charts/science/ClusteredHeatmap'
import type { VolcanoPoint } from '@/components/charts/science/VolcanoPlot'
import { normInv, rng } from '@/components/charts/science/util'

/** erfc with < 1.2 × 10⁻⁷ relative error everywhere (Numerical Recipes `erfcc`), so tiny p stay exact. */
function erfc(x: number) {
  const z = Math.abs(x)
  const t = 1 / (1 + 0.5 * z)
  const r =
    t *
    Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))))
  return x >= 0 ? r : 2 - r
}
/** Two-sided p of a z statistic. */
const pOfZ = (z: number) => Math.max(1e-300, Math.min(1, erfc(Math.abs(z) / Math.SQRT2)))
const sig3 = (v: number) => +v.toPrecision(3)

/* ------------------------------------------------------------------ */
/*  Volcano: IFN-β 6 h vs mock, primary dermal fibroblasts             */
/* ------------------------------------------------------------------ */

/** Hallmark interferon-α response core (highlighted set). */
export const ifnSet = [
  'IFIT1', 'IFIT2', 'IFIT3', 'IFIT5', 'ISG15', 'ISG20', 'MX1', 'MX2', 'OAS1', 'OAS2', 'OAS3', 'OASL', 'RSAD2', 'IFI6', 'IFI27',
  'IFI44', 'IFI44L', 'IFITM1', 'IFITM3', 'HERC5', 'HERC6', 'USP18', 'CMPK2', 'RIGI', 'DDX60', 'IRF7', 'STAT1', 'BST2', 'XAF1', 'EPSTI1',
]
const otherUp = ['CXCL10', 'CXCL11', 'CCL5', 'GBP1', 'GBP4', 'GBP5', 'IDO1', 'TNFSF10', 'PARP9', 'PARP14', 'SAMD9L', 'LGALS3BP', 'PLSCR1', 'HLA-B', 'TRIM22', 'SP110']
const down = [
  'MKI67', 'TOP2A', 'CCNB1', 'CDK1', 'CDC20', 'AURKA', 'AURKB', 'BUB1', 'PLK1', 'CENPF', 'KIF20A', 'E2F1', 'MCM2', 'MCM10', 'PCNA', 'TYMS',
  'RRM2', 'H4C3', 'CCNE2', 'FOXM1', 'ASPM', 'NUSAP1', 'TPX2', 'UBE2C', 'BIRC5', 'COL1A1', 'COL3A1', 'ELN', 'FN1', 'ACTA2', 'TAGLN', 'CTGF',
]
const PREFIX = ['ZNF', 'TMEM', 'CCDC', 'FAM', 'KIAA', 'LRRC', 'ANKRD', 'RNF', 'TRIM', 'KLHL', 'WDR', 'ARHGAP', 'DNAJC', 'PRR', 'ABHD', 'ZBTB', 'LINC0', 'SNHG', 'NDUFA', 'PPP1R', 'GOLGA', 'MAP3K', 'SLC', 'C1orf', 'C6orf', 'C11orf', 'ADAMTS', 'KCNJ', 'CYP', 'USP']

let volcanoCache: VolcanoPoint[] | null = null

/** ~14,000 genes, DESeq2-like columns (log2FC, p, baseMean); q-values are left to the chart. */
export function ifnVolcano(): VolcanoPoint[] {
  if (volcanoCache) return volcanoCache
  const R = rng(20251)
  const used = new Set<string>([...ifnSet, ...otherUp, ...down])
  const out: VolcanoPoint[] = []
  const gene = (g: string, lfcTrue: number, baseMean: number) => {
    const se = 0.26 + 2.2 / Math.sqrt(baseMean)
    const lfc = lfcTrue + R.normal(0, se)
    const p = pOfZ(lfc / se)
    out.push({ gene: g, id: `ENSG${String(100000 + Math.floor(R.uniform() * 899999)).padStart(11, '0')}`, log2fc: +lfc.toFixed(3), p: sig3(p), baseMean: Math.round(baseMean) })
  }
  ifnSet.forEach((g, i) => gene(g, Math.max(1.2, R.normal(i < 18 ? 4.2 : 2.6, 1.1)), R.lognormal(7.2, 1)))
  otherUp.forEach((g) => gene(g, R.normal(2.4, 0.9), R.lognormal(6.4, 1.1)))
  down.forEach((g, i) => gene(g, -Math.max(0.9, R.normal(i < 25 ? 2.2 : 1.5, 0.6)), R.lognormal(7.4, 0.9)))
  while (out.length < 14000) {
    const pre = PREFIX[Math.floor(R.uniform() * PREFIX.length)]
    const num = 1 + Math.floor(R.uniform() * (pre.startsWith('C') && pre.endsWith('orf') ? 220 : 680))
    const g = pre === 'SLC' ? `SLC${1 + Math.floor(R.uniform() * 45)}A${1 + Math.floor(R.uniform() * 14)}` : pre === 'LINC0' ? `LINC0${String(num * 3).padStart(4, '0')}` : `${pre}${num}`
    if (used.has(g)) continue
    used.add(g)
    const bm = Math.max(3, R.lognormal(5.6, 1.9))
    const de = R.uniform()
    const eff = de < 0.036 ? R.normal(1.6, 0.6) : de < 0.07 ? -R.normal(1.55, 0.6) : de < 0.2 ? R.normal(0, 0.5) : 0
    gene(g, eff, bm)
  }
  volcanoCache = out
  return out
}

/* ------------------------------------------------------------------ */
/*  Manhattan: adult height GWAS, 22 autosomes                         */
/* ------------------------------------------------------------------ */

/** GRCh38 autosome lengths, Mb. */
const CHR_MB = [248.96, 242.19, 198.3, 190.21, 181.54, 170.81, 159.35, 145.14, 138.39, 133.8, 135.09, 133.28, 114.36, 107.04, 101.99, 90.34, 83.26, 80.37, 58.62, 64.44, 46.71, 50.82]

export const heightChromosomes = CHR_MB.map((mb, i) => ({ id: String(i + 1), length: Math.round(mb * 1e6) }))

/** Known height loci (positions approximate), lead −log₁₀ p. */
const LOCI: { chr: number; mb: number; mlp: number; gene: string }[] = [
  { chr: 12, mb: 65.82, mlp: 33.5, gene: 'HMGA2' },
  { chr: 20, mb: 35.43, mlp: 28.2, gene: 'GDF5' },
  { chr: 3, mb: 141.38, mlp: 24.6, gene: 'ZBTB38' },
  { chr: 4, mb: 144.6, mlp: 21.3, gene: 'HHIP' },
  { chr: 6, mb: 104.96, mlp: 19.1, gene: 'LIN28B' },
  { chr: 15, mb: 88.8, mlp: 16.4, gene: 'ACAN' },
  { chr: 2, mb: 55.9, mlp: 14.2, gene: 'EFEMP1' },
  { chr: 9, mb: 95.44, mlp: 13.1, gene: 'PTCH1' },
  { chr: 7, mb: 92.6, mlp: 12.2, gene: 'CDK6' },
  { chr: 13, mb: 50.82, mlp: 11.3, gene: 'DLEU7' },
  { chr: 5, mb: 32.71, mlp: 10.4, gene: 'NPR3' },
  { chr: 17, mb: 63.9, mlp: 9.6, gene: 'GH1' },
  { chr: 12, mb: 102.4, mlp: 8.6, gene: 'IGF1' },
  // suggestive only
  { chr: 8, mb: 41.6, mlp: 6.4, gene: 'ANK1' },
  { chr: 11, mb: 66.3, mlp: 6.1, gene: 'LTBP3' },
  { chr: 19, mb: 2.2, mlp: 6.7, gene: 'DOT1L' },
]

let gwasCache: ManhattanPoint[] | null = null

/** ~60,000 variants: an inflated-but-calibrated null (λ ≈ 1.06) plus LD-shaped peaks at 16 loci. */
export function heightGwas(): ManhattanPoint[] {
  if (gwasCache) return gwasCache
  const R = rng(1953)
  const out: ManhattanPoint[] = []
  const rs = () => `rs${Math.floor(1e6 + R.uniform() * 1.2e8)}`
  const total = CHR_MB.reduce((a, b) => a + b, 0)
  CHR_MB.forEach((mb, ci) => {
    const n = Math.round((mb / total) * 58400)
    for (let k = 0; k < n; k++) {
      const poly = R.uniform() < 0.025
      const z = R.normal(0, poly ? 1.3 : 1.01)
      out.push({ chr: String(ci + 1), pos: Math.floor(R.uniform() * mb * 1e6), p: sig3(pOfZ(z)), id: rs() })
    }
  })
  for (const L of LOCI) {
    const lead = L.mb * 1e6
    const zLead = -normInv(10 ** -L.mlp / 2)
    out.push({ chr: String(L.chr), pos: Math.round(lead), p: sig3(10 ** -L.mlp), id: rs(), gene: L.gene })
    const m = 70 + Math.floor(R.uniform() * 70)
    for (let k = 0; k < m; k++) {
      const d = R.normal(0, 160_000)
      const r2 = Math.exp(-Math.abs(d) / 70_000) * R.uniform(0.35, 1)
      const z = Math.min(zLead * 0.985, zLead * Math.sqrt(r2) * 0.92 + R.normal(0, 0.8))
      out.push({ chr: String(L.chr), pos: Math.max(1, Math.round(lead + d)), p: sig3(pOfZ(z)), id: rs(), gene: L.gene })
    }
  }
  out.sort((a, b) => +a.chr - +b.chr || a.pos - b.pos)
  gwasCache = out
  return out
}

/* ------------------------------------------------------------------ */
/*  Clustered heatmap: 40 genes × 24 samples, 4 conditions             */
/* ------------------------------------------------------------------ */

const MODULES: { genes: string[]; eff: [number, number, number, number] }[] = [
  /* hypoxia (HIF targets) */
  { genes: ['VEGFA', 'SLC2A1', 'CA9', 'PGK1', 'LDHA', 'BNIP3', 'ADM', 'ANKRD37', 'NDRG1', 'EGLN3'], eff: [0, 2.3, 0.1, 2.0] },
  /* interferon response */
  { genes: ['ISG15', 'IFIT1', 'MX1', 'OAS1', 'IFI6', 'RSAD2', 'STAT1', 'IRF7', 'CXCL10', 'IFI44L'], eff: [0, -0.2, 3.0, 2.3] },
  /* proliferation */
  { genes: ['MKI67', 'TOP2A', 'CCNB1', 'CDK1', 'MCM2', 'PCNA', 'E2F1', 'AURKA', 'BUB1', 'CENPF'], eff: [0, -1.3, -1.1, -2.2] },
  /* matrix / myofibroblast */
  { genes: ['COL1A1', 'FN1', 'SPARC', 'TAGLN', 'ACTA2', 'MYL9', 'CNN1', 'THBS1', 'CCN2', 'SERPINE1'], eff: [0, 1.0, -0.8, 0.1] },
]
export const heatConditions = ['Control', 'Hypoxia', 'IFN-β', 'Hypoxia + IFN-β']
const COND_ID = ['CTL', 'HYP', 'IFN', 'H+I']
const DONORS = ['Donor A', 'Donor B', 'Donor C']

export const heatGenes = MODULES.flatMap((m) => m.genes)
/** Samples interleaved (as a plate would be loaded), so clustering has work to do. */
export const heatSamples = Array.from({ length: 24 }, (_, k) => {
  const rep = Math.floor(k / 4)
  const c = (k + rep) % 4
  return { id: `${COND_ID[c]}-${rep + 1}`, cond: c, donor: rep % 3 }
})

export const heatMatrix: number[][] = (() => {
  const R = rng(7741)
  const donorFx = heatGenes.map(() => DONORS.map(() => R.normal(0, 0.32)))
  const out: number[][] = []
  MODULES.forEach((m, mi) =>
    m.genes.forEach((_, gi) => {
      const g = mi * 10 + gi
      const base = R.normal(6.5, 1.8)
      const gain = R.uniform(0.7, 1.25)
      out.push(heatSamples.map((s) => +(base + m.eff[s.cond] * gain + donorFx[g][s.donor] + R.normal(0, 0.34)).toFixed(3)))
    }),
  )
  return out
})()

export const heatAnnotations: HeatmapAnnotation[] = [
  {
    label: 'Condition',
    values: heatSamples.map((s) => heatConditions[s.cond]),
    colors: { Control: 'var(--fg-3)', Hypoxia: 'var(--teal)', 'IFN-β': 'var(--accent)', 'Hypoxia + IFN-β': 'var(--orange)' },
  },
  {
    label: 'Donor',
    values: heatSamples.map((s) => DONORS[s.donor]),
    colors: { 'Donor A': 'color-mix(in oklab, var(--sky) 30%, var(--surface-3))', 'Donor B': 'color-mix(in oklab, var(--sky) 65%, var(--surface-3))', 'Donor C': 'var(--sky)' },
  },
]
