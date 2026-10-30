import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import {
  DatabaseAdapter,
  DatabaseTestSession,
} from '../adapters/database-adapter.interface';
import { DATABASE_ADAPTERS } from '../adapters/database-adapters.provider';
import {
  ResolvedDatabaseConfig,
  resolveConfig,
} from '../database-connection-config.utils';
import {
  CLEANUP_TIMEOUT_MS,
  DatabaseTestErrorCode,
  DatabaseType,
  QUERY_TIMEOUT_MS,
} from '../database-connections.constants';
import { DatabaseCredentialsService } from '../database-credentials.service';
import {
  classifyTestError,
  collectErrorChain,
  PhaseTimeoutError,
} from '../database-error-classifier';
import { QueryConcurrencyLimiter } from './query-concurrency-limiter';
import {
  normalizeQueryResult,
  QUERY_DEFAULT_MAX_ROWS,
  QUERY_MAX_ROWS,
  type QueryCell,
  type QueryColumn,
} from './query-result';
import {
  checkReadOnlySql,
  SQL_GUARD_MESSAGES,
  type SqlGuardReason,
} from './sql-guard';

export const DATABASE_QUERY_ERROR_CODES = [
  'INVALID_QUERY',
  'QUERY_TIMEOUT',
  'QUERY_FAILED',
  'QUERY_BUSY',
  'CONNECTION_NOT_FOUND',
  'INVALID_CONFIG',
  'AUTH_FAILED',
  'CONNECTION_REFUSED',
  'HOST_NOT_FOUND',
  'HOST_NOT_ALLOWED',
  'CONNECT_TIMEOUT',
  'DATABASE_NOT_FOUND',
  'TLS_ERROR',
  'CONNECTION_FAILED',
] as const;
export type DatabaseQueryErrorCode =
  (typeof DATABASE_QUERY_ERROR_CODES)[number];

export const QUERY_ERROR_MESSAGES: Record<DatabaseQueryErrorCode, string> = {
  INVALID_QUERY: 'The query is not a single read-only SELECT',
  QUERY_TIMEOUT: 'The query took too long and was stopped',
  QUERY_FAILED: 'The database could not run the query',
  QUERY_BUSY:
    'Too many queries are running on this connection; try again later',
  CONNECTION_NOT_FOUND:
    'The database connection of this table no longer exists',
  INVALID_CONFIG: 'The connection configuration is invalid',
  AUTH_FAILED: 'The database rejected the username or password',
  CONNECTION_REFUSED: 'The database server refused the connection',
  HOST_NOT_FOUND: 'The database host could not be found',
  HOST_NOT_ALLOWED: 'The server may not connect to this database host',
  CONNECT_TIMEOUT: 'Connection attempt timed out',
  DATABASE_NOT_FOUND: 'The database was not found or access is not allowed',
  TLS_ERROR: 'A TLS error occurred while connecting to the database',
  CONNECTION_FAILED: 'Failed to connect to the database',
};

export interface DatabaseQueryOutcome {
  success: boolean;
  columns: QueryColumn[];
  rows: Record<string, QueryCell>[];
  rowCount: number;
  truncated: boolean;
  durationMs: number;
  executedAt: string;
  errorCode?: DatabaseQueryErrorCode;
  message?: string;
  /** Designer only: why the query was refused, or the database's own message. */
  detail?: string;
  /** Designer only, INVALID_QUERY: which rule refused the query. */
  invalidReason?: SqlGuardReason;
  /** Designer only, INVALID_QUERY: the refused keyword or function. */
  invalidToken?: string;
}

export interface DatabaseQueryInput {
  projectId: string;
  connectionId: string;
  sql: string;
  maxRows?: number;
  /** Adds `detail` (database message) to failures; never for runtime viewers. */
  includeDetail?: boolean;
}

const DETAIL_MAX_LENGTH = 300;
// Unref: a cleanup wait must not keep the process alive.
const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms).unref());

/**
 * Runs DATA_TABLE queries on a project's saved database connection: SQL check,
 * read-only execution with timeouts and a row cap, JSON-safe result. One short
 * session per query (no pooled sessions survive a connection change).
 */
@Injectable()
export class DatabaseQueryService {
  private readonly logger = new Logger(DatabaseQueryService.name);
  private readonly limiter = new QueryConcurrencyLimiter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly credentials: DatabaseCredentialsService,
    @Inject(DATABASE_ADAPTERS)
    private readonly adapters: Map<DatabaseType, DatabaseAdapter>,
  ) {}

  /** Designer: a missing connection is a 404. */
  async execute(input: DatabaseQueryInput): Promise<DatabaseQueryOutcome> {
    const config = await this.savedConfig(input.projectId, input.connectionId);
    if (!config) {
      throw new NotFoundException({
        message: 'Database connection not found',
        code: 'DATABASE_CONNECTION_NOT_FOUND',
      });
    }
    return this.run(input, config);
  }

  /** Runtime: a missing connection is a failed result. */
  async executeForRuntime(
    input: DatabaseQueryInput,
  ): Promise<DatabaseQueryOutcome> {
    const config = await this.savedConfig(input.projectId, input.connectionId);
    if (!config)
      return failure('CONNECTION_NOT_FOUND', new Date().toISOString(), 0);
    return this.run({ ...input, includeDetail: false }, config);
  }

  private async savedConfig(
    projectId: string,
    connectionId: string,
  ): Promise<ResolvedDatabaseConfig | null> {
    this.credentials.assertAvailable();
    const row = await this.prisma.projectDatabaseConnection.findFirst({
      where: { id: connectionId, projectId },
      select: {
        type: true,
        host: true,
        port: true,
        databaseName: true,
        username: true,
        tlsEnabled: true,
        tlsVerifyCertificate: true,
        connectTimeoutMs: true,
        encryptedPassword: true,
        encryptionVersion: true,
      },
    });
    if (!row) return null;
    const password = this.credentials.decrypt(
      {
        encryptedPassword: row.encryptedPassword,
        encryptionVersion: row.encryptionVersion,
      },
      { projectId, connectionId },
    );
    return resolveConfig(
      {
        type: row.type as DatabaseType,
        host: row.host,
        port: row.port,
        databaseName: row.databaseName,
        username: row.username,
        tlsEnabled: row.tlsEnabled,
        tlsVerifyCertificate: row.tlsVerifyCertificate,
        connectTimeoutMs: row.connectTimeoutMs,
      },
      password,
    );
  }

  private async run(
    input: DatabaseQueryInput,
    config: ResolvedDatabaseConfig,
  ): Promise<DatabaseQueryOutcome> {
    const executedAt = new Date().toISOString();
    const maxRows = clampMaxRows(input.maxRows);

    const checked = checkReadOnlySql(input.sql, config.type);
    if (!checked.ok) {
      const outcome = failure('INVALID_QUERY', executedAt, 0);
      if (input.includeDetail) {
        outcome.detail = checked.detail
          ? `${SQL_GUARD_MESSAGES[checked.reason]}: ${checked.detail}`
          : SQL_GUARD_MESSAGES[checked.reason];
        outcome.invalidReason = checked.reason;
        if (checked.detail) outcome.invalidToken = checked.detail;
      }
      return outcome;
    }

    const adapter = this.adapters.get(config.type);
    if (!adapter) return failure('INVALID_CONFIG', executedAt, 0);

    const release = this.limiter.tryAcquire(input.connectionId);
    if (!release) return failure('QUERY_BUSY', executedAt, 0);

    const start = performance.now();
    let session: DatabaseTestSession | undefined;
    let phase: 'connect' | 'query' = 'connect';
    try {
      try {
        session = adapter.createSession(config);
      } catch {
        return failure('INVALID_CONFIG', executedAt, elapsed(start));
      }
      await this.withDeadline(
        session.connect(),
        config.connectTimeoutMs,
        'CONNECT_TIMEOUT',
        session,
      );
      phase = 'query';
      const raw = await this.withDeadline(
        session.query(checked.sql, maxRows),
        QUERY_TIMEOUT_MS,
        'TEST_TIMEOUT',
        session,
      );
      const result = normalizeQueryResult(raw);
      return {
        success: true,
        ...result,
        durationMs: elapsed(start),
        executedAt,
      };
    } catch (error) {
      const durationMs = elapsed(start);
      const errorCode = queryErrorCode(
        classifyTestError(error, adapter, {
          phase,
          tlsEnabled: config.tlsEnabled,
        }),
        phase,
      );
      this.logger.warn('Database query failed', {
        projectId: input.projectId,
        connectionId: input.connectionId,
        type: config.type,
        phase,
        errorCode,
        durationMs,
      });
      const outcome = failure(errorCode, executedAt, durationMs);
      if (input.includeDetail) {
        const message = collectErrorChain(error).find(
          (item) => item.message,
        )?.message;
        if (message) outcome.detail = message.slice(0, DETAIL_MAX_LENGTH);
      }
      return outcome;
    } finally {
      if (!session) {
        release();
      } else {
        await this.closeBounded(session);
        void this.releaseWhenClosed(session, release);
      }
    }
  }

  private async withDeadline<T>(
    promise: Promise<T>,
    ms: number,
    code: 'CONNECT_TIMEOUT' | 'TEST_TIMEOUT',
    session: DatabaseTestSession,
  ): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    promise.catch(() => undefined);
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        try {
          session.destroy();
        } catch {
          // ignore
        }
        reject(new PhaseTimeoutError(code));
      }, ms);
    });
    try {
      return await Promise.race([promise, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async closeBounded(session: DatabaseTestSession): Promise<void> {
    if (!session.isClosed()) {
      await Promise.race([
        session.close().catch(() => undefined),
        sleep(CLEANUP_TIMEOUT_MS),
      ]);
    }
    try {
      session.destroy();
    } catch {
      // ignore
    }
  }

  private async releaseWhenClosed(
    session: DatabaseTestSession,
    release: () => void,
  ): Promise<void> {
    await Promise.race([session.whenClosed(), sleep(CLEANUP_TIMEOUT_MS)]);
    release();
  }
}

export function clampMaxRows(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1)
    return QUERY_DEFAULT_MAX_ROWS;
  return Math.min(value, QUERY_MAX_ROWS);
}

/** Connection test codes, seen from a query: timeouts and generic failures of the query phase are query errors. */
export function queryErrorCode(
  code: DatabaseTestErrorCode,
  phase: 'connect' | 'query',
): DatabaseQueryErrorCode {
  if (code === 'TEST_TIMEOUT') return 'QUERY_TIMEOUT';
  if (phase === 'query' && code === 'CONNECTION_FAILED') return 'QUERY_FAILED';
  return code;
}

function failure(
  errorCode: DatabaseQueryErrorCode,
  executedAt: string,
  durationMs: number,
): DatabaseQueryOutcome {
  return {
    success: false,
    columns: [],
    rows: [],
    rowCount: 0,
    truncated: false,
    durationMs,
    executedAt,
    errorCode,
    message: QUERY_ERROR_MESSAGES[errorCode],
  };
}

function elapsed(start: number): number {
  return Math.round(performance.now() - start);
}
