/* Glyphs for the bi-c charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

export const biCGlyphs: Record<string, ReactNode> = {
  'bi-variance': (
    <>
      <path d="M4 9.5H56" opacity={mid} />
      <path d="M4 37.5H56" />
      <g stroke="none">
        {[17, 20, 15, 22, 19].map((h, i) => (
          <g key={i}>
            <rect x={5.5 + i * 10.4} y={37 - h + 2} width={5} height={h - 2} rx={0.8} fill="currentColor" fillOpacity={lo} />
            <rect x={7.5 + i * 10.4} y={37 - h} width={5} height={h} rx={0.8} fill="currentColor" fillOpacity={0.85} />
          </g>
        ))}
        {[3, -2, 2.5, 4, -3].map((d, i) => (
          <rect key={i} x={7.5 + i * 10.4} y={d > 0 ? 9.5 - d : 9.5} width={5} height={Math.abs(d)} rx={0.6} fill={d > 0 ? A : 'currentColor'} fillOpacity={d > 0 ? 1 : mid} />
        ))}
      </g>
    </>
  ),
  'bi-tornado': (
    <>
      <g stroke="none">
        {[22, 17, 12, 8, 4].map((w, i) => (
          <g key={i}>
            <rect x={30 - w} y={5 + i * 6.4} width={w} height={4.4} rx={1} fill="currentColor" fillOpacity={mid} />
            <rect x={30} y={5 + i * 6.4} width={w * 0.85} height={4.4} rx={1} fill={A} />
          </g>
        ))}
      </g>
      <path d="M30 2.5V37.5" strokeWidth={1.4} />
    </>
  ),
  'bi-quadrant': (
    <>
      <rect x={4} y={3} width={52} height={34} rx={1.5} opacity={lo} />
      <path d="M30 3V37M4 20H56" strokeDasharray="2 2" opacity={mid} />
      <circle cx={17} cy={11} r={5} fill={A} fillOpacity={0.3} stroke={A} />
      <circle cx={43} cy={12} r={3.5} fill="currentColor" fillOpacity={lo} opacity={0.8} />
      <circle cx={15} cy={28} r={6.5} fill="currentColor" fillOpacity={lo} opacity={0.8} />
      <circle cx={45} cy={29} r={2.5} fill="currentColor" fillOpacity={lo} opacity={0.8} />
      <path d="M28 15L21.5 12.5" stroke={A} strokeDasharray="1.5 1.5" />
      <circle cx={28.5} cy={15.5} r={1.2} fill="none" stroke={A} />
    </>
  ),
  'bi-decomposition-tree': (
    <>
      <path d="M14 20C19 20 18 8 23 8M14 20C19 20 18 20 23 20M14 20C19 20 18 32 23 32M40 8C45 8 44 5 49 5M40 8C45 8 44 13 49 13" opacity={mid} strokeWidth={1} />
      <g stroke="none">
        <rect x={4} y={18.5} width={9} height={3} rx={1.5} fill={A} />
        <rect x={24} y={6.5} width={15} height={3} rx={1.5} fill={A} />
        <rect x={24} y={18.5} width={11} height={3} rx={1.5} fill="currentColor" fillOpacity={mid} />
        <rect x={24} y={30.5} width={6} height={3} rx={1.5} fill="currentColor" fillOpacity={mid} />
        <rect x={50} y={3.5} width={7} height={3} rx={1.5} fill="currentColor" fillOpacity={mid} />
        <rect x={50} y={11.5} width={4} height={3} rx={1.5} fill="currentColor" fillOpacity={lo + 0.1} />
      </g>
    </>
  ),
}
