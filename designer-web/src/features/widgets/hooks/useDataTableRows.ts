import { createContext, useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import { executeDatabaseQuery } from '@/features/database-connections/services/database-connection.service'
import type { DataTableSource } from '../types'
import { DataTableQueryError } from '../utils/data-table-errors.utils'
import type { DataTableSettings } from '../utils/data-table.utils'
import { widgetKeys } from '../widgets.keys'

/** Design canvas: no query runs; the widget shows its preview rows. */
export const DESIGNER_DATA_TABLE_SOURCE: DataTableSource = { key: 'designer' }

/** Preview of the saved design: the designer query endpoint (EDIT permission). */
export const PREVIEW_DATA_TABLE_SOURCE: DataTableSource = {
  key: 'preview',
  fetch: (projectId, { connectionId, query, maxRows }, signal) =>
    executeDatabaseQuery(projectId, connectionId, { query, maxRows }, signal),
}

export const DataTableSourceContext = createContext<DataTableSource>(DESIGNER_DATA_TABLE_SOURCE)

/**
 * Rows of a DATA_TABLE from the current source. With a refresh interval the
 * query polls while the widget is mounted and the tab is visible; unmounting
 * stops the timer and aborts the request (TanStack Query owns both). A failed
 * refresh keeps the last rows (`data`) and reports `error`.
 */
export function useDataTableRows(widgetId: string, projectId: string | undefined, settings: DataTableSettings) {
  const source = useContext(DataTableSourceContext)
  const { connectionId, query, maxRows, refreshMs } = settings
  const configured = Boolean(connectionId && query.trim())
  const enabled = Boolean(source.fetch && projectId && configured)

  const result = useQuery({
    queryKey: widgetKeys.dataTable(source.key, projectId ?? '', widgetId, connectionId, query, maxRows),
    queryFn: async ({ signal }) => {
      const response = await source.fetch!(projectId!, { widgetId, connectionId, query, maxRows }, signal)
      if (!response.success) throw new DataTableQueryError(response)
      return response
    },
    enabled,
    refetchInterval: refreshMs > 0 ? refreshMs : false,
    refetchIntervalInBackground: false,
    retry: false,
  })

  return {
    /** False on the design canvas. */
    live: Boolean(source.fetch),
    configured,
    data: result.data,
    error: result.error,
    loading: enabled && result.isLoading,
    fetching: result.isFetching,
    refetch: result.refetch,
  }
}
