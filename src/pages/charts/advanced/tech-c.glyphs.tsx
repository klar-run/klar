/* Glyphs for the tech-c charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

/* A 7 × 7 matrix with two blocks on the diagonal and a few cross links. */
const CELLS: [number, number, number][] = [
  [0, 1, 1], [1, 0, 0.7], [1, 2, 0.9], [2, 0, 0.5], [0, 2, 0.4], [2, 1, 0.8],
  [3, 4, 0.9], [4, 3, 0.6], [4, 5, 1], [5, 6, 0.7], [6, 4, 0.5], [3, 6, 0.4], [5, 3, 0.8],
  [1, 4, 0.35], [5, 2, 0.3], [6, 0, 0.25],
]

export const techCGlyphs: Record<string, ReactNode> = {
  'tech-adjacency-matrix': (
    <>
      <rect x={16.5} y={4.5} width={35} height={35} rx={1} opacity={lo} />
      <g stroke="none">
        <rect x={12} y={5} width={2.5} height={15} rx={0.8} fill={A} />
        <rect x={12} y={20} width={2.5} height={19} rx={0.8} fill="currentColor" fillOpacity={mid} />
        {CELLS.map(([i, j, w]) => {
          const same = (i < 3) === (j < 3)
          return <rect key={`${i}-${j}`} x={17 + j * 5} y={5 + i * 5} width={4.2} height={4.2} rx={0.6} fill={same && i < 3 ? A : 'currentColor'} fillOpacity={same ? 0.3 + 0.7 * w : lo + 0.2 * w} />
        })}
      </g>
    </>
  ),
  'tech-arc-diagram': (
    <>
      <path d="M4 28.5H56" opacity={mid} />
      <path d="M8 28A6 6 0 0 1 20 28" stroke={A} strokeWidth={1.6} fill="none" />
      <path d="M8 28A13 13 0 0 1 34 28" stroke={A} strokeWidth={1} fill="none" opacity={0.8} />
      <path d="M20 28A13 13 0 0 1 46 28" fill="none" strokeWidth={1.3} opacity={0.75} />
      <path d="M34 28A6 6 0 0 1 46 28" fill="none" strokeWidth={0.9} opacity={0.6} />
      <path d="M46 28A4.5 4.5 0 0 1 55 28" fill="none" strokeWidth={0.9} opacity={0.6} />
      <path d="M14 29A10 6 0 0 0 34 29" fill="none" strokeDasharray="2 1.5" opacity={mid} />
      <g stroke="none">
        {[
          [8, 3, true],
          [14, 1.8, true],
          [20, 2.6, true],
          [27, 1.6, false],
          [34, 2.6, false],
          [40, 1.6, false],
          [46, 2.8, false],
          [55, 1.8, false],
        ].map(([x, r, acc]) => (
          <circle key={x as number} cx={x as number} cy={28.5} r={r as number} fill={acc ? A : 'currentColor'} />
        ))}
      </g>
    </>
  ),
}
