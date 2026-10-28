import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/utils/cn'

interface SidebarResizerProps {
  /** Which sidebar the handle resizes; the right one grows when dragged to the left. */
  side: 'left' | 'right'
  width: number
  min: number
  max: number
  label: string
  onResize: (width: number) => void
}

const KEYBOARD_STEP = 16

/**
 * Vertical splitter between a sidebar and the canvas. Drag it, or focus it and
 * use the arrow keys (Home/End for the limits).
 */
export function SidebarResizer({ side, width, min, max, label, onResize }: SidebarResizerProps) {
  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)
  const clamp = (value: number) => Math.min(max, Math.max(min, Math.round(value)))

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width }
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const delta = event.clientX - drag.startX
    onResize(clamp(drag.startWidth + (side === 'left' ? delta : -delta)))
  }
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft'
    const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight'
    if (event.key === grow) onResize(clamp(width + KEYBOARD_STEP))
    else if (event.key === shrink) onResize(clamp(width - KEYBOARD_STEP))
    else if (event.key === 'Home') onResize(min)
    else if (event.key === 'End') onResize(max)
    else return
    event.preventDefault()
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      title={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className={cn(
        // The visible line stays thin; the ::before strip widens the area that catches the pointer.
        "relative z-30 w-1 shrink-0 cursor-col-resize touch-none bg-border outline-none transition-colors hover:bg-primary/60 active:bg-primary focus-visible:bg-primary before:absolute before:inset-y-0 before:-inset-x-1.5 before:content-['']",
        side === 'left' ? '-ml-px' : '-mr-px',
      )}
    />
  )
}
