import type { Dispatch, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import { newTableColumn, newTableRow } from '@/features/widgets/utils/table-edit.utils'
import {
  TAG_TABLE_MAX_COLUMNS,
  TAG_TABLE_MAX_ROWS,
  bindCell,
  cellBindingProperty,
  moveItem,
  tagTableModel,
  unbindCell,
  withColumnAlign,
  withColumnFill,
  type TagTableAlign,
  type TagTableColumnFill,
} from '@/features/widgets/utils/tag-table.utils'
import type { GridFocus } from '../types/table-grid.types'
import type { TableGridDraft } from './useTableGridDraft'

interface EditOptions {
  widgetId: string
  draft: TableGridDraft
  focus: GridFocus
  setFocus: Dispatch<SetStateAction<GridFocus>>
  bindingIndex: Map<string, WidgetBinding>
  focusCell: (row: number, column: number) => void
  goTo: (row: number, column: number) => void
  /** Config of the draft table, the base of the column helpers that edit `columns` and `cellStyles`. */
  draftConfig: () => WidgetConfig
}

/** Cell, row and column edits of the table grid editor draft. */
export function useTableGridEdits({
  widgetId,
  draft,
  focus,
  setFocus,
  bindingIndex,
  focusCell,
  goTo,
  draftConfig,
}: EditOptions) {
  const { t } = useTranslation()
  const { model, setModel, setBindings, updateDraft } = draft
  const newColumnLabel = t('designer.properties.tagTable.newColumn')
  const focusedRow = focus.row >= 0 ? model.rows[focus.row] : undefined
  const focusedColumn = model.columns[focus.column]

  const setText = (row: number, column: number, text: string) => {
    const columnId = model.columns[column]?.id
    if (!columnId) return
    setModel(
      (current) =>
        row === -1
          ? {
              ...current,
              columns: current.columns.map((item) => (item.id === columnId ? { ...item, label: text } : item)),
            }
          : {
              ...current,
              rows: current.rows.map((item, index) =>
                index === row ? { ...item, cells: { ...item.cells, [columnId]: { text } } } : item,
              ),
            },
      `text:${row}:${columnId}`,
    )
  }

  const bindFocused = (tagId: string, advance = false) => {
    if (!focusedRow || !focusedColumn) return
    const { id: rowId } = focusedRow
    const { id: columnId } = focusedColumn
    setBindings((current) => bindCell(current, widgetId, rowId, columnId, tagId))
    // Clicking variables one after another fills a column from top to bottom.
    if (advance && focus.row < model.rows.length - 1) setFocus({ row: focus.row + 1, column: focus.column })
  }

  /** Binds the cell a variable was dropped on and selects it. */
  const bindDropped = (rowId: string, columnId: string, rowIndex: number, columnIndex: number, tagId: string) => {
    setBindings((current) => bindCell(current, widgetId, rowId, columnId, tagId))
    setFocus({ row: rowIndex, column: columnIndex })
  }

  const unbindAt = (row: number, column: number) => {
    const rowId = model.rows[row]?.id
    const columnId = model.columns[column]?.id
    if (rowId && columnId) setBindings((current) => unbindCell(current, rowId, columnId))
  }

  const clearCell = (row: number, column: number) => {
    const rowId = model.rows[row]?.id
    const columnId = model.columns[column]?.id
    if (rowId && columnId && bindingIndex.has(cellBindingProperty(rowId, columnId))) unbindAt(row, column)
    else setText(row, column, '')
    focusCell(row, column)
  }

  const insertRow = (index: number) => {
    if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
    const column = Math.max(0, Math.min(focus.column, model.columns.length - 1))
    setModel((current) => ({
      ...current,
      rows: [...current.rows.slice(0, index), newTableRow(current), ...current.rows.slice(index)],
    }))
    goTo(index, column)
  }

  const insertColumn = (index: number) => {
    if (model.columns.length >= TAG_TABLE_MAX_COLUMNS) return
    setModel((current) => ({
      ...current,
      columns: [
        ...current.columns.slice(0, index),
        newTableColumn(current, newColumnLabel),
        ...current.columns.slice(index),
      ],
    }))
    goTo(-1, index)
  }

  const removeRowAt = (index: number) => {
    if (index < 0 || !model.rows[index]) return
    setModel((current) => ({ ...current, rows: current.rows.filter((_, position) => position !== index) }))
    goTo(Math.min(index, model.rows.length - 2), focus.column)
  }

  const removeColumnAt = (index: number) => {
    if (model.columns.length <= 1) return
    setModel((current) => ({ ...current, columns: current.columns.filter((_, position) => position !== index) }))
    goTo(focus.row, Math.min(index, model.columns.length - 2))
  }

  const moveRowAt = (index: number, offset: -1 | 1) => {
    setModel((current) => ({ ...current, rows: moveItem(current.rows, index, offset) }))
    setFocus({ row: index + offset, column: focus.column })
  }

  const moveColumnAt = (index: number, offset: -1 | 1) => {
    setModel((current) => ({ ...current, columns: moveItem(current.columns, index, offset) }))
    setFocus({ row: focus.row, column: index + offset })
  }

  const setColumnWidth = (columnId: string, width: number | undefined) =>
    setModel(
      (current) => ({
        ...current,
        columns: current.columns.map((col) => (col.id === columnId ? { ...col, width } : col)),
      }),
      `width:${columnId}`,
    )

  const setColumnAlign = (columnId: string, align: TagTableAlign) => {
    const config = withColumnAlign(draftConfig(), { mode: 'cells', columnId }, align, t)
    updateDraft((current) => ({
      ...current,
      model: { ...current.model, columns: tagTableModel(config, t).columns },
      cellStyles: config.cellStyles,
    }))
  }

  const setColumnFill = (columnId: string, fill: TagTableColumnFill) => {
    const config = withColumnFill(draftConfig(), columnId, fill, t)
    setModel((current) => ({ ...current, columns: tagTableModel(config, t).columns }))
  }

  return {
    newColumnLabel,
    setText,
    bindFocused,
    bindDropped,
    unbindAt,
    clearCell,
    insertRow,
    insertColumn,
    removeRowAt,
    removeColumnAt,
    moveRowAt,
    moveColumnAt,
    setColumnWidth,
    setColumnAlign,
    setColumnFill,
  }
}

export type TableGridEdits = ReturnType<typeof useTableGridEdits>
