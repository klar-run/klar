import { useMemo, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ExportLegend } from '../bi/Readout'
import { Tip, TipRow, TipRule, TipTitle } from './ui'
import { FOCUS_RING, clamp, mix, stepIndex, techFormat, usePointer } from './util'

export interface TokenAlt {
  text: string
  /** Natural log of the probability. */
  logprob: number
}

export interface TokenDatum {
  /** The token as generated, leading space and newlines included (" the", "\n"). */
  text: string
  /** Natural log of the probability the model gave this token. */
  logprob: number
  /** The model's top alternatives at this position (the chosen token may be among them). */
  top?: TokenAlt[]
}

export type TokenMetric = 'prob' | 'entropy' | 'attention'

export interface TokenBox {
  x: number
  y: number
  /** Chip width (visible characters plus padding). */
  w: number
  line: number
  /** Visible text drawn in the chip (leading spaces and newlines removed). */
  label: string
  /** The token ends a line ("\n"). */
  br: boolean
}

/** Probability from a natural-log probability. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export const tokenProb = (logprob: number) => Math.exp(logprob)

/** Perplexity of the sequence: exp of the mean negative log-probability (1 = fully certain). NaN when empty. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function perplexity(tokens: Pick<TokenDatum, 'logprob'>[]) {
  if (!tokens.length) return NaN
  return Math.exp(-tokens.reduce((a, t) => a + t.logprob, 0) / tokens.length)
}

/**
 * Distribution at one position: the top alternatives plus the chosen token (once), and the
 * probability left over for everything else (`rest`, at least 0).
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function tokenDistribution(t: TokenDatum): { items: { text: string; p: number; chosen: boolean }[]; rest: number } {
  const seen = new Map<string, number>()
  for (const a of t.top ?? []) if (!seen.has(a.text)) seen.set(a.text, Math.exp(a.logprob))
  if (!seen.has(t.text)) seen.set(t.text, Math.exp(t.logprob))
  const items = [...seen.entries()].map(([text, p]) => ({ text, p, chosen: text === t.text })).sort((a, b) => b.p - a.p)
  const rest = Math.max(0, 1 - items.reduce((a, i) => a + i.p, 0))
  return { items, rest }
}

/**
 * Entropy at one position in bits, over the known alternatives with the leftover probability
 * counted as one more outcome: a lower bound on the true entropy over the whole vocabulary.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function tokenEntropy(t: TokenDatum) {
  const { items, rest } = tokenDistribution(t)
  let h = 0
  for (const { p } of items) if (p > 0) h -= p * Math.log2(p)
  if (rest > 1e-12) h -= rest * Math.log2(rest)
  return h
}

/**
 * Wrap tokens into lines of at most `maxW` pixels, like text: a token's leading spaces become
 * a gap (dropped at the start of a line), a token that would cross the edge moves to the next
 * line, and a newline ends the line (two newlines leave a blank one); a bare newline never wraps. Monospace: every
 * character is `charW` wide; chips get `padX` either side.
 */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function layoutTokens(texts: string[], maxW: number, charW: number, lineH: number, padX = 2): TokenBox[] {
  const out: TokenBox[] = []
  let x = 0
  let line = 0
  for (const raw of texts) {
    const lead = raw.length - raw.replace(/^[ \t]+/, '').length
    const breaks = (raw.match(/\n/g) ?? []).length
    const label = raw.replace(/^[ \t]+/, '').replace(/\n/g, '')
    const w = Math.max(label.length, breaks && !label ? 1 : 0) * charW + 2 * padX
    let gap = x > 0 ? lead * charW : 0
    if (x > 0 && x + gap + w > maxW && !(breaks && !label)) {
      line++
      x = 0
      gap = 0
    }
    out.push({ x: x + gap, y: line * lineH, w, line, label, br: breaks > 0 })
    x += gap + w
    if (breaks) {
      line += breaks
      x = 0
    }
  }
  return out
}

/** One row per token: position, token, probability, log-probability, entropy (bits) and the top alternatives, for CSV export. */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function tokenHeatmapToRows(tokens: TokenDatum[]) {
  return tokens.map((t, i) => ({
    position: i + 1,
    token: t.text,
    p: +tokenProb(t.logprob).toFixed(6),
    logprob: +t.logprob.toFixed(6),
    entropyBits: +tokenEntropy(t).toFixed(4),
    alternatives: (t.top ?? [])
      .filter((a) => a.text !== t.text)
      .map((a) => `${a.text} ${(Math.exp(a.logprob) * 100).toFixed(1)}%`)
      .join(' | '),
  }))
}

const MONO = "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, monospace"

let measured: Record<number, number> = {}
function monoWidth(fs: number) {
  if (measured[fs]) return measured[fs]
  let w = fs * 0.6
  if (typeof document !== 'undefined' && !(typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))) {
    const ctx = document.createElement('canvas').getContext('2d')
    if (ctx) {
      ctx.font = `${fs}px ${MONO}`
      w = ctx.measureText('0123456789abcdefghij').width / 20 || w
    }
  }
  measured = { ...measured, [fs]: w }
  return w
}

/** Show whitespace: spaces as ␣ and newlines as ↵, for readouts. */
const visible = (s: string) => s.replace(/ /g, '␣').replace(/\n/g, '↵')

const METRIC = {
  prob: { hue: 'var(--red)', base: 'var(--amber)', label: 'Probability', lo: 'Certain', hi: 'Unsure' },
  entropy: { hue: 'var(--violet)', base: 'var(--violet)', label: 'Entropy', lo: '0 bits', hi: '' },
  attention: { hue: 'var(--accent)', base: 'var(--accent)', label: 'Attention', lo: 'None', hi: 'Most' },
} as const

/**
 * A model's output as text, each token on a chip tinted by how sure the model was:
 * by probability (pale when certain, hot where it hesitated), by entropy over its top
 * alternatives (how spread the choice was), or by attention from one selected token back to
 * the tokens before it. A header reads perplexity, mean probability and the shakiest token;
 * hover any token for its probability and the alternatives it beat. Read it to spot where an
 * answer is guessed (numbers, names, dates) rather than known.
 *
 * Data: `tokens` (`{ text, logprob, top? }`, natural-log probabilities, as the OpenAI-style
 * `logprobs` / `top_logprobs` fields return them). `attention` is optional: a row per token,
 * `attention[i][j]` the weight token i gives token j (j ≤ i), averaged over heads as you like.
 *
 * Interaction: hover or tap a token for its readout; click (or Enter) to select it as the
 * attention source; ←/→ step through tokens, Esc clears.
 */
export function TokenHeatmap({
  tokens,
  metric = 'prob',
  attention,
  selected: selectedProp,
  onSelect,
  prompt,
  promptLabel = 'Prompt',
  fontSize = 15,
  lineHeight,
  height = 360,
  summary = true,
  legend = true,
  locale,
  ariaLabel,
  className,
}: {
  tokens: TokenDatum[]
  metric?: TokenMetric
  /** Attention weights, `attention[i][j]` from token i to token j ≤ i. Needed for `metric="attention"`. */
  attention?: number[][]
  /** Attention source token (index). Uncontrolled when left out (starts at the last token). */
  selected?: number
  onSelect?: (index: number) => void
  /** The prompt the tokens answer, shown above them in a quiet block. */
  prompt?: string
  promptLabel?: string
  /** Text size in px (monospace). */
  fontSize?: number
  /** Line pitch in px (default 1.95 × font size). */
  lineHeight?: number
  /** Minimum height; the chart grows to fit the text. */
  height?: number
  /** Perplexity, mean probability and shakiest token above the text. */
  summary?: boolean
  legend?: boolean
  /** BCP 47 locale for numbers. */
  locale?: string
  ariaLabel?: string
  className?: string
}) {
  const [ref, { width: W }] = useMeasure()
  const [pos, onMove, setPos] = usePointer()
  const [hover, setHover] = useState<number | null>(null)
  const [key, setKey] = useState<number | null>(null)
  const [own, setOwn] = useState<number | null>(null)
  const tf = techFormat(locale)
  const selected = selectedProp ?? own ?? Math.max(0, tokens.length - 1)
  const select = (i: number) => {
    setOwn(i)
    onSelect?.(i)
  }

  const charW = monoWidth(fontSize)
  const lh = lineHeight ?? Math.round(fontSize * 1.95)
  const chipH = Math.round(fontSize * 1.45)
  const padX = 2
  const boxes = useMemo(() => (W > 0 ? layoutTokens(tokens.map((t) => t.text), Math.max(80, W - 2), charW, lh, padX) : []), [tokens, W, charW, lh])
  const lines = boxes.length ? boxes[boxes.length - 1].line + 1 : 1
  const svgH = lines * lh + 4

  const stats = useMemo(() => {
    const ps = tokens.map((t) => tokenProb(t.logprob))
    const hs = tokens.map(tokenEntropy)
    const low = ps.map((p, i) => ({ p, i })).filter(({ i }) => tokens[i].text.trim()).sort((a, b) => a.p - b.p)
    return {
      ps,
      hs,
      ppl: perplexity(tokens),
      mean: ps.length ? ps.reduce((a, p) => a + p, 0) / ps.length : NaN,
      under: ps.filter((p) => p < 0.5).length,
      worst: low[0]?.i ?? -1,
      hMax: Math.max(1, ...hs),
    }
  }, [tokens])

  const att = metric === 'attention' && attention ? attention[selected] ?? [] : []
  const attMax = Math.max(1e-9, ...att.slice(0, selected).map((v) => v ?? 0))
  const level = (i: number) => {
    if (metric === 'prob') return 1 - stats.ps[i]
    if (metric === 'entropy') return stats.hs[i] / stats.hMax
    if (i >= selected) return 0
    return clamp((att[i] ?? 0) / attMax, 0, 1)
  }
  const M = METRIC[metric]
  const fillOf = (t: number, m: TokenMetric = metric) => {
    if (t < 0.04) return 'transparent'
    const P = METRIC[m]
    const c = m === 'prob' ? `color-mix(in oklab, ${P.hue} ${Math.round(clamp((t - 0.25) / 0.6, 0, 1) * 100)}%, ${P.base})` : P.hue
    return mix(c, Math.round(6 + 56 * t ** 0.75))
  }

  const active = key ?? hover
  const pick = (px: number, py: number) => {
    const line = Math.floor(py / lh)
    let best: number | null = null
    let bd = 10
    boxes.forEach((b, i) => {
      if (b.line !== line) return
      const d = px < b.x ? b.x - px : px > b.x + b.w ? px - b.x - b.w : 0
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return best
  }
  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    onMove(e)
    setKey(null)
    const r = e.currentTarget.getBoundingClientRect()
    const s = r.width / (e.currentTarget.offsetWidth || r.width) || 1
    setHover(pick((e.clientX - r.left) / s, (e.clientY - r.top) / s))
  }

  const pctOf = (p: number) => (p >= 0.9995 ? '>99.9%' : p < 0.001 ? '<0.1%' : tf.pct(p, p > 0.99 || p < 0.1 ? 1 : 1))
  const label =
    ariaLabel ??
    `Token ${M.label.toLowerCase()} heatmap: ${tokens.length} tokens, perplexity ${tf.fixed(stats.ppl, 2)}, mean probability ${tf.pct(stats.mean, 0)}${stats.worst >= 0 ? `; least certain token "${tokens[stats.worst].text.trim()}" at ${tf.pct(stats.ps[stats.worst], 0)}` : ''}`

  const ramp = [0, 0.25, 0.5, 0.75, 1].map((t) => fillOf(Math.max(0.03, t)))
  const tok = active != null ? tokens[active] : null
  const dist = tok ? tokenDistribution(tok) : null

  return (
    <div ref={ref} className={cn('relative flex min-w-0 flex-col', className)} style={{ minHeight: height }}>
      {summary && tokens.length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {[
            { k: 'Tokens', v: tf.int(tokens.length) },
            { k: 'Perplexity', v: tf.fixed(stats.ppl, 2) },
            { k: 'Mean probability', v: tf.pct(stats.mean, 1) },
            {
              k: 'Least certain',
              v: stats.worst >= 0 ? (
                <span>
                  <span className="rounded-[4px] px-1 font-mono" style={{ background: fillOf(1 - stats.ps[stats.worst], 'prob') }}>
                    {tokens[stats.worst].text.trim()}
                  </span>{' '}
                  <span className="text-fg-3">{tf.pct(stats.ps[stats.worst], 0)}</span>
                </span>
              ) : (
                '—'
              ),
            },
          ].map((s) => (
            <div key={s.k} className="min-w-0 border-l border-border pl-3">
              <div className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">{s.k}</div>
              <div className="num mt-1 truncate text-[17px] font-semibold tracking-tight text-fg">{s.v}</div>
            </div>
          ))}
        </div>
      )}

      {prompt && (
        <div className="mb-4 rounded-lg border border-border bg-surface-2 px-3.5 py-2.5 text-[13px] leading-relaxed text-fg-2">
          <span className="mr-2 text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">{promptLabel}</span>
          {prompt}
        </div>
      )}

      <div
        role="figure"
        aria-label={label}
        tabIndex={0}
        className={cn('relative min-w-0 rounded-lg select-none', FOCUS_RING)}
        style={{ height: svgH, touchAction: 'pan-y', cursor: active != null ? (metric === 'attention' ? 'pointer' : 'default') : 'text' }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons ? fromPointer(e) : undefined)}
        onPointerDown={(e) => {
          fromPointer(e)
          const r = e.currentTarget.getBoundingClientRect()
          const s = r.width / (e.currentTarget.offsetWidth || r.width) || 1
          const i = pick((e.clientX - r.left) / s, (e.clientY - r.top) / s)
          if (i != null && metric === 'attention') select(i)
        }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && key != null) {
            e.preventDefault()
            select(key)
            return
          }
          const nk = stepIndex(e.key, tokens.length, key, { next: ['ArrowRight'], prev: ['ArrowLeft'], wrap: false })
          if (nk === undefined) return
          e.preventDefault()
          setHover(null)
          setKey(nk)
          if (nk != null && boxes[nk]) setPos([boxes[nk].x + boxes[nk].w / 2, boxes[nk].y + lh / 2 + chipH / 2])
        }}
        onBlur={() => {
          setKey(null)
          setHover(null)
        }}
      >
        {W > 0 && (
          <svg width={W} height={svgH} className="absolute inset-0 overflow-visible">
            <g className="anim-fade">
              {boxes.map((b, i) => {
                const t = level(i)
                const on = active === i
                const sel = metric === 'attention' && i === selected
                const after = metric === 'attention' && i > selected
                const cy = b.y + (lh - chipH) / 2
                return (
                  <g key={i} opacity={after ? 0.38 : 1}>
                    <rect
                      x={b.x}
                      y={cy}
                      width={b.w}
                      height={chipH}
                      rx={4}
                      fill={sel ? mix('var(--fg)', 10) : fillOf(t)}
                      stroke={on || sel ? 'var(--fg)' : 'none'}
                      strokeWidth={sel ? 1.5 : 1}
                      strokeOpacity={on && !sel ? 0.55 : 0.9}
                    />
                    {b.label && (
                      <text x={b.x + padX} y={cy + chipH / 2 + fontSize * 0.35} className={cn('fill-fg', t > 0.6 && 'font-medium')} style={{ fontFamily: MONO, fontSize, whiteSpace: 'pre' }}>
                        {b.label}
                      </text>
                    )}
                    {b.br && (
                      <text x={b.x + b.w - charW + padX} y={cy + chipH / 2 + fontSize * 0.35} className="fill-fg-4" style={{ fontFamily: MONO, fontSize: fontSize * 0.85 }}>
                        ↵
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
            {tokens.length === 0 && (
              <text x={W / 2} y={svgH / 2} textAnchor="middle" className="fill-fg-3 text-[12px]">
                No tokens
              </text>
            )}
          </svg>
        )}

        {tok && dist && active != null && W > 0 && (
          <Tip x={pos[0]} y={pos[1]} width={W} height={svgH + 200} w={236} h={240}>
            <TipTitle sub={`Token ${active + 1} of ${tokens.length} · logprob ${tok.logprob.toFixed(3).replace('-', '−')}`}>
              <span className="font-mono">“{visible(tok.text)}”</span> <span className="num font-medium text-fg-2">{pctOf(stats.ps[active])}</span>
            </TipTitle>
            <div className="space-y-[3px]">
              {dist.items.slice(0, 6).map((a) => (
                <div key={a.text} className="grid grid-cols-[minmax(0,1fr)_64px_44px] items-center gap-2 text-[12px]">
                  <span className={cn('truncate font-mono', a.chosen ? 'font-semibold text-fg' : 'text-fg-2')}>{visible(a.text)}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--fg)_8%,transparent)]">
                    <span className="block h-full rounded-full" style={{ width: `${Math.max(2, a.p * 100)}%`, background: a.chosen ? M.hue : 'var(--fg-3)' }} />
                  </span>
                  <span className="num text-right text-fg-2">{pctOf(a.p)}</span>
                </div>
              ))}
              {dist.rest > 0.0005 && (
                <div className="grid grid-cols-[minmax(0,1fr)_64px_44px] items-center gap-2 text-[12px] text-fg-3">
                  <span>everything else</span>
                  <span />
                  <span className="num text-right">{pctOf(dist.rest)}</span>
                </div>
              )}
            </div>
            <TipRule />
            <TipRow label="Entropy" value={`${tf.fixed(stats.hs[active], 2)} bits`} />
            {metric === 'attention' && attention && (
              <TipRow
                label={active === selected ? 'Attention source' : `From “${tokens[selected]?.text.trim()}”`}
                value={active === selected ? 'selected' : active < selected ? tf.fixed(att[active] ?? 0, 3) : 'after'}
                strong
              />
            )}
          </Tip>
        )}
      </div>

      {legend && W > 0 && (
        <div className="relative mt-auto flex min-h-[34px] shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-1 pt-3">
          <span className="text-[11.5px] text-fg-3">
            {metric === 'prob' && 'Shaded by 1 − probability of the token chosen'}
            {metric === 'entropy' && 'Shaded by entropy over the top alternatives (bits, lower bound)'}
            {metric === 'attention' && (
              <>
                Attention from <span className="rounded-[4px] border border-fg/60 px-1 font-mono text-fg">{tokens[selected]?.text.trim() || '·'}</span> to the tokens before it ·
                click a token to move the source
              </>
            )}
          </span>
          <span className="flex items-center gap-2 text-[11px] text-fg-3">
            <span>{metric === 'entropy' ? '0 bits' : M.lo}</span>
            <span className="flex h-2.5 w-28 overflow-hidden rounded-full border border-border">
              {ramp.map((c, i) => (
                <span key={i} className="h-full flex-1" style={{ background: c }} />
              ))}
            </span>
            <span>{metric === 'entropy' ? `${tf.fixed(stats.hMax, 1)} bits` : M.hi}</span>
          </span>
          <ExportLegend width={W} height={20} items={[{ label: `${M.label}: ${M.lo} → ${metric === 'entropy' ? `${tf.fixed(stats.hMax, 1)} bits` : M.hi}`, color: M.hue, mark: 'bar' }]} />
        </div>
      )}

      {active != null && tok && (
        <div className="sr-only" aria-live="polite">
          {`Token ${active + 1}, "${tok.text.trim()}": probability ${tf.pct(stats.ps[active], 1)}, entropy ${tf.fixed(stats.hs[active], 2)} bits`}
        </div>
      )}

      <ChartDataTable
        caption={label}
        columns={[
          { key: 'position', label: '#', align: 'right' },
          { key: 'token', label: 'Token', format: (v) => visible(v as string) },
          { key: 'p', label: 'Probability', align: 'right', format: (v) => tf.pct(v as number, 1) },
          { key: 'logprob', label: 'Log-prob', align: 'right', format: (v) => (v as number).toFixed(3) },
          { key: 'entropyBits', label: 'Entropy (bits)', align: 'right', format: (v) => (v as number).toFixed(2) },
          { key: 'alternatives', label: 'Alternatives' },
        ]}
        rows={tokenHeatmapToRows(tokens)}
      />
    </div>
  )
}
