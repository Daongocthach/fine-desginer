import type { DesignerWidget } from '../types'

/**
 * Ids of the widgets inside a hidden container. The runtime draws every
 * widget on its own (flat list), so a container hidden by its `visible`
 * binding, a script or its static flag must hide its whole subtree here.
 */
export function hiddenDescendantIds(
  widgets: readonly Pick<DesignerWidget, 'id' | 'parentWidgetId'>[],
  isHidden: (id: string) => boolean,
): ReadonlySet<string> {
  const children = new Map<string, string[]>()
  for (const widget of widgets) {
    if (!widget.parentWidgetId) continue
    const list = children.get(widget.parentWidgetId)
    if (list) list.push(widget.id)
    else children.set(widget.parentWidgetId, [widget.id])
  }
  const hidden = new Set<string>()
  const stack = [...children.keys()].filter((id) => isHidden(id))
  while (stack.length) {
    for (const child of children.get(stack.pop()!) ?? []) {
      if (hidden.has(child)) continue
      hidden.add(child)
      stack.push(child)
    }
  }
  return hidden
}
