import { useQuery } from '@tanstack/react-query'
import { CONNECTION_DIAGNOSTICS_REFETCH_MS } from '../constants/connection-protocols.constants'
import { datasourceKeys } from '../datasources.keys'
import { getDatasourceDiagnostics } from '../services'

/** Health of the project's connections, refreshed while `enabled` (the view is open). */
export function useDatasourceDiagnostics(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: datasourceKeys.diagnostics(projectId),
    queryFn: ({ signal }) => getDatasourceDiagnostics(projectId, signal),
    enabled: Boolean(projectId) && enabled,
    refetchInterval: enabled ? CONNECTION_DIAGNOSTICS_REFETCH_MS : false,
    staleTime: 0,
  })
}
