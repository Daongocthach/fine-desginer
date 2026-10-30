export const DATABASE_TYPES = ['POSTGRESQL', 'MYSQL', 'SQL_SERVER'] as const
export type DatabaseType = (typeof DATABASE_TYPES)[number]

export type DatabaseTestStatus = 'SUCCESS' | 'FAILED'

export const DATABASE_TEST_ERROR_CODES = [
  'INVALID_CONFIG',
  'AUTH_FAILED',
  'CONNECTION_REFUSED',
  'HOST_NOT_FOUND',
  'HOST_NOT_ALLOWED',
  'CONNECT_TIMEOUT',
  'DATABASE_NOT_FOUND',
  'TLS_ERROR',
  'TEST_TIMEOUT',
  'CONNECTION_FAILED',
] as const

export type DatabaseTestErrorCode = (typeof DATABASE_TEST_ERROR_CODES)[number]

export interface DatabaseConnection {
  id: string
  projectId: string
  name: string
  type: DatabaseType
  host: string
  port: number
  databaseName: string
  username: string
  tlsEnabled: boolean
  tlsVerifyCertificate: boolean
  connectTimeoutMs: number
  hasPassword: boolean
  lastTestStatus: DatabaseTestStatus | null
  lastTestedAt: string | null
  lastTestDurationMs: number | null
  lastTestErrorCode: DatabaseTestErrorCode | null
  createdAt: string
  updatedAt: string
}

export interface DatabaseConnectionPage {
  items: DatabaseConnection[]
  total: number
  offset: number
  limit: number
}

export interface DatabaseConnectionListParams {
  q?: string
  offset: number
  limit: number
}

export interface DatabaseConnectionConfigPayload {
  type: DatabaseType
  host: string
  port: number
  databaseName: string
  username: string
  tlsEnabled: boolean
  tlsVerifyCertificate: boolean
  connectTimeoutMs: number
}

export interface CreateDatabaseConnectionPayload extends DatabaseConnectionConfigPayload {
  name: string
  password: string
}

export interface UpdateDatabaseConnectionPayload {
  name?: string
  type?: DatabaseType
  host?: string
  port?: number
  databaseName?: string
  username?: string
  password?: string
  tlsEnabled?: boolean
  tlsVerifyCertificate?: boolean
  connectTimeoutMs?: number
}

export interface DraftDatabaseConnectionTestPayload extends DatabaseConnectionConfigPayload {
  password: string
}

export interface SavedDatabaseConnectionTestPayload {
  override?: DatabaseConnectionConfigPayload & { password?: string }
}

export interface DatabaseConnectionTestResult {
  success: boolean
  testedAt: string
  durationMs: number
  errorCode?: DatabaseTestErrorCode
  message: string
}

/** Server settings used to list the databases before one is chosen. */
export interface DatabaseListPayload {
  type: DatabaseType
  host: string
  port: number
  username: string
  /** Required for a draft; omitted while editing to use the saved password. */
  password?: string
  /** Database to log in to first (edit mode); the server default is tried next. */
  databaseName?: string
  tlsEnabled: boolean
  tlsVerifyCertificate: boolean
  connectTimeoutMs: number
}

/** Databases the user can open; failures are `success: false` with an `errorCode`. */
export interface DatabaseListResult {
  success: boolean
  durationMs: number
  databases: string[]
  errorCode?: DatabaseTestErrorCode
  message: string
}

/** One column of a table or view, as information_schema reports it. */
export interface DatabaseSchemaColumn {
  name: string
  dataType: string
  nullable: boolean
}

export interface DatabaseSchemaTable {
  /** Schema (PostgreSQL, SQL Server) or database (MySQL) of the table. */
  schema: string
  name: string
  kind: 'TABLE' | 'VIEW'
  columns: DatabaseSchemaColumn[]
}

/** Tables of a saved connection; failures are `success: false` with an `errorCode`. */
export interface DatabaseSchemaResult {
  success: boolean
  durationMs: number
  tables: DatabaseSchemaTable[]
  /** The server's column limit was reached: the list is incomplete. */
  truncated: boolean
  errorCode?: DatabaseTestErrorCode
  message: string
}

/** Error codes of a DATA_TABLE query (designer preview and runtime). */
export const DATABASE_QUERY_ERROR_CODES = [
  'INVALID_QUERY',
  'QUERY_TIMEOUT',
  'QUERY_FAILED',
  'QUERY_BUSY',
  'CONNECTION_NOT_FOUND',
  'INVALID_CONFIG',
  'AUTH_FAILED',
  'CONNECTION_REFUSED',
  'HOST_NOT_FOUND',
  'HOST_NOT_ALLOWED',
  'CONNECT_TIMEOUT',
  'DATABASE_NOT_FOUND',
  'TLS_ERROR',
  'CONNECTION_FAILED',
] as const

export type DatabaseQueryErrorCode = (typeof DATABASE_QUERY_ERROR_CODES)[number]

export type DatabaseQueryColumnType = 'number' | 'string' | 'boolean' | 'date' | 'time' | 'datetime' | 'json' | 'binary'

export interface DatabaseQueryColumn {
  /** Unique key of the column in every row. */
  key: string
  /** Column name as the database returned it. */
  name: string
  type?: DatabaseQueryColumnType
  /** Binary column: its cells are null. */
  binary?: boolean
}

export type DatabaseQueryCell = string | number | boolean | null

export interface DatabaseQueryPayload {
  query: string
  maxRows?: number
}

/** Rule of the server's SQL check that refused a query (INVALID_QUERY). */
export type DatabaseQueryInvalidReason =
  | 'EMPTY'
  | 'TOO_LONG'
  | 'UNTERMINATED'
  | 'MULTIPLE_STATEMENTS'
  | 'NOT_SELECT'
  | 'FORBIDDEN_KEYWORD'
  | 'FORBIDDEN_FUNCTION'

/** Result of a DATA_TABLE query; failures are `success: false` with an `errorCode`. */
export interface DatabaseQueryResult {
  success: boolean
  columns: DatabaseQueryColumn[]
  rows: Record<string, DatabaseQueryCell>[]
  rowCount: number
  truncated: boolean
  durationMs: number
  executedAt: string
  errorCode?: DatabaseQueryErrorCode
  message?: string
  /** Designer only: why the query was refused, or the database's message. */
  detail?: string
  /** Designer only, INVALID_QUERY: which rule refused the query. */
  invalidReason?: DatabaseQueryInvalidReason
  /** Designer only, INVALID_QUERY: the refused keyword or function. */
  invalidToken?: string
  /** Runtime only: when the server read the (possibly shared) result. */
  fetchedAt?: string
}
