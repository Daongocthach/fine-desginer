import { useCallback } from 'react'
import { keepPreviousData, useQueries, useQuery, useQueryClient, type QueryObserverResult } from '@tanstack/react-query'
import { getProjectTagSummary, listProjectTagPage } from '../services'
import { tagKeys } from '../tags.keys'
import type { TagListPage, TagListSummary, TagUsageFilter } from '../types'

/** Tags per request of the paged tag list. */
export const TAG_LIST_PAGE_SIZE = 200
/** Pages stay fresh briefly so scrolling back and forth does not refetch them. */
const TAG_LIST_STALE_MS = 30_000

/** The summary together with the search and usage filter it was loaded for. */
export interface TagListSummaryResult extends TagListSummary {
  q: string
  usage?: TagUsageFilter
}

/**
 * Tag counts per connection. While a new search loads, the previous result
 * stays (with its own `q`), so pages are always requested for the layout shown.
 */
export function useProjectTagSummary(
  projectId: string | undefined,
  q: string,
  enabled = true,
  usage?: TagUsageFilter,
) {
  return useQuery({
    queryKey: tagKeys.summary(projectId ?? '', q, usage),
    queryFn: async ({ signal }): Promise<TagListSummaryResult> => ({
      ...(await getProjectTagSummary(projectId ?? '', q || undefined, signal, usage)),
      q,
      usage,
    }),
    enabled: Boolean(projectId) && enabled,
    placeholderData: keepPreviousData,
    staleTime: TAG_LIST_STALE_MS,
  })
}

export interface TagPageRequest {
  datasourceId: string
  offset: number
  /** False keeps a page that is not cached yet from being fetched (e.g. while scrolling fast). */
  fetch: boolean
}

export interface TagPagesResult {
  /** Aligned with the requests; undefined while a page is not loaded. */
  pages: Array<TagListPage | undefined>
  error: Error | null
  isFetching: boolean
}

function combinePages(results: Array<QueryObserverResult<TagListPage>>): TagPagesResult {
  return {
    pages: results.map((result) => result.data),
    error: results.find((result) => result.error)?.error ?? null,
    isFetching: results.some((result) => result.isFetching),
  }
}

/** Pages of the tag list (`TAG_LIST_PAGE_SIZE` tags of one connection each). */
export function useProjectTagPages(
  projectId: string | undefined,
  q: string,
  requests: readonly TagPageRequest[],
  usage?: TagUsageFilter,
) {
  return useQueries({
    queries: requests.map(({ datasourceId, offset, fetch }) => ({
      queryKey: tagKeys.page(projectId ?? '', q, datasourceId, offset, TAG_LIST_PAGE_SIZE, usage),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        listProjectTagPage(
          projectId ?? '',
          { q: q || undefined, usage, datasourceId, offset, limit: TAG_LIST_PAGE_SIZE },
          signal,
        ),
      enabled: Boolean(projectId) && fetch,
      staleTime: TAG_LIST_STALE_MS,
    })),
    combine: combinePages,
  })
}

/** Reloads the summary and the pages on screen; other cached pages refetch when shown again. */
export function useRefreshTagList(projectId: string | undefined) {
  const queryClient = useQueryClient()
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: tagKeys.list(projectId ?? '') }),
    [projectId, queryClient],
  )
}

/** Bounded server-side search for the sidebar watch list, loaded only while choosing tags. */
export function useWatchTagSearch(projectId: string, search: string, enabled: boolean) {
  return useQuery({
    queryKey: tagKeys.page(projectId, search, '', 0, 100),
    queryFn: ({ signal }) => listProjectTagPage(projectId, { q: search || undefined, offset: 0, limit: 100 }, signal),
    enabled,
    staleTime: TAG_LIST_STALE_MS,
  })
}
