/* Demo datasets for the finance-c charts (efficient frontier, volume profile).
   Deterministic: closed forms and seeded() only. Funds, indices and companies are fictional. */
import { seeded } from '@/lib/format'
import { gauss } from '@/components/charts/finance/util'
import type { FrontierAsset } from '@/components/charts/finance/EfficientFrontier'
import type { ProfileBar } from '@/components/charts/finance/VolumeProfile'

/* ------------------------------------------------------------------ */
/*  Efficient frontier: the Kvarken pension fund's strategic review,  */
/*  10-year capital-market assumptions in EUR                         */
/* ------------------------------------------------------------------ */

export const cmaAssets: FrontierAsset[] = [
  { id: 'nordic-eq', name: 'Nordic equity', mu: 0.076, sigma: 0.175, color: 'var(--sky)' },
  { id: 'global-eq', name: 'Global equity', mu: 0.07, sigma: 0.155, color: 'var(--blue)' },
  { id: 'em-eq', name: 'Emerging equity', mu: 0.084, sigma: 0.215, color: 'var(--violet)' },
  { id: 'gov', name: 'Nordic govt bonds', mu: 0.031, sigma: 0.048, color: 'var(--teal)' },
  { id: 'credit', name: 'Euro IG credit', mu: 0.039, sigma: 0.062, color: 'var(--lime)' },
  { id: 're', name: 'Listed real estate', mu: 0.064, sigma: 0.185, color: 'var(--pink)' },
  { id: 'gold', name: 'Gold', mu: 0.046, sigma: 0.15, color: 'var(--amber)' },
]

/* Correlations of monthly EUR returns, 2006–2025, rounded. */
export const cmaCorrelation: number[][] = [
  [1, 0.82, 0.68, -0.12, 0.28, 0.62, 0.05],
  [0.82, 1, 0.72, -0.1, 0.32, 0.66, 0.08],
  [0.68, 0.72, 1, -0.04, 0.36, 0.58, 0.22],
  [-0.12, -0.1, -0.04, 1, 0.62, 0.08, 0.24],
  [0.28, 0.32, 0.36, 0.62, 1, 0.38, 0.18],
  [0.62, 0.66, 0.58, 0.08, 0.38, 1, 0.12],
  [0.05, 0.08, 0.22, 0.24, 0.18, 0.12, 1],
]

export const cmaRiskFree = 0.0225

/* ------------------------------------------------------------------ */
/*  Volume profile: Norrsken Energy (NRSK), 15-minute bars,           */
/*  Mon 7 – Fri 11 Dec 2026, 09:00–17:30                              */
/* ------------------------------------------------------------------ */

const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']
const BARS_PER_DAY = 34 // 09:00 to 17:30 in 15-minute bars

/** Each session's story: where price is pulled towards, how hard, and the day's volume level. */
const SESSIONS: { pull: number[]; k: number; vol: number; noise: number }[] = [
  // Mon: a quiet balance day around 142
  { pull: [142.2, 141.6, 142.6, 142.1], k: 0.22, vol: 0.85, noise: 0.18 },
  // Tue: the Q4 production update at 10:30 lifts it through 144 to 146.5
  { pull: [142.4, 143.0, 145.6, 146.4, 146.1], k: 0.2, vol: 1.6, noise: 0.24 },
  // Wed: accepts higher prices, balances 145.5–146.8
  { pull: [146.0, 146.6, 145.7, 146.3], k: 0.25, vol: 1.1, noise: 0.2 },
  // Thu: Brent slides; sells back to 144 and finds buyers there
  { pull: [145.8, 144.9, 143.9, 144.3], k: 0.22, vol: 1.35, noise: 0.22 },
  // Fri: rotates back into the 144–145.4 area into the weekend
  { pull: [144.4, 145.1, 144.6, 145.0], k: 0.24, vol: 0.95, noise: 0.18 },
]

const r2 = (v: number) => Math.round(v * 20) / 20 // 0.05 tick

function buildNrsk(): ProfileBar[] {
  const rnd = seeded(4127)
  const out: ProfileBar[] = []
  let p = 142.3
  DAYS.forEach((d, s) => {
    const S = SESSIONS[s]
    for (let b = 0; b < BARS_PER_DAY; b++) {
      const minutes = 9 * 60 + b * 15
      const t = `${d}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
      const f = b / (BARS_PER_DAY - 1)
      const seg = Math.min(S.pull.length - 2, Math.floor(f * (S.pull.length - 1)))
      const u = f * (S.pull.length - 1) - seg
      const target = S.pull[seg] + (S.pull[seg + 1] - S.pull[seg]) * u
      const o = s > 0 && b === 0 ? r2(p + gauss(rnd) * 0.12) : r2(p)
      let c = o + (target - o) * S.k + gauss(rnd) * S.noise
      // Tuesday's update at 10:30: a gap of buying
      if (s === 1 && b === 6) c += 1.1
      c = r2(c)
      const wick = () => Math.abs(gauss(rnd)) * S.noise * 0.7
      const h = r2(Math.max(o, c) + wick())
      const l = r2(Math.min(o, c) - wick())
      // U-shaped intraday volume, more on the news bar and on wide-range bars
      const u2 = 1 + 1.6 * Math.pow(Math.abs(f - 0.45) * 2, 2.2)
      const range = (h - l) / 0.4
      const v = Math.round((38000 * S.vol * u2 * (0.7 + 0.3 * range) * (0.8 + 0.4 * rnd()) * (s === 1 && b >= 5 && b <= 8 ? 2.4 : 1)) / 100) * 100
      out.push({ t, o, h, l, c, v })
      p = c
    }
  })
  return out
}

export const nrskBars: ProfileBar[] = buildNrsk()
