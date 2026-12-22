import { useCallback, useState } from 'react'
import type { RefCallback } from 'react'

/** Måler et elements bredde, så et diagram kan tegnes i den rigtige størrelse */
export function useBredde<T extends HTMLElement>(): [RefCallback<T>, number] {
  const [bredde, setBredde] = useState(0)
  const ref = useCallback((el: T | null) => {
    if (!el) return
    const maaler = new ResizeObserver(([maal]) => setBredde(Math.round(maal.contentRect.width)))
    maaler.observe(el)
    return () => maaler.disconnect()
  }, [])
  return [ref, bredde]
}
