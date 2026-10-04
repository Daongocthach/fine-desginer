import { createContext, useContext, useMemo } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTagValues } from '@/features/tags/hooks/useTagValues'
import { listProjectTagPage } from '@/features/tags/services/tag.service'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { TagListTableData, TagListTableItem } from '../types'
import type { TagListSettings } from '../utils/tag-table.utils'
import { widgetKeys } from '../widgets.keys'

/** Design canvas: the project's tag pages, without live values. */
export const DESIGNER_TAG_LIST_DATA: TagListTableData = {
  key: 'designer',
  page: (projectId, { q, datasourceId, offset, limit }, signal) =>
    listProjectTagPage(projectId, { q, datasourceId, offset, limit }, signal),
}

export const TagListTableContext = createContext<TagListTableData>(DESIGNER_TAG_LIST_DATA)

/** Pages stay fresh briefly, so paging back and forth does not refetch them. */
const PAGE_STALE_MS = 30_000
const NO_ITEMS: TagListTableItem[] = []
const NO_VALUES: TagValueSnapshot = {}

/**
 * Rows and live values of one page of a tag list table. Only the tags of that
 * page are subscribed; changing page swaps the subscription.
 */
export function useTagListTable(
  widgetId: string,
  projectId: string | undefined,
  settings: TagListSettings,
  page: number,
) {
  const data = useContext(TagListTableContext)
  const { q = '', datasourceId = '', pageSize } = settings
  const offset = (Math.max(1, page) - 1) * pageSize
  const pageQuery = useQuery({
    queryKey: widgetKeys.tagListPage(data.key, projectId ?? '', widgetId, q, datasourceId, offset, pageSize),
    queryFn: ({ signal }) =>
      data.page(
        projectId ?? '',
        { widgetId, q: q || undefined, datasourceId: datasourceId || undefined, offset, limit: pageSize },
        signal,
      ),
    enabled: Boolean(projectId),
    placeholderData: keepPreviousData,
    staleTime: PAGE_STALE_MS,
    retry: false,
  })
  const items = pageQuery.data?.items ?? NO_ITEMS
  const tagIds = useMemo(() => items.map((item) => item.id), [items])
  const valuesQuery = useTagValues(projectId, {
    mode: 'live',
    enabled: Boolean(data.live?.enabled),
    consumer: data.live?.consumer ?? 'designer',
    tagIds,
    source: data.live?.source,
  })
  return {
    items,
    total: pageQuery.data?.total ?? 0,
    loading: pageQuery.isLoading,
    error: pageQuery.error,
    values: data.live?.enabled ? (valuesQuery.data?.values ?? NO_VALUES) : NO_VALUES,
  }
}
