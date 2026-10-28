import { useEffect, useRef, type RefObject } from 'react'
import { MAX_ZOOM, MIN_ZOOM } from '../constants'
import type { DesignerActions } from '../stores/designer.store'
import {
  clearStageTransform,
  PINCH_ZOOM_DEAD_ZONE,
  scrollToAnchor,
  type PinchState,
  type ZoomAnchor,
} from '../utils/canvas-viewport.utils'

interface UseCanvasPinchOptions {
  pinchRef: RefObject<PinchState | null>
  scrollportRef: RefObject<HTMLDivElement | null>
  canvasRef: RefObject<HTMLDivElement | null>
  stageRef: RefObject<HTMLDivElement | null>
  zoomRef: RefObject<number>
  zoomAnchorRef: RefObject<ZoomAnchor | null>
  pinchCommitRef: RefObject<boolean>
  actions: DesignerActions
  /** The first finger may already have started a pan, drag or marquee; called when the second one lands. */
  onPinchStart: () => void
}

/**
 * Two-finger pan and pinch-zoom for touch screens. While the fingers move, only
 * a CSS transform on the stage changes, which the compositor handles without a
 * React render, layout or repaint. Zoom and scroll are committed once, when a
 * finger lifts.
 */
export function useCanvasPinch({
  pinchRef,
  scrollportRef,
  canvasRef,
  stageRef,
  zoomRef,
  zoomAnchorRef,
  pinchCommitRef,
  actions,
  onPinchStart,
}: UseCanvasPinchOptions) {
  const onPinchStartRef = useRef(onPinchStart)
  useEffect(() => {
    onPinchStartRef.current = onPinchStart
  }, [onPinchStart])

  useEffect(() => {
    const scrollport = scrollportRef.current
    if (!scrollport) return

    const touchesInside = (list: TouchList) =>
      Array.from(list).filter((touch) => touch.target instanceof Node && scrollport.contains(touch.target))

    const trackedPoints = (pinch: PinchState, list: TouchList) => {
      let first: Touch | undefined
      let second: Touch | undefined
      for (const touch of Array.from(list)) {
        if (touch.identifier === pinch.touchIds[0]) first = touch
        else if (touch.identifier === pinch.touchIds[1]) second = touch
      }
      return first && second ? { x1: first.clientX, y1: first.clientY, x2: second.clientX, y2: second.clientY } : null
    }

    const renderPinch = (pinch: PinchState) => {
      pinch.frame = null
      const points = pinch.latest
      const stage = stageRef.current
      if (!points || !stage) return
      const distance = Math.hypot(points.x2 - points.x1, points.y2 - points.y1)
      if (
        !pinch.zooming &&
        pinch.initialDistance > 0 &&
        Math.abs(distance / pinch.initialDistance - 1) >= PINCH_ZOOM_DEAD_ZONE
      ) {
        // A two-finger pan keeps its zoom until the fingers clearly spread or
        // pinch; zooming then starts from the current spread, without a jump.
        pinch.zooming = true
        pinch.initialDistance = distance
      }
      const zoom =
        pinch.zooming && pinch.initialDistance > 0
          ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, (pinch.initialZoom * distance) / pinch.initialDistance))
          : pinch.initialZoom
      const midX = (points.x1 + points.x2) / 2
      const midY = (points.y1 + points.y2) / 2
      // Keep the anchored canvas point under the fingers, but only as far as the
      // scroll range can place the canvas after the commit, so it cannot jump back.
      const left = Math.min(
        pinch.scrollportLeft + pinch.gutterX,
        Math.max(
          pinch.scrollportLeft + pinch.viewportWidth - pinch.gutterX - pinch.screenWidth * zoom,
          midX - pinch.anchorX * zoom,
        ),
      )
      const top = Math.min(
        pinch.scrollportTop + pinch.gutterY,
        Math.max(
          pinch.scrollportTop + pinch.viewportHeight - pinch.gutterY - pinch.screenHeight * zoom,
          midY - pinch.anchorY * zoom,
        ),
      )
      pinch.zoom = zoom
      pinch.left = left
      pinch.top = top
      stage.style.transformOrigin = '0 0'
      stage.style.willChange = 'transform'
      stage.style.transform = `translate3d(${left - pinch.startLeft}px, ${top - pinch.startTop}px, 0) scale(${zoom / pinch.initialZoom})`
    }

    const finishPinch = () => {
      const pinch = pinchRef.current
      if (!pinch) return
      pinchRef.current = null
      if (pinch.frame !== null) {
        window.cancelAnimationFrame(pinch.frame)
        renderPinch(pinch)
      }
      if (!pinch.latest) return
      const anchor: ZoomAnchor = { clientX: pinch.left, clientY: pinch.top, canvasX: 0, canvasY: 0 }
      if (pinch.zoom === zoomRef.current) {
        // Pan only: the layout did not change, so swap the transform for scrolling now.
        clearStageTransform(stageRef.current)
        const canvas = canvasRef.current
        if (canvas) scrollToAnchor(scrollport, canvas, anchor, pinch.zoom)
        return
      }
      // The zoom layout effect swaps the transform for the new layout and scroll position.
      zoomAnchorRef.current = anchor
      pinchCommitRef.current = true
      actions.setZoom(pinch.zoom)
    }

    const handleTouchStart = (event: TouchEvent) => {
      if (pinchRef.current) return
      const touches = touchesInside(event.touches)
      const canvas = canvasRef.current
      if (touches.length < 2 || !canvas || !stageRef.current) return
      onPinchStartRef.current()
      const [first, second] = touches
      const zoom = zoomRef.current
      const scrollportRect = scrollport.getBoundingClientRect()
      const canvasRect = canvas.getBoundingClientRect()
      const scrollportLeft = scrollportRect.left + scrollport.clientLeft
      const scrollportTop = scrollportRect.top + scrollport.clientTop
      const midX = (first.clientX + second.clientX) / 2
      const midY = (first.clientY + second.clientY) / 2
      pinchRef.current = {
        touchIds: [first.identifier, second.identifier],
        initialDistance: Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY),
        initialZoom: zoom,
        zooming: false,
        anchorX: (midX - canvasRect.left) / zoom,
        anchorY: (midY - canvasRect.top) / zoom,
        startLeft: canvasRect.left,
        startTop: canvasRect.top,
        scrollportLeft,
        scrollportTop,
        viewportWidth: scrollport.clientWidth,
        viewportHeight: scrollport.clientHeight,
        // The canvas sits centered between equal gutters that do not depend on zoom.
        gutterX: canvasRect.left - scrollportLeft + scrollport.scrollLeft,
        gutterY: canvasRect.top - scrollportTop + scrollport.scrollTop,
        screenWidth: canvas.offsetWidth,
        screenHeight: canvas.offsetHeight,
        zoom,
        left: canvasRect.left,
        top: canvasRect.top,
        latest: null,
        frame: null,
      }
    }

    const handleTouchMove = (event: TouchEvent) => {
      const pinch = pinchRef.current
      if (!pinch) return
      event.preventDefault() // No page zoom or scroll while the canvas owns the gesture.
      const points = trackedPoints(pinch, event.touches)
      if (!points) return
      pinch.latest = points
      if (pinch.frame === null) pinch.frame = window.requestAnimationFrame(() => renderPinch(pinch))
    }

    const handleTouchEnd = (event: TouchEvent) => {
      const pinch = pinchRef.current
      if (pinch && !trackedPoints(pinch, event.touches)) finishPinch()
    }

    const handleGesture = (event: Event) => {
      event.preventDefault()
    }

    scrollport.addEventListener('touchstart', handleTouchStart, { passive: true })
    scrollport.addEventListener('touchmove', handleTouchMove, { passive: false })
    scrollport.addEventListener('touchend', handleTouchEnd, { passive: true })
    scrollport.addEventListener('touchcancel', handleTouchEnd, { passive: true })
    scrollport.addEventListener('gesturestart', handleGesture, { passive: false })
    scrollport.addEventListener('gesturechange', handleGesture, { passive: false })
    scrollport.addEventListener('gestureend', handleGesture, { passive: false })

    return () => {
      scrollport.removeEventListener('touchstart', handleTouchStart)
      scrollport.removeEventListener('touchmove', handleTouchMove)
      scrollport.removeEventListener('touchend', handleTouchEnd)
      scrollport.removeEventListener('touchcancel', handleTouchEnd)
      scrollport.removeEventListener('gesturestart', handleGesture)
      scrollport.removeEventListener('gesturechange', handleGesture)
      scrollport.removeEventListener('gestureend', handleGesture)
      const pinch = pinchRef.current
      if (pinch?.frame != null) window.cancelAnimationFrame(pinch.frame)
      pinchRef.current = null
    }
  }, [actions, canvasRef, pinchCommitRef, pinchRef, scrollportRef, stageRef, zoomAnchorRef, zoomRef])
}
