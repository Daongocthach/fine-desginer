import * as net from 'node:net';
import { Connection, Request } from 'tedious';
import {
  DRIVER_TIMEOUT_GRACE_MS,
  QUERY_TIMEOUT_MS,
  TEST_QUERY,
} from '../database-connections.constants';
import { ResolvedDatabaseConfig } from '../database-connection-config.utils';
import type { RawQueryResult } from '../query/query-result';
import { BaseTestSession } from './base-test-session';
import {
  DatabaseAdapter,
  DatabaseTestSession,
  ErrorLike,
} from './database-adapter.interface';

/** Generic column type by tedious data type name. */
const SQL_SERVER_COLUMN_TYPES: Record<string, string> = {
  TinyInt: 'number',
  SmallInt: 'number',
  Int: 'number',
  IntN: 'number',
  BigInt: 'number',
  Float: 'number',
  FloatN: 'number',
  Real: 'number',
  Decimal: 'number',
  DecimalN: 'number',
  Numeric: 'number',
  NumericN: 'number',
  Money: 'number',
  MoneyN: 'number',
  SmallMoney: 'number',
  Bit: 'boolean',
  BitN: 'boolean',
  Date: 'date',
  Time: 'time',
  DateTime: 'datetime',
  DateTimeN: 'datetime',
  DateTime2: 'datetime',
  DateTimeOffset: 'datetime',
  SmallDateTime: 'datetime',
  Char: 'string',
  NChar: 'string',
  VarChar: 'string',
  NVarChar: 'string',
  Text: 'string',
  NText: 'string',
  UniqueIdentifier: 'string',
  Xml: 'string',
  Binary: 'binary',
  VarBinary: 'binary',
  Image: 'binary',
};

interface ColumnMetadataLike {
  colName: string;
  type?: { name?: string };
}

class SqlServerTestSession extends BaseTestSession {
  private readonly connection: Connection;
  private readonly serverErrorNumbers: number[] = [];
  private endEmitted = false;
  private socketClosed = false;
  private trackedSocket: net.Socket | undefined;
  private connError: unknown = null;

  constructor(config: ResolvedDatabaseConfig) {
    super();

    this.connection = new Connection({
      server: config.host,
      authentication: {
        type: 'default',
        options: {
          userName: config.username,
          password: config.password,
        },
      },
      options: {
        port: config.port,
        database: config.databaseName,
        encrypt: config.tlsEnabled,
        trustServerCertificate: config.tlsEnabled
          ? !config.tlsVerifyCertificate
          : false,
        connectTimeout: config.connectTimeoutMs + DRIVER_TIMEOUT_GRACE_MS,
        requestTimeout: QUERY_TIMEOUT_MS,
        cancelTimeout: 1000,
        maxRetriesOnTransientErrors: 0,
        appName: 'FINE Designer connection test',
      },
    });

    this.connection.on('error', (err) => {
      this.connError = err;
    });

    this.connection.on('errorMessage', (token: { number?: number }) => {
      if (typeof token.number === 'number') {
        this.serverErrorNumbers.push(token.number);
      }
    });

    this.connection.once('end', () => {
      this.ended = true;
      this.endEmitted = true;
      this.trackSocket();
      this.maybeMarkClosed();
    });

    this.connection.on('connect', (err) => {
      this.trackSocket();
      if (!err && this.aborted) {
        try {
          this.connection.close();
        } catch {
          // ignore
        }
      }
    });
  }

  private trackSocket(): void {
    const s = (this.connection as unknown as { socket?: net.Socket }).socket;
    if (!s || this.trackedSocket === s) return;
    this.trackedSocket = s;
    this.socketClosed = false;
    if (s.closed) {
      this.socketClosed = true;
    } else {
      s.once('close', () => {
        this.socketClosed = true;
        this.maybeMarkClosed();
      });
    }
  }

  private maybeMarkClosed(): void {
    const s = (this.connection as unknown as { socket?: net.Socket }).socket;
    if (this.endEmitted && (!s || this.socketClosed)) {
      this.markClosed();
    }
  }

  override whenClosed(): Promise<void> {
    this.trackSocket();
    this.maybeMarkClosed();
    return this.closedPromise;
  }

  connect(): Promise<void> {
    if (this.connError) return Promise.reject(this.connError);
    return new Promise<void>((resolve, reject) => {
      this.connection.connect((err) => {
        if (!err) return resolve();
        reject(
          Object.assign(new Error('SQL Server connection failed'), {
            code: (err as { code?: string }).code,
            serverErrorNumbers: [...this.serverErrorNumbers],
            cause: err,
          }),
        );
      });
    });
  }

  ping(): Promise<void> {
    if (this.connError) return Promise.reject(this.connError);
    return new Promise<void>((resolve, reject) => {
      const request = new Request(TEST_QUERY, (err) => {
        if (err) return reject(err);
        resolve();
      });
      this.connection.execSql(request);
    });
  }

  /**
   * SQL Server has no read-only transaction: the query runs in a transaction
   * that is always rolled back, and the connection's user should only have
   * read permissions. Only the first result set is read.
   */
  async query(sql: string, maxRows: number): Promise<RawQueryResult> {
    if (this.connError) throw this.connError;
    await new Promise<void>((resolve, reject) => {
      this.connection.beginTransaction(
        (err) => (err ? reject(err) : resolve()),
        'fine_data_table',
      );
    });
    try {
      return await new Promise<RawQueryResult>((resolve, reject) => {
        const rows: unknown[][] = [];
        let columns: RawQueryResult['columns'] = [];
        let resultSets = 0;
        let truncated = false;
        const request = new Request(sql, (err) => {
          if (
            err &&
            !(truncated && (err as { code?: string }).code === 'ECANCEL')
          ) {
            return reject(err);
          }
          resolve({ columns, rows, truncated });
        });
        request.on('columnMetadata', (metadata: unknown) => {
          resultSets++;
          if (resultSets > 1) return;
          const list = (
            Array.isArray(metadata)
              ? metadata
              : Object.values(metadata as object)
          ) as ColumnMetadataLike[];
          columns = list.map((column) => ({
            name: column.colName,
            type: column.type?.name
              ? SQL_SERVER_COLUMN_TYPES[column.type.name]
              : undefined,
          }));
        });
        request.on('row', (values: Array<{ value: unknown }>) => {
          if (truncated || resultSets > 1) return;
          if (rows.length < maxRows) {
            rows.push(values.map((column) => column.value));
            return;
          }
          truncated = true;
          this.connection.cancel();
        });
        this.connection.execSql(request);
      });
    } finally {
      // Bounded: a destroyed connection may never call back.
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1000);
        try {
          this.connection.rollbackTransaction(() => {
            clearTimeout(timer);
            resolve();
          });
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    }
  }

  close(): Promise<void> {
    if (this.isClosed()) return Promise.resolve();
    this.trackSocket();
    return new Promise<void>((resolve) => {
      this.connection.once('end', () => resolve());
      try {
        this.connection.close();
      } catch {
        resolve();
      }
    });
  }

  destroy(): void {
    this.trackSocket();
    this.aborted = true;
    this.ended = true;

    try {
      this.connection.close();
    } catch {
      // ignore
    }

    const s = (this.connection as unknown as { socket?: net.Socket }).socket;
    if (s && !s.destroyed) {
      try {
        s.destroy();
      } catch {
        // ignore
      }
    }
  }
}

export class SqlServerAdapter implements DatabaseAdapter {
  readonly type = 'SQL_SERVER' as const;
  readonly bootstrapDatabases = ['master'];
  /** database_id > 4 skips master, tempdb, model and msdb; state 0 = ONLINE. */
  readonly listDatabasesSql =
    'SELECT name FROM sys.databases WHERE database_id > 4 AND state = 0 AND HAS_DBACCESS(name) = 1 ORDER BY name';
  readonly schemaColumnsSql =
    "SELECT c.TABLE_SCHEMA, c.TABLE_NAME, t.TABLE_TYPE, c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS c JOIN INFORMATION_SCHEMA.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME WHERE c.TABLE_SCHEMA NOT IN ('sys', 'INFORMATION_SCHEMA') ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION";

  createSession(config: ResolvedDatabaseConfig): DatabaseTestSession {
    return new SqlServerTestSession(config);
  }

  classifyDriverError(
    error: ErrorLike,
    context: { phase: 'connect' | 'query'; tlsEnabled: boolean },
  ):
    | 'AUTH_FAILED'
    | 'DATABASE_NOT_FOUND'
    | 'CONNECT_TIMEOUT'
    | 'TEST_TIMEOUT'
    | 'TLS_ERROR'
    | 'CONNECTION_FAILED'
    | undefined {
    const code = String(error.code ?? '');
    if (code === 'EENCRYPT') {
      return 'TLS_ERROR';
    }
    if (code === 'ETIMEOUT') {
      return context.phase === 'connect' ? 'CONNECT_TIMEOUT' : 'TEST_TIMEOUT';
    }

    if (code === 'ELOGIN') {
      const nums = error.serverErrorNumbers ?? [];
      if (nums.includes(4060)) {
        return 'DATABASE_NOT_FOUND';
      }
      if (nums.some((n) => [18456, 18452, 18486, 18487, 18488].includes(n))) {
        return 'AUTH_FAILED';
      }
      if (nums.length === 0) {
        return 'AUTH_FAILED';
      }
      return 'CONNECTION_FAILED';
    }

    return undefined;
  }
}
