import { isRuntimeDbConnectionId } from '@/features/database-connections/constants/runtime-db.constants'
import { api, withQuery } from '@/services/api'
import {
  CreateDatabaseConnectionPayload,
  DatabaseConnection,
  DatabaseConnectionListParams,
  DatabaseConnectionPage,
  DatabaseConnectionTestResult,
  DatabaseListPayload,
  DatabaseListResult,
  DatabaseSchemaResult,
  DatabaseQueryPayload,
  DatabaseQueryResult,
  DraftDatabaseConnectionTestPayload,
  SavedDatabaseConnectionTestPayload,
  UpdateDatabaseConnectionPayload,
} from '../types'

const base = (projectId: string) => `/projects/${projectId}/database-connections`

export function listDatabaseConnections(
  projectId: string,
  params: DatabaseConnectionListParams,
  signal?: AbortSignal,
): Promise<DatabaseConnectionPage> {
  return api.get<DatabaseConnectionPage>(
    withQuery(base(projectId), {
      q: params.q || undefined,
      offset: params.offset,
      limit: params.limit,
    }),
    { signal },
  )
}

export function createDatabaseConnection(
  projectId: string,
  payload: CreateDatabaseConnectionPayload,
): Promise<DatabaseConnection> {
  return api.post<DatabaseConnection>(base(projectId), payload)
}

export function updateDatabaseConnection(
  projectId: string,
  id: string,
  payload: UpdateDatabaseConnectionPayload,
): Promise<DatabaseConnection> {
  return api.patch<DatabaseConnection>(`${base(projectId)}/${id}`, payload)
}

export function deleteDatabaseConnection(projectId: string, id: string): Promise<{ id: string }> {
  return api.delete<{ id: string }>(`${base(projectId)}/${id}`)
}

export function testDraftDatabaseConnection(
  projectId: string,
  payload: DraftDatabaseConnectionTestPayload,
): Promise<DatabaseConnectionTestResult> {
  return api.post<DatabaseConnectionTestResult>(`${base(projectId)}/test`, payload)
}

export function testSavedDatabaseConnection(
  projectId: string,
  id: string,
  payload: SavedDatabaseConnectionTestPayload = {},
): Promise<DatabaseConnectionTestResult> {
  return api.post<DatabaseConnectionTestResult>(`${base(projectId)}/${id}/test`, payload)
}

/**
 * Runs a DATA_TABLE query on a saved connection, or on the project's runtime
 * database for the runtime connection (designer preview, EDIT permission).
 */
export function executeDatabaseQuery(
  projectId: string,
  id: string,
  payload: DatabaseQueryPayload,
  signal?: AbortSignal,
): Promise<DatabaseQueryResult> {
  if (isRuntimeDbConnectionId(id))
    return api.post<DatabaseQueryResult>(`/projects/${projectId}/runtime-data/db-query`, payload, { signal })
  return api.post<DatabaseQueryResult>(`${base(projectId)}/${id}/query`, payload, { signal })
}

/** Lists the databases of a draft server configuration (connection form). */
export function listDraftDatabases(projectId: string, payload: DatabaseListPayload): Promise<DatabaseListResult> {
  return api.post<DatabaseListResult>(`${base(projectId)}/databases`, payload)
}

/** Lists the databases while editing a saved connection (saved password if none is given). */
export function listSavedDatabases(
  projectId: string,
  id: string,
  payload: DatabaseListPayload,
): Promise<DatabaseListResult> {
  return api.post<DatabaseListResult>(`${base(projectId)}/${id}/databases`, payload)
}

/** Tables, views and columns of a saved connection (EDIT permission). */
export function getDatabaseSchema(projectId: string, id: string, signal?: AbortSignal): Promise<DatabaseSchemaResult> {
  return api.get<DatabaseSchemaResult>(`${base(projectId)}/${id}/schema`, { signal })
}
