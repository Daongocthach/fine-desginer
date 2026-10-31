export const DATABASE_TYPES = ['POSTGRESQL', 'MYSQL', 'SQL_SERVER'] as const;
export type DatabaseType = (typeof DATABASE_TYPES)[number];

export const DEFAULT_DATABASE_PORTS: Record<DatabaseType, number> = {
  POSTGRESQL: 5432,
  MYSQL: 3306,
  SQL_SERVER: 1433,
};

export const DEFAULT_TLS_ENABLED = false;
export const DEFAULT_TLS_VERIFY_CERTIFICATE = true;
export const DEFAULT_CONNECT_TIMEOUT_MS = 10000;

export const QUERY_TIMEOUT_MS = 5000;
export const CLEANUP_TIMEOUT_MS = 5000;
export const DRIVER_TIMEOUT_GRACE_MS = 1000;
export const MAX_CONCURRENT_TESTS = 8;
export const MAX_CONCURRENT_TESTS_PER_PROJECT = 2;
export const TEST_QUERY = 'SELECT 1';
/** Upper bound of the database list returned to the connection form. */
export const MAX_LISTED_DATABASES = 1000;
/** Upper bound of columns read when browsing a connection's tables. */
export const MAX_SCHEMA_COLUMNS = 20000;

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
] as const;

export type DatabaseTestErrorCode = (typeof DATABASE_TEST_ERROR_CODES)[number];

export const TEST_RESULT_MESSAGES: Record<
  DatabaseTestErrorCode | 'SUCCESS',
  string
> = {
  SUCCESS: 'Connection succeeded',
  INVALID_CONFIG: 'The connection configuration is invalid',
  AUTH_FAILED: 'The database rejected the username or password',
  CONNECTION_REFUSED: 'The database server refused the connection',
  HOST_NOT_FOUND: 'The database host could not be found',
  HOST_NOT_ALLOWED: 'The server may not connect to this database host',
  CONNECT_TIMEOUT: 'Connection attempt timed out',
  DATABASE_NOT_FOUND: 'The database was not found or access is not allowed',
  TLS_ERROR: 'A TLS error occurred while connecting to the database',
  TEST_TIMEOUT: 'The connection test timed out',
  CONNECTION_FAILED: 'Failed to connect to the database',
};

export const CONNECTION_NAME_MAX_LENGTH = 150;
export const CONNECTION_HOST_MAX_LENGTH = 253;
export const DATABASE_NAME_MAX_LENGTH = 128;
export const DATABASE_USERNAME_MAX_LENGTH = 128;
export const DATABASE_PASSWORD_MAX_LENGTH = 512;
export const DATABASE_SEARCH_MAX_LENGTH = 200;

export const PUBLIC_CONNECTION_SELECT = {
  id: true,
  projectId: true,
  name: true,
  type: true,
  host: true,
  port: true,
  databaseName: true,
  username: true,
  tlsEnabled: true,
  tlsVerifyCertificate: true,
  connectTimeoutMs: true,
  lastTestStatus: true,
  lastTestedAt: true,
  lastTestDurationMs: true,
  lastTestErrorCode: true,
  createdAt: true,
  updatedAt: true,
} as const;
