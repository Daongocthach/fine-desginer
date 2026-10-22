import type { WidgetConfig } from '@/features/widgets/types'

/**
 * Runtime role visibility of a widget, stored in `config.access.allowedRoleIds`
 * (same rule as the server's `widget-access.ts`):
 * - missing: every role (and guests of PUBLIC projects) sees the widget;
 * - a list: only those roles see it. Roles created later are not in the list.
 */
export function widgetAllowedRoleIds(config: WidgetConfig | undefined): string[] | undefined {
  const access = config?.access
  if (!access || typeof access !== 'object' || Array.isArray(access)) return undefined
  const ids = (access as { allowedRoleIds?: unknown }).allowedRoleIds
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : undefined
}

export function isWidgetRoleRestricted(config: WidgetConfig | undefined): boolean {
  return widgetAllowedRoleIds(config) !== undefined
}

/**
 * Config patch after ticking or unticking a role. Ticking every current role
 * removes the restriction again (`access` becomes undefined).
 */
export function toggleWidgetRole(
  config: WidgetConfig | undefined,
  roleIds: readonly string[],
  roleId: string,
  checked: boolean,
): { access: Record<string, unknown> | undefined } {
  const current = widgetAllowedRoleIds(config) ?? [...roleIds]
  const next = checked ? [...new Set([...current, roleId])] : current.filter((id) => id !== roleId)
  // Only current roles count: ids of deleted roles are dropped.
  const allowed = next.filter((id) => roleIds.includes(id))
  return allowed.length === roleIds.length ? clearWidgetRoles(config) : withAccess(config, { allowedRoleIds: allowed })
}

/** Config patch that makes the widget visible to every role. */
export function clearWidgetRoles(config: WidgetConfig | undefined): { access: Record<string, unknown> | undefined } {
  const rest = accessObject(config)
  delete rest.allowedRoleIds
  return { access: Object.keys(rest).length ? rest : undefined }
}

function withAccess(config: WidgetConfig | undefined, patch: Record<string, unknown>) {
  return { access: { ...accessObject(config), ...patch } }
}

function accessObject(config: WidgetConfig | undefined): Record<string, unknown> {
  const access = config?.access
  return access && typeof access === 'object' && !Array.isArray(access)
    ? { ...(access as Record<string, unknown>) }
    : {}
}

/** Same rule as the server: no list means every role (and anonymous viewers); a list means only those roles. */
export function isAllowedForRole(config: object | null | undefined, roleId: string | null): boolean {
  const ids = widgetAllowedRoleIds((config ?? undefined) as WidgetConfig | undefined)
  return !ids || (roleId !== null && ids.includes(roleId))
}

/**
 * Widgets `roleId` sees: allowed themselves and every ancestor allowed too
 * (preview by role; the runtime gets them filtered by the server).
 */
export function filterWidgetsForRole<T extends { id: string; parentWidgetId?: string | null; config?: WidgetConfig }>(
  widgets: readonly T[],
  roleId: string | null,
): T[] {
  const byId = new Map(widgets.map((widget) => [widget.id, widget]))
  const memo = new Map<string, boolean>()
  const visible = (widget: T, depth = 0): boolean => {
    const known = memo.get(widget.id)
    if (known !== undefined) return known
    let result = isAllowedForRole(widget.config, roleId)
    const parent = widget.parentWidgetId ? byId.get(widget.parentWidgetId) : undefined
    // Depth guard against a corrupted parent cycle.
    if (result && parent && depth < 64) result = visible(parent, depth + 1)
    memo.set(widget.id, result)
    return result
  }
  return widgets.filter((widget) => visible(widget))
}
