import { httpClient } from './http-client'
import type {
  Datasource,
  DatasourcePayload,
  DatasourceUpdatePayload,
  DatasourceUsage,
  OpcUaBrowseResult,
} from '../features/datasources/datasource.types'

export const datasourcesApi = {
  list: () => httpClient<Datasource[]>('/datasources'),
  /** All global connections, with `_count.tags` limited to the project. */
  listByProject: (projectId: string) => httpClient<Datasource[]>(`/projects/${projectId}/datasources`),
  get: (id: string) => httpClient<Datasource>(`/datasources/${id}`),
  usage: (id: string) => httpClient<DatasourceUsage>(`/datasources/${id}/usage`),
  create: (payload: DatasourcePayload) =>
    httpClient<Datasource>('/datasources', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: DatasourceUpdatePayload) =>
    httpClient<Datasource>(`/datasources/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  /**
   * Deletes the connection and every tag/binding created from it in all projects.
   * The server refuses while a using project runs, and for published projects unless `force`.
   */
  remove: (id: string, force = false) =>
    httpClient<Datasource>(`/datasources/${id}${force ? '?force=true' : ''}`, { method: 'DELETE' }),
  testConnection: (id: string) =>
    httpClient<{ connected: boolean; supported: boolean; message: string }>(`/datasources/${id}/test-connection`, {
      method: 'POST',
    }),
  browseOpcUa: (id: string, options: { nodeId?: string; recursive?: boolean } = {}) => {
    const query = new URLSearchParams()
    if (options.nodeId) query.set('nodeId', options.nodeId)
    if (options.recursive) query.set('recursive', 'true')
    const suffix = query.size > 0 ? `?${query.toString()}` : ''
    return httpClient<OpcUaBrowseResult>(`/datasources/${id}/browse${suffix}`)
  },
}
