import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CONNECTION_STATUS_REFETCH_MS } from '../constants'
import { datasourceKeys } from '../datasources.keys'
import { getDatasourceUsage, listProjectDatasources, testDatasourceConnection } from '../services'
import type { ConnectionTestResult } from '../types'

/** Connections of the project; other projects' connections are never visible. */
export function useProjectDatasources(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: datasourceKeys.list(projectId ?? ''),
    queryFn: ({ signal }) => listProjectDatasources(projectId ?? '', signal),
    enabled: Boolean(projectId) && enabled,
    staleTime: 30_000,
  })
}
/** Tags and bindings that a delete would remove. Always fetched fresh. */
export function useDatasourceUsage(projectId: string, id?: string) {
  return useQuery({
    queryKey: datasourceKeys.usage(projectId, id ?? ''),
    queryFn: ({ signal }) => getDatasourceUsage(projectId, id ?? '', signal),
    enabled: Boolean(projectId && id),
    staleTime: 0,
  })
}
export type ConnectionStatusMap = Record<string, ConnectionTestResult | null>
/**
 * Tests every listed connection of the project and polls while the page is
 * visible. A failed test yields `null` for that connection instead of failing
 * the whole query.
 */
export function useDatasourceConnectionStatuses(projectId: string, datasourceIds: readonly string[]) {
  const sortedIds = useMemo(() => [...datasourceIds].sort(), [datasourceIds])
  return useQuery({
    queryKey: datasourceKeys.statusesOf(projectId, sortedIds),
    queryFn: async ({ signal }) => {
      const entries = await Promise.all(
        sortedIds.map(async (id) => {
          try {
            return [id, await testDatasourceConnection(projectId, id, signal)] as const
          } catch {
            return [id, null] as const
          }
        }),
      )
      return Object.fromEntries(entries) as ConnectionStatusMap
    },
    enabled: Boolean(projectId) && sortedIds.length > 0,
    staleTime: 10_000,
    refetchInterval: CONNECTION_STATUS_REFETCH_MS,
    refetchIntervalInBackground: false,
    retry: false,
  })
}
