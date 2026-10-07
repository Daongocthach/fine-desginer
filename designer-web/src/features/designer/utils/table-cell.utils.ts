import type { PointerEvent as ReactPointerEvent } from 'react'
import type { DesignerWidget } from '@/features/widgets/types'
import { parseTableCellKey } from '@/features/widgets/utils/tag-table.utils'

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
