import { useCallback, useEffect, useState } from 'react'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { DesignerWidget } from '@/features/widgets/types'
import type { DesignerSelectedCell } from '../stores/designer.reducer'
import type { DesignerActions } from '../stores/designer.store'

export interface ContextMenuState {
  x: number
  y: number
  /** Right-clicked table cell: the menu starts with its row/column actions. */
  tableCell?: { widgetId: string; key: string }
}

/**
 * What is being edited right on the canvas: a text widget, a table cell, a
 * chart legend item, the entered container and the open context menu.
 */
export function useCanvasEditState(
  widgets: readonly DesignerWidget[],
  selectedCell: DesignerSelectedCell | null | undefined,
  actions: DesignerActions,
) {
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null)
  /** Table cell whose text is typed on the canvas (double-click); only while that cell stays selected. */
  const [editingCell, setEditingCell] = useState<{ widgetId: string; key: string } | null>(null)
  /** Chart legend item renamed on the canvas (double-click on the legend). */
  const [editingLegend, setEditingLegend] = useState<{ widgetId: string; seriesId: string } | null>(null)
  const [focusedContainerId, setFocusedContainerId] = useState<string | null>(null)

  const activeEditingCell =
    editingCell && selectedCell?.widgetId === editingCell.widgetId && selectedCell.key === editingCell.key
      ? editingCell
      : null
  const editingTable = activeEditingCell
    ? widgets.find((widget) => widget.id === activeEditingCell.widgetId)
    : undefined
  const editingLegendWidget = editingLegend ? widgets.find((widget) => widget.id === editingLegend.widgetId) : undefined

  const onInlineEditEnd = useCallback(() => {
    actions.endHistoryGroup()
    setEditingWidgetId(null)
  }, [actions])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (editingWidgetId) onInlineEditEnd()
      if (focusedContainerId) setFocusedContainerId(null)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [editingWidgetId, focusedContainerId, onInlineEditEnd])

  // A 3D widget being edited lets the mouse orbit its model and pick parts.
  const editedModelId =
    editingWidgetId &&
    widgets.some((widget) => widget.id === editingWidgetId && widget.type.toUpperCase() === 'MODEL_3D')
      ? editingWidgetId
      : null
  useEffect(() => {
    useModel3DEditorStore.getState().setInteractive(editedModelId)
    return () => useModel3DEditorStore.getState().setInteractive(null)
  }, [editedModelId])

  // Orbiting a 3D model on the canvas saves the view it ends on (no separate save step).
  const pendingCamera = useModel3DEditorStore((state) => state.pendingCamera)
  useEffect(() => {
    if (!pendingCamera) return
    useModel3DEditorStore.getState().clearPendingCamera()
    const widget = widgets.find((item) => item.id === pendingCamera.widgetId)
    if (!widget || JSON.stringify(widget.config.camera) === JSON.stringify(pendingCamera.camera)) return
    actions.updateWidgetConfig(widget.id, { camera: pendingCamera.camera })
  }, [actions, pendingCamera, widgets])

  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    const handleKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', handleKey)
    }
  }, [contextMenu])

  return {
    contextMenu,
    setContextMenu,
    editingWidgetId,
    setEditingWidgetId,
    editingCell,
    setEditingCell,
    activeEditingCell,
    editingTable,
    editingLegend,
    setEditingLegend,
    editingLegendWidget,
    focusedContainerId,
    setFocusedContainerId,
    onInlineEditEnd,
  }
}

export type CanvasEditState = ReturnType<typeof useCanvasEditState>
