import { useMemo } from 'react'
import type { DesignerWidget } from '../types'
import { dataTableSettings } from '../utils/data-table.utils'
import { parseRepeaterItems, repeaterSettings, type RepeaterItem, type RepeaterSettings } from '../utils/repeater.utils'
import { useDataTableRows } from './useDataTableRows'

export type RepeaterItemsStatus = 'ready' | 'loading' | 'error' | 'invalid' | 'notConfigured'

export interface RepeaterItemsResult {
  settings: RepeaterSettings
  items: RepeaterItem[]
  status: RepeaterItemsStatus
}

const NO_CONFIG = {}

/**
 * Items of a REPEATER. `jsonTag`: the value of the tag bound to `items` (a JSON
 * array), or the static `sampleData` when nothing is bound. `database`: the
 * rows of its query, loaded like a DATA_TABLE's (same source, polling and
 * cache); the design canvas uses the last "run" preview rows instead. Outside
 * `live` views the items are only the design sample.
 */
export function useRepeaterItems(
  widget: DesignerWidget,
  values: Record<string, unknown> | undefined,
  projectId: string | undefined,
  live: boolean,
): RepeaterItemsResult {
  // Rebuilt every render (the renderer passes a fresh config); the memo below keys on its fields.
  const settings = repeaterSettings(widget.config, widget)
  const { maxItems, sampleData } = settings
  const database = settings.dataSource === 'database'
  // Always called (hook order); a jsonTag repeater passes an empty config, so no query runs.
  const table = dataTableSettings(database ? widget.config : NO_CONFIG)
  const rows = useDataTableRows(widget.id, projectId, table)
  const bound = Boolean(widget.bindings?.some((binding) => binding.property === 'items' && binding.tagId))
  const boundValue = values?.items
  const tableRows = rows.data?.rows
  const previewRows = table.preview?.rows

  const result = useMemo((): Omit<RepeaterItemsResult, 'settings'> => {
    const of = (items: RepeaterItem[], status: RepeaterItemsStatus = 'ready') => ({ items, status })
    if (database) {
      if (!rows.live) return of(parseRepeaterItems(previewRows ?? [], maxItems) ?? [])
      if (!rows.configured) return of([], 'notConfigured')
      if (rows.loading) return of([], 'loading')
      if (!tableRows) return of([], rows.error ? 'error' : 'loading')
      return of(parseRepeaterItems(tableRows, maxItems) ?? [])
    }
    const source = live && bound ? boundValue : sampleData
    // A bound tag without a value yet (startup, no reading) shows no item, not an error.
    if (source === undefined || source === null) return of([])
    const items = parseRepeaterItems(source, maxItems)
    return items ? of(items) : of([], live ? 'invalid' : 'ready')
  }, [
    maxItems,
    sampleData,
    database,
    rows.live,
    rows.configured,
    rows.loading,
    rows.error,
    tableRows,
    previewRows,
    live,
    bound,
    boundValue,
  ])
  return { settings, ...result }
}
