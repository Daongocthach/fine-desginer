import {
  collectReferences,
  convertLegacyScreen,
  normalizeActionType,
  normalizeEventName,
  popupInstanceRows,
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
  const tagIds = new Set<string>();
  const writable = new Set<string>();
  // Parameterized popups read and write the tags their openers pass too.
  for (const list of [rows, popupInstanceRows(rows)]) {
    if (!list.length) continue;
    const { document } = convertLegacyScreen(
      { id: screen.id, width: screen.width || 1, height: screen.height || 1 },
      list,
    );
    const references = collectReferences(document.nodes);
    references.tagIds.forEach((id) => tagIds.add(id));
    references.writableTagIds.forEach((id) => writable.add(id));
  }
  return { tagIds: [...tagIds], writableTagIds: [...writable] };
}

/** Columns a tag list table may show; `address` is only sent when shown. */
export const TAG_LIST_COLUMNS = [
  'name',
  'address',
  'dataType',
  'unit',
  'value',
  'quality',
  'updatedAt',
] as const;
export type TagListColumn = (typeof TAG_LIST_COLUMNS)[number];

/**
 * Tags a TAG_TABLE in tag list mode (`config.rowSource === 'tags'`) shows: the
 * project's tags matching `config.tagFilter` (tag list search) and, when set,
 * of the connection `config.tagDatasourceId`. Same rules as the web client
 * (designer-web `tag-table.utils.ts`).
 */
export interface TagListScope {
  q?: string;
  datasourceId?: string;
  columns: TagListColumn[];
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function tagListScope(row: {
  type?: string;
  config?: unknown;
}): TagListScope | undefined {
  if (row.type?.trim().toUpperCase() !== 'TAG_TABLE') return undefined;
  const config =
    row.config && typeof row.config === 'object'
      ? (row.config as Record<string, unknown>)
      : {};
  if (config.rowSource !== 'tags') return undefined;
  const q =
    typeof config.tagFilter === 'string'
      ? config.tagFilter.trim().slice(0, 200)
      : '';
  const datasourceId =
    typeof config.tagDatasourceId === 'string' &&
    UUID_RE.test(config.tagDatasourceId)
      ? config.tagDatasourceId
      : undefined;
  const requested = Array.isArray(config.tagColumns)
    ? config.tagColumns.filter((column): column is TagListColumn =>
        (TAG_LIST_COLUMNS as readonly unknown[]).includes(column),
      )
    : [];
  return {
    ...(q ? { q } : {}),
    ...(datasourceId ? { datasourceId } : {}),
    columns: requested.length
      ? requested
      : ['name', 'dataType', 'unit', 'value', 'quality'],
  };
}

/** True when one of the rows is an ALARM_LIST of the alarm engine (`config.source: 'server'`). */
export function showsServerAlarms(
  rows: readonly { type?: string; config?: unknown }[],
): boolean {
  return rows.some(
    (row) =>
      row.type === 'ALARM_LIST' &&
      Boolean(row.config) &&
      typeof row.config === 'object' &&
      (row.config as Record<string, unknown>).source === 'server',
  );
}

const ALARM_EVENTS = new Set(['ALARM_RAISED', 'ALARM_CLEARED']);

/**
 * True when a visible widget action or screen event handler needs the alarm
 * engine: an ACK_ALARMS action or an ALARM_RAISED / ALARM_CLEARED handler.
 */
export function usesServerAlarmActions(
  rows: readonly { actions?: readonly unknown[] }[],
  handlers: readonly unknown[],
): boolean {
  const actions = [...rows.flatMap((row) => row.actions ?? []), ...handlers];
  return actions.some((item) => {
    if (!item || typeof item !== 'object') return false;
    const action = item as Record<string, unknown>;
    return (
      normalizeActionType(action.action ?? action.type) === 'ACK_ALARMS' ||
      ALARM_EVENTS.has(normalizeEventName(action.event))
    );
  });
}

/** Tag list scopes of the given widget rows, by widget id. */
export function tagListScopes(
  rows: readonly { id: string; type?: string; config?: unknown }[],
): Map<string, TagListScope> {
  const scopes = new Map<string, TagListScope>();
  for (const row of rows) {
    const scope = tagListScope(row);
    if (scope) scopes.set(row.id, scope);
  }
  return scopes;
}

/**
 * Query a DATA_TABLE widget runs: `config.dataConnectionId` (a connection of
 * the project) and `config.dataQuery`. Read from the release only; the client
 * sends nothing but the widget id.
 */
export interface DataTableScope {
  connectionId: string;
  query: string;
  maxRows?: number;
}

export function dataTableScope(row: {
  type?: string;
  config?: unknown;
}): DataTableScope | undefined {
  if (row.type?.trim().toUpperCase() !== 'DATA_TABLE') return undefined;
  const config =
    row.config && typeof row.config === 'object'
      ? (row.config as Record<string, unknown>)
      : {};
  const connectionId = config.dataConnectionId;
  const query = config.dataQuery;
  if (typeof connectionId !== 'string' || !UUID_RE.test(connectionId))
    return undefined;
  if (typeof query !== 'string' || !query.trim()) return undefined;
  const maxRows =
    typeof config.dataMaxRows === 'number' &&
    Number.isInteger(config.dataMaxRows)
      ? config.dataMaxRows
      : undefined;
  return { connectionId, query, ...(maxRows ? { maxRows } : {}) };
}

/** DATA_TABLE scopes of the given widget rows, by widget id. */
export function dataTableScopes(
  rows: readonly { id: string; type?: string; config?: unknown }[],
): Map<string, DataTableScope> {
  const scopes = new Map<string, DataTableScope>();
  for (const row of rows) {
    const scope = dataTableScope(row);
    if (scope) scopes.set(row.id, scope);
  }
  return scopes;
}
