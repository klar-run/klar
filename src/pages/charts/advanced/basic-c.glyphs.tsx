/* Glyphs for the basic-c charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

/* swarm dots for one row: [x, y offset] */
const swarm: [number, number][] = [
  [8, 0], [13, 0], [17, 2.6], [17, -2.6], [21, 0], [24, 2.6], [24, -2.6], [27, 0], [29, 4.8], [30, 2.4], [30, -2.4], [33, 0], [36, 2.6], [36, -2.6], [40, 0], [45, 0], [51, 0],
]

export const basicCGlyphs: Record<string, ReactNode> = {
  'basic-interval': (
    <>
      <path d="M4 26C12 24 18 15 26 15S42 8 56 6V16C42 18 36 25 26 26S12 33 4 36Z" fill={A} fillOpacity={0.2} stroke="none" />
      <path d="M4 31C12 29 18 20.5 26 20.5S42 13 56 11" stroke={A} strokeWidth={1.8} />
      <path d="M4 37.5H56" opacity={mid} />
      <g opacity={0.85}>
        <path d="M44 22V32M42 22H46M42 32H46" />
        <circle cx={44} cy={27} r={1.8} fill="currentColor" stroke="none" />
      </g>
    </>
  ),
  'basic-beeswarm': (
    <>
      <path d="M4 20H56" opacity={lo} />
      <g stroke="none">
        {swarm.map(([x, dy], i) => (
          <g key={i}>
            <circle cx={x} cy={11 + dy} r={1.5} fill={i % 4 === 1 ? A : 'currentColor'} fillOpacity={i % 4 === 1 ? 1 : mid + 0.2} />
            <circle cx={x * 0.85 + 7} cy={29 + dy} r={1.5} fill={i % 3 === 0 ? A : 'currentColor'} fillOpacity={i % 3 === 0 ? 1 : mid + 0.2} />
          </g>
        ))}
      </g>
      <path d="M27 5.5V16.5M30 23.5V34.5" strokeWidth={1.6} />
    </>
  ),
  'basic-small-multiples': (
    <>
      {[0, 1, 2].flatMap((c) =>
        [0, 1].map((r) => {
          const x = 3 + c * 19
          const y = 4 + r * 18
          const hot = c === 1 && r === 0
          const d = [`M${x} ${y + 12}L${x + 4} ${y + 9 + ((c + r) % 3)}L${x + 8} ${y + 10 - r}L${x + 12} ${y + 6 + c}L${x + 16} ${y + 4 + r * 2}`]
          return (
            <g key={`${c}${r}`}>
              <path d={`M${x} ${y + 14.5}H${x + 16}`} opacity={lo} />
              <path d={d[0]} stroke={hot ? A : 'currentColor'} strokeWidth={hot ? 1.6 : 1.2} opacity={hot ? 1 : 0.7} />
            </g>
          )
        }),
      )}
      <path d="M33 3V37" strokeDasharray="1.5 2" opacity={mid} />
    </>
  ),
  'basic-polar-area': (
    <>
      <circle cx={30} cy={20} r={17} opacity={lo} strokeDasharray="2 2" />
      <circle cx={30} cy={20} r={9} opacity={lo} />
      <g stroke="var(--surface)" strokeWidth={0.6}>
        {[15, 11, 8, 13, 17, 10, 7, 12].map((r, i) => {
          const a0 = (i * Math.PI) / 4 + 0.04
          const a1 = ((i + 1) * Math.PI) / 4 - 0.04
          const p = (rr: number, a: number) => `${(30 + rr * Math.sin(a)).toFixed(2)} ${(20 - rr * Math.cos(a)).toFixed(2)}`
          const inner = r * 0.6
          return (
            <g key={i}>
              <path d={`M30 20L${p(r, a0)}A${r} ${r} 0 0 1 ${p(r, a1)}Z`} fill="currentColor" fillOpacity={mid} />
              <path d={`M30 20L${p(inner, a0)}A${inner} ${inner} 0 0 1 ${p(inner, a1)}Z`} fill={A} />
            </g>
          )
        })}
      </g>
    </>
  ),
}
