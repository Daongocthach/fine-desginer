import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { datasourcesApi } from '@/api/datasources.api'
import { gatewaysApi } from '@/api/gateways.api'
import type { DatasourcePayload, DatasourceUpdatePayload } from './datasource.types'

export function useDatasources() {
  return useQuery({ queryKey: ['datasources'], queryFn: datasourcesApi.list })
}

export function useDatasourceLibrary(enabled = true) {
  return useQuery({
    queryKey: ['datasources', 'library'],
    queryFn: datasourcesApi.library,
    enabled,
    staleTime: 30_000,
  })
}

export function useProjectDatasources(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: ['datasources', 'project', projectId ?? ''],
    queryFn: () => datasourcesApi.listByProject(projectId!),
    enabled: Boolean(projectId) && enabled,
    staleTime: 30_000,
  })
}

type DatasourceConnectionStatus = Awaited<ReturnType<typeof datasourcesApi.testConnection>>

export function useDatasourceConnectionStatuses(datasourceIds: string[]) {
  const sortedIds = [...datasourceIds].sort()

  return useQuery({
    queryKey: ['datasource-connection-statuses', ...sortedIds],
    queryFn: async () => {
      const entries = await Promise.all(
        sortedIds.map(async (id) => {
          try {
            return [id, await datasourcesApi.testConnection(id)] as const
          } catch {
            return [id, null] as const
          }
        }),
      )

      return Object.fromEntries(entries) as Record<string, DatasourceConnectionStatus | null>
    },
    enabled: sortedIds.length > 0,
    staleTime: 10_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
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
        queryClient.invalidateQueries({ queryKey: ['datasource-connection-statuses'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources', 'project', variables.projectId] }),
        queryClient.invalidateQueries({ queryKey: ['gateways'] }),
      ])
    },
  })
}

export function useUpdateProjectDatasource() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, datasource }: { projectId: string; id: string; datasource: DatasourceUpdatePayload }) =>
      datasourcesApi.update(id, datasource),
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['datasources'] }),
        queryClient.invalidateQueries({ queryKey: ['datasource-connection-statuses'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources', 'project', variables.projectId] }),
      ])
    },
  })
}

export function useDeleteProjectDatasource() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ projectId, id }: { projectId: string; id: string }) =>
      datasourcesApi.detachFromProject(projectId, id),
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['datasources'] }),
        queryClient.invalidateQueries({ queryKey: ['datasource-connection-statuses'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources', 'project', variables.projectId] }),
      ])
    },
  })
}

export function useAttachProjectDatasource() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ projectId, id }: { projectId: string; id: string }) => datasourcesApi.attachToProject(projectId, id),
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['datasources'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources', 'library'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources', 'project', variables.projectId] }),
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
