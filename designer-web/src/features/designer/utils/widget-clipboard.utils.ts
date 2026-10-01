import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { createWidgetId } from '@/features/widgets/utils/widget-model.utils'

function topZIndex(widgets: readonly DesignerWidget[]): number {
  return Math.max(0, ...widgets.map((widget) => widget.zIndex))
}

/**
 * Copies of the selected widgets, one grid step down and right and stacked on
 * top. Copies keep their parent and configuration (bindings and actions are not copied).
 */
export function duplicateWidgetInputs(
  widgets: readonly DesignerWidget[],
  selectedIds: readonly string[],
  offset: number,
  screenId: string,
): WidgetCreateInput[] {
  const selected = new Set(selectedIds)
  const maxZ = topZIndex(widgets)
  return widgets
    .filter((widget) => selected.has(widget.id))
    .map((widget, index) => ({
      screenId,
      type: widget.type,
      name: `${widget.name || widget.type} copy`,
      x: widget.x + offset,
      y: widget.y + offset,
      width: widget.width,
      height: widget.height,
      rotation: widget.rotation,
      zIndex: maxZ + index + 1,
      parentWidgetId: widget.parentWidgetId,
      config: { ...widget.config },
    }))
}

/**
 * Widgets to add for a paste of `clipboard`, shifted by `offset` and stacked on
 * top. Every copy gets a new id; parents copied together are remapped, others
 * are dropped. Bindings and actions are copied without their server ids.
 */
export function pasteWidgetInputs(
  clipboard: readonly DesignerWidget[],
  widgets: readonly DesignerWidget[],
  offset: number,
  screenId: string,
): WidgetCreateInput[] {
  const maxZ = topZIndex(widgets)
  const idMap = new Map(clipboard.map((widget) => [widget.id, createWidgetId()]))
  return clipboard.map((widget, index) => ({
    id: idMap.get(widget.id),
    screenId,
    type: widget.type,
    name: `${widget.name || widget.type} copy`,
    parentWidgetId: widget.parentWidgetId ? (idMap.get(widget.parentWidgetId) ?? null) : null,
    x: Math.max(0, widget.x + offset),
    y: Math.max(0, widget.y + offset),
    width: widget.width,
    height: widget.height,
    rotation: widget.rotation,
    zIndex: maxZ + index + 1,
    visible: widget.visible,
    locked: widget.locked,
    config: structuredClone(widget.config),
    bindings: (widget.bindings ?? []).map((binding) => ({
      ...structuredClone(binding),
      id: undefined,
      widgetId: undefined,
    })),
    actions: (widget.actions ?? []).map((action) => ({
      ...structuredClone(action),
      id: undefined,
      widgetId: undefined,
    })),
  }))
}
