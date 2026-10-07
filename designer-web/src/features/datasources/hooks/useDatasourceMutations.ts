import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import i18n from '@/i18n/config'
import { projectKeys } from '@/features/projects/projects.keys'
import { screenKeys } from '@/features/screens/screens.keys'
import { tagKeys, tagValueKeys } from '@/features/tags/tags.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { getErrorMessage } from '@/services/api'
import { datasourceKeys } from '../datasources.keys'
import { createDatasource, deleteDatasource, testDatasourceConnection, updateDatasource } from '../services'
import type {
  ConnectionTestOutcome,
  ConnectionTestResult,
  CreatedDatasourceResult,
  DatasourcePayload,
  DatasourceUpdatePayload,
} from '../types'

export function toConnectionTestOutcome(result: ConnectionTestResult): ConnectionTestOutcome {
  if (result.connected) return { kind: 'connected' }
  if (!result.supported) return { kind: 'unsupported' }
  return { kind: 'unreachable', message: result.message }
}

/** Tests a connection that already exists. Never rejects: a failed test is reported as an outcome. */
export async function runConnectionTest(projectId: string, id: string): Promise<ConnectionTestOutcome> {
  try {
    return toConnectionTestOutcome(await testDatasourceConnection(projectId, id))
  } catch (error) {
    return { kind: 'failed', message: getErrorMessage(error, i18n.t('errors.generic')) }
  }
}

/** Only the project's own connection queries; other projects are untouched. */
function invalidateConnections(queryClient: QueryClient, projectId: string) {
  return queryClient.invalidateQueries({ queryKey: datasourceKeys.project(projectId) })
}

/**
 * Creates a connection, then tests it. The mutation only fails when the
 * connection could not be created; a failing test is returned in `test` so the
 * UI can say "created, but the test failed" instead of inviting a duplicate.
 */
export function useCreateDatasource(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: DatasourcePayload): Promise<CreatedDatasourceResult> => {
      const datasource = await createDatasource(projectId, payload)
      return { datasource, test: await runConnectionTest(projectId, datasource.id) }
    },
    onSuccess: () => invalidateConnections(queryClient, projectId),
  })
}

export function useUpdateDatasource(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DatasourceUpdatePayload }) =>
      updateDatasource(projectId, id, payload),
    onSuccess: () => invalidateConnections(queryClient, projectId),
  })
}

/**
 * Deletes a connection of the project. Its tags and their widget bindings go
 * with it, so tag, tag-value, widget, screen and project caches are refreshed.
 */
export function useDeleteDatasource(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, force = false }: { id: string; force?: boolean }) => deleteDatasource(projectId, id, force),
    onSuccess: async (_datasource, { id }) => {
      queryClient.removeQueries({ queryKey: datasourceKeys.usage(projectId, id) })
      await Promise.all([
        invalidateConnections(queryClient, projectId),
        queryClient.invalidateQueries({ queryKey: tagKeys.all }),
        queryClient.invalidateQueries({ queryKey: tagValueKeys.all }),
        queryClient.invalidateQueries({ queryKey: projectKeys.all }),
        queryClient.invalidateQueries({ queryKey: widgetKeys.all }),
        queryClient.invalidateQueries({ queryKey: screenKeys.all }),
      ])
    },
  })
}
