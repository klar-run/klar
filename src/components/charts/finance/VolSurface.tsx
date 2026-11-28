import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { smoothPath } from '@/components/charts/lines'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useMeasure } from '@/lib/use-measure'
import { ChartDataTable } from '../a11y'
import { ringCircle } from '../bi/interaction'
import { Stat, Tip } from './parts'
import { clamp, fixed, niceDomain, plain, plotPointer, rampAt, readVar, rgb, scale, signed, ticks, type RGB } from './util'

export interface VolExpiry {
  /** e.g. '1M'. */
  label: string
  /** Calendar days to expiry. */
  days: number
}

export interface VolSurfaceProps {
  /** Strikes as moneyness K / S, ascending (1 = at the money). */
  strikes: number[]
  /** Expiries, nearest first. */
  expiries: VolExpiry[]
  /** Implied volatility in percent, `iv[expiry][strike]`. */
  iv: number[][]
  /** Spot, to print absolute strikes under the moneyness axis. */
  spot?: number
  height?: number
  /**
   * Selected (pinned) expiry index. Pass it with `onSelect` to control the selection
   * from outside, e.g. to keep an expiry switcher in sync; omit it and the chart keeps
   * its own selection (starting at `defaultSelected`).
   */
  selected?: number
  /** Called whenever the user pins an expiry: clicking or tapping a row, the term structure, or Enter on the keyboard. */
  onSelect?: (i: number) => void
  /** Initial pinned expiry when uncontrolled (default: the 5th, or the last if fewer). */
  defaultSelected?: number
  /** Vol points per colour band (default 1). */
  band?: number
  /** Vol points between contour lines (default 2). */
  contour?: number
  /** Wing strikes for risk reversal / butterfly, as moneyness. */
  wings?: [number, number]
  /** Colour ramp tokens, low → high. */
  ramp?: string[]
  /** BCP 47 locale for numbers (default en-US). */
  locale?: string
  /** Accessible name; defaults to a summary of the surface and the pinned expiry. */
  ariaLabel?: string
  className?: string
}

// oxlint-disable-next-line react/only-export-components -- CSV rows helper lives next to its chart
export function volSurfaceToRows(strikes: number[], expiries: VolExpiry[], iv: number[][]) {
  return expiries.map((x, i) => ({
    expiry: x.label,
    days: x.days,
    ...Object.fromEntries(strikes.map((k, j) => [`${+(k * 100).toFixed(4)}%`, iv[i][j]])),
  }))
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Bilinear sample of the grid at fractional (row, col). */
function sampler(g: number[][]) {
  const R = g.length
  const C = g[0].length
  return (v: number, u: number) => {
    const i0 = clamp(Math.floor(v), 0, R - 2)
    const j0 = clamp(Math.floor(u), 0, C - 2)
    const fv = clamp(v - i0, 0, 1)
    const fu = clamp(u - j0, 0, 1)
    return lerp(lerp(g[i0][j0], g[i0][j0 + 1], fu), lerp(g[i0 + 1][j0], g[i0 + 1][j0 + 1], fu), fv)
  }
}

/** Marching squares: line segments of `level` over a regular grid F[r][c] (unit spacing). */
function isoSegments(F: number[][], level: number) {
  const segs: [number, number, number, number][] = []
  const R = F.length
  const C = F[0].length
  for (let r = 0; r < R - 1; r++) {
    for (let c = 0; c < C - 1; c++) {
      const a = F[r][c]
      const b = F[r][c + 1]
      const cc = F[r + 1][c + 1]
      const d = F[r + 1][c]
      const k = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (cc > level ? 2 : 0) | (d > level ? 1 : 0)
      if (k === 0 || k === 15) continue
      const t = (p: number, q: number) => (level - p) / (q - p || 1e-9)
      const top: [number, number] = [c + t(a, b), r]
      const right: [number, number] = [c + 1, r + t(b, cc)]
      const bottom: [number, number] = [c + t(d, cc), r + 1]
      const left: [number, number] = [c, r + t(a, d)]
      const add = (p: [number, number], q: [number, number]) => segs.push([p[0], p[1], q[0], q[1]])
      const centre = (a + b + cc + d) / 4 > level
      switch (k) {
        case 1: case 14: add(left, bottom); break
        case 2: case 13: add(bottom, right); break
        case 3: case 12: add(left, right); break
        case 4: case 11: add(top, right); break
        case 6: case 9: add(top, bottom); break
        case 7: case 8: add(left, top); break
        case 5:
          if (centre) {
            add(left, top)
            add(bottom, right)
          } else {
            add(left, bottom)
            add(top, right)
          }
          break
        case 10:
          if (centre) {
            add(top, right)
            add(left, bottom)
          } else {
            add(left, top)
            add(bottom, right)
          }
          break
      }
    }
  }
  return segs
}

const DEFAULT_RAMP = ['--blue', '--violet', '--pink', '--orange', '--amber']

/**
 * Implied volatility surface: a banded heat grid of IV by moneyness × expiry with
 * contour lines, a smile chart for the selected expiry (click or hover a row) over
 * every other expiry, and the at-the-money term structure. Readouts show ATM vol,
 * risk reversal and butterfly for the chosen wings.
 * Data: `strikes` (moneyness), `expiries` ({ label, days }[]) and `iv[expiry][strike]` in %.
 *
 * Size: comfortable to ~40 expiries × 60 strikes. The heat field is a canvas
 * (cost depends on pixels, not grid size); contours and the smile panel scale
 * with the grid.
 *
 * Keyboard: focus the surface, ↑/↓ move between expiries, ←/→ between strikes,
 * Home/End jump to the wings, Enter or Space pins the expiry, Esc clears.
 * Touch: tap a cell to read it and pin its expiry; drag to scrub.
 */
export function VolSurface({
  strikes,
  expiries,
  iv,
  spot,
  height = 460,
  selected,
  onSelect,
  band = 1,
  contour = 2,
  wings = [0.9, 1.1],
  ramp = DEFAULT_RAMP,
  defaultSelected,
  locale,
  ariaLabel,
  className,
}: VolSurfaceProps) {
  const uid = useId().replace(/:/g, '')
  const [ref, { width }] = useMeasure()
  const { theme } = useTheme()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [inner, setInner] = useState(() => defaultSelected ?? Math.min(4, expiries.length - 1))
  const sel = clamp(selected ?? inner, 0, expiries.length - 1)
  // Uncontrolled: keep our own state even when onSelect is given; controlled: report and let the parent decide.
  const select = (i: number) => {
    if (selected == null) setInner(i)
    onSelect?.(i)
  }
  const [hover, setHover] = useState<{ i: number; j: number; smile?: boolean } | null>(null)
  const [kbd, setKbd] = useState(false)
  const fx = (v: number, d: number) => fixed(v, d, locale)
  const sg = (v: number, d: number) => signed(v, d, '', locale)
  const [lutCss, setLutCss] = useState<string[]>([])
  const [rowPeek, setRowPeek] = useState<number | null>(null)
  const active = rowPeek ?? hover?.i ?? sel

  const nE = expiries.length
  const nS = strikes.length
  const flat = iv.flat()
  const vMin = flat.reduce((m, v) => (v < m ? v : m), Infinity)
  const vMax = flat.reduce((m, v) => (v > m ? v : m), -Infinity)
  const bLo = Math.floor(vMin / band) * band
  const bHi = Math.ceil(vMax / band) * band

  /* Geometry */
  const STRIP = 34
  const bodyH = height - STRIP - 12
  const heatW = Math.round(width * 0.56)
  const padL = 40
  const padT = 4
  const axisH = 36
  const legendH = 30
  const gridW = Math.max(0, heatW - padL)
  const gridH = Math.max(0, bodyH - padT - axisH - legendH)
  const cw = gridW / nS
  const ch = gridH / nE
  const nodeX = (j: number) => padL + (j + 0.5) * cw
  const nodeY = (i: number) => padT + (i + 0.5) * ch

  const at = useMemo(() => sampler(iv), [iv])
  const atmIdx = strikes.reduce((b, k, j) => (Math.abs(k - 1) < Math.abs(strikes[b] - 1) ? j : b), 0)
  const ivAtK = (i: number, k: number) => {
    // linear in moneyness along a row
    let j = 0
    while (j < nS - 2 && strikes[j + 1] < k) j++
    const t = (k - strikes[j]) / (strikes[j + 1] - strikes[j])
    return lerp(iv[i][j], iv[i][j + 1], t)
  }
  const atm = expiries.map((_, i) => ivAtK(i, 1))
  const rr = (i: number) => ivAtK(i, wings[1]) - ivAtK(i, wings[0])
  const bf = (i: number) => (ivAtK(i, wings[1]) + ivAtK(i, wings[0])) / 2 - atm[i]

  /* Canvas heat field, quantised into bands. */
  useEffect(() => {
    const cv = canvas.current
    if (!cv || !gridW || !gridH) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const W = Math.round(gridW * dpr)
    const H = Math.round(gridH * dpr)
    cv.width = W
    cv.height = H
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const stops: RGB[] = ramp.map((v) => readVar(cv, v))
    const surf = readVar(cv, '--surface')
    const nb = Math.round((bHi - bLo) / band)
    const lut = Array.from({ length: nb + 1 }, (_, b) => {
      // gamma < 1 spends more of the ramp on the crowded low-vol end
      const c = rampAt(stops, nb ? Math.pow((b + 0.5) / nb, 0.72) : 0.5)
      // a breath of the surface keeps the field from glaring in either theme
      return [0, 1, 2].map((k) => lerp(c[k], surf[k], theme === 'dark' ? 0.16 : 0.08)) as RGB
    })
    const img = ctx.createImageData(W, H)
    for (let py = 0; py < H; py++) {
      const v = (py + 0.5) / dpr / ch - 0.5
      for (let px = 0; px < W; px++) {
        const u = (px + 0.5) / dpr / cw - 0.5
        const val = at(v, u)
        const b = clamp(Math.floor((val - bLo) / band), 0, nb)
        const c = lut[b]
        const o = (py * W + px) * 4
        img.data[o] = c[0]
        img.data[o + 1] = c[1]
        img.data[o + 2] = c[2]
        img.data[o + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    setLutCss(lut.slice(0, nb).map((c) => rgb(c)))
  }, [at, gridW, gridH, cw, ch, theme, band, bLo, bHi, ramp])

  /* Contours on a 4× resampled grid spanning the full cell area. */
  const contours = useMemo(() => {
    if (!gridW || !gridH) return []
    const U = 4
    const R = nE * U + 1
    const C = nS * U + 1
    const F = Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => at(r / U - 0.5, c / U - 0.5)))
    const levels: number[] = []
    for (let l = Math.ceil(vMin / contour) * contour; l < vMax; l += contour) levels.push(l)
    return levels.map((l) => ({
      l,
      d: isoSegments(F, l)
        .map(([x1, y1, x2, y2]) => `M${(padL + (x1 / U) * cw).toFixed(1)},${(padT + (y1 / U) * ch).toFixed(1)}L${(padL + (x2 / U) * cw).toFixed(1)},${(padT + (y2 / U) * ch).toFixed(1)}`)
        .join(''),
    }))
  }, [at, gridW, gridH, nE, nS, cw, ch, vMin, vMax, contour])

  /* Right column: smile (top) and ATM term structure (bottom). */
  const rx0 = heatW + 32
  const rW = Math.max(0, width - rx0 - 8)
  const sPadL = 34
  const smileH = Math.round((bodyH - 24) * 0.56)
  const termTop = smileH + 34
  const termH = bodyH - termTop - 2
  const [yLo, yHi] = niceDomain(vMin - 0.5, vMax + 0.5, 4)
  const sx = scale(strikes[0], strikes[nS - 1], rx0 + sPadL, rx0 + rW)
  const sy = scale(yLo, yHi, padT + smileH - 22, padT + 26)
  const logD = (d: number) => Math.log(d)
  const tx = scale(logD(expiries[0].days), logD(expiries[nE - 1].days), rx0 + sPadL + 6, rx0 + rW - 6)
  const [aLo, aHi] = niceDomain(Math.min(...atm) - 0.4, Math.max(...atm) + 0.4, 3)
  const ty = scale(aLo, aHi, termTop + termH - 22, termTop + 18)

  const onHeat = (px: number, py: number) => {
    setKbd(false)
    if (px >= padL && px <= padL + gridW && py >= padT && py <= padT + gridH) {
      setRowPeek(null)
      return setHover({ i: clamp(Math.floor((py - padT) / ch), 0, nE - 1), j: clamp(Math.floor((px - padL) / cw), 0, nS - 1) })
    }
    // smile panel: snap to strike on the active row
    if (px >= rx0 + sPadL - 6 && px <= rx0 + rW + 6 && py <= padT + smileH) {
      let j = 0
      strikes.forEach((k, jj) => {
        if (Math.abs(sx(k) - px) < Math.abs(sx(strikes[j]) - px)) j = jj
      })
      return setHover({ i: rowPeek ?? sel, j, smile: true })
    }
    // term panel: peek an expiry
    if (px >= rx0 && py >= termTop) {
      let i = 0
      expiries.forEach((x, ii) => {
        if (Math.abs(tx(logD(x.days)) - px) < Math.abs(tx(logD(expiries[i].days)) - px)) i = ii
      })
      setHover(null)
      return setRowPeek(i)
    }
    setHover(null)
    setRowPeek(null)
  }

  const onClick = () => {
    if (hover) select(hover.i)
    else if (rowPeek != null) select(rowPeek)
  }
  const clear = () => {
    setHover(null)
    setRowPeek(null)
  }
  const ptr = plotPointer(width, onHeat, clear)
  const onKey = (e: KeyboardEvent) => {
    const cur = hover && !hover.smile ? hover : null
    const base = cur ?? { i: sel, j: atmIdx }
    let next: { i: number; j: number } | null | undefined
    if (e.key === 'ArrowUp') next = cur ? { ...base, i: Math.max(0, base.i - 1) } : base
    else if (e.key === 'ArrowDown') next = cur ? { ...base, i: Math.min(nE - 1, base.i + 1) } : base
    else if (e.key === 'ArrowLeft') next = cur ? { ...base, j: Math.max(0, base.j - 1) } : base
    else if (e.key === 'ArrowRight') next = cur ? { ...base, j: Math.min(nS - 1, base.j + 1) } : base
    else if (e.key === 'Home') next = { ...base, j: 0 }
    else if (e.key === 'End') next = { ...base, j: nS - 1 }
    else if (e.key === 'Enter' || e.key === ' ') {
      if (cur) select(cur.i)
      next = cur ?? base
    } else if (e.key === 'Escape') next = null
    if (next === undefined) return
    e.preventDefault()
    setRowPeek(null)
    setKbd(next != null)
    setHover(next)
  }

  const kLabel = (k: number) => `${Math.round(k * 100)}`
  const mTicks = strikes.filter((k) => Math.abs(Math.round(k * 100) % 10) < 1e-6)
  const smilePath = (i: number) => smoothPath(strikes.map((k, j) => [sx(k), sy(iv[i][j])]))

  /* Legend */
  const legW = Math.min(gridW, 300)
  const legX = padL + gridW - legW
  const legY = padT + gridH + axisH + 6

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="mb-3 flex h-[34px] items-center gap-x-5 overflow-hidden border-b border-border pb-2">
        <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-[12.5px] font-semibold text-fg">{expiries[active].label}</span>
          <span className="num text-[11.5px] text-fg-3">{expiries[active].days}d</span>
        </span>
        <Stat label="ATM">{fx(atm[active], 2)}%</Stat>
        <Stat label={`${kLabel(wings[0])}/${kLabel(wings[1])} RR`} color={rr(active) < 0 ? 'var(--red)' : 'var(--green)'}>
          {sg(rr(active), 2)}
        </Stat>
        <Stat label="Fly">{sg(bf(active), 2)}</Stat>
        {spot != null && <Stat label="Spot">{fx(spot, 2)}</Stat>}
        <span className="ml-auto hidden text-[11px] text-fg-3 @3xl/app:inline">Click a row to pin an expiry</span>
      </div>

      <div
        ref={ref}
        role="img"
        aria-label={ariaLabel ?? `Implied volatility surface, ${nE} expiries by ${nS} strikes, ${fx(vMin, 1)}% to ${fx(vMax, 1)}%; ${expiries[sel].label} ATM ${fx(atm[sel], 2)}%`}
        tabIndex={0}
        className="relative w-full outline-none"
        {...ptr}
        style={{ ...ptr.style, height: bodyH, cursor: 'crosshair' }}
        onClick={onClick}
        onKeyDown={onKey}
        onBlur={() => {
          clear()
          setKbd(false)
        }}
      >
        {width > 0 && (
          <>
            <canvas
              ref={canvas}
              className="anim-fade absolute rounded-[3px]"
              style={{ left: padL, top: padT, width: gridW, height: gridH }}
            />
            <svg width={width} height={bodyH} className="absolute inset-0 block">
              <defs>
                <linearGradient id={`${uid}-smile`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="var(--accent)" stopOpacity={0.2} />
                  <stop offset="1" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
              </defs>

              {/* contours */}
              <g pointerEvents="none">
                {contours.map((c) => (
                  <path
                    key={c.l}
                    d={c.d}
                    fill="none"
                    stroke="var(--surface)"
                    strokeOpacity={c.l % (contour * 2) === 0 ? 0.7 : 0.38}
                    strokeWidth={c.l % (contour * 2) === 0 ? 1 : 0.75}
                  />
                ))}
              </g>

              {/* ATM column marker */}
              <line x1={nodeX(atmIdx)} x2={nodeX(atmIdx)} y1={padT} y2={padT + gridH} stroke="var(--surface)" strokeOpacity={0.6} strokeDasharray="2 3" />

              {/* expiry labels */}
              {expiries.map((x, i) => (
                <text
                  key={x.label}
                  x={padL - 8}
                  y={nodeY(i) + 3.8}
                  textAnchor="end"
                  className={cn('num text-[11px]', i === active ? 'fill-fg font-semibold' : 'fill-fg-3')}
                >
                  {x.label}
                </text>
              ))}

              {/* moneyness axis */}
              {strikes.map((k, j) => {
                const major = mTicks.includes(k)
                return (
                  <g key={k}>
                    <line x1={nodeX(j)} x2={nodeX(j)} y1={padT + gridH} y2={padT + gridH + (major ? 5 : 3)} stroke={major ? 'var(--fg-3)' : 'var(--fg-4)'} />
                    {major && (
                      <>
                        <text x={nodeX(j)} y={padT + gridH + 17} textAnchor="middle" className={cn('num text-[11px]', hover?.j === j ? 'fill-fg font-semibold' : 'fill-fg-2')}>
                          {kLabel(k)}%
                        </text>
                        {spot != null && (
                          <text x={nodeX(j)} y={padT + gridH + 30} textAnchor="middle" className="num fill-fg-4 text-[10px]">
                            {fx(Math.round(spot * k), 0)}
                          </text>
                        )}
                      </>
                    )}
                  </g>
                )
              })}

              {/* selected / active rows */}
              <rect x={padL - 0.5} y={padT + sel * ch} width={gridW + 1} height={ch} fill="none" stroke="var(--fg)" strokeWidth={1.5} rx={2} />
              <path d={`M${padL - 36},${nodeY(sel) - 4}l5,4l-5,4z`} fill="var(--fg)" />
              {active !== sel && (
                <rect x={padL - 0.5} y={padT + active * ch} width={gridW + 1} height={ch} fill="none" stroke="var(--fg)" strokeOpacity={0.55} strokeDasharray="3 2" rx={2} />
              )}

              {/* hover node */}
              {hover && (
                <g pointerEvents="none">
                  <line x1={padL} x2={padL + gridW} y1={nodeY(hover.i)} y2={nodeY(hover.i)} stroke="var(--surface)" strokeOpacity={0.5} />
                  <line x1={nodeX(hover.j)} x2={nodeX(hover.j)} y1={padT} y2={padT + gridH} stroke="var(--surface)" strokeOpacity={0.5} />
                  <circle cx={nodeX(hover.j)} cy={nodeY(hover.i)} r={5} fill="none" stroke="var(--surface)" strokeWidth={2} />
                  <circle cx={nodeX(hover.j)} cy={nodeY(hover.i)} r={6.5} fill="none" stroke="var(--fg)" strokeWidth={1} />
                  {kbd && <circle {...ringCircle(nodeX(hover.j), nodeY(hover.i), 7)} />}
                </g>
              )}

              {/* colour legend */}
              <g>
                <text x={padL} y={legY + 9} className="fill-fg-3 text-[10px] font-medium tracking-[0.04em] uppercase">
                  Implied vol
                </text>
                <clipPath id={`${uid}-leg`}>
                  <rect x={legX} y={legY} width={legW} height={8} rx={4} />
                </clipPath>
                <g clipPath={`url(#${uid}-leg)`}>
                  {lutCss.map((c, b) => (
                    <rect key={b} x={legX + (b / lutCss.length) * legW} y={legY} width={legW / lutCss.length - (b < lutCss.length - 1 ? 1 : 0)} height={8} fill={c} />
                  ))}
                </g>
                {ticks(bLo, bHi, 5).map((t) => (
                  <text key={t} x={legX + ((t - bLo) / (bHi - bLo)) * legW} y={legY + 21} textAnchor="middle" className="num fill-fg-3 text-[10px]">
                    {plain(t, locale)}
                  </text>
                ))}
              </g>

              {/* ---------- smile ---------- */}
              <text x={rx0} y={padT + 8} className="fill-fg-2 text-[11px] font-semibold">
                Smile
                <tspan className="fill-fg-3 font-normal" dx={6}>
                  {expiries[active].label} · IV by moneyness
                </tspan>
              </text>
              {ticks(yLo, yHi, 4).map((t) => (
                <g key={t}>
                  <line x1={rx0 + sPadL} x2={rx0 + rW} y1={Math.round(sy(t)) + 0.5} y2={Math.round(sy(t)) + 0.5} stroke="var(--border)" strokeDasharray="2 4" />
                  <text x={rx0 + sPadL - 6} y={sy(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[10.5px]">
                    {plain(t, locale)}%
                  </text>
                </g>
              ))}
              <line x1={sx(1)} x2={sx(1)} y1={padT + 26} y2={padT + smileH - 22} stroke="var(--fg-4)" strokeDasharray="2 3" />
              <text x={sx(1)} y={padT + smileH - 26} dx={4} className="fill-fg-4 text-[10px] font-medium">
                ATM
              </text>
              {expiries.map((_, i) =>
                i === active ? null : <path key={i} d={smilePath(i)} fill="none" stroke="var(--fg-4)" strokeOpacity={0.45} strokeWidth={1} />,
              )}
              <path d={`${smilePath(active)}L${sx(strikes[nS - 1])},${padT + smileH - 22}L${sx(strikes[0])},${padT + smileH - 22}Z`} fill={`url(#${uid}-smile)`} />
              <path d={smilePath(active)} fill="none" stroke="var(--accent)" strokeWidth={2} />
              {strikes.map((k, j) => (
                <circle
                  key={k}
                  cx={sx(k)}
                  cy={sy(iv[active][j])}
                  r={hover?.j === j && hover.i === active ? 4.5 : 2.25}
                  fill={hover?.j === j && hover.i === active ? 'var(--surface)' : 'var(--accent)'}
                  stroke="var(--accent)"
                  strokeWidth={2}
                />
              ))}
              {[wings[0], wings[1]].map((k) => (
                <g key={k}>
                  <line x1={sx(k)} x2={sx(k)} y1={sy(ivAtK(active, k)) + 6} y2={padT + smileH - 22} stroke="var(--fg-4)" strokeDasharray="1 2" />
                </g>
              ))}
              <line x1={rx0 + sPadL} x2={rx0 + rW} y1={padT + smileH - 21.5} y2={padT + smileH - 21.5} stroke="var(--border-strong)" />
              {mTicks.map((k, n) => (
                <text key={k} x={sx(k)} y={padT + smileH - 8} textAnchor={n === mTicks.length - 1 ? 'end' : n === 0 ? 'start' : 'middle'} className="num fill-fg-3 text-[10.5px]">
                  {kLabel(k)}%
                </text>
              ))}

              {/* ---------- ATM term structure ---------- */}
              <text x={rx0} y={termTop + 4} className="fill-fg-2 text-[11px] font-semibold">
                ATM term structure
              </text>
              {ticks(aLo, aHi, 3).map((t) => (
                <g key={t}>
                  <line x1={rx0 + sPadL} x2={rx0 + rW} y1={Math.round(ty(t)) + 0.5} y2={Math.round(ty(t)) + 0.5} stroke="var(--border)" strokeDasharray="2 4" />
                  <text x={rx0 + sPadL - 6} y={ty(t) + 3.8} textAnchor="end" className="num fill-fg-3 text-[10.5px]">
                    {plain(t, locale)}%
                  </text>
                </g>
              ))}
              <path d={smoothPath(expiries.map((x, i) => [tx(logD(x.days)), ty(atm[i])]))} fill="none" stroke="var(--accent)" strokeWidth={1.75} />
              {expiries.map((x, i) => {
                const on = i === active
                return (
                  <g key={x.label}>
                    <circle cx={tx(logD(x.days))} cy={ty(atm[i])} r={on ? 4.5 : 2.5} fill={on ? 'var(--surface)' : 'var(--accent)'} stroke="var(--accent)" strokeWidth={2} />
                    {on && (
                      <text x={tx(logD(x.days))} y={ty(atm[i]) - 9} textAnchor="middle" className="num fill-fg text-[10.5px] font-semibold">
                        {fx(atm[i], 2)}%
                      </text>
                    )}
                    <text x={tx(logD(x.days))} y={termTop + termH - 6} textAnchor="middle" className={cn('num text-[10.5px]', on ? 'fill-fg font-semibold' : 'fill-fg-3')}>
                      {x.label}
                    </text>
                  </g>
                )
              })}
              <line x1={rx0 + sPadL} x2={rx0 + rW} y1={termTop + termH - 21.5} y2={termTop + termH - 21.5} stroke="var(--border-strong)" />
            </svg>
          </>
        )}
        {hover && width > 0 && (
          <Tip
            x={hover.smile ? sx(strikes[hover.j]) : nodeX(hover.j)}
            y={hover.smile ? clamp(sy(iv[hover.i][hover.j]), padT + 60, padT + smileH - 60) : nodeY(hover.i)}
            width={hover.smile ? width : heatW + 40}
            w={190}
            title={
              <span className="flex justify-between">
                <span className="font-semibold text-fg">{expiries[hover.i].label}</span>
                <span>{expiries[hover.i].days} days</span>
              </span>
            }
            rows={[
              { label: 'Moneyness', value: `${fx(strikes[hover.j] * 100, 1)}%` },
              ...(spot != null ? [{ label: 'Strike', value: fx(Math.round(spot * strikes[hover.j]), 0) }] : []),
              { label: 'Implied vol', value: `${fx(iv[hover.i][hover.j], 2)}%`, strong: true, color: 'var(--accent)' },
              { label: 'vs ATM', value: `${sg(iv[hover.i][hover.j] - atm[hover.i], 2)} pts` },
            ]}
            footer={hover.i !== sel ? (kbd ? 'Press Enter to pin this expiry' : 'Click to pin this expiry') : undefined}
          />
        )}
      </div>
      <ChartDataTable
        caption="Implied volatility (%) by expiry and moneyness"
        columns={[
          { key: 'expiry', label: 'Expiry' },
          { key: 'days', label: 'Days' },
          ...strikes.map((k) => ({ key: `${+(k * 100).toFixed(4)}%`, label: `${fx(k * 100, 0)}%`, format: (v: unknown) => fx(Number(v), 2) })),
        ]}
        rows={volSurfaceToRows(strikes, expiries, iv)}
      />
    </div>
  )
}
