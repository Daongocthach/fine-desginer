import {
  DatabaseTestErrorCode,
  DatabaseType,
} from '../database-connections.constants';
import { ResolvedDatabaseConfig } from '../database-connection-config.utils';
import type { RawQueryResult } from '../query/query-result';

export interface DatabaseTestSession {
  connect(): Promise<void>;
  ping(): Promise<void>;
  /**
   * Runs one already validated SELECT read-only (read-only transaction, or a
   * transaction rolled back on SQL Server) and reads at most `maxRows` rows;
   * `truncated` tells whether more were available.
   */
  query(sql: string, maxRows: number): Promise<RawQueryResult>;
  close(): Promise<void>;
  destroy(): void;
  isClosed(): boolean;
  whenClosed(): Promise<void>;
}

export interface ErrorLike {
  name?: string;
  code?: string | number;
  errno?: number;
  number?: number;
  sqlState?: string;
  message?: string;
  serverErrorNumbers?: number[];
}

export interface DatabaseAdapter {
  readonly type: DatabaseType;
  /**
   * Databases to log in to, in order, when listing the server's databases
   * before one is chosen ('' = no database, where the driver allows it).
   */
  readonly bootstrapDatabases: readonly string[];
  /** Read-only SELECT whose first column is the name of each database the user can open. */
  readonly listDatabasesSql: string;
  /**
   * Read-only SELECT over the columns of the connection's database, ordered by
   * table then column position: schema, table, table type, column, data type,
   * is_nullable ('YES'/'NO').
   */
  readonly schemaColumnsSql: string;
  createSession(config: ResolvedDatabaseConfig): DatabaseTestSession;
  classifyDriverError(
    error: ErrorLike,
    context: { phase: 'connect' | 'query'; tlsEnabled: boolean },
  ): DatabaseTestErrorCode | undefined;
}
