import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CONNECTION_STATUS_REFETCH_MS } from '../constants'
import { datasourceKeys } from '../datasources.keys'
import { getDatasourceUsage, listDatasources, listProjectDatasources, testDatasourceConnection } from '../services'
import type { ConnectionTestResult } from '../types'

/** Global connections, shared by every project. */
export function useDatasources(enabled = true) {
  return useQuery({
    queryKey: datasourceKeys.list(),
    queryFn: ({ signal }) => listDatasources(signal),
    enabled,
  })
}

/** All connections, with `_count.tags` limited to the project's own tags. */
export function useProjectDatasources(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: datasourceKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => listProjectDatasources(projectId ?? '', signal),
    enabled: Boolean(projectId) && enabled,
    staleTime: 30_000,
  })
}

/** Projects, tags and bindings that a delete would remove. Always fetched fresh. */
export function useDatasourceUsage(id?: string) {
  return useQuery({
    queryKey: datasourceKeys.usage(id ?? ''),
    queryFn: ({ signal }) => getDatasourceUsage(id ?? '', signal),
    enabled: Boolean(id),
    staleTime: 0,
  })
}

export type ConnectionStatusMap = Record<string, ConnectionTestResult | null>

/**
 * Tests every listed connection and polls while the page is visible. A failed
 * test yields `null` for that connection instead of failing the whole query.
 */
export function useDatasourceConnectionStatuses(datasourceIds: readonly string[]) {
  const sortedIds = useMemo(() => [...datasourceIds].sort(), [datasourceIds])
  return useQuery({
    queryKey: datasourceKeys.statusesOf(sortedIds),
    queryFn: async ({ signal }) => {
      const entries = await Promise.all(
        sortedIds.map(async (id) => {
          try {
            return [id, await testDatasourceConnection(id, signal)] as const
          } catch {
            return [id, null] as const
          }
        }),
      )
      return Object.fromEntries(entries) as ConnectionStatusMap
    },
    enabled: sortedIds.length > 0,
    staleTime: 10_000,
    refetchInterval: CONNECTION_STATUS_REFETCH_MS,
    refetchIntervalInBackground: false,
    retry: false,
  })
}
