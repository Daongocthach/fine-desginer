/**
 * DATA_TABLE helpers of the agent: table names from the connection schema,
 * `SELECT *` of one table, and the widget config the designer writes after
 * "run & load columns" (designer-web `data-table.utils.ts`).
 */

/** Read access to the project database connections for the agent tools. */
export interface AgentDatabase {
  schema(connectionId: string): Promise<{
    success: boolean;
    tables: DatabaseTable[];
    truncated: boolean;
    message?: string;
  }>;
  query(
    connectionId: string,
    sql: string,
    maxRows: number,
  ): Promise<{
    success: boolean;
    columns: { key: string; name: string; type?: string }[];
    rows: Record<string, unknown>[];
    message?: string;
    detail?: string;
  }>;
}

export interface DatabaseTable {
  schema: string;
  name: string;
  kind: 'TABLE' | 'VIEW';
  columns: { name: string; dataType: string }[];
}

/** DATA_TABLE_MAX_ROWS / DATA_TABLE_DEFAULT_MAX_ROWS / DATA_TABLE_PREVIEW_ROWS of the web. */
export const DATA_TABLE_MAX_ROWS = 500;
export const DATA_TABLE_DEFAULT_MAX_ROWS = 100;
const PREVIEW_ROWS = 20;

/** Schema the connection uses when a table is named without one. */
const DEFAULT_SCHEMAS = new Set(['public', 'dbo']);

/**
 * The schema table a user named: "Orders", "orders" or "sales.Orders".
 * Several tables of that name in different schemas: the default schema
 * (public, dbo) wins, otherwise the name is ambiguous.
 */
export function findDatabaseTable(
  tables: readonly DatabaseTable[],
  ref: string,
): { table?: DatabaseTable; candidates: DatabaseTable[] } {
  const key = ref.trim().toLowerCase();
  const dot = key.lastIndexOf('.');
  const schema = dot > 0 ? key.slice(0, dot) : undefined;
  const name = dot > 0 ? key.slice(dot + 1) : key;
  const named = tables.filter(
    (table) =>
      table.name.toLowerCase() === name &&
      (!schema || table.schema.toLowerCase() === schema),
  );
  if (named.length === 1) return { table: named[0], candidates: named };
  const preferred = named.filter((table) =>
    DEFAULT_SCHEMAS.has(table.schema.toLowerCase()),
  );
  if (preferred.length === 1) return { table: preferred[0], candidates: named };
  return { candidates: named };
}

/** Closest table names to show when a name is not found. */
export function closeTables(tables: readonly DatabaseTable[], ref: string) {
  const key = ref.trim().toLowerCase().replace(/^.*\./, '');
  return tables
    .filter((table) => {
      const name = table.name.toLowerCase();
      return key && (name.includes(key) || key.includes(name));
    })
    .slice(0, 8)
    .map(tableLabel);
}

export function tableLabel(table: DatabaseTable) {
  return DEFAULT_SCHEMAS.has(table.schema.toLowerCase())
    ? table.name
    : `${table.schema}.${table.name}`;
}

function quote(identifier: string, type: string) {
  if (type === 'MYSQL') return `\`${identifier.replace(/`/g, '``')}\``;
  if (type === 'SQL_SERVER') return `[${identifier.replace(/]/g, ']]')}]`;
  return `"${identifier.replace(/"/g, '""')}"`;
}

/** `SELECT *` of one table, quoted for the connection's database type. */
export function selectAllSql(table: DatabaseTable, type: string) {
  return `SELECT * FROM ${quote(table.schema, type)}.${quote(table.name, type)}`;
}

/** Numbers right, booleans centered (defaultAlign of the web). */
function align(type?: string) {
  if (type === 'number') return 'right';
  if (type === 'boolean') return 'center';
  return 'left';
}

/** Config keys of a DATA_TABLE after its query ran (or without preview when it did not). */
export function dataTableConfig(input: {
  connectionId: string;
  sql: string;
  maxRows: number;
  title?: string;
  result?: {
    columns: { key: string; name: string; type?: string }[];
    rows: Record<string, unknown>[];
  };
}): Record<string, unknown> {
  const { result } = input;
  return {
    ...(input.title !== undefined ? { title: input.title } : {}),
    dataConnectionId: input.connectionId,
    dataQuery: input.sql,
    dataMaxRows: input.maxRows,
    ...(result
      ? {
          dataColumns: result.columns.map((column) => ({
            key: column.key,
            label: column.name,
            visible: true,
            align: align(column.type),
          })),
          dataPreview: {
            columns: result.columns,
            rows: result.rows.slice(0, PREVIEW_ROWS),
          },
        }
      : { dataColumns: [], dataPreview: null }),
  };
}
