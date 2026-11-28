import { useLayoutEffect, useRef, useState } from 'react'

/** Tracks an element's content box so SVG charts can draw in real pixels. */
export function useMeasure<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const r = el.getBoundingClientRect()
      // offsetWidth ignores ancestor transforms (scaled previews), rect does not.
      const width = el.offsetWidth || r.width
      const height = el.offsetHeight || r.height
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return [ref, size] as const
}
