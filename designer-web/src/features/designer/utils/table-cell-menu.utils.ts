import type { TFunction } from 'i18next'
import type { LucideIcon } from 'lucide-react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Columns3,
  PencilLine,
  Trash2,
} from 'lucide-react'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import {
  insertTableColumn,
  insertTableRow,
  removeTableColumn,
  removeTableRow,
} from '@/features/widgets/utils/table-edit.utils'
import {
  columnHeaderKey,
  columnRefOfCell,
  isTableCellTextEditable,
  parseTableCellKey,
  TAG_TABLE_MAX_COLUMNS,
  TAG_TABLE_MAX_ROWS,
  tableCellKey,
  tableColumnAlign,
  tagTableModel,
  withColumnAlign,
  type TagTableAlign,
} from '@/features/widgets/utils/tag-table.utils'

export interface TableCellMenuItem {
  key: string
  label: string
  icon: LucideIcon
  run: () => void
  destructive?: boolean
  disabled?: boolean
}

export interface TableCellMenuHandlers {
  /** Applies a patch of the table widget. */
  apply: (patch: WidgetPatch) => void
  /** Selects another cell of the table (`undefined`: back to the table). */
  selectCell: (cellKey: string | undefined) => void
  /** Starts typing in the cell on the canvas. */
  editText: () => void
}

const ALIGN_ICONS: Record<TagTableAlign, LucideIcon> = { left: AlignLeft, center: AlignCenter, right: AlignRight }

/**
 * Right-click menu sections of a table cell: edit its text, align the whole
 * column, insert or remove rows and columns (hand-made tables) and open the
 * column settings.
 */
export function tableCellMenuSections(
  widget: Pick<DesignerWidget, 'id' | 'config' | 'bindings'>,
  cellKey: string,
  t: TFunction,
  handlers: TableCellMenuHandlers,
): TableCellMenuItem[][] {
  const ref = parseTableCellKey(cellKey)
  if (!ref) return []
  const column = columnRefOfCell(ref)
  const align = tableColumnAlign(widget.config, column, t)
  const sections: TableCellMenuItem[][] = []

  if (isTableCellTextEditable(widget.config, widget.bindings, cellKey, t)) {
    sections.push([
      {
        key: 'table-edit-text',
        label: t('designer.tableCell.menu.editText'),
        icon: PencilLine,
        run: handlers.editText,
      },
    ])
  }

  sections.push(
    (['left', 'center', 'right'] as const).map((value) => ({
      key: `table-align-${value}`,
      label: t(`designer.tableCell.alignColumn.${value}`),
      icon: ALIGN_ICONS[value],
      disabled: align === value,
      run: () => handlers.apply({ config: withColumnAlign(widget.config, column, value, t) }),
    })),
  )

  if (ref.kind === 'header' || ref.kind === 'body') {
    const model = tagTableModel(widget.config, t)
    const rowsFull = model.rows.length >= TAG_TABLE_MAX_ROWS
    const columnsFull = model.columns.length >= TAG_TABLE_MAX_COLUMNS
    const columnId = ref.columnId
    const insertRow = (rowId: string | undefined, side: 'before' | 'after') => {
      const result = insertTableRow(widget, t, rowId, side)
      if (!result) return
      handlers.apply(result.patch)
      handlers.selectCell(tableCellKey({ kind: 'body', rowId: result.rowId, columnId }))
    }
    sections.push(
      ref.kind === 'body'
        ? [
            {
              key: 'table-row-above',
              label: t('designer.tableCell.menu.insertRowAbove'),
              icon: ArrowUpToLine,
              disabled: rowsFull,
              run: () => insertRow(ref.rowId, 'before'),
            },
            {
              key: 'table-row-below',
              label: t('designer.tableCell.menu.insertRowBelow'),
              icon: ArrowDownToLine,
              disabled: rowsFull,
              run: () => insertRow(ref.rowId, 'after'),
            },
            {
              key: 'table-row-remove',
              label: t('designer.tableCell.menu.removeRow'),
              icon: Trash2,
              destructive: true,
              run: () => {
                handlers.selectCell(undefined)
                handlers.apply(removeTableRow(widget, t, ref.rowId))
              },
            },
          ]
        : [
            {
              key: 'table-row-first',
              label: t('designer.tableCell.menu.insertFirstRow'),
              icon: ArrowDownToLine,
              disabled: rowsFull,
              run: () => insertRow(model.rows[0]?.id, 'before'),
            },
          ],
    )
    const insertColumn = (side: 'before' | 'after') => {
      const result = insertTableColumn(widget, t, columnId, side)
      if (!result) return
      handlers.apply(result.patch)
      handlers.selectCell(tableCellKey({ kind: 'header', columnId: result.columnId }))
    }
    sections.push([
      {
        key: 'table-column-left',
        label: t('designer.tableCell.menu.insertColumnLeft'),
        icon: ArrowLeftToLine,
        disabled: columnsFull,
        run: () => insertColumn('before'),
      },
      {
        key: 'table-column-right',
        label: t('designer.tableCell.menu.insertColumnRight'),
        icon: ArrowRightToLine,
        disabled: columnsFull,
        run: () => insertColumn('after'),
      },
      {
        key: 'table-column-remove',
        label: t('designer.tableCell.menu.removeColumn'),
        icon: Trash2,
        destructive: true,
        disabled: model.columns.length <= 1,
        run: () => {
          const patch = removeTableColumn(widget, t, columnId)
          if (!patch) return
          handlers.selectCell(undefined)
          handlers.apply(patch)
        },
      },
    ])
  }

  if (ref.kind !== 'header' && ref.kind !== 'tagHeader') {
    sections.push([
      {
        key: 'table-column-settings',
        label: t('designer.tableCell.menu.columnSettings'),
        icon: Columns3,
        run: () => handlers.selectCell(columnHeaderKey(column)),
      },
    ])
  }
  return sections
}
