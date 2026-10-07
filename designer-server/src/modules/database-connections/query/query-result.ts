/** Rows a DATA_TABLE query may return at most (per request). */
export const QUERY_MAX_ROWS = 500;
export const QUERY_DEFAULT_MAX_ROWS = 100;
/** Longer text cells are cut to this many characters. */
export const QUERY_CELL_MAX_LENGTH = 1000;
/** Approximate JSON size of all rows of one result. */
export const QUERY_RESULT_MAX_BYTES = 1_000_000;

/** What an adapter returns: rows as arrays in column order. */
export interface RawQueryResult {
  columns: { name: string; type?: string }[];
  rows: unknown[][];
  /** More rows were available than `maxRows`. */
  truncated: boolean;
}

export type QueryCell = string | number | boolean | null;

export interface QueryColumn {
  /** Unique key of the column in every row object. */
  key: string;
  /** Column name as the database returned it. */
  name: string;
  type?: string;
  /** Binary values are not sent; their cells are null. */
  binary?: boolean;
}

export interface NormalizedQueryResult {
  columns: QueryColumn[];
  rows: Record<string, QueryCell>[];
  rowCount: number;
  truncated: boolean;
}

function cut(text: string): string {
  return text.length > QUERY_CELL_MAX_LENGTH
    ? `${text.slice(0, QUERY_CELL_MAX_LENGTH)}…`
    : text;
}

function isBinary(value: unknown): boolean {
  return (
    Buffer.isBuffer(value) ||
    value instanceof Uint8Array ||
    value instanceof ArrayBuffer
  );
}

/** JSON-safe cell: no bigint, no Buffer, no unbounded text. */
export function normalizeCell(value: unknown): QueryCell {
  if (value === null || value === undefined) return null;
  switch (typeof value) {
    case 'string':
      return cut(value);
    case 'number':
      return Number.isFinite(value) ? value : String(value);
    case 'bigint':
      return value.toString();
    case 'boolean':
      return value;
    default:
      break;
  }
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (isBinary(value)) return null;
  try {
    return cut(
      JSON.stringify(value, (_key, item: unknown) =>
        typeof item === 'bigint' ? item.toString() : item,
      ),
    );
  } catch {
    return null;
  }
}

/** Column keys: the name, `column_<n>` when empty, `<name>_<n>` when repeated. */
export function columnKeys(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name, index) => {
    const base =
      name.trim() && name !== '?column?' ? name.trim() : `column_${index + 1}`;
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
    used.add(key);
    return key;
  });
}

export function normalizeQueryResult(
  raw: RawQueryResult,
): NormalizedQueryResult {
  const keys = columnKeys(raw.columns.map((column) => column.name));
  const binary = new Set<number>();
  const rows: Record<string, QueryCell>[] = [];
  let bytes = 0;
  let truncated = raw.truncated;
  for (const values of raw.rows) {
    const row: Record<string, QueryCell> = {};
    keys.forEach((key, index) => {
      const value = values[index];
      if (isBinary(value)) binary.add(index);
      row[key] = normalizeCell(value);
    });
    bytes += JSON.stringify(row).length;
    if (bytes > QUERY_RESULT_MAX_BYTES) {
      truncated = true;
      break;
    }
    rows.push(row);
  }
  const columns = raw.columns.map((column, index): QueryColumn => ({
    key: keys[index],
    name: column.name,
    ...(column.type ? { type: column.type } : {}),
    ...(binary.has(index) ? { binary: true } : {}),
  }));
  return { columns, rows, rowCount: rows.length, truncated };
}
