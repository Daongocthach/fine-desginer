import type { DatabaseSchemaColumn, DatabaseSchemaTable } from '../types'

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
