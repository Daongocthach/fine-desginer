/** Widget types removed outright; migrate popup containers before upgrading. */
export const REMOVED_WIDGET_TYPES: readonly string[] = ['POPUP', 'POPUP_BUTTON'];

export function isRemovedWidgetType(type: string): boolean {
  return REMOVED_WIDGET_TYPES.includes(type.trim().toUpperCase());
}

/** Historical runtime-auth actions are inert, including their legacy aliases. */
export function isRetiredRuntimeAction(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    [
      'LOGIN',
      'LOGOUT',
      'REGISTER',
      'SIGNIN',
      'SIGNOUT',
      'MANAGEACCOUNTS',
    ].includes(
      value
        .trim()
        .toUpperCase()
        .replace(/[_\s-]/g, ''),
    )
  );
}

/** Drops retired runtime-auth actions (LOGIN, LOGOUT, ...) from one `actions` list; they are inert, so old screens stay loadable and savable. */
export function withoutRetiredActions<
  T extends { action?: unknown; type?: unknown },
>(actions: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(actions)) return [];
  return actions.filter(
    (item) =>
      !item ||
      (!isRetiredRuntimeAction(item.action) &&
        !isRetiredRuntimeAction(item.type)),
  );
}

/** Read compatibility for old releases/packages. Never mutate immutable stored snapshots.
 * System Designer auth and script source strings are deliberately unrelated to this JSON cleanup.
 */
export function withoutRuntimeAuth<T>(value: T): T {
  if (Array.isArray(value))
    return value
      .filter(
        (item) =>
          !(
            item &&
            typeof item === 'object' &&
            isRetiredRuntimeAction(
              (item as { action?: unknown; type?: unknown }).action ??
                (item as { type?: unknown }).type,
            )
          ),
      )
      .map((item) => withoutRuntimeAuth(item)) as T;
  if (!value || typeof value !== 'object' || value instanceof Date)
    return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key]) =>
          ![
            'runtimeAccess',
            'runtimeRoles',
            'allowedRoleIds',
            'loginScreenId',
          ].includes(key),
      )
      .map(([key, child]) => [key, withoutRuntimeAuth(child)]),
  ) as T;
}
