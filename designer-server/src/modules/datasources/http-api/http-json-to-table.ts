export interface CellTable {
  columns: { key: string; type?: string }[];
  rows: Record<string, unknown>[];
  truncated: boolean;
}
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object';

export function httpJsonToTable(
  json: unknown,
  rowsPath: string,
  maxRows = 500,
): CellTable {
  let node = json;
  for (const key of rowsPath ? rowsPath.split('.') : []) {
    if (!object(node) || !Object.hasOwn(node, key))
      throw new Error('rowsPath not found');
    node = node[key];
  }
  const source: unknown[] = Array.isArray(node) ? node : [node];
  const rows = source.slice(0, maxRows).map((value) => {
    const row: Record<string, unknown> = Object.create(null) as Record<
      string,
      unknown
    >;
    const input = object(value) && !Array.isArray(value) ? value : { value };
    for (const [key, cell] of Object.entries(input)) {
      if (object(cell)) {
        for (const [child, nested] of Object.entries(cell))
          row[`${key}.${child}`] = object(nested)
            ? JSON.stringify(nested)
            : nested;
      } else row[key] = cell;
    }
    return row;
  });
  const types = new Map<string, string>();
  for (const row of rows)
    for (const [key, value] of Object.entries(row)) {
      if (!types.has(key)) types.set(key, '');
      if (value == null) continue;
      const type =
        typeof value === 'number' || typeof value === 'boolean'
          ? typeof value
          : 'string';
      const previous = types.get(key);
      types.set(key, previous && previous !== type ? 'string' : type);
    }
  return {
    columns: [...types].map(([key, type]) => ({ key, type: type || 'string' })),
    rows,
    truncated: source.length > maxRows,
  };
}
