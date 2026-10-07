import * as net from 'node:net';
import { Connection, Request } from 'tedious';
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
      if (
        nums.some((n) =>
          [18456, 18452, 18486, 18487, 18488].includes(n),
        )
      ) {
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
