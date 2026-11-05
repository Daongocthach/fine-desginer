import type { ProjectStatusType } from '@/features/projects/types'

export interface RuntimeProjectState {
  id: string
  name: string
  status: ProjectStatusType
  publishedAt: string | null
  activePublicationId: string | null
}

// Runtime SQLite database management per project

export type SQLiteColumnType = 'INTEGER' | 'REAL' | 'TEXT' | 'BLOB' | 'NUMERIC'

export interface RuntimeColumnSchema {
  name: string
  type: string
  notNull: boolean
  primaryKey: boolean
  defaultValue: string | null
}

export interface RuntimeTableInfo {
  name: string
  rowCount: number
}

export interface RuntimeBackupInfo {
  fileName: string
  sizeBytes: number
  createdAt: string
}

export interface RuntimeDatabaseInfo {
  exists: boolean
  fileName: string
  sizeBytes: number
  walSizeBytes: number
  schemaVersion: number
  createdAt: string | null
  tables: RuntimeTableInfo[]
  backups: RuntimeBackupInfo[]
}

export interface RuntimeTableData {
  columns: string[]
  rows: unknown[][]
  total: number
  rowIds?: (number | null)[]
  editable?: boolean
  schema?: RuntimeColumnSchema[]
}

export interface CreateTableColumnInput {
  name: string
  type: SQLiteColumnType
  notNull?: boolean
  primaryKey?: boolean
  defaultValue?: string | number | null
}

export interface CreateRuntimeTablePayload {
  name: string
  columns: CreateTableColumnInput[]
}

export interface AddRuntimeColumnPayload {
  name: string
  type: SQLiteColumnType
  notNull?: boolean
  defaultValue?: string | number | null
}

export interface SaveRuntimeRowPayload {
  values: Record<string, string | number | boolean | null>
}

export interface RuntimeRowMutationResult {
  rowId: number
}

// Runtime SQL Tool & Schema DTOs

export interface RuntimeSchemaTable {
  name: string
  rowCount: number
  columns: RuntimeColumnSchema[]
}

export interface RuntimeSchemaDto {
  tables: RuntimeSchemaTable[]
}

export interface RuntimeSqlRequestDto {
  sql: string
  maxRows?: number
}

export interface RuntimeSqlResultDto {
  index: number
  startLine: number
  statement: string
  columns: string[]
  rows: unknown[][]
  truncated: boolean
  changes: number | null
  lastInsertRowid: number | null
  durationMs: number
}

export interface RuntimeSqlResponseDto {
  durationMs: number
  results: RuntimeSqlResultDto[]
}

export interface RuntimeSqlErrorDetails {
  statementIndex: number
  startLine: number
  message: string
}
