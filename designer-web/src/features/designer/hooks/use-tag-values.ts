import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { tagValuesApi, type TagValueConsumer, type TagValueMode } from '@/api/tag-values.api'

/**
 * Polls live values for `tagIds` only (see boundTagIds), so the request size
 * follows the open screen rather than the number of tags in the project.
 */
export function useTagValues(
  projectId?: string,
  mode: TagValueMode = 'simulator',
  enabled = true,
  consumer: TagValueConsumer = 'designer',
  tagIds: string[] = [],
) {
  const active = Boolean(projectId) && enabled && tagIds.length > 0
  return useQuery({
    queryKey: ['tag-values', projectId ?? '', mode, consumer, tagIds],
    queryFn: () => tagValuesApi.read(projectId!, tagIds, mode, consumer),
    enabled: active,
    // Keep showing the last values while the tag list changes (screen or popup
    // switch), but never for a disabled query.
    placeholderData: active ? keepPreviousData : undefined,
    // Live values remain responsive without creating a request storm when
    // several designer/runtime views are open at once.
    refetchInterval: 2_000,
    refetchIntervalInBackground: false,
    staleTime: 1_500,
    retry: false,
  })
}
