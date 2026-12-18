/* Glyphs for the bi-f charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42
const f = (n: number) => +n.toFixed(2)

/* Five panels (the cycle), each a rising subseries (the years) around its mean. */
const MEANS = [27, 20, 12, 17, 26]
const panelX = (i: number) => 4 + i * 10.6
const SUB = [5, 2, -1, -3, -5]
/* An Archimedean spiral, three turns, from the centre out. */
const spiral = (() => {
  let d = ''
  const steps = 120
  for (let k = 0; k <= steps; k++) {
    const s = (k / steps) * 3
    const a = (s % 1) * Math.PI * 2
    const r = 4 + s * 5
    d += `${k ? 'L' : 'M'}${f(30 + Math.sin(a) * r)} ${f(20 - Math.cos(a) * r)}`
  }
  return d
})()
/* Warm segments in the lower half of each turn. */
const warm = (turn: number) => {
  let d = ''
  for (let k = 0; k <= 24; k++) {
    const s = turn + 0.3 + (k / 24) * 0.42
    const a = (s % 1) * Math.PI * 2
    const r = 4 + s * 5
    d += `${k ? 'L' : 'M'}${f(30 + Math.sin(a) * r)} ${f(20 - Math.cos(a) * r)}`
  }
  return d
}

export const biFGlyphs: Record<string, ReactNode> = {
  'bi-cycle-plot': (
    <>
      <g stroke="none">
        {MEANS.map((_, i) => (
          <rect key={i} x={panelX(i)} y={3} width={9.4} height={34} rx={1.4} fill="currentColor" fillOpacity={0.07} />
        ))}
      </g>
      <path d={MEANS.map((m, i) => `${i ? 'L' : 'M'}${f(panelX(i) + 4.7)} ${m}`).join('')} strokeWidth={0.9} strokeDasharray="1 1.8" opacity={mid} />
      {MEANS.map((m, i) => (
        <g key={i}>
          <path d={`M${f(panelX(i) + 0.8)} ${m}H${f(panelX(i) + 8.6)}`} stroke={A} strokeWidth={1.8} strokeLinecap="round" />
          <path d={SUB.map((d, k) => `${k ? 'L' : 'M'}${f(panelX(i) + 1.4 + k * 1.65)} ${m + d}`).join('')} strokeWidth={1.1} strokeLinejoin="round" opacity={0.85} />
          <circle cx={f(panelX(i) + 1.4 + 4 * 1.65)} cy={m - 5} r={1.3} fill={A} stroke="none" />
        </g>
      ))}
    </>
  ),
  'bi-spiral': (
    <>
      <path d="M30 1.5V13" opacity={lo} />
      <path d={spiral} strokeWidth={2.6} opacity={lo} strokeLinecap="round" />
      {[0, 1, 2].map((t) => (
        <path key={t} d={warm(t)} stroke={A} strokeWidth={2.6} strokeLinecap="round" opacity={0.55 + t * 0.2} />
      ))}
      <circle cx={30} cy={20} r={2.2} fill="currentColor" stroke="none" opacity={mid} />
    </>
  ),
  'bi-voronoi-treemap': (
    <>
      <circle cx={30} cy={20} r={17.5} opacity={mid} />
      <g strokeLinejoin="round">
        <path d="M18.2 7.2L29 13.5L27.5 24.5L13.2 27.5A17.5 17.5 0 0 1 18.2 7.2Z" fill={A} fillOpacity={0.85} stroke="none" />
        <path d="M29 13.5L18.2 7.2A17.5 17.5 0 0 1 41 6.4L36.5 15Z" fill={A} fillOpacity={0.4} stroke="none" />
        <path d="M36.5 15L41 6.4A17.5 17.5 0 0 1 47.4 21.8L39.5 24Z" fill="currentColor" fillOpacity={mid} stroke="none" />
        <path d="M27.5 24.5L29 13.5L36.5 15L39.5 24L33 30Z" fill="currentColor" fillOpacity={lo + 0.06} stroke="none" />
        <path d="M13.2 27.5L27.5 24.5L33 30L30 37.5A17.5 17.5 0 0 1 13.2 27.5Z" fill="currentColor" fillOpacity={lo} stroke="none" />
        <path d="M33 30L39.5 24L47.4 21.8A17.5 17.5 0 0 1 30 37.5Z" fill={A} fillOpacity={0.6} stroke="none" />
        <path d="M18.2 7.2L29 13.5L36.5 15L41 6.4M29 13.5L27.5 24.5L13.2 27.5M27.5 24.5L33 30L30 37.5M33 30L39.5 24L47.4 21.8M36.5 15L39.5 24" stroke="currentColor" strokeWidth={0.9} opacity={mid} fill="none" />
      </g>
    </>
  ),
}
