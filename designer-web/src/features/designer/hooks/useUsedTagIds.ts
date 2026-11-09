import { useEffect, useMemo } from 'react'
import { useDesignerStore } from '../stores/designer.store'
import { useTagUsages } from './useTagUsages'

/** Refresh the project cross-reference after the open screen is saved. */
export function useUsedTagIds(projectId: string) {
  const saveState = useDesignerStore((state) => state.saveState)
  const serverVersion = useDesignerStore((state) => state.serverVersion)
  const { data, refetch } = useTagUsages(projectId)

  useEffect(() => {
    if (saveState === 'saved') void refetch()
  }, [saveState, serverVersion, refetch])

  return useMemo(() => new Set(data?.usages.map((usage) => usage.tagId.toLowerCase()) ?? []), [data])
}
