import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { DesignerWidget } from '@/features/widgets/types'
import type { CanvasEditState } from '../hooks/useCanvasEditState'
import type { DesignerCommands } from '../hooks/useDesignerCommands'
import type { DesignerActions } from '../stores/designer.store'
import { tableCellMenuSections } from '../utils/table-cell-menu.utils'
import { CanvasContextMenu } from './CanvasContextMenu'

interface CanvasContextMenuHostProps {
  edit: CanvasEditState
  widgets: readonly DesignerWidget[]
  actions: DesignerActions
  commands?: DesignerCommands
  onBulkBinding?: () => void
  onRepeatForTags?: () => void
  onSaveComponent?: () => void
}

/** The open context menu of the canvas; a right-clicked table cell adds its row/column actions first. */
export function CanvasContextMenuHost({
  edit,
  widgets,
  actions,
  commands,
  onBulkBinding,
  onRepeatForTags,
  onSaveComponent,
}: CanvasContextMenuHostProps) {
  const { t } = useTranslation()
  const { contextMenu, setContextMenu } = edit
  if (!contextMenu || !commands) return null

  const cell = contextMenu.tableCell
  const widget = cell ? widgets.find((item) => item.id === cell.widgetId) : undefined
  const leadingSections =
    cell && widget
      ? tableCellMenuSections(widget, cell.key, t, {
          apply: (patch) => actions.updateWidget(widget.id, patch),
          selectCell: (key) => (key ? actions.selectTableCell(widget.id, key) : actions.clearTableCell()),
          editText: () => edit.setEditingCell({ widgetId: widget.id, key: cell.key }),
        })
      : undefined

  return createPortal(
    <CanvasContextMenu
      x={contextMenu.x}
      y={contextMenu.y}
      commands={commands}
      onClose={() => setContextMenu(null)}
      onBulkBinding={onBulkBinding}
      onRepeatForTags={onRepeatForTags}
      onSaveComponent={onSaveComponent}
      leadingSections={leadingSections}
    />,
    document.body,
  )
}
