import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import type { InspectorTab } from '../types'

/** Session-only cache owned by the sidebar, scoped to the current screen. */
export const InspectorScrollContext = createContext<Map<string, number> | null>(null)

export function useInspectorScroll(widgetId: string, tab: InspectorTab) {
  const cache = useContext(InspectorScrollContext)
  const ref = useRef<HTMLDivElement>(null)
  const key = `${widgetId}:${tab}`

  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !cache) return
    element.scrollTop = cache.get(key) ?? 0
    const save = () => cache.set(key, element.scrollTop)
    element.addEventListener('scroll', save)
    return () => {
      save()
      element.removeEventListener('scroll', save)
    }
  }, [cache, key])

  return ref
}
