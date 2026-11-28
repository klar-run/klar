import { useId } from 'react'
import type { ThumbKind } from './data'

/**
 * Illustrated creative thumbnails (no external images). Each is an abstract
 * product shot drawn in SVG; colours are fixed because they depict artwork.
 */
export function Thumb({ kind }: { kind: ThumbKind }) {
  const id = useId().replace(/:/g, '')
  const common = { viewBox: '0 0 320 200', preserveAspectRatio: 'xMidYMid slice', className: 'absolute inset-0 h-full w-full' }
  if (kind === 'dropper') return <Dropper id={id} {...common} />
  if (kind === 'jar') return <Jar id={id} {...common} />
  if (kind === 'gift') return <Gift id={id} {...common} />
  return <Foam id={id} {...common} />
}

type P = { id: string; viewBox: string; preserveAspectRatio: string; className: string }

function Dropper({ id, ...p }: P) {
  return (
    <svg {...p}>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#ffe9c7" />
          <stop offset="0.55" stopColor="#ffb86b" />
          <stop offset="1" stopColor="#e0742b" />
        </linearGradient>
        <radialGradient id={`${id}sun`} cx="0.72" cy="0.28" r="0.42">
          <stop offset="0" stopColor="#fff8e6" stopOpacity="1" />
          <stop offset="0.35" stopColor="#ffe2a8" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffb86b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}glass`} x1="0" x2="1">
          <stop offset="0" stopColor="#8a3b0c" />
          <stop offset="0.28" stopColor="#c8651f" />
          <stop offset="0.55" stopColor="#e8913f" />
          <stop offset="1" stopColor="#7a300a" />
        </linearGradient>
        <linearGradient id={`${id}cap`} x1="0" x2="1">
          <stop offset="0" stopColor="#1c1917" />
          <stop offset="0.4" stopColor="#57534e" />
          <stop offset="1" stopColor="#0c0a09" />
        </linearGradient>
        <linearGradient id={`${id}floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9692a" stopOpacity="0" />
          <stop offset="1" stopColor="#a8471a" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${id}bg)`} />
      <rect width="320" height="200" fill={`url(#${id}sun)`} />
      {/* light rays */}
      <g opacity="0.22" fill="#fff">
        <path d="M230 56 L320 20 L320 34Z" />
        <path d="M230 56 L320 70 L320 86Z" />
        <path d="M230 56 L300 0 L286 0Z" />
      </g>
      <rect y="138" width="320" height="62" fill={`url(#${id}floor)`} />
      {/* shadow */}
      <ellipse cx="146" cy="170" rx="58" ry="7" fill="#7a2e0b" opacity="0.35" />
      <path d="M146 170 L250 150 L262 158 L160 174Z" fill="#7a2e0b" opacity="0.14" />
      {/* bottle */}
      <rect x="118" y="86" width="56" height="84" rx="12" fill={`url(#${id}glass)`} />
      <rect x="128" y="76" width="36" height="14" rx="3" fill="#d4a373" />
      <rect x="128" y="76" width="36" height="4" rx="2" fill="#f5d6a8" />
      {/* cap + bulb */}
      <rect x="132" y="56" width="28" height="22" rx="4" fill={`url(#${id}cap)`} />
      <path d="M137 56 C137 30 155 30 155 56Z" fill={`url(#${id}cap)`} />
      {/* label */}
      <rect x="124" y="114" width="44" height="36" rx="3" fill="#fff7ec" />
      <text x="146" y="127" textAnchor="middle" fontSize="6.5" fontWeight="700" letterSpacing="1.6" fill="#7a2e0b">SOLÈNE</text>
      <line x1="132" x2="160" y1="131" y2="131" stroke="#e0742b" strokeWidth="0.8" />
      <text x="146" y="143" textAnchor="middle" fontSize="9" fontWeight="600" fill="#3b1405">C 15%</text>
      {/* gloss */}
      <rect x="124" y="92" width="5" height="70" rx="2.5" fill="#fff" opacity="0.35" />
      <rect x="164" y="96" width="3" height="40" rx="1.5" fill="#fff" opacity="0.18" />
      {/* serum drop */}
      <path d="M212 132 C212 132 222 146 222 152 C222 158 217 162 212 162 C207 162 202 158 202 152 C202 146 212 132 212 132Z" fill="#f59e0b" opacity="0.9" />
      <ellipse cx="208" cy="150" rx="2.5" ry="4" fill="#fff" opacity="0.6" />
      <ellipse cx="214" cy="168" rx="18" ry="3" fill="#7a2e0b" opacity="0.2" />
    </svg>
  )
}

function Jar({ id, ...p }: P) {
  return (
    <svg {...p}>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde7ea" />
          <stop offset="1" stopColor="#f6b9c8" />
        </linearGradient>
        <linearGradient id={`${id}arch`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3a3b8" />
          <stop offset="1" stopColor="#e889a3" />
        </linearGradient>
        <linearGradient id={`${id}jar`} x1="0" x2="1">
          <stop offset="0" stopColor="#efe4da" />
          <stop offset="0.35" stopColor="#fffaf5" />
          <stop offset="1" stopColor="#d9c9bb" />
        </linearGradient>
        <linearGradient id={`${id}lid`} x1="0" x2="1">
          <stop offset="0" stopColor="#b08d57" />
          <stop offset="0.45" stopColor="#ecd3a0" />
          <stop offset="1" stopColor="#9a7744" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${id}bg)`} />
      <path d="M96 200 V96 A64 64 0 0 1 224 96 V200Z" fill={`url(#${id}arch)`} />
      <rect y="150" width="320" height="50" fill="#f2a9bb" opacity="0.55" />
      {/* swatch smear */}
      <path d="M40 168 C70 150 110 160 128 166 C140 170 120 182 90 180 C60 178 30 182 40 168Z" fill="#fffaf3" opacity="0.92" />
      <path d="M52 168 C80 160 104 164 118 168" stroke="#efe1d3" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* jar */}
      <ellipse cx="174" cy="170" rx="50" ry="8" fill="#b4566f" opacity="0.28" />
      <path d="M128 112 H220 V160 C220 168 200 172 174 172 C148 172 128 168 128 160Z" fill={`url(#${id}jar)`} />
      <ellipse cx="174" cy="112" rx="46" ry="9" fill="#fffdf9" />
      {/* cream swirl */}
      <path d="M140 112 C150 104 168 102 180 106 C192 110 200 108 206 112 C196 117 152 118 140 112Z" fill="#fff" />
      <path d="M160 108 C168 104 178 104 184 108" stroke="#f1e6da" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <text x="174" y="146" textAnchor="middle" fontSize="7" fontWeight="700" letterSpacing="2" fill="#8c6a4a">SOLÈNE</text>
      <text x="174" y="156" textAnchor="middle" fontSize="5.5" letterSpacing="1" fill="#a98b6d">BARRIER CREAM</text>
      {/* leaning lid */}
      <g transform="rotate(-14 252 150)">
        <rect x="222" y="128" width="64" height="18" rx="4" fill={`url(#${id}lid)`} />
        <rect x="222" y="128" width="64" height="3" rx="1.5" fill="#fff" opacity="0.4" />
      </g>
      <rect x="134" y="118" width="5" height="44" rx="2.5" fill="#fff" opacity="0.7" />
    </svg>
  )
}

function Gift({ id, ...p }: P) {
  const doors = Array.from({ length: 12 }, (_, i) => i)
  return (
    <svg {...p}>
      <defs>
        <radialGradient id={`${id}bg`} cx="0.5" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#1f8f84" />
          <stop offset="1" stopColor="#0b3f3a" />
        </radialGradient>
        <linearGradient id={`${id}box`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f4efe6" />
          <stop offset="1" stopColor="#ddd3c2" />
        </linearGradient>
        <linearGradient id={`${id}gold`} x1="0" x2="1">
          <stop offset="0" stopColor="#b8893c" />
          <stop offset="0.5" stopColor="#f3d488" />
          <stop offset="1" stopColor="#a87a2f" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${id}bg)`} />
      {/* sparkles */}
      {[
        [40, 40, 1.6], [70, 120, 1.2], [270, 38, 1.8], [290, 120, 1.1], [250, 168, 1.4], [30, 170, 1], [110, 24, 1], [214, 22, 1.2],
      ].map(([x, y, r], i) => (
        <g key={i} fill="#f8e7b0" opacity="0.9">
          <circle cx={x} cy={y} r={r} />
          <path d={`M${x} ${y - r * 4} L${x + r * 0.6} ${y} L${x} ${y + r * 4} L${x - r * 0.6} ${y}Z`} opacity="0.6" />
        </g>
      ))}
      <ellipse cx="162" cy="176" rx="80" ry="8" fill="#032622" opacity="0.5" />
      {/* box */}
      <rect x="88" y="62" width="148" height="112" rx="6" fill={`url(#${id}box)`} />
      {doors.map((i) => {
        const cx = 98 + (i % 4) * 32 + (i % 4 > 1 ? 4 : 0)
        const cy = 70 + Math.floor(i / 4) * 34
        return (
          <g key={i}>
            <rect x={cx} y={cy} width="28" height="30" rx="3" fill="#fff" stroke="#cfc3ad" strokeWidth="0.8" />
            <text x={cx + 14} y={cy + 19} textAnchor="middle" fontSize="9" fontWeight="600" fill="#0f5f57">{i + 1}</text>
          </g>
        )
      })}
      {/* ribbon */}
      <rect x="158" y="62" width="8" height="112" fill={`url(#${id}gold)`} opacity="0.95" />
      <rect x="88" y="100" width="148" height="4" fill={`url(#${id}gold)`} opacity="0.95" />
      {/* bow */}
      <path d="M162 62 C142 40 124 48 132 60 C138 68 152 64 162 62Z" fill={`url(#${id}gold)`} />
      <path d="M162 62 C182 40 200 48 192 60 C186 68 172 64 162 62Z" fill={`url(#${id}gold)`} />
      <circle cx="162" cy="62" r="5" fill="#d9b25e" />
    </svg>
  )
}

function Foam({ id, ...p }: P) {
  const bubbles: [number, number, number][] = [
    [40, 150, 26], [86, 120, 14], [70, 70, 20], [120, 160, 18], [128, 96, 9], [30, 92, 8], [104, 40, 11], [150, 130, 7], [160, 60, 6], [20, 40, 14], [56, 26, 6], [150, 182, 9],
  ]
  return (
    <svg {...p}>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e0f2fe" />
          <stop offset="0.6" stopColor="#c7d7fe" />
          <stop offset="1" stopColor="#a5b4fc" />
        </linearGradient>
        <radialGradient id={`${id}b`} cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#f0f7ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#dbeafe" stopOpacity="0.3" />
        </radialGradient>
        <linearGradient id={`${id}tube`} x1="0" x2="1">
          <stop offset="0" stopColor="#dfe7f3" />
          <stop offset="0.4" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c3cfe0" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${id}bg)`} />
      {bubbles.map(([x, y, r], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={r} fill={`url(#${id}b)`} stroke="#fff" strokeOpacity="0.9" strokeWidth="1" />
          <ellipse cx={x - r * 0.35} cy={y - r * 0.4} rx={r * 0.22} ry={r * 0.14} fill="#fff" opacity="0.9" transform={`rotate(-30 ${x - r * 0.35} ${y - r * 0.4})`} />
        </g>
      ))}
      {/* pump bottle */}
      <ellipse cx="232" cy="182" rx="40" ry="6" fill="#4f46e5" opacity="0.18" />
      <rect x="226" y="30" width="12" height="20" rx="2" fill="#94a3b8" />
      <rect x="226" y="30" width="34" height="8" rx="3" fill="#cbd5e1" />
      <rect x="216" y="48" width="32" height="14" rx="3" fill="#e2e8f0" />
      <rect x="200" y="60" width="64" height="122" rx="14" fill={`url(#${id}tube)`} />
      <text x="232" y="110" textAnchor="middle" fontSize="7" fontWeight="700" letterSpacing="2" fill="#475569">SOLÈNE</text>
      <text x="232" y="124" textAnchor="middle" fontSize="6" letterSpacing="1" fill="#64748b">CLOUD FOAM</text>
      <rect x="216" y="134" width="32" height="1" fill="#94a3b8" opacity="0.5" />
      <rect x="208" y="70" width="5" height="100" rx="2.5" fill="#fff" opacity="0.9" />
      {/* foam spilling */}
      <circle cx="194" cy="170" r="10" fill={`url(#${id}b)`} stroke="#fff" strokeWidth="1" />
      <circle cx="182" cy="178" r="6" fill={`url(#${id}b)`} stroke="#fff" strokeWidth="1" />
    </svg>
  )
}
