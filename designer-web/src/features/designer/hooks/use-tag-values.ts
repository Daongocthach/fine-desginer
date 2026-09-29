import { useQuery } from '@tanstack/react-query'
import { tagValuesApi, type TagValueConsumer, type TagValueMode } from '@/api/tag-values.api'
import { useProjectDatasources } from '@/features/datasources/use-datasources'

export function useTagValues(
  projectId?: string,
  mode: TagValueMode = 'simulator',
  enabled = true,
  consumer: TagValueConsumer = 'designer',
) {
  const datasourcesQuery = useProjectDatasources(projectId, enabled)
  return useQuery({
    queryKey: ['tag-values', projectId ?? '', mode, consumer, (datasourcesQuery.data ?? []).map(({ id }) => id)],
    queryFn: () => tagValuesApi.snapshot(projectId!, datasourcesQuery.data ?? [], mode, consumer),
    enabled: Boolean(projectId) && enabled && datasourcesQuery.isSuccess,
    // Live values remain responsive without creating a request storm when
    // several designer/runtime views are open at once.
    refetchInterval: 2_000,
    refetchIntervalInBackground: false,
    staleTime: 1_500,
    retry: false,
  })
}
