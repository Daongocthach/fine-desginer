import { useQuery } from '@tanstack/react-query'
import { databaseConnectionKeys } from '../database-connections.keys'
import { listDatabaseConnections } from '../services'
import { DatabaseConnectionListParams } from '../types'

export function useDatabaseConnections(
  projectId: string,
  params: DatabaseConnectionListParams,
) {
  return useQuery({
    queryKey: databaseConnectionKeys.list(projectId, params),
    queryFn: ({ signal }) => listDatabaseConnections(projectId, params, signal),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === projectId ? previous : undefined,
  })
}
