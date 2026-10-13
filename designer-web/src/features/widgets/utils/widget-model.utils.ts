import { migrateRetiredEquipment } from './retired-equipment.utils'
import { migrateLegacyScript } from './event-actions.utils'
import type { DesignerWidget, WidgetCreateInput, WidgetType } from '../types'

/** Popups are hidden containers opened by widget actions; they are positioned and rendered differently. */
export function isPopupWidget(widget: Pick<DesignerWidget, 'type'>): boolean {
  return widget.type.toUpperCase() === 'POPUP'
}

export function normalizeWidgetType(type: string): string {
  return type.trim().toUpperCase()
}

export function createWidgetId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `widget-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/** Fills defaults and flattens `position` so every widget has the canvas shape. */
export function normalizeWidget(widget: DesignerWidget | WidgetCreateInput): DesignerWidget {
  widget = migrateRetiredEquipment(widget)
  const position = 'position' in widget ? widget.position : undefined
  // Legacy script keys (scriptAssetId/scriptFunction/scriptEvent) become RUN_SCRIPT actions.
  const migration = migrateLegacyScript({
    type: widget.type,
    config: widget.config ?? widget.props ?? {},
    actions: widget.actions,
  })
  const config = migration.config
  return {
    id: widget.id ?? createWidgetId(),
    screenId: widget.screenId,
    type: normalizeWidgetType(widget.type) as WidgetType,
    name: widget.name ?? normalizeWidgetType(widget.type),
    parentWidgetId: widget.parentWidgetId ?? null,
    x: position?.x ?? widget.x ?? 0,
    y: position?.y ?? widget.y ?? 0,
    width: position?.width ?? widget.width ?? 100,
    height: position?.height ?? widget.height ?? 100,
    rotation: position?.rotation ?? widget.rotation ?? 0,
    zIndex: position?.zIndex ?? widget.zIndex ?? 0,
    visible: widget.visible ?? true,
    locked: widget.locked ?? false,
    config,
    bindings: widget.bindings ?? [],
    actions: migration.changed ? [...(widget.actions ?? []), ...migration.added] : (widget.actions ?? []),
    definition: 'definition' in widget ? widget.definition : undefined,
    createdAt: 'createdAt' in widget ? widget.createdAt : undefined,
    updatedAt: 'updatedAt' in widget ? widget.updatedAt : undefined,
  }
}
