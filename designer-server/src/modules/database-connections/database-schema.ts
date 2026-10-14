/** One column of a table or view, as reported by information_schema. */
export interface DatabaseSchemaColumn {
  name: string;
  dataType: string;
  nullable: boolean;
}

export interface DatabaseSchemaTable {
  /** Schema (PostgreSQL / SQL Server) or database (MySQL) of the table. */
  schema: string;
  name: string;
  kind: 'TABLE' | 'VIEW';
  columns: DatabaseSchemaColumn[];
}

const text = (value: unknown): string => (value == null ? '' : String(value));

/**
 * Groups the rows of an adapter's `schemaColumnsSql` (schema, table, table
 * type, column, data type, is_nullable) into tables, keeping the row order.
 */
export function groupSchemaColumns(rows: unknown[][]): DatabaseSchemaTable[] {
  const tables: DatabaseSchemaTable[] = [];
  const byKey = new Map<string, DatabaseSchemaTable>();
  for (const row of rows) {
    const schema = text(row[0]);
    const name = text(row[1]);
    if (!name) continue;
    const key = `${schema}\u0000${name}`;
    let table = byKey.get(key);
    if (!table) {
      table = {
        schema,
        name,
        kind: text(row[2]).toUpperCase().includes('VIEW') ? 'VIEW' : 'TABLE',
        columns: [],
      };
      byKey.set(key, table);
      tables.push(table);
    }
    table.columns.push({
      name: text(row[3]),
      dataType: text(row[4]),
      nullable: text(row[5]).toUpperCase() === 'YES',
    });
  }
  return tables;
}
