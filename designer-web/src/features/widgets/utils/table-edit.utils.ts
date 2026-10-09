import type { TFunction } from 'i18next'
import type { DesignerWidget, WidgetBinding, WidgetPatch } from '../types'
import {
  bindCell,
  columnFill,
  newTableId,
  pruneCellBindings,
  pruneCellStyles,
  pruneColumnRules,
  TAG_TABLE_MAX_COLUMNS,
  TAG_TABLE_MAX_ROWS,
  tagTableConfig,
  tagTableModel,
  type TagTableColumn,
  type TagTableModel,
  type TagTableRow,
} from './tag-table.utils'

/*
 * Structural edits of a hand-made table (TAG_TABLE, `rowSource: 'cells'`):
 * rows, columns, rows from tags and pasted spreadsheet text. Each edit returns
 * the widget patch; removing a row or column also drops the bindings, text
 * styles and value rules of its cells.
 */

type TableWidget = Pick<DesignerWidget, 'id' | 'config' | 'bindings'>

/** Widget patch storing `model` (and `bindings`), pruned of removed rows/columns. */
export function commitTableModel(
  widget: TableWidget,
  model: TagTableModel,
  bindings: readonly WidgetBinding[] = widget.bindings ?? [],
): WidgetPatch {
  const config = widget.config
  return {
    config: {
      ...config,
      ...tagTableConfig(model),
      cellStyles: pruneCellStyles(config, model),
      ...(config.columnRules !== undefined ? { columnRules: pruneColumnRules(config, model) } : {}),
    },
    bindings: pruneCellBindings(bindings, model),
  }
}

function plainModel(model: TagTableModel): TagTableModel {
  return { columns: model.columns, rows: model.rows }
}

export function newTableColumn(model: TagTableModel, label: string, value = false): TagTableColumn {
  const id = newTableId(
    'c',
    model.columns.map((column) => column.id),
  )
  return value ? { id, label, kind: 'value', fill: 'value' } : { id, label, kind: 'text' }
}

export function newTableRow(model: TagTableModel, cells: TagTableRow['cells'] = {}): TagTableRow {
  return {
    id: newTableId(
      'r',
      model.rows.map((row) => row.id),
    ),
    cells,
  }
}

/** Patch inserting an empty row before/after `rowId` (at the end without a row); `rowId` of the new row. */
export function insertTableRow(
  widget: TableWidget,
  t: TFunction,
  rowId?: string,
  side: 'before' | 'after' = 'after',
): { patch: WidgetPatch; rowId: string } | undefined {
  const model = plainModel(tagTableModel(widget.config, t))
  if (model.rows.length >= TAG_TABLE_MAX_ROWS) return undefined
  const row = newTableRow(model)
  const index = rowId ? model.rows.findIndex((item) => item.id === rowId) : -1
  const at = index < 0 ? model.rows.length : side === 'before' ? index : index + 1
  const rows = [...model.rows.slice(0, at), row, ...model.rows.slice(at)]
  return { patch: commitTableModel(widget, { ...model, rows }), rowId: row.id }
}

export function removeTableRow(widget: TableWidget, t: TFunction, rowId: string): WidgetPatch {
  const model = plainModel(tagTableModel(widget.config, t))
  return commitTableModel(widget, { ...model, rows: model.rows.filter((row) => row.id !== rowId) })
}

/** Patch inserting a text column left/right of `columnId`; `columnId` of the new column. */
export function insertTableColumn(
  widget: TableWidget,
  t: TFunction,
  columnId: string,
  side: 'before' | 'after',
): { patch: WidgetPatch; columnId: string } | undefined {
  const model = plainModel(tagTableModel(widget.config, t))
  if (model.columns.length >= TAG_TABLE_MAX_COLUMNS) return undefined
  const column = newTableColumn(model, t('designer.properties.tagTable.newColumn'))
  const index = model.columns.findIndex((item) => item.id === columnId)
  const at = index < 0 ? model.columns.length : side === 'before' ? index : index + 1
  const columns = [...model.columns.slice(0, at), column, ...model.columns.slice(at)]
  return { patch: commitTableModel(widget, { ...model, columns }), columnId: column.id }
}

/** Patch removing a column; the last column of a table is kept. */
export function removeTableColumn(widget: TableWidget, t: TFunction, columnId: string): WidgetPatch | undefined {
  const model = plainModel(tagTableModel(widget.config, t))
  if (model.columns.length <= 1) return undefined
  return commitTableModel(widget, { ...model, columns: model.columns.filter((column) => column.id !== columnId) })
}

export interface TableRowTag {
  id: string
  name: string
  unit?: string | null
}

/**
 * Patch adding one row per tag (up to the row limit). Each column is filled
 * by its `columnFill`: the tag name, the live value (cell binding), the unit,
 * or nothing. Returns the number of rows added.
 */
export function addTableRowsFromTags(
  widget: TableWidget,
  t: TFunction,
  tags: readonly TableRowTag[],
): { patch: WidgetPatch; added: number } {
  let model = plainModel(tagTableModel(widget.config, t))
  let bindings = [...(widget.bindings ?? [])]
  let added = 0
  for (const tag of tags) {
    if (model.rows.length >= TAG_TABLE_MAX_ROWS) break
    const cells: TagTableRow['cells'] = {}
    const row = newTableRow(model, cells)
    for (const column of model.columns) {
      const fill = columnFill(column, model.columns)
      if (fill === 'name') cells[column.id] = { text: tag.name }
      else if (fill === 'unit' && tag.unit) cells[column.id] = { text: tag.unit }
      else if (fill === 'value') bindings = bindCell(bindings, widget.id, row.id, column.id, tag.id)
    }
    model = { ...model, rows: [...model.rows, row] }
    added += 1
  }
  return { patch: commitTableModel(widget, model, bindings), added }
}

/** Rows of tab-separated text copied from a spreadsheet (Excel, Google Sheets). */
export function parseClipboardGrid(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  // Spreadsheets end the copied range with a line break.
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  return lines.map((line) => line.split('\t'))
}

/** True when pasted text spans several cells (otherwise the input pastes it as usual). */
export function isMultiCellPaste(text: string): boolean {
  return text.includes('\t') || parseClipboardGrid(text).length > 1
}

/**
 * Model after pasting a grid of text at row `rowIndex` (-1: header row) and
 * column `columnIndex`. Missing rows and columns are added up to the table
 * limits; cells beyond them are dropped.
 */
export function pasteTableGrid(
  model: TagTableModel,
  rowIndex: number,
  columnIndex: number,
  grid: readonly (readonly string[])[],
  newColumnLabel: string,
): TagTableModel {
  let columns = [...model.columns]
  let rows = model.rows.map((row) => ({ ...row, cells: { ...row.cells } }))
  const widest = Math.max(0, ...grid.map((line) => line.length))
  while (columns.length < Math.min(TAG_TABLE_MAX_COLUMNS, columnIndex + widest)) {
    columns = [...columns, newTableColumn({ columns, rows }, newColumnLabel)]
  }
  grid.forEach((line, lineIndex) => {
    const targetRow = rowIndex + lineIndex
    if (targetRow >= TAG_TABLE_MAX_ROWS) return
    while (targetRow >= rows.length) rows = [...rows, newTableRow({ columns, rows })]
    line.forEach((text, offset) => {
      const column = columns[columnIndex + offset]
      if (!column) return
      if (targetRow === -1) {
        columns = columns.map((item) => (item.id === column.id ? { ...item, label: text } : item))
      } else {
        rows[targetRow].cells[column.id] = { text }
      }
    })
  })
  return { columns, rows }
}
