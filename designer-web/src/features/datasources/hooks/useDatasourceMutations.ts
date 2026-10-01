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
export async function runConnectionTest(id: string): Promise<ConnectionTestOutcome> {
  try {
    return toConnectionTestOutcome(await testDatasourceConnection(id))
  } catch (error) {
    return { kind: 'failed', message: getErrorMessage(error, i18n.t('errors.generic')) }
  }
}

function invalidateConnections(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: datasourceKeys.all })
}

/**
 * Creates a connection, then tests it. The mutation only fails when the
 * connection could not be created; a failing test is returned in `test` so the
 * UI can say "created, but the test failed" instead of inviting a duplicate.
 */
export function useCreateDatasource() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: DatasourcePayload): Promise<CreatedDatasourceResult> => {
      const datasource = await createDatasource(payload)
      return { datasource, test: await runConnectionTest(datasource.id) }
    },
    onSuccess: () => invalidateConnections(queryClient),
  })
}

export function useUpdateDatasource() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DatasourceUpdatePayload }) => updateDatasource(id, payload),
    onSuccess: () => invalidateConnections(queryClient),
  })
}

/**
 * Deletes the connection for all projects. Its tags and their widget bindings
 * go with it, so tag, tag-value, widget, screen and project caches are refreshed.
 */
export function useDeleteDatasource() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, force = false }: { id: string; force?: boolean }) => deleteDatasource(id, force),
    onSuccess: async (_datasource, { id }) => {
      queryClient.removeQueries({ queryKey: datasourceKeys.usage(id) })
      await Promise.all([
        invalidateConnections(queryClient),
        queryClient.invalidateQueries({ queryKey: tagKeys.all }),
        queryClient.invalidateQueries({ queryKey: tagValueKeys.all }),
        queryClient.invalidateQueries({ queryKey: projectKeys.all }),
        queryClient.invalidateQueries({ queryKey: widgetKeys.all }),
        queryClient.invalidateQueries({ queryKey: screenKeys.all }),
      ])
    },
  })
}
