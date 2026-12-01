import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paintFallbackColor } from '@/common/utils/color-paint.utils'
import { defaultColumnAlign, tableCellKey } from '@/features/widgets/utils/tag-table.utils'
import { cn } from '@/utils/cn'
import { GRID_CELL_INPUT_CLASS } from '../../constants/table-grid.constants'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'
import type { GridViewStyle } from '../../utils/table-grid-editor.utils'

interface TableGridHeaderRowProps {
  editor: TableGridEditor
  view: GridViewStyle
}

/** Header row of the grid: corner cell, editable column names with drag / resize handles and "+" column. */
export function TableGridHeaderRow({ editor, view }: TableGridHeaderRowProps) {
  const { t } = useTranslation()
  const { model, focus, setFocus, layout, viewConfig, edits, pointer, keyboard, canAddColumn, inputId } = editor
  const { drag } = pointer
  return (
    <tr style={{ height: layout.headerHeight, background: view.headerBackground, color: view.headerColor }}>
      <th
        scope="col"
        className="relative border border-hmi-border-subtle bg-primary/10 text-3xs font-medium text-hmi-neutral"
        style={{ borderColor: view.gridLinesColor }}
      >
        #
        <span
          role="separator"
          aria-orientation="horizontal"
          aria-label={t('designer.tableGrid.resizeHeaderRow')}
          onPointerDown={(event) => pointer.startRowResize(event, true)}
          className="absolute bottom-0 left-0 z-10 h-1.5 w-full cursor-row-resize touch-none hover:bg-primary/50"
        />
      </th>
      {model.columns.map((column, columnIndex) => {
        const override = editor.cellOverrides(tableCellKey({ kind: 'header', columnId: column.id }))
        const columnFocused = focus.column === columnIndex
        return (
          <th
            key={column.id}
            scope="col"
            data-column-index={columnIndex}
            onContextMenu={(event) => pointer.openMenu(event, -1, columnIndex)}
            className={cn(
              'relative border p-0 text-left font-semibold',
              drag?.kind === 'column' && drag.from === columnIndex && 'opacity-40',
              drag?.kind === 'column' &&
                drag.over === columnIndex &&
                drag.from !== columnIndex &&
                'ring-2 ring-inset ring-primary',
              focus.row === -1 && columnFocused && 'outline-2 -outline-offset-2 outline-primary',
            )}
            style={{
              borderColor: view.gridLinesColor,
              fontSize: view.headerFontSize,
              background: typeof override.background === 'string' ? override.background : undefined,
              color: typeof override.color === 'string' ? paintFallbackColor(override.color) : undefined,
              opacity: viewConfig.showColumnHeader === false ? 0.55 : undefined,
            }}
          >
            <SimpleTooltip content={t('designer.tableGrid.dragColumn', { column: column.label })}>
              <span
                data-drag-grip="column"
                onPointerDown={(event) => pointer.startReorder(event, 'column', columnIndex)}
                className={cn(
                  'absolute left-0 top-0 z-10 h-1.5 w-full cursor-grab touch-none transition-colors hover:bg-primary/40 active:cursor-grabbing',
                  columnFocused && 'bg-primary/50',
                )}
              />
            </SimpleTooltip>
            <input
              id={inputId(-1, columnIndex)}
              value={column.label}
              aria-label={t('designer.properties.tagTable.columnName', { index: columnIndex + 1 })}
              onFocus={() => setFocus({ row: -1, column: columnIndex })}
              onChange={(event) => edits.setText(-1, columnIndex, event.target.value)}
              onPaste={(event) => keyboard.handlePaste(event, -1, columnIndex)}
              onKeyDown={(event) => keyboard.handleKeyDown(event, -1, columnIndex)}
              style={{ textAlign: defaultColumnAlign(column) }}
              className={cn(GRID_CELL_INPUT_CLASS, 'font-semibold')}
            />
            <span
              role="separator"
              aria-orientation="vertical"
              aria-label={t('designer.tableGrid.resizeColumn', { column: column.label })}
              onPointerDown={(event) => pointer.startResize(event, column.id)}
              onDoubleClick={() => edits.setColumnWidth(column.id, undefined)}
              className="absolute right-0 top-0 z-10 h-full w-1.5 cursor-col-resize touch-none hover:bg-primary/50"
            />
          </th>
        )
      })}
      {canAddColumn && (
        <th
          scope="col"
          className="border p-0"
          style={{ borderColor: view.gridLinesColor, background: view.headerBackground }}
        >
          <SimpleTooltip content={t('designer.tableGrid.addColumn')}>
            <Button
              type="button"
              variant={null}
              size={null}
              onClick={() => edits.insertColumn(model.columns.length)}
              aria-label={t('designer.tableGrid.addColumn')}
              className="h-full w-full rounded-none opacity-50 transition-opacity hover:bg-primary/10 hover:text-primary hover:opacity-100"
              style={{ color: view.headerColor }}
            >
              <Plus size={14} aria-hidden="true" />
            </Button>
          </SimpleTooltip>
        </th>
      )}
    </tr>
  )
}
