import { BadRequestException } from '@nestjs/common';
import type { DatasourceReader } from './datasource-driver';
import type { ReaderState } from './reader-state';
import type { StoredTagValue } from '../tag-value-store.service';
import { TAG_ERROR_TTL_MS, TAG_LIVE_TTL_MS } from '../tag-values.constants';
import type { CellTable } from '../http-api/http-json-to-table';
export type CellTableOutcome = CellTable & {
  success: boolean;
  message?: string;
};

export function cellAddress(address: string): [string, string] {
  const parts = address.split('/');
  try {
    if (parts.length !== 2 || !parts[1]) throw new Error();
    return [decodeURIComponent(parts[0]), decodeURIComponent(parts[1])];
  } catch {
    throw new BadRequestException('Invalid cell address');
  }
}

export class CellTableReader implements DatasourceReader {
  private nextPoll = 0;
  private pending?: Promise<void>;
  private watched: string[] = [];
  private last = new Map<string, StoredTagValue>();
  private result?: CellTableOutcome;
  private error?: string;
  private queryError?: string;
  constructor(
    private readonly execute: () => Promise<CellTableOutcome>,
    private readonly state: ReaderState,
    private readonly config: {
      keyColumn: string | null;
      pollIntervalMs: number;
    },
    private readonly failureMessage: string,
    private readonly truncatedMessage: string,
  ) {}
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
      this.result = await this.execute();
      this.queryError = !this.result.success
        ? (this.result.message ?? this.failureMessage)
        : this.result.truncated
          ? this.truncatedMessage
          : undefined;
      this.error = this.queryError;
    } catch {
      this.result = undefined;
      this.error = this.failureMessage;
      this.queryError = this.error;
    }
  }
  private map(keys: string[]) {
    const values = new Map<string, StoredTagValue>();
    const now = Date.now();
    for (const address of keys) {
      let value: unknown = this.last.get(address)?.value ?? null;
      let quality = 'Bad';
      let reason = this.queryError;
      if (!reason && this.result) {
        try {
          const [key, columnKey] = cellAddress(address);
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
          reason = 'Invalid cell address';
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
