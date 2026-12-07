/* Demo datasets for the finance-b charts (monthly returns, option payoff).
   Deterministic: closed forms and seeded() only. Funds, indices and companies are fictional. */
import { seeded } from '@/lib/format'
import { gauss } from '@/components/charts/finance/util'
import type { MonthlyReturn } from '@/components/charts/finance/MonthlyReturns'
import { bsPrice, type OptionLeg } from '@/components/charts/finance/OptionPayoff'

const r4 = (v: number) => Math.round(v * 1e4) / 1e4
const r2 = (v: number) => Math.round(v * 100) / 100

/* ------------------------------------------------------------------ */
/*  Monthly returns: Fjordvik Nordic Equity A vs the Nordlys All-Cap  */
/*  index, Jan 2017 – Nov 2026                                        */
/* ------------------------------------------------------------------ */

/** Market-wide moves layered on the noise (year-month → return), so the grid has its history. */
const MARKET: Record<string, number> = {
  '2018-1': -0.038,
  '2018-9': -0.052,
  '2018-11': -0.064,
  '2019-0': 0.058,
  '2020-1': -0.071,
  '2020-2': -0.138,
  '2020-3': 0.104,
  '2020-10': 0.092,
  '2021-0': 0.012,
  '2022-0': -0.058,
  '2022-2': 0.021,
  '2022-3': -0.044,
  '2022-5': -0.091,
  '2022-6': 0.068,
  '2022-8': -0.087,
  '2022-9': 0.054,
  '2023-9': -0.041,
  '2023-10': 0.074,
  '2024-3': -0.026,
  '2025-2': -0.047,
  '2025-3': -0.061,
  '2025-4': 0.058,
  '2026-2': 0.022,
  '2026-7': -0.034,
}

function buildFund(): MonthlyReturn[] {
  const rnd = seeded(192)
  const out: MonthlyReturn[] = []
  for (let y = 2017; y <= 2026; y++)
    for (let mo = 0; mo < 12; mo++) {
      if (y === 2026 && mo > 10) break
      const shock = MARKET[`${y}-${mo}`] ?? 0
      // the index: drift, noise and the market events
      const b = 0.0092 + 0.03 * gauss(rnd) + shock
      // the fund: a little alpha, beta just under 1, stock-picking noise; it sells off less in crashes
      const beta = shock < -0.04 ? 0.84 : 0.97
      const f = 0.0016 + beta * b + 0.011 * gauss(rnd)
      out.push({ year: y, month: mo, value: r4(f), benchmark: r4(b) })
    }
  return out
}

/** 119 months of a fictional Nordic equity fund against its benchmark index. */
export const fundMonthly: MonthlyReturn[] = buildFund()

/* ------------------------------------------------------------------ */
/*  Option payoff: strategies on Norrsken Energy (NRSK)               */
/* ------------------------------------------------------------------ */

export const optSpot = 142.5
export const optDays = 45
export const optRate = 0.03
export const optVol = 0.28

const T = optDays / 365
/** Premium at the desk's mid: Black–Scholes at the chart's inputs, to the cent. */
const prem = (type: 'call' | 'put', K: number) => r2(bsPrice({ type, S: optSpot, K, T, r: optRate, sigma: optVol }))

export type OptionPreset = 'straddle' | 'condor' | 'bull' | 'covered'

export const optionPresets: Record<OptionPreset, { label: string; note: string; legs: OptionLeg[] }> = {
  straddle: {
    label: 'Long straddle',
    note: 'long the 140 call and the 140 put · pays if NRSK moves far either way',
    legs: [
      { kind: 'call', side: 'long', strike: 140, premium: prem('call', 140) },
      { kind: 'put', side: 'long', strike: 140, premium: prem('put', 140) },
    ],
  },
  condor: {
    label: 'Iron condor',
    note: '120/130 put spread and 155/165 call spread, both sold · collects premium while NRSK stays in range',
    legs: [
      { kind: 'put', side: 'long', strike: 120, premium: prem('put', 120) },
      { kind: 'put', side: 'short', strike: 130, premium: prem('put', 130) },
      { kind: 'call', side: 'short', strike: 155, premium: prem('call', 155) },
      { kind: 'call', side: 'long', strike: 165, premium: prem('call', 165) },
    ],
  },
  bull: {
    label: 'Bull call spread',
    note: 'long the 140 call, short the 155 call · capped upside for a smaller debit',
    legs: [
      { kind: 'call', side: 'long', strike: 140, premium: prem('call', 140) },
      { kind: 'call', side: 'short', strike: 155, premium: prem('call', 155) },
    ],
  },
  covered: {
    label: 'Covered call',
    note: '100 shares bought at the spot, the 155 call sold against them',
    legs: [
      { kind: 'stock', side: 'long', premium: optSpot },
      { kind: 'call', side: 'short', strike: 155, premium: prem('call', 155) },
    ],
  },
}
