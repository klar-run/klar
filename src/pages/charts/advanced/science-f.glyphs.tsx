/* Glyphs for the science-f charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

/* 22 stripes, cool on the left warming to the right: opacity carries the anomaly, the warm end in accent. */
const STRIPES = [-0.5, -0.7, -0.4, -0.8, -0.55, -0.3, -0.6, -0.2, -0.45, 0, -0.25, -0.1, 0.15, -0.05, 0.25, 0.4, 0.3, 0.6, 0.75, 0.65, 0.9, 1]

export const scienceFGlyphs: Record<string, ReactNode> = {
  'sci-climate-stripes': (
    <g stroke="none">
      {STRIPES.map((a, i) => (
        <rect key={i} x={5 + i * 2.3} y={6} width={2.35} height={28} fill={a > 0 ? A : 'currentColor'} fillOpacity={a > 0 ? 0.25 + 0.75 * a : 0.12 + 0.55 * Math.abs(a)} />
      ))}
    </g>
  ),
  'sci-funnel-plot': (
    <>
      <path d="M30 4L10 36H50Z" fill="currentColor" fillOpacity={0.06} opacity={mid} />
      <path d="M30 4L5 36M30 4L55 36" strokeDasharray="2 2" opacity={lo + 0.1} />
      <path d="M30 4V36" stroke={A} strokeWidth={1.4} />
      <path d="M33 4L18 36" strokeDasharray="1 2" opacity={mid + 0.1} />
      <g stroke="none">
        {[
          [30, 8, 2.6],
          [31.5, 11, 2.3],
          [28, 13, 2.2],
          [33, 16, 2],
          [27, 18, 2],
          [35, 21, 1.8],
          [31, 23, 1.8],
          [38, 26, 1.6],
          [26, 27, 1.6],
          [41, 30, 1.5],
          [35, 32, 1.5],
          [44, 33, 1.4],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={A} fillOpacity={0.85} />
        ))}
        {[
          [20, 30],
          [16, 33],
        ].map(([x, y], i) => (
          <circle key={`f${i}`} cx={x} cy={y} r={1.5} fill="none" stroke="currentColor" strokeWidth={0.9} strokeDasharray="1 0.8" opacity={0.7} />
        ))}
      </g>
    </>
  ),
  'sci-vector-field': (
    <>
      <path d="M4 30C14 30 18 22 26 20S40 22 46 14 54 6 57 6" opacity={mid} />
      <path d="M4 36C16 36 22 30 30 28S44 28 50 22 55 16 57 15" opacity={lo + 0.1} />
      <path d="M4 22C12 22 15 15 22 12S34 11 40 7 50 3 54 3" opacity={lo + 0.1} />
      <path d="M8 26C16 26 20 19 27 16S40 17 47 10" stroke={A} strokeWidth={1.5} />
      <path d="M44.5 9.2L47 10L46.3 12.6" stroke={A} strokeWidth={1.5} />
      <path d="M24 28.5L27.5 27.4L26.8 30.8" opacity={mid} />
      <path d="M15 20.4L18.5 19L18 22.4" opacity={lo + 0.1} />
    </>
  ),
}
