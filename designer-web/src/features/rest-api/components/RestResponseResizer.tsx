import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { cn } from '@/utils/cn'

export interface RestResponseResizerProps {
  /** Current response panel height as a percentage of the split container. */
  percent: number
  minPercent: number
  maxPercent: number
  defaultPercent: number
  containerRef: RefObject<HTMLDivElement | null>
  label: string
  onResize: (percent: number) => void
}

const KEYBOARD_STEP_PERCENT = 5

function clampPercent(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value * 10) / 10))
}

/**
 * Horizontal splitter between the request tabs and the response panel.
 * Drag vertically to resize, double-click to reset, or use ArrowUp/ArrowDown/Home/End.
 */
export function RestResponseResizer({
  percent,
  minPercent,
  maxPercent,
  defaultPercent,
  containerRef,
  label,
  onResize,
}: RestResponseResizerProps) {
  const dragRef = useRef<{
    pointerId: number
    startY: number
    startPercent: number
    containerHeight: number
  } | null>(null)

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const containerHeight = containerRef.current?.getBoundingClientRect().height ?? 0
    if (containerHeight <= 0) return
    event.preventDefault()
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startPercent: percent,
      containerHeight,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const deltaY = drag.startY - event.clientY
    const next = drag.startPercent + (deltaY / drag.containerHeight) * 100
    onResize(clampPercent(next, minPercent, maxPercent))
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    if (
      typeof event.currentTarget.hasPointerCapture === 'function' &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowUp') onResize(clampPercent(percent + KEYBOARD_STEP_PERCENT, minPercent, maxPercent))
    else if (event.key === 'ArrowDown') onResize(clampPercent(percent - KEYBOARD_STEP_PERCENT, minPercent, maxPercent))
    else if (event.key === 'Home') onResize(minPercent)
    else if (event.key === 'End') onResize(maxPercent)
    else return
    event.preventDefault()
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={label}
      aria-valuemin={minPercent}
      aria-valuemax={maxPercent}
      aria-valuenow={Math.round(percent)}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => onResize(defaultPercent)}
      onKeyDown={onKeyDown}
      className={cn(
        "group relative z-20 flex h-1.5 shrink-0 cursor-row-resize touch-none items-center justify-center border-t border-border bg-muted/40 outline-none transition-colors hover:bg-primary/20 active:bg-primary/30 focus-visible:bg-primary/30 before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']",
      )}
    >
      <span
        aria-hidden="true"
        className="h-0.5 w-8 rounded-full bg-muted-foreground/40 transition-colors group-hover:bg-primary group-active:bg-primary"
      />
    </div>
  )
}
