import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { DESIGNER_WIDGET_MIME, type DesignerPaletteItem } from '../constants/palette.constants'

interface PalettePointerInteraction {
  pointerId: number
  item: DesignerPaletteItem
  startClientX: number
  startClientY: number
  dragging: boolean
}

function getDragPayload(item: DesignerPaletteItem) {
  return JSON.stringify({
    type: item.type,
    label: item.label,
    defaultSize: item.defaultSize,
    defaultConfig: item.defaultConfig,
    defaultVisible: item.defaultVisible,
    symbolId: item.symbolId,
  })
}

export interface UsePaletteDragOptions {
  disabled?: boolean
  /** Click (or a drag that never left the tile) inserts the widget. */
  onWidgetClick?: (item: DesignerPaletteItem) => void
  /** Called after the standard drag payload has been written to dataTransfer. */
  onWidgetDragStart?: (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => void
  /** Receives a completed touch or pen drag so the canvas can insert the widget. */
  onWidgetPointerDrop?: (item: DesignerPaletteItem, point: { clientX: number; clientY: number }) => void
}

/**
 * Drag and click handling for palette tiles: HTML5 drag for mouse, a pointer-driven drag with a
 * floating ghost for touch and pen, and click de-duplication between the two paths.
 */
export function usePaletteDrag({
  disabled = false,
  onWidgetClick,
  onWidgetDragStart,
  onWidgetPointerDrop,
}: UsePaletteDragOptions) {
  const pointerInteractionRef = useRef<PalettePointerInteraction | null>(null)
  const suppressNextClickRef = useRef(false)
  const dragSessionRef = useRef<{
    item: DesignerPaletteItem
    startX: number
    startY: number
    startTime: number
    movedFar: boolean
  } | null>(null)
  const lastClickTimestampRef = useRef(0)
  // Touch drags have no native drag image; this ghost follows the finger. It is
  // moved with a transform from a frame callback, so dragging costs no renders.
  const [dragGhostItem, setDragGhostItem] = useState<DesignerPaletteItem | null>(null)
  const dragGhostRef = useRef<HTMLDivElement>(null)
  const dragGhostPointRef = useRef({ x: 0, y: 0 })
  const dragGhostFrameRef = useRef<number | null>(null)

  const placeDragGhost = useCallback(() => {
    dragGhostFrameRef.current = null
    const ghost = dragGhostRef.current
    if (!ghost) return
    const { x, y } = dragGhostPointRef.current
    // Centered above the touch point, so the finger does not hide it.
    ghost.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, calc(-100% - 12px))`
  }, [])

  useLayoutEffect(() => {
    if (dragGhostItem) placeDragGhost()
  }, [dragGhostItem, placeDragGhost])

  const triggerWidgetClick = useCallback(
    (item: DesignerPaletteItem, timeStamp?: number) => {
      const now = timeStamp ?? Date.now()
      if (now - lastClickTimestampRef.current < 250) return
      lastClickTimestampRef.current = now
      onWidgetClick?.(item)
    },
    [onWidgetClick],
  )

  const handleDragStart = useCallback(
    (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => {
      dragSessionRef.current = {
        item,
        startX: event.clientX,
        startY: event.clientY,
        startTime: event.timeStamp,
        movedFar: false,
      }
      event.dataTransfer.setData(DESIGNER_WIDGET_MIME, getDragPayload(item))
      // Keep application/json for compatibility with the canvas drop handler.
      event.dataTransfer.setData('application/json', getDragPayload(item))
      event.dataTransfer.effectAllowed = 'copy'
      onWidgetDragStart?.(event, item)
    },
    [onWidgetDragStart],
  )

  const handleDrag = useCallback((event: DragEvent<HTMLButtonElement>) => {
    const session = dragSessionRef.current
    if (session && (event.clientX !== 0 || event.clientY !== 0)) {
      if (Math.hypot(event.clientX - session.startX, event.clientY - session.startY) >= 8) {
        session.movedFar = true
      }
    }
  }, [])

  const handleDragEnd = useCallback(
    (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => {
      const session = dragSessionRef.current
      dragSessionRef.current = null
      if (!session) return

      if (event.clientX !== 0 || event.clientY !== 0) {
        if (Math.hypot(event.clientX - session.startX, event.clientY - session.startY) >= 8) {
          session.movedFar = true
        }
      }

      if (event.dataTransfer?.dropEffect === 'copy' || event.dataTransfer?.dropEffect === 'move') {
        session.movedFar = true
      }

      // If the mouse did not move far during the drag gesture and was not dropped on a valid drop target,
      // this was a click intent where the browser initiated an HTML5 drag and suppressed the native click event.
      const isClickIntent =
        !session.movedFar && (event.dataTransfer?.dropEffect === 'none' || !event.dataTransfer?.dropEffect)
      if (isClickIntent) {
        triggerWidgetClick(item, event.timeStamp)
      }
    },
    [triggerWidgetClick],
  )

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>, item: DesignerPaletteItem) => {
    if (
      disabled ||
      !event.isPrimary ||
      event.button !== 0 ||
      pointerInteractionRef.current ||
      (event.pointerType !== 'touch' && event.pointerType !== 'pen')
    )
      return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointerInteractionRef.current = {
      pointerId: event.pointerId,
      item,
      startClientX: event.clientX,
      startClientY: event.clientY,
      dragging: false,
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const interaction = pointerInteractionRef.current
    if (!interaction || interaction.pointerId !== event.pointerId) return
    if (
      !interaction.dragging &&
      Math.hypot(event.clientX - interaction.startClientX, event.clientY - interaction.startClientY) >= 8
    ) {
      interaction.dragging = true
      setDragGhostItem(interaction.item)
    }
    if (!interaction.dragging) return
    event.preventDefault()
    dragGhostPointRef.current = { x: event.clientX, y: event.clientY }
    if (dragGhostFrameRef.current === null) dragGhostFrameRef.current = window.requestAnimationFrame(placeDragGhost)
  }

  const finishPointerInteraction = (event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => {
    const interaction = pointerInteractionRef.current
    if (!interaction || interaction.pointerId !== event.pointerId) return
    pointerInteractionRef.current = null
    if (dragGhostFrameRef.current !== null) {
      window.cancelAnimationFrame(dragGhostFrameRef.current)
      dragGhostFrameRef.current = null
    }
    setDragGhostItem(null)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (!cancelled && !interaction.dragging) {
      triggerWidgetClick(interaction.item)
    }
    if (!cancelled && interaction.dragging) {
      event.preventDefault()
      suppressNextClickRef.current = true
      onWidgetPointerDrop?.(interaction.item, { clientX: event.clientX, clientY: event.clientY })
    }
  }

  const handleWidgetClick = (item: DesignerPaletteItem) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      return
    }
    triggerWidgetClick(item)
  }

  /** Props to spread on a palette tile button. */
  const itemHandlers = (item: DesignerPaletteItem) => ({
    draggable: !disabled,
    onDragStart: (event: DragEvent<HTMLButtonElement>) => handleDragStart(event, item),
    onDrag: handleDrag,
    onDragEnd: (event: DragEvent<HTMLButtonElement>) => handleDragEnd(event, item),
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => handlePointerDown(event, item),
    onPointerMove: handlePointerMove,
    onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => finishPointerInteraction(event),
    onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => finishPointerInteraction(event, true),
    onClick: () => handleWidgetClick(item),
  })

  return { itemHandlers, dragGhostItem, dragGhostRef }
}
