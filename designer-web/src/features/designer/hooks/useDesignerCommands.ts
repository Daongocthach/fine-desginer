import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import type { DesignerWidget } from '@/features/widgets/types'
import { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from '../constants'
import { useDesignerStoreApi } from '../stores/designer.store'
import { duplicateWidgetInputs, pasteWidgetInputs } from '../utils/widget-clipboard.utils'

function roundZoom(zoom: number) {
  return Math.round(zoom * 100) / 100
}

/**
 * Editing commands shared by keyboard shortcuts and menus. They read the store
 * when invoked, so their identities never change and callers do not re-render
 * on document updates.
 */
export function useDesignerCommands() {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const clipboardRef = useRef<DesignerWidget[]>([])
  const pasteCountRef = useRef(0)

  const zoomIn = useCallback(() => {
    const { zoom, actions } = store.getState()
    actions.setZoom(Math.min(MAX_ZOOM, roundZoom(zoom + ZOOM_STEP)))
  }, [store])

  const zoomOut = useCallback(() => {
    const { zoom, actions } = store.getState()
    actions.setZoom(Math.max(MIN_ZOOM, roundZoom(zoom - ZOOM_STEP)))
  }, [store])

  const zoomReset = useCallback(() => store.getState().actions.setZoom(1), [store])

  /** Copies of the selection, added as one undoable step. */
  const duplicate = useCallback(() => {
    const { screen, widgets, selectedIds, gridSize, actions } = store.getState()
    if (!screen) return
    const copies = duplicateWidgetInputs(widgets, selectedIds, gridSize, screen.id)
    if (copies.length === 0) return
    actions.addWidgets(copies)
    toast.info(t('designer.page.duplicated', { count: copies.length }))
  }, [store, t])

  const copy = useCallback(() => {
    const { widgets, selectedIds } = store.getState()
    const selected = widgets.filter((widget) => selectedIds.includes(widget.id))
    if (selected.length === 0) return
    clipboardRef.current = selected.map((widget) => structuredClone(widget))
    pasteCountRef.current = 0
    toast.info(t('designer.page.copied', { count: selected.length }))
  }, [store, t])

  /** Each paste of the same copy lands one more grid step away. */
  const paste = useCallback(() => {
    const { screen, widgets, gridSize, actions } = store.getState()
    if (!screen || clipboardRef.current.length === 0) return
    pasteCountRef.current += 1
    const pasted = pasteWidgetInputs(clipboardRef.current, widgets, gridSize * pasteCountRef.current, screen.id)
    actions.addWidgets(pasted)
    toast.info(t('designer.page.pasted', { count: pasted.length }))
  }, [store, t])

  const selectAll = useCallback(() => {
    const { widgets, actions } = store.getState()
    if (widgets.length > 0) actions.select(widgets.map((widget) => widget.id))
  }, [store])

  const clearSelection = useCallback(() => store.getState().actions.clearSelection(), [store])

  /** Moves the selected, unlocked widgets without leaving the screen's top-left edge. */
  const nudge = useCallback(
    (dx: number, dy: number) => {
      const { widgets, selectedIds, actions } = store.getState()
      for (const id of selectedIds) {
        const widget = widgets.find((item) => item.id === id)
        if (!widget || widget.locked) continue
        actions.updateWidget(id, { x: Math.max(0, widget.x + dx), y: Math.max(0, widget.y + dy) })
      }
    },
    [store],
  )

  const undo = useCallback(() => store.getState().actions.undo(), [store])
  const redo = useCallback(() => store.getState().actions.redo(), [store])

  return { zoomIn, zoomOut, zoomReset, duplicate, copy, paste, selectAll, clearSelection, nudge, undo, redo }
}
