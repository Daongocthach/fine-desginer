import type {
  DatabaseQueryCell,
  DatabaseQueryColumn,
  DatabaseQueryResult,
} from '@/features/database-connections/types/database-connection.types'

/*
 * DATA_TABLE widget: rows of a read-only SELECT on a project database
 * connection. Its config keys are prefixed with `data` (`dataConnectionId`,
 * `dataQuery`, …); the server reads `dataConnectionId`, `dataQuery` and
 * `dataMaxRows` from the release (see designer-server `widget-access.ts`).
 */

export type DataTableAlign = 'left' | 'center' | 'right'

/** Display settings of one result column, kept in `config.dataColumns`. */
export interface DataTableColumnConfig {
  key: string
  label: string
  visible: boolean
  align: DataTableAlign
}

/** Last "run & load columns" result, shown on the design canvas. */
export interface DataTablePreview {
  columns: DatabaseQueryColumn[]
  rows: Record<string, DatabaseQueryCell>[]
}

export const DATA_TABLE_REFRESH_OPTIONS = [0, 5000, 10000, 30000, 60000] as const
export type DataTableRefreshMs = (typeof DATA_TABLE_REFRESH_OPTIONS)[number]
export const DATA_TABLE_PAGE_SIZES = [10, 20, 50] as const
export type DataTablePageSize = (typeof DATA_TABLE_PAGE_SIZES)[number]

export const DATA_TABLE_MAX_ROWS = 500
export const DATA_TABLE_DEFAULT_MAX_ROWS = 100
/** Rows of the preview kept in the widget config (the design document stays small). */
export const DATA_TABLE_PREVIEW_ROWS = 20
export const DATA_TABLE_ROW_HEIGHT = { min: 20, max: 80, default: 32 } as const
export const DATA_TABLE_FONT_SIZE = { min: 9, max: 24, default: 12 } as const

export interface DataTableSettings {
  title: string
  connectionId: string
  query: string
  maxRows: number
  columns: DataTableColumnConfig[]
  refreshMs: DataTableRefreshMs
  pageSize: DataTablePageSize
  showSearch: boolean
  /** Column header row (default on). */
  showHeader: boolean
  rowHeight: number
  fontSize: number
  preview: DataTablePreview | null
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

function isAlign(value: unknown): value is DataTableAlign {
  return value === 'left' || value === 'center' || value === 'right'
}

function readColumns(value: unknown): DataTableColumnConfig[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const columns: DataTableColumnConfig[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    if (typeof record.key !== 'string' || !record.key || seen.has(record.key)) continue
    seen.add(record.key)
    columns.push({
      key: record.key,
      label: typeof record.label === 'string' ? record.label : record.key,
      visible: record.visible !== false,
      align: isAlign(record.align) ? record.align : 'left',
    })
  }
  return columns
}

function readPreview(value: unknown): DataTablePreview | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (!Array.isArray(record.columns) || !Array.isArray(record.rows)) return null
  const columns = record.columns.filter(
    (column): column is DatabaseQueryColumn =>
      Boolean(column) && typeof (column as DatabaseQueryColumn).key === 'string',
  )
  const rows = record.rows.filter(
    (row): row is Record<string, DatabaseQueryCell> => Boolean(row) && typeof row === 'object' && !Array.isArray(row),
  )
  return { columns, rows: rows.slice(0, DATA_TABLE_PREVIEW_ROWS) }
}

export function dataTableSettings(config: Record<string, unknown>): DataTableSettings {
  const refresh = config.dataRefreshMs
  const pageSize = config.dataPageSize
  return {
    title: typeof config.title === 'string' ? config.title : '',
    connectionId: typeof config.dataConnectionId === 'string' ? config.dataConnectionId : '',
    query: typeof config.dataQuery === 'string' ? config.dataQuery : '',
    maxRows: clampInt(config.dataMaxRows, 1, DATA_TABLE_MAX_ROWS, DATA_TABLE_DEFAULT_MAX_ROWS),
    columns: readColumns(config.dataColumns),
    refreshMs: (DATA_TABLE_REFRESH_OPTIONS as readonly unknown[]).includes(refresh)
      ? (refresh as DataTableRefreshMs)
      : 0,
    pageSize: (DATA_TABLE_PAGE_SIZES as readonly unknown[]).includes(pageSize) ? (pageSize as DataTablePageSize) : 10,
    showSearch: config.dataShowSearch !== false,
    showHeader: config.dataShowHeader !== false,
    rowHeight: clampInt(
      config.dataRowHeight,
      DATA_TABLE_ROW_HEIGHT.min,
      DATA_TABLE_ROW_HEIGHT.max,
      DATA_TABLE_ROW_HEIGHT.default,
    ),
    fontSize: clampInt(
      config.dataFontSize,
      DATA_TABLE_FONT_SIZE.min,
      DATA_TABLE_FONT_SIZE.max,
      DATA_TABLE_FONT_SIZE.default,
    ),
    preview: readPreview(config.dataPreview),
  }
}

/** Default alignment by column type: numbers to the right, booleans centered. */
export function defaultAlign(column: Pick<DatabaseQueryColumn, 'type'>): DataTableAlign {
  if (column.type === 'number') return 'right'
  if (column.type === 'boolean') return 'center'
  return 'left'
}

/**
 * Column settings after a new query result: result order, existing settings
 * kept for columns that are still there, new columns visible with defaults.
 */
export function mergeDataTableColumns(
  existing: readonly DataTableColumnConfig[],
  result: readonly DatabaseQueryColumn[],
): DataTableColumnConfig[] {
  const byKey = new Map(existing.map((column) => [column.key, column]))
  return result.map(
    (column) =>
      byKey.get(column.key) ?? { key: column.key, label: column.name, visible: true, align: defaultAlign(column) },
  )
}

/**
 * Columns shown for a result: the configured visible columns that the result
 * has, then result columns that are not configured yet (a changed query must
 * not silently hide data). Binary columns are never shown.
 */
export function visibleDataTableColumns(
  configured: readonly DataTableColumnConfig[],
  result: readonly DatabaseQueryColumn[],
): DataTableColumnConfig[] {
  const available = new Map(result.filter((column) => !column.binary).map((column) => [column.key, column]))
  const configuredKeys = new Set(configured.map((column) => column.key))
  return [
    ...configured.filter((column) => column.visible && available.has(column.key)),
    ...[...available.values()]
      .filter((column) => !configuredKeys.has(column.key))
      .map((column) => ({ key: column.key, label: column.name, visible: true, align: defaultAlign(column) })),
  ]
}

export function formatDataTableCell(value: DatabaseQueryCell | undefined, locale?: string): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return value.toLocaleString(locale)
  if (typeof value === 'boolean') return value ? '✓' : '✗'
  return value
}

/** Rows whose shown cells contain `search` (case-insensitive). */
export function filterDataTableRows(
  rows: readonly Record<string, DatabaseQueryCell>[],
  columns: readonly Pick<DataTableColumnConfig, 'key'>[],
  search: string,
  locale?: string,
): Record<string, DatabaseQueryCell>[] {
  const needle = search.trim().toLocaleLowerCase(locale)
  if (!needle) return [...rows]
  return rows.filter((row) =>
    columns.some((column) => formatDataTableCell(row[column.key], locale).toLocaleLowerCase(locale).includes(needle)),
  )
}

/** Preview kept in the widget config: the first rows of a query result. */
export function toDataTablePreview(result: Pick<DatabaseQueryResult, 'columns' | 'rows'>): DataTablePreview {
  return { columns: result.columns, rows: result.rows.slice(0, DATA_TABLE_PREVIEW_ROWS) }
}

/** Placeholder rows of a table without query result yet (design canvas). */
export const DATA_TABLE_SAMPLE: DataTablePreview = {
  columns: [
    { key: 'id', name: 'id', type: 'number' },
    { key: 'name', name: 'name', type: 'string' },
    { key: 'value', name: 'value', type: 'number' },
    { key: 'updated_at', name: 'updated_at', type: 'datetime' },
  ],
  rows: [
    { id: 1, name: 'Line A', value: 98.6, updated_at: '2026-01-01 08:00:00' },
    { id: 2, name: 'Line B', value: 87.2, updated_at: '2026-01-01 08:05:00' },
    { id: 3, name: 'Line C', value: 91.4, updated_at: '2026-01-01 08:10:00' },
  ],
}
