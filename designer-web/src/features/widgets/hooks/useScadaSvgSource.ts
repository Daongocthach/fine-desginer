import { useEffect, useReducer } from 'react'
import { loadScadaSource, peekScadaSource, type ScadaSvgSource } from '../utils/scada-symbol-render.utils'

/**
 * The parsed SVG of a bundled multi-color symbol. `undefined` while it loads (a symbol that
 * was loaded before is returned at once), `null` when the symbol has no usable file.
 */
export function useScadaSvgSource(symbolId: string | undefined): ScadaSvgSource | null | undefined {
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const cached = symbolId ? peekScadaSource(symbolId) : null
  useEffect(() => {
    if (!symbolId || cached !== undefined) return
    let active = true
    void loadScadaSource(symbolId).then(() => {
      if (active) refresh()
    })
    return () => {
      active = false
    }
  }, [symbolId, cached])
  return cached
}
