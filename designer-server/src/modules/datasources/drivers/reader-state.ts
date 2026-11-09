import type { Logger } from '@nestjs/common';
import type { StoredTagValue, TagValueStore } from '../tag-value-store.service';
import { TAG_CHANGE_FLUSH_MS } from '../tag-values.constants';

/** Collector services a reader uses; failures are logged once per outage. */
export interface ReaderHost {
  store: TagValueStore;
  logger: Logger;
  /** Datasources whose last read failed, so only state changes are logged. */
  failing: Set<string>;
}

/** What the diagnostics view shows about a reader. */
export interface ReaderStats {
  /** Value keys watched in the last cycle. */
  watched: number;
  /** When the last cycle ran and how long it took. */
  lastCycleAt?: string;
  lastCycleMs?: number;
  /** Read failures since the reader started, and the last one. */
  errors: number;
  lastError?: string;
  lastErrorAt?: string;
  /** The device answers (no failure since the last success). */
  healthy: boolean;
}

/** What a poll compares: value and quality, not the (per-read) timestamp. */
export function signature(value: StoredTagValue): string {
  return JSON.stringify([value.value, value.quality]);
}

/**
 * State the collector keeps for every reader, whatever its protocol: what
 * was written to the store (so only changes are written again), changes
 * waiting to be flushed, and whether the reader was stopped.
 */
export class ReaderState {
  /** Last written value + quality per key. */
  readonly written = new Map<string, string>();
  private pending = new Map<string, StoredTagValue>();
  private flushTimer?: NodeJS.Timeout;
  stopped = false;
  readonly stats: ReaderStats = { watched: 0, errors: 0, healthy: true };

  constructor(
    readonly datasourceId: string,
    /** Datasource type, upper case. */
    readonly type: string,
    readonly rawConfig: unknown,
    private readonly host: ReaderHost,
    readonly projectId?: string,
  ) {}

  get store(): TagValueStore {
    return this.host.store;
  }

  get logger(): Logger {
    return this.host.logger;
  }

  /** Keys nobody watches any more must be written again when they return. */
  forgetUnwatched(keys: Iterable<string>): void {
    const watched = new Set(keys);
    for (const key of this.written.keys())
      if (!watched.has(key)) this.written.delete(key);
  }

  /** Writes the values that changed since they were last written. */
  async writeChanged(values: Map<string, StoredTagValue>): Promise<void> {
    const changed = new Map<string, StoredTagValue>();
    for (const [key, value] of values) {
      const current = signature(value);
      if (this.written.get(key) === current) continue;
      this.written.set(key, current);
      changed.set(key, value);
    }
    await this.store.write(this.datasourceId, changed);
  }

  /** Queues pushed changes; they are written together after a short delay. */
  queue(values: Map<string, StoredTagValue>): void {
    if (this.stopped || !values.size) return;
    for (const [key, value] of values) this.pending.set(key, value);
    this.flushTimer ??= setTimeout(() => {
      this.flushTimer = undefined;
      void this.flush();
    }, TAG_CHANGE_FLUSH_MS);
  }

  /** Writes pushed values now (the caller already batched them). */
  async push(values: Map<string, StoredTagValue>): Promise<void> {
    if (this.stopped || !values.size) return;
    for (const [key, value] of values) this.written.set(key, signature(value));
    await this.store.write(this.datasourceId, values);
  }

  /** The datasource answers again. */
  recovered(): void {
    this.stats.healthy = true;
    if (this.host.failing.delete(this.datasourceId))
      this.host.logger.log(`Datasource ${this.datasourceId} is readable again`);
  }

  /** Stores the error for clients and logs it once per outage. */
  async failed(message: string, ttlMs: number, log = true): Promise<void> {
    if (this.stats.healthy || this.stats.lastError !== message) {
      this.stats.errors += 1;
      this.stats.lastErrorAt = new Date().toISOString();
    }
    this.stats.healthy = false;
    this.stats.lastError = message;
    await this.store.setError(this.datasourceId, message, ttlMs);
    if (!log || this.host.failing.has(this.datasourceId)) return;
    this.host.failing.add(this.datasourceId);
    this.host.logger.warn(
      `Datasource ${this.datasourceId} read failed: ${message}`,
    );
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.flushTimer);
  }

  private async flush(): Promise<void> {
    if (this.stopped || !this.pending.size) return;
    const batch = this.pending;
    this.pending = new Map();
    for (const [key, value] of batch) this.written.set(key, signature(value));
    await this.store.write(this.datasourceId, batch);
  }
}
