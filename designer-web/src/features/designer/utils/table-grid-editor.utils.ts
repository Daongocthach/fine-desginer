import { paintFallbackColor } from '@/common/utils/color-paint.utils'
import type { WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import {
  TABLE_DEFAULTS,
  cellBindingProperty,
  tableCellKey,
  type TagTableModel,
} from '@/features/widgets/utils/tag-table.utils'
import { configString } from './inspector.utils'
import { ADD_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH, GUTTER_WIDTH } from '../constants/table-grid.constants'
import type { GridUpdate } from '../types/table-grid.types'

export function resolveGridUpdate<T>(update: GridUpdate<T>, current: T): T {
  return typeof update === 'function' ? (update as (value: T) => T)(current) : update
}

export function bodyFontSize(config: WidgetConfig): number {
  return typeof config.fontSize === 'number' ? config.fontSize : TABLE_DEFAULTS.fontSize
}

export function gridColumnWidth(width: number | undefined): number {
  return width ?? DEFAULT_COLUMN_WIDTH
}

/** Width of the editor table: row numbers, every column and the "+" column. */
export function gridTableWidth(model: TagTableModel, canAddColumn: boolean): number {
  return (
    GUTTER_WIDTH +
    model.columns.reduce((sum, column) => sum + gridColumnWidth(column.width), 0) +
    (canAddColumn ? ADD_COLUMN_WIDTH : 0)
  )
}

/** Colors and fonts the editor grid draws with, from the draft table config. */
export function gridViewStyle(viewConfig: WidgetConfig) {
  return {
    headerFontSize:
      typeof viewConfig.headerFontSize === 'number' ? viewConfig.headerFontSize : bodyFontSize(viewConfig),
    headerBackground: configString(viewConfig, 'headerBackground', '#f1f5f9'),
    headerColor: paintFallbackColor(configString(viewConfig, 'headerColor', '#475569'), '#475569'),
    textColor: paintFallbackColor(configString(viewConfig, 'textColor', '#334155'), '#334155'),
    gridLinesColor: paintFallbackColor(configString(viewConfig, 'dividerColor', '#e2e8f0'), '#e2e8f0'),
    striped: viewConfig.striped === true,
  }
}

export type GridViewStyle = ReturnType<typeof gridViewStyle>

/** Moves the item at `from` to `over`. */
export function reorderItems<T>(items: T[], from: number, over: number): T[] {
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(over, 0, item)
  return next
}

/** Style key of a grid cell (`row` -1: header row), or undefined when the cell does not exist. */
export function gridCellKey(model: TagTableModel, row: number, column: number): string | undefined {
  const target = model.columns[column]
  if (!target) return undefined
  if (row < 0) return tableCellKey({ kind: 'header', columnId: target.id })
  const item = model.rows[row]
  return item ? tableCellKey({ kind: 'body', rowId: item.id, columnId: target.id }) : undefined
}

/** A paste never silently overwrites a live tag: keeps the binding's fallback text of bound cells. */
export function keepBoundCells(
  current: TagTableModel,
  next: TagTableModel,
  bindingIndex: Map<string, WidgetBinding>,
): TagTableModel {
  for (const item of next.rows) {
    const original = current.rows.find((source) => source.id === item.id)
    for (const col of next.columns) {
      if (bindingIndex.has(cellBindingProperty(item.id, col.id))) {
        if (original?.cells[col.id]) item.cells[col.id] = original.cells[col.id]
        else delete item.cells[col.id]
      }
    }
  }
  return next
}
