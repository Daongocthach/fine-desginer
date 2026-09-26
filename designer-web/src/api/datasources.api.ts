import { httpClient } from './http-client'
import type {
  Datasource,
  DatasourcePayload,
  DatasourceUpdatePayload,
  OpcUaBrowseResult,
} from '../features/datasources/datasource.types'

export const datasourcesApi = {
  list: () => httpClient<Datasource[]>('/datasources'),
  library: () => httpClient<Datasource[]>('/datasources/library'),
  listByProject: (projectId: string) => httpClient<Datasource[]>(`/projects/${projectId}/datasources`),
  get: (id: string) => httpClient<Datasource>(`/datasources/${id}`),
  create: (payload: DatasourcePayload) =>
    httpClient<Datasource>('/datasources', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: DatasourceUpdatePayload) =>
    httpClient<Datasource>(`/datasources/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => httpClient<Datasource>(`/datasources/${id}`, { method: 'DELETE' }),
  attachToProject: (projectId: string, datasourceId: string) =>
    httpClient(`/projects/${projectId}/datasources/${datasourceId}`, { method: 'POST' }),
  detachFromProject: (projectId: string, datasourceId: string) =>
    httpClient(`/projects/${projectId}/datasources/${datasourceId}`, { method: 'DELETE' }),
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
