import type { Datasource } from '@/features/datasources/types'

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

/** Response of a tag delete: the deleted tag and the bindings removed from screen documents. */
export interface TagDeleteResult extends Tag {
  cleanup?: { bindings: number; screenIds: string[] }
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

/** `unit: null` clears the unit. */
export type TagUpdatePayload = Omit<Partial<TagPayload>, 'projectId' | 'unit'> & { unit?: string | null }

/** List columns of a tag, as returned by the paged tag list. */
export type TagListItem = Pick<
  Tag,
  'id' | 'datasourceId' | 'externalId' | 'name' | 'address' | 'dataType' | 'access' | 'unit'
>

export interface TagListGroup {
  datasourceId: string
  name: string
  /** Connection type, e.g. MODBUS_TCP, MQTT or INTERNAL. */
  type?: string
  count: number
}

/** `GET /projects/:id/tags/summary`: tag counts per connection, ordered by connection name. */
export interface TagListSummary {
  /** Tags of the project, regardless of the search. */
  total: number
  /** Tags matching the search. */
  matched: number
  groups: TagListGroup[]
}

/** Only tags used (or not used) by a screen, widget or event handler. */
export type TagUsageFilter = 'used' | 'unused'

export interface TagListPageParams {
  q?: string
  usage?: TagUsageFilter
  datasourceId?: string
  offset: number
  limit: number
}

/** `GET /projects/:id/tags/page`: tags ordered by name. */
export interface TagListPage {
  items: TagListItem[]
  total: number
  offset: number
  limit: number
}
