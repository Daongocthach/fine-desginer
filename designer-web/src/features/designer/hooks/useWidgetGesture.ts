import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import type { DesignerWidget } from '@/features/widgets/types'
import type { ResizeHandle } from '../components/CanvasWidget'
import type { DesignerActions } from '../stores/designer.store'
import { withDescendantIds } from '../stores/designer.reducer'
import {
  applyInteractionStyles,
  collectWidgetElements,
  NO_ALIGNMENT_GUIDES,
  NO_DISTANCE_GUIDES,
  POINTER_DRAG_THRESHOLD,
  prepareGesture,
  resizeRulesOf,
  restoreInteractionStyles,
  sameGuides,
  SELECTION_GESTURE_ID,
  TOUCH_DRAG_THRESHOLD,
  type Interaction,
} from '../utils/canvas-gesture.utils'
import {
  computeGestureFrame,
  gestureMoved,
  gestureResized,
  resizePatches,
  widgetsAfterMove,
} from '../utils/canvas-gesture-frame.utils'
import type { AlignmentGuide, DistanceGuide } from '../utils/smart-guides.utils'
import { topLevelSelection } from '../utils/widget-arrange.utils'

export type LastTap = { widgetId: string; time: number }

interface UseWidgetGestureOptions {
  widgets: DesignerWidget[]
  selectedIds: string[]
  zoom: number
  snapToGrid: boolean
  gridSize: number
  screen: { width: number; height: number } | null | undefined
  smartGuides: boolean
  actions: DesignerActions
  canvasRef: RefObject<HTMLDivElement | null>
  /** Set while two fingers pinch; widgets then ignore the pointer. */
  pinchRef: RefObject<unknown>
  selectionBounds: { x: number; y: number; width: number; height: number } | null
  lastWidgetTapRef: RefObject<LastTap | null>
  onWidgetSelect?: (widgetId: string) => void
}

/**
 * Move and resize of widgets. While the pointer moves only the wrapper styles
 * change (see `applyInteractionStyles`); the store is updated once on release.
 */
export function useWidgetGesture({
  widgets,
  selectedIds,
  zoom,
  snapToGrid,
  gridSize,
  screen,
  smartGuides,
  actions,
  canvasRef,
  pinchRef,
  selectionBounds,
  lastWidgetTapRef,
  onWidgetSelect,
}: UseWidgetGestureOptions) {
  const interactionRef = useRef<Interaction | null>(null)
  const [interaction, setInteraction] = useState<Interaction | null>(null)
  const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>(NO_ALIGNMENT_GUIDES)
  const [distanceGuides, setDistanceGuides] = useState<DistanceGuide[]>(NO_DISTANCE_GUIDES)

  const clearInteraction = useCallback((current: Interaction) => {
    if (current.captureTarget.hasPointerCapture(current.pointerId)) {
      current.captureTarget.releasePointerCapture(current.pointerId)
    }
    interactionRef.current = null
    setInteraction(null)
    setAlignmentGuides(NO_ALIGNMENT_GUIDES)
    setDistanceGuides(NO_DISTANCE_GUIDES)
  }, [])

  /** Drops a running gesture without committing it (a second finger took over). */
  const cancelInteraction = useCallback(() => {
    const current = interactionRef.current
    if (!current) return
    restoreInteractionStyles(current)
    clearInteraction(current)
  }, [clearInteraction])

  useEffect(() => {
    let frame: number | null = null
    let pendingEvent: PointerEvent | null = null
    const handleMove = (event: PointerEvent) => {
      // No frame is scheduled for pointers that are not dragging a widget.
      const current = interactionRef.current
      if (!current || current.pointerId !== event.pointerId) return
      pendingEvent = event
      if (frame !== null) return
      frame = window.requestAnimationFrame(() => {
        frame = null
        const nextEvent = pendingEvent
        pendingEvent = null
        if (nextEvent) processMove(nextEvent)
      })
    }
    const processMove = (event: PointerEvent) => {
      const current = interactionRef.current
      if (!current || current.pointerId !== event.pointerId) return
      // Finger jitter during a tap must not nudge (and grid-snap) the widget.
      if (
        !current.started &&
        Math.hypot(event.clientX - current.startClientX, event.clientY - current.startClientY) <
          (event.pointerType === 'touch' ? TOUCH_DRAG_THRESHOLD : POINTER_DRAG_THRESHOLD)
      )
        return
      const dx = (event.clientX - current.startClientX) / zoom
      const dy = (event.clientY - current.startClientY) / zoom
      // The document changed during the gesture (e.g. a remote reload): derive again.
      const prep = current.prep.source === widgets ? current.prep : prepareGesture(current, widgets)
      const result = computeGestureFrame(current, prep, dx, dy, { screen, smartGuides, snapToGrid, gridSize })
      setAlignmentGuides((previous) =>
        sameGuides(previous, result.alignmentGuides) ? previous : result.alignmentGuides,
      )
      setDistanceGuides((previous) => (sameGuides(previous, result.distanceGuides) ? previous : result.distanceGuides))
      interactionRef.current = result.next
      applyInteractionStyles(result.next)
    }
    const cancelPendingFrame = () => {
      if (frame !== null) window.cancelAnimationFrame(frame)
      frame = null
      pendingEvent = null
    }
    const commitMove = (current: Interaction) => {
      // A tap only selects: no history entry, no autosave.
      if (gestureMoved(current)) {
        lastWidgetTapRef.current = null
        actions.replaceWidgets(widgetsAfterMove(widgets, current))
        return
      }
      if (current.id && current.id !== SELECTION_GESTURE_ID) {
        lastWidgetTapRef.current = { widgetId: current.id, time: Date.now() }
      }
      if (current.collapseSelectionOnTap) actions.select([current.id])
      if (current.tapCellKey) actions.selectTableCell(current.id, current.tapCellKey)
      else if (current.tapCellKey === null) actions.clearTableCell()
    }
    const commitResize = (current: Interaction) => {
      if (!gestureResized(current)) return
      lastWidgetTapRef.current = null
      const patches = resizePatches(widgets, current)
      if (current.affected.length > 1) {
        if (patches.length > 0) actions.applyChanges({ patches })
      } else if (patches[0].config) {
        actions.applyChanges({ patches })
      } else if (patches[0].patch) {
        actions.updateWidget(current.id, patches[0].patch)
      }
    }
    const handleUp = (event: PointerEvent) => {
      const pending = interactionRef.current
      if (!pending || pending.pointerId !== event.pointerId) return
      cancelPendingFrame()
      // The release point can be newer than the last processed frame.
      if (pending.started) processMove(event)
      const current = interactionRef.current ?? pending
      // Hand the geometry back to React. The commit below renders the final
      // geometry before the next paint; a rejected commit shows the original.
      restoreInteractionStyles(current)
      if (current.kind === 'move') commitMove(current)
      else commitResize(current)
      clearInteraction(current)
    }
    const handleCancel = (event: PointerEvent) => {
      const current = interactionRef.current
      if (!current || current.pointerId !== event.pointerId) return
      cancelPendingFrame()
      restoreInteractionStyles(current)
      clearInteraction(current)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleCancel)
    return () => {
      cancelPendingFrame()
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleCancel)
    }
  }, [actions, clearInteraction, gridSize, lastWidgetTapRef, screen, smartGuides, snapToGrid, widgets, zoom])

  function start(next: Interaction) {
    interactionRef.current = next
    setInteraction(next)
  }

  function beginInteraction(
    event: ReactPointerEvent,
    widget: DesignerWidget,
    kind: Interaction['kind'],
    resizeHandle?: ResizeHandle,
    tapCellKey?: string | null,
  ) {
    // Only the first finger drives widgets; a second finger belongs to the pinch.
    if (!event.isPrimary || pinchRef.current) return
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const alreadySelected = selectedIds.includes(widget.id)
    if (event.shiftKey && alreadySelected && kind === 'move') {
      // Shift+click on a selected widget removes it from the selection.
      actions.select(selectedIds.filter((id) => id !== widget.id))
      return
    }
    // Pressing a widget of the selection keeps the selection, so the whole selection can be dragged.
    if (!alreadySelected || event.shiftKey) actions.select([widget.id], event.shiftKey)
    onWidgetSelect?.(widget.id)
    if (widget.locked) return
    event.currentTarget.setPointerCapture(event.pointerId)
    // Dragging a widget of a multi-selection moves the whole selection.
    const movingIds =
      kind === 'move' && selectedIds.length > 1 && selectedIds.includes(widget.id) ? selectedIds : [widget.id]
    // Children follow their card/group — for every moved container, not only the pressed one.
    const descendantIds = withDescendantIds(widgets, kind === 'move' ? movingIds : [widget.id])
    const affectedWidgets = kind === 'move' ? widgets.filter((item) => descendantIds.has(item.id)) : [widget]
    const affectedIds = new Set(affectedWidgets.map((item) => item.id))
    if (kind === 'resize' && (widget.config.scaleTemplateChildren === true || widget.config.layoutTemplateKey)) {
      for (const id of descendantIds) affectedIds.add(id)
    }
    const affected = affectedWidgets.map((item) => ({ id: item.id, x: item.x, y: item.y }))
    start({
      id: widget.id,
      pointerId: event.pointerId,
      captureTarget: event.currentTarget,
      kind,
      resizeHandle,
      ...(kind === 'resize' ? resizeRulesOf(widget) : {}),
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: widget.x,
      startY: widget.y,
      startWidth: widget.width,
      startHeight: widget.height,
      x: widget.x,
      y: widget.y,
      width: widget.width,
      height: widget.height,
      affected,
      positions: Object.fromEntries(affectedWidgets.map((item) => [item.id, { x: item.x, y: item.y }])),
      elements: collectWidgetElements(canvasRef.current, affectedIds),
      started: false,
      collapseSelectionOnTap: alreadySelected && !event.shiftKey && selectedIds.length > 1,
      tapCellKey: event.shiftKey ? undefined : tapCellKey,
      prep: prepareGesture({ id: widget.id, kind, affected }, widgets),
    })
  }

  /** Resize handle of a multi-selection: the selected top-level widgets scale together. */
  function beginMultiResize(event: ReactPointerEvent, handle: ResizeHandle) {
    if (!event.isPrimary || pinchRef.current) return
    if (event.button !== 0) return
    if (!selectionBounds) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)

    const topLevel = topLevelSelection(widgets, selectedIds).filter((w) => !w.locked)
    if (topLevel.length === 0) return

    const elements = collectWidgetElements(canvasRef.current, new Set(topLevel.map((item) => item.id)))
    const selectionEl = canvasRef.current?.querySelector<HTMLElement>('[data-selection-bounds="true"]')
    const affected = topLevel.map((item) => ({
      id: item.id,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
    }))
    start({
      id: SELECTION_GESTURE_ID,
      pointerId: event.pointerId,
      captureTarget: event.currentTarget,
      kind: 'resize',
      resizeHandle: handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: selectionBounds.x,
      startY: selectionBounds.y,
      startWidth: selectionBounds.width,
      startHeight: selectionBounds.height,
      x: selectionBounds.x,
      y: selectionBounds.y,
      width: selectionBounds.width,
      height: selectionBounds.height,
      affected,
      positions: Object.fromEntries(
        topLevel.map((item) => [item.id, { x: item.x, y: item.y, width: item.width, height: item.height }]),
      ),
      elements: selectionEl ? new Map([[SELECTION_GESTURE_ID, selectionEl], ...elements]) : elements,
      started: false,
      collapseSelectionOnTap: false,
      prep: prepareGesture({ id: SELECTION_GESTURE_ID, kind: 'resize', affected }, widgets),
    })
  }

  return {
    interaction,
    alignmentGuides,
    distanceGuides,
    beginInteraction,
    beginMultiResize,
    cancelInteraction,
  }
}
