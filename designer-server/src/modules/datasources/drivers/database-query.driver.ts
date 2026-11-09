import {
  CellTableReader,
  cellAddress as databaseCellAddress,
} from './cell-table-reader';
export { cellAddress as databaseCellAddress } from './cell-table-reader';
import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { DATABASE_TYPES } from '../../database-connections/database-connections.constants';
import type { DatabaseQueryService } from '../../database-connections/query/database-query.service';
import {
  checkReadOnlySql,
  SQL_GUARD_MESSAGES,
} from '../../database-connections/query/sql-guard';
import type {
  DatasourceDriver,
  DatasourceReader,
  DriverDatasource,
  DriverTagInput,
} from './datasource-driver';
import type { ReaderState } from './reader-state';

export function databaseQueryConfig(config: Record<string, unknown>) {
  if (typeof config.connectionId !== 'string' || !isUUID(config.connectionId))
    throw new BadRequestException('Invalid database connectionId');
  // The synchronous driver has no connection row; the service checks the
  // actual dialect before saving, and execution checks it again.
  const checks = DATABASE_TYPES.map((type) =>
    checkReadOnlySql(typeof config.sql === 'string' ? config.sql : '', type),
  );
  const checked = checks.find((result) => result.ok) ?? checks[0];
  if (!checked.ok)
    throw new BadRequestException(SQL_GUARD_MESSAGES[checked.reason]);
  if (
    config.keyColumn != null &&
    (typeof config.keyColumn !== 'string' || !config.keyColumn.trim())
  )
    throw new BadRequestException('Invalid keyColumn');
  return {
    connectionId: config.connectionId,
    sql: checked.sql,
    keyColumn: typeof config.keyColumn === 'string' ? config.keyColumn : null,
    pollIntervalMs:
      typeof config.pollIntervalMs === 'number' &&
      Number.isFinite(config.pollIntervalMs)
        ? Math.max(1000, Math.min(60000, config.pollIntervalMs))
        : 5000,
  };
}

export class DatabaseQueryDriver implements DatasourceDriver {
  readonly id = 'database';
  readonly types = ['DATABASE_QUERY'];
  readonly live = true;
  readonly configHasSecrets = false;
  constructor(private readonly queries?: DatabaseQueryService) {}
  normalizeConfig(_type: string, config: Record<string, unknown>) {
    return databaseQueryConfig(config);
  }
  endpointKey() {
    return null;
  }
  async release(): Promise<void> {
    /* No persistent connection. */
  }
  normalizeTag(tag: DriverTagInput) {
    const [key, column] = databaseCellAddress(tag.address);
    const address = `${encodeURIComponent(key)}/${encodeURIComponent(column)}`;
    return {
      address,
      externalId: address,
      dataType: tag.dataType,
      access: 'READ',
      config: {},
    };
  }
  async test(datasource: DriverDatasource) {
    const config = databaseQueryConfig(
      datasource.config as Record<string, unknown>,
    );
    let outcome:
      | Awaited<ReturnType<DatabaseQueryService['executeForRuntime']>>
      | undefined;
    try {
      outcome = await this.queries?.executeForRuntime({
        projectId: datasource.projectId ?? '',
        ...config,
        maxRows: 500,
      });
    } catch {
      /* Runtime-safe error below; no raw database details. */
    }
    const connected = !!outcome?.success && !outcome.truncated;
    return {
      datasourceId: datasource.id,
      name: datasource.name,
      type: 'DATABASE_QUERY',
      supported: !!this.queries,
      connected,
      status: connected ? 'CONNECTED' : 'ERROR',
      tagCount: datasource._count.tags,
      checkedAt: new Date().toISOString(),
      message: outcome?.truncated
        ? 'Database query result truncated'
        : (outcome?.message ??
          (connected ? 'Connected' : 'Database query failed')),
    };
  }
  createReader(state: ReaderState): DatasourceReader | undefined {
    return this.queries
      ? new CellTableReader(
          () =>
            this.queries!.executeForRuntime({
              projectId: state.projectId ?? '',
              ...databaseQueryConfig(
                state.rawConfig as Record<string, unknown>,
              ),
              maxRows: 500,
            }),
          state,
          databaseQueryConfig(state.rawConfig as Record<string, unknown>),
          'Database query failed',
          'Database query result truncated',
        )
      : undefined;
  }
}
