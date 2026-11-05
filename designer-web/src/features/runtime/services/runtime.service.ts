import type { DatabaseQueryResult } from '@/features/database-connections/types'
import type { ProjectPublication } from '@/features/projects/types'
import type { TagValueMode, TagValueSnapshotResponse, TagWritePayload, TagWriteResult } from '@/features/tags/types'
import type { TagListTablePage } from '@/features/widgets/types'
import { api, ApiError, httpStream, runtimeRequest, withQuery } from '@/services/api'
import type {
  AddRuntimeColumnPayload,
  CreateRuntimeTablePayload,
  RuntimeBackupInfo,
  RuntimeDatabaseInfo,
  RuntimeProjectState,
  RuntimeRowMutationResult,
  RuntimeSchemaDto,
  RuntimeSqlErrorDetails,
  RuntimeSqlRequestDto,
  RuntimeSqlResponseDto,
  RuntimeTableData,
  RuntimeTableInfo,
  SaveRuntimeRowPayload,
} from '../types/runtime.types'

/**
 * Active release for the viewer. With `releaseId` (the release this Runtime build
 * or tab shows) the server answers 409 `RELEASE_OUTDATED` once another release is active.
 */
export function getRuntimePublication(projectId: string, releaseId?: string, signal?: AbortSignal) {
  return runtimeRequest<ProjectPublication>(projectId, withQuery('/publication', { releaseId }), { signal })
}

export function getRuntimeState(projectId: string, signal?: AbortSignal) {
  return runtimeRequest<RuntimeProjectState>(projectId, '/state', { signal })
}

export interface RuntimeLoginCredentials {
  username: string
  password: string
}

export type RuntimeLoginResult =
  | { ok: true; user: { username: string; displayName: string | null; role: string | null } }
  | { ok: false }

export function runtimeLogin(
  projectId: string,
  credentials: RuntimeLoginCredentials,
  signal?: AbortSignal,
) {
  return runtimeRequest<RuntimeLoginResult>(projectId, '/login', {
    method: 'POST',
    body: credentials,
    signal,
  })
}

export function previewLogin(
  projectId: string,
  credentials: RuntimeLoginCredentials,
  signal?: AbortSignal,
) {
  return api.post<RuntimeLoginResult>(
    `/projects/${encodeURIComponent(projectId)}/runtime-data/login`,
    credentials,
    { signal },
  )
}

export function readRuntimeTagValues(
  projectId: string,
  tagIds: readonly string[],
  mode: TagValueMode,
  signal?: AbortSignal,
) {
  return runtimeRequest<TagValueSnapshotResponse>(projectId, '/tag-values', {
    method: 'POST',
    body: { tagIds, mode, consumer: 'runtime' },
    signal,
  })
}

/** One page of the tags of a tag list table; the server applies the table's filter from the active release. */
export function getRuntimeTagListPage(
  projectId: string,
  params: { widgetId: string; offset: number; limit: number },
  signal?: AbortSignal,
) {
  return runtimeRequest<TagListTablePage>(projectId, withQuery('/tags/page', params), { signal })
}

/**
 * Rows of a DATA_TABLE widget of the active release. The server runs the query
 * stored in the release (never one from the client) and shares the result
 * between viewers for a few seconds.
 */
export function getRuntimeDataTable(projectId: string, widgetId: string, signal?: AbortSignal) {
  return runtimeRequest<DatabaseQueryResult>(projectId, `/data-tables/${encodeURIComponent(widgetId)}`, { signal })
}

/** `releaseId`: release shown by the tab; the server refuses the write once it is not active anymore. */
export function writeRuntimeTagValue(projectId: string, payload: TagWritePayload, releaseId?: string) {
  return runtimeRequest<TagWriteResult>(projectId, '/tag-values/write', {
    method: 'POST',
    body: { ...payload, consumer: 'runtime', ...(releaseId ? { releaseId } : {}) },
  })
}

// Runtime SQLite database management per project.

const runtimeDataPath = (projectId: string, path = '') =>
  `/projects/${encodeURIComponent(projectId)}/runtime-data${path}`

export function getRuntimeDatabase(projectId: string, signal?: AbortSignal) {
  return api.get<RuntimeDatabaseInfo>(runtimeDataPath(projectId), { signal })
}

export function createRuntimeBackup(projectId: string) {
  return api.post<RuntimeBackupInfo>(runtimeDataPath(projectId, '/backups'))
}

export async function downloadRuntimeBackup(projectId: string, fileName: string): Promise<Blob> {
  const response = await httpStream(runtimeDataPath(projectId, `/backups/${encodeURIComponent(fileName)}`), {
    method: 'GET',
    headers: { Accept: 'application/vnd.sqlite3' },
  })
  return response.blob()
}

/** Deletes runtime.db (backups are kept); the next use creates it empty. */
export function deleteRuntimeDatabase(projectId: string) {
  return api.delete<null>(runtimeDataPath(projectId))
}

export function deleteRuntimeBackup(projectId: string, fileName: string) {
  return api.delete<null>(runtimeDataPath(projectId, `/backups/${encodeURIComponent(fileName)}`))
}

export function getRuntimeTableData(
  projectId: string,
  table: string,
  params: { offset: number; limit: number },
  signal?: AbortSignal,
) {
  return api.get<RuntimeTableData>(runtimeDataPath(projectId, withQuery(`/tables/${encodeURIComponent(table)}`, params)), {
    signal,
  })
}

export function createRuntimeTable(projectId: string, payload: CreateRuntimeTablePayload) {
  return api.post<RuntimeTableInfo>(runtimeDataPath(projectId, '/tables'), payload)
}

export function dropRuntimeTable(projectId: string, table: string) {
  return api.delete<null>(runtimeDataPath(projectId, `/tables/${encodeURIComponent(table)}`))
}

export function addRuntimeColumn(projectId: string, table: string, payload: AddRuntimeColumnPayload) {
  return api.post<null>(runtimeDataPath(projectId, `/tables/${encodeURIComponent(table)}/columns`), payload)
}

export function insertRuntimeRow(projectId: string, table: string, payload: SaveRuntimeRowPayload) {
  return api.post<RuntimeRowMutationResult>(runtimeDataPath(projectId, `/tables/${encodeURIComponent(table)}/rows`), payload)
}

export function updateRuntimeRow(
  projectId: string,
  table: string,
  rowId: number,
  payload: SaveRuntimeRowPayload,
) {
  return api.patch<RuntimeRowMutationResult>(
    runtimeDataPath(projectId, `/tables/${encodeURIComponent(table)}/rows/${rowId}`),
    payload,
  )
}

export function deleteRuntimeRow(projectId: string, table: string, rowId: number) {
  return api.delete<null>(runtimeDataPath(projectId, `/tables/${encodeURIComponent(table)}/rows/${rowId}`))
}

export function getRuntimeSchema(projectId: string, signal?: AbortSignal) {
  return api.get<RuntimeSchemaDto>(runtimeDataPath(projectId, '/schema'), { signal })
}

export function executeRuntimeSql(projectId: string, payload: RuntimeSqlRequestDto, signal?: AbortSignal) {
  return api.post<RuntimeSqlResponseDto>(runtimeDataPath(projectId, '/sql'), payload, { signal })
}

export function getRuntimeSqlErrorDetails(error: unknown): RuntimeSqlErrorDetails | null {
  if (!error) return null
  if (error instanceof ApiError) {
    if (
      error.code === 'RUNTIME_SQL_ERROR' ||
      error.code === 'RUNTIME_SQL_FORBIDDEN' ||
      error.code === 'RUNTIME_SQL_TIMEOUT'
    ) {
      const data = error.data as Record<string, unknown> | undefined
      if (data) {
        const statementIndex = typeof data.statementIndex === 'number' ? data.statementIndex : 0
        const startLine = typeof data.startLine === 'number' ? data.startLine : 1
        const message = typeof data.message === 'string' ? data.message : error.message
        return { statementIndex, startLine, message }
      }
    }
  }
  return null
}
