/* Demo datasets for the bi-d map charts (choropleth, proportional symbols).
   Illustrative values: plausible magnitudes, not official statistics. The company is fictional. */
import type { ChoroplethDatum } from '@/components/charts/bi/Choropleth'
import type { SymbolCategory, SymbolDatum } from '@/components/charts/bi/SymbolMap'

/* ------------------------------------------------------------------ */
/*  World: renewable share of electricity generation, %, 2025         */
/* ------------------------------------------------------------------ */
const RENEWABLES: Record<string, number> = {
  // Europe
  NOR: 98, ISL: 100, SWE: 69, FIN: 52, DNK: 81, EST: 38, LVA: 63, LTU: 66, POL: 27, DEU: 52, NLD: 47, BEL: 30, LUX: 72, FRA: 27,
  ESP: 51, PRT: 61, ITA: 41, CHE: 62, AUT: 80, CZE: 17, SVK: 23, HUN: 26, SVN: 35, HRV: 62, BIH: 38, SRB: 32, MNE: 55, ALB: 99,
  MKD: 30, GRC: 50, BGR: 22, ROU: 45, MDA: 8, UKR: 15, BLR: 6, RUS: 18, GBR: 47, IRL: 40, TUR: 42, CYP: 20,
  // Americas
  USA: 23, CAN: 66, MEX: 22, GTM: 65, BLZ: 60, HND: 60, SLV: 75, NIC: 55, CRI: 98, PAN: 70, CUB: 5, DOM: 18, HTI: 15, JAM: 12,
  COL: 75, VEN: 70, GUY: 6, SUR: 50, ECU: 77, PER: 55, BOL: 35, BRA: 89, PRY: 99, URY: 95, ARG: 32, CHL: 63,
  // Africa
  MAR: 21, DZA: 1, TUN: 4, LBY: 1, EGY: 12, SDN: 55, ETH: 99, ERI: 3, DJI: 5, KEN: 90, UGA: 92, TZA: 40, RWA: 50, BDI: 55,
  COD: 99, COG: 60, GAB: 50, CMR: 60, CAF: 99, TCD: 3, NER: 5, NGA: 22, BEN: 3, TGO: 40, GHA: 36, CIV: 30, LBR: 70, SLE: 60,
  GIN: 70, GNB: 10, SEN: 20, GMB: 5, MLI: 40, BFA: 15, MRT: 30, AGO: 70, ZMB: 85, ZWE: 60, MWI: 85, MOZ: 80, MDG: 40, NAM: 90,
  BWA: 3, ZAF: 12, LSO: 99, SWZ: 50,
  // Asia and Oceania
  SAU: 1, ARE: 9, OMN: 3, YEM: 8, QAT: 1, KWT: 1, IRQ: 6, IRN: 6, SYR: 5, JOR: 27, ISR: 12, LBN: 10, KAZ: 12, UZB: 10, TKM: 0,
  KGZ: 90, TJK: 92, AFG: 80, PAK: 38, IND: 22, NPL: 99, BTN: 100, BGD: 2, LKA: 50, MMR: 50, THA: 18, LAO: 70, KHM: 50, VNM: 44,
  MYS: 18, IDN: 19, PHL: 22, CHN: 31, MNG: 7, KOR: 9, JPN: 23, TWN: 9, AUS: 38, NZL: 87, PNG: 30, FJI: 50,
}
/** Keyed by ISO alpha-3; Greenland, Western Sahara, Somalia, North Korea and others are left without data. */
export const renewableShare: ChoroplethDatum[] = Object.entries(RENEWABLES).map(([id, value]) => ({ id, value }))

/* ------------------------------------------------------------------ */
/*  US states: payroll employment growth, % year on year, 2025        */
/* ------------------------------------------------------------------ */
const JOBS: Record<string, number> = {
  TX: 2.3, FL: 2.1, UT: 2.6, ID: 2.8, NV: 2.4, AZ: 2.0, SC: 2.2, NC: 2.0, TN: 1.8, GA: 1.6, CO: 1.4, WA: 1.1, OR: 0.6, CA: 0.7,
  NY: 0.9, NJ: 0.8, PA: 1.0, MA: 0.5, IL: 0.6, OH: 0.8, MI: 0.5, IN: 1.0, WI: 0.7, MN: 0.6, IA: 0.4, MO: 0.9, KS: 0.8, NE: 1.0,
  SD: 1.3, ND: 0.9, MT: 1.7, WY: 0.6, NM: 1.1, OK: 1.3, AR: 1.2, LA: 0.3, MS: 0.6, AL: 1.4, KY: 1.1, WV: -0.2, VA: 1.2, MD: 0.7,
  DE: 1.5, DC: -0.4, CT: 0.4, RI: 0.3, VT: -0.1, NH: 0.9, ME: 0.8, AK: 1.5, HI: 0.5,
}
/** Keyed by USPS code. */
export const jobGrowth: ChoroplethDatum[] = Object.entries(JOBS).map(([id, value]) => ({ id, value }))
/** National figure the states are compared with. */
export const jobGrowthUS = 1.2

/* ------------------------------------------------------------------ */
/*  Symbols: Fjordvik Group revenue by office, €M, FY2026             */
/* ------------------------------------------------------------------ */
const OFFICES: [label: string, note: string, lon: number, lat: number, revenue: number, growth: number][] = [
  ['Oslo', 'Norway', 10.75, 59.91, 182, 6.2],
  ['Stockholm', 'Sweden', 18.07, 59.33, 164, 8.1],
  ['Copenhagen', 'Denmark', 12.57, 55.68, 141, 4.4],
  ['London', 'United Kingdom', -0.13, 51.51, 121, -0.9],
  ['Helsinki', 'Finland', 24.94, 60.17, 96, 2.1],
  ['Berlin', 'Germany', 13.4, 52.52, 88, 4.9],
  ['Amsterdam', 'Netherlands', 4.9, 52.37, 77, 3.1],
  ['Hamburg', 'Germany', 9.99, 53.55, 72, 0.8],
  ['Paris', 'France', 2.35, 48.86, 69, -4.2],
  ['Gothenburg', 'Sweden', 11.97, 57.71, 64, 9.6],
  ['Bergen', 'Norway', 5.32, 60.39, 58, 3.5],
  ['Munich', 'Germany', 11.58, 48.14, 54, -2.4],
  ['Warsaw', 'Poland', 21.01, 52.23, 41, 16.5],
  ['Zurich', 'Switzerland', 8.54, 47.37, 38, 1.9],
  ['Stavanger', 'Norway', 5.73, 58.97, 36, -6.8],
  ['Dublin', 'Ireland', -6.26, 53.35, 33, 6.8],
  ['Malmö', 'Sweden', 13.0, 55.6, 31, 11.2],
  ['Madrid', 'Spain', -3.7, 40.42, 29, 9.1],
  ['Aarhus', 'Denmark', 10.2, 56.16, 27, -1.8],
  ['Tallinn', 'Estonia', 24.75, 59.44, 26, 14.8],
  ['Vienna', 'Austria', 16.37, 48.21, 24, 2.7],
  ['Trondheim', 'Norway', 10.4, 63.43, 22, 1.2],
  ['Milan', 'Italy', 9.19, 45.46, 21, -5.6],
  ['Tampere', 'Finland', 23.76, 61.5, 19, 5.0],
  ['Riga', 'Latvia', 24.1, 56.95, 17, 7.3],
  ['Vilnius', 'Lithuania', 25.28, 54.69, 15, 12.1],
  ['Reykjavík', 'Iceland', -21.94, 64.15, 14, -3.5],
  ['Oulu', 'Finland', 25.47, 65.01, 11, 6.0],
  ['Tromsø', 'Norway', 18.96, 69.65, 9, 4.1],
  ['Luleå', 'Sweden', 22.15, 65.58, 8, 18.4],
]
export const officeRevenue: SymbolDatum[] = OFFICES.map(([label, note, lon, lat, value, color]) => ({ label, note, lon, lat, value, color }))
/** Europe and the Nordics, Iceland to Finland: [[west, south], [east, north]]. */
export const europeExtent: [[number, number], [number, number]] = [
  [-24, 38],
  [34, 71],
]

/* ------------------------------------------------------------------ */
/*  Symbols at US state centroids: Fjordvik subscribers, thousands    */
/* ------------------------------------------------------------------ */
export const censusRegions: SymbolCategory[] = [
  { key: 'ne', label: 'Northeast', color: 'var(--accent)' },
  { key: 'mw', label: 'Midwest', color: 'var(--teal)' },
  { key: 's', label: 'South', color: 'var(--violet)' },
  { key: 'w', label: 'West', color: 'var(--pink)' },
]
const SUBS: [state: string, region: string, k: number][] = [
  ['CA', 'w', 412], ['TX', 's', 268], ['NY', 'ne', 251], ['FL', 's', 198], ['WA', 'w', 142], ['IL', 'mw', 131], ['MA', 'ne', 118],
  ['PA', 'ne', 104], ['CO', 'w', 92], ['GA', 's', 88], ['NC', 's', 81], ['OH', 'mw', 74], ['MI', 'mw', 69], ['NJ', 'ne', 66],
  ['VA', 's', 64], ['MN', 'mw', 58], ['OR', 'w', 55], ['AZ', 'w', 52], ['UT', 'w', 41], ['TN', 's', 38], ['WI', 'mw', 33],
  ['MO', 'mw', 29], ['MD', 's', 27], ['IN', 'mw', 24], ['CT', 'ne', 21], ['NV', 'w', 19], ['ID', 'w', 12], ['IA', 'mw', 11],
  ['KS', 'mw', 9], ['NE', 'mw', 8], ['NM', 'w', 7], ['ME', 'ne', 6], ['AK', 'w', 5], ['HI', 'w', 9], ['VT', 'ne', 4], ['MT', 'w', 5],
]
export const stateSubscribers: SymbolDatum[] = SUBS.map(([id, category, value]) => ({ id, category, value: value * 1000 }))
