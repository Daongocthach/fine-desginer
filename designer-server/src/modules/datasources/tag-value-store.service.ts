import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { ChainableCommander } from 'ioredis';
import { RedisService } from '../../database/redis.service';
import {
  TAG_CHANGE_LOG_LENGTH,
  TAG_DEMAND_TTL_MS,
  TAG_VALUES_TTL_MS,
} from './tag-values.constants';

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
   * slow, Redis switched over): reload every value instead of applying these.
   */
  gap: boolean;
}

/**
 * Live tag values shared by every API instance: clients are served from
 * Redis and a PLC is read once, however many clients or instances there are.
 * Values are keyed by OPC UA NodeId per datasource, so tags of different
 * projects on the same node share one reading.
 *
 *   tv:active          ZSET   datasourceId -> last time any of its nodes was requested
 *   tv:{id}:demand     ZSET   nodeId       -> last time a client requested it
 *   tv:{id}:values     HASH   nodeId       -> StoredTagValue (JSON)
 *   tv:{id}:changes    STREAM batches of changed values, for push clients
 *   tv:{id}:error      STRING last read error, short TTL
 *   tv:{id}:live       STRING set while a subscription keeps the values current
 *   tv:{id}:poll       STRING lease of the instance that reads the PLC
 *
 * Without Redis (disabled or unreachable) the same state is kept in memory,
 * which is correct for a single instance. The poll lease is the exception:
 * when Redis is configured but unreachable it fails closed (see claimPoll).
 */
@Injectable()
export class TagValueStore {
  private readonly logger = new Logger(TagValueStore.name);
  private readonly owner = randomUUID();
  private readonly local = new LocalTagValues();
  /** Lease key -> when this instance's last confirmed lease expires (epoch ms). */
  private readonly heldUntil = new Map<string, number>();
  /** Lease keys refused while Redis is unreachable, to log once per outage. */
  private readonly refused = new Set<string>();

  constructor(private readonly redis: RedisService) {}

  /** Marks nodes as watched now and returns their stored readings. */
  async watch(
    datasourceId: string,
    nodeIds: string[],
    now = Date.now(),
  ): Promise<WatchedValues> {
    if (!nodeIds.length) return { values: new Map() };
    const shared = await this.redis.run('tag watch', async (client) => {
      const [raw, error, live] = await exec(
        this.touchCommands(client.pipeline(), datasourceId, nodeIds, now)
          .hmget(this.key(datasourceId, 'values'), ...nodeIds)
          .get(this.key(datasourceId, 'error'))
          .exists(this.key(datasourceId, 'live')),
      ).then((results) => results.slice(-3));
      return {
        values: parseValues(nodeIds, raw as Array<string | null>),
        error: (error as string | null) ?? undefined,
        live: live === 1,
      };
    });
    return shared ?? this.local.watch(datasourceId, nodeIds, now);
  }

  /** Marks nodes as watched now, without reading them (push clients). */
  async touch(
    datasourceId: string,
    nodeIds: string[],
    now = Date.now(),
  ): Promise<void> {
    if (!nodeIds.length) return;
    const shared = await this.redis.run('tag touch', async (client) => {
      await exec(
        this.touchCommands(client.pipeline(), datasourceId, nodeIds, now),
      );
      return true;
    });
    if (!shared) this.local.touch(datasourceId, nodeIds, now);
  }

  /** Nodes requested since `since`; forgets older ones and their values. */
  async demanded(datasourceId: string, since: number): Promise<string[]> {
    const shared = await this.redis.run('tag demand', async (client) => {
      const demand = this.key(datasourceId, 'demand');
      const [expired, current] = (await exec(
        client
          .pipeline()
          .zrangebyscore(demand, '-inf', `(${since}`)
          .zrangebyscore(demand, since, '+inf'),
      )) as [string[], string[]];
      if (expired.length) {
        await exec(
          client
            .pipeline()
            .zremrangebyscore(demand, '-inf', `(${since}`)
            .hdel(this.key(datasourceId, 'values'), ...expired),
        );
      }
      return current;
    });
    return shared ?? this.local.demanded(datasourceId, since);
  }

  /** Datasources with nodes requested since `since`; forgets the others. */
  async activeDatasources(since: number): Promise<string[]> {
    const shared = await this.redis.run('tag active', async (client) => {
      const active = this.redis.key('tv:active');
      const [ids] = await exec(
        client
          .pipeline()
          .zrangebyscore(active, since, '+inf')
          .zremrangebyscore(active, '-inf', `(${since}`),
      );
      return ids as string[];
    });
    return shared ?? this.local.activeDatasources(since);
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
    const shared = await this.redis.run('tag write', async (client) => {
      const values = this.key(datasourceId, 'values');
      const changes = this.key(datasourceId, 'changes');
      const entries = Array.from(readings);
      await exec(
        client
          .pipeline()
          .hset(
            values,
            Object.fromEntries(
              entries.map(([nodeId, value]) => [nodeId, JSON.stringify(value)]),
            ),
          )
          .pexpire(values, TAG_VALUES_TTL_MS)
          .xadd(
            changes,
            'MAXLEN',
            '~',
            String(TAG_CHANGE_LOG_LENGTH),
            '*',
            'v',
            JSON.stringify(entries),
          )
          .pexpire(changes, TAG_VALUES_TTL_MS)
          .del(this.key(datasourceId, 'error')),
      );
      return true;
    });
    if (!shared) this.local.write(datasourceId, readings);
  }

  async setError(
    datasourceId: string,
    message: string,
    ttlMs: number,
  ): Promise<void> {
    const shared = await this.redis.run('tag error', async (client) => {
      await exec(
        client
          .pipeline()
          .set(this.key(datasourceId, 'error'), message, 'PX', ttlMs)
          .del(this.key(datasourceId, 'live')),
      );
      return true;
    });
    if (!shared) this.local.setError(datasourceId, message, Date.now() + ttlMs);
  }

  /** Current read errors of the given datasources. */
  async errors(datasourceIds: string[]): Promise<Map<string, string>> {
    if (!datasourceIds.length) return new Map();
    const shared = await this.redis.run('tag errors', async (client) => {
      const messages = await client.mget(
        ...datasourceIds.map((id) => this.key(id, 'error')),
      );
      const errors = new Map<string, string>();
      datasourceIds.forEach((id, index) => {
        const message = messages[index];
        if (message) errors.set(id, message);
      });
      return errors;
    });
    return shared ?? this.local.errors(datasourceIds, Date.now());
  }

  /**
   * The datasource's watched values are kept current for `ttlMs` more, and it
   * has no read error.
   */
  async markLive(datasourceId: string, ttlMs: number): Promise<void> {
    const shared = await this.redis.run('tag live', async (client) => {
      await exec(
        client
          .pipeline()
          .set(this.key(datasourceId, 'live'), '1', 'PX', ttlMs)
          .del(this.key(datasourceId, 'error')),
      );
      return true;
    });
    if (!shared) this.local.markLive(datasourceId, Date.now() + ttlMs);
  }

  /**
   * Takes or renews the lease to read a datasource. True for exactly one API
   * instance at a time; the holder must renew it before `ttlMs` elapses.
   */
  async claimPoll(datasourceId: string, ttlMs: number): Promise<boolean> {
    // Without Redis this instance is the only reader.
    if (!this.redis.enabled) return true;
    // Taken before the call, so the local expiry is never later than Redis'.
    const start = Date.now();
    const claimed = await this.redis.run(
      'tag poll claim',
      async (client) =>
        (await client.eval(
          `if redis.call('GET', KEYS[1]) == ARGV[1] then
             return redis.call('PEXPIRE', KEYS[1], ARGV[2])
           end
           if redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2], 'NX') then return 1 end
           return 0`,
          1,
          this.key(datasourceId, 'poll'),
          this.owner,
          String(ttlMs),
        )) === 1,
    );
    if (claimed === undefined) return this.keepLease(datasourceId, start);
    this.refused.delete(datasourceId);
    if (claimed) this.heldUntil.set(datasourceId, start + ttlMs);
    else this.heldUntil.delete(datasourceId);
    return claimed;
  }

  /**
   * Redis is configured but unreachable: other instances may be running, so
   * the lease fails closed. A holder keeps it until its confirmed expiry (no
   * one else can take it before then), which rides out a short blip without
   * reconnecting the PLC; after that every instance stops reading.
   */
  private keepLease(datasourceId: string, now: number): boolean {
    if (now < (this.heldUntil.get(datasourceId) ?? 0)) return true;
    this.heldUntil.delete(datasourceId);
    if (!this.refused.has(datasourceId)) {
      this.refused.add(datasourceId);
      this.logger.warn(
        `Redis unreachable: not taking poll lease ${datasourceId} until it is back`,
      );
    }
    return false;
  }

  /** Gives up this instance's lease, e.g. on shutdown. */
  async releasePoll(datasourceId: string): Promise<void> {
    this.heldUntil.delete(datasourceId);
    await this.redis.run('tag poll release', async (client) => {
      await client.eval(
        `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
         return 0`,
        1,
        this.key(datasourceId, 'poll'),
        this.owner,
      );
      return true;
    });
  }

  /** Cursor after the latest change, to read only later ones. */
  async cursor(datasourceId: string): Promise<string> {
    const shared = await this.redis.run('tag cursor', async (client) => {
      const [latest] = await client.xrevrange(
        this.key(datasourceId, 'changes'),
        '+',
        '-',
        'COUNT',
        1,
      );
      return `r:${latest?.[0] ?? '0-0'}`;
    });
    return shared ?? this.local.cursor();
  }

  /** Changes written after `cursor`. */
  async changesSince(
    datasourceId: string,
    cursor: string,
  ): Promise<TagChanges> {
    const shared = await this.redis.run('tag changes', async (client) => {
      if (!cursor.startsWith('r:')) {
        return { cursor: await this.cursor(datasourceId), gap: true };
      }
      const entries = await client.xrange(
        this.key(datasourceId, 'changes'),
        `(${cursor.slice(2)}`,
        '+',
        'COUNT',
        TAG_CHANGE_LOG_LENGTH,
      );
      return {
        cursor: entries.length ? `r:${entries[entries.length - 1][0]}` : cursor,
        // A full page means the reader may have missed trimmed batches.
        gap: entries.length >= TAG_CHANGE_LOG_LENGTH,
        batches: entries.map(([, fields]) => fields[1]),
      };
    });
    if (!shared) return this.local.changesSince(datasourceId, cursor);
    const changes = new Map<string, StoredTagValue>();
    const batches =
      'batches' in shared && Array.isArray(shared.batches)
        ? shared.batches
        : [];
    for (const batch of batches) {
      try {
        for (const [nodeId, value] of JSON.parse(batch) as Array<
          [string, StoredTagValue]
        >)
          changes.set(nodeId, value);
      } catch {
        return { cursor: shared.cursor, changes: new Map(), gap: true };
      }
    }
    return { cursor: shared.cursor, changes, gap: shared.gap };
  }

  /** Forgets a datasource entirely, e.g. after its connection changed. */
  async clear(datasourceId: string): Promise<void> {
    this.local.clear(datasourceId);
    await this.redis.run('tag clear', async (client) => {
      await exec(
        client
          .pipeline()
          .del(
            ...['values', 'demand', 'error', 'live', 'changes', 'poll'].map(
              (part) => this.key(datasourceId, part),
            ),
          )
          .zrem(this.redis.key('tv:active'), datasourceId),
      );
      return true;
    });
  }

  private touchCommands(
    pipeline: ChainableCommander,
    datasourceId: string,
    nodeIds: string[],
    now: number,
  ): ChainableCommander {
    const demand = this.key(datasourceId, 'demand');
    return pipeline
      .zadd(this.redis.key('tv:active'), now, datasourceId)
      .zadd(demand, ...nodeIds.flatMap((nodeId) => [now, nodeId]))
      .pexpire(demand, TAG_DEMAND_TTL_MS * 2);
  }

  private key(datasourceId: string, part: string): string {
    return this.redis.key(`tv:${datasourceId}:${part}`);
  }
}

/** Runs a pipeline and fails if any of its commands failed. */
async function exec(pipeline: ChainableCommander): Promise<unknown[]> {
  const results = (await pipeline.exec()) ?? [];
  return results.map(([error, result]) => {
    if (error) throw error;
    return result;
  });
}

function parseValues(
  nodeIds: string[],
  raw: Array<string | null>,
): Map<string, StoredTagValue> {
  const values = new Map<string, StoredTagValue>();
  nodeIds.forEach((nodeId, index) => {
    const item = raw[index];
    if (!item) return;
    try {
      values.set(nodeId, JSON.parse(item) as StoredTagValue);
    } catch {
      // A corrupt entry counts as missing and is read again.
    }
  });
  return values;
}

interface ChangeBatch {
  seq: number;
  readings: Map<string, StoredTagValue>;
}

/** In-memory equivalent of the Redis layout, for a single instance. */
class LocalTagValues {
  private readonly active = new Map<string, number>();
  private readonly demand = new Map<string, Map<string, number>>();
  private readonly values = new Map<string, Map<string, StoredTagValue>>();
  private readonly errorsByDatasource = new Map<
    string,
    { message: string; expiresAt: number }
  >();
  private readonly liveUntil = new Map<string, number>();
  private readonly changeLog = new Map<
    string,
    { batches: ChangeBatch[]; dropped: number }
  >();
  /** Sequence of the latest change batch, across datasources. */
  private seq = 0;

  watch(datasourceId: string, nodeIds: string[], now: number): WatchedValues {
    this.touch(datasourceId, nodeIds, now);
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

  touch(datasourceId: string, nodeIds: string[], now: number): void {
    this.active.set(datasourceId, now);
    const demand = this.demand.get(datasourceId) ?? new Map<string, number>();
    this.demand.set(datasourceId, demand);
    for (const nodeId of nodeIds) demand.set(nodeId, now);
  }

  demanded(datasourceId: string, since: number): string[] {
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

  activeDatasources(since: number): string[] {
    const current: string[] = [];
    for (const [datasourceId, requestedAt] of this.active) {
      if (requestedAt >= since) current.push(datasourceId);
      else this.clear(datasourceId);
    }
    return current;
  }

  write(datasourceId: string, readings: Map<string, StoredTagValue>): void {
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

  setError(datasourceId: string, message: string, expiresAt: number): void {
    this.errorsByDatasource.set(datasourceId, { message, expiresAt });
    this.liveUntil.delete(datasourceId);
  }

  errors(datasourceIds: string[], now: number): Map<string, string> {
    const errors = new Map<string, string>();
    for (const id of datasourceIds) {
      const message = this.error(id, now);
      if (message) errors.set(id, message);
    }
    return errors;
  }

  markLive(datasourceId: string, until: number): void {
    this.liveUntil.set(datasourceId, until);
    this.errorsByDatasource.delete(datasourceId);
  }

  cursor(): string {
    return `l:${this.seq}`;
  }

  changesSince(datasourceId: string, cursor: string): TagChanges {
    const after = cursor.startsWith('l:') ? Number(cursor.slice(2)) : NaN;
    if (!Number.isInteger(after))
      return { cursor: this.cursor(), changes: new Map(), gap: true };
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

  clear(datasourceId: string): void {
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
