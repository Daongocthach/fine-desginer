import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { datasourcesApi } from '@/api/datasources.api'
import { gatewaysApi } from '@/api/gateways.api'
import type { DatasourcePayload } from './datasource.types'

export function useDatasources() {
  return useQuery({ queryKey: ['datasources'], queryFn: datasourcesApi.list })
}

export function useProjectDatasources(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: ['datasources', 'project', projectId ?? ''],
    queryFn: () => datasourcesApi.listByProject(projectId!),
    enabled: Boolean(projectId) && enabled,
    staleTime: 30_000,
  })
}

export function useTestDatasourceConnection() {
  return useMutation({ mutationFn: datasourcesApi.testConnection })
}

interface CreateProjectDatasourceInput {
  projectId: string
  datasource: Omit<DatasourcePayload, 'projectId' | 'gatewayId'>
}

export function useCreateProjectDatasource() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ projectId, datasource }: CreateProjectDatasourceInput) => {
      const gateways = await gatewaysApi.list()
      const projectGateways = gateways.filter((gateway) => gateway.projectId === projectId)
      const projectGateway =
        projectGateways.find((gateway) => gateway.name === 'Local OPC UA Gateway') ?? projectGateways[0]
      const gateway =
        projectGateway ??
        (await gatewaysApi.create({
          projectId,
          name: 'Local OPC UA Gateway',
          baseUrl: 'http://localhost:3000',
          description: 'Gateway for local OPC UA connections',
        }))

      const created = await datasourcesApi.create({
        ...datasource,
        projectId,
        gatewayId: gateway.id,
      })
      const connection = await datasourcesApi.testConnection(created.id)

      return { datasource: created, connection }
    },
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['datasources'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources', 'project', variables.projectId] }),
        queryClient.invalidateQueries({ queryKey: ['gateways'] }),
      ])
    },
  })
}

export function useBrowseOpcUa() {
  return useMutation({
    mutationFn: ({ id, nodeId, recursive }: { id: string; nodeId?: string; recursive?: boolean }) =>
      datasourcesApi.browseOpcUa(id, { nodeId, recursive }),
  })
}
