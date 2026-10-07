import * as net from 'node:net';
import { Duplex } from 'node:stream';
import { Client } from 'pg';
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
    });

    const conn = (this.client as unknown as { connection?: { stream?: Duplex } })
      .connection;
    this.rawSocket = conn?.stream as net.Socket | undefined;

    if (this.rawSocket) {
      this.rawSocket.once('close', () => this.markClosed());
    }

    this.client.on('error', (err) => {
      this.clientError = err;
    });

    if (conn) {
      (conn as unknown as { once: (ev: string, cb: () => void) => void }).once?.(
        'end',
        () => {
          this.ended = true;
        },
      );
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

  createSession(config: ResolvedDatabaseConfig): DatabaseTestSession {
    return new PostgresTestSession(config);
  }

  classifyDriverError(
    error: ErrorLike,
    _context: { phase: 'connect' | 'query'; tlsEnabled: boolean },
  ): 'AUTH_FAILED' | 'DATABASE_NOT_FOUND' | 'TEST_TIMEOUT' | 'TLS_ERROR' | undefined {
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
