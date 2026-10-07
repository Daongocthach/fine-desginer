import type { DatabaseQueryResult } from '@/features/database-connections/types/database-connection.types'

/** What a DATA_TABLE needs to load its rows. */
export interface DataTableRequest {
  widgetId: string
  connectionId: string
  query: string
  maxRows: number
}

/**
 * Where DATA_TABLE rows come from: the designer query endpoint in preview,
 * the release (by widget id) in the runtime, nothing on the design canvas.
 */
export interface DataTableSource {
  /** Part of the query keys: results of different sessions never mix. */
  key: string
  /** Absent on the design canvas, where the widget shows its preview rows. */
  fetch?: (projectId: string, request: DataTableRequest, signal?: AbortSignal) => Promise<DatabaseQueryResult>
}
