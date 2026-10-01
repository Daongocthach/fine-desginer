import { useMemo } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { readTagValues } from '../services'
import { tagValueKeys } from '../tags.keys'
import type { TagValueConsumer, TagValueMode } from '../types'

/** Live values refresh this often while the page is visible. */
export const TAG_VALUES_REFETCH_MS = 2_000

interface UseTagValuesOptions {
  mode?: TagValueMode
  enabled?: boolean
  consumer?: TagValueConsumer
  /** Only these tags are read (see `boundTagIds`), so the request follows the open screen. */
  tagIds?: readonly string[]
}

const NO_TAG_IDS: readonly string[] = []

/** Polls live values for the given tags of a project. */
export function useTagValues(
  projectId: string | undefined,
  { mode = 'simulator', enabled = true, consumer = 'designer', tagIds = NO_TAG_IDS }: UseTagValuesOptions = {},
) {
  const active = Boolean(projectId) && enabled && tagIds.length > 0
  // Thousands of IDs would be hashed on every render as part of the key; a
  // digest computed once per list keeps the key small.
  const tagDigest = useMemo(() => tagIdsDigest(tagIds), [tagIds])
  return useQuery({
    queryKey: tagValueKeys.read(projectId ?? '', mode, consumer, tagDigest),
    queryFn: ({ signal }) => readTagValues(projectId ?? '', tagIds, mode, consumer, signal),
    enabled: active,
    // Keep showing the last values while the tag list changes (screen or popup
    // switch), but never for a disabled query.
    placeholderData: active ? keepPreviousData : undefined,
    // Live values remain responsive without creating a request storm when
    // several designer/runtime views are open at once.
    refetchInterval: TAG_VALUES_REFETCH_MS,
    refetchIntervalInBackground: false,
    staleTime: 1_500,
    retry: false,
  })
}

/** Count plus a 32-bit FNV-1a digest of the ordered IDs. */
export function tagIdsDigest(tagIds: readonly string[]): string {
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
