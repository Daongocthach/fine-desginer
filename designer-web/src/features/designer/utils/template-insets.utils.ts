import type { DesignerWidget } from '@/features/widgets/types'
import { readAutoLayout } from './auto-layout.utils'

/** Existing templates predate the persisted key; recognize their root names too. */
function templateKey(widget: DesignerWidget): unknown {
  if (widget.parentWidgetId) return undefined
  if (widget.config.layoutTemplateKey) return widget.config.layoutTemplateKey
  if (widget.type === 'PANEL' && widget.name === 'App header') return 'appHeader'
  if (widget.type === 'GROUP' && (widget.name === 'leftSidebar' || widget.name === 'rightSidebar')) return widget.name
  return undefined
}

/** Reserve the visible header's actual bottom edge, using ordinary auto-layout padding. */
export function applyTemplateInsets(widgets: DesignerWidget[], screenHeight?: number): DesignerWidget[] {
  const headers = widgets.filter((widget) => templateKey(widget) === 'appHeader' && widget.visible !== false)
  let changed = false
  const next = widgets.map((widget) => {
    const key = templateKey(widget)
    if (key !== 'leftSidebar' && key !== 'rightSidebar') return widget
    const layout = readAutoLayout(widget.config)
    if (!layout) return widget
    const height = screenHeight ?? widget.height
    const top = Math.min(height, Math.max(0, ...headers.map((header) => header.y + header.height)))
    const padding =
      typeof layout.padding === 'number'
        ? { top: layout.padding, right: layout.padding, bottom: layout.padding, left: layout.padding }
        : (layout.padding ?? {})
    if ((padding.top ?? 0) === top) return widget
    changed = true
    return { ...widget, config: { ...widget.config, autoLayout: { ...layout, padding: { ...padding, top } } } }
  })
  return changed ? next : widgets
}
