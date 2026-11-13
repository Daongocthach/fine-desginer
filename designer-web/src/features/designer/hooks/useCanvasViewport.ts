import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import type { DesignerWidget } from '@/features/widgets/types'
import { MAX_ZOOM, MIN_ZOOM } from '../constants'
import type { DesignerActions } from '../stores/designer.store'
import {
  centerInScrollport,
  clearStageTransform,
  scrollToAnchor,
  type ZoomAnchor,
} from '../utils/canvas-viewport.utils'

interface UseCanvasViewportOptions {
  screen: { id: string; width: number; height: number } | null | undefined
  zoom: number
  widgets: readonly DesignerWidget[]
  actions: DesignerActions
  zoomTarget?: { id: number; widgetIds: readonly string[] } | null
  scrollportRef: RefObject<HTMLDivElement | null>
  canvasRef: RefObject<HTMLDivElement | null>
  stageRef: RefObject<HTMLDivElement | null>
}

/**
 * Zoom and scroll of the canvas: wheel zoom around the pointer, fit to window,
 * zoom to a widget, and keeping a zoom anchor in place when the zoom changes.
 */
export function useCanvasViewport({
  screen,
  zoom,
  widgets,
  actions,
  zoomTarget,
  scrollportRef,
  canvasRef,
  stageRef,
}: UseCanvasViewportOptions) {
  const screenId = screen?.id
  const zoomRef = useRef(zoom)
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null)
  /** Set when a pinch commits a new zoom; the zoom layout effect then drops the stage transform. */
  const pinchCommitRef = useRef(false)
  const shouldCenterRef = useRef(false)

  useLayoutEffect(() => {
    const scrollport = scrollportRef.current
    const canvas = canvasRef.current
    if (!screenId || !scrollport || !canvas) return

    const frame = window.requestAnimationFrame(() => centerInScrollport(scrollport, canvas))
    return () => window.cancelAnimationFrame(frame)
  }, [canvasRef, screenId, scrollportRef])

  useLayoutEffect(() => {
    // Synced before paint, so gesture handlers never read a stale zoom.
    zoomRef.current = zoom
    if (pinchCommitRef.current) {
      // The new zoom is laid out now; drop the transient pinch transform in the same frame.
      pinchCommitRef.current = false
      clearStageTransform(stageRef.current)
    }
    const anchor = zoomAnchorRef.current
    const scrollport = scrollportRef.current
    const canvas = canvasRef.current
    if (!anchor || !scrollport || !canvas) return

    scrollToAnchor(scrollport, canvas, anchor, zoom)
    zoomAnchorRef.current = null
  }, [canvasRef, scrollportRef, stageRef, zoom])

  // Opening, closing or resizing a side panel resizes the scrollport, and the stage is centred in
  // content as wide as the scrollport: scroll back by what the canvas moved, so it stays where it was.
  useEffect(() => {
    const scrollport = scrollportRef.current
    const canvas = canvasRef.current
    if (!screenId || !scrollport || !canvas || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const rect = canvas.getBoundingClientRect()
      return { left: rect.left, top: rect.top, scrollLeft: scrollport.scrollLeft, scrollTop: scrollport.scrollTop }
    }
    let last = measure()
    const remember = () => {
      last = measure()
    }
    const observer = new ResizeObserver(() => {
      const now = measure()
      // A scroll made since `last` (its event may still be pending) already moved the canvas by as much.
      scrollport.scrollLeft += now.left - (last.left - (now.scrollLeft - last.scrollLeft))
      scrollport.scrollTop += now.top - (last.top - (now.scrollTop - last.scrollTop))
      remember()
    })
    observer.observe(scrollport)
    scrollport.addEventListener('scroll', remember, { passive: true })
    // Zoom and screen changes move the canvas too; settle after their own centering frames.
    const frame = window.requestAnimationFrame(() => window.requestAnimationFrame(remember))
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
      scrollport.removeEventListener('scroll', remember)
    }
  }, [canvasRef, screenId, scrollportRef, zoom])

  const centerCanvas = useCallback(() => {
    const scrollport = scrollportRef.current
    const canvas = canvasRef.current
    if (scrollport && canvas) centerInScrollport(scrollport, canvas)
  }, [canvasRef, scrollportRef])

  const fitToWindow = useCallback(
    (maxZoom: number) => {
      const scrollport = scrollportRef.current
      if (!scrollport || !screen?.width || !screen?.height) return

      const PADDING = 48
      const availableWidth = Math.max(100, scrollport.clientWidth - PADDING)
      const availableHeight = Math.max(100, scrollport.clientHeight - PADDING)
      const fitZoom = Math.min(availableWidth / screen.width, availableHeight / screen.height)
      const targetZoom = Math.min(maxZoom, Math.max(MIN_ZOOM, Math.round(fitZoom * 100) / 100))

      zoomAnchorRef.current = null
      shouldCenterRef.current = true
      actions.setZoom(targetZoom)

      if (targetZoom === zoom) {
        centerCanvas()
        window.requestAnimationFrame(() => {
          centerCanvas()
        })
      }
    },
    [actions, centerCanvas, screen, scrollportRef, zoom],
  )

  const handleFitToWindow = useCallback(() => fitToWindow(MAX_ZOOM), [fitToWindow])

  useLayoutEffect(() => {
    if (!shouldCenterRef.current) return
    shouldCenterRef.current = false
    centerCanvas()
    const frame = window.requestAnimationFrame(() => {
      centerCanvas()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [centerCanvas, zoom])

  const zoomToWidget = useCallback(
    (widgetIds: readonly string[]) => {
      const scrollport = scrollportRef.current
      const canvas = canvasRef.current
      if (!scrollport || !canvas) return

      // Bounding box of all the widgets, so that every one of them fits in view.
      const targets = widgets.filter((w) => widgetIds.includes(w.id))
      if (!targets.length) return
      const left = Math.min(...targets.map((w) => w.x))
      const top = Math.min(...targets.map((w) => w.y))
      const target = {
        x: left,
        y: top,
        width: Math.max(...targets.map((w) => w.x + w.width)) - left,
        height: Math.max(...targets.map((w) => w.y + w.height)) - top,
      }

      const PADDING = 120
      const availableWidth = Math.max(100, scrollport.clientWidth - PADDING)
      const availableHeight = Math.max(100, scrollport.clientHeight - PADDING)
      const fitZoom = Math.min(
        availableWidth / Math.max(target.width, 24),
        availableHeight / Math.max(target.height, 24),
      )

      const targetZoom = Math.min(
        Math.max(1, zoom),
        Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(fitZoom * 100) / 100)),
      )

      const viewportRect = scrollport.getBoundingClientRect()
      const anchor: ZoomAnchor = {
        canvasX: target.x + target.width / 2,
        canvasY: target.y + target.height / 2,
        clientX: viewportRect.left + scrollport.clientWidth / 2,
        clientY: viewportRect.top + scrollport.clientHeight / 2,
      }

      if (targetZoom !== zoom) {
        zoomAnchorRef.current = anchor
        actions.setZoom(targetZoom)
      } else {
        scrollToAnchor(scrollport, canvas, anchor, zoom)
      }
      // Settle after the new zoom is laid out and after the centering of a screen that just opened
      // (e.g. a widget opened from "Where used"), which would otherwise move the widget off-centre.
      window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => scrollToAnchor(scrollport, canvas, anchor, targetZoom)),
      )
    },
    [actions, canvasRef, scrollportRef, widgets, zoom],
  )

  const processedZoomTargetRef = useRef<number | null>(null)
  useEffect(() => {
    if (!zoomTarget || processedZoomTargetRef.current === zoomTarget.id) return
    processedZoomTargetRef.current = zoomTarget.id
    zoomToWidget(zoomTarget.widgetIds)
  }, [zoomTarget, zoomToWidget])

  // A screen opens fitted to the viewport (never above 100%) so its edges are not cut off.
  // Runs once per screen; a requested zoom-to-widget takes precedence.
  const initialFitScreenIdRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!screenId || initialFitScreenIdRef.current === screenId) return
    if (!scrollportRef.current?.clientWidth) return
    initialFitScreenIdRef.current = screenId
    if (!zoomTarget) fitToWindow(1)
  }, [fitToWindow, screenId, scrollportRef, zoomTarget])

  const handleViewportWheel = useCallback(
    (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const canvas = canvasRef.current
      if (!canvas) return

      const canvasRect = canvas.getBoundingClientRect()
      zoomAnchorRef.current = {
        clientX: event.clientX,
        clientY: event.clientY,
        canvasX: (event.clientX - canvasRect.left) / zoom,
        canvasY: (event.clientY - canvasRect.top) / zoom,
      }

      const zoomFactor = Math.exp(-event.deltaY * 0.002)
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * zoomFactor))
      if (nextZoom === zoom) {
        zoomAnchorRef.current = null
        return
      }
      actions.setZoom(nextZoom)
    },
    [actions, canvasRef, zoom],
  )

  useEffect(() => {
    const scrollport = scrollportRef.current
    if (!scrollport) return

    scrollport.addEventListener('wheel', handleViewportWheel, { passive: false })
    return () => scrollport.removeEventListener('wheel', handleViewportWheel)
  }, [handleViewportWheel, scrollportRef])

  return { zoomRef, zoomAnchorRef, pinchCommitRef, handleFitToWindow }
}
