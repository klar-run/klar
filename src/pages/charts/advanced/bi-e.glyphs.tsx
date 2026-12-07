/* Glyphs for the bi-e charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

const PERSON = 'M12 1.8a4.3 4.3 0 1 1 0 8.6a4.3 4.3 0 1 1 0-8.6ZM3.6 22.2c0-5.3 3.8-9.4 8.4-9.4s8.4 4.1 8.4 9.4Z'

export const biEGlyphs: Record<string, ReactNode> = {
  'bi-population-pyramid': (
    <>
      <g stroke="none">
        {[6, 10, 13, 15, 14, 12, 9].map((w, i) => (
          <g key={i}>
            <rect x={27 - w} y={4 + i * 4.6} width={w} height={3.6} rx={0.6} fill="currentColor" fillOpacity={mid} />
            <rect x={33} y={4 + i * 4.6} width={[5, 9, 14, 16, 13, 11, 10][i]} height={3.6} rx={0.6} fill={A} />
          </g>
        ))}
      </g>
      <path d="M30 2.5V37.5" opacity={lo} />
      <path d="M19 4V8.6H16V13.2H14V17.8H13V27H15V31.6H18V36.2" strokeWidth={1} opacity={0.8} />
    </>
  ),
  'bi-circle-packing': (
    <>
      <circle cx={30} cy={20} r={17.5} opacity={mid} />
      <circle cx={23.5} cy={17} r={9.5} fill={A} fillOpacity={0.18} stroke={A} />
      <circle cx={39.5} cy={22} r={6.5} fill="currentColor" fillOpacity={lo} opacity={0.8} />
      <circle cx={29} cy={31.5} r={4} fill="currentColor" fillOpacity={lo} opacity={0.8} />
      <g stroke="none">
        <circle cx={20.5} cy={14.5} r={4} fill={A} />
        <circle cx={27.5} cy={19.5} r={3} fill={A} fillOpacity={0.7} />
        <circle cx={21.5} cy={22} r={2.2} fill={A} fillOpacity={0.55} />
        <circle cx={39} cy={20} r={3} fill="currentColor" fillOpacity={mid} />
      </g>
    </>
  ),
  'bi-pictogram': (
    <g stroke="none">
      {[5, 3.5, 2].map((count, r) =>
        Array.from({ length: Math.ceil(count) }, (_, i) => {
          const part = i === Math.ceil(count) - 1 && count % 1 ? count % 1 : 1
          const x = 6 + i * 10
          const y = 3.5 + r * 11.5
          return (
            <g key={`${r}-${i}`}>
              {part < 1 && <path d={PERSON} transform={`translate(${x} ${y}) scale(0.38)`} fill="currentColor" fillOpacity={lo} />}
              <svg x={x} y={y} width={9.2 * part} height={9.2} viewBox={`0 0 ${24 * part} 24`} preserveAspectRatio="xMinYMin slice" overflow="hidden">
                <path d={PERSON} fill={r === 0 ? A : 'currentColor'} fillOpacity={r === 0 ? 1 : 0.55} />
              </svg>
            </g>
          )
        }),
      )}
    </g>
  ),
}
