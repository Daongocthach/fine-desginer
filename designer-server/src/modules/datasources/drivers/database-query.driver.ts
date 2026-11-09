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
import type { StoredTagValue } from '../tag-value-store.service';
import { TAG_ERROR_TTL_MS, TAG_LIVE_TTL_MS } from '../tag-values.constants';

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

export function databaseCellAddress(address: string): [string, string] {
  const parts = address.split('/');
  try {
    if (parts.length !== 2 || !parts[1]) throw new Error();
    return [decodeURIComponent(parts[0]), decodeURIComponent(parts[1])];
  } catch {
    throw new BadRequestException('Invalid database cell address');
  }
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
      ? new DatabaseQueryReader(this.queries, state)
      : undefined;
  }
}

class DatabaseQueryReader implements DatasourceReader {
  private nextPoll = 0;
  private pending?: Promise<void>;
  private watched: string[] = [];
  private last = new Map<string, StoredTagValue>();
  private result?: Awaited<
    ReturnType<DatabaseQueryService['executeForRuntime']>
  >;
  private error?: string;
  private queryError?: string;
  private readonly config;
  constructor(
    private readonly queries: DatabaseQueryService,
    private readonly state: ReaderState,
  ) {
    this.config = databaseQueryConfig(
      state.rawConfig as Record<string, unknown>,
    );
  }
  async cycle(keys: string[], now: number): Promise<void> {
    this.watched = keys;
    this.state.forgetUnwatched(keys);
    const watched = new Set(keys);
    for (const key of this.last.keys())
      if (!watched.has(key)) this.last.delete(key);
    if (!keys.length) return;
    if (now < this.nextPoll) {
      if (!this.error)
        await this.state.store.markLive(
          this.state.datasourceId,
          TAG_LIVE_TTL_MS,
        );
      return;
    }
    await this.read(keys, now);
  }
  async readMissing(keys: string[]) {
    if (!keys.length) return new Map<string, StoredTagValue>();
    this.watched = [...new Set([...this.watched, ...keys])];
    await this.read(keys, Date.now());
    return new Map(
      keys.flatMap((key) =>
        this.last.has(key) ? [[key, this.last.get(key)!] as const] : [],
      ),
    );
  }
  async stop() {
    await this.pending;
  }
  private async read(keys: string[], now: number) {
    if (!this.pending) {
      this.nextPoll = now + this.config.pollIntervalMs;
      this.pending = this.query().finally(() => {
        this.pending = undefined;
      });
    }
    await this.pending;
    if (this.state.stopped) return;
    const values = this.map([...new Set([...this.watched, ...keys])]);
    await this.state.writeChanged(values);
    if (this.error) await this.state.failed(this.error, TAG_ERROR_TTL_MS);
    else {
      this.state.recovered();
      await this.state.store.markLive(this.state.datasourceId, TAG_LIVE_TTL_MS);
    }
  }
  private async query() {
    try {
      this.result = await this.queries.executeForRuntime({
        projectId: this.state.projectId ?? '',
        ...this.config,
        maxRows: 500,
      });
      this.queryError = !this.result.success
        ? (this.result.message ?? 'Database query failed')
        : this.result.truncated
          ? 'Database query result truncated'
          : undefined;
      this.error = this.queryError;
    } catch {
      this.result = undefined;
      this.error = 'Database query failed';
      this.queryError = this.error;
    }
  }
  private map(keys: string[]) {
    const values = new Map<string, StoredTagValue>();
    const now = Date.now();
    for (const address of keys) {
      let value = this.last.get(address)?.value ?? null;
      let quality = 'Bad';
      let reason = this.queryError;
      if (!reason && this.result) {
        try {
          const [key, columnKey] = databaseCellAddress(address);
          const column = this.result.columns.find(
            (item) => item.key === columnKey,
          );
          const row =
            this.config.keyColumn === null
              ? this.result.rows[0]
              : this.result.rows.find(
                  (item) => String(item[this.config.keyColumn!]) === key,
                );
          if (!column) reason = 'column not found';
          else if (!row) reason = 'row not found';
          else {
            value = row[columnKey];
            if (
              column.type === 'number' &&
              typeof value === 'string' &&
              value.trim() &&
              Number.isFinite(Number(value))
            )
              value = Number(value);
            quality = value == null ? 'Uncertain' : 'Good';
          }
        } catch {
          reason = 'Invalid database cell address';
        }
      }
      const reading = {
        value,
        quality,
        readAt: now,
        timestamp: new Date(now).toISOString(),
      };
      values.set(address, reading);
      this.last.set(address, reading);
    }
    // A missing row or column is the tag's own problem (quality Bad); only a
    // failed query marks the whole datasource as failing.
    this.error = this.queryError;
    return values;
  }
}
