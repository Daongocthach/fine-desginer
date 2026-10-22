import type { TFunction } from 'i18next'
import type { WidgetBinding, WidgetConfig } from '../types'
import { pickTextStyle, resolveTextStyle, TEXT_STYLE_KEYS, type TextStyle } from './text-style.utils'
import { DEFAULT_VALUE_DECIMALS, formatWidgetNumber } from '@/features/widgets/utils/widget-values.utils'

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
const ID_RE = /^[A-Za-z0-9]{1,16}$/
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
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

/* -------------------------------------------------------------------------
 * Cells as Text widgets: keys, defaults and per-cell overrides
 * ------------------------------------------------------------------------- */

/**
 * A cell of the table: a header or body cell of a hand-made table, or the
 * header / column template of a tag list (the template styles every row).
 */
export type TableCellRef =
  | { kind: 'header'; columnId: string }
  | { kind: 'body'; rowId: string; columnId: string }
  | { kind: 'tagHeader'; column: TagListColumn }
  | { kind: 'tagBody'; column: TagListColumn }

export function tableCellKey(ref: TableCellRef): string {
  switch (ref.kind) {
    case 'header':
      return `h:${ref.columnId}`
    case 'body':
      return `b:${ref.rowId}:${ref.columnId}`
    case 'tagHeader':
      return `th:${ref.column}`
    case 'tagBody':
      return `tb:${ref.column}`
  }
}

const TAG_COLUMN_SET = new Set<string>(TAG_LIST_COLUMNS)

export function parseTableCellKey(key: string | null | undefined): TableCellRef | undefined {
  if (!key) return undefined
  const [prefix, first, second] = key.split(':')
  if (prefix === 'h' && first && ID_RE.test(first) && second === undefined) return { kind: 'header', columnId: first }
  if (prefix === 'b' && first && second && ID_RE.test(first) && ID_RE.test(second))
    return { kind: 'body', rowId: first, columnId: second }
  if ((prefix === 'th' || prefix === 'tb') && first && TAG_COLUMN_SET.has(first) && second === undefined)
    return { kind: prefix === 'th' ? 'tagHeader' : 'tagBody', column: first as TagListColumn }
  return undefined
}

/** True when the cell still exists in the table (rows/columns may have been removed). */
export function tableCellExists(config: WidgetConfig, ref: TableCellRef, t: TFunction): boolean {
  if (ref.kind === 'tagHeader' || ref.kind === 'tagBody') {
    return tagTableRowSource(config) === 'tags' && tagListSettings(config).columns.includes(ref.column)
  }
  if (tagTableRowSource(config) !== 'cells') return false
  const model = tagTableModel(config, t)
  if (!model.columns.some((column) => column.id === ref.columnId)) return false
  return ref.kind === 'header' || model.rows.some((row) => row.id === ref.rowId)
}

export const TABLE_DEFAULTS = {
  fontSize: 12,
  rowHeight: 32,
  cellPadding: 8,
  gridLines: 'rows',
} as const

export type TableGridLines = 'rows' | 'all' | 'none'

export interface TableLayout {
  rowHeight: number
  headerHeight: number
  cellPadding: number
  gridLines: TableGridLines
}

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback
}

export function tableLayout(config: WidgetConfig): TableLayout {
  const rowHeight = clampNumber(config.rowHeight, 16, 200, TABLE_DEFAULTS.rowHeight)
  return {
    rowHeight,
    headerHeight: clampNumber(config.headerHeight, 16, 200, rowHeight),
    cellPadding: clampNumber(config.cellPadding, 0, 48, TABLE_DEFAULTS.cellPadding),
    gridLines: config.gridLines === 'all' || config.gridLines === 'none' ? config.gridLines : 'rows',
  }
}

/** Text style a cell gets from the table (header or body defaults and the column alignment). */
export function tableCellDefaults(
  config: WidgetConfig,
  header: boolean,
  align: TagTableAlign = 'left',
): Partial<TextStyle> {
  const fontSize = clampNumber(config.fontSize, 6, 200, TABLE_DEFAULTS.fontSize)
  const color = header ? config.headerColor : config.textColor
  return {
    fontSize: header ? clampNumber(config.headerFontSize, 6, 200, fontSize) : fontSize,
    fontWeight: header ? 600 : 400,
    align,
    verticalAlign: 'middle',
    wrap: false,
    ellipsis: true,
    color: typeof color === 'string' ? color : undefined,
  }
}

function cellStyleMap(config: WidgetConfig): Record<string, WidgetConfig> {
  const raw = config.cellStyles
  if (!isRecord(raw)) return {}
  const result: Record<string, WidgetConfig> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (isRecord(value)) result[key] = pickTextStyle(value)
  }
  return result
}

/** Text style keys a cell overrides (empty when it uses the table defaults). */
export function tableCellOverrides(config: WidgetConfig, key: string): WidgetConfig {
  return cellStyleMap(config)[key] ?? {}
}

/**
 * `cellStyles` after merging `patch` into one cell; `undefined` values remove
 * an override so the cell follows the table again.
 */
export function withTableCellStyle(config: WidgetConfig, key: string, patch: WidgetConfig): WidgetConfig {
  const styles = cellStyleMap(config)
  const next: WidgetConfig = { ...(styles[key] ?? {}) }
  for (const name of TEXT_STYLE_KEYS) {
    if (!(name in patch)) continue
    if (patch[name] === undefined) delete next[name]
    else next[name] = patch[name]
  }
  if (Object.keys(next).length) styles[key] = next
  else delete styles[key]
  return styles
}

/** `cellStyles` without the overrides of `key` (the cell goes back to the table defaults). */
export function withoutTableCellStyle(config: WidgetConfig, key: string): WidgetConfig {
  const styles = cellStyleMap(config)
  delete styles[key]
  return styles
}

/** `cellStyles` keeping only cells that still exist in `model` (tag list templates are kept). */
export function pruneCellStyles(config: WidgetConfig, model: TagTableModel): WidgetConfig {
  const rowIds = new Set(model.rows.map((row) => row.id))
  const columnIds = new Set(model.columns.map((column) => column.id))
  const result: WidgetConfig = {}
  for (const [key, value] of Object.entries(cellStyleMap(config))) {
    const columnId = parseColumnStyleKey(key)
    if (columnId !== undefined) {
      if (columnIds.has(columnId)) result[key] = value
      continue
    }
    const ref = parseTableCellKey(key)
    if (!ref) continue
    if (ref.kind === 'header' && !columnIds.has(ref.columnId)) continue
    if (ref.kind === 'body' && (!rowIds.has(ref.rowId) || !columnIds.has(ref.columnId))) continue
    result[key] = value
  }
  return result
}

/* -------------------------------------------------------------------------
 * Columns: alignment, width, text style and value rules
 *
 * Style cascade of a body cell: table defaults → column style (`c:<columnId>`,
 * or the `tb:<column>` template of a tag list) → the cell's own override →
 * the first matching value rule of the column. Alignment is a column setting
 * (`columns[].align`, `tagColumnAlign`) that header and body cells follow.
 * ------------------------------------------------------------------------- */

/** A column of either mode: a hand-made column (`columnId`) or a tag list column. */
export type TableColumnRef = { mode: 'cells'; columnId: string } | { mode: 'tags'; column: TagListColumn }

/** Default alignment of tag list columns. */
export const TAG_LIST_ALIGN: Partial<Record<TagListColumn, TagTableAlign>> = { value: 'right', quality: 'center' }

const COLUMN_STYLE_RE = /^c:([A-Za-z0-9]{1,16})$/

/** Column id of a hand-made column style key (`c:<columnId>`). */
export function parseColumnStyleKey(key: string): string | undefined {
  return COLUMN_STYLE_RE.exec(key)?.[1]
}

export function columnRefOfCell(ref: TableCellRef): TableColumnRef {
  return ref.kind === 'header' || ref.kind === 'body'
    ? { mode: 'cells', columnId: ref.columnId }
    : { mode: 'tags', column: ref.column }
}

/** Style key every body cell of the column starts from (a tag list uses its column template). */
export function columnStyleKey(column: TableColumnRef): string {
  return column.mode === 'cells' ? `c:${column.columnId}` : tableCellKey({ kind: 'tagBody', column: column.column })
}

export function columnHeaderKey(column: TableColumnRef): string {
  return column.mode === 'cells'
    ? tableCellKey({ kind: 'header', columnId: column.columnId })
    : tableCellKey({ kind: 'tagHeader', column: column.column })
}

function recordOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

function alignOf(value: unknown): TagTableAlign | undefined {
  return value === 'left' || value === 'center' || value === 'right' ? value : undefined
}

function widthOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 16
    ? Math.min(2000, Math.round(value))
    : undefined
}

/** Alignment of a hand-made column: its own, or right for value columns. */
export function defaultColumnAlign(column: Pick<TagTableColumn, 'align' | 'kind'>): TagTableAlign {
  return column.align ?? (column.kind === 'value' ? 'right' : 'left')
}

export function tagListColumnAlign(config: WidgetConfig, column: TagListColumn): TagTableAlign {
  return alignOf(recordOf(config.tagColumnAlign)[column]) ?? TAG_LIST_ALIGN[column] ?? 'left'
}

export function tagListColumnWidth(config: WidgetConfig, column: TagListColumn): number | undefined {
  return widthOf(recordOf(config.tagColumnWidths)[column])
}

export function tableColumnAlign(config: WidgetConfig, column: TableColumnRef, t: TFunction): TagTableAlign {
  if (column.mode === 'tags') return tagListColumnAlign(config, column.column)
  const found = tagTableModel(config, t).columns.find((item) => item.id === column.columnId)
  return found ? defaultColumnAlign(found) : 'left'
}

export function tableColumnWidth(config: WidgetConfig, column: TableColumnRef, t: TFunction): number | undefined {
  if (column.mode === 'tags') return tagListColumnWidth(config, column.column)
  return tagTableModel(config, t).columns.find((item) => item.id === column.columnId)?.width
}

/** Style keys of every cell of the column: header, column style and (hand-made) body cells. */
function columnCellKeys(config: WidgetConfig, column: TableColumnRef, t: TFunction): string[] {
  const keys = [columnHeaderKey(column), columnStyleKey(column)]
  if (column.mode === 'cells') {
    for (const row of tagTableModel(config, t).rows) {
      keys.push(tableCellKey({ kind: 'body', rowId: row.id, columnId: column.columnId }))
    }
  }
  return keys
}

/** `config` with the hand-made columns changed by `update` (rows are kept). */
function withColumns(config: WidgetConfig, t: TFunction, update: (columns: TagTableColumn[]) => TagTableColumn[]) {
  const model = tagTableModel(config, t)
  return { ...config, ...tagTableConfig({ ...model, columns: update(model.columns) }) }
}

/**
 * Config after aligning a whole column at once: the column alignment changes
 * and its cells drop their own alignment, so header and body follow it.
 */
export function withColumnAlign(
  config: WidgetConfig,
  column: TableColumnRef,
  align: TagTableAlign,
  t: TFunction,
): WidgetConfig {
  const styles = cellStyleMap(config)
  for (const key of columnCellKeys(config, column, t)) {
    const style = styles[key]
    if (!style || !('align' in style)) continue
    const rest = { ...style }
    delete rest.align
    if (Object.keys(rest).length) styles[key] = rest
    else delete styles[key]
  }
  if (column.mode === 'tags') {
    return {
      ...config,
      cellStyles: styles,
      tagColumnAlign: { ...recordOf(config.tagColumnAlign), [column.column]: align },
    }
  }
  return {
    ...withColumns(config, t, (columns) =>
      columns.map((item) => (item.id === column.columnId ? { ...item, align } : item)),
    ),
    cellStyles: styles,
  }
}

/** Config after setting (or clearing, `undefined`) the fixed width of a column. */
export function withColumnWidth(
  config: WidgetConfig,
  column: TableColumnRef,
  width: number | undefined,
  t: TFunction,
): WidgetConfig {
  const next = widthOf(width)
  if (column.mode === 'tags') {
    const widths = { ...recordOf(config.tagColumnWidths) }
    if (next) widths[column.column] = next
    else delete widths[column.column]
    return { ...config, tagColumnWidths: widths }
  }
  return withColumns(config, t, (columns) =>
    columns.map((item) => {
      if (item.id !== column.columnId) return item
      const rest = { ...item }
      delete rest.width
      return next ? { ...rest, width: next } : rest
    }),
  )
}

/** Config after changing the content a column gets when a row is added from a tag. */
export function withColumnFill(
  config: WidgetConfig,
  columnId: string,
  fill: TagTableColumnFill,
  t: TFunction,
): WidgetConfig {
  return withColumns(config, t, (columns) =>
    columns.map((item) =>
      item.id === columnId ? { ...item, fill, kind: fill === 'value' ? ('value' as const) : ('text' as const) } : item,
    ),
  )
}

/**
 * Content of a column for rows added from a tag. Columns saved before `fill`
 * existed: value columns get the tag, the first text column gets its name.
 */
export function columnFill(column: TagTableColumn, columns: readonly TagTableColumn[]): TagTableColumnFill {
  if (column.fill) return column.fill
  if (column.kind === 'value') return 'value'
  const firstText = columns.find((item) => !item.fill && item.kind === 'text')
  return firstText?.id === column.id ? 'name' : 'none'
}

/** Style a body cell starts from: the table defaults, then the column text style. */
export function tableBodyCellBase(
  config: WidgetConfig,
  columnKey: string | undefined,
  align: TagTableAlign,
): Partial<TextStyle> {
  const defaults = tableCellDefaults(config, false, align)
  if (!columnKey) return defaults
  const column = tableCellOverrides(config, columnKey)
  return Object.keys(column).length > 0 ? resolveTextStyle(column, defaults) : defaults
}

export type TableRuleOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains'
export const TABLE_RULE_OPERATORS: readonly TableRuleOperator[] = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains']
export const TABLE_MAX_RULES = 10

/** "When the cell value <op> <value>, draw it with these colors"; the first matching rule wins. */
export interface TableValueRule {
  op: TableRuleOperator
  value: string
  color?: string
  background?: string
  bold?: boolean
}

function parseRule(value: unknown): TableValueRule | undefined {
  if (!isRecord(value) || !(TABLE_RULE_OPERATORS as readonly unknown[]).includes(value.op)) return undefined
  return {
    op: value.op as TableRuleOperator,
    value: typeof value.value === 'string' ? value.value : value.value === undefined ? '' : String(value.value),
    ...(typeof value.color === 'string' && value.color ? { color: value.color } : {}),
    ...(typeof value.background === 'string' && value.background ? { background: value.background } : {}),
    ...(value.bold === true ? { bold: true } : {}),
  }
}

/** Value rules of a column (`config.columnRules[<column style key>]`). */
export function columnRules(config: WidgetConfig, column: TableColumnRef | string): TableValueRule[] {
  const key = typeof column === 'string' ? column : columnStyleKey(column)
  const raw = recordOf(config.columnRules)[key]
  if (!Array.isArray(raw)) return []
  return raw
    .map(parseRule)
    .filter((rule): rule is TableValueRule => Boolean(rule))
    .slice(0, TABLE_MAX_RULES)
}

/** `columnRules` after replacing the rules of one column (an empty list removes them). */
export function withColumnRules(
  config: WidgetConfig,
  column: TableColumnRef,
  rules: readonly TableValueRule[],
): WidgetConfig {
  const next = { ...recordOf(config.columnRules) }
  const key = columnStyleKey(column)
  if (rules.length) next[key] = rules.slice(0, TABLE_MAX_RULES).map((rule) => ({ ...rule }))
  else delete next[key]
  return next
}

/** `columnRules` keeping only hand-made columns that still exist (tag list rules are kept). */
export function pruneColumnRules(config: WidgetConfig, model: TagTableModel): WidgetConfig {
  const columnIds = new Set(model.columns.map((column) => column.id))
  const result: WidgetConfig = {}
  for (const [key, value] of Object.entries(recordOf(config.columnRules))) {
    const columnId = parseColumnStyleKey(key)
    if (columnId !== undefined ? columnIds.has(columnId) : key.startsWith('tb:')) result[key] = value
  }
  return result
}

function ruleNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.trim())
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function ruleText(value: unknown): string {
  if (value === undefined || value === null) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

/**
 * True when the cell value matches the rule. Comparisons are numeric when the
 * rule value is a number (`12.5 °C` reads as 12.5, booleans as 1/0); equality
 * of text ignores case and surrounding spaces.
 */
export function ruleMatches(rule: TableValueRule, value: unknown): boolean {
  const target = rule.value.trim()
  const targetNumber = target === '' ? Number.NaN : Number(target)
  const numeric = Number.isFinite(targetNumber)
  switch (rule.op) {
    case 'contains':
      return target !== '' && ruleText(value).toLowerCase().includes(target.toLowerCase())
    case 'eq':
    case 'neq': {
      const actual = ruleNumber(value)
      const equal =
        numeric && actual !== undefined
          ? actual === targetNumber
          : ruleText(value).trim().toLowerCase() === target.toLowerCase()
      return rule.op === 'eq' ? equal : !equal
    }
    default: {
      const actual = ruleNumber(value)
      if (!numeric || actual === undefined) return false
      if (rule.op === 'gt') return actual > targetNumber
      if (rule.op === 'gte') return actual >= targetNumber
      if (rule.op === 'lt') return actual < targetNumber
      return actual <= targetNumber
    }
  }
}

export function matchColumnRule(rules: readonly TableValueRule[], value: unknown): TableValueRule | undefined {
  return rules.find((rule) => ruleMatches(rule, value))
}

/** Text style keys a matching rule sets on the cell. */
export function ruleTextStyle(rule: TableValueRule | undefined): WidgetConfig {
  if (!rule) return {}
  return {
    ...(rule.color ? { color: rule.color } : {}),
    ...(rule.background ? { background: rule.background } : {}),
    ...(rule.bold ? { fontWeight: 700 } : {}),
  }
}

/* -------------------------------------------------------------------------
 * Cell text editing and keyboard navigation (hand-made tables)
 * ------------------------------------------------------------------------- */

/** True when the cell text can be typed on the canvas (headers and body cells without a tag). */
export function isTableCellTextEditable(
  config: WidgetConfig,
  bindings: readonly WidgetBinding[] | undefined,
  key: string,
  t: TFunction,
): boolean {
  const ref = parseTableCellKey(key)
  if (!ref || (ref.kind !== 'header' && ref.kind !== 'body') || !tableCellExists(config, ref, t)) return false
  return ref.kind === 'header' || !cellBinding(bindings ?? [], ref.rowId, ref.columnId)?.tagId
}

/** Text of a header (column name) or body cell of a hand-made table. */
export function tableCellText(config: WidgetConfig, key: string, t: TFunction): string {
  const ref = parseTableCellKey(key)
  if (!ref || (ref.kind !== 'header' && ref.kind !== 'body')) return ''
  const model = tagTableModel(config, t)
  if (ref.kind === 'header') return model.columns.find((column) => column.id === ref.columnId)?.label ?? ''
  return model.rows.find((row) => row.id === ref.rowId)?.cells[ref.columnId]?.text ?? ''
}

/** Config after typing `text` into a header or body cell (undefined for other cells). */
export function withTableCellText(
  config: WidgetConfig,
  key: string,
  text: string,
  t: TFunction,
): WidgetConfig | undefined {
  const ref = parseTableCellKey(key)
  if (!ref || (ref.kind !== 'header' && ref.kind !== 'body')) return undefined
  const model = tagTableModel(config, t)
  if (ref.kind === 'header') {
    return {
      ...config,
      ...tagTableConfig({
        ...model,
        columns: model.columns.map((column) => (column.id === ref.columnId ? { ...column, label: text } : column)),
      }),
    }
  }
  return {
    ...config,
    ...tagTableConfig({
      ...model,
      rows: model.rows.map((row) =>
        row.id === ref.rowId ? { ...row, cells: { ...row.cells, [ref.columnId]: { text } } } : row,
      ),
    }),
  }
}

export type TableCellMove = 'next' | 'prev' | 'down' | 'up'

/**
 * Key of the neighbour cell of a hand-made table (header row first): Tab
 * order for `next`/`prev` (wrapping to the next/previous row), the same
 * column for `down`/`up`. Undefined past the first or last cell.
 */
export function adjacentTableCell(config: WidgetConfig, key: string, move: TableCellMove, t: TFunction) {
  const ref = parseTableCellKey(key)
  if (!ref || (ref.kind !== 'header' && ref.kind !== 'body')) return undefined
  const model = tagTableModel(config, t)
  const columnIndex = model.columns.findIndex((column) => column.id === ref.columnId)
  // Row -1 is the header row.
  const rowIndex = ref.kind === 'header' ? -1 : model.rows.findIndex((row) => row.id === ref.rowId)
  if (columnIndex < 0 || (ref.kind === 'body' && rowIndex < 0)) return undefined
  const width = model.columns.length
  let row = rowIndex
  let column = columnIndex
  if (move === 'down') row += 1
  else if (move === 'up') row -= 1
  else {
    const flat = (rowIndex + 1) * width + columnIndex + (move === 'next' ? 1 : -1)
    row = Math.floor(flat / width) - 1
    column = ((flat % width) + width) % width
  }
  if (row < -1 || row >= model.rows.length) return undefined
  const columnId = model.columns[column].id
  return row === -1
    ? tableCellKey({ kind: 'header', columnId })
    : tableCellKey({ kind: 'body', rowId: model.rows[row].id, columnId })
}
