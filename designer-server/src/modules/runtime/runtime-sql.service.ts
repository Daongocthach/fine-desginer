import {
  BadRequestException,
  Injectable,
  Optional,
  RequestTimeoutException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Worker } from 'node:worker_threads';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { AuditService } from '../audit/audit.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import {
  RuntimeSchemaDto,
  RuntimeSqlRequestDto,
  type RuntimeSqlResponseDto,
} from './dto/runtime-sql.dto';
import { guardSql } from './runtime-sql-guard';
import { RuntimeSqlParseError, tokenizeSql } from './runtime-sql-tokenizer';
import {
  runtimeSqlWorker,
  type RuntimeSqlWorkerInput,
  type RuntimeSqlWorkerReply,
} from './runtime-sql.worker';
import { quoteIdentifier, SECRET_COLUMN } from './runtime-sql.utils';

export const RUNTIME_SQL_TIMEOUT_MS = 10_000;
@Injectable()
export class RuntimeSqlService {
  constructor(
    private readonly store: RuntimeStoreService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async schema(projectId: string): Promise<RuntimeSchemaDto> {
    const release = await this.store.acquire(projectId);
    try {
      if (!this.store.exists(projectId)) return { tables: [] };
      const db = this.store.connection(projectId);
      return {
        tables: db
          .prepare(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name",
          )
          .all()
          .map((row) => {
            const name = String(row.name);
            return {
              name,
              rowCount: Number(
                db
                  .prepare(`SELECT count(*) AS n FROM ${quoteIdentifier(name)}`)
                  .get()!.n,
              ),
              columns: db
                .prepare(`PRAGMA table_xinfo(${quoteIdentifier(name)})`)
                .all()
                .filter((c) => c.hidden !== 1)
                .map((c) => ({
                  name: String(c.name),
                  type: String(c.type),
                  notNull: Boolean(c.notnull),
                  primaryKey: Number(c.pk) > 0,
                  defaultValue:
                    c.dflt_value === null
                      ? null
                      : SECRET_COLUMN.test(String(c.name))
                        ? '••••'
                        : String(c.dflt_value),
                })),
            };
          }),
      };
    } finally {
      release();
    }
  }

  async execute(
    projectId: string,
    input: RuntimeSqlRequestDto,
    user: AuthUser,
  ): Promise<RuntimeSqlResponseDto> {
    const begin = performance.now();
    let count = 0,
      success = false,
      failure: string | null = null;
    try {
      const dto = plainToInstance(RuntimeSqlRequestDto, input);
      if (
        validateSync(dto, { whitelist: true, forbidNonWhitelisted: true })
          .length
      )
        throw new BadRequestException('Invalid SQL request');
      let statements: RuntimeSqlWorkerInput['statements'];
      try {
        const parsed = tokenizeSql(dto.sql);
        count = parsed.length;
        statements = parsed.map((entry, index) => {
          try {
            return {
              statement: entry.statement,
              startLine: entry.startLine,
              ...guardSql(entry),
            };
          } catch (error) {
            throw sqlError(
              'RUNTIME_SQL_FORBIDDEN',
              index,
              entry.startLine,
              errorMessage(error),
            );
          }
        });
      } catch (error) {
        if (error instanceof RuntimeSqlParseError) {
          count = error.statementIndex + 1;
          throw sqlError(
            'RUNTIME_SQL_ERROR',
            error.statementIndex,
            error.startLine,
            error.message,
          );
        }
        throw error;
      }
      const release = await this.store.acquire(projectId);
      let closed = Promise.resolve();
      try {
        // Provision only for writes. A read on a missing DB uses an empty in-memory DB.
        if (!this.store.exists(projectId) && statements.some((s) => s.writes))
          this.store.connection(projectId);
        const worker = this.startWorker({
          file: this.store.exists(projectId)
            ? this.store.file(projectId)
            : null,
          maxRows: dto.maxRows,
          statements,
        });
        closed = worker.closed;
        const result = await worker.response;
        success = true;
        return { ...result, durationMs: performance.now() - begin };
      } finally {
        // Timeout returns promptly; keep the lock until native SQLite has stopped
        // and its transaction/connection is gone, even if termination is delayed.
        void closed.then(release, release);
      }
    } catch (error) {
      failure = errorMessage(error);
      throw error;
    } finally {
      this.audit?.log({
        action: 'RUNTIME_SQL_EXECUTE',
        projectId,
        userId: user.id,
        actor: user.username,
        target: 'runtime.db',
        detail: {
          sql: typeof input?.sql === 'string' ? input.sql.slice(0, 2000) : '',
          statementCount: count,
          success,
          error: failure,
          durationMs: performance.now() - begin,
        },
      });
    }
  }

  /** Protected deadline permits fast deterministic timeout tests without a public override. */
  protected timeoutMs(): number {
    return RUNTIME_SQL_TIMEOUT_MS;
  }

  private startWorker(input: RuntimeSqlWorkerInput) {
    const worker = new Worker(`(${runtimeSqlWorker.toString()})()`, {
      eval: true,
      workerData: input,
    });
    const closed = new Promise<void>((resolve) =>
      worker.once('exit', () => resolve()),
    );
    const response = new Promise<RuntimeSqlResponseDto>((resolve, reject) => {
      let index = 0,
        settled = false;
      const finish = (error?: unknown, result?: RuntimeSqlResponseDto) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(result!);
      };
      const timer = setTimeout(() => {
        finish(
          new RequestTimeoutException({
            code: 'RUNTIME_SQL_TIMEOUT',
            message: 'SQL execution exceeded 10 seconds',
            details: {
              statementIndex: index,
              startLine: input.statements[index]?.startLine ?? 1,
              message: 'SQL execution timed out',
            },
          }),
        );
        void worker.terminate().catch(() => undefined);
      }, this.timeoutMs());
      worker.on(
        'message',
        (reply: RuntimeSqlWorkerReply | { progress: number }) => {
          if ('progress' in reply) {
            index = reply.progress;
            return;
          }
          if (reply.ok) finish(undefined, reply.response);
          else
            finish(
              sqlError(
                reply.code,
                reply.details.statementIndex,
                reply.details.startLine,
                reply.details.message,
              ),
            );
        },
      );
      worker.once('error', (error) =>
        finish(
          sqlError(
            'RUNTIME_SQL_ERROR',
            index,
            input.statements[index]?.startLine ?? 1,
            error.message,
          ),
        ),
      );
      worker.once('exit', (code) => {
        if (!settled)
          finish(
            sqlError(
              'RUNTIME_SQL_ERROR',
              index,
              input.statements[index]?.startLine ?? 1,
              `SQL worker exited (${code})`,
            ),
          );
      });
    });
    return { response, closed };
  }
}
function sqlError(
  code: string,
  statementIndex: number,
  startLine: number,
  message: string,
) {
  return new BadRequestException({
    code,
    message:
      code === 'RUNTIME_SQL_FORBIDDEN'
        ? 'SQL statement is forbidden'
        : 'SQL execution failed',
    details: { statementIndex, startLine, message },
  });
}
function errorMessage(error: unknown): string {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : String(error);
}
