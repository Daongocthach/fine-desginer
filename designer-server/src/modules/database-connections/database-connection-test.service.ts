import {
  HttpException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  DatabaseAdapter,
  DatabaseTestSession,
} from './adapters/database-adapter.interface';
import { DATABASE_ADAPTERS } from './adapters/database-adapters.provider';
import {
  CLEANUP_TIMEOUT_MS,
  DatabaseTestErrorCode,
  DatabaseType,
  QUERY_TIMEOUT_MS,
  TEST_RESULT_MESSAGES,
} from './database-connections.constants';
import { ResolvedDatabaseConfig } from './database-connection-config.utils';
import {
  classifyTestError,
  PhaseTimeoutError,
} from './database-error-classifier';
import { TestConcurrencyLimiter } from './test-concurrency-limiter';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
    const release = this.limiter.tryAcquire(input.projectId);
    if (!release) {
      throw new HttpException(
        {
          message: 'Too many database connection tests are running; try again later',
          code: 'DATABASE_TEST_BUSY',
        },
        429,
      );
    }

    const testedAt = new Date().toISOString();
    const start = performance.now();
    let session: DatabaseTestSession | undefined;
    let phase: 'connect' | 'query' = 'connect';

    const adapter = this.adapters.get(input.config.type);
    if (!adapter) {
      release();
      return {
        success: false,
        testedAt,
        durationMs: 0,
        errorCode: 'INVALID_CONFIG',
        message: TEST_RESULT_MESSAGES.INVALID_CONFIG,
      };
    }

    try {
      try {
        session = adapter.createSession(input.config);
      } catch {
        return {
          success: false,
          testedAt,
          durationMs: Math.round(performance.now() - start),
          errorCode: 'INVALID_CONFIG',
          message: TEST_RESULT_MESSAGES.INVALID_CONFIG,
        };
      }

      // Phase 1: Connect
      phase = 'connect';
      await this.withDeadline(
        session.connect(),
        input.config.connectTimeoutMs,
        'CONNECT_TIMEOUT',
        session,
      );

      // Phase 2: Ping / Query
      phase = 'query';
      await this.withDeadline(
        session.ping(),
        QUERY_TIMEOUT_MS,
        'TEST_TIMEOUT',
        session,
      );

      const durationMs = Math.round(performance.now() - start);
      this.logger.debug(
        `Database connection test succeeded for project ${input.projectId} in ${durationMs}ms`,
      );

      return {
        success: true,
        testedAt,
        durationMs,
        message: TEST_RESULT_MESSAGES.SUCCESS,
      };
    } catch (error) {
      const durationMs = Math.round(performance.now() - start);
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

      return {
        success: false,
        testedAt,
        durationMs,
        errorCode,
        message: TEST_RESULT_MESSAGES[errorCode],
      };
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
