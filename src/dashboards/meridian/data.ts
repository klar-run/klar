/* Meridian Freight — fictional control-tower data. All numbers reconcile:
 * 1,284 shipments in transit, 17 open exceptions (4 critical · 7 high · 6 medium). */

export type Status = 'ontime' | 'risk' | 'late'

export const statusColor: Record<Status, string> = {
  ontime: 'var(--teal)',
  risk: 'var(--amber)',
  late: 'var(--red)',
}
export const statusLabel: Record<Status, string> = {
  ontime: 'On schedule',
  risk: 'At risk',
  late: 'Delayed',
}

export interface Port {
  id: string
  name: string
  code: string
  lon: number
  lat: number
  /** label placement relative to the pin */
  dx: number
  dy: number
  anchor: 'start' | 'end' | 'middle'
  status: Status
  vessels: number
}

export const ports: Port[] = [
  { id: 'sha', name: 'Shanghai', code: 'CNSHA', lon: 121.5, lat: 31.2, dx: -10, dy: 14, anchor: 'end', status: 'ontime', vessels: 64 },
  { id: 'pus', name: 'Busan', code: 'KRPUS', lon: 129, lat: 35.1, dx: 9, dy: -8, anchor: 'start', status: 'risk', vessels: 22 },
  { id: 'sin', name: 'Singapore', code: 'SGSIN', lon: 103.8, lat: 1.3, dx: 10, dy: 4, anchor: 'start', status: 'ontime', vessels: 51 },
  { id: 'jea', name: 'Jebel Ali', code: 'AEJEA', lon: 55, lat: 25, dx: 0, dy: 20, anchor: 'middle', status: 'ontime', vessels: 18 },
  { id: 'rtm', name: 'Rotterdam', code: 'NLRTM', lon: 4.3, lat: 51.9, dx: -10, dy: 4, anchor: 'end', status: 'late', vessels: 37 },
  { id: 'ham', name: 'Hamburg', code: 'DEHAM', lon: 10, lat: 53.5, dx: 8, dy: -8, anchor: 'start', status: 'ontime', vessels: 19 },
  { id: 'lax', name: 'Los Angeles / Long Beach', code: 'USLGB', lon: -118.2, lat: 33.8, dx: 10, dy: 16, anchor: 'start', status: 'late', vessels: 41 },
  { id: 'nyc', name: 'New York', code: 'USNYC', lon: -74, lat: 40.7, dx: 10, dy: 4, anchor: 'start', status: 'ontime', vessels: 16 },
  { id: 'ssz', name: 'Santos', code: 'BRSSZ', lon: -46.3, lat: -23.9, dx: 10, dy: 4, anchor: 'start', status: 'risk', vessels: 12 },
]

export interface Lane {
  id: string
  from: string
  to: string
  teu: number
  onTime: number
  transit: number
  status: Status
  /** bend of the arc, fraction of chord length (negative = bulge south) */
  bend?: number
  /** route crosses the Pacific seam: draw east from origin and wrap */
  wrap?: boolean
}

export const lanes: Lane[] = [
  { id: 'L1', from: 'sha', to: 'lax', teu: 21600, onTime: 88.2, transit: 16, status: 'risk', wrap: true, bend: 0.22 },
  { id: 'L2', from: 'sha', to: 'rtm', teu: 18400, onTime: 94.1, transit: 32, status: 'ontime', bend: 0.2 },
  { id: 'L3', from: 'sin', to: 'rtm', teu: 12100, onTime: 93.4, transit: 26, status: 'ontime', bend: -0.3 },
  { id: 'L4', from: 'pus', to: 'lax', teu: 9800, onTime: 78.6, transit: 13, status: 'late', wrap: true, bend: 0.3 },
  { id: 'L5', from: 'rtm', to: 'nyc', teu: 8600, onTime: 95.3, transit: 9, status: 'ontime', bend: 0.18 },
  { id: 'L6', from: 'sin', to: 'jea', teu: 7400, onTime: 96.0, transit: 11, status: 'ontime', bend: -0.24 },
  { id: 'L7', from: 'ssz', to: 'rtm', teu: 6300, onTime: 85.7, transit: 19, status: 'risk', bend: -0.16 },
  { id: 'L8', from: 'jea', to: 'ham', teu: 5200, onTime: 91.2, transit: 18, status: 'ontime', bend: 0.12 },
]

export const portById = Object.fromEntries(ports.map((p) => [p.id, p])) as Record<string, Port>
export const laneTeuTotal = lanes.reduce((a, l) => a + l.teu, 0)

/* ------------------------------------------------------------------ */
/*  Dwell timeline: 14-day window, day 0 = Thu 20 Nov 00:00 UTC        */
/* ------------------------------------------------------------------ */

export type Stage = 'origin' | 'ocean' | 'trans' | 'dest' | 'customs' | 'mile'

export const stages: { id: Stage; label: string; color: string }[] = [
  { id: 'origin', label: 'Origin port', color: 'color-mix(in oklab, var(--fg-3) 70%, var(--blue))' },
  { id: 'ocean', label: 'Ocean', color: 'var(--blue)' },
  { id: 'trans', label: 'Transshipment', color: 'var(--violet)' },
  { id: 'dest', label: 'Destination port', color: 'var(--sky)' },
  { id: 'customs', label: 'Customs', color: 'var(--amber)' },
  { id: 'mile', label: 'Last mile', color: 'var(--green)' },
]
export const stageById = Object.fromEntries(stages.map((s) => [s.id, s])) as Record<Stage, (typeof stages)[number]>

export const DAYS = 14
export const TODAY = 7.6 // Thu 27 Nov, 14:24 UTC
export const dayLabels = Array.from({ length: DAYS }, (_, i) => {
  const d = 20 + i
  const date = d > 30 ? d - 30 : d
  const month = d > 30 ? 'Dec' : 'Nov'
  const dow = ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'][i % 7]
  return { date, month, dow, weekend: dow === 'Sat' || dow === 'Sun' }
})

export interface Seg {
  stage: Stage
  start: number
  end: number
  /** portion of the segment that is a delay (hatched red) */
  delayFrom?: number
}
export interface Shipment {
  id: string
  from: string
  to: string
  mode: 'ocean' | 'road'
  carrier: string
  segs: Seg[]
  eta: number
  /** revised ETA if slipped */
  revised?: number
  flag?: string
}

export const shipments: Shipment[] = [
  {
    id: 'MRD-40218', from: 'Shanghai', to: 'Rotterdam', mode: 'ocean', carrier: 'Halvard Line', flag: 'Customs hold',
    segs: [
      { stage: 'ocean', start: -2, end: 3.4 },
      { stage: 'dest', start: 3.4, end: 5.1 },
      { stage: 'customs', start: 5.1, end: 9.6, delayFrom: 6.2 },
      { stage: 'mile', start: 9.6, end: 10.8 },
    ],
    eta: 7.4, revised: 10.8,
  },
  {
    id: 'MRD-40231', from: 'Busan', to: 'Long Beach', mode: 'ocean', carrier: 'Kestrel Ocean', flag: 'Port congestion',
    segs: [
      { stage: 'ocean', start: -2, end: 5.8 },
      { stage: 'dest', start: 5.8, end: 10.2, delayFrom: 7.3 },
      { stage: 'customs', start: 10.2, end: 11.1 },
      { stage: 'mile', start: 11.1, end: 12.4 },
    ],
    eta: 9.6, revised: 12.4,
  },
  {
    id: 'MRD-40244', from: 'Singapore', to: 'Hamburg', mode: 'ocean', carrier: 'Nordwave',
    segs: [
      { stage: 'ocean', start: -2, end: 1.6 },
      { stage: 'trans', start: 1.6, end: 3.9 },
      { stage: 'ocean', start: 3.9, end: 16 },
    ],
    eta: 21,
  },
  {
    id: 'MRD-40257', from: 'Santos', to: 'Rotterdam', mode: 'ocean', carrier: 'Austral Reefer', flag: 'Reefer temp',
    segs: [
      { stage: 'origin', start: -2, end: 0.8 },
      { stage: 'ocean', start: 0.8, end: 13.5 },
    ],
    eta: 15.2,
  },
  {
    id: 'MRD-40263', from: 'Rotterdam', to: 'Milan', mode: 'road', carrier: 'Brenner Haulage',
    segs: [
      { stage: 'origin', start: 4.2, end: 5.3 },
      { stage: 'mile', start: 5.3, end: 8.4 },
    ],
    eta: 8.6,
  },
  {
    id: 'MRD-40276', from: 'Shanghai', to: 'Los Angeles', mode: 'ocean', carrier: 'Kestrel Ocean',
    segs: [
      { stage: 'origin', start: 0.4, end: 2.6 },
      { stage: 'ocean', start: 2.6, end: 16 },
    ],
    eta: 18.5,
  },
  {
    id: 'MRD-40282', from: 'Jebel Ali', to: 'Singapore', mode: 'ocean', carrier: 'Halvard Line',
    segs: [
      { stage: 'ocean', start: -2, end: 2.2 },
      { stage: 'dest', start: 2.2, end: 3.4 },
      { stage: 'customs', start: 3.4, end: 4.1 },
      { stage: 'mile', start: 4.1, end: 5 },
    ],
    eta: 5.2,
  },
  {
    id: 'MRD-40291', from: 'Singapore', to: 'Rotterdam', mode: 'ocean', carrier: 'Cobalt Maritime', flag: 'Missed cut-off',
    segs: [
      { stage: 'origin', start: 3.1, end: 9.2, delayFrom: 6.4 },
      { stage: 'ocean', start: 9.2, end: 16 },
    ],
    eta: 30, revised: 32.8,
  },
]

/* ------------------------------------------------------------------ */
/*  Carriers                                                          */
/* ------------------------------------------------------------------ */

export const carriers = [
  { name: 'Halvard Line', code: 'HVL', onTime: 0.94, trend: [88, 90, 89, 91, 92, 91, 93, 92, 94, 93, 95, 94], cost: 1842, costDelta: -3.1, claims: 2, teu: 31200, color: 'var(--blue)' },
  { name: 'Kestrel Ocean', code: 'KST', onTime: 0.86, trend: [91, 90, 92, 90, 89, 88, 89, 87, 85, 86, 84, 86], cost: 1715, costDelta: 1.8, claims: 6, teu: 27400, color: 'var(--amber)' },
  { name: 'Nordwave', code: 'NWV', onTime: 0.92, trend: [86, 87, 88, 88, 90, 89, 90, 91, 91, 92, 91, 92], cost: 1960, costDelta: -0.6, claims: 1, teu: 14800, color: 'var(--teal)' },
  { name: 'Cobalt Maritime', code: 'CBM', onTime: 0.81, trend: [87, 86, 84, 85, 83, 82, 84, 81, 80, 82, 79, 81], cost: 1588, costDelta: 4.2, claims: 9, teu: 9600, color: 'var(--red)' },
  { name: 'Austral Reefer', code: 'AUR', onTime: 0.9, trend: [84, 85, 87, 86, 88, 88, 87, 89, 90, 89, 91, 90], cost: 2410, costDelta: -1.4, claims: 3, teu: 6400, color: 'var(--violet)' },
]

/* ------------------------------------------------------------------ */
/*  Container status (2,460 boxes under management)                   */
/* ------------------------------------------------------------------ */

export const containerTotal = 2460
export const containerMix = [
  { id: 'transit', label: 'In transit', n: 1132, color: 'var(--blue)' },
  { id: 'port', label: 'At port', n: 541, color: 'var(--sky)' },
  { id: 'customs', label: 'Customs', n: 221, color: 'var(--amber)' },
  { id: 'delivered', label: 'Delivered (7d)', n: 468, color: 'var(--teal)' },
  { id: 'exception', label: 'Exception', n: 98, color: 'var(--red)' },
]

/* Dwell time distribution per port: count of boxes by days at port (0–10+). */
export const dwell = [
  { port: 'Rotterdam', code: 'NLRTM', bins: [18, 64, 96, 88, 61, 42, 30, 22, 17, 11, 19], median: 3.4, p90: 7.8, status: 'late' as Status },
  { port: 'Long Beach', code: 'USLGB', bins: [9, 31, 58, 74, 79, 66, 51, 38, 26, 18, 24], median: 4.1, p90: 8.6, status: 'late' as Status },
  { port: 'Hamburg', code: 'DEHAM', bins: [26, 72, 81, 54, 31, 18, 10, 6, 4, 2, 3], median: 2.2, p90: 4.9, status: 'ontime' as Status },
  { port: 'Singapore', code: 'SGSIN', bins: [41, 96, 84, 46, 22, 11, 6, 3, 2, 1, 1], median: 1.7, p90: 3.8, status: 'ontime' as Status },
  { port: 'Santos', code: 'BRSSZ', bins: [8, 22, 39, 47, 44, 35, 24, 15, 9, 6, 7], median: 3.6, p90: 7.1, status: 'risk' as Status },
  { port: 'Jebel Ali', code: 'AEJEA', bins: [30, 68, 61, 37, 19, 9, 5, 3, 1, 1, 0], median: 1.9, p90: 4.2, status: 'ontime' as Status },
]

/* ------------------------------------------------------------------ */
/*  Exceptions feed (17 open; the first 8 shown)                      */
/* ------------------------------------------------------------------ */

export type Severity = 'critical' | 'high' | 'medium'
export const severityTone: Record<Severity, 'red' | 'orange' | 'amber'> = { critical: 'red', high: 'orange', medium: 'amber' }

export const exceptions = [
  { sev: 'critical' as Severity, kind: 'customs', title: 'Customs hold at Rotterdam', detail: 'HS 8471 docs mismatch · 2 × 40HC held by NL customs', id: 'MRD-40218', time: '12m', who: 'Lotte Brandt', actions: ['Upload docs', 'Open'] },
  { sev: 'critical' as Severity, kind: 'reefer', title: 'Reefer temp alert', detail: 'Set −1.0 °C · reading +3.8 °C for 46 min', id: 'MRD-40257', time: '28m', who: 'Tomás Ferreira', actions: ['Call vessel', 'Open'] },
  { sev: 'high' as Severity, kind: 'port', title: 'Port congestion Long Beach', detail: '31 vessels at anchor · berth window +2.8 d', id: 'MRD-40231', time: '1h', who: 'Dana Whitlock', actions: ['Re-route', 'Open'] },
  { sev: 'high' as Severity, kind: 'cutoff', title: 'Missed cut-off', detail: 'Gate-in 3h late at Singapore · rolled to next sailing', id: 'MRD-40291', time: '2h', who: 'Wei Ling Tan', actions: ['Rebook', 'Open'] },
  { sev: 'critical' as Severity, kind: 'docs', title: 'Bill of lading missing', detail: 'Consignee cannot release cargo at Hamburg', id: 'MRD-40302', time: '3h', who: 'Lotte Brandt', actions: ['Request B/L', 'Open'] },
  { sev: 'high' as Severity, kind: 'road', title: 'Driver hours exceeded', detail: 'Brenner pass · handover needed at Innsbruck', id: 'MRD-40263', time: '4h', who: 'Marco Bellini', actions: ['Assign driver', 'Open'] },
  { sev: 'medium' as Severity, kind: 'eta', title: 'ETA slip > 24h', detail: 'Cobalt Maritime CBM-118 skipped Colombo call', id: 'MRD-40311', time: '5h', who: 'Wei Ling Tan', actions: ['Notify customer', 'Open'] },
  { sev: 'medium' as Severity, kind: 'weather', title: 'Weather routing', detail: 'Bay of Biscay storm · +14h on 3 sailings', id: 'MRD-40320', time: '6h', who: 'Dana Whitlock', actions: ['Review', 'Open'] },
]
export const exceptionCounts = { critical: 4, high: 7, medium: 6 }
