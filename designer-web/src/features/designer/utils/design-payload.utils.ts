import type { SavedScreenDesign, SaveScreenDesignPayload, Screen } from '@/features/screens/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import type { DesignerScreen } from '../types'

export function toDesignerScreen(screen: Screen): DesignerScreen {
  return {
    id: screen.id,
    projectId: screen.projectId,
    name: screen.name,
    description: screen.description,
    type: screen.type,
    isStartup: screen.isStartup,
    width: screen.width,
    height: screen.height,
    background: screen.background,
    config: screen.config as Record<string, unknown> | undefined,
    designVersion: screen.designVersion,
  }
}

/**
 * Body of `PUT /screens/:id/design`. Bindings without a tag or property and
 * actions without an event or action name are incomplete drafts and are not sent.
 */
export function toSaveScreenDesignPayload(
  screen: DesignerScreen | null,
  widgets: readonly DesignerWidget[],
  editingLocale?: string,
): SaveScreenDesignPayload {
  return {
    editingLocale,
    screen: screen
      ? {
          name: screen.name,
          description: screen.description ?? undefined,
          type: screen.type,
          width: screen.width,
          height: screen.height,
          // The root screen is set from the screen form only, so a stale design
          // save never takes the root flag back from another screen.
          background: screen.background ?? undefined,
          config: screen.config,
        }
      : undefined,
    widgets: widgets.map((widget) => ({
      id: widget.id,
      name: widget.name || widget.type,
      type: widget.type.toUpperCase(),
      parentWidgetId: widget.parentWidgetId,
      position: {
        x: widget.x,
        y: widget.y,
        width: widget.width,
        height: widget.height,
        rotation: widget.rotation,
        zIndex: widget.zIndex,
      },
      visible: widget.visible,
      locked: widget.locked,
      config: widget.config,
      bindings: (widget.bindings ?? [])
        .filter((binding) => Boolean(binding.tagId && binding.property))
        .map((binding) => ({
          id: binding.id,
          tagId: binding.tagId as string,
          property: binding.property as string,
          bindingType: binding.bindingType ?? 'READ',
          config: binding.config ?? binding.transform ?? {},
          expression:
            binding.expression ??
            (typeof binding.config?.expression === 'string' ? binding.config.expression : undefined),
        })),
      actions: (widget.actions ?? [])
        .filter((action) => Boolean(action.event && (action.action || action.type)))
        .map((action) => ({
          id: action.id,
          event: action.event as string,
          action: (action.action ?? action.type) as string,
          target: action.target ?? undefined,
          config: action.config ?? {},
          ...(typeof action.sortOrder === 'number' ? { sortOrder: action.sortOrder } : {}),
        })),
    })),
  }
}

/** Widgets of a design saved by the server, ready to load into the designer. */
export function toSavedDesignWidgets(saved: SavedScreenDesign, screenId: string): DesignerWidget[] {
  return saved.widgets.map((widget) =>
    normalizeWidget({
      ...widget,
      screenId,
      bindings: widget.bindings?.map((binding) => ({ ...binding })),
      actions: widget.actions?.map((action) => ({ ...action })),
    }),
  )
}
