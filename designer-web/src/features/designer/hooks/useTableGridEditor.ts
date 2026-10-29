import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { commitTableModel } from '@/features/widgets/utils/table-edit.utils'
import {
  TAG_TABLE_MAX_COLUMNS,
  TAG_TABLE_MAX_ROWS,
  cellBindingIndex,
  cellBindingProperty,
  tableCellKey,
  tableCellOverrides,
  tableLayout,
  withTableCellStyle,
} from '@/features/widgets/utils/tag-table.utils'
import { configString } from '../utils/inspector.utils'
import { gridCellKey } from '../utils/table-grid-editor.utils'
import type { GridFocus, GridMenu } from '../types/table-grid.types'
import { useTableGridDraft } from './useTableGridDraft'
import { useTableGridEdits } from './useTableGridEdits'
import { useTableGridKeyboard } from './useTableGridKeyboard'
import { useTableGridPointer } from './useTableGridPointer'
import { useTableGridTags } from './useTableGridTags'

interface EditorOptions {
  widget: DesignerWidget
  projectId?: string
  /** Applies the edited table as one widget patch (one undo step). */
  onApply: (patch: WidgetPatch) => void
  onClose: () => void
}

/** State and handlers of the table grid editor dialog; edits stay in a draft until `apply`. */
export function useTableGridEditor({ widget, projectId, onApply, onClose }: EditorOptions) {
  const { t } = useTranslation()
  const draft = useTableGridDraft(widget)
  const { model, bindings, cellStyles, styleDraft, dirty, setCellStyles, updateConfig } = draft
  const tags = useTableGridTags(projectId, bindings)

  const [rawFocus, setFocus] = useState<GridFocus>({ row: model.rows.length ? 0 : -1, column: 0 })
  // Undo / delete can leave the stored focus past the table: clamp it to an existing cell.
  const focus: GridFocus = {
    row: Math.min(rawFocus.row, model.rows.length - 1),
    column: Math.max(0, Math.min(rawFocus.column, model.columns.length - 1)),
  }
  const [confirmClose, setConfirmClose] = useState(false)
  const [pasteNotice, setPasteNotice] = useState(false)
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose())
  const bindingIndex = cellBindingIndex(bindings)
  const boundCount = model.rows.reduce(
    (sum, row) =>
      sum + model.columns.filter((column) => bindingIndex.has(cellBindingProperty(row.id, column.id))).length,
    0,
  )

  const viewConfig = useMemo<WidgetConfig>(() => ({ ...widget.config, ...styleDraft }), [widget.config, styleDraft])
  const layout = tableLayout(viewConfig)

  const focusedRow = focus.row >= 0 ? model.rows[focus.row] : undefined
  const focusedColumn = model.columns[focus.column]
  const focusedBinding =
    focusedRow && focusedColumn ? bindingIndex.get(cellBindingProperty(focusedRow.id, focusedColumn.id)) : undefined
  const focusedCellLabel = focusedColumn
    ? focusedRow
      ? t('designer.tableGrid.cellLabel', { row: focus.row + 1, column: focusedColumn.label || focus.column + 1 })
      : t('designer.tableCell.headerOf', { column: focusedColumn.label || focus.column + 1 })
    : ''

  const inputId = (row: number, column: number) => `${widget.id}-grid-${row}-${column}`
  /** Moves the keyboard to a cell; a text cell gets its whole text selected, like a spreadsheet. */
  const focusCell = (row: number, column: number) =>
    window.requestAnimationFrame(() => {
      const element = document.getElementById(inputId(row, column))
      element?.focus()
      if (element instanceof HTMLInputElement) element.select()
    })
  const goTo = (row: number, column: number) => {
    setFocus({ row, column })
    focusCell(row, column)
  }
  /** Config of the draft table, the base of the column helpers that edit `columns` and `cellStyles`. */
  const draftConfig = (): WidgetConfig => ({
    ...viewConfig,
    cellStyles,
    columns: model.columns,
    rows: model.rows,
  })

  const edits = useTableGridEdits({
    widgetId: widget.id,
    draft,
    focus,
    setFocus,
    bindingIndex,
    focusCell,
    goTo,
    draftConfig,
  })
  const pointer = useTableGridPointer({
    model,
    layout,
    setModel: draft.setModel,
    setFocus,
    setColumnWidth: edits.setColumnWidth,
    updateConfig,
  })

  /** Color overrides of one cell (its own, else what the table gives it). */
  const cellOverrides = (key: string) => tableCellOverrides({ ...viewConfig, cellStyles }, key)
  // Colors of the focused cell (its own override, else what the table gives it).
  const focusedKey = focusedColumn
    ? focusedRow
      ? tableCellKey({ kind: 'body', rowId: focusedRow.id, columnId: focusedColumn.id })
      : tableCellKey({ kind: 'header', columnId: focusedColumn.id })
    : undefined
  const focusedOverrides = focusedKey ? cellOverrides(focusedKey) : {}
  const setCellStyle = (patch: WidgetConfig) => {
    if (!focusedKey) return
    setCellStyles(
      withTableCellStyle({ ...viewConfig, cellStyles }, focusedKey, patch),
      `cell-style:${focusedKey}:${Object.keys(patch).join(',')}`,
    )
  }
  const defaultTextColor = focusedRow
    ? configString(viewConfig, 'textColor', '#334155')
    : configString(viewConfig, 'headerColor', '#475569')
  const defaultBackground = focusedRow ? '#ffffff' : configString(viewConfig, 'headerBackground', '#f1f5f9')

  const menuHasColors = (target: GridMenu) => {
    const key = gridCellKey(model, target.row, target.column)
    if (!key) return false
    const overrides = cellOverrides(key)
    return overrides.color !== undefined || overrides.background !== undefined
  }
  const menuBound = (target: GridMenu) =>
    Boolean(
      target.row >= 0 &&
      model.rows[target.row] &&
      model.columns[target.column] &&
      bindingIndex.has(cellBindingProperty(model.rows[target.row].id, model.columns[target.column].id)),
    )
  const resetMenuColors = (target: GridMenu) => {
    const key = gridCellKey(model, target.row, target.column)
    if (key)
      setCellStyles(
        withTableCellStyle({ ...viewConfig, cellStyles }, key, {
          color: undefined,
          background: undefined,
        }),
      )
  }

  const apply = () => {
    onApply(
      commitTableModel(
        { ...widget, config: { ...widget.config, ...styleDraft, rowSource: 'cells', cellStyles } },
        model,
        bindings,
      ),
    )
    onClose()
  }

  const keyboard = useTableGridKeyboard({
    draft,
    bindingIndex,
    newColumnLabel: edits.newColumnLabel,
    setPasteNotice,
    focusCell,
    goTo,
    clearCell: edits.clearCell,
    apply,
  })

  return {
    draft,
    tags,
    edits,
    pointer,
    keyboard,
    model,
    focus,
    setFocus,
    confirmClose,
    setConfirmClose,
    pasteNotice,
    requestClose,
    bindingIndex,
    boundCount,
    viewConfig,
    layout,
    canAddColumn: model.columns.length < TAG_TABLE_MAX_COLUMNS,
    canAddRow: model.rows.length < TAG_TABLE_MAX_ROWS,
    focusedRow,
    focusedColumn,
    focusedBinding,
    focusedCellLabel,
    inputId,
    focusCell,
    cellOverrides,
    focusedKey,
    focusedOverrides,
    setCellStyle,
    defaultTextColor,
    defaultBackground,
    menuHasColors,
    menuBound,
    resetMenuColors,
    apply,
  }
}

export type TableGridEditor = ReturnType<typeof useTableGridEditor>
