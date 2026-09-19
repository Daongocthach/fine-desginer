export interface Gateway {
  id: string
  projectId: string
  name: string
  baseUrl: string
  description?: string | null
  status?: string | null
  config?: Record<string, unknown> | null
}

export interface Datasource {
  id: string
  gatewayId: string
  externalId: string
  name: string
  type: string
  status?: string | null
  config?: Record<string, unknown> | null
  projectId?: string
  gateway?: Pick<Gateway, 'id' | 'projectId' | 'name'>
  createdAt?: string
  updatedAt?: string
}

export interface DatasourcePayload {
  projectId: string
  gatewayId: string
  externalId: string
  name: string
  type: string
  config?: Record<string, unknown>
}

export type DatasourceUpdatePayload = Omit<Partial<DatasourcePayload>, 'projectId'>
