import * as net from 'node:net';
import mysql, { Connection } from 'mysql2';
import {
  DRIVER_TIMEOUT_GRACE_MS,
  QUERY_TIMEOUT_MS,
  TEST_QUERY,
} from '../database-connections.constants';
import { ResolvedDatabaseConfig } from '../database-connection-config.utils';
import { BaseTestSession } from './base-test-session';
import {
  DatabaseAdapter,
  DatabaseTestSession,
  ErrorLike,
} from './database-adapter.interface';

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
      database: config.databaseName,
      ssl: config.tlsEnabled
        ? {
            rejectUnauthorized: config.tlsVerifyCertificate,
            verifyIdentity: config.tlsVerifyCertificate && !isIp,
          }
        : undefined,
      connectTimeout: config.connectTimeoutMs + DRIVER_TIMEOUT_GRACE_MS,
      enableKeepAlive: false,
      multipleStatements: false,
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
      this.conn.query(
        { sql: TEST_QUERY, timeout: QUERY_TIMEOUT_MS },
        (err) => {
          if (err) return reject(err);
          resolve();
        },
      );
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
