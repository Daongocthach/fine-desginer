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
 * sends nothing but the widget id. A REPEATER whose `config.dataSource` is
 * `database` runs its query the same way (same config keys).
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
  const type = row.type?.trim().toUpperCase();
  if (type !== 'DATA_TABLE' && type !== 'REPEATER') return undefined;
  const config =
    row.config && typeof row.config === 'object'
      ? (row.config as Record<string, unknown>)
      : {};
  if (type === 'REPEATER' && config.dataSource !== 'database') return undefined;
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
