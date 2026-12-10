import { useCallback, useMemo, useState } from 'react'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getErrorMessage } from '@/services/api'
import { datasourceKeys } from '../datasources.keys'
import { browseOpcUa } from '../services'
import type { OpcUaBrowseNode } from '../types'
import { ROOT_NODE_KEY } from '../utils/opc-ua.utils'

/** Children requested per browse page. */
export const OPC_UA_BROWSE_PAGE_SIZE = 200

/**
 * Lazily browses the OPC UA address space of one connection, one page of
 * children at a time. Each (parent, page) is its own cached query, so a result
 * can never land in the tree of another connection; mount the consumer with
 * `key={datasourceId}`. `loadMore(parent)` requests the next page of a parent.
 */
export function useOpcUaBrowser(projectId: string, datasourceId: string) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [expandedNodeIds, setExpandedNodeIds] = useState<string[]>([])
  /** Pages requested per parent (1 when first expanded). */
  const [pageCounts, setPageCounts] = useState<Record<string, number>>({})
  /** After Refresh, the server re-browses child lists cached before this time. */
  const [fresherThan, setFresherThan] = useState(0)

  // The root is always loaded; children are loaded once their node is expanded.
  const parentKeys = useMemo(() => [ROOT_NODE_KEY, ...expandedNodeIds], [expandedNodeIds])
  const pages = useMemo(
    () =>
      parentKeys.flatMap((parentKey) =>
        Array.from({ length: pageCounts[parentKey] ?? 1 }, (_, page) => ({ parentKey, page })),
      ),
    [pageCounts, parentKeys],
  )
  const results = useQueries({
    queries: pages.map(({ parentKey, page }) => ({
      queryKey: [...datasourceKeys.browse(projectId, datasourceId, parentKey), page, fresherThan],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        browseOpcUa(
          projectId,
          datasourceId,
          {
            nodeId: parentKey === ROOT_NODE_KEY ? undefined : parentKey,
            cursor: page * OPC_UA_BROWSE_PAGE_SIZE,
            limit: OPC_UA_BROWSE_PAGE_SIZE,
            fresherThan: fresherThan || undefined,
          },
          signal,
        ),
      retry: false,
    })),
  })

  const tree = useMemo(() => {
    const childrenByParent: Record<string, OpcUaBrowseNode[]> = {}
    const totalByParent: Record<string, number> = {}
    const moreByParent: Record<string, boolean> = {}
    const loadingNodeIds = new Set<string>()
    const loadingMoreIds = new Set<string>()
    let truncated = false
    let error = ''
    // Pages of one parent are consecutive and in order; a page is appended only
    // while every earlier page of that parent has arrived.
    const complete = new Map<string, boolean>()
    results.forEach((result, index) => {
      const { parentKey, page } = pages[index]
      if (page === 0) complete.set(parentKey, true)
      if (result.data && complete.get(parentKey)) {
        childrenByParent[parentKey] = [...(childrenByParent[parentKey] ?? []), ...result.data.nodes]
        totalByParent[parentKey] = result.data.total
        moreByParent[parentKey] = result.data.nextCursor !== null
        truncated ||= result.data.truncated
      } else {
        complete.set(parentKey, false)
      }
      if (result.isFetching && !result.data) (page === 0 ? loadingNodeIds : loadingMoreIds).add(parentKey)
      if (result.error && !error) error = getErrorMessage(result.error, t('ioBrowser.cannotBrowse'))
    })
    return { childrenByParent, totalByParent, moreByParent, loadingNodeIds, loadingMoreIds, truncated, error }
  }, [pages, results, t])

  const toggleNode = useCallback((nodeId: string) => {
    setExpandedNodeIds((current) =>
      current.includes(nodeId) ? current.filter((id) => id !== nodeId) : [...current, nodeId],
    )
  }, [])

  const { moreByParent, loadingMoreIds } = tree
  /** Requests the next page of `parentKey`, once the current last page has arrived. */
  const loadMore = useCallback(
    (parentKey: string) => {
      if (!moreByParent[parentKey] || loadingMoreIds.has(parentKey)) return
      setPageCounts((current) => ({ ...current, [parentKey]: (current[parentKey] ?? 1) + 1 }))
    },
    [loadingMoreIds, moreByParent],
  )

  /** Collapses the tree and reloads the root from the server. */
  const refresh = useCallback(() => {
    setExpandedNodeIds([])
    setPageCounts({})
    setFresherThan(Date.now())
    queryClient.removeQueries({ queryKey: datasourceKeys.browseAll(projectId, datasourceId) })
  }, [datasourceId, projectId, queryClient])

  // Stable while the data they read is unchanged, so consumers can memoize on them.
  const isExpanded = useCallback((nodeId: string) => expandedNodeIds.includes(nodeId), [expandedNodeIds])
  const { childrenByParent } = tree
  const hasLoaded = useCallback(
    (nodeId: string) => Object.prototype.hasOwnProperty.call(childrenByParent, nodeId),
    [childrenByParent],
  )
  const hasMore = useCallback((nodeId: string) => Boolean(moreByParent[nodeId]), [moreByParent])

  return { ...tree, expandedNodeIds, fresherThan, isExpanded, hasLoaded, hasMore, toggleNode, loadMore, refresh }
}
