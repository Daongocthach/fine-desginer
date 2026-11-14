import { useCallback, useState } from 'react'

/** Tracks which factory groups are collapsed. Every group starts expanded. */
export function useScadaFactoryTree() {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())

  const isExpanded = useCallback((factoryId: string) => !collapsed.has(factoryId), [collapsed])

  const toggle = useCallback((factoryId: string) => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(factoryId)) next.delete(factoryId)
      else next.add(factoryId)
      return next
    })
  }, [])

  return { isExpanded, toggle }
}
