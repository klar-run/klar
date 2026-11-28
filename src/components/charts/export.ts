/**
 * Chart export: SVG, PNG and CSV, with no dependencies.
 *
 *   const ref = useRef<HTMLDivElement>(null)
 *   <div ref={ref}>…chart…</div>
 *   exportChartSvg(ref.current!, 'revenue')
 *   exportChartPng(ref.current!, 'revenue', { scale: 2 })
 *   exportCsv([{ month: 'Jan', revenue: 120 }], 'revenue')
 *
 * SVG/PNG inline the resolved CSS custom properties (tokens) and text styles so the
 * file looks the same outside the page. Canvas layers (spectrogram, vol surface)
 * are composited into the PNG.
 */

export interface ExportOptions {
  /** PNG pixel ratio (default 2). */
  scale?: number
  /** Background colour; defaults to the chart's resolved surface colour. */
  background?: string
  /** Padding around the chart in px (default 16). */
  padding?: number
}

const STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'letter-spacing',
  'text-anchor',
  'dominant-baseline',
  'font-variant-numeric',
] as const

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chart'

function resolvedBackground(el: Element) {
  let node: Element | null = el
  while (node) {
    const bg = getComputedStyle(node).backgroundColor
    if (bg && bg !== 'transparent' && !/rgba\(0, 0, 0, 0\)/.test(bg)) return bg
    node = node.parentElement
  }
  return '#ffffff'
}

/** Clone an SVG with computed presentation styles inlined (so var(--x) resolves). */
function inlineSvg(svg: SVGSVGElement): SVGSVGElement {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const src = svg.querySelectorAll('*')
  const dst = clone.querySelectorAll('*')
  const apply = (from: Element, to: Element) => {
    const cs = getComputedStyle(from)
    const parts: string[] = []
    for (const p of STYLE_PROPS) {
      const v = cs.getPropertyValue(p)
      if (v) parts.push(`${p}:${v}`)
    }
    const prev = to.getAttribute('style')
    to.setAttribute('style', parts.join(';') + (prev ? ';' + prev : ''))
    // Attributes written as var(--token) must be resolved too.
    for (const attr of ['fill', 'stroke', 'stop-color', 'color']) {
      const raw = to.getAttribute(attr)
      if (raw && raw.includes('var(')) {
        const value = attr === 'stop-color' ? cs.getPropertyValue('stop-color') : cs.getPropertyValue(attr)
        if (value) to.setAttribute(attr, value)
      }
    }
  }
  apply(svg, clone)
  src.forEach((n, i) => {
    apply(n, dst[i])
    // CSS text-transform isn't an SVG attribute; bake it into the text itself.
    if ((n.tagName === 'text' || n.tagName === 'tspan') && n.childElementCount === 0) {
      const tt = getComputedStyle(n).textTransform
      const t = dst[i].textContent ?? ''
      if (tt === 'uppercase') dst[i].textContent = t.toUpperCase()
      else if (tt === 'lowercase') dst[i].textContent = t.toLowerCase()
    }
  })
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
  return clone
}

/**
 * Combine every <svg> and <canvas> inside `root` into one SVG document positioned
 * as on screen. HTML labels (legends, readouts) are not included; charts keep their
 * essential labels in SVG.
 */
function composeSvg(root: HTMLElement, opts: ExportOptions = {}) {
  const pad = opts.padding ?? 16
  const box = root.getBoundingClientRect()
  const sx = root.offsetWidth ? box.width / root.offsetWidth : 1
  const w = root.offsetWidth
  const h = root.offsetHeight
  const doc = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  doc.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  doc.setAttribute('width', String(w + pad * 2))
  doc.setAttribute('height', String(h + pad * 2))
  doc.setAttribute('viewBox', `0 0 ${w + pad * 2} ${h + pad * 2}`)
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
  bg.setAttribute('width', '100%')
  bg.setAttribute('height', '100%')
  bg.setAttribute('fill', opts.background ?? resolvedBackground(root))
  doc.appendChild(bg)

  const layers = root.querySelectorAll<SVGSVGElement | HTMLCanvasElement>('svg, canvas')
  layers.forEach((layer) => {
    // Skip nested svgs (handled by their parent) and icons inside buttons.
    if (layer instanceof SVGSVGElement && (layer.ownerSVGElement || layer.closest('button'))) return
    const r = layer.getBoundingClientRect()
    if (!r.width || !r.height) return
    const x = (r.left - box.left) / sx + pad
    const y = (r.top - box.top) / sx + pad
    const lw = r.width / sx
    const lh = r.height / sx
    if (layer instanceof HTMLCanvasElement) {
      const img = document.createElementNS('http://www.w3.org/2000/svg', 'image')
      img.setAttribute('x', String(x))
      img.setAttribute('y', String(y))
      img.setAttribute('width', String(lw))
      img.setAttribute('height', String(lh))
      try {
        img.setAttribute('href', layer.toDataURL('image/png'))
        doc.appendChild(img)
      } catch {
        /* tainted canvas: skip */
      }
      return
    }
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    g.setAttribute('transform', `translate(${x} ${y})`)
    const inner = inlineSvg(layer)
    inner.setAttribute('width', String(lw))
    inner.setAttribute('height', String(lh))
    if (!inner.getAttribute('viewBox')) inner.setAttribute('viewBox', `0 0 ${layer.width.baseVal.value || lw} ${layer.height.baseVal.value || lh}`)
    g.appendChild(inner)
    doc.appendChild(g)
  })
  return { doc, width: w + pad * 2, height: h + pad * 2 }
}

/** The chart as an SVG string. */
export function chartToSvgString(root: HTMLElement, opts?: ExportOptions) {
  const { doc } = composeSvg(root, opts)
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(doc)
}

/** Download the chart as SVG. */
export function exportChartSvg(root: HTMLElement, name = 'chart', opts?: ExportOptions) {
  download(new Blob([chartToSvgString(root, opts)], { type: 'image/svg+xml' }), `${slug(name)}.svg`)
}

/** Render the chart to a PNG blob. */
export async function chartToPngBlob(root: HTMLElement, opts: ExportOptions = {}): Promise<Blob> {
  const scale = opts.scale ?? 2
  const { doc, width, height } = composeSvg(root, opts)
  const svgText = new XMLSerializer().serializeToString(doc)
  const img = new Image()
  img.decoding = 'async'
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }))
  try {
    await new Promise<void>((res, rej) => {
      img.onload = () => res()
      img.onerror = () => rej(new Error('Could not rasterise chart'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')!
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0, width, height)
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG encoding failed'))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Download the chart as PNG (2× by default). */
export async function exportChartPng(root: HTMLElement, name = 'chart', opts?: ExportOptions) {
  download(await chartToPngBlob(root, opts), `${slug(name)}.png`)
}

/** Rows (array of flat objects) as RFC 4180 CSV. Column order follows the first row unless given. */
export function toCsv(rows: Record<string, unknown>[], columns?: string[]) {
  const cols = columns ?? Object.keys(rows[0] ?? {})
  const cell = (v: unknown) => {
    if (v == null) return ''
    const s = v instanceof Date ? v.toISOString() : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [cols.map(cell).join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n')
}

/** Download rows as a CSV file (UTF-8 with BOM so Excel opens it correctly). */
export function exportCsv(rows: Record<string, unknown>[], name = 'chart-data', columns?: string[]) {
  download(new Blob(['﻿' + toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' }), `${slug(name)}.csv`)
}
