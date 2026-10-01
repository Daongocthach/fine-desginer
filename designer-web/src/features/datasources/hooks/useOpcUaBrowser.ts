import { useCallback, useMemo, useState } from 'react'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getErrorMessage } from '@/services/api'
import { datasourceKeys } from '../datasources.keys'
import { browseOpcUa } from '../services'
import type { OpcUaBrowseNode } from '../types'
import { ROOT_NODE_KEY } from '../utils/opc-ua.utils'

/**
 * Lazily browses the OPC UA address space of one connection. Each expanded
 * node is its own cached query, so a result can never land in the tree of
 * another connection; mount the consumer with `key={datasourceId}`.
 */
export function useOpcUaBrowser(datasourceId: string) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [expandedNodeIds, setExpandedNodeIds] = useState<string[]>([])

  // The root is always loaded; children are loaded once their node is expanded.
  const parentKeys = useMemo(() => [ROOT_NODE_KEY, ...expandedNodeIds], [expandedNodeIds])
  const results = useQueries({
    queries: parentKeys.map((parentKey) => ({
      queryKey: datasourceKeys.browse(datasourceId, parentKey),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        browseOpcUa(datasourceId, { nodeId: parentKey === ROOT_NODE_KEY ? undefined : parentKey }, signal),
      retry: false,
    })),
  })

  const tree = useMemo(() => {
    const childrenByParent: Record<string, OpcUaBrowseNode[]> = {}
    const loadingNodeIds = new Set<string>()
    let truncated = false
    let error = ''
    results.forEach((result, index) => {
      const parentKey = parentKeys[index]
      if (result.data) {
        childrenByParent[parentKey] = result.data.nodes
        truncated ||= result.data.truncated
      }
      if (result.isFetching && !result.data) loadingNodeIds.add(parentKey)
      if (result.error && !error) error = getErrorMessage(result.error, t('ioBrowser.cannotBrowse'))
    })
    return { childrenByParent, loadingNodeIds, truncated, error }
  }, [parentKeys, results, t])

  const toggleNode = useCallback((nodeId: string) => {
    setExpandedNodeIds((current) =>
      current.includes(nodeId) ? current.filter((id) => id !== nodeId) : [...current, nodeId],
    )
  }, [])

  /** Collapses the tree and reloads the root from the server. */
  const refresh = useCallback(() => {
    setExpandedNodeIds([])
    void queryClient.resetQueries({ queryKey: datasourceKeys.browseAll(datasourceId) })
  }, [datasourceId, queryClient])

  return {
    ...tree,
    expandedNodeIds,
    isExpanded: (nodeId: string) => expandedNodeIds.includes(nodeId),
    hasLoaded: (nodeId: string) => Object.prototype.hasOwnProperty.call(tree.childrenByParent, nodeId),
    toggleNode,
    refresh,
  }
}
