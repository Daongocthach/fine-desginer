import { api, withQuery } from '@/services/api'
import type {
  BrowseOpcUaOptions,
  ConnectionTestResult,
  Datasource,
  DatasourcePayload,
  DatasourceUpdatePayload,
  DatasourceUsage,
  OpcUaBrowseResult,
  OpcUaReadNodesResult,
} from '../types'

/** Connections belong to one project; every route is scoped by it. */
const base = (projectId: string) => `/projects/${projectId}/datasources`

/** Connections of the project, with `_count.tags`. */
export function listProjectDatasources(projectId: string, signal?: AbortSignal) {
  return api.get<Datasource[]>(base(projectId), { signal })
}
/** Tags and bindings that deleting the connection would remove. */
export function getDatasourceUsage(projectId: string, id: string, signal?: AbortSignal) {
  return api.get<DatasourceUsage>(`${base(projectId)}/${id}/usage`, { signal })
}
export function createDatasource(projectId: string, payload: DatasourcePayload) {
  return api.post<Datasource>(base(projectId), payload)
}
export function updateDatasource(projectId: string, id: string, payload: DatasourceUpdatePayload) {
  return api.patch<Datasource>(`${base(projectId)}/${id}`, payload)
}
/**
 * Deletes the connection and every tag/binding created from it in the project.
 * The server refuses while the project runs, and for a published project unless `force`.
 */
export function deleteDatasource(projectId: string, id: string, force = false) {
  return api.delete<Datasource>(withQuery(`${base(projectId)}/${id}`, { force }))
}
export function testDatasourceConnection(projectId: string, id: string, signal?: AbortSignal) {
  return api.post<ConnectionTestResult>(`${base(projectId)}/${id}/test-connection`, undefined, { signal })
}
/** Direct children of an OPC UA node, one page at a time (or descendants with `recursive`). */
export function browseOpcUa(
  projectId: string,
  id: string,
  { nodeId, recursive, cursor, limit, fresherThan }: BrowseOpcUaOptions = {},
  signal?: AbortSignal,
) {
  return api.get<OpcUaBrowseResult>(
    withQuery(`${base(projectId)}/${id}/browse`, { nodeId, recursive, cursor, limit, fresherThan }),
    { signal },
  )
}
/** Current values of OPC UA nodes, read straight from the connection (no project tags). */
export function readOpcUaNodes(projectId: string, id: string, nodeIds: readonly string[], signal?: AbortSignal) {
  return api.post<OpcUaReadNodesResult>(`${base(projectId)}/${id}/read`, { nodeIds }, { signal })
}
