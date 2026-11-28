/* The live board: real components, drawn twice (light under dark's clip) for the wipe. */
import { memo, useMemo } from 'react'
import { ThemeScope } from '@/components/ThemeScope'
import { LineChart } from '@/components/charts/basic'
import { DotMatrix } from '@/components/charts/matrix'
import { Gauge } from '@/components/charts/radial'
import { Card, CardHeader } from '@/components/ui'
import { series } from '@/lib/format'
import { months, regions } from './data'
import type { Locale } from './locales'

const daily = series(84, { seed: 9, base: 120, spread: 90, smooth: 0.35 })

const Content = memo(function Content({ locale }: { locale: Locale }) {
  const data = useMemo(
    () => regions.map((r) => ({ ...r, values: r.values.map((v) => Math.round(v * locale.rate)) })),
    [locale.rate],
  )
  const total = regions.reduce((s, r) => s + r.values.reduce((a, b) => a + b, 0), 0) * locale.rate
  const money = new Intl.NumberFormat(locale.id, { style: 'currency', currency: locale.currency, notation: 'compact', maximumFractionDigits: 1 })
  const pct = new Intl.NumberFormat(locale.id, { style: 'percent' })
  const date = new Intl.DateTimeFormat(locale.id, { month: 'long', year: 'numeric', timeZone: 'UTC' })

  return (
    <div className="grid gap-3 p-3 sm:gap-4 sm:p-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
      <Card className="flex min-w-0 flex-col p-5 sm:p-6">
        <CardHeader title="Net revenue by region" subtitle={`${date.format(months[0])} – ${date.format(months[11])} · ${money.format(total)}`} />
        <LineChart
          className="mt-4"
          x={months}
          series={data}
          unit="currency"
          locale={locale.id}
          currency={locale.currency}
          curve="smooth"
          height={300}
          ariaLabel="Net revenue by region"
        />
      </Card>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-1">
        <Card className="flex min-w-0 flex-col p-5 sm:p-6">
          <CardHeader title="Annual target" subtitle="Booked so far" />
          <div className="mt-3 grid flex-1 place-items-center">
            <Gauge value={0.68} size={210} colors={['color-mix(in oklab, var(--accent) 30%, var(--surface))', 'var(--accent)']}>
              <div className="text-center">
                <div className="text-[30px] leading-none font-semibold tracking-[-0.03em] text-fg tabular-nums">{pct.format(0.68)}</div>
                <div className="mt-1.5 text-[12.5px] text-fg-3">{money.format(2_840_000 * locale.rate)}</div>
              </div>
            </Gauge>
          </div>
        </Card>
        <Card className="flex min-w-0 flex-col p-5 sm:p-6">
          <CardHeader title="Orders per day" subtitle="Last twelve weeks" />
          <DotMatrix className="mt-4" values={daily} rows={9} height={118} color="var(--accent)" highlight={[61, 83]} />
        </Card>
      </div>
    </div>
  )
})

export default function Board({ accent, locale, pos }: { accent: string; locale: Locale; pos: number }) {
  return (
    <div className="relative">
      <ThemeScope theme="dark" accent={accent} className="bg-[#ebebee] dark:bg-[#111113]">
        <Content locale={locale} />
      </ThemeScope>
      <ThemeScope
        theme="light"
        accent={accent}
        className="absolute inset-0 bg-[#ebebee] dark:bg-[#111113]"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      >
        <Content locale={locale} />
      </ThemeScope>
    </div>
  )
}
