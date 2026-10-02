import {
  collectReferences,
  convertLegacyScreen,
  type LegacyWidget,
} from '../../hmi-core';

/**
 * Widget visibility by runtime role.
 *
 * `config.access.allowedRoleIds` lists the runtime roles that see a widget.
 * Missing (or not an array) means every role, and anonymous viewers, see it.
 * An array means only those roles do: roles created later stay hidden until
 * they are ticked. A hidden container hides all of its children.
 */
export interface WidgetAccessConfig {
  allowedRoleIds?: string[];
}

export function allowedRoleIds(config: unknown): string[] | undefined {
  if (!config || typeof config !== 'object') return undefined;
  const access = (config as { access?: unknown }).access;
  if (!access || typeof access !== 'object') return undefined;
  const ids = (access as WidgetAccessConfig).allowedRoleIds;
  return Array.isArray(ids)
    ? ids.filter((id): id is string => typeof id === 'string')
    : undefined;
}

export function widgetAllowed(config: unknown, roleId: string | null): boolean {
  const ids = allowedRoleIds(config);
  if (!ids) return true;
  return roleId !== null && ids.includes(roleId);
}

interface WidgetRow {
  id: string;
  parentWidgetId?: string | null;
  config?: unknown;
}

/** Widgets the role sees: allowed themselves and every ancestor allowed too. */
export function filterWidgetsForRole<T extends WidgetRow>(
  rows: readonly T[],
  roleId: string | null,
): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const memo = new Map<string, boolean>();
  const visible = (row: T, depth = 0): boolean => {
    const known = memo.get(row.id);
    if (known !== undefined) return known;
    let result = widgetAllowed(row.config, roleId);
    const parent = row.parentWidgetId
      ? byId.get(row.parentWidgetId)
      : undefined;
    // Depth guard against a corrupted parent cycle.
    if (result && parent && depth < 64) result = visible(parent, depth + 1);
    memo.set(row.id, result);
    return result;
  };
  return rows.filter((row) => visible(row));
}

/** Tags the given widget rows read or write, through the same converter as releases. */
export function widgetTagReferences(
  screen: { id: string; width?: number; height?: number },
  rows: readonly LegacyWidget[],
): { tagIds: string[]; writableTagIds: string[] } {
  if (!rows.length) return { tagIds: [], writableTagIds: [] };
  const { document } = convertLegacyScreen(
    { id: screen.id, width: screen.width || 1, height: screen.height || 1 },
    rows,
  );
  const references = collectReferences(document.nodes);
  return {
    tagIds: references.tagIds,
    writableTagIds: references.writableTagIds,
  };
}
