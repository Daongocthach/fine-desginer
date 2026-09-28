import type { Datasource } from '../datasources/datasource.types'

export interface Tag {
  id: string
  datasourceId: string
  externalId: string
  name: string
  address: string
  dataType: string
  access?: string | null
  unit?: string | null
  config?: Record<string, unknown> | null
  metadata?: Record<string, unknown> | null
  /** Owning project. Tags are never shared between projects. */
  projectId?: string
  datasource?: Pick<Datasource, 'id' | 'name'>
  createdAt?: string
  updatedAt?: string
}

export interface TagPayload {
  projectId: string
  datasourceId: string
  externalId: string
  name?: string
  address: string
  dataType: string
  access?: string
  unit?: string
  metadata?: Record<string, unknown>
}

export interface TagBulkPayload {
  projectId: string
  datasourceId: string
  tags: Array<Omit<TagPayload, 'projectId' | 'datasourceId'>>
}

export type TagUpdatePayload = Omit<Partial<TagPayload>, 'projectId'>
