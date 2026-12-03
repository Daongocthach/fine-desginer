import type { TFunction } from 'i18next'
import type { WidgetBinding, WidgetConfig } from '../types'
import { DEFAULT_VALUE_DECIMALS, formatWidgetNumber } from '@/features/widgets/utils/widget-values.utils'
import { ID_RE, isRecord } from './tag-table-internal.utils'

/**
 * Data model of the TAG_TABLE (status table) widget.
 *
 * `config.columns` lists the columns and `config.rows[].cells[columnId].text`
 * holds static cell text. A cell shows a live tag value through an ordinary
 * widget binding whose property is `cell_<rowId>_<columnId>` (see
 * `cellBindingProperty`), so polling, transforms, the simulator and the screen
 * document handle cell bindings like any other binding. `label` and `text`
 * leaves are project-localizable (e.g. `columns.0.label`, `rows.1.cells.c2.text`).
 *
 * Every header and body cell is drawn as a Text widget (`TextBox`). The table
 * holds the defaults (header/body colors, font size, padding, row height,
 * lines); `config.cellStyles[<cell key>]` keeps the text style a single cell
 * overrides. Cell keys are built from the stable row/column ids (see
 * `tableCellKey`), so reordering rows or columns keeps every override and binding.
 */
export type TagTableColumnKind = 'text' | 'value'
export type TagTableAlign = 'left' | 'center' | 'right'
/** What a column gets when a row is added from a tag. */
export type TagTableColumnFill = 'name' | 'value' | 'unit' | 'none'
export const TAG_TABLE_COLUMN_FILLS: readonly TagTableColumnFill[] = ['name', 'value', 'unit', 'none']

export interface TagTableColumn {
  id: string
  label: string
  /**
   * Value columns are right aligned by default. Kept in sync with `fill`
   * (`fill: 'value'` ⇔ `kind: 'value'`) for tables saved before `fill` existed.
   */
  kind: TagTableColumnKind
  /** Content of the column for rows added from a tag (see `columnFill`). */
  fill?: TagTableColumnFill
  /** Alignment of the header and every body cell of the column. */
  align?: TagTableAlign
  /** Fixed width in px; columns without one share the remaining width. */
  width?: number
}

export interface TagTableCell {
  text?: string
}
export interface TagTableRow {
  id: string
  cells: Record<string, TagTableCell>
}

export interface TagTableModel {
  columns: TagTableColumn[]
  rows: TagTableRow[]
}

export const TAG_TABLE_MAX_COLUMNS = 8
export const TAG_TABLE_MAX_ROWS = 100

/** Row/column ids: letters and digits only, so the binding property can be split on `_`. */
const CELL_PROPERTY_RE = /^cell_([A-Za-z0-9]{1,16})_([A-Za-z0-9]{1,16})$/
const LEGACY_COLUMN_IDS = ['machine', 'status', 'value'] as const

export function cellBindingProperty(rowId: string, columnId: string) {
  return `cell_${rowId}_${columnId}`
}

export function parseCellBindingProperty(property: string | undefined) {
  const match = property ? CELL_PROPERTY_RE.exec(property) : null
  return match ? { rowId: match[1], columnId: match[2] } : undefined
}

/** A short id unused by `existing`, e.g. `c4k2x`. */
export function newTableId(prefix: 'r' | 'c', existing: Iterable<string>) {
  const used = new Set(existing)
  for (;;) {
    const id = `${prefix}${Math.random().toString(36).slice(2, 7)}`
    if (ID_RE.test(id) && !used.has(id)) return id
  }
}

function cellText(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  return typeof value === 'string' ? value : String(value)
}

function legacyColumns(t: TFunction): TagTableColumn[] {
  return [
    { id: 'machine', label: t('widgets.tagTable.columns.machine'), kind: 'text' },
    { id: 'status', label: t('widgets.tagTable.columns.status'), kind: 'text' },
    { id: 'value', label: t('widgets.tagTable.columns.value'), kind: 'value', align: 'right' },
  ]
}

/** Sample table shown by a table that has no rows of its own yet. */
export function sampleTagTable(t: TFunction): TagTableModel {
  const running = t('widgets.states.running')
  const samples: Array<Record<(typeof LEGACY_COLUMN_IDS)[number], string>> = [
    { machine: t('widgets.samples.loader'), status: running, value: '12.6 s' },
    { machine: t('widgets.samples.furnace'), status: running, value: '850 °C' },
    {
      machine: t('widgets.samples.robotCell'),
      status: running,
      value: t('widgets.samples.piecesPerMinute', { value: 125 }),
    },
    { machine: t('widgets.samples.palletizer'), status: t('widgets.states.standby'), value: '--' },
  ]
  return {
    columns: legacyColumns(t),
    rows: samples.map((sample, index) => ({
      id: `r${index + 1}`,
      cells: Object.fromEntries(LEGACY_COLUMN_IDS.map((key) => [key, { text: sample[key] }])),
    })),
  }
}

function parseColumns(value: unknown): TagTableColumn[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const columns: TagTableColumn[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || !ID_RE.test(item.id) || seen.has(item.id)) continue
    seen.add(item.id)
    const kind: TagTableColumnKind = item.kind === 'value' ? 'value' : 'text'
    const align = item.align === 'left' || item.align === 'center' || item.align === 'right' ? item.align : undefined
    const fill = (TAG_TABLE_COLUMN_FILLS as readonly unknown[]).includes(item.fill)
      ? (item.fill as TagTableColumnFill)
      : undefined
    const width =
      typeof item.width === 'number' && Number.isFinite(item.width) && item.width >= 16
        ? Math.min(2000, Math.round(item.width))
        : undefined
    columns.push({
      id: item.id,
      label: typeof item.label === 'string' ? item.label : '',
      kind,
      ...(fill ? { fill } : {}),
      ...(align ? { align } : {}),
      ...(width ? { width } : {}),
    })
    if (columns.length >= TAG_TABLE_MAX_COLUMNS) break
  }
  return columns
}

function parseRows(value: unknown, columns: readonly TagTableColumn[]): TagTableRow[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const rows: TagTableRow[] = []
  value.forEach((item, index) => {
    if (!isRecord(item) || rows.length >= TAG_TABLE_MAX_ROWS) return
    let id = typeof item.id === 'string' && ID_RE.test(item.id) && !seen.has(item.id) ? item.id : `r${index + 1}`
    if (seen.has(id)) id = newTableId('r', seen)
    seen.add(id)
    const cells: Record<string, TagTableCell> = {}
    // Legacy rows store cell text directly by column key ({ machine, status, value }).
    const source = isRecord(item.cells) ? item.cells : item
    for (const column of columns) {
      const raw = source[column.id]
      const text = isRecord(raw) ? cellText(raw.text) : cellText(raw)
      if (text !== undefined) cells[column.id] = { text }
    }
    rows.push({ id, cells })
  })
  return rows
}

/**
 * The table of a widget config. Configs without `columns` (older tables or a
 * fresh widget) use the machine/status/value columns, and a table without rows
 * shows the sample rows; `isSample` tells the editor nothing is stored yet.
 */
export function tagTableModel(config: WidgetConfig, t: TFunction): TagTableModel & { isSample: boolean } {
  const stored = parseColumns(config.columns)
  const columns = stored.length > 0 ? stored : legacyColumns(t)
  if (Array.isArray(config.rows)) return { columns, rows: parseRows(config.rows, columns), isSample: false }
  if (stored.length > 0) return { columns, rows: [], isSample: false }
  return { ...sampleTagTable(t), isSample: true }
}

/** Config fields that store the table. */
export function tagTableConfig(model: TagTableModel): Pick<WidgetConfig, 'columns' | 'rows'> {
  return {
    columns: model.columns.map((column) => ({ ...column })),
    rows: model.rows.map((row) => ({
      id: row.id,
      cells: Object.fromEntries(
        model.columns.flatMap((column) => {
          const text = row.cells[column.id]?.text
          return text ? [[column.id, { text }]] : []
        }),
      ),
    })),
  }
}

/** Bindings without the cells of removed rows or columns. */
export function pruneCellBindings(bindings: readonly WidgetBinding[], model: TagTableModel): WidgetBinding[] {
  const rowIds = new Set(model.rows.map((row) => row.id))
  const columnIds = new Set(model.columns.map((column) => column.id))
  return bindings.filter((binding) => {
    const cell = parseCellBindingProperty(binding.property)
    return !cell || (rowIds.has(cell.rowId) && columnIds.has(cell.columnId))
  })
}

/** Binding of one cell, if any. */
export function cellBinding(bindings: readonly WidgetBinding[] | undefined, rowId: string, columnId: string) {
  const property = cellBindingProperty(rowId, columnId)
  return bindings?.find((binding) => binding.property === property)
}

/** Cell bindings by binding property, for tables with many bound cells (one lookup per cell). */
export function cellBindingIndex(bindings: readonly WidgetBinding[] | undefined): Map<string, WidgetBinding> {
  const index = new Map<string, WidgetBinding>()
  for (const binding of bindings ?? []) {
    if (binding.property && !index.has(binding.property)) index.set(binding.property, binding)
  }
  return index
}

/**
 * Tag list mode (`config.rowSource === 'tags'`): one row per project tag that
 * matches `tagFilter` (tag list search: name, data type or connection name)
 * and, when set, belongs to the connection `tagDatasourceId`. Rows are loaded
 * page by page from the server and only the tags of the page on screen are
 * read live, so the table scales to any number of tags. The server applies
 * the same rules (designer-server `widget-access.ts`).
 */
export type TagTableRowSource = 'cells' | 'tags'

export const TAG_LIST_COLUMNS = ['name', 'address', 'dataType', 'unit', 'value', 'quality', 'updatedAt'] as const
export type TagListColumn = (typeof TAG_LIST_COLUMNS)[number]
export const DEFAULT_TAG_LIST_COLUMNS: readonly TagListColumn[] = ['name', 'dataType', 'unit', 'value', 'quality']
/** Rows per page of a tag list table (server limit of the runtime tag page). */
export const TAG_LIST_MAX_PAGE_SIZE = 100
export const TAG_LIST_DEFAULT_PAGE_SIZE = 20
const TAG_FILTER_MAX_LENGTH = 200
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface TagListSettings {
  q?: string
  datasourceId?: string
  columns: TagListColumn[]
  pageSize: number
}

export function tagTableRowSource(config: WidgetConfig): TagTableRowSource {
  return config.rowSource === 'tags' ? 'tags' : 'cells'
}

export function tagListSettings(config: WidgetConfig): TagListSettings {
  const q = typeof config.tagFilter === 'string' ? config.tagFilter.trim().slice(0, TAG_FILTER_MAX_LENGTH) : ''
  const datasourceId =
    typeof config.tagDatasourceId === 'string' && UUID_RE.test(config.tagDatasourceId)
      ? config.tagDatasourceId
      : undefined
  const columns = Array.isArray(config.tagColumns)
    ? TAG_LIST_COLUMNS.filter((column) => (config.tagColumns as unknown[]).includes(column))
    : []
  const pageSize =
    typeof config.pageSize === 'number' && Number.isFinite(config.pageSize)
      ? Math.max(1, Math.min(TAG_LIST_MAX_PAGE_SIZE, Math.floor(config.pageSize)))
      : TAG_LIST_DEFAULT_PAGE_SIZE
  return {
    ...(q ? { q } : {}),
    ...(datasourceId ? { datasourceId } : {}),
    columns: columns.length ? columns : [...DEFAULT_TAG_LIST_COLUMNS],
    pageSize,
  }
}

/** Display text of a live reading: numbers with `decimals` decimals (default 2). */
export function formatTagReading(value: unknown, decimals = DEFAULT_VALUE_DECIMALS): string {
  if (value === undefined || value === null) return '—'
  if (typeof value === 'number') return formatWidgetNumber(value, decimals)
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** Bindings after binding `tagId` to a cell (keeping the transform when it is retargeted). */
export function bindCell(
  bindings: readonly WidgetBinding[],
  widgetId: string,
  rowId: string,
  columnId: string,
  tagId: string,
): WidgetBinding[] {
  const property = cellBindingProperty(rowId, columnId)
  const existing = bindings.find((binding) => binding.property === property)
  const next: WidgetBinding = {
    ...(existing ?? {}),
    widgetId,
    property,
    tagId,
    bindingType: 'READ',
    transform: existing?.transform ?? existing?.config ?? {},
    tag: undefined,
  }
  return existing ? bindings.map((binding) => (binding === existing ? next : binding)) : [...bindings, next]
}

export function unbindCell(bindings: readonly WidgetBinding[], rowId: string, columnId: string): WidgetBinding[] {
  const property = cellBindingProperty(rowId, columnId)
  return bindings.filter((binding) => binding.property !== property)
}

/** Bindings after changing the `{value}` display format of a cell binding. */
export function setCellFormat(
  bindings: readonly WidgetBinding[],
  rowId: string,
  columnId: string,
  format: string,
): WidgetBinding[] {
  const property = cellBindingProperty(rowId, columnId)
  return bindings.map((binding) => {
    if (binding.property !== property) return binding
    const transform: WidgetConfig = { ...(binding.transform ?? binding.config ?? {}) }
    if (format.trim()) transform.format = format
    else delete transform.format
    return { ...binding, transform }
  })
}

export function cellFormat(binding: WidgetBinding | undefined): string {
  const format = (binding?.transform ?? binding?.config)?.format
  return typeof format === 'string' ? format : ''
}

export function moveItem<T>(items: readonly T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset
  if (target < 0 || target >= items.length) return [...items]
  const next = [...items]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}
