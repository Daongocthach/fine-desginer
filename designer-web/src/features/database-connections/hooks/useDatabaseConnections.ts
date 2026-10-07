import { queryOptions, useQuery } from '@tanstack/react-query'
import { databaseConnectionKeys } from '../database-connections.keys'
import { listDatabaseConnections } from '../services'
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
