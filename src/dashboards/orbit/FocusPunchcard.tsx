import { useState } from 'react'
import { cn } from '@/lib/cn'
import { seeded } from '@/lib/format'
import { FOCUS_RING, useChartHover } from '@/components/charts/basic/util-a'
import { ChartDataTable } from '@/components/charts/a11y'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const hours = Array.from({ length: 12 }, (_, i) => i + 8) // 8am – 7pm

/** The fixed demo grid: intensity 0–1 per weekday (rows) × hour (columns, 8am–7pm). */
function buildGrid(): number[][] {
  const rnd = seeded(14)
  return days.map((_, d) =>
    hours.map((h) => {
      const morning = h >= 9 && h <= 11 ? 0.55 : 0
      const lunch = h === 12 || h === 13 ? -0.35 : 0
      const meetingWed = d === 2 && h >= 14 ? -0.4 : 0
      return Math.max(0, Math.min(1, 0.25 + morning + lunch + meetingWed + rnd() * 0.45))
    }),
  )
}

/** Flat rows (one per weekday × hour) for CSV export; focus hours = intensity × 4. */
// oxlint-disable-next-line react/only-export-components -- CSV helper ships next to its chart
export function focusPunchcardToRows(grid: readonly (readonly number[])[] = buildGrid()): Record<string, unknown>[] {
  return grid.flatMap((row, d) => row.map((v, h) => ({ day: days[d], hour: `${hours[h]}:00`, focusHours: +(v * 4).toFixed(1) })))
}

/**
 * Weekday × hour punchcard: bubble size and colour = focus intensity.
 *
 * HTML grid (no SVG). Hover or tap a bubble for its readout (a tap sticks); focus
 * the grid and use ↑/↓ for days, ←/→ for hours, Esc clears. Comfortable up to 7 × 24 cells.
 */
export function FocusPunchcard({ className, ariaLabel = 'Focus time by weekday and hour' }: { className?: string; ariaLabel?: string }) {
  const grid = buildGrid()
  const [hoverPtr, setHover] = useState<[number, number] | null>(null)
  const nav = useChartHover(days.length, { axis: 'y', cross: hours.length })
  const hover: [number, number] | null = hoverPtr ?? (nav.key ? [nav.key.i, nav.key.j] : null)
  return (
    <div className={cn('relative', className)}>
      <div
        className={cn('grid items-center gap-y-1.5', FOCUS_RING)}
        role="group"
        aria-label={`${ariaLabel}. Use arrow keys to read hours.`}
        tabIndex={nav.bind.tabIndex}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && hover != null) e.stopPropagation()
          setHover(null)
          nav.bind.onKeyDown(e)
        }}
        onBlur={() => {
          nav.bind.onBlur()
          setHover(null)
        }}
        onPointerDown={(e) => nav.bind.onPointerDown(e)}
        onPointerMove={(e) => nav.bind.onPointerMove(e)}
        style={{ gridTemplateColumns: `36px repeat(${hours.length}, minmax(0,1fr))`, touchAction: 'pan-y' }}
      >
        {grid.map((row, d) => (
          <Row key={d} label={days[d]}>
            {row.map((v, h) => {
              const on = hover?.[0] === d && hover?.[1] === h
              const size = 4 + v * 12
              return (
                <span
                  key={h}
                  className="grid h-6 place-items-center"
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover([d, h])}
                  onPointerDown={() => setHover([d, h])}
                  onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
                >
                  <span
                    className="rounded-full transition-transform duration-150"
                    style={{
                      width: size,
                      height: size,
                      transform: on ? 'scale(1.25)' : undefined,
                      background:
                        v > 0.7
                          ? 'var(--blue)'
                          : v > 0.45
                            ? 'color-mix(in oklab, var(--blue) 60%, var(--surface-3))'
                            : 'color-mix(in oklab, var(--blue) 22%, var(--surface-3))',
                      boxShadow: v > 0.7 ? '0 0 12px -2px color-mix(in oklab, var(--blue) 70%, transparent)' : undefined,
                    }}
                  />
                </span>
              )
            })}
          </Row>
        ))}
        <span />
        {hours.map((h) => (
          <span key={h} className="num text-center text-[10.5px] text-fg-3">
            {h % 3 === 0 ? (h > 12 ? `${h - 12}p` : `${h}${h === 12 ? 'p' : 'a'}`) : ''}
          </span>
        ))}
      </div>
      {hover && (
        <div aria-live="polite" className="pointer-events-none absolute -top-9 right-0 rounded-lg border border-border bg-surface px-2.5 py-1 text-[12px] shadow-pop">
          <span className="text-fg-3">{days[hover[0]]} {hours[hover[1]]}:00</span>{' '}
          <span className="num font-semibold">{(grid[hover[0]][hover[1]] * 4).toFixed(1)}h focus</span>
        </div>
      )}
      <ChartDataTable
        caption={ariaLabel}
        columns={[
          { key: 'day', label: 'Day' },
          { key: 'hour', label: 'Hour', align: 'left' },
          { key: 'focusHours', label: 'Focus hours' },
        ]}
        rows={focusPunchcardToRows(grid)}
      />
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="text-[11.5px] text-fg-3">{label}</span>
      {children}
    </>
  )
}
