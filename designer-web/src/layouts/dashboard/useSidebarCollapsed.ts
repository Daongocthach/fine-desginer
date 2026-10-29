import { useCallback, useState } from 'react'
import { storage, STORAGE_KEYS } from '@/utils/storage'

/** Whether the desktop sidebar is collapsed to its icon rail; remembered per browser. */
export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => storage.get(STORAGE_KEYS.sidebarCollapsed) === '1')

  const toggle = useCallback(() => {
    setCollapsed((current) => {
      const next = !current
      storage.set(STORAGE_KEYS.sidebarCollapsed, next ? '1' : '0')
      return next
    })
  }, [])

  return { collapsed, toggle }
}
