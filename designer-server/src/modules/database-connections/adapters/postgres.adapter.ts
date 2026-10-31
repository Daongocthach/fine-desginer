import * as net from 'node:net';
import { Duplex } from 'node:stream';
import { Client, types, type QueryConfig } from 'pg';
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

/** Date/time types stay as PostgreSQL text: no time zone conversion on the server. */
const TEXT_TYPE_OIDS = new Set([1082, 1083, 1114, 1184, 1266]);

/** Generic column type by type OID (see pg_type). */
const PG_COLUMN_TYPES: Record<number, string> = {
  16: 'boolean',
  20: 'number',
  21: 'number',
  23: 'number',
  26: 'number',
  700: 'number',
  701: 'number',
  1700: 'number',
  790: 'number',
  18: 'string',
  19: 'string',
  25: 'string',
  1042: 'string',
  1043: 'string',
  2950: 'string',
  1082: 'date',
  1083: 'time',
  1266: 'time',
  1114: 'datetime',
  1184: 'datetime',
  114: 'json',
  3802: 'json',
  17: 'binary',
};

/** Cursor name of the DATA_TABLE query inside its read-only transaction. */
const QUERY_CURSOR = 'fine_data_table';

class PostgresTestSession extends BaseTestSession {
  private readonly client: Client;
  private readonly rawSocket: net.Socket | undefined;
  private clientError: unknown = null;

  constructor(config: ResolvedDatabaseConfig) {
    super();
    this.client = new Client({
      host: config.host,
      port: config.port,
      database: config.databaseName,
      user: config.username,
      password: config.password,
      ssl: config.tlsEnabled
        ? { rejectUnauthorized: config.tlsVerifyCertificate }
        : false,
      connectionTimeoutMillis:
        config.connectTimeoutMs + DRIVER_TIMEOUT_GRACE_MS,
      query_timeout: QUERY_TIMEOUT_MS,
      statement_timeout: QUERY_TIMEOUT_MS,
      application_name: 'FINE Designer connection test',
      keepAlive: false,
      types: {
        getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
          TEXT_TYPE_OIDS.has(oid)
            ? (value: string) => value
            : types.getTypeParser(oid, format)) as typeof types.getTypeParser,
      },
    });

    const conn = (
      this.client as unknown as { connection?: { stream?: Duplex } }
    ).connection;
    this.rawSocket = conn?.stream as net.Socket | undefined;

    if (this.rawSocket) {
      this.rawSocket.once('close', () => this.markClosed());
    }

    this.client.on('error', (err) => {
      this.clientError = err;
    });

    if (conn) {
      (
        conn as unknown as { once: (ev: string, cb: () => void) => void }
      ).once?.('end', () => {
        this.ended = true;
      });
    }
  }

  async connect(): Promise<void> {
    if (this.clientError) throw this.clientError;
    try {
      await this.client.connect();
    } finally {
      if (this.aborted) {
        this.destroy();
      }
    }
  }

  async ping(): Promise<void> {
    if (this.clientError) throw this.clientError;
    await this.client.query(TEST_QUERY);
  }

  async query(sql: string, maxRows: number): Promise<RawQueryResult> {
    if (this.clientError) throw this.clientError;
    await this.client.query('BEGIN READ ONLY');
    try {
      // A cursor only accepts SELECT/VALUES (no data-modifying WITH), and the
      // extended protocol refuses more than one statement.
      await this.client.query({
        text: `DECLARE ${QUERY_CURSOR} NO SCROLL CURSOR FOR ${sql}`,
        queryMode: 'extended',
      } as QueryConfig);
      const result = await this.client.query({
        text: `FETCH FORWARD ${maxRows + 1} FROM ${QUERY_CURSOR}`,
        rowMode: 'array',
      });
      const rows = result.rows as unknown[][];
      return {
        columns: result.fields.map((field) => ({
          name: field.name,
          type: PG_COLUMN_TYPES[field.dataTypeID],
        })),
        rows: rows.slice(0, maxRows),
        truncated: rows.length > maxRows,
      };
    } finally {
      await this.client.query('ROLLBACK').catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    if (this.isClosed()) return;
    try {
      await this.client.end();
    } catch {
      // ignore close errors
    }
  }

  destroy(): void {
    this.aborted = true;
    this.ended = true;

    const curStream = (
      this.client as unknown as { connection?: { stream?: Duplex } }
    ).connection?.stream as net.Socket | undefined;

    for (const s of new Set([curStream, this.rawSocket])) {
      if (s && !s.destroyed) {
        try {
          s.destroy();
        } catch {
          // ignore
        }
      }
    }
  }
}

export class PostgresAdapter implements DatabaseAdapter {
  readonly type = 'POSTGRESQL' as const;
  readonly bootstrapDatabases = ['postgres', 'template1'];
  readonly listDatabasesSql =
    "SELECT datname FROM pg_database WHERE NOT datistemplate AND datallowconn AND has_database_privilege(datname, 'CONNECT') ORDER BY datname";
  readonly schemaColumnsSql =
    "SELECT c.table_schema, c.table_name, t.table_type, c.column_name, c.data_type, c.is_nullable FROM information_schema.columns c JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema') AND c.table_schema NOT LIKE 'pg_toast%' ORDER BY c.table_schema, c.table_name, c.ordinal_position";

  createSession(config: ResolvedDatabaseConfig): DatabaseTestSession {
    return new PostgresTestSession(config);
  }

  classifyDriverError(
    error: ErrorLike,
    _context: { phase: 'connect' | 'query'; tlsEnabled: boolean },
  ):
    | 'AUTH_FAILED'
    | 'DATABASE_NOT_FOUND'
    | 'TEST_TIMEOUT'
    | 'TLS_ERROR'
    | undefined {
    const code = String(error.code ?? error.sqlState ?? '');
    if (code === '28P01' || code === '28000') {
      return 'AUTH_FAILED';
    }
    if (code === '3D000') {
      return 'DATABASE_NOT_FOUND';
    }
    if (code === '57014') {
      return 'TEST_TIMEOUT';
    }
    if (
      error.message &&
      error.message.includes('The server does not support SSL connections')
    ) {
      return 'TLS_ERROR';
    }
    return undefined;
  }
}
