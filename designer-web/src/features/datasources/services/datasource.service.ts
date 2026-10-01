import { api, withQuery } from '@/services/api'
import type {
  BrowseOpcUaOptions,
  ConnectionTestResult,
  Datasource,
  DatasourcePayload,
  DatasourceUpdatePayload,
  DatasourceUsage,
  OpcUaBrowseResult,
} from '../types'

/** Every global connection, with `_count.tags` over all projects. */
export function listDatasources(signal?: AbortSignal) {
  return api.get<Datasource[]>('/datasources', { signal })
}

/** Every global connection, with `_count.tags` limited to the project's own tags. */
export function listProjectDatasources(projectId: string, signal?: AbortSignal) {
  return api.get<Datasource[]>(`/projects/${projectId}/datasources`, { signal })
}

/** Projects, tags and bindings that deleting the connection would remove. */
export function getDatasourceUsage(id: string, signal?: AbortSignal) {
  return api.get<DatasourceUsage>(`/datasources/${id}/usage`, { signal })
}

export function createDatasource(payload: DatasourcePayload) {
  return api.post<Datasource>('/datasources', payload)
}

export function updateDatasource(id: string, payload: DatasourceUpdatePayload) {
  return api.patch<Datasource>(`/datasources/${id}`, payload)
}

/**
 * Deletes the connection and every tag/binding created from it in all projects.
 * The server refuses while a using project runs, and for published projects unless `force`.
 */
export function deleteDatasource(id: string, force = false) {
  return api.delete<Datasource>(withQuery(`/datasources/${id}`, { force }))
}

export function testDatasourceConnection(id: string, signal?: AbortSignal) {
  return api.post<ConnectionTestResult>(`/datasources/${id}/test-connection`, undefined, { signal })
}

export function browseOpcUa(id: string, { nodeId, recursive }: BrowseOpcUaOptions = {}, signal?: AbortSignal) {
  return api.get<OpcUaBrowseResult>(withQuery(`/datasources/${id}/browse`, { nodeId, recursive }), { signal })
}
