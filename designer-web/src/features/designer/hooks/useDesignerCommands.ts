import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import type { DesignerWidget } from '@/features/widgets/types'
import { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from '../constants'
import { useDesignerStoreApi } from '../stores/designer.store'
import {
  alignPatches,
  distributePatches,
  groupChanges,
  layerOrderPatches,
  matchSizePatches,
  movePatches,
  togglePatches,
  ungroupChanges,
  type AlignMode,
  type DistributeAxis,
  type LayerOrder,
  type MatchSizeMode,
} from '../utils/widget-arrange.utils'
import { collectWithDescendants, duplicateWidgetInputs, pasteWidgetInputs } from '../utils/widget-clipboard.utils'

function roundZoom(zoom: number) {
  return Math.round(zoom * 100) / 100
}

/**
 * Clipboard of the browser tab, shared by every open designer, so widgets can
 * be copied from one screen and pasted into another.
 */
const clipboard: { widgets: DesignerWidget[]; pasteCount: number; sourceScreenId?: string } = {
  widgets: [],
  pasteCount: 0,
}

export function hasClipboardWidgets(): boolean {
  return clipboard.widgets.length > 0
}

/**
 * Editing commands shared by keyboard shortcuts, toolbars and menus. They read
 * the store when invoked, so their identities never change and callers do not
 * re-render on document updates.
 */
export function useDesignerCommands() {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()

  const zoomIn = useCallback(() => {
    const { zoom, actions } = store.getState()
    actions.setZoom(Math.min(MAX_ZOOM, roundZoom(zoom + ZOOM_STEP)))
  }, [store])

  const zoomOut = useCallback(() => {
    const { zoom, actions } = store.getState()
    actions.setZoom(Math.max(MIN_ZOOM, roundZoom(zoom - ZOOM_STEP)))
  }, [store])

  const zoomReset = useCallback(() => store.getState().actions.setZoom(1), [store])

  const copyName = useCallback((name: string) => t('designer.tools.copyName', { name }), [t])

  /** Copies of the selection (with children, bindings and actions), added as one undoable step. */
  const duplicate = useCallback(() => {
    const { screen, widgets, selectedIds, gridSize, actions } = store.getState()
    if (!screen) return
    const copies = duplicateWidgetInputs(widgets, selectedIds, gridSize, screen.id, { copyName })
    if (copies.length === 0) return
    const roots = copies.filter((copy) => !copies.some((other) => other.id === copy.parentWidgetId))
    actions.applyChanges({ add: copies, select: roots.flatMap((copy) => (copy.id ? [copy.id] : [])) })
    toast.info(t('designer.page.duplicated', { count: roots.length }))
  }, [copyName, store, t])

  const copy = useCallback(() => {
    const { screen, widgets, selectedIds } = store.getState()
    const selected = collectWithDescendants(widgets, selectedIds)
    if (selected.length === 0) return false
    clipboard.widgets = selected.map((widget) => structuredClone(widget))
    clipboard.pasteCount = 0
    clipboard.sourceScreenId = screen?.id
    toast.info(t('designer.page.copied', { count: selectedIds.length }))
    return true
  }, [store, t])

  /** Each paste of the same copy lands one more grid step away (in place on another screen). */
  const paste = useCallback(() => {
    const { screen, widgets, gridSize, actions } = store.getState()
    if (!screen || clipboard.widgets.length === 0) return
    const sameScreen = clipboard.sourceScreenId === screen.id
    if (sameScreen) clipboard.pasteCount += 1
    const offset = sameScreen ? gridSize * clipboard.pasteCount : 0
    const pasted = pasteWidgetInputs(clipboard.widgets, widgets, offset, screen.id, { copyName })
    const roots = pasted.filter((item) => !item.parentWidgetId)
    actions.applyChanges({ add: pasted, select: roots.flatMap((item) => (item.id ? [item.id] : [])) })
    toast.info(t('designer.page.pasted', { count: roots.length }))
  }, [copyName, store, t])

  const deleteSelection = useCallback(() => {
    const { selectedIds, selectedCell, widgets, actions } = store.getState()
    // Delete inside a table cell must not remove the whole table; Escape first goes back to the table.
    if (selectedCell) return
    const removable = selectedIds.filter((id) => !widgets.find((widget) => widget.id === id)?.locked)
    if (removable.length > 0) actions.removeWidgets(removable)
  }, [store])

  const cut = useCallback(() => {
    if (copy()) deleteSelection()
  }, [copy, deleteSelection])

  const selectAll = useCallback(() => {
    const { widgets, actions } = store.getState()
    if (widgets.length > 0) actions.select(widgets.map((widget) => widget.id))
  }, [store])

  /** Escape: a selected table cell goes back to its table, otherwise the selection is cleared. */
  const clearSelection = useCallback(() => {
    const { selectedCell, actions } = store.getState()
    if (selectedCell) actions.clearTableCell()
    else actions.clearSelection()
  }, [store])

  /** Moves the selected, unlocked widgets (with their children) as one undo step per key-repeat burst. */
  const nudge = useCallback(
    (dx: number, dy: number) => {
      const { widgets, selectedIds, actions } = store.getState()
      const moves = new Map<string, { x: number; y: number }>()
      for (const id of selectedIds) {
        const widget = widgets.find((item) => item.id === id)
        if (widget && !widget.locked) moves.set(id, { x: Math.max(0, widget.x + dx), y: Math.max(0, widget.y + dy) })
      }
      const patches = movePatches(widgets, moves)
      if (patches.length) actions.applyChanges({ patches })
    },
    [store],
  )

  const align = useCallback(
    (mode: AlignMode) => {
      const { widgets, selectedIds, screen, actions } = store.getState()
      const patches = alignPatches(widgets, selectedIds, mode, screen)
      if (patches.length) actions.applyChanges({ patches })
    },
    [store],
  )

  const distribute = useCallback(
    (axis: DistributeAxis) => {
      const { widgets, selectedIds, actions } = store.getState()
      const patches = distributePatches(widgets, selectedIds, axis)
      if (patches.length) actions.applyChanges({ patches })
    },
    [store],
  )

  const matchSize = useCallback(
    (mode: MatchSizeMode) => {
      const { widgets, selectedIds, actions } = store.getState()
      const patches = matchSizePatches(widgets, selectedIds, mode)
      if (patches.length) actions.applyChanges({ patches })
    },
    [store],
  )

  const arrange = useCallback(
    (order: LayerOrder) => {
      const { widgets, selectedIds, actions } = store.getState()
      const patches = layerOrderPatches(widgets, selectedIds, order)
      if (patches.length) actions.applyChanges({ patches })
    },
    [store],
  )

  const group = useCallback(() => {
    const { widgets, selectedIds, screen, actions } = store.getState()
    if (!screen) return
    const changes = groupChanges(widgets, selectedIds, screen.id, t('designer.tools.groupName'))
    if (changes) actions.applyChanges(changes)
  }, [store, t])

  const ungroup = useCallback(() => {
    const { widgets, selectedIds, actions } = store.getState()
    const changes = ungroupChanges(widgets, selectedIds)
    if (changes) actions.applyChanges(changes)
  }, [store])

  const toggleLock = useCallback(() => {
    const { widgets, selectedIds, actions } = store.getState()
    const patches = togglePatches(widgets, selectedIds, 'locked')
    if (patches.length) actions.applyChanges({ patches })
  }, [store])

  const toggleVisible = useCallback(() => {
    const { widgets, selectedIds, actions } = store.getState()
    const patches = togglePatches(widgets, selectedIds, 'visible')
    if (patches.length) actions.applyChanges({ patches })
  }, [store])

  const undo = useCallback(() => store.getState().actions.undo(), [store])
  const redo = useCallback(() => store.getState().actions.redo(), [store])

  const adjustFontSize = useCallback(
    (delta: number) => {
      const { selectedIds, widgets, actions } = store.getState()
      for (const id of selectedIds) {
        const widget = widgets.find((w) => w.id === id)
        if (!widget) continue
        const currentSize =
          typeof widget.config.fontSize === 'number' && Number.isFinite(widget.config.fontSize)
            ? widget.config.fontSize
            : 16
        const nextSize = Math.min(400, Math.max(6, Math.round(currentSize + delta)))
        actions.updateWidgetConfig(id, { fontSize: nextSize })
      }
    },
    [store],
  )

  return useMemo(
    () => ({
      zoomIn,
      zoomOut,
      zoomReset,
      adjustFontSize,
      duplicate,
      copy,
      cut,
      paste,
      deleteSelection,
      selectAll,
      clearSelection,
      nudge,
      align,
      distribute,
      matchSize,
      arrange,
      group,
      ungroup,
      toggleLock,
      toggleVisible,
      undo,
      redo,
    }),
    [
      adjustFontSize,
      align,
      arrange,
      clearSelection,
      copy,
      cut,
      deleteSelection,
      distribute,
      duplicate,
      group,
      matchSize,
      nudge,
      paste,
      redo,
      selectAll,
      toggleLock,
      toggleVisible,
      undo,
      ungroup,
      zoomIn,
      zoomOut,
      zoomReset,
    ],
  )
}

export type DesignerCommands = ReturnType<typeof useDesignerCommands>
