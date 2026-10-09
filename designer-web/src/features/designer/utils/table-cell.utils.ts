import type { PointerEvent as ReactPointerEvent } from 'react'
import type { DesignerWidget } from '@/features/widgets/types'
import {
  parseTableCellKey,
  TAG_LIST_COLUMNS,
  tagTableRowSource,
  type TableColumnRef,
  type TagListColumn,
} from '@/features/widgets/utils/tag-table.utils'

/**
 * Column of `widget` whose width handle (right edge of a header cell, see
 * `data-table-col-resize`) is under a pointer event, if any.
 */
export function tableColumnResizeAt(
  event: Pick<ReactPointerEvent, 'target' | 'currentTarget'>,
  widget: Pick<DesignerWidget, 'type' | 'config'>,
): TableColumnRef | undefined {
  if (!isTableWidget(widget) || !(event.target instanceof Element)) return undefined
  const handle = event.target.closest<HTMLElement>('[data-table-col-resize]')
  if (!handle || !(event.currentTarget instanceof Element) || !event.currentTarget.contains(handle)) return undefined
  const id = handle.dataset.tableColResize ?? ''
  if (tagTableRowSource(widget.config) === 'tags') {
    return (TAG_LIST_COLUMNS as readonly string[]).includes(id)
      ? { mode: 'tags', column: id as TagListColumn }
      : undefined
  }
  return /^[A-Za-z0-9]{1,16}$/.test(id) ? { mode: 'cells', columnId: id } : undefined
}

/** Widget types whose cells can be selected on the canvas. */
const TABLE_TYPES = new Set(['TAG_TABLE'])

export function isTableWidget(widget: Pick<DesignerWidget, 'type'>): boolean {
  return TABLE_TYPES.has(widget.type.toUpperCase())
}

/**
 * Key of the table cell under a pointer event on `widget`'s canvas wrapper, or
 * undefined when the press is on the table frame, title, pager or empty area.
 */
export function tableCellKeyAt(
  event: Pick<ReactPointerEvent, 'target' | 'currentTarget'>,
  widget: Pick<DesignerWidget, 'type'>,
): string | undefined {
  if (!isTableWidget(widget) || !(event.target instanceof Element)) return undefined
  const cell = event.target.closest<HTMLElement>('[data-table-cell]')
  if (!cell || !(event.currentTarget instanceof Element) || !event.currentTarget.contains(cell)) return undefined
  const key = cell.dataset.tableCell
  return parseTableCellKey(key) ? key : undefined
}
