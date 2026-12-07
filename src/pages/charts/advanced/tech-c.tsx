/* oxlint-disable react/only-export-components -- specimen module: exports the atlas render and table maps beside its specimens */
import { useState, type ReactNode } from 'react'
import { Card, CardHeader, Segmented } from '@/components/ui'
import { AdjacencyMatrix, adjacencyMatrixToRows, type MatrixOrder } from '@/components/charts/tech/AdjacencyMatrix'
import { ArcDiagram, arcDiagramToRows, type ArcOrder } from '@/components/charts/tech/ArcDiagram'
import type { ChartTable } from '../meta'
import { rowsTable } from './table'
import { pkgGroups, pkgImports, pkgKinds, pkgLinks, pkgNodes, svcGroups, svcLinks, svcNodes } from './tech-c-data'

function Plate({ title, subtitle, action, children }: { title: ReactNode; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col p-6">
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="mt-6 flex flex-1 flex-col justify-center">{children}</div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Specimens                                                         */
/* ------------------------------------------------------------------ */

function SpecAdjacency() {
  const [order, setOrder] = useState<MatrixOrder>('cluster')
  return (
    <Plate
      title="Who calls whom in Fjordvik Commerce"
      subtitle="20 services, 54 call paths · requests per minute at the evening peak, Nov 2026 · rows call columns"
      action={
        <Segmented
          size="xs"
          value={order}
          onChange={(v) => setOrder(v as MatrixOrder)}
          items={[
            { id: 'cluster', label: 'Cluster' },
            { id: 'group', label: 'Group' },
            { id: 'degree', label: 'Traffic' },
            { id: 'name', label: 'Name' },
          ]}
        />
      }
    >
      <AdjacencyMatrix nodes={svcNodes} links={svcLinks} groups={svcGroups} order={order} unit=" req/min" height={560} />
    </Plate>
  )
}

function SpecArc() {
  const [order, setOrder] = useState<ArcOrder>('group')
  const [set, setSet] = useState('both')
  const both = set === 'both'
  return (
    <Plate
      title="How the Fjordvik monorepo hangs together"
      subtitle={
        both
          ? '20 packages · imports above (width = import statements), packages changed in the same pull request below (last 90 days)'
          : '20 packages · arcs are imports, width = import statements · tooling sits alone: nothing imports it at runtime'
      }
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented size="xs" value={set} onChange={setSet} items={[{ id: 'imports', label: 'Imports' }, { id: 'both', label: '+ Co-change' }]} />
          <Segmented
            size="xs"
            value={order}
            onChange={(v) => setOrder(v as ArcOrder)}
            items={[
              { id: 'group', label: 'Group' },
              { id: 'degree', label: 'Degree' },
              { id: 'name', label: 'Name' },
            ]}
          />
        </div>
      }
    >
      <ArcDiagram nodes={pkgNodes} links={both ? pkgLinks : pkgImports} groups={pkgGroups} kinds={both ? pkgKinds : pkgKinds.slice(0, 1)} order={order} height={both ? 460 : 400} />
    </Plate>
  )
}

/* ------------------------------------------------------------------ */
/*  Atlas entries                                                     */
/* ------------------------------------------------------------------ */

/** Atlas id → specimen. Metadata is in ./tech-c.meta.ts. */
export const techCRenders: Record<string, () => ReactNode> = {
  'tech-adjacency-matrix': SpecAdjacency,
  'tech-arc-diagram': SpecArc,
}

/** Atlas id → the specimen's data as rows, for the data table and CSV. */
export const techCTables: Record<string, ChartTable> = {
  'tech-adjacency-matrix': rowsTable(() => adjacencyMatrixToRows(svcNodes, svcLinks)),
  'tech-arc-diagram': rowsTable(() => arcDiagramToRows(pkgNodes, pkgLinks)),
}
