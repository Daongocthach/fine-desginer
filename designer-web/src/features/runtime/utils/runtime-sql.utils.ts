import type { RuntimeColumnSchema, RuntimeSchemaTable } from '../types/runtime.types'

const DANGEROUS_SQL_PATTERN = /\b(DROP|DELETE|UPDATE|ALTER)\b/i

/**
 * Checks whether an SQL script contains potentially destructive or modifying statements
 * (DROP, DELETE, UPDATE, ALTER), ignoring SQL comments and string literals.
 */
export function isDangerousSql(sql: string): boolean {
  if (!sql || !sql.trim()) return false

  // Strip single-line comments (-- ... \n)
  let cleaned = sql.replace(/--.*$/gm, ' ')

  // Strip multi-line comments (/* ... */)
  cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, ' ')

  // Strip single-quoted string literals ('...' and '' escapes)
  cleaned = cleaned.replace(/'(?:''|[^'])*'/g, "''")

  return DANGEROUS_SQL_PATTERN.test(cleaned)
}

/** Formats an individual cell value for display, distinguishing NULL from empty string. */
export function formatSqlCell(value: unknown): { isNull: boolean; text: string } {
  if (value === null || value === undefined) {
    return { isNull: true, text: 'NULL' }
  }
  if (typeof value === 'object') {
    try {
      return { isNull: false, text: JSON.stringify(value) }
    } catch {
      return { isNull: false, text: String(value) }
    }
  }
  return { isNull: false, text: String(value) }
}

function escapeCsvValue(val: unknown): string {
  if (val === null || val === undefined) return ''
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val)
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/** Exports query results (columns + rows) into RFC 4180 CSV format. */
export function exportSqlResultsToCsv(columns: string[], rows: unknown[][]): string {
  const header = columns.map(escapeCsvValue).join(',')
  const body = rows.map((row) => row.map(escapeCsvValue).join(',')).join('\r\n')
  return body ? `${header}\r\n${body}` : header
}

export type SqlScriptType =
  | 'SELECT'
  | 'SELECT_100'
  | 'COUNT'
  | 'INSERT'
  | 'UPDATE'
  | 'DELETE'
  | 'CREATE_TABLE'
  | 'ADD_COLUMN'
  | 'RENAME_TABLE'
  | 'RENAME_COLUMN'

export interface GenerateSqlScriptOptions {
  table: Pick<RuntimeSchemaTable, 'name'> & { columns?: RuntimeColumnSchema[] }
  columnName?: string
}

/** Quotes an SQLite identifier, doubling embedded double quotes. */
export function quoteSqlIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`
}

/** Generates standard SQL scripts based on schema information. */
export function generateSqlScript(type: SqlScriptType, options: GenerateSqlScriptOptions): string {
  const { table, columnName } = options
  const tableName = table.name
  const cols = table.columns ?? []
  const colNames = cols.length > 0 ? cols.map((c) => `${quoteSqlIdentifier(c.name)}`).join(', ') : '*'

  switch (type) {
    case 'SELECT_100':
      return `SELECT * FROM ${quoteSqlIdentifier(tableName)} LIMIT 100;`

    case 'SELECT':
      return `SELECT ${colNames} FROM ${quoteSqlIdentifier(tableName)};`

    case 'COUNT':
      return `SELECT count(*) AS total_rows FROM ${quoteSqlIdentifier(tableName)};`

    case 'INSERT': {
      // Exclude auto-increment integer PK if columns present
      const insertCols = cols.filter((c) => !(c.primaryKey && c.type.toUpperCase().includes('INT')))
      const targetCols = insertCols.length > 0 ? insertCols : cols
      const names = targetCols.length > 0 ? targetCols.map((c) => `${quoteSqlIdentifier(c.name)}`).join(', ') : '"column1"'
      const placeholders = targetCols.length > 0 ? targetCols.map((c) => (c.defaultValue ?? 'NULL')).join(', ') : 'NULL'
      return `INSERT INTO ${quoteSqlIdentifier(tableName)} (${names})\nVALUES (${placeholders});`
    }

    case 'UPDATE': {
      const nonPkCols = cols.filter((c) => !c.primaryKey)
      const targetCols = nonPkCols.length > 0 ? nonPkCols : cols
      const setClause =
        targetCols.length > 0
          ? targetCols.map((c) => `  ${quoteSqlIdentifier(c.name)} = ${c.defaultValue ?? 'NULL'}`).join(',\n')
          : '  "column" = NULL'
      const pk = cols.find((c) => c.primaryKey)
      const whereClause = pk ? `${quoteSqlIdentifier(pk.name)} = ?` : '"id" = ?'
      return `UPDATE ${quoteSqlIdentifier(tableName)}\nSET\n${setClause}\nWHERE ${whereClause};`
    }

    case 'DELETE': {
      const pk = cols.find((c) => c.primaryKey)
      const whereClause = pk ? `${quoteSqlIdentifier(pk.name)} = ?` : '"id" = ?'
      return `DELETE FROM ${quoteSqlIdentifier(tableName)}\nWHERE ${whereClause};`
    }

    case 'CREATE_TABLE': {
      if (cols.length === 0) {
        return `CREATE TABLE ${quoteSqlIdentifier(tableName)} (\n  "id" INTEGER PRIMARY KEY AUTOINCREMENT,\n  "created_at" TEXT NOT NULL DEFAULT (datetime('now'))\n);`
      }
      const colDefs = cols
        .map((c) => {
          let def = `  ${quoteSqlIdentifier(c.name)} ${c.type || 'TEXT'}`
          if (c.primaryKey) def += ' PRIMARY KEY'
          if (c.notNull) def += ' NOT NULL'
          if (c.defaultValue !== null && c.defaultValue !== undefined) def += ` DEFAULT ${c.defaultValue}`
          return def
        })
        .join(',\n')
      return `CREATE TABLE ${quoteSqlIdentifier(tableName)} (\n${colDefs}\n);`
    }

    case 'ADD_COLUMN':
      return `ALTER TABLE ${quoteSqlIdentifier(tableName)} ADD COLUMN "new_column" TEXT;`

    case 'RENAME_TABLE':
      return `ALTER TABLE ${quoteSqlIdentifier(tableName)} RENAME TO ${quoteSqlIdentifier(`${tableName}_new`)};`

    case 'RENAME_COLUMN':
      return `ALTER TABLE ${quoteSqlIdentifier(tableName)} RENAME COLUMN ${quoteSqlIdentifier(columnName ?? 'column')} TO ${quoteSqlIdentifier(`${columnName ?? 'column'}_new`)};`

    default:
      return `SELECT * FROM ${quoteSqlIdentifier(tableName)};`
  }
}

const MAX_SQL_HISTORY = 50

function getHistoryStorageKey(projectId: string): string {
  return `runtime_sql_history_${projectId}`
}

/** Loads up to 50 saved queries for a project from localStorage. */
export function getSqlHistory(projectId: string): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(getHistoryStorageKey(projectId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** Saves a query to the project's localStorage history (max 50, trims duplicates). */
export function addSqlHistory(projectId: string, sql: string): void {
  const trimmed = sql.trim()
  if (!trimmed || typeof window === 'undefined') return
  try {
    const current = getSqlHistory(projectId)
    const filtered = current.filter((item) => item !== trimmed)
    const next = [trimmed, ...filtered].slice(0, MAX_SQL_HISTORY)
    localStorage.setItem(getHistoryStorageKey(projectId), JSON.stringify(next))
  } catch {
    // Ignore storage quota or disabled errors
  }
}

/** Clears all stored queries for a project. */
export function clearSqlHistory(projectId: string): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(getHistoryStorageKey(projectId))
  } catch {
    // Ignore errors
  }
}
