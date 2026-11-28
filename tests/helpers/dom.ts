/**
 * jsdom has no layout, no observers and no canvas. These stand-ins give charts a size
 * (so they take their "measured" code path and actually draw) and make the rest inert.
 */
import { vi } from 'vitest'

export const WIDTH = 960
export const HEIGHT = 480

export function installDomMocks({ width = WIDTH, height = HEIGHT } = {}) {
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  vi.stubGlobal('ResizeObserver', Observer)
  vi.stubGlobal('IntersectionObserver', Observer)
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
  window.matchMedia = globalThis.matchMedia
  if (!globalThis.requestAnimationFrame) vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0))
  if (!globalThis.cancelAnimationFrame) vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))

  // Layout: every element reports the same box, so useMeasure() returns a real width.
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => width })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => height })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => width })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => height })
  // Same box from getBoundingClientRect, at the origin, so pointer maths gets clientX/Y unchanged
  // and nothing divides by a zero-sized rect.
  Element.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height, toJSON() {} }) as DOMRect
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.scrollTo = () => {}
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.hasPointerCapture = () => false

  // SVG text metrics.
  const svg = SVGElement.prototype as unknown as Record<string, unknown>
  svg.getBBox = () => ({ x: 0, y: 0, width: 80, height: 14 })
  svg.getComputedTextLength = () => 80
  svg.getTotalLength = () => 400
  svg.getPointAtLength = () => ({ x: 0, y: 0 })
  // SMIL controls on <svg> (jsdom implements none of them).
  for (const m of ['pauseAnimations', 'unpauseAnimations', 'setCurrentTime', 'beginElement', 'endElement']) svg[m] ??= () => {}
  svg.getCurrentTime ??= () => 0
  svg.animationsPaused ??= () => false
  // Text measurement through ranges.
  const rect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 80, bottom: 14, width: 80, height: 14, toJSON() {} })
  Range.prototype.getBoundingClientRect = rect as unknown as typeof Range.prototype.getBoundingClientRect
  Range.prototype.getClientRects = (() => []) as unknown as typeof Range.prototype.getClientRects

  // Canvas: a 2D context that accepts any call.
  const gradient = { addColorStop() {} }
  const ctx: Record<string, unknown> = new Proxy(
    {
      canvas: { width, height },
      measureText: (s: string) => ({ width: String(s).length * 6, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      createPattern: () => null,
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
      getLineDash: () => [],
      isPointInPath: () => false,
    } as Record<string, unknown>,
    {
      get: (target, key: string) => (key in target ? target[key] : () => {}),
      set: (target, key: string, value) => ((target[key] = value), true),
    },
  )
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,'
}
