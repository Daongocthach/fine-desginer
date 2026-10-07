import {
  DATABASE_QUERY_ERROR_CODES,
  type DatabaseQueryResult,
} from '@/features/database-connections/types/database-connection.types'
import { ApiError } from '@/services/api'

/** A query that ran but failed (`success: false`); carries the server's error code. */
export class DataTableQueryError extends Error {
  readonly result: DatabaseQueryResult

  constructor(result: DatabaseQueryResult) {
    super(result.message ?? 'Query failed')
    this.name = 'DataTableQueryError'
    this.result = result
  }
}

/** i18n key of the short message a DATA_TABLE shows for a load error. */
export function dataTableErrorKey(error: unknown): string {
  if (error instanceof DataTableQueryError) {
    const code = error.result.errorCode
    return code && (DATABASE_QUERY_ERROR_CODES as readonly string[]).includes(code)
      ? `widgets.dataTable.errors.${code}`
      : 'widgets.dataTable.errors.LOAD_FAILED'
  }
  if (error instanceof ApiError) {
    if (error.status === 403) return 'widgets.dataTable.errors.FORBIDDEN'
    if (error.status === 404) return 'widgets.dataTable.errors.NOT_FOUND'
    if (error.status === 429) return 'widgets.dataTable.errors.QUERY_BUSY'
  }
  return 'widgets.dataTable.errors.LOAD_FAILED'
}
