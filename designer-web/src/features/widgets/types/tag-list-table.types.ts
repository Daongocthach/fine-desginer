import type { TagValuesSource } from '@/features/tags/hooks/useTagValues'
import type { TagValueConsumer } from '@/features/tags/types'

/** One tag row of a tag list table (TAG_TABLE, `rowSource: 'tags'`). */
export interface TagListTableItem {
  id: string
  name: string
  dataType: string
  unit?: string | null
  access?: string | null
  /** Only sent by the runtime when the table shows the address column. */
  address?: string
}

/** `GET /runtime/:projectId/tags/page` (and the designer tag page): tags ordered by name. */
export interface TagListTablePage {
  items: TagListTableItem[]
  total: number
  offset: number
  limit: number
}

export interface TagListTablePageRequest {
  /** The table; the runtime reads its filter from the active release. */
  widgetId: string
  q?: string
  datasourceId?: string
  offset: number
  limit: number
}

/**
 * Where tag list tables load their rows and live values. The designer default
 * reads the project tag pages without live values; preview and runtime provide
 * their own (runtime session, release filter, runtime socket).
 */
export interface TagListTableData {
  /** Part of the page query keys: pages of different sessions never mix. */
  key: string
  page: (projectId: string, request: TagListTablePageRequest, signal?: AbortSignal) => Promise<TagListTablePage>
  /** Live values of the page on screen; absent on the design canvas. */
  live?: { enabled: boolean; consumer: TagValueConsumer; source?: TagValuesSource }
}
