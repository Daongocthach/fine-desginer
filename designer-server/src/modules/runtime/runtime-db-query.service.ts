import { Injectable, RequestTimeoutException } from '@nestjs/common';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import {
  QUERY_ERROR_MESSAGES,
  type DatabaseQueryErrorCode,
  type DatabaseQueryOutcome,
} from '../database-connections/query/database-query.service';
import {
  normalizeCell,
  type QueryCell,
  type QueryColumn,
} from '../database-connections/query/query-result';
import { guardSql } from './runtime-sql-guard';
import { tokenizeSql } from './runtime-sql-tokenizer';
import { RuntimeSqlService } from './runtime-sql.service';

/** Audit actor of runtime DATA_TABLE reads: runtime viewers are anonymous. */
const DATA_TABLE_ACTOR: AuthUser = {
  id: 'runtime-data-table',
  username: 'runtime-data-table',
  role: 'system',
  sessionId: 'runtime-data-table',
};

/**
 * Read-only SELECT on the project's runtime database, shaped like the result
 * of a saved database connection query so DATA_TABLE and REPEATER treat both
 * sources the same way.
 */
@Injectable()
export class RuntimeDbQueryService {
  constructor(private readonly sql: RuntimeSqlService) {}

  async query(
    projectId: string,
    query: string,
    maxRows = 1000,
  ): Promise<DatabaseQueryOutcome> {
    const executedAt = new Date().toISOString();
    try {
      const statements = tokenizeSql(query);
      if (statements.length !== 1 || guardSql(statements[0]).writes)
        return failure('INVALID_QUERY', executedAt);
      const response = await this.sql.execute(
        projectId,
        { sql: query, maxRows },
        DATA_TABLE_ACTOR,
      );
      const result = response.results[0];
      const columns: QueryColumn[] = result.columns.map((name) => ({
        key: name,
        name,
      }));
      const rows = result.rows.map((cells) => {
        const row: Record<string, QueryCell> = {};
        columns.forEach((column, index) => {
          row[column.key] = normalizeCell(cells[index]);
        });
        return row;
      });
      return {
        success: true,
        columns,
        rows,
        rowCount: rows.length,
        truncated: result.truncated,
        durationMs: response.durationMs,
        executedAt,
      };
    } catch (error) {
      const code =
        error instanceof RequestTimeoutException
          ? 'QUERY_TIMEOUT'
          : 'QUERY_FAILED';
      return failure(code, executedAt);
    }
  }
}

function failure(
  errorCode: DatabaseQueryErrorCode,
  executedAt: string,
): DatabaseQueryOutcome {
  return {
    success: false,
    columns: [],
    rows: [],
    rowCount: 0,
    truncated: false,
    durationMs: 0,
    executedAt,
    errorCode,
    message: QUERY_ERROR_MESSAGES[errorCode],
  };
}
