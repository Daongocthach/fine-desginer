import { scadaResizeModeOf } from '@/features/widgets/utils/scada-resize.utils'
import type { DesignerWidget } from '@/features/widgets/types'

export type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

export const ALL_RESIZE_HANDLES: readonly ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const CORNER_HANDLES: readonly ResizeHandle[] = ['nw', 'ne', 'se', 'sw']

export interface WidgetResizeRules {
  /** Handles the widget shows; every handle when unrestricted. */
  handles: readonly ResizeHandle[]
  /** Corner drags keep this width / height ratio. */
  aspectRatio?: number
}

const UNRESTRICTED: WidgetResizeRules = { handles: ALL_RESIZE_HANDLES }

/**
 * How a widget may be resized by hand. Only SCADA symbols with an explicit resize mode are
 * restricted; every other widget (and every widget saved before the modes existed) keeps the
 * free resize it always had.
 */
export function widgetResizeRules(
  widget: Pick<DesignerWidget, 'type' | 'config' | 'width' | 'height'>,
): WidgetResizeRules {
  if (widget.type.toUpperCase() !== 'ICON' || widget.config.iconSet !== 'scada') return UNRESTRICTED
  if (scadaResizeModeOf(widget.config) === 'keepRatio' && widget.width > 0 && widget.height > 0) {
    return { handles: CORNER_HANDLES, aspectRatio: widget.width / widget.height }
  }
  return UNRESTRICTED
}
