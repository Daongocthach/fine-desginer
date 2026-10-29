import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { alignWithin } from '../components/inspector/figma-design/figma-design.utils'
import type { AlignMode } from '../components/inspector/figma-design/figma-design.types'
import { selectScreen } from '../stores/designer.selectors'
import { useOptionalDesignerStore } from '../stores/designer.store'
import type { LayoutItemConfig } from '../types/auto-layout.types'
import { readAutoLayout, readLayoutItem } from '../utils/auto-layout.utils'

/**
 * State of the Position section: the bounds the widget aligns in (its parent or
 * the screen), whether it can move, and the anchor / align handlers.
 */
export function usePositionSection(
  widget: DesignerWidget,
  widgets: DesignerWidget[],
  onChange: (patch: WidgetPatch) => void,
  onConfigChange?: (patch: WidgetConfig) => void,
) {
  const screen = useOptionalDesignerStore(selectScreen)
  const parent = widget.parentWidgetId ? widgets.find((item) => item.id === widget.parentWidgetId) : undefined
  const managedByLayout = Boolean(parent && readAutoLayout(parent.config))
  const fixed = widget.locked === true || managedByLayout
  const bounds = parent ?? { x: 0, y: 0, width: screen?.width ?? 1920, height: screen?.height ?? 1080 }
  const flipX = widget.config.flipX === true
  const flipY = widget.config.flipY === true
  const layoutItem = readLayoutItem(widget.config)

  const setAnchor = (key: 'anchorX' | 'anchorY', value: string) => {
    const next: LayoutItemConfig = { ...layoutItem }
    if (value) Object.assign(next, { [key]: value })
    else delete next[key]
    onConfigChange?.({ layoutItem: Object.keys(next).length ? next : undefined })
  }

  const align = (mode: AlignMode) => onChange(alignWithin(widget, bounds, mode))

  return { parent, managedByLayout, fixed, flipX, flipY, layoutItem, setAnchor, align }
}
