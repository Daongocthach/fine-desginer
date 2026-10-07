export const DATABASE_TYPES = ['POSTGRESQL', 'MYSQL', 'SQL_SERVER'] as const
export type DatabaseType = (typeof DATABASE_TYPES)[number]

export type DatabaseTestStatus = 'SUCCESS' | 'FAILED'

export const DATABASE_TEST_ERROR_CODES = [
  'INVALID_CONFIG',
  'AUTH_FAILED',
  'CONNECTION_REFUSED',
  'HOST_NOT_FOUND',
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
