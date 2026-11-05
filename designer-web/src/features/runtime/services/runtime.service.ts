import type { DatabaseQueryResult } from '@/features/database-connections/types'
import type { ProjectPublication } from '@/features/projects/types'
import type { TagValueMode, TagValueSnapshotResponse, TagWritePayload, TagWriteResult } from '@/features/tags/types'
import type { TagListTablePage } from '@/features/widgets/types'
import { api, httpStream, runtimeAuthRequest, runtimeRequest, withQuery } from '@/services/api'
import type {
  RuntimeAccessInfo,
  RuntimeAccountList,
  RuntimeAccountUpdatePayload,
  RuntimeAuthEvent,
  RuntimeAuthResponse,
  RuntimeBackupInfo,
  RuntimeDatabaseInfo,
  RuntimeLoginPayload,
  RuntimeOrganization,
  RuntimeProjectState,
  RuntimeRegisterPayload,
  RuntimeRegisterResponse,
  RuntimeRole,
  RuntimeRolePayload,
  RuntimeSettings,
  RuntimeSettingsPayload,
  RuntimeTableData,
  RuntimeUser,
  RuntimeUserCreatePayload,
  RuntimeUserUpdatePayload,
} from '../types/runtime.types'

// Runtime page (public routes; access is decided by the runtime rules of the active release).

export function getRuntimeAccess(projectId: string, signal?: AbortSignal) {
  return runtimeRequest<RuntimeAccessInfo>(projectId, '/access', { signal })
}

export function runtimeLogin(projectId: string, payload: RuntimeLoginPayload) {
  return runtimeAuthRequest<RuntimeAuthResponse>(projectId, '/auth/login', payload)
}

export function runtimeRegister(projectId: string, payload: RuntimeRegisterPayload) {
  return runtimeAuthRequest<RuntimeRegisterResponse>(projectId, '/auth/register', payload)
}

export function runtimeLogout(projectId: string) {
  return runtimeAuthRequest<null>(projectId, '/auth/logout')
}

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

/** Accounts of the project, for roles with `users.view` (managing needs `users.manage`). */
export function getRuntimeAccounts(projectId: string, signal?: AbortSignal) {
  return runtimeRequest<RuntimeAccountList>(projectId, '/accounts', { signal })
}

export function updateRuntimeAccount(projectId: string, userId: string, payload: RuntimeAccountUpdatePayload) {
  return runtimeRequest<RuntimeUser>(projectId, `/accounts/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: payload,
  })
}

// Designer side: runtime access of a project.

const adminPath = (projectId: string, path = '') => `/projects/${encodeURIComponent(projectId)}/runtime${path}`

export function getRuntimeSettings(projectId: string, signal?: AbortSignal) {
  return api.get<RuntimeSettings>(adminPath(projectId, '/settings'), { signal })
}

export function updateRuntimeSettings(projectId: string, payload: RuntimeSettingsPayload) {
  return api.patch<RuntimeSettings>(adminPath(projectId, '/settings'), payload)
}

export function getRuntimeRoles(projectId: string, signal?: AbortSignal) {
  return api.get<RuntimeRole[]>(adminPath(projectId, '/roles'), { signal })
}

export function createRuntimeRole(projectId: string, payload: RuntimeRolePayload) {
  return api.post<RuntimeRole>(adminPath(projectId, '/roles'), payload)
}

export function updateRuntimeRole(projectId: string, roleId: string, payload: RuntimeRolePayload) {
  return api.patch<RuntimeRole>(adminPath(projectId, `/roles/${encodeURIComponent(roleId)}`), payload)
}

export function deleteRuntimeRole(projectId: string, roleId: string) {
  return api.delete<null>(adminPath(projectId, `/roles/${encodeURIComponent(roleId)}`))
}

export function getRuntimeUsers(projectId: string, signal?: AbortSignal) {
  return api.get<RuntimeUser[]>(adminPath(projectId, '/users'), { signal })
}

export function createRuntimeUser(projectId: string, payload: RuntimeUserCreatePayload) {
  return api.post<RuntimeUser>(adminPath(projectId, '/users'), payload)
}

export function updateRuntimeUser(projectId: string, userId: string, payload: RuntimeUserUpdatePayload) {
  return api.patch<RuntimeUser>(adminPath(projectId, `/users/${encodeURIComponent(userId)}`), payload)
}

export function deleteRuntimeUser(projectId: string, userId: string) {
  return api.delete<null>(adminPath(projectId, `/users/${encodeURIComponent(userId)}`))
}

export function getRuntimeUserEvents(projectId: string, userId: string, signal?: AbortSignal) {
  return api.get<RuntimeAuthEvent[]>(adminPath(projectId, `/users/${encodeURIComponent(userId)}/events`), { signal })
}

export function getRuntimeOrganization(projectId: string, signal?: AbortSignal) {
  return api.get<RuntimeOrganization>(adminPath(projectId, '/users/organization'), { signal })
}

/** Designer preview signed in as a test account: checks the credentials, no runtime session is created. */
export function runtimePreviewLogin(projectId: string, payload: RuntimeLoginPayload) {
  return api.post<RuntimeUser>(adminPath(projectId, '/preview-login'), payload)
}

// Runtime SQLite database management.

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

export function deleteRuntimeBackup(projectId: string, fileName: string) {
  return api.delete<null>(runtimeDataPath(projectId, `/backups/${encodeURIComponent(fileName)}`))
}

export function getRuntimeTableData(
  projectId: string,
  table: string,
  params: { offset: number; limit: number },
  signal?: AbortSignal,
) {
  return api.get<RuntimeTableData>(withQuery(runtimeDataPath(projectId, `/tables/${encodeURIComponent(table)}`), params), {
    signal,
  })
}
