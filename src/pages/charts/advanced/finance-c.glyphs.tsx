/* Glyphs for the finance-c charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

/* A cloud of portfolios under the frontier. */
const CLOUD: [number, number][] = [
  [20, 27], [23, 25], [26, 24], [24, 28], [28, 22], [30, 25], [27, 29], [32, 21], [34, 24], [31, 28], [36, 19], [37, 23], [35, 27], [40, 18], [39, 22], [42, 21], [38, 26], [44, 17], [33, 30], [29, 31],
]

/* Rows of a sideways profile: [length, in value area]. */
const ROWS: [number, boolean][] = [
  [4, false], [7, false], [10, true], [14, true], [18, true], [15, true], [11, true], [8, false], [5, false],
]

export const financeCGlyphs: Record<string, ReactNode> = {
  'fin-efficient-frontier': (
    <>
      <path d="M6 35.5H56M6.5 4V35.5" opacity={lo} />
      <g stroke="none">
        {CLOUD.map(([x, y], k) => (
          <circle key={k} cx={x} cy={y} r={0.9} fill="currentColor" fillOpacity={mid} />
        ))}
      </g>
      <path d="M22 30C16 26 15.5 21 18 18C22 13.5 32 9.5 50 7" fill="none" strokeWidth={1.7} strokeLinecap="round" />
      <path d="M6.5 26L54 4" stroke={A} strokeDasharray="2.5 1.8" />
      <circle cx={27.5} cy={14} r={2.6} fill={A} stroke="none" />
    </>
  ),
  'fin-volume-profile': (
    <>
      <g stroke="none">
        {ROWS.map(([len, va], k) => (
          <rect key={k} x={40} y={4 + k * 3.6} width={len} height={2.8} rx={0.5} fill={va ? A : 'currentColor'} fillOpacity={va ? (k === 4 ? 1 : 0.55) : lo} />
        ))}
      </g>
      <path d="M4 21.5H58" stroke={A} strokeWidth={1.1} />
      {[
        [8, 26, 31, 22, 33],
        [13, 21, 26, 18, 28],
        [18, 17, 22, 14, 24],
        [23, 20, 16, 13, 22],
        [28, 24, 19, 17, 27],
        [33, 19, 23, 16, 25],
      ].map(([x, o, c, h, l]) => (
        <g key={x}>
          <path d={`M${x} ${h}V${l}`} strokeWidth={0.9} />
          <rect x={x - 1.6} y={Math.min(o, c)} width={3.2} height={Math.abs(o - c)} rx={0.4} fill={c < o ? 'currentColor' : 'none'} />
        </g>
      ))}
    </>
  ),
}
