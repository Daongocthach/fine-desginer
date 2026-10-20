import { useCallback, useMemo } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { listProjectTags } from '@/features/tags/services'
import { tagKeys } from '@/features/tags/tags.keys'
import type { DesignerTag } from '@/features/widgets/types'
import { STORAGE_KEYS, storage } from '@/utils/storage'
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
import { snapValue } from '../utils/precision.utils'
import {
  collectCopySet,
  duplicateWidgetInputs,
  pastePlacement,
  pasteWidgetInputs,
} from '../utils/widget-clipboard.utils'
import { toCanvasPoint, type ClientPoint } from '../utils/canvas-pointer.utils'
import {
  createClipboardPayload,
  parseClipboardPayload,
  remapClipboardTags,
  type WidgetClipboardPayload,
} from '../utils/widget-clipboard-payload.utils'

function roundZoom(zoom: number) {
  return Math.round(zoom * 100) / 100
}

/**
 * Copied widgets live in localStorage (shared by every tab and kept across
 * reloads) with the tab's memory as a fallback when storage is blocked, so
 * they can be pasted into another screen, project or tab.
 */
let memoryClipboard: WidgetClipboardPayload | null = null
let pasteCount = 0

function readClipboard(): WidgetClipboardPayload | null {
  return parseClipboardPayload(storage.get(STORAGE_KEYS.designerClipboard)) ?? memoryClipboard
}

export function hasClipboardWidgets(): boolean {
  return readClipboard() !== null
}

/** Tags of a project: the designer already loaded them, otherwise they are fetched once. */
function loadProjectTags(queryClient: QueryClient, projectId: string | undefined): Promise<DesignerTag[]> {
  if (!projectId) return Promise.resolve([])
  return queryClient.ensureQueryData({
    queryKey: tagKeys.project(projectId),
    queryFn: ({ signal }) => listProjectTags(projectId, signal),
  })
}

/**
 * Editing commands shared by keyboard shortcuts, toolbars and menus. They read
 * the store when invoked, so their identities never change and callers do not
 * re-render on document updates.
 */
export function useDesignerCommands() {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const queryClient = useQueryClient()

  const zoomIn = useCallback(() => {
    const { zoom, actions } = store.getState()
    actions.setZoom(Math.min(MAX_ZOOM, roundZoom(zoom + ZOOM_STEP)))
  }, [store])

  const zoomOut = useCallback(() => {
    const { zoom, actions } = store.getState()
    actions.setZoom(Math.max(MIN_ZOOM, roundZoom(zoom - ZOOM_STEP)))
  }, [store])

  const zoomReset = useCallback(() => store.getState().actions.setZoom(1), [store])

  /** Copies of the selection (with children, bindings and actions), added as one undoable step. */
  const duplicate = useCallback(() => {
    const { screen, widgets, selectedIds, gridSize, actions } = store.getState()
    if (!screen) return
    const copies = duplicateWidgetInputs(widgets, selectedIds, gridSize, screen.id)
    if (copies.length === 0) return
    const roots = copies.filter((copy) => !copies.some((other) => other.id === copy.parentWidgetId))
    actions.applyChanges({ add: copies, select: roots.flatMap((copy) => (copy.id ? [copy.id] : [])) })
    toast.info(t('designer.page.duplicated', { count: roots.length }))
  }, [store, t])

  const copy = useCallback(() => {
    const { screen, widgets, selectedIds } = store.getState()
    const selected = collectCopySet(widgets, selectedIds)
    if (selected.length === 0) return false
    const copiedIds = new Set(selected.map((widget) => widget.id))
    const copiedRoots = selected.filter((widget) => !widget.parentWidgetId || !copiedIds.has(widget.parentWidgetId))
    const sourceTags = queryClient.getQueryData<DesignerTag[]>(tagKeys.project(screen?.projectId ?? '')) ?? []
    const payload = createClipboardPayload(selected, sourceTags, {
      screenId: screen?.id,
      projectId: screen?.projectId,
    })
    const text = JSON.stringify(payload)
    memoryClipboard = payload
    pasteCount = 0
    storage.set(STORAGE_KEYS.designerClipboard, text)
    // Also on the system clipboard, so the widgets can be pasted in another browser (best effort).
    void navigator.clipboard?.writeText(text).catch(() => undefined)
    toast.info(t('designer.page.copied', { count: copiedRoots.length }))
    return true
  }, [queryClient, store, t])

  /**
   * Pastes the widgets of `text` (copied text from the system clipboard) or the
   * last copy. The copies are centred on the mouse (`anchor`, e.g. the point of
   * a context menu, else the last pointer position over the canvas) and go into
   * the panel/group under it. Without a point on the canvas, each paste of the
   * same copy lands one more grid step away on its own screen, in place
   * elsewhere. Into another project, tag references are matched to that
   * project's tags by address/name; references without a match are removed.
   */
  const paste = useCallback(
    async (text?: unknown, anchor?: ClientPoint | null) => {
      const target = store.getState().screen
      if (!target) return
      const payload = parseClipboardPayload(typeof text === 'string' ? text : undefined) ?? readClipboard()
      if (!payload) return
      // Read now: the pointer may move while tags are loading.
      const point = toCanvasPoint(store.getState().zoom, anchor)
      let source = payload.widgets
      let unmatched = 0
      if (payload.sourceProjectId && payload.sourceProjectId !== target.projectId) {
        try {
          const targetTags = await loadProjectTags(queryClient, target.projectId)
          ;({ widgets: source, unmatched } = remapClipboardTags(payload.widgets, payload.tags, targetTags))
        } catch {
          toast.error(t('designer.page.pasteTagsFailed'))
          return
        }
      }
      // The user may have switched screens while the tags were loading.
      const { screen, widgets, gridSize, snapToGrid, actions } = store.getState()
      if (!screen || screen.id !== target.id) return
      const sameScreen = payload.sourceScreenId === screen.id
      const placement = point
        ? pastePlacement(source, widgets, point, screen, (value) => snapValue(value, snapToGrid, gridSize))
        : undefined
      if (sameScreen && !placement) pasteCount += 1
      const offset = sameScreen && !placement ? gridSize * pasteCount : 0
      // Without a point, on its own screen a copy goes back into the card/group it was copied from.
      const pasted = pasteWidgetInputs(source, widgets, offset, screen.id, {
        keepExternalParents: sameScreen,
        placement,
      })
      const pastedIds = new Set(pasted.map((item) => item.id))
      const roots = pasted.filter((item) => !item.parentWidgetId || !pastedIds.has(item.parentWidgetId))
      actions.applyChanges({ add: pasted, select: roots.flatMap((item) => (item.id ? [item.id] : [])) })
      toast.info(t('designer.page.pasted', { count: roots.length }))
      if (unmatched > 0) toast.warning(t('designer.page.pasteTagsUnmatched', { count: unmatched }))
    },
    [queryClient, store, t],
  )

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
