import type { PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { RESIZE_HANDLES } from '../constants/resize-handles.constants'
import type { ResizeHandle } from './CanvasWidget'

interface CanvasSelectionBoundsProps {
  bounds: { x: number; y: number; width: number; height: number }
  zoom: number
  onResizeStart: (event: ReactPointerEvent, handle: ResizeHandle) => void
}

/** Frame with resize handles around a multi-selection (its geometry is written directly while resizing). */
export function CanvasSelectionBounds({ bounds, zoom, onResizeStart }: CanvasSelectionBoundsProps) {
  const { t } = useTranslation()
  return (
    <div
      data-selection-bounds="true"
      className="pointer-events-none absolute z-30 border border-primary outline outline-1 outline-primary/50"
      style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }}
    >
      {RESIZE_HANDLES.map((handle) => (
        <Button
          variant="ghost"
          key={handle.direction}
          type="button"
          aria-label={t(handle.labelKey)}
          onPointerDown={(event) => onResizeStart(event, handle.direction)}
          className={`pointer-events-auto absolute z-10 min-h-0 touch-none rounded-sm border border-background bg-primary p-0 hover:bg-primary ${handle.className}`}
          style={{
            cursor: handle.cursor,
            width: 10 / zoom,
            height: 10 / zoom,
            borderWidth: 1 / zoom,
            borderRadius: 2 / zoom,
          }}
        />
      ))}
    </div>
  )
}
