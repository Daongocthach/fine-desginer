import { api, withQuery } from '@/services/api'
import type {
  BrowseOpcUaOptions,
  ConnectionTestResult,
  Datasource,
  DatasourcePayload,
  DatasourceUpdatePayload,
  DatasourceUsage,
  ModbusReadRequest,
  ModbusWriteRequest,
  ModbusWriteResult,
  ModbusReadResult,
  ModbusTestRequest,
  ModbusTestResult,
  OpcUaBrowseResult,
  OpcUaReadNodesResult,
  ProjectDatasourceDiagnostics,
} from '../types'

/** Connections belong to one project; every route is scoped by it. */
const base = (projectId: string) => `/projects/${projectId}/datasources`

/** Connections of the project, with `_count.tags`. */
export function listProjectDatasources(projectId: string, signal?: AbortSignal) {
  return api.get<Datasource[]>(base(projectId), { signal })
}
/** Health of every connection of the project; the server contacts no device. */
export function getDatasourceDiagnostics(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectDatasourceDiagnostics>(`${base(projectId)}/diagnostics`, { signal })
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

/**
 * Tests a Modbus TCP connection: TCP, then a read of `tagId`, the `probe`
 * range or the first tag of the connection. The response tells TCP and Modbus apart.
 */
export function testModbusConnection(projectId: string, id: string, request: ModbusTestRequest = {}) {
  return api.post<ModbusTestResult>(`${base(projectId)}/${id}/test-connection`, request)
}

/** Reads registers/bits of a Modbus connection without creating tags (PLC errors are in `status`). */
export function readModbus(projectId: string, id: string, request: ModbusReadRequest) {
  return api.post<ModbusReadResult>(`${base(projectId)}/${id}/modbus/read`, request)
}
/** Direct children of an OPC UA node, one page at a time (or descendants with `recursive`). */
export function browseOpcUa(
  projectId: string,
  id: string,
  { nodeId, recursive, cursor, limit, fresherThan, search }: BrowseOpcUaOptions = {},
  signal?: AbortSignal,
) {
  return api.get<OpcUaBrowseResult>(
    withQuery(`${base(projectId)}/${id}/browse`, { nodeId, recursive, cursor, limit, fresherThan, search }),
    { signal },
  )
}
/** Current values of OPC UA nodes, read straight from the connection (no project tags). */
export function readOpcUaNodes(projectId: string, id: string, nodeIds: readonly string[], signal?: AbortSignal) {
  return api.post<OpcUaReadNodesResult>(`${base(projectId)}/${id}/read`, { nodeIds }, { signal })
}

export function writeModbus(projectId: string, id: string, request: ModbusWriteRequest) {
  return api.post<ModbusWriteResult>(`${base(projectId)}/${id}/modbus/write`, request)
}
