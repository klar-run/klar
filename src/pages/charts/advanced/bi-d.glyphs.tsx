/* Glyphs for the bi-d charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

export const biDGlyphs: Record<string, ReactNode> = {
  'bi-choropleth': (
    <>
      <g strokeWidth={0.8} strokeOpacity={0.5} strokeLinejoin="round">
        <path d="M6 9L17 6L22 12L19 20L9 21L5 15Z" fill="currentColor" fillOpacity={lo} />
        <path d="M22 12L33 8L38 15L33 22L19 20Z" fill={A} fillOpacity={0.55} />
        <path d="M33 8L45 5L54 10L51 19L38 15Z" fill={A} />
        <path d="M9 21L19 20L21 30L13 35L7 29Z" fill="currentColor" fillOpacity={mid} />
        <path d="M19 20L33 22L36 31L27 36L21 30Z" fill={A} fillOpacity={0.8} />
        <path d="M33 22L38 15L51 19L53 29L43 34L36 31Z" fill="currentColor" fillOpacity={lo} />
      </g>
      <path d="M38 15L51 19L53 29L43 34L36 31L33 22Z" fill="none" strokeWidth={1.3} />
    </>
  ),
  'bi-symbol-map': (
    <>
      <path d="M5 30C8 22 12 16 19 13C25 10 30 12 34 9C40 5 49 6 54 12C57 17 54 24 49 27C44 31 37 29 31 33C24 37 13 37 5 30Z" fill="currentColor" fillOpacity={0.1} stroke="none" />
      <path d="M5 30C8 22 12 16 19 13C25 10 30 12 34 9C40 5 49 6 54 12C57 17 54 24 49 27C44 31 37 29 31 33C24 37 13 37 5 30Z" opacity={lo} strokeWidth={1} />
      <circle cx={22} cy={22} r={8} fill={A} fillOpacity={0.55} stroke={A} strokeWidth={1} />
      <circle cx={41} cy={15} r={5} fill={A} fillOpacity={0.55} stroke={A} strokeWidth={1} />
      <circle cx={36} cy={26} r={3} fill="currentColor" fillOpacity={mid} stroke="none" />
      <circle cx={13} cy={29} r={2} fill="currentColor" fillOpacity={mid} stroke="none" />
      <circle cx={48} cy={22} r={1.6} fill="currentColor" fillOpacity={mid} stroke="none" />
    </>
  ),
}
