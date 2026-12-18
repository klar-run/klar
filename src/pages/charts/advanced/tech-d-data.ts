/* Demo datasets for the tech-d charts (Marey chart, cycle-time scatter, token heatmap).
   Deterministic: hand-written tables, closed forms and seeded() only. Timetables, teams and
   work items are fictional; station names and distances follow the Helsinki–Kerava main line. */
import { seeded } from '@/lib/format'
import type { MareyService, MareyStation, MareyStop, MareyTrip } from '@/components/charts/tech/MareyChart'
import type { CycleItem, CycleState, CycleType } from '@/components/charts/tech/CycleTimeScatter'
import type { TokenDatum } from '@/components/charts/tech/TokenHeatmap'

/* ------------------------------------------------------------------ */
/*  Marey: Helsinki – Kerava, weekday morning peak                    */
/* ------------------------------------------------------------------ */

export const lineStations: MareyStation[] = [
  { id: 'hki', name: 'Helsinki', km: 0, major: true },
  { id: 'psl', name: 'Pasila', km: 3.2, major: true },
  { id: 'kpy', name: 'Käpylä', km: 5.4 },
  { id: 'oln', name: 'Oulunkylä', km: 7.4 },
  { id: 'pmk', name: 'Pukinmäki', km: 9.0 },
  { id: 'ml', name: 'Malmi', km: 10.6 },
  { id: 'tna', name: 'Tapanila', km: 12.1 },
  { id: 'pla', name: 'Puistola', km: 13.6 },
  { id: 'tkl', name: 'Tikkurila', km: 16.0, major: true },
  { id: 'hkh', name: 'Hiekkaharju', km: 17.9 },
  { id: 'kvy', name: 'Koivukylä', km: 19.6 },
  { id: 'rkl', name: 'Rekola', km: 21.2 },
  { id: 'krs', name: 'Korso', km: 23.6 },
  { id: 'svo', name: 'Savio', km: 26.3 },
  { id: 'ker', name: 'Kerava', km: 28.5, major: true },
]

export const lineServices: MareyService[] = [
  { id: 'k', label: 'K · all stations', color: 'var(--accent)', weight: 1.4 },
  { id: 'z', label: 'Z · express', color: 'var(--violet)', weight: 1.9 },
  { id: 'ic', label: 'InterCity · Tampere line', color: 'var(--amber)', weight: 2.3 },
  { id: 'fr', label: 'Freight · Vuosaari', color: 'var(--fg-3)', weight: 1.4, dash: '5 3' },
]

const kmOf = new Map(lineStations.map((s) => [s.id, s.km]))
const ALL = lineStations.map((s) => s.id)
const PATTERN: Record<string, { calls: string[]; pass?: string[]; run: (km: number) => number; dwell: (id: string) => number }> = {
  k: { calls: ALL, run: (km) => 0.55 + km * 0.62, dwell: (id) => (id === 'tkl' || id === 'psl' ? 0.7 : 0.4) },
  z: { calls: ['hki', 'psl', 'tkl', 'ker'], run: (km) => 1.0 + km * 0.5, dwell: () => 0.8 },
  ic: { calls: ['hki', 'psl', 'tkl'], pass: ['ker'], run: (km) => 0.9 + km * 0.42, dwell: () => 1.0 },
  fr: { calls: [], pass: ['hki', 'psl', 'ml', 'tkl', 'krs', 'ker'], run: (km) => km * 1.05, dwell: () => 0 },
}

/** A trip from its pattern, first departure and direction; `hold` adds minutes at one station. */
function trip(service: string, n: number, dep: number, north: boolean, hold?: { at: string; min: number; note: string }): MareyTrip {
  const p = PATTERN[service]
  const ids = ALL.filter((id) => p.calls.includes(id) || p.pass?.includes(id))
  if (!north) ids.reverse()
  const stops: MareyStop[] = []
  let t = dep
  ids.forEach((id, i) => {
    const pass = !p.calls.includes(id)
    if (i > 0) t += p.run(Math.abs(kmOf.get(id)! - kmOf.get(ids[i - 1])!))
    const last = i === ids.length - 1
    const extra = hold?.at === id ? hold.min : 0
    const dwell = pass || last || i === 0 ? 0 : p.dwell(id) + extra
    const s: MareyStop = { station: id }
    if (i > 0) s.arr = +t.toFixed(2)
    if (!last) s.dep = +(i === 0 ? t : t + dwell).toFixed(2)
    if (pass) s.pass = true
    if (hold?.at === id) s.note = hold.note
    stops.push(s)
    t += dwell
  })
  const prefix = service === 'ic' ? 'IC ' : service === 'fr' ? 'T ' : `${service.toUpperCase()} `
  return { id: `${service}-${north ? 'n' : 's'}-${n}`, label: `${prefix}${n}`, service, stops }
}

const at = (h: number, m: number) => h * 60 + m

export const lineTrips: MareyTrip[] = (() => {
  const out: MareyTrip[] = []
  // northbound
  for (let k = 0; k < 11; k++) {
    const d = at(6, 42) + k * 10
    out.push(trip('k', 8401 + k * 2, d, true, d === at(7, 32) ? { at: 'ml', min: 5, note: 'Signal fault, held 5 min' } : undefined))
  }
  for (let k = 0; k < 6; k++) out.push(trip('z', 8701 + k * 2, at(6, 48) + k * 20, true))
  for (let k = 0; k < 3; k++) out.push(trip('ic', 21 + k * 2, at(7, 15) + k * 30, true))
  out.push(trip('fr', 3121, at(7, 3), true))
  // southbound
  for (let k = 0; k < 11; k++) {
    const d = at(6, 38) + k * 10
    out.push(trip('k', 8400 + k * 2, d, false, d === at(7, 18) ? { at: 'krs', min: 3, note: 'Door fault, 3 min extra dwell' } : undefined))
  }
  for (let k = 0; k < 6; k++) out.push(trip('z', 8700 + k * 2, at(6, 52) + k * 20, false))
  for (let k = 0; k < 3; k++) out.push(trip('ic', 20 + k * 2, at(7, 2) + k * 30, false))
  return out
})()

export const lineWindow = { from: at(7, 0), to: at(8, 30), now: at(7, 46) }

/* ------------------------------------------------------------------ */
/*  Cycle time: Nordlys Pay payments team, Sep 21 – Dec 11 2026         */
/* ------------------------------------------------------------------ */

export const workTypes: CycleType[] = [
  { id: 'story', label: 'Story', color: 'var(--accent)' },
  { id: 'bug', label: 'Bug', color: 'var(--red)' },
  { id: 'chore', label: 'Chore', color: 'var(--teal)' },
  { id: 'spike', label: 'Spike', color: 'var(--amber)' },
]

export const workStates: CycleState[] = [
  { id: 'analysis', label: 'Analysis' },
  { id: 'build', label: 'In progress' },
  { id: 'review', label: 'Code review' },
  { id: 'test', label: 'Testing' },
]

export const workToday = '2026-12-11'

const TITLES: Record<string, string[]> = {
  story: [
    'Instant payouts to Vipps wallets',
    'Split invoice into instalments',
    'Merchant can refund part of an order',
    'Show settlement date on the payout list',
    'SEPA Instant for Finnish merchants',
    'Apple Pay on the hosted checkout',
    'Card-on-file for returning shoppers',
    'Export payouts to Fortnox',
    'Dispute evidence upload',
    'Retry failed direct debits on payday',
    'Currency shown in the shopper’s locale',
    'Monthly statement as PDF',
  ],
  bug: [
    'Refund webhook sent twice',
    'Rounding error on NOK to SEK conversion',
    '3-D Secure loop on Safari 19',
    'Payout CSV drops the last row',
    'Timeout on large batch captures',
    'Wrong VAT on Åland orders',
    'Duplicate receipt e-mails',
    'Dashboard shows yesterday’s balance',
  ],
  chore: ['Upgrade Postgres to 18', 'Rotate acquirer API keys', 'Remove legacy BankID v5 client', 'Bump Node to 26 LTS', 'Move cron jobs to the queue', 'Tidy feature flags'],
  spike: ['Evaluate Open Banking PIS for Denmark', 'Can we settle in EUR same day?', 'Fraud scoring vendor shortlist', 'Account-to-account payments in Sweden'],
}

const ISO = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10)
const DAYNUM = (iso: string) => Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000)

export const workItems: CycleItem[] = (() => {
  const rnd = seeded(2611)
  const gauss = () => {
    const u = Math.max(1e-9, rnd())
    const v = rnd()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }
  const PROFILE: Record<string, { med: number; sd: number; share: number }> = {
    story: { med: 6, sd: 0.62, share: 0.5 },
    bug: { med: 2.6, sd: 0.75, share: 0.27 },
    chore: { med: 2.2, sd: 0.55, share: 0.15 },
    spike: { med: 4.5, sd: 0.45, share: 0.08 },
  }
  const pickType = () => {
    const r = rnd()
    let acc = 0
    for (const [id, p] of Object.entries(PROFILE)) {
      acc += p.share
      if (r < acc) return id
    }
    return 'story'
  }
  const first = DAYNUM('2026-09-21')
  const last = DAYNUM(workToday)
  const out: CycleItem[] = []
  const used: Record<string, number> = {}
  let n = 1388
  for (let day = first; day <= last; day++) {
    const wd = new Date(day * 86400000).getUTCDay()
    if (wd === 0 || wd === 6) continue
    // a quiet fortnight in late October (team offsite, then a release freeze)
    const quiet = day >= DAYNUM('2026-10-26') && day <= DAYNUM('2026-11-04')
    const count = Math.floor(rnd() * (quiet ? 2.4 : 5.6))
    for (let c = 0; c < count; c++) {
      const type = pickType()
      const p = PROFILE[type]
      let ct = Math.max(1, Math.round(p.med * Math.exp(p.sd * gauss())))
      if (type === 'story' && rnd() < 0.05) ct += 14 + Math.round(rnd() * 12) // the odd one blocked on a partner
      const titles = TITLES[type]
      const title = titles[(used[type] = (used[type] ?? -1) + 1) % titles.length]
      out.push({ id: `PAY-${n++}`, title, type, start: ISO(day - ct + 1), end: ISO(day) })
    }
  }
  // in progress today: [type, state, age in days, title]
  const WIP: [string, string, number, string][] = [
    ['story', 'analysis', 2, 'Recurring payments for subscriptions'],
    ['spike', 'analysis', 9, 'Wero wallet: what would it take?'],
    ['story', 'analysis', 1, 'Pay-by-link from the merchant app'],
    ['story', 'build', 3, 'Partial captures on hotel bookings'],
    ['story', 'build', 6, 'Payout schedule per merchant'],
    ['bug', 'build', 1, 'Chargeback amount shown in öre'],
    ['story', 'build', 12, 'MobilePay migration banner'],
    ['chore', 'build', 4, 'Split the ledger service'],
    ['story', 'build', 8, 'Surcharge rules for business cards'],
    ['bug', 'build', 2, 'iDEAL redirect loses the basket'],
    ['story', 'build', 27, 'Klarna-style invoice for B2B'],
    ['story', 'review', 5, 'Saved cards in the merchant portal'],
    ['bug', 'review', 3, 'Webhook signature uses old key'],
    ['story', 'review', 11, 'Bulk refunds from CSV'],
    ['chore', 'review', 2, 'Drop support for TLS 1.2 clients'],
    ['story', 'review', 6, 'Daily reconciliation e-mail'],
    ['story', 'test', 7, 'Tap to Pay on Android terminals'],
    ['bug', 'test', 4, 'Settlement report misses Sundays'],
    ['story', 'test', 15, 'Strong customer authentication exemptions'],
    ['spike', 'test', 6, 'Load test at 3× Black Friday'],
  ]
  for (const [type, state, age, title] of WIP) out.push({ id: `PAY-${n++}`, title, type, state, start: ISO(last - age + 1) })
  return out
})()

/* ------------------------------------------------------------------ */
/*  Token heatmap: an assistant answering about Bergen's rain          */
/* ------------------------------------------------------------------ */

export const tokenPrompt = 'How many days a year does it rain in Bergen, and why so often?'

/* [token, probability, alternatives "text:p|text:p"] */
const RAW: [string, number, string][] = [
  ['Bergen', 0.96, 'In:0.02|On:0.01'],
  [' gets', 0.41, ' has:0.38| sees:0.09| receives:0.07'],
  [' rain', 0.88, ' precipitation:0.08| some:0.01'],
  [' on', 0.92, ' about:0.04| around:0.02'],
  [' roughly', 0.34, ' about:0.31| around:0.22| approximately:0.08'],
  [' 231', 0.18, ' 240:0.27| 200:0.14| 250:0.11| 230:0.08'],
  [' days', 0.97, ' of:0.01'],
  [' a', 0.71, ' per:0.24| each:0.03'],
  [' year', 0.98, ' annually:0.01'],
  [',', 0.62, '.:0.31| —:0.04'],
  [' making', 0.44, ' which:0.29| one:0.12| so:0.06'],
  [' it', 0.96, ' Bergen:0.03'],
  [' one', 0.58, ' the:0.36| among:0.03'],
  [' of', 0.98, ''],
  [' the', 0.99, ''],
  [' wettest', 0.63, ' rain:0.21| most:0.09| rainiest:0.04'],
  [' cities', 0.86, ' places:0.07| towns:0.04'],
  [' in', 0.91, ' on:0.05'],
  [' Europe', 0.55, ' Norway:0.33| the:0.07| Scandinavia:0.03'],
  ['.', 0.94, ',:0.04'],
  ['\n\n', 0.74, ' The:0.18| It:0.05'],
  ['The', 0.62, 'Three:0.14|Most:0.09|Its:0.06'],
  [' city', 0.53, ' reason:0.27| main:0.12'],
  [' sits', 0.49, ' lies:0.24| is:0.19'],
  [' between', 0.44, ' on:0.31| where:0.12'],
  [' seven', 0.61, ' the:0.18| several:0.09'],
  [' mountains', 0.88, ' hills:0.09'],
  [' on', 0.38, ' and:0.41|,:0.13'],
  [' the', 0.97, ''],
  [' west', 0.84, ' western:0.09| Norwegian:0.04'],
  [' coast', 0.95, ''],
  [',', 0.88, '.:0.09'],
  [' so', 0.29, ' where:0.37| and:0.24'],
  [' moist', 0.46, ' warm:0.19| humid:0.17| wet:0.1'],
  [' air', 0.97, ''],
  [' from', 0.9, ' off:0.06'],
  [' the', 0.93, ''],
  [' North', 0.81, ' Atlantic:0.16'],
  [' Sea', 0.74, ' Atlantic:0.21'],
  [' is', 0.79, ' gets:0.07| has:0.06'],
  [' forced', 0.57, ' pushed:0.31| lifted:0.07'],
  [' up', 0.82, ' upward:0.11| to:0.04'],
  [' the', 0.62, ' and:0.29'],
  [' slopes', 0.64, ' mountains:0.21| hills:0.06'],
  [' and', 0.91, ','],
  [' cools', 0.55, ' condenses:0.27| drops:0.11'],
  [' into', 0.72, ',:0.12| to:0.08'],
  [' rain', 0.76, ' clouds:0.18'],
  ['.', 0.95, ''],
  [' Annual', 0.21, ' The:0.33| Yearly:0.09| Total:0.08| Average:0.07'],
  [' rainfall', 0.69, ' precipitation:0.27'],
  [' averages', 0.38, ' is:0.29| reaches:0.08| tops:0.07'],
  [' around', 0.51, ' about:0.3| over:0.1'],
  [' 2', 0.63, ' 1:0.2| 3:0.05'],
  [',', 0.71, '.:0.21'],
  ['250', 0.27, '500:0.18|000:0.15|200:0.12|300:0.09'],
  [' mm', 0.89, ' millimetres:0.07'],
  ['.', 0.91, ' a:0.05'],
  ['\n\n', 0.58, ' That:0.21| So:0.09'],
  ['Locals', 0.17, 'The:0.29|In:0.18|Bring:0.11|Residents:0.08'],
  [' joke', 0.47, ' say:0.38| claim:0.06'],
  [' that', 0.83, ' the:0.09'],
  [' the', 0.36, ' you:0.33| Bergen:0.14| it:0.08'],
  [' city', 0.41, ' only:0.18| weather:0.16| seasons:0.11'],
  [' has', 0.88, ' knows:0.04'],
  [' two', 0.52, ' four:0.21| only:0.14| three:0.06'],
  [' seasons', 0.93, ''],
  [':', 0.66, ',:0.18| —:0.11'],
  [' rain', 0.71, ' wet:0.12| summer:0.08'],
  [' and', 0.94, ''],
  [' more', 0.23, ' winter:0.31| snow:0.19| September:0.07'],
  [' rain', 0.97, ''],
  ['.', 0.96, ''],
]

export const answerTokens: TokenDatum[] = RAW.map(([text, p, alts]) => ({
  text,
  logprob: Math.log(p),
  top: [
    { text, logprob: Math.log(p) },
    ...alts
      .split('|')
      .filter((a) => a.includes(':'))
      .map((a) => {
        const k = a.lastIndexOf(':')
        return { text: a.slice(0, k), logprob: Math.log(+a.slice(k + 1)) }
      }),
  ].sort((a, b) => b.logprob - a.logprob),
}))

/** Index of the first token whose trimmed text is `s` (after `from`). */
const find = (s: string, from = 0) => answerTokens.findIndex((t, i) => i >= from && t.text.trim() === s)

/** Synthetic attention (averaged over heads): an attention sink on the first token, a recency
    tail, and hand-placed links where a token leans on an earlier one for its meaning. */
export const answerAttention: number[][] = (() => {
  const n = answerTokens.length
  const rnd = seeded(77)
  const links: [number, number, number][] = []
  const link = (a: number, b: number, w: number) => a > b && b >= 0 && links.push([a, b, w])
  const n231 = find('231')
  link(n231, find('rain'), 1.4)
  link(n231, find('days'), 0.6)
  link(n231, 0, 1.1)
  link(n231, find('roughly'), 0.9)
  link(find('it'), 0, 2.2)
  link(find('wettest'), find('rain'), 1.3)
  link(find('Europe'), 0, 1.2)
  link(find('city'), 0, 2.0)
  link(find('mountains'), find('seven'), 1.6)
  link(find('coast'), find('west'), 1.4)
  const moist = find('moist')
  const rain2 = find('rain', 40)
  link(rain2, moist, 1.2)
  link(rain2, find('air'), 1.0)
  link(rain2, find('cools'), 1.1)
  link(rain2, find('rain'), 0.7)
  const n250 = find('250')
  link(n250, find('rainfall'), 1.5)
  link(n250, find('averages'), 1.0)
  link(n250, find('2', 50), 1.6)
  link(n250, 0, 0.9)
  link(n250, find('231'), 0.8)
  link(find('mm'), find('rainfall'), 1.4)
  link(find('mm'), find('250'), 1.0)
  return Array.from({ length: n }, (_, i) => {
    const row = Array.from({ length: n }, (_, j) => (j > i ? 0 : (j === 0 ? 0.55 : 0) + 0.5 * Math.exp(-(i - j) / 1.6) + 0.04 * rnd()))
    for (const [a, b, w] of links) if (a === i) row[b] += w
    const sum = row.reduce((s, v) => s + v, 0)
    return row.map((v) => +(v / sum).toFixed(4))
  })
})()

export const answerFocus = find('250')
