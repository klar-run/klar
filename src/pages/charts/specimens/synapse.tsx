import type { ReactNode } from 'react'
import { useState } from 'react'
import { cn } from '@/lib/cn'
import { Streamgraph } from '@/dashboards/synapse/Streamgraph'
import { LatencyFan } from '@/dashboards/synapse/LatencyFan'
import { TraceWaterfall } from '@/dashboards/synapse/TraceWaterfall'
import { EvalRadar, radarColors } from '@/dashboards/synapse/EvalRadar'
import { KpiStrip as SynapseKpis, UsageHeatmap } from '@/dashboards/synapse/panels'
import { models, serviceColor } from '@/dashboards/synapse/data'
import { Frame, Key, Keys } from './shared'

export function SpecStreamgraph() {
  const [focus, setFocus] = useState<string | null>(null)
  return (
    <Frame>
      <Keys mono className="mb-4">
        {models.map((m) => (
          <button
            key={m.id}
            type="button"
            onMouseEnter={() => setFocus(m.id)}
            onMouseLeave={() => setFocus(null)}
            className={cn('inline-flex items-center gap-1.5 transition-opacity', focus && focus !== m.id && 'opacity-40')}
          >
            <span className="h-2.5 w-1 rounded-full" style={{ background: m.color }} />
            {m.label}
            <span className="text-fg-3">{Math.round(m.share * 100)}%</span>
          </button>
        ))}
      </Keys>
      <Streamgraph height={292} focus={focus} onFocus={setFocus} />
    </Frame>
  )
}

export function SpecLatencyFan() {
  return (
    <Frame>
      <Keys mono className="mb-3">
        <Key color="var(--fg)" line>
          p50
        </Key>
        {[
          ['p50–75', 62],
          ['p75–90', 38],
          ['p90–99', 20],
        ].map(([l, o]) => (
          <Key key={l} color={`color-mix(in oklab, var(--accent) ${o}%, transparent)`}>
            {l}
          </Key>
        ))}
        <Key color="var(--amber)" line dashed>
          SLO 2.5s
        </Key>
      </Keys>
      <LatencyFan height={290} />
    </Frame>
  )
}

export function SpecTraceWaterfall() {
  const legend = [
    ['gateway', 'Gateway'],
    ['auth', 'Auth'],
    ['retrieval', 'Retrieval'],
    ['rerank', 'Rerank'],
    ['model', 'Model'],
    ['guardrails', 'Guardrails'],
  ] as const
  return (
    <Frame>
      <Keys mono className="mb-4">
        {legend.map(([k, l]) => (
          <Key key={k} color={serviceColor[k]}>
            {l}
          </Key>
        ))}
      </Keys>
      <TraceWaterfall />
    </Frame>
  )
}

export function SpecEvalRadar() {
  return (
    <Frame center className="items-center">
      <EvalRadar size={262} />
      <Keys mono className="mt-3 justify-center">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-3.5 rounded-[2px]"
            style={{ background: `color-mix(in oklab, ${radarColors.NEXT} 50%, transparent)`, border: `1px solid ${radarColors.NEXT}` }}
          />
          v3.2 candidate
        </span>
        <Key color={radarColors.PREV} line dashed>
          v3.1 live
        </Key>
      </Keys>
    </Frame>
  )
}

export function SpecUsageHeatmap() {
  return (
    <Frame center>
      <UsageHeatmap />
    </Frame>
  )
}

export const SpecSynapseKpis = SynapseKpis

/** Atlas id → specimen, for everything this module draws. */
export const renders: Record<string, () => ReactNode> = {
  'streamgraph': SpecStreamgraph,
  'latency-fan': SpecLatencyFan,
  'trace-waterfall': SpecTraceWaterfall,
  'eval-radar': SpecEvalRadar,
  'usage-heatmap': SpecUsageHeatmap,
  'synapse-kpis': SpecSynapseKpis,
}
