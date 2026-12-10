import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getErrorMessage } from '@/services/api'
import { datasourceKeys } from '../datasources.keys'
import { browseOpcUa } from '../services'

export const OPC_UA_SEARCH_LIMIT = 200

/**
 * Searches OPC UA nodes across the connection address space on the server.
 * Only runs when `query` is non-empty; reuses the server's browse cache.
 */
export function useOpcUaSearch(projectId: string, datasourceId: string, query: string, fresherThan: number) {
  const { t } = useTranslation()
  const trimmed = query.trim()
  const result = useQuery({
    queryKey: datasourceKeys.browseSearch(projectId, datasourceId, trimmed, fresherThan),
    queryFn: ({ signal }) =>
      browseOpcUa(
        projectId,
        datasourceId,
        { search: trimmed, limit: OPC_UA_SEARCH_LIMIT, fresherThan: fresherThan || undefined },
        signal,
      ),
    enabled: trimmed.length > 0,
    staleTime: 30_000,
    retry: false,
  })

  return {
    nodes: result.data?.nodes ?? [],
    truncated: result.data?.truncated ?? false,
    isLoading: trimmed.length > 0 && result.isPending,
    isFetching: result.isFetching,
    error: result.error ? getErrorMessage(result.error, t('ioBrowser.cannotBrowse')) : '',
  }
}
