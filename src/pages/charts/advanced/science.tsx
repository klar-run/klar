import { useMemo, useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import {
  ForestPlot,
  HexbinDensity,
  HistogramDensity,
  KaplanMeier,
  ParallelCoordinates,
  Raincloud,
  RegressionScatter,
  Spectrogram,
  type ParallelAxis,
} from '@/components/charts/science'
import { forestPlotToRows } from '@/components/charts/science/ForestPlot'
import { hexbinDensityToRows } from '@/components/charts/science/HexbinDensity'
import { histogramDensityToRows } from '@/components/charts/science/HistogramDensity'
import { kaplanMeierToRows } from '@/components/charts/science/KaplanMeier'
import { parallelCoordinatesToRows } from '@/components/charts/science/ParallelCoordinates'
import { raincloudToRows } from '@/components/charts/science/Raincloud'
import { regressionScatterToRows } from '@/components/charts/science/RegressionScatter'
import { spectrogramToRows } from '@/components/charts/science/Spectrogram'
import { rowsTable } from './table'
import type { ChartEntry, ChartTable } from '../meta'
import { scienceMeta } from './science.meta'
import {
  alloyClasses,
  alloyRows,
  capTrials,
  cmdStars,
  leafGroups,
  leafPoints,
  pvtGroups,
  rotorSpectrogram,
  survivalArms,
  systolic,
} from './science-data'

const alloyAxes: ParallelAxis[] = [
  { key: 'cr', label: 'Chromium', unit: 'wt%' },
  { key: 'ni', label: 'Nickel', unit: 'wt%' },
  { key: 'mo', label: 'Molybdenum', unit: 'wt%' },
  { key: 'pren', label: 'PREN', unit: 'Cr + 3.3Mo + 16N' },
  { key: 'ys', label: 'Yield strength', unit: 'MPa', format: (v) => String(Math.round(v)) },
  { key: 'hv', label: 'Hardness', unit: 'HV10', format: (v) => String(Math.round(v)) },
  { key: 'el', label: 'Elongation', unit: '% at break' },
]

/** The card every science specimen sits on. */
function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-5 flex-1">{children}</div>
    </Card>
  )
}

const ms = (v: number) => String(Math.round(v))

function RaincloudSpecimen() {
  const [scale, setScale] = useState<'shared' | 'group'>('shared')
  return (
    <Plate
      title="Reaction time under sleep restriction"
      subtitle="Psychomotor vigilance task · mean RT per participant"
      action={
        <Segmented
          size="xs"
          value={scale}
          onChange={(v) => setScale(v as 'shared' | 'group')}
          items={[
            { id: 'shared', label: 'Shared density' },
            { id: 'group', label: 'Per group' },
          ]}
        />
      }
    >
      <Raincloud groups={pvtGroups} height={384} axisLabel="Mean reaction time (ms)" format={ms} densityScale={scale} domain={[200, 600]} reference={{ value: 300, label: 'Lapse-risk threshold 300 ms' }} />
    </Plate>
  )
}

function HistogramSpecimen() {
  const [fit, setFit] = useState('both')
  return (
    <Plate
      title="Systolic blood pressure"
      subtitle="Adults aged 40–69 · mean of three seated readings · n = 3,200"
      action={
        <Segmented
          size="xs"
          value={fit}
          onChange={setFit}
          items={[
            { id: 'both', label: 'KDE + normal' },
            { id: 'kde', label: 'KDE only' },
          ]}
        />
      }
    >
      <HistogramDensity values={systolic} height={384} bins={48} domain={[80, 200]} axisLabel="Systolic BP (mmHg)" unit="mmHg" showNormal={fit === 'both'} />
    </Plate>
  )
}

function RegressionSpecimen() {
  const [band, setBand] = useState('ci')
  return (
    <Plate
      title="Leaf nitrogen and photosynthetic capacity"
      subtitle="132 woody species across three biomes · light-saturated rate"
      action={
        <Segmented
          size="xs"
          value={band}
          onChange={setBand}
          items={[
            { id: 'ci', label: '95% CI' },
            { id: 'pi', label: '+ prediction' },
          ]}
        />
      }
    >
      <RegressionScatter
        points={leafPoints}
        groups={leafGroups}
        height={420}
        xLabel="Leaf nitrogen (% dry mass)"
        yLabel="Aₘₐₓ (µmol CO₂ m⁻² s⁻¹)"
        xSymbol="N"
        ySymbol="A"
        showPI={band === 'pi'}
      />
    </Plate>
  )
}

function HexbinSpecimen() {
  const [scale, setScale] = useState<'log' | 'linear'>('log')
  return (
    <Plate
      title="Colour–magnitude diagram"
      subtitle="8,200 stars within 200 pc · Gaia-like photometry"
      action={
        <Segmented
          size="xs"
          value={scale}
          onChange={(v) => setScale(v as 'log' | 'linear')}
          items={[
            { id: 'log', label: 'Log count' },
            { id: 'linear', label: 'Linear' },
          ]}
        />
      }
    >
      <HexbinDensity
        points={cmdStars}
        height={420}
        radius={6}
        xDomain={[-0.5, 3.6]}
        yDomain={[-2, 16]}
        invertY
        scale={scale}
        xLabel="Colour BP − RP (mag)"
        yLabel="Absolute magnitude, G band (mag)"
        xName="BP − RP"
        yName="Abs. magnitude G"
        countLabel="Stars per bin"
        labels={[
          { x: 2.2, y: 8.1, text: 'Main sequence', anchor: 'start' },
          { x: 1.02, y: 0.55, text: 'Red clump', anchor: 'end' },
          { x: 1.62, y: 1.9, text: 'Giant branch', anchor: 'start' },
          { x: 0.15, y: 14.6, text: 'White dwarfs', anchor: 'middle' },
        ]}
      />
    </Plate>
  )
}

function ParallelSpecimen() {
  const [by, setBy] = useState('grade')
  return (
    <Plate
      title="Stainless steel heats"
      subtitle="152 production heats · composition (wt%), pitting resistance and mechanical tests · pre-filtered to PREN ≥ 25"
      action={
        <Segmented
          size="xs"
          value={by}
          onChange={setBy}
          items={[
            { id: 'grade', label: 'Colour by grade' },
            { id: 'pren', label: 'By PREN' },
          ]}
        />
      }
    >
      <ParallelCoordinates
        rows={alloyRows}
        height={430}
        classKey="cls"
        classes={alloyClasses}
        colorBy={by === 'pren' ? 'pren' : undefined}
        labelKey="heat"
        initialBrushes={{ pren: [25, 42] }}
        axes={alloyAxes}
      />
    </Plate>
  )
}

function KaplanMeierSpecimen() {
  const [ci, setCi] = useState('on')
  return (
    <Plate
      title="Overall survival, VELA-3"
      subtitle="Randomised 1:1:1 · 504 patients · data cut-off at month 50"
      action={
        <Segmented
          size="xs"
          value={ci}
          onChange={setCi}
          items={[
            { id: 'on', label: '95% CI' },
            { id: 'off', label: 'Curves only' },
          ]}
        />
      }
    >
      <KaplanMeier arms={survivalArms} height={540} xMax={48} tickEvery={6} showCI={ci === 'on'} />
    </Plate>
  )
}

function ForestSpecimen() {
  const [model, setModel] = useState<'random' | 'fixed'>('random')
  return (
    <Plate
      title="Corticosteroids in severe pneumonia"
      subtitle="9 randomised trials · 30-day all-cause mortality · risk ratio"
      action={
        <Segmented
          size="xs"
          value={model}
          onChange={(v) => setModel(v as 'random' | 'fixed')}
          items={[
            { id: 'random', label: 'Random' },
            { id: 'fixed', label: 'Fixed' },
          ]}
        />
      }
    >
      <ForestPlot studies={capTrials} measure="RR" model={model} favours={['Favours steroids', 'Favours placebo']} domain={[0.2, 5]} height={540} />
    </Plate>
  )
}

function SpectrogramSpecimen() {
  const [scale, setScale] = useState('lin')
  const data = useMemo(() => rotorSpectrogram(), [])
  return (
    <Plate
      title="Rotor run-up, accelerometer channel 2"
      subtitle="16 kHz sampling · Hann window 1024, hop 192 · power spectral density"
      action={
        <Segmented
          size="xs"
          value={scale}
          onChange={setScale}
          items={[
            { id: 'lin', label: 'Linear Hz' },
            { id: 'log', label: 'Log Hz' },
          ]}
        />
      }
    >
      <Spectrogram
        data={data}
        height={400}
        logFreq={scale === 'log'}
        fMax={scale === 'log' ? 8000 : 7000}
        bands={[
          { axis: 'time', from: 0.6, to: 4.2, label: 'Run-up 140 → 1,150 Hz' },
          { axis: 'freq', from: 3000, to: 3400, label: 'Housing resonance' },
        ]}
        labels={[
          { t: 5.55, f: 1150, text: 'f₀' },
          { t: 5.55, f: 2300, text: '2f₀' },
          { t: 5.55, f: 3450 + (scale === 'log' ? 0 : 120), text: '3f₀' },
          { t: 5.55, f: 4600, text: '4f₀' },
          { t: 2.35, f: scale === 'log' ? 5600 : 6300, text: 'Impact' },
          { t: 5.1, f: scale === 'log' ? 5600 : 6300, text: 'Impact' },
          ...(scale === 'log' ? [{ t: 1.2, f: 62, text: 'Mains hum 50 Hz' }] : []),
        ]}
      />
    </Plate>
  )
}

/** Atlas entries for the science collection (src/components/charts/science). */
/** Atlas id → specimen. Metadata is in ./science.meta.ts. */
export const scienceRenders: Record<string, () => ReactNode> = {
  'sci-spectrogram': SpectrogramSpecimen,
  'sci-raincloud': RaincloudSpecimen,
  'sci-histogram-density': HistogramSpecimen,
  'sci-kaplan-meier': KaplanMeierSpecimen,
  'sci-forest-plot': ForestSpecimen,
  'sci-regression-scatter': RegressionSpecimen,
  'sci-hexbin': HexbinSpecimen,
  'sci-parallel-coordinates': ParallelSpecimen,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const scienceTables: Record<string, ChartTable> = {
  'sci-spectrogram': rowsTable(() => spectrogramToRows(rotorSpectrogram(), { maxFrames: 120 })),
  'sci-raincloud': rowsTable(() => raincloudToRows(pvtGroups)),
  'sci-histogram-density': rowsTable(() => histogramDensityToRows(systolic, { bins: 48, domain: [80, 200] })),
  'sci-kaplan-meier': rowsTable(() => kaplanMeierToRows(survivalArms, { tickEvery: 6, xMax: 48 })),
  'sci-forest-plot': rowsTable(() => forestPlotToRows(capTrials)),
  'sci-regression-scatter': rowsTable(() => regressionScatterToRows(leafPoints, leafGroups)),
  'sci-hexbin': rowsTable(() => hexbinDensityToRows(cmdStars)),
  'sci-parallel-coordinates': rowsTable(() => parallelCoordinatesToRows(alloyAxes, alloyRows, { labelKey: 'heat', classKey: 'cls' })),
}

/** Full entries (metadata + render), for code that wants the whole catalog. */
export const scienceCharts: ChartEntry[] = scienceMeta.map((m) => ({ ...m, render: scienceRenders[m.id], table: scienceTables[m.id] }))
