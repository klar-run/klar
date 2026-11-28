import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Floating readout card used by every finance chart. Flips at the right edge. */
export function Tip({
  x,
  y,
  width,
  title,
  rows,
  footer,
  w = 196,
  anchor = 'middle',
}: {
  x: number
  y: number
  /** Container width, for flipping. */
  width: number
  title: ReactNode
  rows: { label: ReactNode; value: ReactNode; color?: string; dashed?: boolean; strong?: boolean }[]
  footer?: ReactNode
  w?: number
  anchor?: 'middle' | 'top'
}) {
  const flip = x + w + 18 > width
  return (
    <div
      className="pointer-events-none absolute z-30 rounded-xl border border-border-strong bg-surface/95 px-3 py-2.5 shadow-pop backdrop-blur-sm"
      style={{
        left: x,
        top: y,
        width: w,
        transform: `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, ${anchor === 'middle' ? '-50%' : '0'})`,
      }}
    >
      <div className="mb-1.5 text-[11px] font-medium text-fg-3">{title}</div>
      <div className="flex flex-col gap-[5px]">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between gap-3 text-[12px] leading-4">
            <span className="flex min-w-0 items-center gap-1.5 text-fg-2">
              {r.color &&
                (r.dashed ? (
                  <span className="w-2.5 border-t-[1.5px] border-dashed" style={{ borderColor: r.color }} />
                ) : (
                  <span className="size-2 shrink-0 rounded-[2px]" style={{ background: r.color }} />
                ))}
              <span className="truncate">{r.label}</span>
            </span>
            <span className={cn('num shrink-0 text-fg', r.strong ? 'font-semibold' : 'font-medium')}>{r.value}</span>
          </div>
        ))}
      </div>
      {footer && <div className="mt-2 border-t border-border pt-1.5 text-[11px] text-fg-3">{footer}</div>}
    </div>
  )
}

/** Label/value pair for a chart's readout strip. */
export function Stat({
  label,
  children,
  color,
  className,
}: {
  label: ReactNode
  children: ReactNode
  color?: string
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-baseline gap-1.5 whitespace-nowrap', className)}>
      <span className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">{label}</span>
      <span className="num text-[12px] font-medium text-fg" style={color ? { color } : undefined}>
        {children}
      </span>
    </span>
  )
}

/** A filled value tag on an axis gutter (last price, crosshair price, date). */
export function AxisTag({
  x,
  y,
  text,
  fill,
  color = 'var(--surface)',
  align = 'left',
  w,
  h = 17,
}: {
  x: number
  y: number
  text: string
  fill: string
  color?: string
  align?: 'left' | 'center' | 'right'
  w?: number
  h?: number
}) {
  const width = w ?? text.length * 6.4 + 12
  const x0 = align === 'left' ? x : align === 'center' ? x - width / 2 : x - width
  return (
    <g pointerEvents="none">
      <rect x={x0} y={y - h / 2} width={width} height={h} rx={3.5} fill={fill} />
      <text x={x0 + width / 2} y={y + 3.8} textAnchor="middle" className="num text-[11px] font-semibold" fill={color}>
        {text}
      </text>
    </g>
  )
}
