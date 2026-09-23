import { useQuery } from '@tanstack/react-query'
import { tagValuesApi, type TagValueMode } from '@/api/tag-values.api'

export function useTagValues(projectId?: string, mode: TagValueMode = 'simulator', enabled = true) {
  return useQuery({
    queryKey: ['tag-values', projectId ?? '', mode],
    queryFn: () => tagValuesApi.snapshot(projectId!, mode),
    enabled: Boolean(projectId) && enabled,
    refetchInterval: 1_000,
    staleTime: 0,
    retry: false,
  })
}
