import { httpClient } from './http-client'
import type { Datasource, DatasourcePayload, DatasourceUpdatePayload } from '../features/datasources/datasource.types'

export const datasourcesApi = {
  list: () => httpClient<Datasource[]>('/datasources'),
  get: (id: string) => httpClient<Datasource>(`/datasources/${id}`),
  create: (payload: DatasourcePayload) =>
    httpClient<Datasource>('/datasources', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: DatasourceUpdatePayload) =>
    httpClient<Datasource>(`/datasources/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => httpClient<Datasource>(`/datasources/${id}`, { method: 'DELETE' }),
  testConnection: (id: string) =>
    httpClient<{ connected: boolean; supported: boolean; message: string }>(`/datasources/${id}/test-connection`, {
      method: 'POST',
    }),
}
