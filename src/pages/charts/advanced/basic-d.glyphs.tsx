/* Glyphs for the basic-d charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

/* circular bar: 22 bars round a ring, ranked in two groups */
const RING = Array.from({ length: 22 }, (_, i) => {
  const grp = i < 12 ? 0 : 1
  const k = grp ? i - 12 : i
  const len = grp ? 9 - k * 0.6 : 13 - k * 0.8
  const a = ((i + (grp ? 1.2 : 0.6)) / 23.4) * Math.PI * 2
  const r0 = 6
  const r1 = r0 + Math.max(2.5, len)
  return { x0: 30 + r0 * Math.sin(a), y0: 20 - r0 * Math.cos(a), x1: 30 + r1 * Math.sin(a), y1: 20 - r1 * Math.cos(a), grp }
})

export const basicDGlyphs: Record<string, ReactNode> = {
  'basic-connected-scatter': (
    <>
      <path d="M4 36.5H56M4.5 4V37" opacity={lo} />
      <path d="M8 30C14 31 20 26 22 20S30 9 38 11 48 22 44 26 34 24 36 16 46 6 54 7" fill="none" stroke={A} strokeWidth={1.7} strokeLinecap="round" />
      <path d="M27.5 13.2l3 -1.8l-.8 3.4" fill="none" stroke={A} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
      <g stroke="none">
        <circle cx={8} cy={30} r={2} fill="none" stroke="currentColor" strokeWidth={1.2} />
        {[
          [22, 20],
          [38, 11],
          [44, 26],
          [36, 16],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r={1.5} fill="currentColor" fillOpacity={0.6} />
        ))}
        <circle cx={54} cy={7} r={2.6} fill={A} />
      </g>
    </>
  ),
  'basic-bar-race': (
    <>
      <path d="M12.5 4V36" opacity={mid} />
      <g stroke="none">
        <rect x={13} y={6} width={36} height={5} rx={1.2} fill={A} />
        <rect x={13} y={13.5} width={29} height={5} rx={1.2} fill="currentColor" fillOpacity={0.65} />
        <rect x={13} y={21} width={23} height={5} rx={1.2} fill="currentColor" fillOpacity={0.45} />
        <rect x={13} y={28.5} width={15} height={5} rx={1.2} fill="currentColor" fillOpacity={0.3} />
        {[8.5, 16, 23.5, 31].map((y) => (
          <rect key={y} x={4} y={y - 0.6} width={6} height={1.4} rx={0.6} fill="currentColor" fillOpacity={mid} />
        ))}
      </g>
      <path d="M44 22l4 -4M44 18h4v4" fill="none" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
    </>
  ),
  'basic-venn': (
    <>
      <circle cx={23} cy={16} r={11} fill={A} fillOpacity={0.18} stroke={A} strokeWidth={1.4} />
      <circle cx={36} cy={16} r={9.5} fill="currentColor" fillOpacity={0.1} strokeWidth={1.3} />
      <circle cx={29} cy={27} r={8} fill="currentColor" fillOpacity={0.08} strokeWidth={1.3} opacity={0.75} />
      <circle cx={29.6} cy={20} r={1.4} fill="currentColor" stroke="none" />
    </>
  ),
  'basic-circular-bar': (
    <>
      <circle cx={30} cy={20} r={5.5} opacity={lo} />
      {RING.map((b, i) => (
        <path key={i} d={`M${b.x0.toFixed(2)} ${b.y0.toFixed(2)}L${b.x1.toFixed(2)} ${b.y1.toFixed(2)}`} stroke={b.grp ? 'currentColor' : A} strokeOpacity={b.grp ? 0.55 : 1} strokeWidth={1.7} strokeLinecap="round" />
      ))}
    </>
  ),
}
