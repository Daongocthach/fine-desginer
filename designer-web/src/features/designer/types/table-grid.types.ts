import type { WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import type { TagTableModel } from '@/features/widgets/utils/tag-table.utils'

/** Open right-click menu: position inside the grid frame and the clicked cell (`row` -1: header row). */
export interface GridMenu {
  x: number
  y: number
  row: number
  column: number
}

export interface GridFocus {
  /** -1: header row. */
  row: number
  column: number
}

/** Everything the dialog edits; one undo step restores all of it. */
export interface GridDraft {
  model: TagTableModel
  bindings: WidgetBinding[]
  cellStyles: WidgetConfig['cellStyles']
  /** Table-level settings edited in the dialog (title, paging, header, lines...). */
  styleDraft: WidgetConfig
}

/** A row or column being dragged to a new position. */
export interface GridDrag {
  kind: 'row' | 'column'
  from: number
  over: number
}

export type GridUpdate<T> = T | ((current: T) => T)

export type GridSidePanel = 'cell' | 'tags' | 'style'
