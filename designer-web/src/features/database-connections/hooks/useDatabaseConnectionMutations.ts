import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/services/api'
import { databaseConnectionKeys } from '../database-connections.keys'
import {
  createDatabaseConnection,
  deleteDatabaseConnection,
  executeDatabaseQuery,
  listDraftDatabases,
  listSavedDatabases,
  testDraftDatabaseConnection,
  testSavedDatabaseConnection,
  updateDatabaseConnection,
} from '../services'
import {
  CreateDatabaseConnectionPayload,
  DatabaseListPayload,
  DatabaseQueryPayload,
  DraftDatabaseConnectionTestPayload,
  SavedDatabaseConnectionTestPayload,
  UpdateDatabaseConnectionPayload,
} from '../types'

export function useCreateDatabaseConnection(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateDatabaseConnectionPayload) =>
      createDatabaseConnection(projectId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: databaseConnectionKeys.lists(projectId),
      })
    },
    gcTime: 0,
  })
}

export function useUpdateDatabaseConnection(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: UpdateDatabaseConnectionPayload
    }) => updateDatabaseConnection(projectId, id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: databaseConnectionKeys.lists(projectId),
      })
      // The server or database may have changed: browse its tables again.
      queryClient.removeQueries({
        queryKey: databaseConnectionKeys.schema(projectId, variables.id),
      })
    },
    gcTime: 0,
  })
}

export function useDeleteDatabaseConnection(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteDatabaseConnection(projectId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: databaseConnectionKeys.lists(projectId),
      })
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 404) {
        queryClient.invalidateQueries({
          queryKey: databaseConnectionKeys.lists(projectId),
        })
      }
    },
    gcTime: 0,
  })
}

export function useTestDraftDatabaseConnection(projectId: string) {
  return useMutation({
    mutationFn: (payload: DraftDatabaseConnectionTestPayload) =>
      testDraftDatabaseConnection(projectId, payload),
    gcTime: 0,
  })
}

export function useTestSavedDatabaseConnection(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      payload = {},
    }: {
      id: string
      payload?: SavedDatabaseConnectionTestPayload
    }) => testSavedDatabaseConnection(projectId, id, payload),
    onSuccess: (_data, variables) => {
      if (!variables.payload?.override) {
        queryClient.invalidateQueries({
          queryKey: databaseConnectionKeys.lists(projectId),
        })
      }
    },
    gcTime: 0,
  })
}

export function useDatabaseConnectionFormTest(projectId: string) {
  return useMutation({
    mutationFn: (
      params:
        | { kind: 'draft'; payload: DraftDatabaseConnectionTestPayload }
        | { kind: 'saved'; id: string; payload: SavedDatabaseConnectionTestPayload },
    ) => {
      if (params.kind === 'draft') {
        return testDraftDatabaseConnection(projectId, params.payload)
      }
      return testSavedDatabaseConnection(projectId, params.id, params.payload)
    },
    gcTime: 0,
  })
}

/** "Run & load columns" of a DATA_TABLE in the inspector. */
export function useExecuteDatabaseQuery(projectId: string) {
  return useMutation({
    mutationFn: ({ connectionId, payload }: { connectionId: string; payload: DatabaseQueryPayload }) =>
      executeDatabaseQuery(projectId, connectionId, payload),
    gcTime: 0,
  })
}

/** "Load databases" of the connection form: draft config, or a saved connection being edited. */
export function useDatabaseConnectionFormDatabases(projectId: string) {
  return useMutation({
    mutationFn: ({ connectionId, payload }: { connectionId?: string; payload: DatabaseListPayload }) =>
      connectionId
        ? listSavedDatabases(projectId, connectionId, payload)
        : listDraftDatabases(projectId, payload),
    gcTime: 0,
  })
}
