import { useQuery } from '@tanstack/react-query'
import { tagValuesApi, type TagValueMode } from '@/api/tag-values.api'
import { useProjectDatasources } from '@/features/datasources/use-datasources'

export function useTagValues(projectId?: string, mode: TagValueMode = 'simulator', enabled = true) {
  const datasourcesQuery = useProjectDatasources(projectId, enabled)
  return useQuery({
    queryKey: ['tag-values', projectId ?? '', mode, (datasourcesQuery.data ?? []).map(({ id }) => id)],
    queryFn: () => tagValuesApi.snapshot(datasourcesQuery.data ?? [], mode),
    enabled: Boolean(projectId) && enabled && datasourcesQuery.isSuccess,
    refetchInterval: 1_000,
    refetchIntervalInBackground: false,
    staleTime: 1_500,
    retry: false,
  })
}
