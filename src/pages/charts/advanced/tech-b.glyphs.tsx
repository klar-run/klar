/* Glyphs for the tech-b charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

export const techBGlyphs: Record<string, ReactNode> = {
  'tech-burndown': (
    <>
      <g stroke="none">
        <rect x={25} y={4} width={7} height={32} fill="currentColor" fillOpacity={0.08} />
      </g>
      <path d="M4 36.5H56" opacity={mid} />
      <path d="M4 5L25 17L32 17L50 36" strokeDasharray="2.5 2" opacity={mid} />
      <path d="M4 5L10 9L16 12L18 7.5L24 13L32 16L38 20" stroke={A} strokeWidth={1.8} />
      <path d="M38 20L55 34" stroke={A} strokeDasharray="2 2" />
      <path d="M18 7.5V12" stroke="currentColor" strokeWidth={2} opacity={0.75} />
      <path d="M50 4V37" opacity={0.8} />
      <circle cx={38} cy={20} r={2} fill={A} stroke="none" />
    </>
  ),
  'tech-cumulative-flow': (
    <>
      <g stroke="none">
        <path d="M4 26C18 22 30 14 56 4V36H4Z" fill="currentColor" fillOpacity={lo} />
        <path d="M4 30C18 27 30 22 56 14V36H4Z" fill={A} fillOpacity={0.45} />
        <path d="M4 33C18 31 30 28 56 21V36H4Z" fill="currentColor" fillOpacity={mid} />
        <path d="M4 36C20 35 32 33 56 28V36H4Z" fill={A} />
      </g>
      <path d="M4 36.5H56" opacity={mid} />
      <path d="M22 30.5H39" strokeWidth={1.2} />
      <path d="M39 26V33" strokeWidth={1.2} />
    </>
  ),
  'tech-latency-cdf': (
    <>
      <path d="M4 36.5H56M4 4V36.5" opacity={mid} />
      <path d="M4 35C14 34.5 17 30 20 20C22 13 25 9 32 7.5C40 6 48 5.5 56 5" opacity={0.7} strokeWidth={1.4} />
      <path d="M4 35C10 34.5 13 28 15 18C17 10 20 8 26 7C38 5.5 46 5 56 4.5" stroke={A} strokeWidth={1.8} />
      <path d="M44 4V36" stroke={A} strokeDasharray="2 2" opacity={0.7} />
      <path d="M4 20H56" strokeDasharray="1 2" opacity={lo + 0.1} />
      <circle cx={16} cy={20} r={1.8} fill={A} stroke="none" />
      <circle cx={20} cy={20} r={1.8} fill="currentColor" stroke="none" />
    </>
  ),
}
