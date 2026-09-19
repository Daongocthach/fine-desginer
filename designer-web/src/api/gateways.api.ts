import { httpClient } from './http-client'
import type { Gateway } from '../features/datasources/datasource.types'

export interface GatewayPayload {
  projectId: string
  name: string
  baseUrl: string
  description?: string
}

export const gatewaysApi = {
  list: () => httpClient<Gateway[]>('/gateways'),
  get: (id: string) => httpClient<Gateway>(`/gateways/${id}`),
  create: (payload: GatewayPayload) =>
    httpClient<Gateway>('/gateways', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Partial<Omit<GatewayPayload, 'projectId'>>) =>
    httpClient<Gateway>(`/gateways/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => httpClient<Gateway>(`/gateways/${id}`, { method: 'DELETE' }),
}
