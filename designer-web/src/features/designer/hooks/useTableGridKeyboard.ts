import type { ClipboardEvent, KeyboardEvent } from 'react'
import type { WidgetBinding } from '@/features/widgets/types'
import {
  isMultiCellPaste,
  newTableRow,
  parseClipboardGrid,
  pasteTableGrid,
} from '@/features/widgets/utils/table-edit.utils'
import { TAG_TABLE_MAX_COLUMNS, TAG_TABLE_MAX_ROWS } from '@/features/widgets/utils/tag-table.utils'
import { keepBoundCells } from '../utils/table-grid-editor.utils'
import type { TableGridDraft } from './useTableGridDraft'

interface KeyboardOptions {
  draft: TableGridDraft
  bindingIndex: Map<string, WidgetBinding>
  newColumnLabel: string
  setPasteNotice: (notice: boolean) => void
  focusCell: (row: number, column: number) => void
  goTo: (row: number, column: number) => void
  clearCell: (row: number, column: number) => void
  apply: () => void
}

/** Spreadsheet keyboard of the table grid editor: paste, cell navigation and dialog shortcuts. */
export function useTableGridKeyboard({
  draft,
  bindingIndex,
  newColumnLabel,
  setPasteNotice,
  focusCell,
  goTo,
  clearCell,
  apply,
}: KeyboardOptions) {
  const { model, setModel, undo, redo } = draft

  const handlePaste = (event: ClipboardEvent<HTMLElement>, row: number, column: number) => {
    const text = event.clipboardData.getData('text/plain')
    if (!isMultiCellPaste(text)) return
    event.preventDefault()
    const grid = parseClipboardGrid(text)
    setPasteNotice(
      row + grid.length > TAG_TABLE_MAX_ROWS ||
        column + Math.max(...grid.map((line) => line.length)) > TAG_TABLE_MAX_COLUMNS,
    )
    // A paste never silently overwrites a live tag: preserve its binding and fallback text.
    setModel((current) =>
      keepBoundCells(current, pasteTableGrid(current, row, column, grid, newColumnLabel), bindingIndex),
    )
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>, row: number, column: number) => {
    const target = event.currentTarget
    const input = target instanceof HTMLInputElement ? target : undefined
    const length = input?.value.length ?? 0
    const start = input?.selectionStart ?? 0
    const end = input?.selectionEnd ?? length
    // Arrows leave a text cell at the edge of its text, or when its whole text is selected.
    const atStart = !input || (start === 0 && (end === 0 || end === length))
    const atEnd = !input || (end === length && (start === length || start === 0))
    switch (event.key) {
      case 'Tab': {
        const index = (row + 1) * model.columns.length + column + (event.shiftKey ? -1 : 1)
        if (index < 0 || index >= (model.rows.length + 1) * model.columns.length) return
        event.preventDefault()
        focusCell(Math.floor(index / model.columns.length) - 1, index % model.columns.length)
        return
      }
      case 'Enter': {
        event.preventDefault()
        const next = event.shiftKey ? row - 1 : row + 1
        if (next < -1) return
        if (next >= model.rows.length) {
          // Enter on the last row adds a row, like a spreadsheet.
          if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
          setModel((current) => ({ ...current, rows: [...current.rows, newTableRow(current)] }))
        }
        goTo(next, column)
        return
      }
      case 'ArrowUp':
        if (row <= -1) return
        event.preventDefault()
        goTo(row - 1, column)
        return
      case 'ArrowDown':
        if (row >= model.rows.length - 1) return
        event.preventDefault()
        goTo(row + 1, column)
        return
      case 'ArrowLeft':
        if (!atStart || column <= 0) return
        event.preventDefault()
        goTo(row, column - 1)
        return
      case 'ArrowRight':
        if (!atEnd || column >= model.columns.length - 1) return
        event.preventDefault()
        goTo(row, column + 1)
        return
      case 'Delete':
      case 'Backspace':
        // A tag cell is a button: Delete unbinds it.
        if (input || row < 0) return
        event.preventDefault()
        clearCell(row, column)
        return
    }
  }

  /** Dialog-wide shortcuts: undo / redo of the draft and apply. */
  const handleShortcut = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return
    // Ignore keys typed in portals opened from the dialog (tag picker, selects).
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    const key = event.key.toLowerCase()
    if (key === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    } else if (key === 'y') {
      event.preventDefault()
      redo()
    } else if (key === 'enter' || key === 's') {
      event.preventDefault()
      apply()
    }
  }

  return { handlePaste, handleKeyDown, handleShortcut }
}

export type TableGridKeyboard = ReturnType<typeof useTableGridKeyboard>
