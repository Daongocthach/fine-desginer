import { bodyFontSize, gridColumnWidth, gridTableWidth, gridViewStyle } from '../../utils/table-grid-editor.utils'
import { ADD_COLUMN_WIDTH, GUTTER_WIDTH } from '../../constants/table-grid.constants'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'
import { TableGridAddRow } from './TableGridAddRow'
import { TableGridBodyRow } from './TableGridBodyRow'
import { TableGridHeaderRow } from './TableGridHeaderRow'
import { TableGridMenuHost } from './TableGridMenuHost'

/** The spreadsheet of the editor inside its frame, with the right-click menu on top. */
export function TableGridTable({ editor }: { editor: TableGridEditor }) {
  const { model, viewConfig, canAddColumn, canAddRow } = editor
  const { gridFrameRef } = editor.pointer
  const view = gridViewStyle(viewConfig)
  return (
    <div ref={gridFrameRef} className="relative min-h-0 flex-1">
      <div className="scrollbar-visible h-full overflow-auto rounded-lg border border-border bg-hmi-surface shadow-inner">
        <table
          className="border-collapse text-hmi-text-secondary"
          style={{
            width: gridTableWidth(model, canAddColumn),
            tableLayout: 'fixed',
            fontSize: bodyFontSize(viewConfig),
          }}
        >
          <colgroup>
            <col style={{ width: GUTTER_WIDTH }} />
            {model.columns.map((column) => (
              <col key={column.id} style={{ width: gridColumnWidth(column.width) }} />
            ))}
            {canAddColumn && <col style={{ width: ADD_COLUMN_WIDTH }} />}
          </colgroup>
          <thead className="sticky top-0 z-20 bg-hmi-surface">
            <TableGridHeaderRow editor={editor} view={view} />
          </thead>
          <tbody style={{ color: view.textColor }}>
            {model.rows.map((row, rowIndex) => (
              <TableGridBodyRow key={row.id} editor={editor} view={view} row={row} rowIndex={rowIndex} />
            ))}
            {canAddRow && <TableGridAddRow editor={editor} gridLinesColor={view.gridLinesColor} />}
          </tbody>
        </table>
      </div>
      <TableGridMenuHost editor={editor} />
    </div>
  )
}
