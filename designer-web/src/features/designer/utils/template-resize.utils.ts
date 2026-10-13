import type { DesignerWidget } from '@/features/widgets/types'
import { readAutoLayout } from './auto-layout.utils'

/** Scale freely positioned template content when its container changes size. */
export function resizeTemplateChildren(next: DesignerWidget[], previous: readonly DesignerWidget[]): DesignerWidget[] {
  const oldById = new Map(previous.map((widget) => [widget.id, widget]))
  const containers = next.filter((widget) => {
    const old = oldById.get(widget.id)
    return (
      (widget.config.scaleTemplateChildren === true || Boolean(widget.config.layoutTemplateKey)) &&
      !readAutoLayout(widget.config) &&
      old &&
      old.width > 0 &&
      old.height > 0 &&
      (widget.width !== old.width || widget.height !== old.height)
    )
  })
  if (!containers.length) return next
  const parents = new Map(next.map((widget) => [widget.id, widget.parentWidgetId]))
  return next.map((widget) => {
    // Use the outermost resized ancestor, so nested containers scale only once.
    let parentId = widget.parentWidgetId
    let owner: DesignerWidget | undefined
    const seen = new Set<string>()
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId)
      owner = containers.find((container) => container.id === parentId) ?? owner
      parentId = parents.get(parentId)
    }
    if (!owner) return widget
    const oldOwner = oldById.get(owner.id)!
    const old = oldById.get(widget.id)
    if (!old || widget.x !== old.x || widget.y !== old.y || widget.width !== old.width || widget.height !== old.height)
      return widget
    const sx = owner.width / oldOwner.width
    const sy = owner.height / oldOwner.height
    const config = { ...widget.config }
    for (const key of ['fontSize', 'titleFontSize', 'labelFontSize', 'iconSize', 'headerPadding', 'radius']) {
      if (typeof config[key] === 'number') config[key] = (config[key] as number) * Math.min(sx, sy)
    }
    if (typeof config.valueBoxWidth === 'number') config.valueBoxWidth *= sx
    if (Array.isArray(config.columns))
      config.columns = config.columns.map((column: Record<string, unknown>) =>
        typeof column.width === 'number' ? { ...column, width: column.width * sx } : column,
      )
    return {
      ...widget,
      x: owner.x + (old.x - oldOwner.x) * sx,
      y: owner.y + (old.y - oldOwner.y) * sy,
      width: Math.max(1, old.width * sx),
      height: Math.max(1, old.height * sy),
      config,
    }
  })
}
