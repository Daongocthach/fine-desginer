import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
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
  // Thousands of IDs would be hashed on every render as part of the key; a
  // digest computed once per list keeps the key small.
  const tagKey = useMemo(() => tagIdsKey(tagIds), [tagIds])
  return useQuery({
    queryKey: ['tag-values', projectId ?? '', mode, consumer, tagKey],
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

/** Count plus a 32-bit FNV-1a digest of the ordered IDs. */
function tagIdsKey(tagIds: string[]): string {
  let hash = 0x811c9dc5
  for (const id of tagIds) {
    for (let index = 0; index < id.length; index += 1) {
      hash ^= id.charCodeAt(index)
      hash = Math.imul(hash, 0x01000193)
    }
    hash ^= 0x2c // separator, so ['ab','c'] and ['a','bc'] differ
    hash = Math.imul(hash, 0x01000193)
  }
  return `${tagIds.length}:${(hash >>> 0).toString(36)}`
}
