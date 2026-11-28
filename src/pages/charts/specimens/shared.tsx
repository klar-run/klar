import type { ReactNode } from 'react'
import { Card } from '@/components/ui'
import { useMeasure } from '@/lib/use-measure'
import { cn } from '@/lib/cn'

/* Frames shared by the atlas specimens. Kept free of dashboard imports so every
   per-source specimen module can use them without pulling another product in. */

export const MONO = "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, monospace"

/** The kit card every bare chart sits on, so it reads exactly as it does in its dashboard. */
export function Frame({ children, className, center }: { children: ReactNode; className?: string; center?: boolean }) {
  return <Card className={cn('flex h-full flex-col p-6', center && 'justify-center', className)}>{children}</Card>
}

export function Key({ color, children, line, dashed }: { color: string; children: ReactNode; line?: boolean; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {line ? (
        <span className={cn('w-3.5', dashed ? 'border-t-[1.5px] border-dashed' : 'h-[2px] rounded-full')} style={dashed ? { borderColor: color } : { background: color }} />
      ) : (
        <span className="size-2 rounded-[2px]" style={{ background: color }} />
      )}
      {children}
    </span>
  )
}

export function Keys({ children, className, mono }: { children: ReactNode; className?: string; mono?: boolean }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-fg-2', className)} style={mono ? { fontFamily: MONO, fontSize: 11 } : undefined}>
      {children}
    </div>
  )
}

/** A full-width measured box, for kit charts that take a pixel width. */
export function Fill({ height, children }: { height: number; children: (w: number) => ReactNode }) {
  const [ref, { width }] = useMeasure()
  return (
    <div ref={ref} className="w-full" style={{ height }}>
      {width > 0 && children(width)}
    </div>
  )
}
