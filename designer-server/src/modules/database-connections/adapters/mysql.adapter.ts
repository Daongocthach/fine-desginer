import * as net from 'node:net';
import mysql, { Connection, type FieldPacket } from 'mysql2';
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

/** Generic column type by MySQL protocol type code. */
const MYSQL_COLUMN_TYPES: Record<number, string> = {
  0: 'number',
  1: 'number',
  2: 'number',
  3: 'number',
  4: 'number',
  5: 'number',
  8: 'number',
  9: 'number',
  13: 'number',
  246: 'number',
  7: 'datetime',
  12: 'datetime',
  10: 'date',
  14: 'date',
  11: 'time',
  15: 'string',
  247: 'string',
  248: 'string',
  253: 'string',
  254: 'string',
  245: 'json',
};

class MySqlTestSession extends BaseTestSession {
  private readonly conn: Connection;
  private readonly rawSocket: net.Socket | undefined;
  private connError: unknown = null;
  private connected = false;

  constructor(config: ResolvedDatabaseConfig) {
    super();

    const isIp = net.isIP(config.host) !== 0;
    this.conn = mysql.createConnection({
      host: config.host,
      port: config.port,
      user: config.username,
      password: config.password,
      // Empty: log in without a default database (listing databases).
      database: config.databaseName || undefined,
      ssl: config.tlsEnabled
        ? {
            rejectUnauthorized: config.tlsVerifyCertificate,
            verifyIdentity: config.tlsVerifyCertificate && !isIp,
          }
        : undefined,
      connectTimeout: config.connectTimeoutMs + DRIVER_TIMEOUT_GRACE_MS,
      enableKeepAlive: false,
      multipleStatements: false,
      // JSON-safe values: big numbers and dates stay as MySQL text.
      supportBigNumbers: true,
      bigNumberStrings: true,
      dateStrings: true,
      flags: ['-LOCAL_FILES'],
    });

    const curStream = (this.conn as unknown as { stream?: net.Socket }).stream;
    this.rawSocket = curStream;

    if (this.rawSocket) {
      this.rawSocket.once('close', () => this.markClosed());
    }

    this.conn.on('error', (err) => {
      this.connError = err;
    });

    this.conn.on('end', () => {
      this.ended = true;
    });
  }

  connect(): Promise<void> {
    if (this.connError) return Promise.reject(this.connError);
    return new Promise<void>((resolve, reject) => {
      this.conn.connect((err) => {
        if (err) {
          return reject(err);
        }
        this.connected = true;
        if (this.aborted) {
          this.destroy();
        }
        resolve();
      });
    });
  }

  ping(): Promise<void> {
    if (this.connError) return Promise.reject(this.connError);
    return new Promise<void>((resolve, reject) => {
      this.conn.query({ sql: TEST_QUERY, timeout: QUERY_TIMEOUT_MS }, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
  }

  async query(sql: string, maxRows: number): Promise<RawQueryResult> {
    if (this.connError) throw this.connError;
    await new Promise<void>((resolve, reject) => {
      this.conn.query(
        { sql: 'START TRANSACTION READ ONLY', timeout: QUERY_TIMEOUT_MS },
        (err) => (err ? reject(err) : resolve()),
      );
    });
    return new Promise<RawQueryResult>((resolve, reject) => {
      const rows: unknown[][] = [];
      let fields: FieldPacket[] = [];
      let settled = false;
      const finish = (truncated: boolean) => {
        if (settled) return;
        settled = true;
        resolve({
          columns: fields.map((field) => ({
            name: field.name,
            type:
              field.type === undefined
                ? undefined
                : MYSQL_COLUMN_TYPES[field.type],
          })),
          rows,
          truncated,
        });
      };
      const query = this.conn.query({
        sql,
        timeout: QUERY_TIMEOUT_MS,
        rowsAsArray: true,
      });
      query
        .on('fields', (packets: FieldPacket[]) => {
          fields = packets;
        })
        .on('result', (row: unknown) => {
          if (settled) return;
          if (rows.length < maxRows) {
            rows.push(row as unknown[]);
            return;
          }
          // One row more than allowed: stop reading. The session is dropped,
          // which also ends the read-only transaction.
          finish(true);
          this.destroy();
        })
        .on('error', (err: Error) => {
          if (settled) return;
          settled = true;
          reject(err);
        })
        .on('end', () => finish(false));
    });
  }

  close(): Promise<void> {
    if (this.isClosed()) return Promise.resolve();
    if (!this.connected) {
      this.destroy();
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.conn.end(() => resolve());
    });
  }

  destroy(): void {
    this.aborted = true;
    this.ended = true;

    try {
      (this.conn as unknown as { close?: () => void }).close?.();
    } catch {
      // ignore
    }

    const curStream = (this.conn as unknown as { stream?: net.Socket }).stream;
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

export class MySqlAdapter implements DatabaseAdapter {
  readonly type = 'MYSQL' as const;
  readonly bootstrapDatabases = [''];
  readonly listDatabasesSql =
    "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME NOT IN ('mysql', 'information_schema', 'performance_schema', 'sys') ORDER BY SCHEMA_NAME";
  readonly schemaColumnsSql =
    'SELECT c.TABLE_SCHEMA, c.TABLE_NAME, t.TABLE_TYPE, c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE FROM information_schema.COLUMNS c JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME WHERE c.TABLE_SCHEMA = DATABASE() ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION';

  createSession(config: ResolvedDatabaseConfig): DatabaseTestSession {
    return new MySqlTestSession(config);
  }

  classifyDriverError(
    error: ErrorLike,
    _context: { phase: 'connect' | 'query'; tlsEnabled: boolean },
  ):
    | 'AUTH_FAILED'
    | 'DATABASE_NOT_FOUND'
    | 'CONNECT_TIMEOUT'
    | 'TEST_TIMEOUT'
    | 'TLS_ERROR'
    | undefined {
    const code = String(error.code ?? '');
    const errno = Number(error.errno ?? 0);

    if (code === 'ER_ACCESS_DENIED_ERROR' || errno === 1045) {
      return 'AUTH_FAILED';
    }
    if (
      code === 'ER_BAD_DB_ERROR' ||
      errno === 1049 ||
      code === 'ER_DBACCESS_DENIED_ERROR' ||
      errno === 1044
    ) {
      return 'DATABASE_NOT_FOUND';
    }
    if (code === 'HANDSHAKE_NO_SSL_SUPPORT') {
      return 'TLS_ERROR';
    }
    if (code === 'ETIMEDOUT') {
      return 'CONNECT_TIMEOUT';
    }
    if (code === 'PROTOCOL_SEQUENCE_TIMEOUT') {
      return 'TEST_TIMEOUT';
    }
    return undefined;
  }
}
