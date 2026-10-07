import { DATABASE_TYPES, DatabaseType } from '../types'

export { DATABASE_TYPES }

export const DATABASE_TYPE_LABELS: Record<DatabaseType, string> = {
  POSTGRESQL: 'PostgreSQL',
  MYSQL: 'MySQL',
  SQL_SERVER: 'SQL Server',
}

export const DEFAULT_DATABASE_PORTS: Record<DatabaseType, number> = {
  POSTGRESQL: 5432,
  MYSQL: 3306,
  SQL_SERVER: 1433,
}

export const DATABASE_CONNECTION_LIMITS = {
  name: 150,
  host: 253,
  databaseName: 128,
  username: 128,
  password: 512,
  search: 200,
} as const

export const CONNECT_TIMEOUT_SECONDS = {
  min: 1,
  max: 60,
  default: 10,
} as const

export const DATABASE_CONNECTIONS_PAGE_SIZE = 20
export const SEARCH_DEBOUNCE_MS = 300
