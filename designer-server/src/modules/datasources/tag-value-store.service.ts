import { Injectable } from '@nestjs/common';
import { TAG_CHANGE_LOG_LENGTH } from './tag-values.constants';

/** Latest reading of one OPC UA node. */
export interface StoredTagValue {
  value: unknown;
  quality: string;
  /** Source (or server) timestamp reported by the PLC, ISO 8601. */
  timestamp: string;
  /** When this backend read it (epoch ms), to detect stale entries. */
  readAt: number;
}

export interface WatchedValues {
  values: Map<string, StoredTagValue>;
  /** Last read error of the datasource, while it is recent. */
  error?: string;
  /**
   * True while the datasource's reader keeps every watched node up to date
   * (an OPC UA subscription only reports changes, so readAt may be old).
   */
  live?: boolean;
}

/** Changes written after a cursor, in write order and coalesced per node. */
export interface TagChanges {
  /** Pass this to the next call. */
  cursor: string;
  changes: Map<string, StoredTagValue>;
  /**
   * Some changes after the given cursor are no longer available (reader too
   * slow): reload every value instead of applying these.
   */
  gap: boolean;
}

interface ChangeBatch {
  seq: number;
  readings: Map<string, StoredTagValue>;
}

/**
 * Live tag values of this server: clients are served from here and a PLC is
 * read once, however many clients watch it. Values are keyed by node (OPC UA
 * NodeId, Modbus address or variable key) per datasource.
 *
 * Kept in memory: one server instance runs per site, and every reading is
 * taken again after a restart. Internal variables, whose values must survive
 * one, are stored by InternalVariableStore.
 */
@Injectable()
export class TagValueStore {
  /** Datasource -> last time any of its nodes was requested. */
  private readonly active = new Map<string, number>();
  /** Datasource -> nodeId -> last time a client requested it. */
  private readonly demand = new Map<string, Map<string, number>>();
  private readonly values = new Map<string, Map<string, StoredTagValue>>();
  private readonly errorsByDatasource = new Map<
    string,
    { message: string; expiresAt: number }
  >();
  private readonly liveUntil = new Map<string, number>();
  /** Batches of changed values, for push clients. */
  private readonly changeLog = new Map<
    string,
    { batches: ChangeBatch[]; dropped: number }
  >();
  /** Sequence of the latest change batch, across datasources. */
  private seq = 0;

  /** Marks nodes as watched now and returns their stored readings. */
  async watch(
    datasourceId: string,
    nodeIds: string[],
    now = Date.now(),
  ): Promise<WatchedValues> {
    if (!nodeIds.length) return { values: new Map() };
    this.markWatched(datasourceId, nodeIds, now);
    const stored = this.values.get(datasourceId);
    const values = new Map<string, StoredTagValue>();
    for (const nodeId of nodeIds) {
      const value = stored?.get(nodeId);
      if (value) values.set(nodeId, value);
    }
    return {
      values,
      error: this.error(datasourceId, now),
      live: (this.liveUntil.get(datasourceId) ?? 0) > now,
    };
  }

  /** Marks nodes as watched now, without reading them (push clients). */
  async touch(
    datasourceId: string,
    nodeIds: string[],
    now = Date.now(),
  ): Promise<void> {
    if (nodeIds.length) this.markWatched(datasourceId, nodeIds, now);
  }

  /** Nodes requested since `since`; forgets older ones and their values. */
  async demanded(datasourceId: string, since: number): Promise<string[]> {
    const demand = this.demand.get(datasourceId);
    if (!demand) return [];
    const current: string[] = [];
    for (const [nodeId, requestedAt] of demand) {
      if (requestedAt >= since) {
        current.push(nodeId);
      } else {
        demand.delete(nodeId);
        this.values.get(datasourceId)?.delete(nodeId);
      }
    }
    return current;
  }

  /** Datasources with nodes requested since `since`; forgets the others. */
  async activeDatasources(since: number): Promise<string[]> {
    const current: string[] = [];
    for (const [datasourceId, requestedAt] of this.active) {
      if (requestedAt >= since) current.push(datasourceId);
      else this.forget(datasourceId);
    }
    return current;
  }

  /**
   * Stores fresh readings, appends them to the change log for push clients
   * and clears the datasource's read error.
   */
  async write(
    datasourceId: string,
    readings: Map<string, StoredTagValue>,
  ): Promise<void> {
    if (!readings.size) return;
    const values =
      this.values.get(datasourceId) ?? new Map<string, StoredTagValue>();
    for (const [nodeId, value] of readings) values.set(nodeId, value);
    this.values.set(datasourceId, values);
    this.errorsByDatasource.delete(datasourceId);

    const log = this.changeLog.get(datasourceId) ?? { batches: [], dropped: 0 };
    this.changeLog.set(datasourceId, log);
    log.batches.push({ seq: ++this.seq, readings: new Map(readings) });
    while (log.batches.length > TAG_CHANGE_LOG_LENGTH)
      log.dropped = log.batches.shift()!.seq;
  }

  async setError(
    datasourceId: string,
    message: string,
    ttlMs: number,
  ): Promise<void> {
    this.errorsByDatasource.set(datasourceId, {
      message,
      expiresAt: Date.now() + ttlMs,
    });
    this.liveUntil.delete(datasourceId);
  }

  /** Current read errors of the given datasources. */
  async errors(datasourceIds: string[]): Promise<Map<string, string>> {
    const now = Date.now();
    const errors = new Map<string, string>();
    for (const id of datasourceIds) {
      const message = this.error(id, now);
      if (message) errors.set(id, message);
    }
    return errors;
  }

  /**
   * The datasource's watched values are kept current for `ttlMs` more, and it
   * has no read error.
   */
  async markLive(datasourceId: string, ttlMs: number): Promise<void> {
    this.liveUntil.set(datasourceId, Date.now() + ttlMs);
    this.errorsByDatasource.delete(datasourceId);
  }

  /** Cursor after the latest change, to read only later ones. */
  async cursor(_datasourceId: string): Promise<string> {
    return `l:${this.seq}`;
  }

  /** Changes written after `cursor`. */
  async changesSince(
    datasourceId: string,
    cursor: string,
  ): Promise<TagChanges> {
    const after = cursor.startsWith('l:') ? Number(cursor.slice(2)) : NaN;
    if (!Number.isInteger(after))
      return { cursor: `l:${this.seq}`, changes: new Map(), gap: true };
    const log = this.changeLog.get(datasourceId);
    const changes = new Map<string, StoredTagValue>();
    if (!log) return { cursor, changes, gap: false };
    let last = after;
    for (const batch of log.batches) {
      if (batch.seq <= after) continue;
      for (const [nodeId, value] of batch.readings) changes.set(nodeId, value);
      last = batch.seq;
    }
    return { cursor: `l:${last}`, changes, gap: after < log.dropped };
  }

  /** Forgets a datasource entirely, e.g. after its connection changed. */
  async clear(datasourceId: string): Promise<void> {
    this.forget(datasourceId);
  }

  private markWatched(
    datasourceId: string,
    nodeIds: string[],
    now: number,
  ): void {
    this.active.set(datasourceId, now);
    const demand = this.demand.get(datasourceId) ?? new Map<string, number>();
    this.demand.set(datasourceId, demand);
    for (const nodeId of nodeIds) demand.set(nodeId, now);
  }

  private forget(datasourceId: string): void {
    this.active.delete(datasourceId);
    this.demand.delete(datasourceId);
    this.values.delete(datasourceId);
    this.errorsByDatasource.delete(datasourceId);
    this.liveUntil.delete(datasourceId);
    this.changeLog.delete(datasourceId);
  }

  private error(datasourceId: string, now: number): string | undefined {
    const error = this.errorsByDatasource.get(datasourceId);
    return error && error.expiresAt > now ? error.message : undefined;
  }
}
