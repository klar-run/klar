/* oxlint-disable react/only-export-components -- specimen module: exports the render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { ClimateStripes, climateStripesToRows } from '@/components/charts/science/ClimateStripes'
import { FunnelPlot, funnelPlotToRows } from '@/components/charts/science/FunnelPlot'
import { VectorField, vectorFieldToRows } from '@/components/charts/science/VectorField'
import { rowsTable } from './table'
import type { ChartTable } from '../meta'
import { fjordvikTemps, hareLynx, mindfulnessTrials, skagerrakWind, stripeStations, vitaminDTrials } from './science-f-data'

/** The card every science specimen sits on. */
function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-5 flex-1">{children}</div>
    </Card>
  )
}

const BASELINE: [number, number] = [1961, 1990]

function StripesSpecimen() {
  const [variant, setVariant] = useState('stripes')
  const [palette, setPalette] = useState('classic')
  const pal = palette === 'klar' ? 'klar' : 'classic'
  return (
    <Plate
      title="160 years of temperature at Fjordvik"
      subtitle="Annual mean air temperature, 1866–2025 · one stripe per year, against the 1961–1990 mean"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="xs"
            value={palette}
            onChange={setPalette}
            items={[
              { id: 'classic', label: 'Classic' },
              { id: 'klar', label: 'Klar' },
            ]}
          />
          <Segmented
            size="xs"
            value={variant}
            onChange={setVariant}
            items={[
              { id: 'stripes', label: 'Stripes' },
              { id: 'bars', label: 'Bars' },
            ]}
          />
        </div>
      }
    >
      <ClimateStripes data={fjordvikTemps} baseline={BASELINE} variant={variant === 'bars' ? 'bars' : 'stripes'} palette={pal} unit="°C" valueLabel="Mean temperature" height={330} />
      <div className="mt-6 grid gap-2.5 border-t border-border pt-5">
        {stripeStations.map((s) => (
          <div key={s.id} className="grid grid-cols-[92px_1fr] items-center gap-3">
            <div className="leading-tight">
              <div className="text-[12px] font-medium text-fg">{s.label}</div>
              <div className="text-[10.5px] text-fg-3">{s.note}</div>
            </div>
            <ClimateStripes data={s.data} baseline={BASELINE} palette={pal} labels={false} unit="°C" valueLabel="Mean temperature" height={30} ariaLabel={`${s.label} climate stripes, 1866–2025`} />
          </div>
        ))}
      </div>
    </Plate>
  )
}

function FunnelSpecimen() {
  const [set, setSet] = useState('mindfulness')
  const [view, setView] = useState('trimfill')
  const vit = set === 'vitd'
  return (
    <Plate
      title={vit ? 'Vitamin D and respiratory infection' : 'School mindfulness programmes and anxiety'}
      subtitle={
        vit
          ? `${vitaminDTrials.length} placebo-controlled trials · odds ratio of at least one infection · registered and reported in full`
          : `${mindfulnessTrials.length} randomised trials, Nordic schools 2009–2024 · standardised mean difference at follow-up`
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="xs"
            value={view}
            onChange={setView}
            items={[
              { id: 'pseudo', label: 'Funnel' },
              { id: 'contours', label: 'Contours' },
              { id: 'trimfill', label: 'Trim & fill' },
            ]}
          />
          <Segmented
            size="xs"
            value={set}
            onChange={setSet}
            items={[
              { id: 'mindfulness', label: 'SMD' },
              { id: 'vitd', label: 'Odds ratio' },
            ]}
          />
        </div>
      }
    >
      {vit ? (
        <FunnelPlot
          studies={vitaminDTrials}
          measure="Odds ratio"
          log
          view={view === 'contours' ? 'contours' : 'pseudo'}
          trimFill={view === 'trimfill'}
          favours={['Favours vitamin D', 'Favours placebo']}
          height={540}
        />
      ) : (
        <FunnelPlot
          studies={mindfulnessTrials}
          measure="SMD"
          view={view === 'contours' ? 'contours' : 'pseudo'}
          trimFill={view === 'trimfill'}
          favours={['Favours control', 'Favours programme']}
          height={540}
        />
      )}
    </Plate>
  )
}

function VectorSpecimen() {
  const [set, setSet] = useState('wind')
  const [mode, setMode] = useState('streamlines')
  const m = mode === 'arrows' ? 'arrows' : mode === 'both' ? 'both' : 'streamlines'
  const lv = set === 'lv'
  return (
    <Plate
      title={lv ? 'Mountain hare and lynx, a predator–prey cycle' : 'Wind around a deepening low over the Skagerrak'}
      subtitle={
        lv
          ? 'Lotka–Volterra phase portrait · every orbit is one boom-and-bust cycle around the coexistence point'
          : '10 m wind, model analysis 12 UTC 14 Oct · 25 km grid · km from the Fjordvik buoy'
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="xs"
            value={mode}
            onChange={setMode}
            items={[
              { id: 'streamlines', label: 'Streamlines' },
              { id: 'arrows', label: 'Arrows' },
              { id: 'both', label: 'Both' },
            ]}
          />
          <Segmented
            size="xs"
            value={set}
            onChange={setSet}
            items={[
              { id: 'wind', label: 'Wind' },
              { id: 'lv', label: 'Phase portrait' },
            ]}
          />
        </div>
      }
    >
      {lv ? (
        <VectorField
          field={hareLynx}
          xDomain={[0, 90]}
          yDomain={[0, 52]}
          mode={m}
          fixedPoints
          separation={15}
          xLabel="Hares (thousands)"
          yLabel="Lynx (hundreds)"
          xName="Hares"
          yName="Lynx"
          unit="/yr"
          height={540}
        />
      ) : (
        <VectorField
          field={skagerrakWind}
          mode={m}
          aspect="equal"
          direction="compass"
          separation={14}
          xLabel="km east"
          yLabel="km north"
          xName="East"
          yName="North"
          formatX={(v) => `${Math.round(v)} km`}
          formatY={(v) => `${Math.round(v)} km`}
          unit="m/s"
          height={600}
        />
      )}
    </Plate>
  )
}

/** Atlas id → specimen. Metadata is in ./science-f.meta.ts. */
export const scienceFRenders: Record<string, () => ReactNode> = {
  'sci-climate-stripes': StripesSpecimen,
  'sci-funnel-plot': FunnelSpecimen,
  'sci-vector-field': VectorSpecimen,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const scienceFTables: Record<string, ChartTable> = {
  'sci-climate-stripes': rowsTable(() => climateStripesToRows(fjordvikTemps, BASELINE)),
  'sci-funnel-plot': rowsTable(() => funnelPlotToRows(mindfulnessTrials)),
  'sci-vector-field': rowsTable(() => vectorFieldToRows(skagerrakWind)),
}
