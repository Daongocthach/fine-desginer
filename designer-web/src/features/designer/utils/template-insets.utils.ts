import type { DesignerWidget } from '@/features/widgets/types'
import { readAutoLayout, readLayoutItem } from './auto-layout.utils'

/** Existing templates predate the persisted key; recognize their root names too. */
function templateKey(widget: DesignerWidget): unknown {
  if (widget.parentWidgetId) return undefined
  if (widget.config.layoutTemplateKey) return widget.config.layoutTemplateKey
  if (widget.type === 'PANEL' && widget.name === 'App header') return 'appHeader'
  if (widget.name === 'leftSidebar' || widget.name === 'rightSidebar') return widget.name
  if (widget.name === 'Sidebar') return widget.config.layoutTemplateKey ?? 'leftSidebar'
  return undefined
}

/**
 * Reserve the visible header's actual bottom edge, updating sidebar position or auto-layout padding.
 * Without a header the sidebars keep their place (deleting the header does not move them up).
 */
export function applyTemplateInsets(widgets: DesignerWidget[], screenHeight?: number): DesignerWidget[] {
  const headers = widgets.filter((widget) => templateKey(widget) === 'appHeader' && widget.visible !== false)
  if (headers.length === 0) return widgets
  let changed = false
  const shifts = new Map<string, number>()
  const top = Math.max(0, ...headers.map((header) => header.y + header.height))
  const next = widgets.map((widget) => {
    const key = templateKey(widget)
    if (key !== 'leftSidebar' && key !== 'rightSidebar') return widget
    const height = screenHeight ?? widget.height
    const targetY = Math.min(height, top)
    const availableHeight = Math.max(0, height - targetY)

    // Legacy full-screen container with grid auto-layout
    const layout = readAutoLayout(widget.config)
    if (widget.type === 'GROUP' && layout) {
      const padding =
        typeof layout.padding === 'number'
          ? { top: layout.padding, right: layout.padding, bottom: layout.padding, left: layout.padding }
          : (layout.padding ?? {})
      if ((padding.top ?? 0) === targetY) return widget
      changed = true
      return {
        ...widget,
        config: { ...widget.config, autoLayout: { ...layout, padding: { ...padding, top: targetY } } },
      }
    }

    // Modern standalone sidebar panel:
    // If the sidebar height was manually resized (layoutItem.height === 'fixed'), respect user's custom height
    // (capped at remaining screen height). Otherwise (initial fit), fit full available height.
    const item = readLayoutItem(widget.config)
    const targetHeight = item.height === 'fixed' ? Math.min(widget.height, availableHeight) : availableHeight

    if (widget.y === targetY && widget.height === targetHeight) return widget
    changed = true
    if (widget.y !== targetY) shifts.set(widget.id, targetY - widget.y)
    return { ...widget, y: targetY, height: targetHeight }
  })
  if (!changed) return widgets
  if (shifts.size === 0) return next
  // Freely placed content of a moved sidebar moves with it.
  const parentOf = new Map(next.map((widget) => [widget.id, widget.parentWidgetId ?? null]))
  const shiftOf = (id: string): number => {
    let parentId = parentOf.get(id) ?? null
    const seen = new Set<string>()
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId)
      const dy = shifts.get(parentId)
      if (dy !== undefined) return dy
      parentId = parentOf.get(parentId) ?? null
    }
    return 0
  }
  return next.map((widget) => {
    const dy = shiftOf(widget.id)
    return dy ? { ...widget, y: widget.y + dy } : widget
  })
}
