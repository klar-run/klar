/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { VarianceChart, varianceChartToRows } from '@/components/charts/bi/VarianceChart'
import { TornadoChart, tornadoChartToRows } from '@/components/charts/bi/TornadoChart'
import { QuadrantMatrix, bcgLabels, effortImpact, quadrantMatrixToRows } from '@/components/charts/bi/QuadrantMatrix'
import { DecompositionTree, decompositionTreeToRows } from '@/components/charts/bi/DecompositionTree'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { expansionSensitivity, initiatives, initiativeTeams, netSalesByMonth, netSalesByUnit, opexByLine, portfolio, portfolioUnits, revenueDims, revenueFacts, revenuePath } from './bi-c-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

const eurM = (v: number) => v.toFixed(2)

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecVariance() {
  const [view, setView] = useState('months')
  const [cmp, setCmp] = useState('plan')
  const data = view === 'months' ? netSalesByMonth : view === 'units' ? netSalesByUnit : opexByLine
  const subtitle =
    view === 'months'
      ? 'FY2026 net sales, €M · actuals Jan–Sep, forecast Oct–Dec (hatched) · variance pinned to its own axis'
      : view === 'units'
        ? 'Net sales by business unit, €M · year to date Jan–Sep 2026'
        : 'Operating expenses, €M · year to date · cost lines, so an underspend is favourable'
  return (
    <Plate
      title={view === 'opex' ? 'Opex against plan and prior year' : 'Net sales against plan and prior year'}
      subtitle={subtitle}
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented size="xs" value={cmp} onChange={setCmp} items={[{ id: 'plan', label: 'ΔPL' }, { id: 'prior', label: 'ΔPY' }]} />
          <Segmented
            size="xs"
            value={view}
            onChange={setView}
            items={[
              { id: 'months', label: 'Months' },
              { id: 'units', label: 'Business units' },
              { id: 'opex', label: 'Opex' },
            ]}
          />
        </div>
      }
    >
      <VarianceChart
        data={data}
        orientation={view === 'months' ? 'vertical' : 'horizontal'}
        compare={cmp as 'plan' | 'prior'}
        totalLabel={view === 'months' ? 'FY' : 'Total'}
        format={eurM}
        unit="€M"
        height={view === 'months' ? 460 : 400}
      />
    </Plate>
  )
}

function SpecTornado() {
  const [mode, setMode] = useState('tornado')
  const s = expansionSensitivity
  return (
    <Plate
      title="What moves the Nordic expansion NPV"
      subtitle={`5-year NPV of the SaaS expansion, base case €${(s.base / 1e6).toFixed(1)}M · each input moved alone across its planning range`}
      action={<Segmented size="xs" value={mode} onChange={setMode} items={[{ id: 'tornado', label: 'Tornado' }, { id: 'spider', label: 'Spider' }]} />}
    >
      <TornadoChart rows={s.rows} base={s.base} mode={mode as 'tornado' | 'spider'} resultLabel="NPV" format={(v) => `€${(v / 1e6).toFixed(1)}M`} height={mode === 'spider' ? 470 : undefined} />
    </Plate>
  )
}

function SpecQuadrant() {
  const [set, setSet] = useState('bcg')
  const bcg = set === 'bcg'
  return (
    <Plate
      title={bcg ? 'Norrsken Home portfolio, growth vs share' : 'H1 2027 initiatives, effort vs impact'}
      subtitle={
        bcg
          ? 'Relative market share (log) against market growth, 2026 · bubble area is revenue, €280M in all · arrows from 2025'
          : 'Effort in person-weeks against annual impact, €k · bubble area is accounts reached · split at the medians'
      }
      action={<Segmented size="xs" value={set} onChange={setSet} items={[{ id: 'bcg', label: 'BCG' }, { id: 'effort', label: 'Effort–impact' }]} />}
    >
      {bcg ? (
        <QuadrantMatrix
          data={portfolio}
          categories={portfolioUnits}
          zones={bcgLabels}
          xThreshold={1}
          yThreshold={10}
          xLog
          xReverse
          xLabel="Relative market share"
          yLabel="Market growth"
          sizeLabel="Revenue"
          xFormat={(v) => `${+v.toFixed(2)}×`}
          yFormat={(v) => `${+v.toFixed(1)}%`}
          sizeFormat={(v) => `€${v}M`}
          priorLabel="2025"
          height={540}
        />
      ) : (
        <QuadrantMatrix
          data={initiatives}
          categories={initiativeTeams}
          zones={effortImpact}
          xLabel="Effort, person-weeks"
          yLabel="Impact, €k a year"
          sizeLabel="Reach"
          xFormat={(v) => `${+v.toFixed(1)}`}
          yFormat={(v) => (v >= 1000 ? `€${+(v / 1000).toFixed(2)}M` : `€${Math.round(v)}k`)}
          sizeFormat={(v) => `${v}k accounts`}
          height={540}
        />
      )}
    </Plate>
  )
}

function SpecDecomposition() {
  const [mode, setMode] = useState('next')
  return (
    <Plate
      title="Where FY2026 revenue comes from"
      subtitle="€48.6M by region, channel, product line and segment · click a member to expand it, or pick a column’s dimension"
      action={
        <Segmented
          size="xs"
          value={mode}
          onChange={setMode}
          items={[
            { id: 'next', label: 'Next dimension' },
            { id: 'ai-high', label: 'AI split: high' },
            { id: 'ai-low', label: 'AI split: low' },
          ]}
        />
      }
    >
      <DecompositionTree
        key={mode}
        rows={revenueFacts}
        measure="revenue"
        measureLabel="Revenue"
        dimensions={revenueDims}
        path={revenuePath}
        expandBy={mode as 'next' | 'ai-high' | 'ai-low'}
        format={(v) => `€${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2)}M`}
        height={500}
      />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./bi-c.meta.ts. */
export const biCRenders: Record<string, () => ReactNode> = {
  'bi-variance': SpecVariance,
  'bi-tornado': SpecTornado,
  'bi-quadrant': SpecQuadrant,
  'bi-decomposition-tree': SpecDecomposition,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const biCTables: Record<string, ChartTable> = {
  'bi-variance': rowsTable(() => varianceChartToRows(netSalesByMonth)),
  'bi-tornado': rowsTable(() => tornadoChartToRows(expansionSensitivity.rows, expansionSensitivity.base)),
  'bi-quadrant': rowsTable(() => quadrantMatrixToRows(portfolio, { xThreshold: 1, yThreshold: 10, xLog: true, zones: bcgLabels })),
  'bi-decomposition-tree': rowsTable(() => decompositionTreeToRows(revenueFacts, 'revenue', revenuePath)),
}
