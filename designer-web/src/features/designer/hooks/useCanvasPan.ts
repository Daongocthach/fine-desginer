import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { useStableCallback } from '@/hooks/useStableCallback'
import type { DesignerActions } from '../stores/designer.store'

interface PanState {
  pointerId: number
  startX: number
  startY: number
  scrollLeft: number
  scrollTop: number
  hasMoved: boolean
  clearSelectionOnClick: boolean
}

/** Drag to scroll the canvas (hand tool or Space held). */
export function useCanvasPan(
  scrollportRef: RefObject<HTMLDivElement | null>,
  pinchRef: RefObject<unknown>,
  actions: DesignerActions,
) {
  const panRef = useRef<PanState | null>(null)
  const [isPanning, setIsPanning] = useState(false)

  function beginPan(event: ReactPointerEvent<HTMLDivElement>, clearSelectionOnClick = true) {
    if (!event.isPrimary || pinchRef.current) return
    if (event.button !== 0) return
    const scrollport = scrollportRef.current
    if (!scrollport) return
    event.preventDefault()
    scrollport.setPointerCapture(event.pointerId)
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: scrollport.scrollLeft,
      scrollTop: scrollport.scrollTop,
      hasMoved: false,
      clearSelectionOnClick,
    }
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    if (pinchRef.current) return
    const pan = panRef.current
    const scrollport = scrollportRef.current
    if (!pan || !scrollport || pan.pointerId !== event.pointerId) return

    const dx = event.clientX - pan.startX
    const dy = event.clientY - pan.startY
    if (!pan.hasMoved && Math.hypot(dx, dy) < 4) return
    if (!pan.hasMoved) {
      pan.hasMoved = true
      setIsPanning(true)
    }
    scrollport.scrollLeft = pan.scrollLeft - dx
    scrollport.scrollTop = pan.scrollTop - dy
  }

  function endPan(event: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current
    if (!pan || pan.pointerId !== event.pointerId) {
      if (scrollportRef.current?.hasPointerCapture(event.pointerId)) {
        scrollportRef.current.releasePointerCapture(event.pointerId)
      }
      return
    }
    if (!pan.hasMoved && pan.clearSelectionOnClick) actions.clearSelection()
    panRef.current = null
    setIsPanning(false)
    if (scrollportRef.current?.hasPointerCapture(event.pointerId)) {
      scrollportRef.current.releasePointerCapture(event.pointerId)
    }
  }

  /** Drops a running pan (a second finger took over). */
  const cancelPan = useStableCallback(() => {
    const pan = panRef.current
    if (!pan) return
    const scrollport = scrollportRef.current
    if (scrollport?.hasPointerCapture(pan.pointerId)) scrollport.releasePointerCapture(pan.pointerId)
    panRef.current = null
    setIsPanning(false)
  })

  return { isPanning, panRef, beginPan, movePan, endPan, cancelPan }
}
