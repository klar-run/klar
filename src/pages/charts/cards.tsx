/* Cards that name a chart without drawing it live: a glyph, a name, where it lives. */
import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'
import type { ChartMeta } from './meta'
import { chartPath, kindById, useModel } from './atlas'
import { Glyph } from './glyphs'
import { ALink, Tag } from './ui'

/** A small plate with the chart's glyph and its name underneath. Links to the chart. */
export function GlyphTile({ chart, accent, className }: { chart: ChartMeta; accent: string; className?: string }) {
  return (
    <ALink to={chartPath(chart.id)} className={cn('group/tile flex min-w-0 flex-col gap-2', className)} style={{ '--g': accent } as CSSProperties}>
      <span className="grid aspect-[3/2] place-items-center rounded-xl bg-(--a-hover) text-(--a-fg) ring-1 ring-transparent transition-[box-shadow,background-color] duration-200 group-hover/tile:bg-(--a-raise-2) group-hover/tile:ring-(--a-line-2)">
        <Glyph chart={chart} className="w-[62%] max-w-[104px] transition-transform duration-300 group-hover/tile:scale-[1.06]" />
      </span>
      <span className="truncate px-0.5 text-[12.5px] leading-tight text-(--a-2) transition-colors group-hover/tile:text-(--a-fg)">{chart.name}</span>
    </ALink>
  )
}

/** A result or a related chart: glyph, name, one line, where it belongs. */
export function ChartCard({ chart, tags = 0, className }: { chart: ChartMeta; tags?: number; className?: string }) {
  const model = useModel()
  const set = model.setOf(chart)
  return (
    <article className={cn('group/card relative flex min-w-0 gap-4 rounded-2xl bg-(--a-raise) p-3.5 ring-1 ring-(--a-line) transition-shadow duration-200 hover:ring-(--a-line-2)', className)} style={{ '--g': set.accent } as CSSProperties}>
      <span className="grid h-[76px] w-[104px] shrink-0 place-items-center rounded-xl bg-(--a-hover) text-(--a-fg)">
        <Glyph chart={chart} className="w-[70px]" />
      </span>
      <div className="min-w-0 flex-1 py-0.5">
        <h3 className="truncate font-display text-[17px] leading-snug font-semibold tracking-[-0.025em]">
          <ALink to={chartPath(chart.id)} className="after:absolute after:inset-0 after:rounded-2xl">
            {chart.name}
          </ALink>
        </h3>
        <p className="mt-0.5 flex items-center gap-2 text-[12.5px] text-(--a-3)">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full" style={{ background: set.accent }} />
            {set.label}
          </span>
          <span className="h-2.5 w-px bg-(--a-line-2)" />
          {kindById.get(chart.kind)!.label}
        </p>
        <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-[1.45] text-(--a-2)">{chart.description}</p>
        {tags > 0 && chart.tags && (
          <div className="relative z-10 mt-2.5 flex flex-wrap gap-1.5">
            {chart.tags.slice(0, tags).map((t) => (
              <Tag key={t} tag={t} />
            ))}
          </div>
        )}
      </div>
    </article>
  )
}
