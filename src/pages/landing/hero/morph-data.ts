/*
 * "Ask, and it draws": one set of 144 marks that becomes each of Klar's charts in
 * turn. Every state is a full layout of the same 144 marks on a 720 × 500 field,
 * built from one coherent, deterministic dataset (a fictional Nordic retailer's
 * year), plus what its dressing and readout need.
 */
import { dashboards } from '@/dashboards/registry'

export const N = 144
export const W = 720
export const H = 500
const L = 64
const R = 700
const T = 70
const B = 430

/** One mark: a rounded rect by its centre. */
export interface Mark {
  x: number
  y: number
  w: number
  h: number
  r: number
  c: string
  o: number
}

export interface Readout {
  label: string
  value: string
}

export interface Tick {
  x: number
  y: number
  text: string
  anchor?: 'start' | 'middle' | 'end'
}

export interface Dressing {
  /** Hairlines: [x1, y1, x2, y2]. */
  lines: [number, number, number, number][]
  ticks: Tick[]
  /** Soft filled shapes under the marks (areas, rings). */
  areas: { d: string; c: string }[]
  /** Big centre text, for the donut. */
  centre?: { value: string; label: string; x: number; y: number }
}

export interface MorphState {
  id: string
  name: string
  collection: string
  prompt: string
  tool: string
  marks: Mark[]
  dressing: Dressing
  readout: (i: number) => Readout | null
  /** Which marks the pointer can read. */
  readable: (i: number) => boolean
}

/* ------------------------------------------------------------------ */
/*  Data                                                              */
/* ------------------------------------------------------------------ */

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const SERIES = [
  { name: 'Nordics', c: '#7c5cff' },
  { name: 'DACH', c: '#3f78ff' },
  { name: 'Baltics', c: '#17c3d8' },
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Weekly net revenue, $k, 48 weeks per region: three smooth trends with a little weather. */
const weekly: number[][] = (() => {
  const shapes: [number, number, number][] = [
    [182, 300, 0.9],
    [214, 268, 0.6],
    [96, 168, 1.2],
  ]
  return shapes.map(([a, b, wob], s) => {
    const r = rng(11 + s * 7)
    let m = 0
    return Array.from({ length: 48 }, (_, i) => {
      m = m * 0.7 + (r() - 0.5) * 9 * wob
      const t = i / 47
      const season = Math.sin(t * Math.PI * 2 - 0.6) * 9 * wob
      return Math.round(a + (b - a) * (t * t * 0.4 + t * 0.6) + season + m)
    })
  })
})()

const monthly = weekly.map((w) => MONTHS.map((_, m) => Math.round((w[m * 4] + w[m * 4 + 1] + w[m * 4 + 2] + w[m * 4 + 3]) / 4)))
const totals = weekly.map((w) => w.reduce((a, b) => a + b, 0))
const grand = totals.reduce((a, b) => a + b, 0)

const money = (k: number) => (k >= 1000 ? `$${(k / 1000).toFixed(1)}M` : `$${Math.round(k)}K`)

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

const dot = (x: number, y: number, s: number, c: string, o = 1): Mark => ({ x, y, w: s, h: s, r: s / 2, c, o })
const sx = (t: number) => L + t * (R - L)
const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [p(a), p(b)]
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
const ramp = (t: number) => (t < 0.5 ? mix('#ebe7fb', '#9b82ff', t * 2) : mix('#9b82ff', '#2f6bff', (t - 0.5) * 2))
const grid = (ys: number[]): [number, number, number, number][] => ys.map((y) => [L, y, R, y])

/* ------------------------------------------------------------------ */
/*  States                                                            */
/* ------------------------------------------------------------------ */

/** The Klar mark itself: twelve tiles of twelve marks, each tile in its product's accent. */
function logo(): MorphState {
  const tile = 58
  const gap = 10
  const x0 = W / 2 - (4 * tile + 3 * gap) / 2
  const y0 = 250 - (3 * tile + 2 * gap) / 2
  const cw = tile / 3
  const ch = tile / 4
  const marks = Array.from({ length: N }, (_, i) => {
    const t = Math.floor(i / 12)
    const k = i % 12
    const tx = x0 + (t % 4) * (tile + gap)
    const ty = y0 + Math.floor(t / 4) * (tile + gap)
    return { x: tx + (k % 3) * cw + cw / 2, y: ty + Math.floor(k / 3) * ch + ch / 2, w: cw - 1.2, h: ch - 1.2, r: 2.4, c: dashboards[t]?.accent ?? '#3f78ff', o: 1 }
  })
  return {
    id: 'logo',
    name: 'Klar',
    collection: 'Every chart from one set of points',
    prompt: '',
    tool: '',
    marks,
    dressing: { lines: [], ticks: [], areas: [] },
    readout: () => null,
    readable: () => false,
  }
}

const Y_MAX = 320
const yv = (v: number) => B - (v / Y_MAX) * (B - T)

function line(): MorphState {
  const marks: Mark[] = []
  const areas: Dressing['areas'] = []
  SERIES.forEach((s, si) => {
    const pts = weekly[si].map((v, i) => [sx(i / 47), yv(v)] as const)
    pts.forEach(([x, y]) => marks.push(dot(x, y, 6, s.c)))
    const path = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`
    areas.push({ d: `${path}L${R} ${B}L${L} ${B}Z`, c: s.c })
    areas.push({ d: path, c: `line:${s.c}` })
  })
  return {
    id: 'basic-line',
    name: 'Line chart',
    collection: 'Essentials',
    prompt: 'plot weekly revenue by region',
    tool: 'install_chart basic-line',
    marks,
    dressing: {
      lines: grid([yv(0), yv(150), yv(300)]),
      ticks: [
        { x: L - 10, y: yv(300) + 4, text: '$300K', anchor: 'end' },
        { x: L - 10, y: yv(150) + 4, text: '$150K', anchor: 'end' },
        { x: L - 10, y: yv(0) + 4, text: '$0', anchor: 'end' },
        { x: sx(0), y: B + 24, text: 'Jan', anchor: 'start' },
        { x: sx(0.5), y: B + 24, text: 'Jul', anchor: 'middle' },
        { x: sx(1), y: B + 24, text: 'Dec', anchor: 'end' },
      ],
      areas,
    },
    readout: (i) => {
      const s = Math.floor(i / 48)
      const w = i % 48
      return { label: `${SERIES[s].name} · week ${w + 1}`, value: money(weekly[s][w]) }
    },
    readable: () => true,
  }
}

function bars(): MorphState {
  const slot = (R - L) / 12
  const bw = (slot * 0.74) / 3
  const marks = Array.from({ length: N }, (_, i) => {
    const s = Math.floor(i / 48)
    const j = i % 48
    const m = Math.floor(j / 4)
    const seg = j % 4
    const top = yv(monthly[s][m])
    const segH = (B - top) / 4
    const x = L + m * slot + slot * 0.13 + bw * s + bw / 2
    return { x, y: B - segH * seg - segH / 2, w: bw - 2.4, h: segH - 2, r: seg === 3 ? 3 : 1.5, c: SERIES[s].c, o: 1 }
  })
  return {
    id: 'basic-grouped-bar',
    name: 'Grouped bar',
    collection: 'Essentials',
    prompt: 'now compare the regions month by month',
    tool: 'install_chart basic-grouped-bar',
    marks,
    dressing: {
      lines: grid([yv(0), yv(150), yv(300)]),
      ticks: [
        { x: L - 10, y: yv(300) + 4, text: '$300K', anchor: 'end' },
        { x: L - 10, y: yv(0) + 4, text: '$0', anchor: 'end' },
        ...[0, 3, 6, 9].map((m) => ({ x: L + m * slot + slot / 2, y: B + 24, text: MONTHS[m], anchor: 'middle' as const })),
      ],
      areas: [],
    },
    readout: (i) => {
      const s = Math.floor(i / 48)
      const m = Math.floor((i % 48) / 4)
      return { label: `${SERIES[s].name} · ${MONTHS[m]}`, value: money(monthly[s][m]) }
    },
    readable: () => true,
  }
}

/** Basket size against minutes in session, one dot per sampled order. */
const orders = (() => {
  const r = rng(91)
  return Array.from({ length: N }, (_, i) => {
    const s = Math.floor(i / 48)
    const mins = 1 + Math.pow(r(), 0.8) * 13
    const base = 18 + mins * (9 + s * 1.6)
    const basket = Math.max(12, base + (r() - 0.5) * 46 + (r() - 0.5) * 20)
    return { s, mins, basket }
  })
})()

function scatter(): MorphState {
  const xs = (m: number) => L + ((m - 0) / 15) * (R - L)
  const ys = (b: number) => B - (b / 200) * (B - T)
  return {
    id: 'basic-scatter',
    name: 'Scatter plot',
    collection: 'Essentials',
    prompt: 'does basket size grow with session length?',
    tool: 'install_chart basic-scatter',
    marks: orders.map((o) => dot(xs(o.mins), ys(o.basket), 8, SERIES[o.s].c, 0.88)),
    dressing: {
      lines: [...grid([ys(0), ys(100), ys(200)]), [xs(0), ys(18), xs(15), ys(18 + 15 * 10.6)]],
      ticks: [
        { x: L - 10, y: ys(200) + 4, text: '$200', anchor: 'end' },
        { x: L - 10, y: ys(100) + 4, text: '$100', anchor: 'end' },
        { x: xs(0), y: B + 24, text: '0 min', anchor: 'start' },
        { x: xs(15), y: B + 24, text: '15 min', anchor: 'end' },
      ],
      areas: [],
    },
    readout: (i) => ({ label: `${SERIES[orders[i].s].name} · ${orders[i].mins.toFixed(1)} min`, value: `$${Math.round(orders[i].basket)}` }),
    readable: () => true,
  }
}

function donut(): MorphState {
  const cx = W / 2
  const cy = 252
  const rows = [122, 140, 158]
  const shares = totals.map((t) => t / grand)
  const bounds = shares.reduce<number[]>((a, s) => [...a, (a[a.length - 1] ?? 0) + s], [])
  const marks = Array.from({ length: N }, (_, i) => {
    const row = Math.floor(i / 48)
    const k = i % 48
    const f = (k + 0.5) / 48
    const s = bounds.findIndex((b) => f <= b + 1e-9)
    const a = -Math.PI / 2 + f * Math.PI * 2
    return dot(cx + Math.cos(a) * rows[row], cy + Math.sin(a) * rows[row], 11, SERIES[s].c)
  })
  let acc = 0
  const ticks: Tick[] = SERIES.map((s, i) => {
    const mid = acc + shares[i] / 2
    acc += shares[i]
    const a = -Math.PI / 2 + mid * Math.PI * 2
    const rr = 196
    return { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr + 4, text: `${s.name} ${Math.round(shares[i] * 100)}%`, anchor: Math.cos(a) > 0.2 ? 'start' : Math.cos(a) < -0.2 ? 'end' : 'middle' }
  })
  return {
    id: 'kit-donut',
    name: 'Donut',
    collection: 'Essentials',
    prompt: 'what share does each region bring in?',
    tool: 'install_chart kit-donut',
    marks,
    dressing: { lines: [], ticks, areas: [], centre: { value: money(grand), label: 'net revenue 2026', x: cx, y: cy } },
    readout: (i) => {
      const f = ((i % 48) + 0.5) / 48
      const s = bounds.findIndex((b) => f <= b + 1e-9)
      return { label: SERIES[s].name, value: `${money(totals[s])} · ${Math.round(shares[s] * 100)}%` }
    },
    readable: () => true,
  }
}

/** 48 sessions of a share price, with volume. */
const candles = (() => {
  const r = rng(5)
  let p = 142
  return Array.from({ length: 48 }, () => {
    const o = p
    const c = o + (r() - 0.44) * 6
    const h = Math.max(o, c) + r() * 3
    const l = Math.min(o, c) - r() * 3
    p = c
    return { o, c, h, l, v: 40 + r() * 60 + Math.abs(c - o) * 8 }
  })
})()

function candlestick(): MorphState {
  const lo = Math.min(...candles.map((k) => k.l)) - 2
  const hi = Math.max(...candles.map((k) => k.h)) + 2
  const py = (v: number) => 340 - ((v - lo) / (hi - lo)) * (340 - T)
  const slot = (R - L) / 48
  const vmax = Math.max(...candles.map((k) => k.v))
  const up = '#17c3d8'
  const down = '#8f6bff'
  const marks = Array.from({ length: N }, (_, i) => {
    const k = candles[i % 48]
    const x = L + (i % 48) * slot + slot / 2
    const c = k.c >= k.o ? up : down
    if (i < 48) return { x, y: (py(k.h) + py(k.l)) / 2, w: 1.6, h: Math.max(2, py(k.l) - py(k.h)), r: 0.8, c, o: 0.9 }
    if (i < 96) return { x, y: (py(k.o) + py(k.c)) / 2, w: slot * 0.62, h: Math.max(2, Math.abs(py(k.o) - py(k.c))), r: 1.5, c, o: 1 }
    const vh = (k.v / vmax) * 66
    return { x, y: B - vh / 2, w: slot * 0.62, h: vh, r: 1.5, c, o: 0.38 }
  })
  const mid = Math.round((lo + hi) / 2)
  return {
    id: 'fin-candlestick',
    name: 'Candlestick with volume',
    collection: 'Finance',
    prompt: 'chart ARCS daily prices with volume',
    tool: 'install_chart fin-candlestick',
    marks,
    dressing: {
      lines: [...grid([py(Math.ceil(lo + 4)), py(mid), py(Math.floor(hi - 4))]), [L, 352, R, 352]],
      ticks: [
        { x: R + 4, y: py(Math.floor(hi - 4)) + 4, text: String(Math.floor(hi - 4)), anchor: 'start' },
        { x: R + 4, y: py(mid) + 4, text: String(mid), anchor: 'start' },
        { x: L, y: B + 24, text: 'Oct 1', anchor: 'start' },
        { x: R, y: B + 24, text: 'Dec 5', anchor: 'end' },
        { x: L, y: 368, text: 'Volume', anchor: 'start' },
      ],
      areas: [],
    },
    readout: (i) => {
      const k = candles[i % 48]
      return { label: `ARCS · session ${(i % 48) + 1}`, value: `O ${k.o.toFixed(1)} C ${k.c.toFixed(1)}` }
    },
    readable: (i) => i >= 48 && i < 96,
  }
}

/** Orders per day over 21 weeks; the last three days are still to come. */
const days = (() => {
  const r = rng(23)
  return Array.from({ length: N }, (_, i) => {
    const wd = i % 7
    const wk = Math.floor(i / 7)
    const weekend = wd >= 5 ? 0.55 : 1
    return Math.round((120 + wk * 4 + Math.sin(wk / 2.6) * 26 + (r() - 0.5) * 60) * weekend)
  })
})()

function calendar(): MorphState {
  const cell = 27
  const x0 = W / 2 - (21 * cell) / 2 + 14
  const y0 = 150
  const vmax = Math.max(...days)
  const vmin = Math.min(...days)
  const marks = days.map((v, i) => ({
    x: x0 + Math.floor(i / 7) * cell + cell / 2,
    y: y0 + (i % 7) * cell + cell / 2,
    w: cell - 4,
    h: cell - 4,
    r: 5,
    c: ramp((v - vmin) / (vmax - vmin)),
    o: 1,
  }))
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return {
    id: 'bi-calendar',
    name: 'Calendar heatmap',
    collection: 'BI',
    prompt: 'orders per day since July, as a calendar',
    tool: 'install_chart bi-calendar',
    marks,
    dressing: {
      lines: [],
      ticks: [
        ...[0, 2, 4].map((d) => ({ x: x0 - 10, y: y0 + d * cell + cell / 2 + 4, text: DAYS[d], anchor: 'end' as const })),
        ...['Jul', 'Aug', 'Sep', 'Oct', 'Nov'].map((m, k) => ({ x: x0 + k * 4.3 * cell, y: y0 - 12, text: m, anchor: 'start' as const })),
        { x: x0, y: y0 + 7 * cell + 28, text: 'Fewer', anchor: 'start' },
        { x: x0 + 21 * cell, y: y0 + 7 * cell + 28, text: 'More orders', anchor: 'end' },
      ],
      areas: [{ d: `M${x0 + 70} ${y0 + 7 * cell + 20}h${21 * cell - 210}v8h-${21 * cell - 210}z`, c: 'ramp' }],
    },
    readout: (i) => ({ label: `${DAYS[i % 7]} · week ${Math.floor(i / 7) + 27}`, value: `${days[i]} orders` }),
    readable: () => true,
  }
}

/** Visits by month: the seasonal shape, as a rose of dot rays. */
function rose(): MorphState {
  const cx = W / 2
  const cy = 256
  const visits = MONTHS.map((_, m) => 0.55 + 0.45 * Math.cos(((m - 11.2) / 12) * Math.PI * 2) + (m === 6 ? 0.25 : 0))
  const sum = visits.reduce((a, b) => a + b, 0)
  // Largest remainder, so the rays hold exactly 144 marks.
  const raw = visits.map((v) => (v / sum) * N)
  const n = raw.map(Math.floor)
  raw.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]).slice(0, N - n.reduce((a, b) => a + b, 0)).forEach(([, i]) => n[i]++)
  const marks: Mark[] = []
  n.forEach((count, m) => {
    const a = -Math.PI / 2 + (m + 0.5) * ((Math.PI * 2) / 12)
    const c = mix('#7c5cff', '#17c3d8', Math.abs(m - 5.5) / 5.5)
    for (let k = 0; k < count; k++) {
      const row = Math.floor(k / 2)
      const side = k % 2 ? 1 : -1
      const rr = 40 + row * 15
      const spread = 5.5 + row * 0.5
      marks.push(dot(cx + Math.cos(a) * rr - Math.sin(a) * side * spread, cy + Math.sin(a) * rr + Math.cos(a) * side * spread, 9, c))
    }
  })
  const kVisits = visits.map((v) => Math.round(v * 2100))
  const owner: number[] = n.flatMap((count, m) => Array(count).fill(m))
  return {
    id: 'basic-polar-area',
    name: 'Polar area (rose)',
    collection: 'Essentials',
    prompt: 'show store visits by month as a rose',
    tool: 'install_chart basic-polar-area',
    marks,
    dressing: {
      lines: [],
      ticks: MONTHS.map((m, i) => {
        const a = -Math.PI / 2 + (i + 0.5) * ((Math.PI * 2) / 12)
        return { x: cx + Math.cos(a) * 222, y: cy + Math.sin(a) * 222 + 4, text: m, anchor: 'middle' as const }
      }),
      areas: [72, 132, 192].map((r) => ({ d: `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 -${r * 2} 0`, c: 'ring' })),
    },
    readout: (i) => ({ label: MONTHS[owner[i]], value: `${kVisits[owner[i]].toLocaleString('en-US')} visits` }),
    readable: () => true,
  }
}

export const LOGO = logo()
export const STATES: MorphState[] = [line(), bars(), scatter(), donut(), candlestick(), calendar(), rose()]
