import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import type { DesignerWidget } from '@/features/widgets/types'
import { useStableCallback } from '@/hooks/useStableCallback'
import type { DesignerActions } from '../stores/designer.store'
import { MARQUEE_TAP_SIZE, marqueeHitIds } from '../utils/canvas-drop.utils'
import type { LastTap } from './useWidgetGesture'

export interface MarqueeState {
  pointerId: number
  targetWidgetId?: string | null
  startX: number
  startY: number
  x: number
  y: number
  width: number
  height: number
  initialSelection: string[]
  additive: boolean
  /** Canvas position when the marquee started; the canvas cannot move while it is active. */
  canvasLeft: number
  canvasTop: number
}

interface UseCanvasMarqueeOptions {
  widgets: DesignerWidget[]
  selectedIds: string[]
  zoom: number
  screen: { width: number; height: number } | null | undefined
  actions: DesignerActions
  canvasRef: RefObject<HTMLDivElement | null>
  pinchRef: RefObject<unknown>
  lastWidgetTapRef: RefObject<LastTap | null>
  onWidgetSelect?: (widgetId: string) => void
}

/** Selection box drawn by dragging on the canvas; a tap selects the pressed widget or clears the selection. */
export function useCanvasMarquee({
  widgets,
  selectedIds,
  zoom,
  screen,
  actions,
  canvasRef,
  pinchRef,
  lastWidgetTapRef,
  onWidgetSelect,
}: UseCanvasMarqueeOptions) {
  const marqueeRef = useRef<MarqueeState | null>(null)
  const marqueeFrameRef = useRef<number | null>(null)
  const [marquee, setMarquee] = useState<MarqueeState | null>(null)

  function marqueePoint(origin: Pick<MarqueeState, 'canvasLeft' | 'canvasTop'>, clientX: number, clientY: number) {
    return {
      x: Math.max(0, Math.min(screen?.width ?? 0, (clientX - origin.canvasLeft) / zoom)),
      y: Math.max(0, Math.min(screen?.height ?? 0, (clientY - origin.canvasTop) / zoom)),
    }
  }

  const computeHitIds = useCallback((current: MarqueeState) => marqueeHitIds(widgets, current), [widgets])

  function selectHits(current: MarqueeState) {
    const hitIds = computeHitIds(current)
    if (current.additive) {
      const next = new Set(current.initialSelection)
      hitIds.forEach((id) => next.add(id))
      actions.select([...next])
    } else {
      actions.select(hitIds)
    }
  }

  function beginMarquee(event: ReactPointerEvent<HTMLElement>, targetWidgetId?: string | null) {
    if (!event.isPrimary || event.button !== 0 || !screen || pinchRef.current) return
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    const origin = { canvasLeft: rect.left, canvasTop: rect.top }
    const point = marqueePoint(origin, event.clientX, event.clientY)
    event.preventDefault()
    marqueeRef.current = {
      pointerId: event.pointerId,
      targetWidgetId: targetWidgetId ?? null,
      startX: point.x,
      startY: point.y,
      x: point.x,
      y: point.y,
      width: 0,
      height: 0,
      initialSelection: selectedIds,
      additive: event.shiftKey,
      ...origin,
    }
  }

  function moveMarquee(event: PointerEvent) {
    const current = marqueeRef.current
    if (!current || current.pointerId !== event.pointerId) return
    const point = marqueePoint(current, event.clientX, event.clientY)
    marqueeRef.current = {
      ...current,
      x: Math.min(current.startX, point.x),
      y: Math.min(current.startY, point.y),
      width: Math.abs(point.x - current.startX),
      height: Math.abs(point.y - current.startY),
    }
    // At most one render per frame, however often the pointer reports.
    if (marqueeFrameRef.current !== null) return
    marqueeFrameRef.current = window.requestAnimationFrame(() => {
      marqueeFrameRef.current = null
      const latest = marqueeRef.current
      if (!latest || (latest.width < MARQUEE_TAP_SIZE && latest.height < MARQUEE_TAP_SIZE)) return
      setMarquee(latest)
      selectHits(latest)
    })
  }

  function cancelFrame() {
    if (marqueeFrameRef.current !== null) {
      window.cancelAnimationFrame(marqueeFrameRef.current)
      marqueeFrameRef.current = null
    }
  }

  function endMarquee(event: PointerEvent) {
    const current = marqueeRef.current
    if (!current || current.pointerId !== event.pointerId) return
    cancelFrame()
    if (current.width < MARQUEE_TAP_SIZE && current.height < MARQUEE_TAP_SIZE) {
      if (current.targetWidgetId) {
        // A click (no drag) on a widget selects it; Shift+click toggles it in the selection.
        const targetId = current.targetWidgetId
        lastWidgetTapRef.current = { widgetId: targetId, time: Date.now() }
        actions.clearTableCell()
        if (current.additive) {
          const next = new Set(current.initialSelection)
          if (next.has(targetId)) next.delete(targetId)
          else next.add(targetId)
          actions.select([...next])
        } else {
          actions.select([targetId])
        }
        onWidgetSelect?.(targetId)
      } else if (!current.additive) {
        actions.clearSelection()
        actions.clearTableCell()
      }
    } else {
      lastWidgetTapRef.current = null
      selectHits(current)
    }
    marqueeRef.current = null
    setMarquee(null)
  }

  /** Drops a running marquee and restores the selection it started from (a second finger took over). */
  const cancelMarquee = useStableCallback(() => {
    const current = marqueeRef.current
    if (!current) return
    cancelFrame()
    marqueeRef.current = null
    setMarquee(null)
    actions.select(current.initialSelection)
  })

  const onMarqueeMove = useStableCallback(moveMarquee)
  const onMarqueeEnd = useStableCallback(endMarquee)
  useEffect(() => {
    const handleWindowPointerMove = (event: PointerEvent) => {
      if (marqueeRef.current) onMarqueeMove(event)
    }
    const handleWindowPointerUp = (event: PointerEvent) => {
      if (marqueeRef.current) onMarqueeEnd(event)
    }
    window.addEventListener('pointermove', handleWindowPointerMove)
    window.addEventListener('pointerup', handleWindowPointerUp)
    window.addEventListener('pointercancel', handleWindowPointerUp)
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove)
      window.removeEventListener('pointerup', handleWindowPointerUp)
      window.removeEventListener('pointercancel', handleWindowPointerUp)
    }
  }, [onMarqueeMove, onMarqueeEnd])

  return { marquee, beginMarquee, cancelMarquee }
}
