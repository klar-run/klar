import type { LucideIcon, LucideProps } from 'lucide-react'

/* Lucide no longer ships brand marks; these are drop-in replacements. */

const make = (render: (p: LucideProps) => React.ReactElement) => render as unknown as LucideIcon

export const GithubMark = make(({ size = 16, style, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={style} className={className} fill="currentColor">
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a10.9 10.9 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.7 5.4-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
  </svg>
))

export const SlackMark = make(({ size = 16, style, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={style} className={className}>
    <path fill="#e01e5a" d="M5.1 15.1a2.1 2.1 0 1 1-2.1-2.1h2.1v2.1Zm1.05 0a2.1 2.1 0 1 1 4.2 0v5.25a2.1 2.1 0 1 1-4.2 0V15.1Z" />
    <path fill="#36c5f0" d="M8.25 5.1a2.1 2.1 0 1 1 2.1-2.1v2.1h-2.1Zm0 1.05a2.1 2.1 0 1 1 0 4.2H3a2.1 2.1 0 1 1 0-4.2h5.25Z" />
    <path fill="#2eb67d" d="M18.9 8.25a2.1 2.1 0 1 1 2.1 2.1h-2.1v-2.1Zm-1.05 0a2.1 2.1 0 1 1-4.2 0V3a2.1 2.1 0 1 1 4.2 0v5.25Z" />
    <path fill="#ecb22e" d="M15.75 18.9a2.1 2.1 0 1 1-2.1 2.1v-2.1h2.1Zm0-1.05a2.1 2.1 0 1 1 0-4.2H21a2.1 2.1 0 1 1 0 4.2h-5.25Z" />
  </svg>
))
