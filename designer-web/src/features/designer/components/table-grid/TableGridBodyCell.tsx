import { useTranslation } from 'react-i18next'
import { Link2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { paintFallbackColor } from '@/common/utils/color-paint.utils'
import type { TagTableModel } from '@/features/widgets/utils/tag-table.utils'
import { cellBindingProperty, defaultColumnAlign, tableCellKey } from '@/features/widgets/utils/tag-table.utils'
import { cn } from '@/utils/cn'
import { GRID_CELL_INPUT_CLASS, TAG_DRAG_MIME } from '../../constants/table-grid.constants'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'

interface TableGridBodyCellProps {
  editor: TableGridEditor
  row: TagTableModel['rows'][number]
  rowIndex: number
  column: TagTableModel['columns'][number]
  columnIndex: number
  gridLinesColor: string
}

/** One body cell: a text input, or a button showing the bound variable; a variable can be dropped on it. */
export function TableGridBodyCell({
  editor,
  row,
  rowIndex,
  column,
  columnIndex,
  gridLinesColor,
}: TableGridBodyCellProps) {
  const { t } = useTranslation()
  const { focus, setFocus, edits, pointer, keyboard, inputId } = editor
  const binding = editor.bindingIndex.get(cellBindingProperty(row.id, column.id))
  const tag = binding?.tagId ? editor.tags.tagById.get(binding.tagId) : undefined
  const label = t('designer.tableGrid.cellLabel', {
    row: rowIndex + 1,
    column: column.label || columnIndex + 1,
  })
  const override = editor.cellOverrides(tableCellKey({ kind: 'body', rowId: row.id, columnId: column.id }))
  const selected = focus.row === rowIndex && focus.column === columnIndex
  return (
    <td
      onContextMenu={(event) => pointer.openMenu(event, rowIndex, columnIndex)}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes(TAG_DRAG_MIME)) event.preventDefault()
      }}
      onDrop={(event) => {
        const tagId = event.dataTransfer.getData(TAG_DRAG_MIME)
        if (!tagId) return
        event.preventDefault()
        edits.bindDropped(row.id, column.id, rowIndex, columnIndex, tagId)
      }}
      className={cn(
        'border p-0 transition-colors [&:has([data-tag-drop]:hover)]:bg-primary/5',
        selected && 'outline-2 -outline-offset-2 outline-primary',
      )}
      style={{
        borderColor: gridLinesColor,
        background: typeof override.background === 'string' ? override.background : undefined,
        color: typeof override.color === 'string' ? paintFallbackColor(override.color) : undefined,
      }}
    >
      {binding?.tagId ? (
        <Button
          id={inputId(rowIndex, columnIndex)}
          type="button"
          variant={null}
          size={null}
          onFocus={() => setFocus({ row: rowIndex, column: columnIndex })}
          onClick={() => setFocus({ row: rowIndex, column: columnIndex })}
          onKeyDown={(event) => keyboard.handleKeyDown(event, rowIndex, columnIndex)}
          onPaste={(event) => keyboard.handlePaste(event, rowIndex, columnIndex)}
          aria-label={`${label}: ${tag?.name ?? binding.tagId}`}
          className="h-full w-full min-w-0 justify-start rounded-none px-1.5 text-left font-normal outline-none focus:bg-primary/5 focus-visible:ring-0 focus-visible:ring-offset-0"
        >
          <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-[0.88em] font-medium leading-tight text-primary">
            <Link2 size={11} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{tag?.name ?? binding.tagId}</span>
          </span>
        </Button>
      ) : (
        <input
          id={inputId(rowIndex, columnIndex)}
          value={row.cells[column.id]?.text ?? ''}
          aria-label={label}
          onFocus={() => setFocus({ row: rowIndex, column: columnIndex })}
          onChange={(event) => edits.setText(rowIndex, columnIndex, event.target.value)}
          onPaste={(event) => keyboard.handlePaste(event, rowIndex, columnIndex)}
          onKeyDown={(event) => keyboard.handleKeyDown(event, rowIndex, columnIndex)}
          style={{ textAlign: defaultColumnAlign(column) }}
          className={GRID_CELL_INPUT_CLASS}
        />
      )}
    </td>
  )
}
