import type { DesignerWidget } from '@/features/widgets/types'
import { isPopupWidget } from '@/features/widgets/utils/widget-model.utils'
import type { DesignerScreen } from '../types'

/** Smallest popup edge in screen pixels. */
export const MIN_POPUP_SIZE = 20

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Where a popup may be placed: the on-screen part of its parent, or the whole screen. */
function popupArea(parent: DesignerWidget | undefined, screen: DesignerScreen): Box {
  if (!parent) return { x: 0, y: 0, width: screen.width, height: screen.height }
  const x = Math.max(0, parent.x)
  const y = Math.max(0, parent.y)
  return {
    x,
    y,
    width: Math.max(0, Math.min(screen.width, parent.x + parent.width) - x),
    height: Math.max(0, Math.min(screen.height, parent.y + parent.height) - y),
  }
}

function fitInside(box: Box, area: Box): Box {
  const width = Math.min(Math.max(MIN_POPUP_SIZE, box.width), area.width)
  const height = Math.min(Math.max(MIN_POPUP_SIZE, box.height), area.height)
  return {
    x: Math.max(area.x, Math.min(box.x, area.x + area.width - width)),
    y: Math.max(area.y, Math.min(box.y, area.y + area.height - height)),
    width,
    height,
  }
}

/**
 * Keeps a popup inside its area and unrotated. Other widgets, and popups that
 * already fit, are returned unchanged so memoized renderers can skip them.
 */
export function constrainPopupWidget(
  widget: DesignerWidget,
  widgets: readonly DesignerWidget[],
  screen: DesignerScreen | null,
): DesignerWidget {
  if (!isPopupWidget(widget) || !screen) return widget
  const parent = widget.parentWidgetId ? widgets.find((item) => item.id === widget.parentWidgetId) : undefined
  const { x, y, width, height } = fitInside(widget, popupArea(parent, screen))
  if (widget.x === x && widget.y === y && widget.width === width && widget.height === height && widget.rotation === 0)
    return widget
  return { ...widget, x, y, width, height, rotation: 0 }
}
