import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { DATABASE_CONNECTIONS_PAGE_SIZE } from '../constants'
import { databaseConnectionKeys } from '../database-connections.keys'
import { getDatabaseSchema, listDatabaseConnections } from '../services'
import { DatabaseConnectionListParams } from '../types'

export function databaseConnectionsOptions(projectId: string, params: DatabaseConnectionListParams) {
  return queryOptions({
    queryKey: databaseConnectionKeys.list(projectId, params),
    queryFn: ({ signal }) => listDatabaseConnections(projectId, params, signal),
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === projectId ? previous : undefined),
  })
}

export function useDatabaseConnections(projectId: string, params: DatabaseConnectionListParams) {
  return useQuery(databaseConnectionsOptions(projectId, params))
}

export function infiniteDatabaseConnectionsOptions(projectId: string, q: string) {
  return infiniteQueryOptions({
    queryKey: databaseConnectionKeys.infinite(projectId, q),
    queryFn: ({ pageParam, signal }) =>
      listDatabaseConnections(
        projectId,
        { q: q || undefined, offset: pageParam, limit: DATABASE_CONNECTIONS_PAGE_SIZE },
        signal,
      ),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const next = lastPage.offset + lastPage.items.length
      return lastPage.items.length > 0 && next < lastPage.total ? next : undefined
    },
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === projectId ? previous : undefined),
  })
}

/** Connections of a project loaded page by page, for the designer sidebar. */
export function useInfiniteDatabaseConnections(projectId: string, q: string) {
  return useInfiniteQuery(infiniteDatabaseConnectionsOptions(projectId, q))
}

/** Tables and columns of a saved connection, read when `enabled` (the card is expanded). */
export function useDatabaseSchema(projectId: string, connectionId: string, enabled: boolean) {
  return useQuery({
    queryKey: databaseConnectionKeys.schema(projectId, connectionId),
    queryFn: ({ signal }) => getDatabaseSchema(projectId, connectionId, signal),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  })
}
