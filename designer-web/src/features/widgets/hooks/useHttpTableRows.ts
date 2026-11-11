import { createContext, useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import { callProjectHttpApi, callRuntimeHttpApi } from '@/features/project-code/services/script-http-api.service'
import { widgetKeys } from '../widgets.keys'
import { httpTableSettings, type HttpTableSettings } from '../utils/http-table.utils'

/** Calls a saved HTTP API datasource by name and resolves its data (throws on failure). */
export type HttpApiCall = (projectId: string, name: string) => Promise<unknown>

export interface HttpTableSource {
  /** Part of the query key: rows of different sessions never mix. */
  key: string
  call: HttpApiCall
}

/**
 * Where HTTP table rows come from. The preview page provides the designer call (signed in); without a
 * provider, the runtime shell's call is used when the widget runs (`runtime`), and nothing is called on
 * the design canvas.
 */
export const HttpTableSourceContext = createContext<HttpTableSource | null>(null)

/** Preview page (signed in): calls the saved datasource through the designer endpoint. */
export const PREVIEW_HTTP_TABLE_SOURCE: HttpTableSource = { key: 'preview', call: callProjectHttpApi }

export interface HttpTableRowsResult {
  /** Rows of the datasource; null before the first successful call. */
  rows: unknown[] | null
  error: string | null
  loading: boolean
  /** True when a call can be made from here (a datasource is set and a caller exists). */
  configured: boolean
}

/**
 * Loads the rows of the widget's HTTP_API datasource. With a refresh interval the call repeats while the
 * widget is mounted (TanStack Query owns the timer and aborts). A failed refresh keeps the last rows.
 */
export function useHttpTableRows(
  widgetId: string,
  projectId: string | undefined,
  config: Record<string, unknown>,
  runtime: boolean,
): HttpTableRowsResult & { settings: HttpTableSettings } {
  const settings = httpTableSettings(config)
  const provided = useContext(HttpTableSourceContext)
  const source: HttpTableSource | null = provided ?? (runtime ? { key: 'runtime', call: callRuntimeHttpApi } : null)
  const enabled = Boolean(source && projectId && settings.datasource)

  const query = useQuery({
    queryKey: widgetKeys.httpTable(source?.key ?? 'none', projectId ?? '', widgetId, settings.datasource),
    queryFn: async () => {
      const data = await source!.call(projectId!, settings.datasource)
      if (!Array.isArray(data)) throw new Error('not-a-list')
      return data as unknown[]
    },
    enabled,
    refetchInterval: settings.refreshMs > 0 ? settings.refreshMs : false,
    retry: false,
  })

  return {
    settings,
    rows: query.data ?? null,
    error: query.error ? (query.error instanceof Error ? query.error.message : String(query.error)) : null,
    loading: query.isFetching,
    configured: enabled,
  }
}
