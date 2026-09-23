import { useMutation, useQuery } from '@tanstack/react-query'
import { datasourcesApi } from '@/api/datasources.api'

export function useDatasources() {
  return useQuery({ queryKey: ['datasources'], queryFn: datasourcesApi.list })
}

export function useTestDatasourceConnection() {
  return useMutation({ mutationFn: datasourcesApi.testConnection })
}

export function useBrowseOpcUa() {
  return useMutation({
    mutationFn: ({ id, nodeId }: { id: string; nodeId?: string }) => datasourcesApi.browseOpcUa(id, nodeId),
  })
}
