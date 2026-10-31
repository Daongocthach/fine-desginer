import { useTranslation } from 'react-i18next'
import type { TagTableModel } from '@/features/widgets/utils/tag-table.utils'
import { cn } from '@/utils/cn'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'
import type { GridViewStyle } from '../../utils/table-grid-editor.utils'
import { TableGridBodyCell } from './TableGridBodyCell'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

interface TableGridBodyRowProps {
  editor: TableGridEditor
  view: GridViewStyle
  row: TagTableModel['rows'][number]
  rowIndex: number
}

/** One body row: its row number (drag to move, bottom edge to resize rows) and its cells. */
export function TableGridBodyRow({ editor, view, row, rowIndex }: TableGridBodyRowProps) {
  const { t } = useTranslation()
  const { model, focus, setFocus, layout, pointer, canAddColumn } = editor
  const { drag } = pointer
  return (
    <tr
      data-row-index={rowIndex}
      className={cn(drag?.kind === 'row' && drag.from === rowIndex && 'opacity-40')}
      style={{
        height: layout.rowHeight,
        background: view.striped && rowIndex % 2 === 1 ? 'rgba(148, 163, 184, 0.10)' : undefined,
      }}
    >
      <SimpleTooltip content={t('designer.tableGrid.dragRow', { row: rowIndex + 1 })}>
        <th
          scope="row"
          onContextMenu={(event) => pointer.openMenu(event, rowIndex, Math.max(0, focus.column))}
          onPointerDown={(event) => {
            setFocus({ row: rowIndex, column: Math.max(0, focus.column) })
            pointer.startReorder(event, 'row', rowIndex)
          }}
          className={cn(
            'relative cursor-grab touch-none select-none border bg-hmi-surface-muted text-center text-3xs font-medium text-hmi-neutral transition-colors hover:bg-hmi-border-subtle/70 active:cursor-grabbing',
            focus.row === rowIndex && 'bg-primary/15 font-semibold text-primary hover:bg-primary/20',
            drag?.kind === 'row' &&
              drag.over === rowIndex &&
              drag.from !== rowIndex &&
              'ring-2 ring-inset ring-primary',
          )}
          style={{ borderColor: view.gridLinesColor }}
        >
          {rowIndex + 1}
          <span
            role="separator"
            aria-orientation="horizontal"
            aria-label={t('designer.tableGrid.resizeRows')}
            onPointerDown={(event) => pointer.startRowResize(event, false)}
            className="absolute bottom-0 left-0 z-10 h-1.5 w-full cursor-row-resize touch-none hover:bg-primary/50"
          />
        </th>
      </SimpleTooltip>
      {model.columns.map((column, columnIndex) => (
        <TableGridBodyCell
          key={column.id}
          editor={editor}
          row={row}
          rowIndex={rowIndex}
          column={column}
          columnIndex={columnIndex}
          gridLinesColor={view.gridLinesColor}
        />
      ))}
      {canAddColumn && (
        <td
          className="border bg-hmi-surface-muted/50"
          style={{ borderColor: view.gridLinesColor }}
          aria-hidden="true"
        />
      )}
    </tr>
  )
}
