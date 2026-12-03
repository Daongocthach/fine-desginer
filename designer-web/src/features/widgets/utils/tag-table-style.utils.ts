import type { TFunction } from 'i18next'
import type { WidgetConfig } from '../types'
import { resolveTextStyle, type TextStyle } from './text-style.utils'
import { ID_RE, isRecord, recordOf } from './tag-table-internal.utils'
import {
  TAG_LIST_COLUMNS,
  tagListSettings,
  tagTableConfig,
  tagTableModel,
  tagTableRowSource,
  type TagListColumn,
  type TagTableAlign,
  type TagTableColumn,
  type TagTableColumnFill,
  type TagTableModel,
} from './tag-table-model.utils'
import { pickTextStyle, TEXT_STYLE_KEYS } from './text-style.utils'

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
