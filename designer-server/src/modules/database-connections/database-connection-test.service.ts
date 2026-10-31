import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  DatabaseAdapter,
  DatabaseTestSession,
} from './adapters/database-adapter.interface';
import { DATABASE_ADAPTERS } from './adapters/database-adapters.provider';
import {
  CLEANUP_TIMEOUT_MS,
  DatabaseTestErrorCode,
  DatabaseType,
  MAX_LISTED_DATABASES,
  MAX_SCHEMA_COLUMNS,
  QUERY_TIMEOUT_MS,
  TEST_RESULT_MESSAGES,
} from './database-connections.constants';
import { ResolvedDatabaseConfig } from './database-connection-config.utils';
import {
  classifyTestError,
  PhaseTimeoutError,
} from './database-error-classifier';
import { TestConcurrencyLimiter } from './test-concurrency-limiter';
import { DatabaseSchemaTable, groupSchemaColumns } from './database-schema';

// Unref: a cleanup wait must not keep the process alive.
const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms).unref());

@Injectable()
export class DatabaseConnectionTestService {
  private readonly logger = new Logger(DatabaseConnectionTestService.name);

  constructor(
    private readonly limiter: TestConcurrencyLimiter,
    @Inject(DATABASE_ADAPTERS)
    private readonly adapters: Map<DatabaseType, DatabaseAdapter>,
  ) {}

  async run(input: {
    projectId: string;
    connectionId?: string;
    userId?: string;
    mode: 'draft' | 'saved' | 'override';
    config: ResolvedDatabaseConfig;
  }): Promise<{
    success: boolean;
    testedAt: string;
    durationMs: number;
    errorCode?: DatabaseTestErrorCode;
    message: string;
  }> {
    const testedAt = new Date().toISOString();
    const outcome = await this.runSession(input, (session) => session.ping());
    if (!outcome.ok) {
      return {
        success: false,
        testedAt,
        durationMs: outcome.durationMs,
        errorCode: outcome.errorCode,
        message: TEST_RESULT_MESSAGES[outcome.errorCode],
      };
    }
    this.logger.debug(
      `Database connection test succeeded for project ${input.projectId} in ${outcome.durationMs}ms`,
    );
    return {
      success: true,
      testedAt,
      durationMs: outcome.durationMs,
      message: TEST_RESULT_MESSAGES.SUCCESS,
    };
  }

  /**
   * Lists the databases the configured user can open. `config.databaseName`
   * (when set) is tried first, then the adapter's bootstrap databases; the
   * next one is tried only when the previous one does not exist or is denied.
   */
  async listDatabases(input: {
    projectId: string;
    connectionId?: string;
    userId?: string;
    mode: 'draft' | 'saved';
    config: ResolvedDatabaseConfig;
  }): Promise<{
    success: boolean;
    durationMs: number;
    databases: string[];
    errorCode?: DatabaseTestErrorCode;
    message: string;
  }> {
    const adapter = this.adapters.get(input.config.type);
    if (!adapter) {
      return {
        success: false,
        durationMs: 0,
        databases: [],
        errorCode: 'INVALID_CONFIG',
        message: TEST_RESULT_MESSAGES.INVALID_CONFIG,
      };
    }

    const candidates = [
      ...new Set([input.config.databaseName, ...adapter.bootstrapDatabases]),
    ].filter((name) => name !== '' || adapter.bootstrapDatabases.includes(''));

    let totalMs = 0;
    let lastError: DatabaseTestErrorCode = 'CONNECTION_FAILED';
    for (const [index, databaseName] of candidates.entries()) {
      const outcome = await this.runSession(
        { ...input, config: { ...input.config, databaseName } },
        async (session) => {
          const result = await session.query(
            adapter.listDatabasesSql,
            MAX_LISTED_DATABASES,
          );
          return result.rows
            .map((row) => (row[0] == null ? '' : String(row[0])))
            .filter((name) => name !== '');
        },
      );
      totalMs += outcome.durationMs;
      if (outcome.ok) {
        return {
          success: true,
          durationMs: totalMs,
          databases: outcome.value,
          message: TEST_RESULT_MESSAGES.SUCCESS,
        };
      }
      lastError = outcome.errorCode;
      const hasNext = index < candidates.length - 1;
      if (!hasNext || outcome.errorCode !== 'DATABASE_NOT_FOUND') break;
    }

    return {
      success: false,
      durationMs: totalMs,
      databases: [],
      errorCode: lastError,
      message: TEST_RESULT_MESSAGES[lastError],
    };
  }

  /** Reads the tables, views and columns of the configured database. */
  async readSchema(input: {
    projectId: string;
    connectionId: string;
    userId?: string;
    config: ResolvedDatabaseConfig;
  }): Promise<{
    success: boolean;
    durationMs: number;
    tables: DatabaseSchemaTable[];
    truncated: boolean;
    errorCode?: DatabaseTestErrorCode;
    message: string;
  }> {
    const adapter = this.adapters.get(input.config.type);
    if (!adapter) {
      return {
        success: false,
        durationMs: 0,
        tables: [],
        truncated: false,
        errorCode: 'INVALID_CONFIG',
        message: TEST_RESULT_MESSAGES.INVALID_CONFIG,
      };
    }
    const outcome = await this.runSession(
      { ...input, mode: 'schema' },
      (session) => session.query(adapter.schemaColumnsSql, MAX_SCHEMA_COLUMNS),
    );
    if (!outcome.ok) {
      return {
        success: false,
        durationMs: outcome.durationMs,
        tables: [],
        truncated: false,
        errorCode: outcome.errorCode,
        message: TEST_RESULT_MESSAGES[outcome.errorCode],
      };
    }
    return {
      success: true,
      durationMs: outcome.durationMs,
      tables: groupSchemaColumns(outcome.value.rows),
      truncated: outcome.value.truncated,
      message: TEST_RESULT_MESSAGES.SUCCESS,
    };
  }

  /**
   * Opens one session (connect phase, then `work` in the query phase) under
   * the concurrency limit and always closes it. Driver failures become an
   * error code; only a full limiter throws (429 DATABASE_TEST_BUSY).
   */
  private async runSession<T>(
    input: {
      projectId: string;
      connectionId?: string;
      mode: string;
      config: ResolvedDatabaseConfig;
    },
    work: (session: DatabaseTestSession) => Promise<T>,
  ): Promise<
    | { ok: true; value: T; durationMs: number }
    | { ok: false; errorCode: DatabaseTestErrorCode; durationMs: number }
  > {
    const release = this.limiter.tryAcquire(input.projectId);
    if (!release) {
      throw new HttpException(
        {
          message:
            'Too many database connection tests are running; try again later',
          code: 'DATABASE_TEST_BUSY',
        },
        429,
      );
    }

    const start = performance.now();
    const elapsed = () => Math.round(performance.now() - start);
    let session: DatabaseTestSession | undefined;
    let phase: 'connect' | 'query' = 'connect';

    const adapter = this.adapters.get(input.config.type);
    if (!adapter) {
      release();
      return { ok: false, errorCode: 'INVALID_CONFIG', durationMs: 0 };
    }

    try {
      try {
        session = adapter.createSession(input.config);
      } catch {
        return {
          ok: false,
          errorCode: 'INVALID_CONFIG',
          durationMs: elapsed(),
        };
      }

      phase = 'connect';
      await this.withDeadline(
        session.connect(),
        input.config.connectTimeoutMs,
        'CONNECT_TIMEOUT',
        session,
      );

      phase = 'query';
      const value = await this.withDeadline(
        work(session),
        QUERY_TIMEOUT_MS,
        'TEST_TIMEOUT',
        session,
      );

      return { ok: true, value, durationMs: elapsed() };
    } catch (error) {
      const durationMs = elapsed();
      const errorCode = classifyTestError(error, adapter, {
        phase,
        tlsEnabled: input.config.tlsEnabled,
      });

      this.logger.warn('Database connection test failed', {
        projectId: input.projectId,
        connectionId: input.connectionId,
        mode: input.mode,
        type: input.config.type,
        errorCode,
        durationMs,
      });

      return { ok: false, errorCode, durationMs };
    } finally {
      if (!session) {
        release();
      } else {
        await this.closeBounded(session, input);
        void this.releaseWhenClosed(session, release, input);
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
    promise.catch(() => {});

    const timeoutPromise = new Promise<never>((_, reject) => {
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
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async closeBounded(
    session: DatabaseTestSession,
    input: { projectId: string; config: ResolvedDatabaseConfig },
  ): Promise<void> {
    if (session.isClosed()) {
      return;
    }
    const cleanClose = await Promise.race([
      session.close().then(() => true),
      sleep(CLEANUP_TIMEOUT_MS).then(() => false),
    ]);

    if (!cleanClose) {
      this.logger.warn({
        projectId: input.projectId,
        type: input.config.type,
        reason: 'cleanup-timeout',
      });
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
    input: { projectId: string; config: ResolvedDatabaseConfig },
  ): Promise<void> {
    const closed = await Promise.race([
      session.whenClosed().then(() => true),
      sleep(CLEANUP_TIMEOUT_MS).then(() => false),
    ]);

    if (!closed) {
      this.logger.warn({
        projectId: input.projectId,
        type: input.config.type,
        reason: 'release-before-closed',
      });
    }

    release();
  }
}
