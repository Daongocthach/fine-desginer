import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { datasourcesApi } from '@/api/datasources.api'
import type { DatasourcePayload, DatasourceUpdatePayload } from './datasource.types'

/** Global connections, shared by every project. */
export function useDatasources(enabled = true) {
  return useQuery({ queryKey: ['datasources', 'all'], queryFn: datasourcesApi.list, enabled })
}

/** All connections, with `_count.tags` limited to the project's own tags. */
export function useProjectDatasources(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: ['datasources', 'project', projectId ?? ''],
    queryFn: () => datasourcesApi.listByProject(projectId!),
    enabled: Boolean(projectId) && enabled,
    staleTime: 30_000,
  })
}

/** Projects, tags and bindings that a delete would remove. */
export function useDatasourceUsage(id?: string) {
  return useQuery({
    queryKey: ['datasources', 'usage', id ?? ''],
    queryFn: () => datasourcesApi.usage(id!),
    enabled: Boolean(id),
    staleTime: 0,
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

async function invalidateConnections(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['datasources'] }),
    queryClient.invalidateQueries({ queryKey: ['datasource-connection-statuses'] }),
  ])
}

export function useCreateDatasource() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (datasource: DatasourcePayload) => {
      const created = await datasourcesApi.create(datasource)
      const connection = await datasourcesApi.testConnection(created.id)
      return { datasource: created, connection }
    },
    onSuccess: () => invalidateConnections(queryClient),
  })
}

export function useUpdateDatasource() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, datasource }: { id: string; datasource: DatasourceUpdatePayload }) =>
      datasourcesApi.update(id, datasource),
    onSuccess: () => invalidateConnections(queryClient),
  })
}

/** Deletes the connection for all projects, including their tags and bindings. */
export function useDeleteDatasource() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, force = false }: { id: string; force?: boolean }) => datasourcesApi.remove(id, force),
    onSuccess: async () => {
      await Promise.all([
        invalidateConnections(queryClient),
        queryClient.invalidateQueries({ queryKey: ['tags'] }),
        queryClient.invalidateQueries({ queryKey: ['tag-values'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['widgets'] }),
        queryClient.invalidateQueries({ queryKey: ['screens'] }),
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
