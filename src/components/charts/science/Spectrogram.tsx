import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { AxisX, ExportMirror, FOCUS_RING, SciTip, sciFormat, type SciFormat, usePlotPointer } from './parts'
import { clamp, logTicks, rampGradient, rampLUT, scaleLinear, scaleLog, tickStep, ticks as niceTicks } from './util'

/** Short-time power spectrum: `power[frame][bin]` in dB. */
export interface SpectrogramData {
  power: Float32Array[]
  /** Seconds per frame (hop / fs). */
  dt: number
  /** Hz per bin (fs / fftSize). */
  df: number
  /** Time of the first frame centre, s. */
  t0?: number
}

export interface SpectrogramBand {
  axis: 'time' | 'freq'
  from: number
  to: number
  label: string
}

export interface SpectrogramProps {
  data: SpectrogramData
  height?: number
  /** dB range mapped onto the colour ramp; defaults to [max − 72, max]. */
  dbRange?: [number, number]
  logFreq?: boolean
  fMin?: number
  fMax?: number
  /** Annotation bands on the time or frequency axis. */
  bands?: SpectrogramBand[]
  /** Callouts in data coordinates (t in s, f in Hz). */
  labels?: { t: number; f: number; text: string }[]
  timeLabel?: string
  /** BCP 47 locale for numbers (default en-US formatting). */
  locale?: string
  /** Accessible name; defaults to a description of the time and frequency span. */
  ariaLabel?: string
  className?: string
}

/**
 * Summary rows for CSV export: one row per frame (thinned to at most `maxFrames`) with the
 * time, the strongest frequency and its power. The full matrix is `data.power`.
 */
// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function spectrogramToRows(data: SpectrogramData, { maxFrames = 400 }: { maxFrames?: number } = {}) {
  const t0 = data.t0 ?? 0
  const n = data.power.length
  const stride = Math.max(1, Math.ceil(n / maxFrames))
  const rows: { frame: number; time: number; peakHz: number; peakDb: number; meanDb: number }[] = []
  for (let f = 0; f < n; f += stride) {
    const fr = data.power[f]
    let pk = 0
    let sum = 0
    for (let i = 0; i < fr.length; i++) {
      if (fr[i] > fr[pk]) pk = i
      sum += fr[i]
    }
    rows.push({ frame: f, time: t0 + f * data.dt, peakHz: pk * data.df, peakDb: fr[pk], meanDb: sum / (fr.length || 1) })
  }
  return rows
}

/* ------------------------------------------------------------------ */
/*  STFT                                                              */
/* ------------------------------------------------------------------ */

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k
        const b = a + len / 2
        const tr = re[b] * cr - im[b] * ci
        const ti = re[b] * ci + im[b] * cr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
        const nr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = nr
      }
    }
  }
}

/** Hann-windowed STFT power in dB. `size` must be a power of two; `average` frames are
 *  combined (Welch-style, in linear power) to steady the noise floor. */
// oxlint-disable-next-line react/only-export-components -- maths / layout helper exported with its chart (public API)
export function computeSpectrogram(signal: ArrayLike<number>, fs: number, { size = 1024, hop = 256, average = 1 } = {}): SpectrogramData {
  const win = new Float64Array(size).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)))
  const norm = win.reduce((a, w) => a + w * w, 0)
  const frames: Float32Array[] = []
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let start = 0; start + size <= signal.length; start += hop) {
    for (let i = 0; i < size; i++) {
      re[i] = signal[start + i] * win[i]
      im[i] = 0
    }
    fft(re, im)
    const out = new Float32Array(size / 2)
    for (let k = 0; k < size / 2; k++) out[k] = ((re[k] ** 2 + im[k] ** 2) * 2) / (norm * fs)
    frames.push(out)
  }
  const half = Math.floor(average / 2)
  const power = frames.map((_, f) => {
    const out = new Float32Array(size / 2)
    const a = Math.max(0, f - half)
    const b = Math.min(frames.length - 1, f + half)
    for (let k = 0; k < size / 2; k++) {
      let s = 0
      for (let j = a; j <= b; j++) s += frames[j][k]
      out[k] = 10 * Math.log10(s / (b - a + 1) + 1e-14)
    }
    return out
  })
  return { power, dt: hop / fs, df: fs / size, t0: size / 2 / fs }
}

/* ------------------------------------------------------------------ */
/*  Chart                                                             */
/* ------------------------------------------------------------------ */

const PAD_L = 50
const PAD_R = 62
const TOP = 30
const AXIS_H = 42

const hzFormat = (nf: SciFormat) => ({
  fmtHz: (f: number) => (f >= 1000 ? `${nf.str(+(f / 1000).toFixed(2))} kHz` : `${nf.str(Math.round(f))} Hz`),
  tickHz: (f: number) => (f >= 1000 ? `${nf.str(+(f / 1000).toFixed(1))}k` : nf.str(f)),
})

/**
 * Spectrogram: time × frequency power in dB drawn to a DPR-sized canvas on the collection
 * ramp, with a frequency axis (linear or log), colour bar, annotation bands, callouts and a
 * crosshair readout. Data: `SpectrogramData` (see `computeSpectrogram`).
 *
 * The time axis spans the first to the last window centre (`t0` is half a window, not 0); its
 * first value is labelled at the left edge. Pointer, touch and keyboard: hover, tap or drag for the
 * crosshair; focus the chart and use ←/→ (time) and ↑/↓ (frequency), Shift for bigger steps, Esc to clear.
 * Scale: any length; the canvas resamples frames and bins to its pixels (cost ∝ canvas pixels).
 * Export: the canvas is drawn from data (never tainted) and sits inside the chart root, so PNG/SVG
 * export composites it.
 */
export function Spectrogram({
  data,
  height = 380,
  dbRange,
  logFreq = false,
  fMin,
  fMax,
  bands = [],
  labels = [],
  timeLabel = 'Time (s)',
  locale,
  ariaLabel,
  className,
}: SpectrogramProps) {
  const nf = sciFormat(locale)
  const { fmtHz, tickHz } = hzFormat(nf)
  const barRef = useRef<HTMLDivElement>(null)
  const [ref, { width: W }] = useMeasure()
  const canvas = useRef<HTMLCanvasElement>(null)
  const { theme } = useTheme()
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)

  const nBins = data.power[0]?.length ?? 1
  const nFrames = data.power.length
  const t0 = data.t0 ?? 0
  const tEnd = t0 + (nFrames - 1) * data.dt
  const fLo = fMin ?? (logFreq ? Math.max(data.df, 40) : 0)
  const fHi = fMax ?? nBins * data.df

  const range = useMemo<[number, number]>(() => {
    if (dbRange) return dbRange
    let mx = -Infinity
    for (const f of data.power) for (let i = 0; i < f.length; i++) if (f[i] > mx) mx = f[i]
    const hi = Math.ceil(mx / 6) * 6
    return [hi - 66, hi]
  }, [data, dbRange])

  const x0 = PAD_L
  const x1 = Math.max(x0 + 60, W - PAD_R)
  const y0 = TOP
  const y1 = height - AXIS_H
  const pw = x1 - x0
  const ph = y1 - y0
  const sx = useMemo(() => scaleLinear([t0, tEnd], [x0, x1]), [t0, tEnd, x0, x1])
  const sy = useMemo(() => (logFreq ? scaleLog([fLo, fHi], [y1, y0]) : scaleLinear([fLo, fHi], [y1, y0])), [logFreq, fLo, fHi, y0, y1])

  useEffect(() => {
    const cv = canvas.current
    if (!cv || pw <= 0 || ph <= 0) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(pw * dpr)
    const h = Math.round(ph * dpr)
    cv.width = w
    cv.height = h
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const lut = rampLUT(cv, theme)
    const img = ctx.createImageData(w, h)
    const px = img.data
    const [lo, hi] = range
    const k = 255 / (hi - lo)
    // row → fractional bin, column → frame
    const rowBin = new Float32Array(h)
    for (let r = 0; r < h; r++) {
      const f = sy.invert(y0 + (r + 0.5) / dpr)
      rowBin[r] = clamp(f / data.df, 0, nBins - 1)
    }
    for (let c = 0; c < w; c++) {
      const t = sx.invert(x0 + (c + 0.5) / dpr)
      const fi = clamp((t - t0) / data.dt, 0, nFrames - 1)
      const a = Math.floor(fi)
      const b = Math.min(nFrames - 1, a + 1)
      const ft = fi - a
      const A = data.power[a]
      const B = data.power[b]
      for (let r = 0; r < h; r++) {
        const bin = rowBin[r]
        const i0 = Math.floor(bin)
        const i1 = Math.min(nBins - 1, i0 + 1)
        const fb = bin - i0
        const va = A[i0] + (A[i1] - A[i0]) * fb
        const vb = B[i0] + (B[i1] - B[i0]) * fb
        const v = va + (vb - va) * ft
        const li = clamp(Math.round((v - lo) * k), 0, 255) * 3
        const o = (r * w + c) * 4
        px[o] = lut[li]
        px[o + 1] = lut[li + 1]
        px[o + 2] = lut[li + 2]
        px[o + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [data, theme, pw, ph, range, sx, sy, x0, y0, t0, nBins, nFrames])

  const fTicks = logFreq ? logTicks(fLo, fHi).filter((v) => v >= 50) : niceTicks(fLo, fHi, Math.max(4, Math.floor(ph / 48)))
  const tTicks = niceTicks(t0, tEnd, Math.max(4, Math.floor(pw / 80)))

  const sample = (t: number, f: number) => {
    const fi = clamp(Math.round((t - t0) / data.dt), 0, nFrames - 1)
    const bi = clamp(Math.round(f / data.df), 0, nBins - 1)
    return data.power[fi][bi]
  }
  const pointer = usePlotPointer(
    (x, y) => setHover(x >= x0 && x <= x1 && y >= y0 && y <= y1 ? { x, y } : null),
    () => setHover(null),
  )
  /* First window centre, labelled at the left edge unless a nice tick already sits there. */
  const tStep = tTicks.length > 1 ? tTicks[1] - tTicks[0] : tickStep(t0, tEnd, 5)
  const t0Digits = t0 > 0 ? Math.min(4, Math.max(Math.max(0, -Math.floor(Math.log10(tStep) + 1e-9)), Math.ceil(-Math.log10(t0)) + 1)) : 0
  const showT0 = t0 > 0 && (!tTicks.length || sx(tTicks[0]) - x0 > 34)
  const tableRows = useMemo(() => spectrogramToRows(data, { maxFrames: 120 }), [data])
  const label = ariaLabel ?? `Spectrogram, ${nf.fixed(tEnd, 1)} s, ${fmtHz(fLo)} to ${fmtHz(fHi)}`
  const ht = hover ? sx.invert(hover.x) : 0
  const hf = hover ? sy.invert(hover.y) : 0
  const hdb = hover ? sample(ht, hf) : 0
  const dbTicks = niceTicks(range[0], range[1], 6)
  const cbY = (db: number) => y1 - ((db - range[0]) / (range[1] - range[0])) * ph

  return (
    <figure
      ref={ref}
      className={cn(FOCUS_RING, 'rounded-lg', className)}
      style={{ position: 'relative', height, margin: 0 }}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        const big = e.shiftKey ? 5 : 1
        const dx = { ArrowRight: 1, ArrowLeft: -1 }[e.key] ?? 0
        const dy = { ArrowDown: 1, ArrowUp: -1 }[e.key] ?? 0
        if (e.key === 'Escape' && hover) {
          e.preventDefault()
          return setHover(null)
        }
        if (!dx && !dy) return
        e.preventDefault()
        const h = hover ?? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
        setHover({ x: clamp(h.x + dx * big * Math.max(2, data.dt * (pw / (tEnd - t0 || 1))), x0, x1), y: clamp(h.y + dy * big * Math.max(2, ph / 48), y0, y1) })
      }}
      onBlur={() => setHover(null)}
    >
      {W > 0 && (
        <>
          <canvas ref={canvas} aria-hidden className="anim-fade absolute rounded-[3px]" style={{ left: x0, top: y0, width: pw, height: ph }} />
          <svg width={W} height={height} {...pointer} className="absolute inset-0 block overflow-visible">
            <rect x={x0 - 0.5} y={y0 - 0.5} width={pw + 1} height={ph + 1} rx={3} fill="none" stroke="var(--border-strong)" />
            {/* frequency axis */}
            {fTicks.map((f) => (
              <g key={f} transform={`translate(${x0},${sy(f)})`}>
                <line x1={-4} x2={0} stroke="var(--fg-4)" />
                <text x={-8} y={3.8} textAnchor="end" className="num fill-fg-3 text-[11px]">
                  {tickHz(f)}
                </text>
              </g>
            ))}
            <text x={x0 - 8} y={y0 - 12} className="fill-fg-3 text-[11px] font-medium">
              Frequency (Hz){logFreq ? ' · log' : ''}
            </text>
            <AxisX ticks={tTicks} scale={sx} y={y1} x0={x0} x1={x1} title={timeLabel} baseline={false} format={nf.str} />
            {showT0 && (
              <g transform={`translate(${x0},${y1})`}>
                <line y1={0} y2={4} stroke="var(--fg-4)" />
                <text y={16} textAnchor="start" className="num fill-fg-4 text-[11px]">
                  {nf.fixed(t0, t0Digits)}
                </text>
              </g>
            )}

            {/* bands */}
            {bands.map((b, i) =>
              b.axis === 'time' ? (
                <g key={i} pointerEvents="none">
                  <line x1={sx(b.from)} x2={sx(b.from)} y1={y0 - 9} y2={y1} stroke="var(--surface)" strokeOpacity={0.7} strokeDasharray="3 3" />
                  <line x1={sx(b.to)} x2={sx(b.to)} y1={y0 - 9} y2={y1} stroke="var(--surface)" strokeOpacity={0.7} strokeDasharray="3 3" />
                  <path d={`M${sx(b.from)},${y0 - 4}V${y0 - 9}H${sx(b.to)}V${y0 - 4}`} fill="none" stroke="var(--fg-2)" strokeWidth={1.25} />
                  <text x={(sx(b.from) + sx(b.to)) / 2} y={y0 - 14} textAnchor="middle" className="fill-fg-2 text-[11px] font-medium" style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 4 }}>
                    {b.label}
                  </text>
                </g>
              ) : (
                <g key={i} pointerEvents="none">
                  <rect x={x0} y={sy(b.to)} width={pw} height={Math.max(1, sy(b.from) - sy(b.to))} fill="var(--surface)" fillOpacity={0.08} />
                  <line x1={x0} x2={x1} y1={sy(b.to)} y2={sy(b.to)} stroke="var(--surface)" strokeOpacity={0.8} strokeDasharray="4 3" />
                  <line x1={x0} x2={x1} y1={sy(b.from)} y2={sy(b.from)} stroke="var(--surface)" strokeOpacity={0.8} strokeDasharray="4 3" />
                  <g transform={`translate(${x0 + 8},${(sy(b.to) + sy(b.from)) / 2})`}>
                    <rect x={0} y={-9} width={b.label.length * 5.9 + 12} height={18} rx={5} fill="var(--surface)" fillOpacity={0.92} />
                    <text x={6} y={3.6} className="fill-fg text-[10.5px] font-semibold">
                      {b.label}
                    </text>
                  </g>
                </g>
              ),
            )}

            {labels.map((l, i) => (
              <g key={i} transform={`translate(${sx(l.t)},${sy(l.f)})`} pointerEvents="none">
                <rect x={-l.text.length * 3.3 - 6} y={-9} width={l.text.length * 6.6 + 12} height={18} rx={9} fill="var(--surface)" fillOpacity={0.9} />
                <text y={3.8} textAnchor="middle" className="fill-fg text-[10.5px] font-semibold">
                  {l.text}
                </text>
              </g>
            ))}

            {/* colour bar ticks */}
            {dbTicks.map((d) => (
              <g key={d} transform={`translate(${x1 + 26},${cbY(d)})`}>
                <line x1={0} x2={4} stroke="var(--fg-4)" />
                <text x={7} y={3.6} className="num fill-fg-3 text-[10.5px]">
                  {nf.str(d)}
                </text>
              </g>
            ))}
            <text x={x1 + 14} y={y0 - 12} className="fill-fg-3 text-[11px] font-medium">
              dB
            </text>
            {hover && <path d={`M${x1 + 11},${cbY(clamp(hdb, range[0], range[1]))}l-5,-4v8z`} fill="var(--fg)" />}

            {hover && (
              <g pointerEvents="none">
                <line x1={hover.x} x2={hover.x} y1={y0} y2={y1} stroke="var(--surface)" strokeOpacity={0.9} />
                <line x1={x0} x2={x1} y1={hover.y} y2={hover.y} stroke="var(--surface)" strokeOpacity={0.9} />
                <line x1={hover.x} x2={hover.x} y1={y0} y2={y1} stroke="var(--fg)" strokeOpacity={0.5} strokeDasharray="2 3" />
                <line x1={x0} x2={x1} y1={hover.y} y2={hover.y} stroke="var(--fg)" strokeOpacity={0.5} strokeDasharray="2 3" />
                <circle cx={hover.x} cy={hover.y} r={4} fill="none" stroke="var(--surface)" strokeWidth={2} />
                <rect x={hover.x - 24} y={y1 + 5} width={48} height={18} rx={5} fill="var(--invert)" />
                <text x={hover.x} y={y1 + 17.5} textAnchor="middle" className="num fill-invert-fg text-[10.5px] font-semibold">
                  {nf.fixed(ht, 2)} s
                </text>
                <rect x={x0 - 50} y={hover.y - 9} width={46} height={18} rx={5} fill="var(--invert)" />
                <text x={x0 - 27} y={hover.y + 3.6} textAnchor="middle" className="num fill-invert-fg text-[10.5px] font-semibold">
                  {tickHz(Math.round(hf))}
                </text>
              </g>
            )}
          </svg>
          <div ref={barRef} className="pointer-events-none absolute rounded-[3px] ring-1 ring-border-strong" style={{ left: x1 + 12, top: y0, width: 10, height: ph, background: rampGradient(theme, 'to top') }} />
          <ExportMirror target={barRef} />
        </>
      )}
      {W > 0 && hover && (
        <SciTip
          x={hover.x}
          y={hover.y}
          W={W - PAD_R}
          width={170}
          title={fmtHz(hf)}
          subtitle={`${nf.fixed(ht, 3)} s`}
          rows={[
            { label: 'Power', value: `${nf.fixed(hdb, 1)} dB` },
            { label: 'Bin', value: `${Math.round(hf / data.df)}`, sub: `Δf ${nf.fixed(data.df, 1)} Hz` },
            { label: 'Frame', value: `${Math.round((ht - t0) / data.dt)}`, sub: `Δt ${nf.fixed(data.dt * 1000, 0)} ms` },
          ]}
        />
      )}

      <ChartDataTable
        caption={`${label}. Strongest frequency per frame.`}
        columns={[
          { key: 'time', label: 'Time (s)', format: (v) => nf.fixed(v as number, 3) },
          { key: 'peakHz', label: 'Peak frequency', format: (v) => fmtHz(v as number) },
          { key: 'peakDb', label: 'Peak power (dB)', format: (v) => nf.fixed(v as number, 1) },
          { key: 'meanDb', label: 'Mean power (dB)', format: (v) => nf.fixed(v as number, 1) },
        ]}
        rows={tableRows}
      />
    </figure>
  )
}
