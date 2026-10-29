import type { TableGridEditor } from '../../hooks/useTableGridEditor'
import { TableGridContextMenu } from '../TableGridContextMenu'

/** Right-click menu of the grid, wired to the editor's row / column / cell actions. */
export function TableGridMenuHost({ editor }: { editor: TableGridEditor }) {
  const { model, edits, pointer, canAddRow, canAddColumn } = editor
  const { menu, setMenu } = pointer
  if (!menu) return null
  return (
    <TableGridContextMenu
      menu={menu}
      rowCount={model.rows.length}
      columnCount={model.columns.length}
      canAddRow={canAddRow}
      canAddColumn={canAddColumn}
      bound={editor.menuBound(menu)}
      hasCustomWidth={model.columns[menu.column]?.width !== undefined}
      hasCellColors={editor.menuHasColors(menu)}
      onAction={(action) => {
        setMenu(undefined)
        action()
      }}
      actions={{
        insertRowAbove: () => edits.insertRow(menu.row),
        insertRowBelow: () => edits.insertRow(menu.row + 1),
        moveRowUp: () => edits.moveRowAt(menu.row, -1),
        moveRowDown: () => edits.moveRowAt(menu.row, 1),
        removeRow: () => edits.removeRowAt(menu.row),
        insertColumnLeft: () => edits.insertColumn(menu.column),
        insertColumnRight: () => edits.insertColumn(menu.column + 1),
        moveColumnLeft: () => edits.moveColumnAt(menu.column, -1),
        moveColumnRight: () => edits.moveColumnAt(menu.column, 1),
        removeColumn: () => edits.removeColumnAt(menu.column),
        autoWidth: () => edits.setColumnWidth(model.columns[menu.column].id, undefined),
        unbind: () => edits.unbindAt(menu.row, menu.column),
        resetColors: () => editor.resetMenuColors(menu),
      }}
    />
  )
}
