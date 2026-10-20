import type { DatabaseSchemaColumn, DatabaseSchemaTable, DatabaseType } from '../types'

export function schemaTableKey(table: Pick<DatabaseSchemaTable, 'schema' | 'name'>): string {
  return `${table.schema}.${table.name}`
}

/**
 * Tables whose name matches `term` (all their columns), or that have matching
 * columns (only those columns). Case-insensitive; an empty term keeps everything.
 */
export function filterSchemaTables(
  tables: DatabaseSchemaTable[],
  term: string,
): { table: DatabaseSchemaTable; columns: DatabaseSchemaColumn[] }[] {
  const needle = term.trim().toLowerCase()
  if (!needle) return tables.map((table) => ({ table, columns: table.columns }))
  const result: { table: DatabaseSchemaTable; columns: DatabaseSchemaColumn[] }[] = []
  for (const table of tables) {
    if (schemaTableKey(table).toLowerCase().includes(needle)) {
      result.push({ table, columns: table.columns })
      continue
    }
    const columns = table.columns.filter((column) => column.name.toLowerCase().includes(needle))
    if (columns.length > 0) result.push({ table, columns })
  }
  return result
}

/** Quote each identifier separately; a table name can contain dots or SQL punctuation. */
export function tableSelectQuery(
  table: Pick<DatabaseSchemaTable, 'schema' | 'name'>,
  type: DatabaseType,
  limit: 100 | 500,
): string {
  const quote = (name: string) =>
    type === 'MYSQL'
      ? `\`${name.replace(/`/g, '``')}\``
      : type === 'SQL_SERVER'
        ? `[${name.replace(/]/g, ']]')}]`
        : `"${name.replace(/"/g, '""')}"`
  const name = [table.schema, table.name].filter(Boolean).map(quote).join('.')
  return type === 'SQL_SERVER' ? `SELECT TOP (${limit}) * FROM ${name};` : `SELECT * FROM ${name} LIMIT ${limit};`
}
